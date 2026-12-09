import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { ROLE_TOSS, territoryCandidates, type AuthPrincipal } from '@tongin/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { EventBusService } from '../../events/event-bus.service';
import { ScopeService } from '../../scope/scope.service';
import { BranchTerritoryService } from '../branch-territory/branch-territory.service';
import { SIGUNGU_CENTER } from '../branch-territory/sigungu-centers';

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
  /** 이 접수를 반려했던 지점 */
  rejected: boolean;
}

/**
 * 지점에 넘기기(상담 토스) — 본사에 있는 접수(새 접수·반려 건)를 사람이 골라 가맹점에 넘긴다.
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
  ) {}

  private async hqLead(id: string, p: AuthPrincipal) {
    // 넘기기는 본사(범위 제한 없음)만
    if ((await this.scope.orgScopeIds(p)) !== null)
      throw new ForbiddenException('본사에서만 지점에 넘길 수 있습니다.');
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
        fromLat: true,
        fromLng: true,
        rejectedAt: true,
        rejectedFromOrgId: true,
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
    const lead = await this.hqLead(id, p);
    const [branches, closed, owner, areas] = await Promise.all([
      this.prisma.orgUnit.findMany({
        where: {
          type: 'BRANCH',
          isActive: true,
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
    ]);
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
    const distOf = (b: (typeof branches)[number]) => {
      if (!from) return null;
      const list = [...(spots.get(b.id) ?? [])];
      if (b.lat != null && b.lng != null) list.push({ lat: b.lat, lng: b.lng });
      const own = regionCenter(b.sido, b.sigungu);
      if (own) list.push(own);
      if (!list.length) return null;
      return Math.round(Math.min(...list.map((x) => km(from, x))) * 10) / 10;
    };
    const rows: BranchSuggestion[] = branches.map((b) => ({
      orgUnitId: b.id,
      name: b.name,
      addr: b.addr,
      distanceKm: distOf(b),
      closed: closed === 'ALL' || closed.has(b.id),
      territory: owner?.orgUnitId === b.id,
      rejected: lead.rejectedFromOrgId === b.id,
    }));
    // 담당 지점 → 가까운 순(거리를 모르면 뒤로) → 이름
    rows.sort(
      (a, b) =>
        Number(b.territory) - Number(a.territory) ||
        (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9) ||
        a.name.localeCompare(b.name, 'ko'),
    );
    return {
      moveDate: lead.moveDate ? lead.moveDate.toISOString().slice(0, 10) : null,
      hasOrigin: !!from,
      allClosed: closed === 'ALL',
      branches: rows,
    };
  }

  /** 지점에 넘긴다 — 담당 지점을 바꾸고 상태를 '상담토스'로. 마감한 지점에는 못 넘긴다 */
  async toss(id: string, orgUnitId: string, p: AuthPrincipal) {
    const lead = await this.hqLead(id, p);
    if (!['RECEIVED', 'CONSULT_TOSS'].includes(lead.status))
      throw new BadRequestException(
        '상담 전(접수·상담토스) 단계의 접수만 지점에 넘길 수 있습니다.',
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
    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.lead.update({
        where: { id },
        data: {
          orgUnitId,
          ownerEmpId: null,
          status: 'CONSULT_TOSS',
          tossedAt: new Date(),
          tossedByEmpId: p.employeeId ?? null,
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
        by: p.employeeId ?? null,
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
                position: { select: { name: true } },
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
