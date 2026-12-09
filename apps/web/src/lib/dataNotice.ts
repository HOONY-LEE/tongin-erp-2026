import { useSyncExternalStore } from 'react';

/**
 * 1년 지난 데이터 안내 — 목록 응답에 서버가 단 머리말을 화면(경로)별로 기억한다.
 *  X-Data-Cutoff: 이 시각 이후만 보여 줌(승인 필요)
 *  X-Data-Grant:  승인받아 이 시각까지 다 보여 줌
 */
export interface DataNotice {
  cutoff?: string;
  grant?: string;
  /** 기준보다 이전 날짜로 거른 요청이 온 때(필터·날짜를 옛날로 바꿈) — 바뀌면 요청 창을 띄운다 */
  oldAsked?: number;
}

/** 요청 주소의 날짜 값(YYYY-MM-DD…) 중 기준보다 이른 것이 있나 */
function asksBefore(url: string, cutoff: string): boolean {
  try {
    const day = cutoff.slice(0, 10);
    for (const v of new URL(url).searchParams.values()) {
      if (/^\d{4}-\d{2}-\d{2}/.test(v) && v.slice(0, 10) < day) return true;
    }
  } catch {
    /* 주소를 못 읽으면 아니라고 본다 */
  }
  return false;
}

const byPath = new Map<string, DataNotice>();
const listeners = new Set<() => void>();
const EMPTY: DataNotice = {};

export function reportDataNotice(res: Response) {
  const cutoff = res.headers.get('X-Data-Cutoff') ?? undefined;
  const grant = res.headers.get('X-Data-Grant') ?? undefined;
  if (!cutoff && !grant) return;
  const path = window.location.pathname;
  const prev = byPath.get(path);
  const old = !!cutoff && asksBefore(res.url, cutoff);
  if (prev?.cutoff === cutoff && prev?.grant === grant && !old) return;
  byPath.set(path, { cutoff, grant, oldAsked: old ? Date.now() : prev?.oldAsked });
  listeners.forEach((l) => l());
}

/** 승인 상태가 바뀌면(요청·승인) 안내를 지운다 — 다시 불러오면 새로 채워진다 */
export function clearDataNotices() {
  byPath.clear();
  listeners.forEach((l) => l());
}

export function useDataNotice(path: string): DataNotice {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => byPath.get(path) ?? EMPTY,
  );
}
