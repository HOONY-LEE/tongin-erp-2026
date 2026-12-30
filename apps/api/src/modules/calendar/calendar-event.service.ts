import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthPrincipal } from '@tongin/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { ScopeService } from '../../scope/scope.service';
import { GoogleCalendarService } from './google-calendar.service';
import {
  CalendarQueryDto,
  CreateCalendarEventDto,
  UpdateCalendarEventDto,
} from './dto/calendar-event.dto';
import { leadName } from '../../common/lead-name';

const WORK_ORDER_COLOR = '#007AFF';
/** 방문견적 예약 표시 색(주황) */
const VISIT_COLOR = '#FF9500';
/** 승인된 휴가 표시 색(보라) */
const LEAVE_COLOR = '#8b5cf6';
const WORK_STATUS_LABEL: Record<string, string> = {
  ASSIGNED: '배정',
  IN_PROGRESS: '작업중',
  DONE: '완료',
  CANCELED: '취소',
};

/** 캘린더에 표시되는 단일 항목(자체 일정 + 작업오더 통합 뷰). */
export interface CalendarItem {
  id: string;
  /** LOCAL=자체 일정, GOOGLE=구글에서 가져온 일정, WORK_ORDER=작업·VISIT=방문견적 예약·LEAVE=승인된 휴가(읽기전용) */
  source: 'LOCAL' | 'GOOGLE' | 'WORK_ORDER' | 'VISIT' | 'LEAVE';
  /** 자체 일정 종류(MEETING·EDU·TRIP·ETC) — 업무 항목은 null */
  category: string | null;
  title: string;
  /** 시작 날짜 YYYY-MM-DD */
  date: string;
  /** 여러 날 일정의 마지막 날(포함). 하루짜리면 date와 동일 */
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  color: string;
  location: string | null;
  description: string | null;
  visibility: 'PRIVATE' | 'ORG';
  ownerUserId: string | null;
  ownerName: string | null;
  orgUnitId: string | null;
  orgUnitName: string | null;
  /** 현재 사용자가 수정/삭제할 수 있는지 */
  editable: boolean;
  /** 작업오더인 경우 상세 이동용 id */
  refId: string | null;
  /** 작업·방문 — 연결된 접수(누르면 접수 상세) */
  leadId?: string | null;
  leadNo?: string | null;
  /** 작업·방문 — 계약서(있으면 바로 열어 보기) */
  contract?: { contractNo: string; estimateId: string } | null;
}

/** 취소되지 않은 계약 중 서명된 것을 먼저 */
function pickContract(
  list: { contractNo: string; estimateId: string; status: string }[] | undefined,
): { contractNo: string; estimateId: string } | null {
  const live = (list ?? []).filter((c) => c.status !== 'CANCELED');
  const c = live.find((x) => x.status === 'SIGNED') ?? live[0];
  return c ? { contractNo: c.contractNo, estimateId: c.estimateId } : null;
}

function ymd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** 'YYYY-MM-DD' → UTC 자정 Date (@db.Date 컬럼은 시간대 영향을 받지 않도록 UTC로 다룬다). */
function toDateOnly(s: string): Date {
  return new Date(`${s.slice(0, 10)}T00:00:00.000Z`);
}

function dateColToYmd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
}

/**
 * 종료일 정규화. 하루짜리(미지정이거나 시작일과 같음)는 null로 저장해
 * "여러 날 일정"만 endDate를 갖도록 한다. 종료일이 시작일보다 빠르면 거부.
 */
function normalizeEndDate(start: string, end?: string): Date | null {
  if (!end) return null;
  const s = toDateOnly(start);
  const e = toDateOnly(end);
  if (e.getTime() < s.getTime()) {
    throw new BadRequestException('종료일은 시작일보다 빠를 수 없습니다.');
  }
  return e.getTime() === s.getTime() ? null : e;
}

@Injectable()
export class CalendarEventService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly google: GoogleCalendarService,
  ) {}

  /** 로그인 사용자의 소속 조직(직원 레코드 기준). 없으면 역할 스코프의 조직으로 대체. */
  async myOrgUnitId(principal: AuthPrincipal): Promise<string | null> {
    const user = await this.prisma.appUser.findUnique({
      where: { id: principal.userId },
      select: { employee: { select: { orgUnitId: true } } },
    });
    if (user?.employee?.orgUnitId) return user.employee.orgUnitId;
    return principal.scopes.find((s) => s.orgScopeId)?.orgScopeId ?? null;
  }

  /**
   * 기간 내 캘린더 항목 조회.
   * scope=MINE : 내가 만든 일정만
   * scope=ORG  : 내 일정 + 조직 공유 일정(데이터범위 내) + 작업오더
   */
  async list(query: CalendarQueryDto, principal: AuthPrincipal): Promise<CalendarItem[]> {
    const scopeKind = query.scope ?? 'MINE';
    const from = query.from ? toDateOnly(query.from) : undefined;
    const to = query.to ? toDateOnly(query.to) : undefined;
    const dateFilter = from || to ? { gte: from, lte: to } : undefined;

    const orgIds = await this.scope.orgScopeIds(principal); // null = 무제한
    // 조직 뷰에서 고른 조직 — 범위 밖 조직을 골라도 그 조직 일정·작업·휴가는 보이지 않는다
    const orgFilter: string | { in: string[] } | undefined = query.orgUnitId
      ? orgIds === null || orgIds.includes(query.orgUnitId)
        ? query.orgUnitId
        : { in: [] }
      : orgIds !== null
        ? { in: orgIds }
        : undefined;

    // ── 자체 일정 ──
    const orConditions: Prisma.CalendarEventWhereInput[] = [{ ownerUserId: principal.userId }];
    if (scopeKind === 'ORG') {
      const orgShared: Prisma.CalendarEventWhereInput = { visibility: 'ORG' };
      if (orgFilter) orgShared.orgUnitId = orgFilter;
      orConditions.push(orgShared);
    }

    // 여러 날 일정은 시작일이 조회 구간 밖이어도 구간과 "겹치면" 보여야 한다.
    // 겹침 조건: date <= to  AND  (endDate ?? date) >= from
    const overlap: Prisma.CalendarEventWhereInput[] = [];
    if (to) overlap.push({ date: { lte: to } });
    if (from) {
      overlap.push({
        OR: [{ endDate: { gte: from } }, { endDate: null, date: { gte: from } }],
      });
    }

    const events = await this.prisma.calendarEvent.findMany({
      where: { AND: [...overlap, { OR: orConditions }] },
      include: {
        owner: { select: { loginId: true, employee: { select: { name: true } } } },
        orgUnit: { select: { name: true } },
      },
      orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
      take: 2000,
    });

    const items: CalendarItem[] = events.map((e) => ({
      id: e.id,
      source: e.source === 'GOOGLE' ? 'GOOGLE' : 'LOCAL',
      category: e.category,
      title: e.title,
      date: dateColToYmd(e.date),
      endDate: dateColToYmd(e.endDate ?? e.date),
      startTime: e.startTime,
      endTime: e.endTime,
      color: e.color,
      location: e.location,
      description: e.description,
      visibility: e.visibility === 'ORG' ? 'ORG' : 'PRIVATE',
      ownerUserId: e.ownerUserId,
      ownerName: e.owner.employee?.name ?? e.owner.loginId,
      orgUnitId: e.orgUnitId,
      orgUnitName: e.orgUnit?.name ?? null,
      editable: e.ownerUserId === principal.userId,
      refId: null,
    }));

    // 제휴·전속 쪽 팀은 볼 수 있는 접수의 일정만
    const view = await this.scope.leadView(principal);

    // ── 작업오더(이사 일정) — 조직 뷰에서만, 읽기전용 ──
    if (scopeKind === 'ORG' && query.includeWorkOrders !== false) {
      const where: Prisma.WorkOrderWhereInput = {
        scheduledDate: dateFilter ? { ...dateFilter, not: null } : { not: null },
        status: { not: 'CANCELED' },
      };
      if (orgFilter) where.orgUnitId = orgFilter;
      if (view) where.lead = view;

      const orders = await this.prisma.workOrder.findMany({
        where,
        include: {
          orgUnit: { select: { name: true } },
          lead: {
            select: {
              leadNo: true,
              fromSigungu: true,
              toSigungu: true,
              customerName: true,
              customer: { select: { name: true } },
            },
          },
          contract: { select: { contractNo: true, estimateId: true, status: true } },
        },
        orderBy: { scheduledDate: 'asc' },
        take: 1000,
      });

      for (const o of orders) {
        const customer = o.lead && leadName(o.lead);
        const route = [o.lead?.fromSigungu, o.lead?.toSigungu].filter(Boolean).join('→');
        items.push({
          id: `wo-${o.id}`,
          source: 'WORK_ORDER',
          category: null,
          // 종류 표시([작업])와 색은 화면이 붙인다 — 제목은 고객만
          title: customer ? `${customer} 고객` : '고객',
          date: dateColToYmd(o.scheduledDate as Date),
          endDate: dateColToYmd(o.scheduledDate as Date),
          startTime: null,
          endTime: null,
          color: WORK_ORDER_COLOR,
          location: null,
          description: `작업번호 ${o.workNo} · ${WORK_STATUS_LABEL[o.status] ?? o.status}${route ? ` · ${route}` : ''}`,
          visibility: 'ORG',
          ownerUserId: null,
          ownerName: null,
          orgUnitId: o.orgUnitId,
          orgUnitName: o.orgUnit?.name ?? null,
          editable: false,
          refId: o.id,
          leadId: o.leadId,
          leadNo: o.lead?.leadNo ?? null,
          contract: pickContract(o.contract ? [o.contract] : []),
        });
      }
    }

    // ── 방문견적 예약(접수의 방문일) — 조직 뷰에서만, 읽기전용 ──
    if (scopeKind === 'ORG' && query.includeWorkOrders !== false) {
      const where: Prisma.LeadWhereInput = {
        visitDate: dateFilter ? { ...dateFilter, not: null } : { not: null },
        status: { not: 'CANCELED' },
      };
      if (orgFilter) where.orgUnitId = orgFilter;
      if (view) where.AND = [view];
      const leads = await this.prisma.lead.findMany({
        where,
        select: {
          id: true,
          leadNo: true,
          visitDate: true,
          orgUnitId: true,
          fromSigungu: true,
          orgUnit: { select: { name: true } },
          customerName: true,
          customer: { select: { name: true } },
          ownerEmp: { select: { name: true } },
          contracts: { select: { contractNo: true, estimateId: true, status: true } },
        },
        orderBy: { visitDate: 'asc' },
        take: 1000,
      });
      for (const l of leads) {
        const day = dateColToYmd(l.visitDate as Date);
        items.push({
          id: `vs-${l.id}`,
          source: 'VISIT',
          category: null,
          title: leadName(l) ? `${leadName(l)} 고객` : '고객',
          date: day,
          endDate: day,
          startTime: null,
          endTime: null,
          color: VISIT_COLOR,
          location: l.fromSigungu ?? null,
          // 접수번호는 화면이 링크로 따로 보여 준다
          description: null,
          visibility: 'ORG',
          ownerUserId: null,
          ownerName: l.ownerEmp?.name ?? null,
          orgUnitId: l.orgUnitId,
          orgUnitName: l.orgUnit?.name ?? null,
          editable: false,
          refId: l.id,
          leadId: l.id,
          leadNo: l.leadNo,
          contract: pickContract(l.contracts),
        });
      }
    }

    // ── 승인된 휴가 — 조직 뷰는 범위 안 직원, 내 일정 뷰는 내 휴가만. 읽기전용 ──
    if (query.includeLeave !== false && (scopeKind === 'ORG' || principal.employeeId)) {
      const empWhere: Prisma.EmployeeWhereInput =
        scopeKind === 'ORG'
          ? orgFilter
            ? { orgUnitId: orgFilter }
            : {}
          : { id: principal.employeeId! };
      const leaves = await this.prisma.leaveRequest.findMany({
        where: {
          status: 'APPROVED',
          ...(to ? { startDate: { lte: to } } : {}),
          ...(from ? { endDate: { gte: from } } : {}),
          employee: empWhere,
        },
        include: {
          leaveType: { select: { name: true } },
          employee: {
            select: { name: true, orgUnitId: true, orgUnit: { select: { name: true } } },
          },
        },
        orderBy: { startDate: 'asc' },
        take: 1000,
      });
      for (const l of leaves) {
        items.push({
          id: `lv-${l.id}`,
          source: 'LEAVE',
          category: null,
          title: `${l.employee.name} ${l.leaveType.name}`,
          date: dateColToYmd(l.startDate),
          endDate: dateColToYmd(l.endDate),
          startTime: null,
          endTime: null,
          color: LEAVE_COLOR,
          location: null,
          description: `${l.leaveType.name} ${Number(l.days)}일${l.reason ? ` · ${l.reason}` : ''}`,
          visibility: 'ORG',
          ownerUserId: null,
          ownerName: l.employee.name,
          orgUnitId: l.employee.orgUnitId,
          orgUnitName: l.employee.orgUnit?.name ?? null,
          editable: false,
          refId: l.approvalDocId,
        });
      }
    }

    return items;
  }

  async create(dto: CreateCalendarEventDto, principal: AuthPrincipal) {
    const visibility = dto.visibility ?? 'PRIVATE';
    let orgUnitId: string | null = null;
    if (visibility === 'ORG') {
      orgUnitId = dto.orgUnitId ?? (await this.myOrgUnitId(principal));
      if (!orgUnitId) {
        throw new ForbiddenException('소속 조직이 없어 조직 일정을 만들 수 없습니다.');
      }
      if (dto.orgUnitId) await this.assertOrgTarget(dto.orgUnitId, principal);
    }

    return this.prisma.calendarEvent.create({
      data: {
        title: dto.title,
        description: dto.description,
        date: toDateOnly(dto.date),
        endDate: normalizeEndDate(dto.date, dto.endDate),
        startTime: dto.startTime,
        endTime: dto.endTime,
        color: dto.color ?? '#FF3B30',
        category: dto.category ?? 'ETC',
        location: dto.location,
        visibility,
        orgUnitId,
        ownerUserId: principal.userId,
      },
    });
  }

  async update(id: string, dto: UpdateCalendarEventDto, principal: AuthPrincipal) {
    const found = await this.findOwned(id, principal);

    const visibility = dto.visibility ?? found.visibility;
    let orgUnitId = found.orgUnitId;
    if (visibility === 'ORG') {
      orgUnitId = dto.orgUnitId ?? found.orgUnitId ?? (await this.myOrgUnitId(principal));
      if (!orgUnitId)
        throw new ForbiddenException('소속 조직이 없어 조직 일정으로 바꿀 수 없습니다.');
      if (dto.orgUnitId && dto.orgUnitId !== found.orgUnitId)
        await this.assertOrgTarget(dto.orgUnitId, principal);
    } else {
      orgUnitId = null;
    }

    const updated = await this.prisma.calendarEvent.update({
      where: { id },
      data: {
        title: dto.title,
        description: dto.description,
        date: dto.date ? toDateOnly(dto.date) : undefined,
        // 시작일이나 종료일 중 하나라도 바뀌면 둘을 함께 다시 계산한다.
        endDate:
          dto.date !== undefined || dto.endDate !== undefined
            ? normalizeEndDate(dto.date ?? dateColToYmd(found.date), dto.endDate)
            : undefined,
        startTime: dto.startTime,
        endTime: dto.endTime,
        color: dto.color,
        category: dto.category,
        location: dto.location,
        visibility,
        orgUnitId,
      },
    });

    // 구글과 연결된 일정이면 원격도 갱신한다. 하지 않으면 다음 동기화의
    // 가져오기 단계가 구글 원본으로 덮어써서 수정이 사라진다.
    if (updated.googleEventId) {
      await this.google.pushEventUpdate(principal.userId, updated);
      await this.prisma.calendarEvent.update({
        where: { id },
        data: { syncedAt: new Date() },
      });
    }
    return updated;
  }

  async remove(id: string, principal: AuthPrincipal) {
    const found = await this.findOwned(id, principal);
    // 구글 이벤트를 먼저 지운다(실패 시 로컬도 남겨 두어 상태 불일치를 막는다).
    if (found.googleEventId) {
      await this.google.pushEventDelete(principal.userId, found.googleEventId);
    }
    await this.prisma.calendarEvent.delete({ where: { id } });
  }

  /** 조직 일정은 내 데이터범위 안 조직(또는 내 소속 조직)에만 올릴 수 있다 — 남의 지점 캘린더에 쓰지 못하게 */
  private async assertOrgTarget(orgUnitId: string, principal: AuthPrincipal) {
    const ids = await this.scope.orgScopeIds(principal);
    if (ids === null || ids.includes(orgUnitId)) return;
    if ((await this.myOrgUnitId(principal)) === orgUnitId) return;
    throw new ForbiddenException('내 데이터범위 안의 조직에만 조직 일정을 올릴 수 있습니다.');
  }

  /** 본인이 만든 일정만 수정·삭제 가능. */
  private async findOwned(id: string, principal: AuthPrincipal) {
    const found = await this.prisma.calendarEvent.findUnique({ where: { id } });
    if (!found) throw new NotFoundException(`일정을 찾을 수 없습니다: ${id}`);
    if (found.ownerUserId !== principal.userId) {
      throw new ForbiddenException('본인이 등록한 일정만 수정·삭제할 수 있습니다.');
    }
    return found;
  }

  /** 조직 선택 드롭다운용 — 현재 사용자가 볼 수 있는 조직 목록. */
  async visibleOrgUnits(principal: AuthPrincipal) {
    const orgIds = await this.scope.orgScopeIds(principal);
    return this.prisma.orgUnit.findMany({
      where: orgIds === null ? { isActive: true } : { id: { in: orgIds }, isActive: true },
      select: { id: true, name: true, type: true },
      orderBy: { name: 'asc' },
    });
  }
}

export { ymd };
