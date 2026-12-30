import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  assignDayKey,
  assignAutoNow,
  isCapitalSido,
  isPlannerSource,
  type AssignDayKey,
  type AssignRuleData,
  type AssignSource,
} from '@tongin/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { EventBusService, type DomainEventBundle } from '../../events/event-bus.service';
import { hqEstimateOnly, LeadTossService, type TossLead } from './lead-toss.service';
import { assignRule } from './assign-rule.state';

/** 한국 날짜(YYYY-MM-DD) */
const kstYmd = (d = new Date()) => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);

/** 후보를 건너뛴 까닭 — LEAVE 오늘 종일 휴가 · CLOSED 이사 날짜 마감 · REJECTED 이 접수를 반려한 지점 · DUP 앞에서 이미 본 후보 */
export type SkipReason = 'LEAVE' | 'CLOSED' | 'REJECTED' | 'DUP';

export interface AssignCandidate {
  source: AssignSource;
  kind: 'planner' | 'branch';
  id: string;
  name: string;
  /** 그 순위표에서의 순위(가까운 순이면 km) */
  rank: number | null;
  distanceKm: number | null;
  skip: SkipReason | null;
}

export interface AssignPlan {
  /** 수도권·지방(출발지를 모르면 null) */
  target: 'capital' | 'local' | null;
  day: AssignDayKey;
  /** 지금이 그 출발지의 자동 배정 시간인가 */
  auto: boolean;
  candidates: AssignCandidate[];
  /** 뽑힌 후보(candidates 안의 자리) — 없으면 null */
  chosen: number | null;
}

/** 순위 → 가까운 순 → 이름 */
const byNum = (a: number | null, b: number | null) => (a ?? 1e9) - (b ?? 1e9);

/**
 * 자동 배정 — 본사로 들어온 새 접수를 배정 관리에서 정한 시간·순서대로 바로 넘긴다.
 * 출발지가 수도권이냐 지방이냐에 따라 규칙이 다르고, 자동 시간 밖에는 사람이 견적·작업 토스 메뉴에서 직접 넘긴다.
 * 플래너 후보면 본사 플래너 배정, 가맹점 후보면 견적 토스.
 * 퇴사·비활성 직원·리빙/정지 가맹점은 원래 후보에 없고, 휴가 플래너·마감 지점·반려한 지점은 건너뛴다.
 * 현장 접수(SITE)·이미 플래너가 있는 접수·지점 접수·출발지 없는 접수는 건드리지 않는다.
 */
@Injectable()
export class AutoAssignService {
  private readonly logger = new Logger(AutoAssignService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
    private readonly toss: LeadTossService,
  ) {}

  @OnEvent('lead.created')
  async onLeadCreated(e: DomainEventBundle) {
    try {
      await this.assign(e.aggregateId);
    } catch (err) {
      // 자동 배정이 실패해도 접수는 그대로 — 사람이 견적·작업 토스에서 넘긴다
      this.logger.warn(`자동 배정 실패 ${e.aggregateId}: ${(err as Error).message}`);
    }
  }

  /** 이 접수(또는 시험용 가짜 접수)를 지금 규칙으로 누구에게 줄지 — 바꾸지는 않는다 */
  async plan(lead: TossLead, now = new Date(), rule: AssignRuleData = assignRule()) {
    const day = assignDayKey(now);
    if (!lead.fromSido?.trim())
      return { target: null, day, auto: false, candidates: [], chosen: null } as AssignPlan;
    const target = isCapitalSido(lead.fromSido) ? 'capital' : 'local';
    const r = rule[target];
    const sug = await this.toss.suggestionsFor(lead);

    const seen = new Set<string>();
    const candidates: AssignCandidate[] = [];
    const add = (c: Omit<AssignCandidate, 'skip'> & { skip?: SkipReason | null }) => {
      const key = `${c.kind}:${c.id}`;
      candidates.push({ ...c, skip: seen.has(key) ? 'DUP' : (c.skip ?? null) });
      seen.add(key);
    };
    const branchSkip = (b: (typeof sug.branches)[number]): SkipReason | null =>
      b.closed ? 'CLOSED' : b.rejected ? 'REJECTED' : null;
    // 전속 견적은 본사에서만 — 가맹점 후보는 보지 않는다(플래너 후보가 없으면 본사에 남는다)
    const order = hqEstimateOnly(lead) ? r.order.filter(isPlannerSource) : r.order;
    for (const source of order) {
      if (source === 'AREA_PLANNER' || source === 'HQ_PLANNER') {
        const key = source === 'AREA_PLANNER' ? 'areaRank' : 'rank';
        for (const p of sug.planners
          .filter((x) => x[key] != null)
          .sort((a, b) => byNum(a[key], b[key])))
          add({
            source,
            kind: 'planner',
            id: p.employeeId,
            name: p.name,
            rank: p[key],
            distanceKm: null,
          });
      } else {
        const list =
          source === 'AREA_BRANCH'
            ? sug.branches
                .filter((b) => b.areaRank != null)
                .sort((a, b) => byNum(a.areaRank, b.areaRank))
            : source === 'TERRITORY_BRANCH'
              ? sug.branches.filter((b) => b.territory)
              : // 가까운 순은 앞의 5곳까지만 본다
                sug.branches
                  .filter((b) => b.distanceKm != null)
                  .sort((a, b) => byNum(a.distanceKm, b.distanceKm))
                  .slice(0, 5);
        for (const b of list)
          add({
            source,
            kind: 'branch',
            id: b.orgUnitId,
            name: b.name,
            rank: source === 'AREA_BRANCH' ? b.areaRank : null,
            distanceKm: b.distanceKm,
            skip: branchSkip(b),
          });
      }
    }

    // 오늘 종일 휴가(승인)인 플래너 — 반차는 배정
    if (rule.skipLeave) {
      const ids = candidates.filter((c) => c.kind === 'planner').map((c) => c.id);
      if (ids.length) {
        const day0 = new Date(`${kstYmd(now)}T00:00:00Z`);
        const off = await this.prisma.leaveRequest.findMany({
          where: {
            employeeId: { in: ids },
            status: 'APPROVED',
            slot: null,
            startDate: { lte: day0 },
            endDate: { gte: day0 },
          },
          select: { employeeId: true },
        });
        const offSet = new Set(off.map((o) => o.employeeId));
        for (const c of candidates)
          if (c.kind === 'planner' && !c.skip && offSet.has(c.id)) c.skip = 'LEAVE';
      }
    }
    const i = candidates.findIndex((c) => !c.skip);
    return {
      target,
      day,
      auto: assignAutoNow(rule, target, now),
      candidates,
      chosen: i < 0 ? null : i,
    } as AssignPlan;
  }

  /** 배정했으면 { kind, id }, 아니면 null */
  async assign(leadId: string, now = new Date()) {
    const lead = await this.toss.loadLead(leadId);
    const extra = await this.prisma.lead.findUnique({
      where: { id: leadId },
      select: { source: true, orgUnit: { select: { type: true } } },
    });
    if (!extra || lead.status !== 'RECEIVED' || lead.plannerEmpId || extra.source === 'SITE')
      return null;
    if (extra.orgUnit.type === 'BRANCH') return null;
    const plan = await this.plan(lead, now);
    if (!plan.auto || plan.chosen == null) return null;
    const c = plan.candidates[plan.chosen];
    const rank = c.rank ?? plan.chosen + 1;

    if (c.kind === 'branch') {
      // 그사이 사람이 넘겼으면 덮어쓰지 않는다
      const fresh = await this.prisma.lead.findUnique({
        where: { id: lead.id },
        select: { status: true, plannerEmpId: true, orgUnitId: true },
      });
      if (
        !fresh ||
        fresh.status !== 'RECEIVED' ||
        fresh.plannerEmpId ||
        fresh.orgUnitId !== lead.orgUnitId
      )
        return null;
      await this.toss.tossTo(lead, c.id, null, 'auto');
      return { kind: c.kind, id: c.id };
    }

    const res = await this.prisma.lead.updateMany({
      where: { id: lead.id, plannerEmpId: null, status: 'RECEIVED' },
      data: { plannerEmpId: c.id, tossedAt: now, tossedByEmpId: null },
    });
    if (!res.count) return null;
    await this.prisma.estimate.updateMany({
      where: { leadId: lead.id, estimatorEmpId: null },
      data: { estimatorEmpId: c.id },
    });
    await this.eventBus.record({
      aggregateType: 'lead',
      aggregateId: lead.id,
      eventType: 'lead.planner_assigned',
      payload: {
        leadNo: lead.leadNo,
        plannerEmpId: c.id,
        fromPlannerEmpId: null,
        orgUnitId: lead.orgUnitId,
        by: null,
        via: 'auto',
        source: c.source,
        rank,
      },
    });
    return { kind: c.kind, id: c.id };
  }
}
