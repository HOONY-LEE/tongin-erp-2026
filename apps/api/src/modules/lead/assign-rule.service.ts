import { BadRequestException, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import {
  ASSIGN_DAYS,
  ASSIGN_PERIOD_RE,
  ASSIGN_RULE_DEFAULT,
  ASSIGN_SOURCES,
  ASSIGN_TIME_RE,
  type AssignRuleData,
  type AssignTargetRule,
  type AuthPrincipal,
} from '@tongin/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { EventBusService } from '../../events/event-bus.service';
import { assignRule, setAssignRule } from './assign-rule.state';
import { AutoAssignService } from './auto-assign.service';
import { TossHolderService } from './lead-toss.service';

const ID = 'default';
/** 기록(도메인 이벤트)용 고정 id — 설정은 한 줄뿐 */
const EVENT_ID = '00000000-0000-0000-0000-0000000a5519';
const DAY_LABEL = { weekday: '평일', saturday: '토요일', sunday: '일요일·공휴일' } as const;
const TARGET_LABEL = { capital: '수도권', local: '지방' } as const;

const sameSet = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && new Set(a).size === a.length && a.every((x) => b.includes(x));

/** 들어온 규칙을 확인하고 정리한다 — 틀리면 무엇이 틀렸는지 한국어로 */
export function normalizeAssignRule(input: unknown): AssignRuleData {
  if (!input || typeof input !== 'object')
    throw new BadRequestException('배정 규칙이 비어 있습니다.');
  const x = input as Partial<AssignRuleData>;
  const target = (k: 'capital' | 'local'): AssignTargetRule => {
    const t = x[k];
    if (!t || typeof t !== 'object')
      throw new BadRequestException(`${TARGET_LABEL[k]} 규칙이 없습니다.`);
    const auto = {} as AssignTargetRule['auto'];
    for (const d of ASSIGN_DAYS) {
      const slots = Array.isArray(t.auto?.[d]) ? t.auto[d] : [];
      if (slots.length > 6)
        throw new BadRequestException(
          `${TARGET_LABEL[k]} ${DAY_LABEL[d]}: 시간은 6개까지 넣을 수 있습니다.`,
        );
      auto[d] = slots.map((s) => {
        if (!ASSIGN_TIME_RE.test(s?.from ?? '') || !ASSIGN_TIME_RE.test(s?.to ?? ''))
          throw new BadRequestException(
            `${TARGET_LABEL[k]} ${DAY_LABEL[d]}: 시간을 'HH:MM'으로 넣어 주세요.`,
          );
        if (s.from >= s.to)
          throw new BadRequestException(
            `${TARGET_LABEL[k]} ${DAY_LABEL[d]}: 끝나는 시간이 시작 시간보다 늦어야 합니다.`,
          );
        return { from: s.from, to: s.to };
      });
      auto[d].sort((a, b) => a.from.localeCompare(b.from));
    }
    const order = Array.isArray(t.order) ? t.order : [];
    if (order.some((o) => !ASSIGN_SOURCES.includes(o)) || new Set(order).size !== order.length)
      throw new BadRequestException(`${TARGET_LABEL[k]}: 우선순위가 올바르지 않습니다.`);
    return { auto, order: [...order] };
  };
  const consultTabs = Array.isArray(x.consultTabs) ? x.consultTabs : [];
  const estimateTabs = Array.isArray(x.estimateTabs) ? x.estimateTabs : [];
  if (!sameSet(consultTabs, ['planner', 'rank', 'near']))
    throw new BadRequestException('견적 토스 탭 순서가 올바르지 않습니다.');
  if (!sameSet(estimateTabs, ['rank', 'near']))
    throw new BadRequestException('작업 토스 탭 순서가 올바르지 않습니다.');
  const rh = x.rejectHours;
  if (rh != null && (!Number.isInteger(rh) || rh < 1 || rh > 720))
    throw new BadRequestException('반려 가능 시간은 1~720시간으로 넣어 주세요.');
  return {
    capital: target('capital'),
    local: target('local'),
    skipLeave: x.skipLeave !== false,
    consultTabs: [...consultTabs],
    estimateTabs: [...estimateTabs],
    estimateNeedsDeposit: x.estimateNeedsDeposit !== false,
    rejectHours: rh ?? null,
    periods: periods(),
  };
  function periods() {
    const list = Array.isArray(x.periods) ? x.periods : [];
    if (list.length > 100) throw new BadRequestException('기간 지정은 100개까지 넣을 수 있습니다.');
    return list
      .map((p, i) => {
        const no = `기간 지정 ${i + 1}번째`;
        if (!ASSIGN_PERIOD_RE.test(p?.from ?? '') || !ASSIGN_PERIOD_RE.test(p?.to ?? ''))
          throw new BadRequestException(`${no}: 시작·끝 날짜와 시간을 넣어 주세요.`);
        if (p.from >= p.to) throw new BadRequestException(`${no}: 끝이 시작보다 늦어야 합니다.`);
        if (p.mode !== 'AUTO' && p.mode !== 'MANUAL')
          throw new BadRequestException(`${no}: 자동·수동을 골라 주세요.`);
        if (!['all', 'capital', 'local'].includes(p.target))
          throw new BadRequestException(`${no}: 출발지(전체·수도권·지방)를 골라 주세요.`);
        const memo = typeof p.memo === 'string' ? p.memo.trim().slice(0, 100) : '';
        return {
          from: p.from,
          to: p.to,
          mode: p.mode,
          target: p.target,
          ...(memo ? { memo } : {}),
        };
      })
      .sort((a, b) => a.from.localeCompare(b.from));
  }
}

export interface AssignPreviewInput {
  sido: string;
  sigungu?: string;
  dong?: string;
  addr?: string;
  lat?: number;
  lng?: number;
  moveDate?: string;
  at?: string;
  rule?: unknown;
}

@Injectable()
export class AssignRuleService implements OnModuleInit {
  private readonly log = new Logger('AssignRule');

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
    private readonly auto: AutoAssignService,
    private readonly holders: TossHolderService,
  ) {}

  async onModuleInit() {
    await this.load().catch((e) => this.log.warn(`배정 규칙 읽기 실패: ${(e as Error).message}`));
  }

  private async load() {
    const row = await this.prisma.assignSetting.findUnique({ where: { id: ID } });
    const data = row
      ? { ...ASSIGN_RULE_DEFAULT, ...(row.data as Partial<AssignRuleData>) }
      : ASSIGN_RULE_DEFAULT;
    setAssignRule(data);
    return data;
  }

  async get() {
    const rule = await this.load();
    const row = await this.prisma.assignSetting.findUnique({
      where: { id: ID },
      select: { updatedAt: true, updatedBy: true },
    });
    const by = row?.updatedBy
      ? await this.prisma.employee.findUnique({
          where: { id: row.updatedBy },
          select: { name: true },
        })
      : null;
    // 화면에 보여 줄 순위표 크기 — 비어 있으면 자동 배정이 아무도 못 찾는다
    const [hqPlanners, hqBranches, areaPlanners, areaBranches] = await Promise.all([
      this.prisma.tossRank.count({ where: { kind: 'PLANNER' } }),
      this.prisma.tossRank.count({ where: { kind: 'BRANCH' } }),
      this.prisma.areaTossRank.count({ where: { employeeId: { not: null } } }),
      this.prisma.areaTossRank.count({ where: { orgUnitId: { not: null } } }),
    ]);
    return {
      rule,
      counts: { hqPlanners, hqBranches, areaPlanners, areaBranches },
      updatedAt: row?.updatedAt ?? null,
      updatedByName: by?.name ?? null,
      // 자동 시간이 아닐 때 접수를 먼저 받아 직접 넘기는 사람(토스 권한) — 직책 높은 순
      handlers: await this.handlers(),
    };
  }

  private async handlers() {
    const list = await this.holders.list().catch(() => []);
    return list
      .sort(
        (a, b) =>
          (a.positionOrder ?? 1e9) - (b.positionOrder ?? 1e9) || a.name.localeCompare(b.name, 'ko'),
      )
      .map((h) => ({ name: h.name, position: h.position }));
  }

  async save(input: unknown, p: AuthPrincipal) {
    const data = normalizeAssignRule(input);
    await this.prisma.assignSetting.upsert({
      where: { id: ID },
      create: { id: ID, data: data as object, updatedBy: p.employeeId ?? null },
      update: { data: data as object, updatedBy: p.employeeId ?? null },
    });
    setAssignRule(data);
    await this.eventBus.record({
      aggregateType: 'assign_setting',
      aggregateId: EVENT_ID,
      eventType: 'assign_setting.updated',
      payload: { rule: data as unknown as Record<string, unknown>, by: p.employeeId ?? null },
    });
    return this.get();
  }

  /** 시험해 보기 — 이 출발지·시각의 새 접수라면 누구에게 갈지(저장 안 한 규칙으로도) */
  async preview(input: AssignPreviewInput) {
    const rule = input.rule ? normalizeAssignRule(input.rule) : assignRule();
    const at = input.at ? new Date(input.at) : new Date();
    if (Number.isNaN(at.getTime())) throw new BadRequestException('시각이 올바르지 않습니다.');
    const moveDate = input.moveDate ? new Date(`${input.moveDate}T00:00:00Z`) : null;
    return this.auto.plan(
      {
        moveDate: moveDate && !Number.isNaN(moveDate.getTime()) ? moveDate : null,
        fromSido: input.sido.trim(),
        fromSigungu: input.sigungu?.trim() || null,
        fromDong: input.dong?.trim() || null,
        fromAddr: input.addr?.trim() || null,
        fromAddrDetail: null,
        fromLat: input.lat ?? null,
        fromLng: input.lng ?? null,
        rejectedFromOrgId: null,
        plannerEmpId: null,
      },
      at,
      rule,
    );
  }
}
