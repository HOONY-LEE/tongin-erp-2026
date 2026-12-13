import { useEffect, useState } from 'react';

/** 통인 FIELD 화면 구간 — CSS(@media)와 같은 기준을 코드에서도 쓴다 */
export const PHONE_Q = '(max-width: 767px)';
/** 태블릿(가로·세로)과 PC — 왼쪽 사이드바 */
export const SIDEBAR_Q = '(min-width: 768px)';
/** 세로 화면 — 사이드바는 아이콘만 보이게 접혀 있고, 펼치면 본문 위에 겹쳐 뜬다 */
export const PORTRAIT_Q = '(orientation: portrait)';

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
