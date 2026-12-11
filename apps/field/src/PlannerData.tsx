import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api, ApiError } from '@web/lib/api';
import type { PlannerLead } from './plannerTypes';

interface Ctx {
  leads: PlannerLead[] | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  /** 상세에서 바뀐 한 건을 목록에 반영 */
  patch: (lead: PlannerLead) => void;
}
const PlannerCtx = createContext<Ctx | undefined>(undefined);

export function usePlanner(): Ctx {
  const c = useContext(PlannerCtx);
  if (!c) throw new Error('usePlanner must be used within PlannerDataProvider');
  return c;
}

/**
 * 내 접수 목록(내가 담당 플래너인 접수) — 홈·견적관리·캘린더가 같은 목록을 본다(한 번 받아 같이 쓴다).
 * 앱으로 돌아올 때(화면이 다시 보일 때) 조용히 새로 받는다.
 */
export function PlannerDataProvider({ children }: { children: ReactNode }) {
  const [leads, setLeads] = useState<PlannerLead[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  const load = useCallback(async (quiet = false) => {
    const mine = ++seq.current;
    if (!quiet) setLoading(true);
    try {
      const rows = await api<PlannerLead[]>('/planner/leads?scope=mine');
      if (mine !== seq.current) return;
      setLeads(rows);
      setError(null);
    } catch (e) {
      if (mine !== seq.current) return;
      // 조용한 새로고침이 실패하면 보던 목록을 그대로 둔다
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

  const patch = useCallback(
    (lead: PlannerLead) =>
      setLeads((prev) => prev && prev.map((l) => (l.id === lead.id ? { ...l, ...lead } : l))),
    [],
  );

  return (
    <PlannerCtx.Provider value={{ leads, loading, error, reload: () => load(), patch }}>
      {children}
    </PlannerCtx.Provider>
  );
}
