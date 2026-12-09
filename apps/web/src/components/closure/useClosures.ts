import { useCallback, useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { useAuth } from '../../auth/AuthContext';
import { useOrgScope } from '../../lib/useOrgScope';
import { useOrgUnits } from '../../lib/orgUnits';

export interface Closure {
  id: string;
  date: string;
  orgUnitId: string | null;
  orgName: string | null;
  /** CLOSED 마감 | SOON 마감 예정 */
  kind: 'CLOSED' | 'SOON';
  memo: string | null;
  /** 마감을 건 사람·때 */
  byName?: string | null;
  at?: string;
}
/** 마감 기록 — 누가 언제 마감/여유로 바꿨는지 */
export interface ClosureLog {
  id: string;
  date: string;
  orgUnitId: string | null;
  orgName: string | null;
  action: 'CLOSED' | 'OPEN';
  byName: string | null;
  at: string;
}
export interface ClosureData {
  closures: Closure[];
  counts: { date: string; leads: number }[];
}

/** YYYY-MM의 달력 칸 — 일요일부터, 앞뒤 달 날짜로 6주(42칸) */
export function monthGrid(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const start = new Date(first.getTime() - first.getUTCDay() * 86400_000);
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start.getTime() + i * 86400_000);
    return { date: d.toISOString().slice(0, 10), inMonth: d.getUTCMonth() === m - 1, dow: i % 7 };
  });
}
export const thisMonth = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 7);
export const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
export const shiftMonth = (ym: string, n: number) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};

/** 마감 예정(SOON)은 더 쓰지 않는다 — 예전에 걸어 둔 것도 마감/여유만 보이게 뺀다 */
export const closedOnly = (d: ClosureData): ClosureData => ({
  ...d,
  closures: d.closures.filter((c) => c.kind !== 'SOON'),
});

/** 한 달(달력 6주) 마감·이사 건수 */
export function useClosures(ym: string, orgUnitId?: string | null) {
  const [data, setData] = useState<ClosureData | null>(null);
  const load = useCallback(async () => {
    const g = monthGrid(ym);
    try {
      setData(
        closedOnly(
          await api<ClosureData>(
            `/move-closures?from=${g[0].date}&to=${g[g.length - 1].date}${orgUnitId ? `&orgUnitId=${orgUnitId}` : ''}`,
          ),
        ),
      );
    } catch {
      setData({ closures: [], counts: [] });
    }
  }, [ym, orgUnitId]);
  useEffect(() => {
    void load();
  }, [load]);
  return { data, reload: load };
}

/**
 * 마감 권한 — LEAD.CLOSURE가 있으면 본사 소속(지점이 아닌 조직)은 모든 지점·전체,
 * 지점 소속은 자기 지점만(서버 closureScope와 같은 규칙). branches = 고를 수 있는 활성 지점.
 */
export function useClosureRights() {
  const { can, user } = useAuth();
  const scope = useOrgScope();
  const { unrestricted } = scope;
  // 직원 소속 조직(없으면 권한 범위의 조직)
  const ownOrgId = user?.employeeOrgUnitId || scope.ownOrgId;
  const { units } = useOrgUnits();
  const own = units.find((u) => u.id === ownOrgId);
  const hq = unrestricted || (!!own && own.type !== 'BRANCH');
  const branches = units
    .filter((u) => u.type === 'BRANCH' && u.isActive)
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const canEdit = (orgUnitId: string | null) =>
    can('LEAD.CLOSURE') && (hq || (!!orgUnitId && orgUnitId === ownOrgId));
  return { hq, ownOrgId, branches, canEdit, can: can('LEAD.CLOSURE') };
}
