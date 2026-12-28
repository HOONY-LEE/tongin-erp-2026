import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { useAutoSave } from './autoSave';

/**
 * 저장 못 한 입력을 이 기기에 보관한다 — 현장에서 인터넷이 끊긴 채 앱이 닫히거나 새로고침돼도 되살리게.
 * 저장이 끝나거나 되돌리면 바로 지우고, 남은 것도 일주일이 지나면 지운다(고객 정보가 기기에 쌓이지 않게).
 */
const PREFIX = 'tongin_draft.';
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

interface Draft<T> {
  at: number;
  /** 고치기 시작할 때의 서버 값 — 그 사이 서버 값이 바뀌었는지 견준다 */
  base: string;
  form: T;
}

/** 견줄 때는 화면에만 쓰는 번호표(uid)를 뺀다 */
export const plain = (v: unknown) =>
  JSON.stringify(v, (k, x: unknown) => (k === 'uid' ? undefined : x));

export function readDraft<T>(key: string): Draft<T> | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    const d = raw ? (JSON.parse(raw) as Draft<T>) : null;
    return d && Date.now() - d.at < KEEP_MS ? d : null;
  } catch {
    return null;
  }
}
export function writeDraft(key: string, base: unknown, form: unknown) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), base: plain(base), form }));
  } catch {
    // 저장소가 막혔거나 가득 찬 기기 — 보관하지 못해도 입력은 계속된다
  }
}
export function dropDraft(key: string) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // 지울 것도 없다
  }
}
/** 오래된 보관분 치우기 — 견적 화면을 열 때 한 번 */
export function sweepDrafts() {
  try {
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith(PREFIX) && !readDraft(k.slice(PREFIX.length))) localStorage.removeItem(k);
    }
  } catch {
    // 저장소가 막힌 브라우저
  }
}

/**
 * 단계 하나의 입력을 보관하고, 다시 열면 되살린다.
 * 그 사이 다른 곳에서 견적이 바뀌었으면 덮어쓰지 않고 저장 줄에서 불러올지 묻는다.
 * 화면이 AutoSaveProvider로 켜지 않았으면(통인 WORKS) 아무것도 하지 않는다.
 */
export function useDraft<T>(
  step: string,
  /** 고객 서명 뒤 — 금액이 잠겨 있어 서명 전에 보관한 것과 섞지 않는다 */
  signed: boolean,
  state: { base: T; form: T; dirty: boolean; setForm: Dispatch<SetStateAction<T>> },
) {
  const auto = useAutoSave();
  const key = auto?.draftKey ? `${auto.draftKey}.${step}${signed ? '.signed' : ''}` : null;
  const { base, form, dirty, setForm } = state;
  const latest = useRef({ base, auto });
  latest.current = { base, auto };
  /** 보관분을 확인한 열쇠 — 확인하기 전에 지우지 않게 */
  const ready = useRef<string | null>(null);
  const asking = useRef(false);

  useEffect(() => {
    if (!key) return;
    // 탭이 처음 그려지며 맞추는 값(상담일 등)이 먼저 들어간 다음에 되살린다
    const timer = setTimeout(() => {
      ready.current = key;
      const d = readDraft<T>(key);
      if (!d) return;
      const now = plain(latest.current.base);
      const back = () => setForm(() => d.form);
      if (plain(d.form) === now) return dropDraft(key);
      if (d.base === now) {
        back();
        latest.current.auto?.restored();
        return;
      }
      asking.current = true;
      const close = () => {
        asking.current = false;
        latest.current.auto?.setOffer(step, null);
      };
      latest.current.auto?.setOffer(step, {
        apply: () => {
          close();
          back();
        },
        drop: () => {
          close();
          dropDraft(key);
        },
      });
    }, 0);
    return () => {
      clearTimeout(timer);
      ready.current = null;
      asking.current = false;
      latest.current.auto?.setOffer(step, null);
    };
  }, [key, step, setForm]);

  useEffect(() => {
    if (!key || ready.current !== key) return;
    if (dirty) writeDraft(key, base, form);
    else if (!asking.current) dropDraft(key);
  }, [key, base, form, dirty]);
}
