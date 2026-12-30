import { useEffect, useState } from 'react';

/**
 * 이 브라우저 탭에 기억하는 상태 — 다른 화면·상세에 다녀오거나 새로고침해도 남는다.
 * 로그아웃하면 지워진다(AuthContext가 sessionStorage를 비운다). start가 있으면 기억한 것 대신 그것으로 시작.
 */
export function useStoredState<T>(key: string, empty: T, start?: T | null) {
  const [value, setValue] = useState<T>(() => {
    if (start) return start;
    try {
      const raw = sessionStorage.getItem(key);
      return raw ? { ...empty, ...(JSON.parse(raw) as T) } : empty;
    } catch {
      return empty;
    }
  });
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      // 저장소가 막힌 브라우저 — 기억만 못 한다
    }
  }, [key, value]);
  return [value, setValue] as const;
}
