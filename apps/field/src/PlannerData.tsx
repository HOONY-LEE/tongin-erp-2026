import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api, ApiError } from '@web/lib/api';
import type { PlannerLead } from './plannerTypes';

export type LeadScope = 'mine' | 'org';
const SCOPE_KEY = 'tongin_planner_scope';

interface Ctx {
  leads: PlannerLead[] | null;
  loading: boolean;
  error: string | null;
  scope: LeadScope;
  setScope: (s: LeadScope) => void;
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

const readScope = (): LeadScope => {
  try {
    return localStorage.getItem(SCOPE_KEY) === 'org' ? 'org' : 'mine';
  } catch {
    return 'mine';
  }
};

/**
 * 내 접수 목록 — 홈·견적관리·캘린더가 같은 목록을 본다(한 번 받아 같이 쓴다).
 * 앱으로 돌아올 때(화면이 다시 보일 때) 조용히 새로 받는다.
 */
export function PlannerDataProvider({ children }: { children: ReactNode }) {
  const [leads, setLeads] = useState<PlannerLead[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scope, setScopeState] = useState<LeadScope>(readScope);
  const seq = useRef(0);

  const load = useCallback(async (s: LeadScope, quiet = false) => {
    const mine = ++seq.current;
    if (!quiet) setLoading(true);
    try {
      const rows = await api<PlannerLead[]>(`/planner/leads?scope=${s}`);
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
    void load(scope);
  }, [load, scope]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load(scope, true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load, scope]);

  const setScope = (s: LeadScope) => {
    try {
      localStorage.setItem(SCOPE_KEY, s);
    } catch {
      /* 저장 못 해도 이번 화면엔 적용 */
    }
    setScopeState(s);
  };

  const patch = useCallback(
    (lead: PlannerLead) =>
      setLeads((prev) => prev && prev.map((l) => (l.id === lead.id ? { ...l, ...lead } : l))),
    [],
  );

  return (
    <PlannerCtx.Provider
      value={{ leads, loading, error, scope, setScope, reload: () => load(scope), patch }}
    >
      {children}
    </PlannerCtx.Provider>
  );
}
