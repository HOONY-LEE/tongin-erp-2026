import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { useToast } from '../ui';
import { sweepDrafts } from './draft';

/** 저장 함수 — 조용히(quiet)면 '저장했습니다' 알림을 띄우지 않는다. 저장됐으면 true */
export type SaveFn = (quiet?: boolean) => Promise<boolean>;

/** 단계(탭) 하나의 저장 줄이 알려 주는 지금 상태 */
interface Entry {
  dirty: boolean;
  canSave: boolean;
  /** 필수 칸이 비었어도 다른 단계로는 갈 수 있다(기업이전 기본정보) */
  soft: boolean;
  /** 계약 금액이 바뀐다 — 저절로 저장하지 않고 단추를 눌러야 한다(결재로 올라갈 수 있어서) */
  confirm: boolean;
  save: SaveFn;
}

/** 이 기기에 남은 보관분 — 그 사이 견적이 바뀌어 불러올지 묻는다 */
interface Offer {
  apply: () => void;
  drop: () => void;
}

interface AutoSaveValue {
  register: (step: string, entry: { current: Entry }) => () => void;
  /** 단계 옮기기 — 옮기면서 저장하고, 저장이 안 되면 그 단계로 되돌린다 */
  move: (to: string, setTab: (step: string) => void) => void;
  /** 지금 보이는 단계 — 저장 줄은 이 단계 것만 탭 아래에 띄운다 */
  active: string;
  /** 탭 바로 아래 저장 줄 자리 */
  slot: HTMLElement | null;
  setSlot: (el: HTMLElement | null) => void;
  /** 저장 못 한 입력을 이 기기에 보관할 때 쓰는 이름(사람.견적) — 없으면 보관하지 않는다 */
  draftKey: string | null;
  restored: () => void;
  offers: Record<string, Offer>;
  setOffer: (step: string, offer: Offer | null) => void;
  /** 서버에 닿지 않는 중 */
  down: boolean;
  /** 저장이 안 됐을 때 — 인터넷 때문인지 알아본다 */
  checkLink: () => Promise<boolean>;
}

/** 서버에 닿는지 — 핫스팟은 연결돼 있어도 인터넷이 안 될 때가 있어 직접 물어본다 */
const reachable = () =>
  fetch('/api/health', { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    .then((r) => r.ok)
    .catch(() => false);
const RETRY_MS = 8000;

const Ctx = createContext<AutoSaveValue | null>(null);

/** 화면(통인현장앱)이 자동 저장을 켜지 않았으면 null — 지금처럼 버튼으로 저장한다 */
export const useAutoSave = () => useContext(Ctx);

/**
 * 견적 단계 자동 저장 — 화면이 한 번 부르고 Provider로 감싼다.
 * 단계 이동·견적서 보기·보내기·화면 떠나기·앱 내리기 때 저장 안 한 단계를 차례로 저장한다.
 */
export function useAutoSaveHost(
  enabled: boolean,
  {
    active,
    draftKey,
    paused = false,
  }: {
    active: string;
    draftKey: string | null;
    /** 끊긴 채 열어 받아 둔 견적을 보는 중 — 새 견적을 받기 전에는 저장하지 않는다(옛 값으로 덮지 않게) */
    paused?: boolean;
  },
) {
  const { t } = useTranslation();
  const toast = useToast();
  const entries = useRef(new Map<string, { current: Entry }>());
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const alive = useRef(true);
  /** '그냥 나가기'를 골랐다 — 나가면서 다시 저장하지 않는다 */
  const discarded = useRef(false);
  const on = useRef(enabled);
  on.current = enabled;

  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const [linkDown, setDown] = useState(false);
  const down = linkDown || paused;
  const downRef = useRef(false);
  const mark = useCallback((v: boolean) => {
    downRef.current = v;
    if (alive.current) setDown(v);
  }, []);
  const checkLink = useCallback(async () => {
    const ok = await reachable();
    mark(!ok);
    return ok;
  }, [mark]);

  /** 빈칸 안내를 이미 한 단계 — 단계를 옮길 때마다 되풀이하지 않게 */
  const warned = useRef(new Set<string>());

  /** 저장 안 한 단계를 모두 저장한다. 저장하지 못한 단계가 있으면 그 이름, 없으면 null */
  const flush = useCallback(
    (why: 'move' | 'hide' | 'leave' = 'leave'): Promise<string | null> => {
      const list = [...entries.current];
      const job = queue.current.then(async () => {
        let failed: string | null = null;
        // 끊긴 동안에는 보내 보지 않는다 — 이 기기에 보관해 두고 연결되면 저장한다
        if (downRef.current || pausedRef.current)
          return list.find(([, e]) => e.current.dirty)?.[0] ?? null;
        for (const [step, entry] of list) {
          const e = entry.current;
          if (!e.dirty || e.canSave) warned.current.delete(step);
          if (!e.dirty) continue;
          // 계약 금액 — 다른 단계로 가도 입력은 그대로 두고, 화면을 나가거나 계약서를 볼 때만 알린다
          if (e.confirm) {
            if (why === 'leave') failed ??= step;
            continue;
          }
          if (!e.canSave) {
            if (why === 'hide' || (why === 'move' && warned.current.has(step))) continue;
            warned.current.add(step);
          }
          const ok = await e.save(true);
          // 저장 결과가 화면 상태(dirty)에 반영된 다음에 이어 간다
          await new Promise((r) => setTimeout(r, 0));
          if (!ok) failed ??= step;
          if (!ok && e.canSave && !(await checkLink())) break;
        }
        return failed;
      });
      queue.current = job;
      return job;
    },
    [checkLink],
  );

  const hasUnsaved = useCallback(
    () => [...entries.current.values()].some((e) => e.current.dirty),
    [],
  );

  /** 단추를 눌러야 하는 금액 변경이 남아 있나 */
  const needsConfirm = useCallback(
    () => [...entries.current.values()].some((e) => e.current.dirty && e.current.confirm),
    [],
  );

  useEffect(() => {
    alive.current = true;
    discarded.current = false;
    const onHide = () => {
      if (on.current && document.visibilityState === 'hidden') void flush('hide');
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      alive.current = false;
      document.removeEventListener('visibilitychange', onHide);
      // 뒤로 가기 몸짓처럼 막을 수 없는 이동 — 나가면서라도 저장한다
      if (on.current && !discarded.current) void flush('hide');
    };
  }, [flush]);

  // 끊기면 이따금 확인하고, 다시 닿으면 밀린 단계를 저장한다
  useEffect(() => {
    const off = () => mark(true);
    const on = () => void checkLink();
    window.addEventListener('offline', off);
    window.addEventListener('online', on);
    return () => {
      window.removeEventListener('offline', off);
      window.removeEventListener('online', on);
    };
  }, [mark, checkLink]);
  useEffect(() => {
    if (!linkDown) return;
    const timer = setInterval(() => void checkLink(), RETRY_MS);
    return () => {
      clearInterval(timer);
      if (alive.current && on.current && !downRef.current) void flush('hide');
    };
  }, [linkDown, checkLink, flush]);

  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [offers, setOffers] = useState<Record<string, Offer>>({});
  const setOffer = useCallback(
    (step: string, offer: Offer | null) =>
      setOffers((o) => {
        if (!offer && !o[step]) return o;
        const next = { ...o };
        if (offer) next[step] = offer;
        else delete next[step];
        return next;
      }),
    [],
  );
  useEffect(sweepDrafts, []);
  /** 여러 단계를 한꺼번에 되살려도 안내는 한 번 */
  const told = useRef(0);
  const restored = useCallback(() => {
    if (Date.now() - told.current < 3000) return;
    told.current = Date.now();
    toast({ type: 'info', title: t('est.draftBack') });
  }, [toast, t]);

  const register = useCallback((step: string, entry: { current: Entry }) => {
    entries.current.set(step, entry);
    return () => {
      if (entries.current.get(step) === entry) entries.current.delete(step);
    };
  }, []);

  const move = useCallback(
    (to: string, setTab: (step: string) => void) => {
      if (!on.current) return setTab(to);
      const stuck = [...entries.current].find(([, { current: e }]) => {
        return e.dirty && !e.canSave && !e.soft;
      });
      if (stuck) {
        // 비워 둔 필수 칸 — 저장 함수가 이유를 알려 준다
        void stuck[1].current.save(true);
        return setTab(stuck[0]);
      }
      setTab(to);
      void flush('move').then((step) => {
        // 인터넷이 끊겨 못 한 저장이면 그대로 다음 단계를 적게 둔다
        if (
          step &&
          !downRef.current &&
          !pausedRef.current &&
          alive.current &&
          entries.current.get(step)?.current.canSave
        )
          setTab(step);
      });
    },
    [flush],
  );

  const value = useMemo(
    () => ({
      register,
      move,
      active,
      slot,
      setSlot,
      draftKey,
      restored,
      offers,
      setOffer,
      down,
      checkLink,
    }),
    [register, move, active, slot, draftKey, restored, offers, setOffer, down, checkLink],
  );
  const discard = useCallback(() => {
    discarded.current = true;
  }, []);
  return { value, flush, hasUnsaved, needsConfirm, discard, down, checkLink };
}

export function AutoSaveProvider({
  value,
  children,
}: {
  value: AutoSaveValue;
  children: ReactNode;
}) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** 저장 줄이 자기 단계를 등록한다. 자동 저장이 켜져 있으면 enabled, 방금 저장됐는지는 saved */
export function useAutoSaveStep(step: string, entry: Entry, saving: boolean, editable: boolean) {
  const auto = useAutoSave();
  const latest = useRef(entry);
  latest.current = { ...entry, dirty: entry.dirty && editable };
  const register = auto?.register;
  useEffect(() => register?.(step, latest), [register, step]);

  const [saved, setSaved] = useState(false);
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !saving && !entry.dirty) setSaved(true);
    was.current = saving;
  }, [saving, entry.dirty]);
  return { saved: saved && !entry.dirty };
}
