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

/** 저장 함수 — 조용히(quiet)면 '저장했습니다' 알림을 띄우지 않는다. 저장됐으면 true */
export type SaveFn = (quiet?: boolean) => Promise<boolean>;

/** 단계(탭) 하나의 저장 줄이 알려 주는 지금 상태 */
interface Entry {
  dirty: boolean;
  canSave: boolean;
  /** 필수 칸이 비었어도 다른 단계로는 갈 수 있다(기업이전 기본정보) */
  soft: boolean;
  save: SaveFn;
}

interface AutoSaveValue {
  /** false면 버튼을 눌러 저장(계약이 만들어진 뒤) */
  enabled: boolean;
  register: (step: string, entry: { current: Entry }) => () => void;
  /** 단계 옮기기 — 옮기면서 저장하고, 저장이 안 되면 그 단계로 되돌린다 */
  move: (to: string, setTab: (step: string) => void) => void;
}

const Ctx = createContext<AutoSaveValue | null>(null);

/** 화면(통인 FIELD)이 자동 저장을 켜지 않았으면 null — 지금처럼 버튼으로 저장한다 */
export const useAutoSave = () => useContext(Ctx);

/**
 * 견적 단계 자동 저장 — 화면이 한 번 부르고 Provider로 감싼다.
 * 단계 이동·견적서 보기·보내기·화면 떠나기·앱 내리기 때 저장 안 한 단계를 차례로 저장한다.
 */
export function useAutoSaveHost(enabled: boolean) {
  const entries = useRef(new Map<string, { current: Entry }>());
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const alive = useRef(true);
  /** '그냥 나가기'를 골랐다 — 나가면서 다시 저장하지 않는다 */
  const discarded = useRef(false);
  const on = useRef(enabled);
  on.current = enabled;

  /** 빈칸 안내를 이미 한 단계 — 단계를 옮길 때마다 되풀이하지 않게 */
  const warned = useRef(new Set<string>());

  /** 저장 안 한 단계를 모두 저장한다. 저장하지 못한 단계가 있으면 그 이름, 없으면 null */
  const flush = useCallback((why: 'move' | 'hide' | 'leave' = 'leave'): Promise<string | null> => {
    const list = [...entries.current];
    const job = queue.current.then(async () => {
      let failed: string | null = null;
      for (const [step, entry] of list) {
        const e = entry.current;
        if (!e.dirty || e.canSave) warned.current.delete(step);
        if (!e.dirty) continue;
        if (!e.canSave) {
          if (why === 'hide' || (why === 'move' && warned.current.has(step))) continue;
          warned.current.add(step);
        }
        const ok = await e.save(true);
        // 저장 결과가 화면 상태(dirty)에 반영된 다음에 이어 간다
        await new Promise((r) => setTimeout(r, 0));
        if (!ok) failed ??= step;
      }
      return failed;
    });
    queue.current = job;
    return job;
  }, []);

  const hasUnsaved = useCallback(
    () => [...entries.current.values()].some((e) => e.current.dirty),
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
        if (step && alive.current && entries.current.get(step)?.current.canSave) setTab(step);
      });
    },
    [flush],
  );

  const value = useMemo(() => ({ enabled, register, move }), [enabled, register, move]);
  const discard = useCallback(() => {
    discarded.current = true;
  }, []);
  return { value, flush, hasUnsaved, discard };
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
  return { enabled: !!auto?.enabled, saved: saved && !entry.dirty };
}
