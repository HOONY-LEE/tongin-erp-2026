import { useCallback, useEffect, useState } from 'react';
import { api } from '@web/lib/api';

/** 대표 — 승인 권한을 직접 가진 사람만(최고 관리자의 '전체 권한'으로는 승인하지 못한다) */
export const isApprover = (user?: { permissions: string[] } | null) =>
  !!user?.permissions.includes('DATA_ACCESS.APPROVE');

/** 새 요청이 왔을 때(푸시)·앱으로 돌아왔을 때 다시 받는다 */
export function useReload(load: () => void, on: boolean) {
  useEffect(() => {
    if (!on) return;
    load();
    const seen = () => document.visibilityState === 'visible' && load();
    const push = (e: MessageEvent<{ type?: string }>) => e.data?.type === 'approval' && load();
    document.addEventListener('visibilitychange', seen);
    navigator.serviceWorker?.addEventListener('message', push);
    return () => {
      document.removeEventListener('visibilitychange', seen);
      navigator.serviceWorker?.removeEventListener('message', push);
    };
  }, [load, on]);
}

/** 기다리는 승인 요청 수 — 홈 카드 */
export function useApprovalCount(on: boolean) {
  const [n, setN] = useState(0);
  const load = useCallback(() => {
    api<unknown[]>('/data-access/requests?status=PENDING')
      .then((r) => setN(r.length))
      .catch(() => undefined);
  }, []);
  useReload(load, on);
  return n;
}
