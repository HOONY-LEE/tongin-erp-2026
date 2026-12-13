import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { isWorkday } from '@tongin/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { EventBusService, type DomainEventBundle } from '../../events/event-bus.service';
import { AreaRankService } from '../branch-territory/area-rank';

/** 한국 날짜(YYYY-MM-DD) */
const kstYmd = (d = new Date()) => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);

/** 수도권(서울·경기·인천) 출발지인가 — 수도권·지방 구분은 출발지 기준 */
const isCapital = (sido?: string | null) => /^(서울|경기|인천)/.test((sido ?? '').trim());

/**
 * 주말 자동 배정 — 토·일·공휴일에 본사로 들어온 수도권 접수를 본사 플래너 순위대로 바로 배정한다.
 * 평일에는 본부장이 직접 보고 배정하므로 아무것도 하지 않는다.
 *
 * 순서: 출발지 지역 순위표의 플래너(1순위부터) → 본사 플래너 순위표(1순위부터).
 * 퇴사·비활성 직원, 오늘 종일 휴가(승인)인 플래너는 건너뛰고 다음 순위에게 넘긴다.
 * 플래너가 현장에서 직접 만든 접수(SITE)·이미 플래너가 있는 접수·지점 접수·지방 접수는 건드리지 않는다.
 */
@Injectable()
export class WeekendAssignService {
  private readonly logger = new Logger(WeekendAssignService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
    private readonly areaRank: AreaRankService,
  ) {}

  @OnEvent('lead.created')
  async onLeadCreated(e: DomainEventBundle) {
    try {
      await this.assign(e.aggregateId);
    } catch (err) {
      // 자동 배정이 실패해도 접수는 그대로 — 월요일에 본부장이 배정한다
      this.logger.warn(`주말 자동 배정 실패 ${e.aggregateId}: ${(err as Error).message}`);
    }
  }

  /** 배정했으면 플래너 직원 id, 아니면 null */
  async assign(leadId: string, now = new Date()): Promise<string | null> {
    const today = kstYmd(now);
    if (isWorkday(today)) return null;
    const lead = await this.prisma.lead.findUnique({
      where: { id: leadId },
      select: {
        id: true,
        leadNo: true,
        status: true,
        source: true,
        plannerEmpId: true,
        orgUnitId: true,
        orgUnit: { select: { type: true } },
        fromSido: true,
        fromSigungu: true,
        fromDong: true,
        fromAddr: true,
        fromAddrDetail: true,
      },
    });
    if (!lead || lead.status !== 'RECEIVED' || lead.plannerEmpId || lead.source === 'SITE')
      return null;
    if (lead.orgUnit.type === 'BRANCH' || !isCapital(lead.fromSido)) return null;

    // 후보 — 지역 순위표의 플래너 먼저, 그다음 본사 플래너 순위표
    const [area, global] = await Promise.all([
      this.areaRank.resolve(
        lead.fromSido,
        lead.fromSigungu,
        lead.fromDong,
        [lead.fromAddr, lead.fromAddrDetail].filter(Boolean).join(' '),
      ),
      this.prisma.tossRank.findMany({
        where: { kind: 'PLANNER' },
        orderBy: { rank: 'asc' },
        select: { employeeId: true },
      }),
    ]);
    const order: string[] = [];
    for (const id of [
      ...(area?.items ?? []).map((i) => i.employeeId),
      ...global.map((r) => r.employeeId),
    ])
      if (id && !order.includes(id)) order.push(id);
    if (!order.length) return null;

    const day = new Date(`${today}T00:00:00Z`);
    const [active, onLeave] = await Promise.all([
      this.prisma.employee.findMany({
        where: {
          id: { in: order },
          isActive: true,
          resignDate: null,
          orgUnit: { type: { not: 'BRANCH' } },
        },
        select: { id: true },
      }),
      // 오늘 종일 휴가(반차는 배정)
      this.prisma.leaveRequest.findMany({
        where: {
          employeeId: { in: order },
          status: 'APPROVED',
          slot: null,
          startDate: { lte: day },
          endDate: { gte: day },
        },
        select: { employeeId: true },
      }),
    ]);
    const ok = new Set(active.map((e) => e.id));
    for (const l of onLeave) ok.delete(l.employeeId);
    const planner = order.find((id) => ok.has(id));
    if (!planner) return null;

    // 그사이 사람이 배정했으면 덮어쓰지 않는다
    const res = await this.prisma.lead.updateMany({
      where: { id: lead.id, plannerEmpId: null, status: 'RECEIVED' },
      data: { plannerEmpId: planner, tossedAt: now, tossedByEmpId: null },
    });
    if (!res.count) return null;
    await this.prisma.estimate.updateMany({
      where: { leadId: lead.id, estimatorEmpId: null },
      data: { estimatorEmpId: planner },
    });
    await this.eventBus.record({
      aggregateType: 'lead',
      aggregateId: lead.id,
      eventType: 'lead.planner_assigned',
      payload: {
        leadNo: lead.leadNo,
        plannerEmpId: planner,
        fromPlannerEmpId: null,
        orgUnitId: lead.orgUnitId,
        by: null,
        via: 'weekend',
        rank: order.indexOf(planner) + 1,
      },
    });
    return planner;
  }
}
