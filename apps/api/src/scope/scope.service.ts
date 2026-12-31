import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PERMISSION_WILDCARD, type AuthPrincipal } from '@tongin/shared';
import { PrismaService } from '../prisma/prisma.service';

/** 조직 트리 캐시 유지 시간 */
const ORG_TREE_TTL_MS = 60_000;

type LeadTeam = { view: string; orgs: string[]; emps: string[] };

/** 팀이 보는 접수 갈래(org_unit.lead_view) — desk_kind는 옛 CS에서 맡았던 팀 */
const LEAD_VIEWS: Record<string, Prisma.LeadWhereInput[]> = {
  B2B: [{ serviceLine: 'B2B_MOVING' }, { deskKind: 'B2B' }],
  MOVEJE: [{ source: 'MOVEJE' }, { deskKind: 'MOVEJE' }],
  PARTNER: [
    { source: { in: ['PARTNER', 'EXCLUSIVE'] } },
    { partnerId: { not: null } },
    { deskKind: 'ALLY' },
  ],
};

/**
 * APP-02: 조직 데이터범위 스코프.
 * 슈퍼관리자('*')·ALL 스코프 = 제한 없음(null). 그 외 ORG 스코프는 해당 조직 + 하위까지.
 */
@Injectable()
export class ScopeService {
  private leadTeam: { at: number; value: Promise<Map<string, LeadTeam>> } | null = null;
  private tree: { at: number; value: Promise<Map<string, string[]>> } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /** 접근 가능한 orgUnitId 목록. null = 무제한(전체 조회). [] = 조회 가능 조직 없음. */
  async orgScopeIds(principal?: AuthPrincipal | null): Promise<string[] | null> {
    if (!principal) return null;
    if (principal.permissions.includes(PERMISSION_WILDCARD)) return null;
    if (principal.scopes.some((s) => s.dataScope === 'ALL')) return null;

    const base = principal.scopes
      .filter((s) => s.dataScope === 'ORG' && s.orgScopeId)
      .map((s) => s.orgScopeId as string);
    if (!base.length) return [];

    return this.withDescendants(base);
  }

  /**
   * 팀마다 볼 수 있는 접수 — 소속 조직의 org_unit.lead_view를 따른다. null = 좁히지 않음(고객관리부·경영관리 등).
   * B2B(기업이전) · MOVEJE(무브제) · PARTNER(제휴·전속) = 그 갈래의 접수 + 자기 팀이 맡은 접수,
   * PLANNER(홈플래너) = 자기가 플래너나 담당자인 접수만.
   * 조직 범위(orgScopeIds)와는 따로 걸린다 — 둘 다 맞아야 보인다. 견적·계약·고객 정산도 같은 조건을 쓴다.
   */
  async leadView(principal?: AuthPrincipal | null): Promise<Prisma.LeadWhereInput | null> {
    if (!principal?.employeeOrgUnitId) return null;
    if (principal.permissions.includes(PERMISSION_WILDCARD)) return null;
    const team = (await this.leadTeams()).get(principal.employeeOrgUnitId);
    if (!team) return null;
    if (team.view === 'PLANNER') {
      const me = principal.employeeId;
      if (!me) return { id: { in: [] } };
      return { OR: [{ plannerEmpId: me }, { ownerEmpId: me }] };
    }
    return {
      OR: [
        ...(LEAD_VIEWS[team.view] ?? []),
        { orgUnitId: { in: team.orgs } },
        { ownerEmpId: { in: team.emps } },
        { plannerEmpId: { in: team.emps } },
      ],
    };
  }

  /**
   * 내가 볼 수 있는 접수 — 조직 범위(orgScopeIds)와 팀 갈래(leadView)를 함께. null = 좁히지 않음.
   * 접수에 딸린 기록(고객 이력·챗봇 대화)을 거를 때 쓴다.
   */
  async leadLimit(principal?: AuthPrincipal | null): Promise<Prisma.LeadWhereInput | null> {
    const [ids, view] = await Promise.all([this.orgScopeIds(principal), this.leadView(principal)]);
    if (ids === null) return view;
    return { AND: [{ orgUnitId: { in: ids } }, ...(view ? [view] : [])] };
  }

  /** 홈플래너는 자기 접수의 고객만 — 고객 목록·상세. null = 좁히지 않음 */
  async customerView(principal?: AuthPrincipal | null): Promise<Prisma.CustomerWhereInput | null> {
    if (!principal?.employeeOrgUnitId) return null;
    const view = await this.leadView(principal);
    const team = view && (await this.leadTeams()).get(principal.employeeOrgUnitId);
    return team?.view === 'PLANNER' ? { leads: { some: view! } } : null;
  }

  /** 이 접수가 내 팀이 볼 수 있는 접수인지 — 견적·계약·입금 확인처럼 한 건을 여는 자리 */
  async assertLeadView(leadId: string, principal?: AuthPrincipal | null) {
    const view = await this.leadView(principal);
    if (view && !(await this.prisma.lead.count({ where: { AND: [{ id: leadId }, view] } })))
      throw new ForbiddenException('우리 팀이 맡은 접수만 볼 수 있습니다.');
  }

  /** 조직 id → 접수를 좁혀 보는 팀(하위 조직 포함)과 그 직원 — 60초 기억 */
  private leadTeams() {
    const now = Date.now();
    if (this.leadTeam && now - this.leadTeam.at < ORG_TREE_TTL_MS) return this.leadTeam.value;
    const value = (async () => {
      const roots = await this.prisma.orgUnit.findMany({
        where: { leadView: { not: null } },
        select: { id: true, leadView: true },
      });
      const map = new Map<string, LeadTeam>();
      for (const root of roots) {
        const orgs = await this.withDescendants([root.id]);
        const emps = await this.prisma.employee.findMany({
          where: { orgUnitId: { in: orgs } },
          select: { id: true },
        });
        const team = { view: root.leadView!, orgs, emps: emps.map((e) => e.id) };
        for (const o of orgs) if (o === root.id || !map.has(o)) map.set(o, team);
      }
      return map;
    })();
    const entry = { at: now, value };
    this.leadTeam = entry;
    value.catch(() => {
      if (this.leadTeam === entry) this.leadTeam = null;
    });
    return value;
  }

  /**
   * 본문으로 받은 고객 id가 내 범위인지 — 접수·A/S·주문에 다른 지점 고객을 잇고 목록에서 이름·번호를 읽지 못하게.
   * 담당 지점이 범위 안이거나 아직 담당 지점이 없는 고객(null)만.
   */
  async assertCustomer(customerId: string | null | undefined, principal?: AuthPrincipal) {
    if (!customerId) return;
    const ids = await this.orgScopeIds(principal);
    if (ids === null) return;
    const c = await this.prisma.customer.findUnique({
      where: { id: customerId },
      select: { ownerOrgId: true },
    });
    if (!c) throw new BadRequestException('고객을 목록에서 다시 골라 주세요.');
    if (c.ownerOrgId && !ids.includes(c.ownerOrgId)) {
      throw new ForbiddenException('소속 지점의 고객만 다룰 수 있습니다.');
    }
  }

  /** 본문으로 받은 계약 id가 내 범위 조직의 계약인지 */
  async assertContract(contractId: string | null | undefined, principal?: AuthPrincipal) {
    if (!contractId) return;
    const ids = await this.orgScopeIds(principal);
    if (ids === null) return;
    const c = await this.prisma.contract.findUnique({
      where: { id: contractId },
      select: { orgUnitId: true },
    });
    if (!c) throw new BadRequestException('계약을 목록에서 다시 골라 주세요.');
    if (!ids.includes(c.orgUnitId)) {
      throw new ForbiddenException('소속 조직의 계약만 다룰 수 있습니다.');
    }
  }

  /** 주어진 조직들 + 모든 하위 조직 id (BFS). 조직 트리는 한 번 읽어 메모리에서 돈다. */
  async withDescendants(roots: string[]): Promise<string[]> {
    const children = await this.childrenMap();
    const all = new Set(roots);
    let frontier = [...roots];
    while (frontier.length) {
      frontier = frontier.flatMap((id) => children.get(id) ?? []).filter((id) => !all.has(id));
      frontier.forEach((id) => all.add(id));
    }
    return [...all];
  }

  /** 이 조직 + 위로 올라가는 모든 상위 조직 id(공지: 상위 조직에 건 공지도 하위 사람이 본다) */
  async withAncestors(orgUnitId: string): Promise<string[]> {
    const children = await this.childrenMap();
    const parent = new Map<string, string>();
    for (const [p, list] of children) for (const c of list) parent.set(c, p);
    const out = [orgUnitId];
    for (let cur = parent.get(orgUnitId); cur && !out.includes(cur); cur = parent.get(cur)) {
      out.push(cur);
    }
    return out;
  }

  /**
   * 부모 id → 자식 id 목록. 예전엔 조직 깊이만큼 쿼리를 순서대로 보냈다(DB 왕복 ~200ms × 3~4).
   * 조직은 100여 행이라 통째로 읽어 60초 캐시하고, 조직을 고치면 invalidateOrgTree()로 비운다.
   */
  private childrenMap(): Promise<Map<string, string[]>> {
    const now = Date.now();
    if (this.tree && now - this.tree.at < ORG_TREE_TTL_MS) return this.tree.value;
    const value = this.prisma.orgUnit
      .findMany({ select: { id: true, parentId: true } })
      .then((rows) => {
        const map = new Map<string, string[]>();
        for (const r of rows) {
          if (!r.parentId) continue;
          const list = map.get(r.parentId);
          if (list) list.push(r.id);
          else map.set(r.parentId, [r.id]);
        }
        return map;
      });
    const entry = { at: now, value };
    this.tree = entry;
    // 실패한 조회는 담아 두지 않는다
    value.catch(() => {
      if (this.tree === entry) this.tree = null;
    });
    return value;
  }

  /** 조직을 만들거나 고치거나 지우면 부른다(org-unit.service). */
  invalidateOrgTree(): void {
    this.tree = null;
  }
}
