import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { ROLE_TOSS, territoryCandidates, type AuthPrincipal } from '@tongin/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { EventBusService } from '../../events/event-bus.service';
import { ScopeService } from '../../scope/scope.service';
import { BranchTerritoryService } from '../branch-territory/branch-territory.service';
import { AreaRankService } from '../branch-territory/area-rank';
import { SIGUNGU_CENTER } from '../branch-territory/sigungu-centers';
import { PrincipalCache } from '../../auth/principal-cache.service';
import { assignRule } from './assign-rule.state';
import { leadName } from '../../common/lead-name';

/** 추천을 만드는 데 필요한 접수 정보 — 자동 배정 시험은 출발지·이사 날짜만 넣은 가짜 접수를 쓴다 */
export interface TossLead {
  moveDate: Date | null;
  fromSido: string | null;
  fromSigungu: string | null;
  fromDong: string | null;
  fromAddr: string | null;
  fromAddrDetail: string | null;
  fromLat: number | null;
  fromLng: number | null;
  rejectedFromOrgId: string | null;
  plannerEmpId: string | null;
  /** 제휴·전속 — 전속 견적은 본사에서만 한다 */
  partner?: { type: string } | null;
  /** 접수경로 — 옛 접수는 업체 없이 경로만 '전속'인 것이 많다 */
  source?: string | null;
}

/** 전속 접수인가 — 견적은 본사 플래너만(작업 토스는 지점으로 가능). 제휴는 견적·작업 모두 지점 가능 */
export const hqEstimateOnly = (l: Pick<TossLead, 'partner' | 'source'>) =>
  l.partner ? l.partner.type === 'EXCLUSIVE' : l.source === 'EXCLUSIVE';

/** 두 점 사이 거리(km) — 지구를 공으로 보고 계산 */
function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

type Pt = { lat: number; lng: number };
const pt = (c: [number, number]): Pt => ({ lat: c[0], lng: c[1] });

/** 주소(시도·시군구)의 가운데 — 구가 없는 시('수원시')는 그 시 구들의 평균 */
function regionCenter(sido?: string | null, sigungu?: string | null): Pt | null {
  for (const k of territoryCandidates(sido, sigungu))
    if (SIGUNGU_CENTER[k]) return pt(SIGUNGU_CENTER[k]);
  const g = (sigungu ?? '').trim();
  if (!sido || !g) return null;
  const parts = Object.entries(SIGUNGU_CENTER).filter(([k]) =>
    k.startsWith(`${sido.trim()}|${g} `),
  );
  if (!parts.length) return null;
  return {
    lat: parts.reduce((s, [, c]) => s + c[0], 0) / parts.length,
    lng: parts.reduce((s, [, c]) => s + c[1], 0) / parts.length,
  };
}

export interface BranchSuggestion {
  orgUnitId: string;
  name: string;
  addr: string | null;
  /** 출발지에서 지점 담당 구역(가장 가까운 시·군·구 가운데)까지(km, 직선) — 모르면 null */
  distanceKm: number | null;
  /** 이사 날짜에 마감 */
  closed: boolean;
  /** 출발지 구역을 맡은 지점(지점 담당 영역) */
  territory: boolean;
  /** 출발지 지역 순위표에서의 순위(없으면 null) */
  areaRank: number | null;
  /** 이 접수를 반려했던 지점 */
  rejected: boolean;
  /** 가맹점 순위(1부터, 순위표에 없으면 null) */
  rank: number | null;
  /** 지도에 찍을 위치(출발지에서 가장 가까운 담당 구역 가운데·지점 좌표) — 모르면 null */
  lat: number | null;
  lng: number | null;
}

/**
 * 지점에 넘기기(견적 토스) — 본사에 있는 접수(새 접수·반려 건)를 사람이 골라 가맹점에 넘긴다.
 * 출발지에서 가까운 지점 순으로 추천하고, 이사 날짜에 마감한 지점·반려했던 지점을 표시한다.
 * 마감한 지점에는 넘길 수 없다.
 */
@Injectable()
export class LeadTossService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
    private readonly scope: ScopeService,
    private readonly territory: BranchTerritoryService,
    private readonly areaRank: AreaRankService,
  ) {}

  private async hqLead(id: string, p: AuthPrincipal) {
    // 넘기기는 본사(범위 제한 없음)만
    if ((await this.scope.orgScopeIds(p)) !== null)
      throw new ForbiddenException('본사에서만 지점에 넘길 수 있습니다.');
    return this.loadLead(id);
  }

  /** 넘기기·추천에 쓰는 접수(범위 확인 없이 — 자동 배정도 쓴다) */
  async loadLead(id: string) {
    const lead = await this.prisma.lead.findUnique({
      where: { id },
      select: {
        id: true,
        leadNo: true,
        status: true,
        orgUnitId: true,
        moveDate: true,
        fromSido: true,
        fromSigungu: true,
        fromDong: true,
        fromAddr: true,
        fromAddrDetail: true,
        fromLat: true,
        fromLng: true,
        rejectedAt: true,
        rejectedFromOrgId: true,
        ownerEmpId: true,
        plannerEmpId: true,
        source: true,
        partner: { select: { type: true } },
      },
    });
    if (!lead) throw new BadRequestException('접수를 찾을 수 없습니다.');
    return lead;
  }

  /** 이 날짜에 마감한 지점(전체 마감이면 'ALL') */
  private async closedOn(date: Date | null): Promise<Set<string> | 'ALL'> {
    if (!date) return new Set();
    const rows = await this.prisma.moveClosure.findMany({
      where: { date, kind: 'CLOSED' },
      select: { orgUnitId: true },
    });
    if (rows.some((r) => r.orgUnitId === null)) return 'ALL';
    return new Set(rows.map((r) => r.orgUnitId!));
  }

  async suggestions(id: string, p: AuthPrincipal) {
    return this.suggestionsFor(await this.hqLead(id, p));
  }

  /**
   * 추천 목록 — 접수(또는 자동 배정 시험용 가짜 접수)의 출발지·이사 날짜로 가맹점·플래너 후보를 만든다.
   */
  async suggestionsFor(lead: TossLead) {
    const [branches, closed, owner, areas, ranks, planners, area] = await Promise.all([
      this.prisma.orgUnit.findMany({
        where: {
          type: 'BRANCH',
          isActive: true,
          // 이사 토스 — 리빙(정리수납·청소) 가맹점은 받지 않는다
          AND: [{ OR: [{ branchKind: null }, { branchKind: { not: 'LIVING' } }] }],
          OR: [
            { franchiseInfo: null },
            { franchiseInfo: { status: { notIn: ['SUSPENDED', 'TERMINATED'] } } },
          ],
        },
        select: {
          id: true,
          name: true,
          addr: true,
          lat: true,
          lng: true,
          sido: true,
          sigungu: true,
        },
      }),
      this.closedOn(lead.moveDate),
      this.territory.resolve(lead.fromSido ?? undefined, lead.fromSigungu ?? undefined),
      this.prisma.branchTerritory.findMany({
        select: { orgUnitId: true, sido: true, sigungu: true },
      }),
      this.prisma.tossRank.findMany({
        where: { kind: 'BRANCH' },
        select: { orgUnitId: true, rank: true },
      }),
      this.prisma.tossRank.findMany({
        where: { kind: 'PLANNER', employee: { isActive: true, resignDate: null } },
        orderBy: { rank: 'asc' },
        select: {
          rank: true,
          employee: { select: { id: true, name: true, position: { select: { name: true } } } },
        },
      }),
      this.areaRank.resolve(
        lead.fromSido,
        lead.fromSigungu,
        lead.fromDong,
        [lead.fromAddr, lead.fromAddrDetail].filter(Boolean).join(' '),
      ),
    ]);
    const rankOf = new Map(ranks.map((r) => [r.orgUnitId, r.rank]));
    /** 출발지 지역 순위표(동 → 구)에서의 순위 */
    const areaRankOf = new Map(
      (area?.items ?? []).map((i) => [i.orgUnitId ?? i.employeeId, i.rank]),
    );
    // 플래너 목록 — 순위표(전체·지역)에 없어도 홈플래너 부서 사람은 모두 보여 준다(검색·직접 배정)
    const ranked = new Set(planners.map((r) => r.employee!.id));
    const areaIds = (area?.items ?? []).map((i) => i.employeeId).filter((x): x is string => !!x);
    const empSelect = {
      id: true,
      name: true,
      phone: true,
      email: true,
      photoAt: true,
      position: { select: { name: true } },
      orgUnit: { select: { name: true } },
    } as const;
    const pool = await this.prisma.employee.findMany({
      where: {
        isActive: true,
        resignDate: null,
        orgUnit: { type: { not: 'BRANCH' } },
        OR: [
          { id: { in: [...ranked, ...areaIds] } },
          { orgUnit: { OR: [{ code: 'DEPT-HOME' }, { name: { contains: '플래너' } }] } },
        ],
      },
      select: empSelect,
    });
    // 담당 지역 — 지역별 순위표에 들어 있는 시·군·구(많이 맡은 순)
    const areaRows = pool.length
      ? await this.prisma.areaTossRank.groupBy({
          by: ['employeeId', 'sigungu'],
          where: { employeeId: { in: pool.map((e) => e.id) } },
          _count: true,
        })
      : [];
    const areasOf = new Map<string, { sigungu: string; n: number }[]>();
    for (const r of areaRows)
      areasOf.set(r.employeeId!, [
        ...(areasOf.get(r.employeeId!) ?? []),
        { sigungu: r.sigungu, n: r._count },
      ]);
    const globalRankOf = new Map(planners.map((r) => [r.employee!.id, r.rank as number]));
    // 출발지 — 좌표가 있으면 그대로, 없으면 시·군·구 가운데
    const from: Pt | null =
      lead.fromLat != null && lead.fromLng != null
        ? { lat: lead.fromLat, lng: lead.fromLng }
        : regionCenter(lead.fromSido, lead.fromSigungu);
    // 지점 위치 — 맡은 구역들의 가운데, 지점 좌표, 지점 주소의 구역 중 가장 가까운 것
    const spots = new Map<string, Pt[]>();
    for (const a of areas) {
      const c = SIGUNGU_CENTER[`${a.sido}|${a.sigungu}`];
      if (c) spots.set(a.orgUnitId, [...(spots.get(a.orgUnitId) ?? []), pt(c)]);
    }
    /** 지점의 가장 가까운 위치와 거리 — 출발지를 모르면 지점 좌표·주소 구역 가운데 */
    const placeOf = (b: (typeof branches)[number]): { at: Pt | null; km: number | null } => {
      const own: Pt[] = [];
      if (b.lat != null && b.lng != null) own.push({ lat: b.lat, lng: b.lng });
      const home = regionCenter(b.sido, b.sigungu);
      if (home) own.push(home);
      const list = [...(spots.get(b.id) ?? []), ...own];
      if (!list.length) return { at: null, km: null };
      if (!from) return { at: own[0] ?? list[0], km: null };
      let best = list[0];
      for (const x of list) if (km(from, x) < km(from, best)) best = x;
      return { at: best, km: Math.round(km(from, best) * 10) / 10 };
    };
    const rows: BranchSuggestion[] = branches.map((b) => {
      const place = placeOf(b);
      return {
        orgUnitId: b.id,
        name: b.name,
        addr: b.addr,
        distanceKm: place.km,
        closed: closed === 'ALL' || closed.has(b.id),
        territory: owner?.orgUnitId === b.id,
        areaRank: areaRankOf.get(b.id) ?? null,
        rejected: lead.rejectedFromOrgId === b.id,
        rank: rankOf.get(b.id) ?? null,
        lat: place.at?.lat ?? null,
        lng: place.at?.lng ?? null,
      };
    });
    // 담당 지점 → 가까운 순(거리를 모르면 뒤로) → 이름
    rows.sort(
      (a, b) =>
        Number(b.territory) - Number(a.territory) ||
        (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9) ||
        a.name.localeCompare(b.name, 'ko'),
    );
    const rule = assignRule();
    return {
      /** 토스 창 탭 순서(배정 관리에서 정함) */
      tabs: {
        consult: hqEstimateOnly(lead) ? (['planner'] as const) : rule.consultTabs,
        estimate: rule.estimateTabs,
      },
      /** 전속 — 견적은 본사 플래너에게만 */
      hqEstimateOnly: hqEstimateOnly(lead),
      moveDate: lead.moveDate ? lead.moveDate.toISOString().slice(0, 10) : null,
      hasOrigin: !!from,
      from,
      allClosed: closed === 'ALL',
      branches: rows,
      plannerEmpId: lead.plannerEmpId,
      /** 출발지에 맞은 지역 순위표 — 어느 동(또는 구 전체) 기준인지 */
      area: area
        ? { sido: area.sido, sigungu: area.sigungu, dong: area.dong, level: area.level }
        : null,
      // 그 지역 순위표의 플래너를 순위대로 맨 앞에, 나머지는 전체 순위대로
      planners: pool
        .map((e) => ({
          employeeId: e.id,
          name: e.name,
          position: e.position?.name ?? null,
          employee: {
            id: e.id,
            name: e.name,
            phone: e.phone,
            email: e.email,
            photoAt: e.photoAt?.toISOString() ?? null,
            position: e.position,
            orgUnit: e.orgUnit,
          },
          areas: (areasOf.get(e.id) ?? [])
            .sort((x, y) => y.n - x.n || x.sigungu.localeCompare(y.sigungu, 'ko'))
            .map((x) => x.sigungu),
          rank: globalRankOf.get(e.id) ?? null,
          areaRank: areaRankOf.get(e.id) ?? null,
          territory: areaRankOf.has(e.id),
        }))
        .sort(
          (a, b) =>
            (a.areaRank ?? 1e9) - (b.areaRank ?? 1e9) ||
            (a.rank ?? 1e9) - (b.rank ?? 1e9) ||
            a.name.localeCompare(b.name, 'ko'),
        ),
    };
  }

  /** 지점에 넘긴다 — 담당 지점을 바꾸고 상태를 '견적토스'로. 마감한 지점에는 못 넘긴다 */
  async toss(id: string, orgUnitId: string, p: AuthPrincipal) {
    const lead = await this.hqLead(id, p);
    if (!['RECEIVED', 'CONSULT_TOSS'].includes(lead.status))
      throw new BadRequestException(
        '상담 전(접수·견적토스) 단계의 접수만 지점에 넘길 수 있습니다.',
      );
    if (hqEstimateOnly(lead))
      throw new BadRequestException(
        '전속 견적은 본사에서 합니다. 본사 플래너에게 배정해 주세요(작업 토스는 지점으로 할 수 있습니다).',
      );
    if (lead.orgUnitId === orgUnitId)
      throw new BadRequestException('이미 그 지점에 있는 접수입니다.');
    const org = await this.prisma.orgUnit.findUnique({
      where: { id: orgUnitId },
      select: { type: true, isActive: true, name: true },
    });
    if (!org || org.type !== 'BRANCH' || !org.isActive)
      throw new BadRequestException('운영 중인 지점(가맹점)에만 넘길 수 있습니다.');
    const closed = await this.closedOn(lead.moveDate);
    if (closed === 'ALL' || closed.has(orgUnitId))
      throw new BadRequestException(`${org.name}은(는) 이사 날짜가 마감이라 넘길 수 없습니다.`);
    return this.tossTo(lead, orgUnitId, p.employeeId ?? null);
  }

  /**
   * 견적 토스 실제 처리 — 담당 지점을 바꾸고 상태를 '견적토스'로. 확인(마감·지점)은 부르는 쪽에서 한다.
   * by가 null이면 자동 배정(via)
   */
  async tossTo(
    lead: Awaited<ReturnType<LeadTossService['loadLead']>>,
    orgUnitId: string,
    by: string | null,
    via?: 'auto',
  ) {
    const id = lead.id;
    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.lead.update({
        where: { id },
        data: {
          orgUnitId,
          ownerEmpId: null,
          status: 'CONSULT_TOSS',
          tossedAt: new Date(),
          tossedByEmpId: by,
        },
      });
      await tx.estimate.updateMany({ where: { leadId: id }, data: { orgUnitId } });
      return u;
    });
    await this.eventBus.record({
      aggregateType: 'lead',
      aggregateId: id,
      eventType: 'lead.org_changed',
      payload: {
        leadNo: lead.leadNo,
        orgUnitId,
        fromOrgUnitId: lead.orgUnitId,
        toss: true,
        reassignAfterReject: !!lead.rejectedAt,
        by,
        ...(via && { via }),
      },
    });
    if (lead.status !== 'CONSULT_TOSS')
      await this.eventBus.record({
        aggregateType: 'lead',
        aggregateId: id,
        eventType: 'lead.status_changed',
        payload: {
          from: lead.status,
          to: 'CONSULT_TOSS',
          leadNo: lead.leadNo,
          by,
        },
      });
    return updated;
  }

  /**
   * 토스할 접수 목록 — 견적·작업 토스 메뉴.
   * CONSULT: 본사에 있는 상담 전 접수(새 접수·반려되어 돌아온 건). 본사 플래너가 맡은 건은 뺀다.
   * ESTIMATE: 본사(플래너)가 상담해 계약금까지 들어왔고, 아직 작업이 안 잡힌 건 — 가맹점에 넘길 차례.
   */
  async queue(kind: 'CONSULT' | 'ESTIMATE', p: AuthPrincipal) {
    if ((await this.scope.orgScopeIds(p)) !== null)
      throw new ForbiddenException('본사에서만 볼 수 있습니다.');
    const hq = { orgUnit: { type: { not: 'BRANCH' } } };
    const where =
      kind === 'CONSULT'
        ? { ...hq, status: { in: ['RECEIVED', 'CONSULT_TOSS'] }, plannerEmpId: null }
        : {
            ...hq,
            status: { in: ['CONTRACT_PENDING', 'CONTRACTED'] },
            workOrders: { none: {} },
            contracts: {
              some: {
                status: { not: 'CANCELED' },
                // 배정 관리에서 '계약금 입금 뒤에만'을 끄면 계약 단계면 모두
                ...(assignRule().estimateNeedsDeposit && {
                  payments: { some: { kind: 'DEPOSIT', status: 'PAID' } },
                }),
              },
            },
          };
    const rows = await this.prisma.lead.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 1000,
      select: {
        id: true,
        leadNo: true,
        status: true,
        serviceLine: true,
        fromAddr: true,
        fromAddrDetail: true,
        fromSido: true,
        moveDate: true,
        createdAt: true,
        rejectedAt: true,
        customerName: true,
        customer: { select: { name: true } },
        plannerEmp: { select: { id: true, name: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      leadNo: r.leadNo,
      status: r.status,
      serviceLine: r.serviceLine,
      customerName: leadName(r) ?? '',
      fromAddr: [r.fromAddr, r.fromAddrDetail].filter(Boolean).join(' '),
      fromSido: r.fromSido,
      moveDate: r.moveDate ? r.moveDate.toISOString().slice(0, 10) : null,
      createdAt: r.createdAt,
      rejected: !!r.rejectedAt,
      plannerName: r.plannerEmp?.name ?? null,
    }));
  }

  /**
   * 작업 토스 — 본사가 상담·계약(계약금 입금)까지 한 건을 가맹점에 넘긴다.
   * 접수·견적·계약의 담당 지점을 바꾸고 상태는 그대로(작업은 가맹점이 잡는다). 마감한 지점에는 못 넘긴다.
   */
  async estimateToss(id: string, orgUnitId: string, p: AuthPrincipal) {
    const lead = await this.hqLead(id, p);
    if (!['CONTRACT_PENDING', 'CONTRACTED'].includes(lead.status))
      throw new BadRequestException('계약금이 들어온 계약 단계 접수만 작업 토스할 수 있습니다.');
    const [from, org, paid, works] = await Promise.all([
      this.prisma.orgUnit.findUnique({ where: { id: lead.orgUnitId }, select: { type: true } }),
      this.prisma.orgUnit.findUnique({
        where: { id: orgUnitId },
        select: { type: true, isActive: true, name: true },
      }),
      this.prisma.payment.count({
        where: {
          kind: 'DEPOSIT',
          status: 'PAID',
          contract: { leadId: id, status: { not: 'CANCELED' } },
        },
      }),
      this.prisma.workOrder.count({ where: { leadId: id } }),
    ]);
    if (!from || from.type === 'BRANCH')
      throw new BadRequestException('본사에 있는 접수만 작업 토스할 수 있습니다.');
    if (!paid && assignRule().estimateNeedsDeposit)
      throw new BadRequestException('계약금이 들어온 뒤에 작업 토스할 수 있습니다.');
    if (works) throw new BadRequestException('이미 작업이 잡힌 접수입니다.');
    if (!org || org.type !== 'BRANCH' || !org.isActive)
      throw new BadRequestException('운영 중인 지점(가맹점)에만 넘길 수 있습니다.');
    const closed = await this.closedOn(lead.moveDate);
    if (closed === 'ALL' || closed.has(orgUnitId))
      throw new BadRequestException(`${org.name}은(는) 이사 날짜가 마감이라 넘길 수 없습니다.`);
    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.lead.update({
        where: { id },
        data: { orgUnitId, tossedAt: new Date(), tossedByEmpId: p.employeeId ?? null },
      });
      await tx.estimate.updateMany({ where: { leadId: id }, data: { orgUnitId } });
      await tx.contract.updateMany({ where: { leadId: id }, data: { orgUnitId } });
      return u;
    });
    await this.eventBus.record({
      aggregateType: 'lead',
      aggregateId: id,
      eventType: 'lead.org_changed',
      payload: {
        leadNo: lead.leadNo,
        orgUnitId,
        fromOrgUnitId: lead.orgUnitId,
        toss: true,
        tossKind: 'ESTIMATE',
        by: p.employeeId ?? null,
      },
    });
    return updated;
  }

  /**
   * 본사 플래너에게 상담 배정 — 접수는 본사에 두고 담당자만 정한다(순위표에 없어도 재직 중인 본사 직원이면 된다).
   * 누가 언제 넘겼는지 토스 기록을 남긴다.
   */
  async assignPlanner(id: string, employeeId: string, p: AuthPrincipal) {
    const lead = await this.hqLead(id, p);
    if (!['RECEIVED', 'CONSULT_TOSS'].includes(lead.status))
      throw new BadRequestException('상담 전(접수·견적토스) 단계의 접수만 배정할 수 있습니다.');
    const hq = await this.prisma.orgUnit.findUnique({
      where: { id: lead.orgUnitId },
      select: { type: true },
    });
    if (!hq || hq.type === 'BRANCH')
      throw new BadRequestException('본사에 있는 접수만 본사 플래너에게 배정할 수 있습니다.');
    // 순위표에 없어도 재직 중인 본사 직원이면 배정할 수 있다(순위는 추천 순서일 뿐)
    const target = await this.prisma.employee.findFirst({
      where: {
        id: employeeId,
        isActive: true,
        resignDate: null,
        orgUnit: { type: { not: 'BRANCH' } },
      },
      select: { name: true },
    });
    if (!target) throw new BadRequestException('재직 중인 본사 직원만 배정할 수 있습니다.');
    if (lead.plannerEmpId === employeeId)
      throw new BadRequestException('이미 그 플래너가 맡은 접수입니다.');
    // 상담 담당(고객관리부)은 그대로 두고 견적 담당(플래너)만 정한다. 아직 견적사원이 없는 견적에도 넣는다
    const updated = await this.prisma.lead.update({
      where: { id },
      data: {
        plannerEmpId: employeeId,
        tossedAt: new Date(),
        tossedByEmpId: p.employeeId ?? null,
      },
    });
    await this.prisma.estimate.updateMany({
      where: { leadId: id, estimatorEmpId: null },
      data: { estimatorEmpId: employeeId },
    });
    await this.eventBus.record({
      aggregateType: 'lead',
      aggregateId: id,
      eventType: 'lead.planner_assigned',
      payload: {
        leadNo: lead.leadNo,
        plannerEmpId: employeeId,
        fromPlannerEmpId: lead.plannerEmpId ?? null,
        orgUnitId: lead.orgUnitId,
        by: p.employeeId ?? null,
      },
    });
    return updated;
  }
}

/** 토스 권한 — 대표가 '토스 권한' 그룹에 사람을 넣고 뺀다 */
@Injectable()
export class TossHolderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
    private readonly principals: PrincipalCache,
  ) {}

  private async role() {
    const r = await this.prisma.role.findUnique({ where: { code: ROLE_TOSS } });
    if (!r) throw new BadRequestException('토스 권한 그룹이 없어요.');
    return r;
  }

  /** 지금 토스 권한을 가진 사람 */
  async list() {
    const role = await this.role();
    const rows = await this.prisma.userRole.findMany({
      where: { roleId: role.id, user: { isActive: true } },
      select: {
        user: {
          select: {
            id: true,
            loginId: true,
            employee: {
              select: {
                id: true,
                name: true,
                position: { select: { name: true, sortOrder: true } },
                orgUnit: { select: { name: true } },
              },
            },
          },
        },
      },
    });
    return rows
      .map((r) => ({
        userId: r.user.id,
        employeeId: r.user.employee?.id ?? null,
        name: r.user.employee?.name ?? r.user.loginId,
        position: r.user.employee?.position?.name ?? null,
        positionOrder: r.user.employee?.position?.sortOrder ?? null,
        orgName: r.user.employee?.orgUnit?.name ?? null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  }

  /** 고를 수 있는 사람 — 로그인 계정이 있는 재직 중인 본사 직원(지점 소속 제외) */
  async candidates() {
    const emps = await this.prisma.employee.findMany({
      where: {
        resignDate: null,
        appUsers: { some: { isActive: true } },
        orgUnit: { type: { not: 'BRANCH' } },
      },
      select: {
        id: true,
        name: true,
        position: { select: { name: true } },
        orgUnit: { select: { name: true } },
      },
      orderBy: { name: 'asc' },
      take: 1000,
    });
    return emps.map((e) => ({
      employeeId: e.id,
      name: e.name,
      position: e.position?.name ?? null,
      orgName: e.orgUnit?.name ?? null,
    }));
  }

  /** 토스 권한을 줄 사람(직원)을 정한다 — 계정이 있는 직원만 */
  async set(p: AuthPrincipal, employeeIds: string[]) {
    const role = await this.role();
    const users = await this.prisma.appUser.findMany({
      where: { employeeId: { in: employeeIds }, isActive: true },
      select: { id: true, employeeId: true },
    });
    const missing = employeeIds.filter((id) => !users.some((u) => u.employeeId === id));
    if (missing.length) throw new BadRequestException('로그인 계정이 없는 직원이 있어요.');
    const keep = new Set(users.map((u) => u.id));
    const current = await this.prisma.userRole.findMany({
      where: { roleId: role.id },
      select: { id: true, userId: true },
    });
    const removed = current.filter((c) => !keep.has(c.userId));
    const added = [...keep].filter((u) => !current.some((c) => c.userId === u));
    await this.prisma.$transaction([
      this.prisma.userRole.deleteMany({ where: { id: { in: removed.map((r) => r.id) } } }),
      ...added.map((userId) =>
        this.prisma.userRole.create({
          data: { userId, roleId: role.id, dataScope: 'ALL', orgScopeId: null },
        }),
      ),
    ]);
    // 바뀐 사람의 권한이 바로 반영되게
    for (const u of [...added, ...removed.map((r) => r.userId)]) this.principals.invalidateUser(u);
    if (added.length || removed.length)
      await this.eventBus.record({
        aggregateType: 'role',
        aggregateId: role.id,
        eventType: 'role.members_changed',
        payload: {
          role: ROLE_TOSS,
          added,
          removed: removed.map((r) => r.userId),
          by: p.employeeId ?? null,
        },
      });
    return this.list();
  }
}

export type TossRankKind = 'BRANCH' | 'PLANNER';

/** 배정 순위표 — 가맹점 순위(BRANCH)·본사 플래너 순위(PLANNER). 토스 권한이 있는 사람이 고친다 */
@Injectable()
export class TossRankService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
    private readonly holders: TossHolderService,
  ) {}

  async list(kind: TossRankKind) {
    const rows = await this.prisma.tossRank.findMany({
      where: { kind },
      orderBy: { rank: 'asc' },
      select: {
        rank: true,
        orgUnit: { select: { id: true, name: true, addr: true, isActive: true } },
        employee: {
          select: {
            id: true,
            name: true,
            resignDate: true,
            isActive: true,
            position: { select: { name: true } },
            orgUnit: { select: { name: true } },
          },
        },
      },
    });
    return rows.map((r) =>
      kind === 'BRANCH'
        ? {
            id: r.orgUnit!.id,
            name: r.orgUnit!.name,
            sub: r.orgUnit!.addr,
            inactive: !r.orgUnit!.isActive,
            rank: r.rank,
          }
        : {
            id: r.employee!.id,
            name: r.employee!.name,
            sub: [r.employee!.position?.name, r.employee!.orgUnit?.name]
              .filter(Boolean)
              .join(' · '),
            inactive: !r.employee!.isActive || !!r.employee!.resignDate,
            rank: r.rank,
          },
    );
  }

  /** 순위표에 넣을 수 있는 것 — 가맹점: 운영 중인 지점, 플래너: 계정 있는 본사 직원 */
  async candidates(kind: TossRankKind) {
    if (kind === 'PLANNER')
      return (await this.holders.candidates()).map((e) => ({
        id: e.employeeId,
        name: e.name,
        sub: [e.position, e.orgName].filter(Boolean).join(' · '),
      }));
    const units = await this.prisma.orgUnit.findMany({
      where: { type: 'BRANCH', isActive: true },
      select: { id: true, name: true, addr: true },
      orderBy: { name: 'asc' },
    });
    return units.map((u) => ({ id: u.id, name: u.name, sub: u.addr }));
  }

  /** 순위를 통째로 정한다 — ids 순서가 곧 1위, 2위… */
  async set(p: AuthPrincipal, kind: TossRankKind, ids: string[]) {
    if (new Set(ids).size !== ids.length)
      throw new BadRequestException('같은 항목이 두 번 들어 있어요.');
    if (kind === 'BRANCH') {
      const n = await this.prisma.orgUnit.count({ where: { id: { in: ids }, type: 'BRANCH' } });
      if (n !== ids.length) throw new BadRequestException('지점(가맹점)만 넣을 수 있어요.');
    } else {
      const n = await this.prisma.employee.count({
        where: { id: { in: ids }, orgUnit: { type: { not: 'BRANCH' } } },
      });
      if (n !== ids.length) throw new BadRequestException('본사 직원만 넣을 수 있어요.');
    }
    const key = kind === 'BRANCH' ? 'orgUnitId' : 'employeeId';
    await this.prisma.$transaction([
      this.prisma.tossRank.deleteMany({ where: { kind } }),
      this.prisma.tossRank.createMany({
        data: ids.map((id, i) => ({ kind, [key]: id, rank: i + 1 })),
      }),
    ]);
    await this.eventBus.record({
      // 기록 칸이 UUID라 고친 사람 계정으로 묶는다(종류는 payload에)
      aggregateType: 'toss_rank',
      aggregateId: p.userId,
      eventType: 'toss_rank.changed',
      payload: { kind, ids, by: p.employeeId ?? null },
    });
    return this.list(kind);
  }
}
