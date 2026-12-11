import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api, ApiError } from '@web/lib/api';
import type { FieldWorkOrder } from '@web/field/fieldTypes';

interface Ctx {
  works: FieldWorkOrder[] | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}
const CrewCtx = createContext<Ctx | undefined>(undefined);

export function useCrew(): Ctx {
  const c = useContext(CrewCtx);
  if (!c) throw new Error('useCrew must be used within CrewDataProvider');
  return c;
}

/**
 * 내 작업 목록 — 홈·내 작업·캘린더가 같은 목록을 본다.
 * 서버가 범위를 정한다: 직원은 내가 배정된 작업, 전속업체 계정은 우리 업체 작업.
 * 앱으로 돌아올 때(화면이 다시 보일 때) 조용히 새로 받는다.
 */
export function CrewDataProvider({ children }: { children: ReactNode }) {
  const [works, setWorks] = useState<FieldWorkOrder[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  const load = useCallback(async (quiet = false) => {
    const mine = ++seq.current;
    if (!quiet) setLoading(true);
    try {
      const rows = await api<FieldWorkOrder[]>('/field/work-orders');
      if (mine !== seq.current) return;
      setWorks(rows);
      setError(null);
    } catch (e) {
      if (mine !== seq.current) return;
      if (!quiet) setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  return (
    <CrewCtx.Provider value={{ works, loading, error, reload: () => load() }}>
      {children}
    </CrewCtx.Provider>
  );
}
