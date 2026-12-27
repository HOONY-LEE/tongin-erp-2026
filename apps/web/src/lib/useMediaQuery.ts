import { useEffect, useState } from 'react';

/** 폰 너비 — CSS(@media)와 같은 기준 */
export const PHONE_Q = '(max-width: 767px)';
/** 손가락으로 쓰는 폰 — 기기(iOS·안드로이드)가 주는 선택 창을 띄울 수 있는 곳 */
export const TOUCH_PHONE_Q = '(max-width: 767px) and (pointer: coarse)';

export function useMediaQuery(query: string): boolean {
  const [m, setM] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const f = () => setM(mq.matches);
    f();
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, [query]);
  return m;
}
