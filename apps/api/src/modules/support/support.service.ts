import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { WORK_PHOTO_MAX_BYTES, type AuthPrincipal, type SupportTicketStatus } from '@tongin/shared';
import { DocNoService } from '../../prisma/doc-no.service';
import { LIST_LIMIT, listWhere, searchWhere, type ListFilterRules } from '../../common/list-filter';
import { PrismaService } from '../../prisma/prisma.service';
import { EventBusService } from '../../events/event-bus.service';
import { ScopeService } from '../../scope/scope.service';
import { DataAccessService } from '../data-access/data-access.service';
import { AddTicketLogDto, CreateTicketDto, UpdateTicketDto } from './dto/support.dto';
import { sniffImage } from '../../common/sniff-image';
import { FileStoreService } from '../../prisma/file-store.service';
import { docName } from '../../common/lead-name';
import { EMPLOYEE_BRIEF_SELECT } from '../../common/employee-brief';

// 접수→처리중→해결→종료, 종료 전 어디서든 취소.
const TRANSITIONS: Record<SupportTicketStatus, SupportTicketStatus[]> = {
  RECEIVED: ['IN_PROGRESS', 'CANCELED'],
  IN_PROGRESS: ['RESOLVED', 'CANCELED'],
  RESOLVED: ['CLOSED', 'IN_PROGRESS'],
  CLOSED: [],
  CANCELED: [],
};

/** 고객A/S 목록 필터(화면 FilterButton key → 칸) */
const LIST_RULES: ListFilterRules = {
  createdAt: { date: { createdAt: ['createdAt', 'ts'] } },
  kind: { in: 'kind' },
  category: { in: 'category' },
  status: { in: 'status' },
  priority: { in: 'priority' },
  channel: { in: 'channel' },
};
/** 접수 유형 공통 코드 묶음 */
export const AS_CATEGORY = 'AS_CATEGORY';

const LIST_INCLUDE = {
  assignee: { select: EMPLOYEE_BRIEF_SELECT },
  customer: {
    select: { id: true, name: true, phonePrimary: true, ownerOrg: { select: { name: true } } },
  },
  lead: {
    select: {
      id: true,
      leadNo: true,
      customerName: true,
      orgUnitId: true,
      orgUnit: { select: { name: true } },
    },
  },
} satisfies Prisma.SupportTicketInclude;
type TicketRow = Prisma.SupportTicketGetPayload<{ include: typeof LIST_INCLUDE }>;

@Injectable()
export class SupportService {
  constructor(
    private readonly store: FileStoreService,
    private readonly prisma: PrismaService,
    private readonly docNo: DocNoService,
    private readonly eventBus: EventBusService,
    private readonly scope: ScopeService,
    private readonly dataAccess: DataAccessService,
  ) {}

  /** 데이터 범위 — 옛 건은 담당 지점, 새 건은 관련 접수(견적건)·고객의 지점 */
  private scopeWhere(ids: string[] | null): Prisma.SupportTicketWhereInput {
    if (ids === null) return {};
    return {
      OR: [
        { orgUnitId: { in: ids } },
        { lead: { orgUnitId: { in: ids } } },
        { leadId: null, customer: { ownerOrgId: { in: ids } } },
      ],
    };
  }

  /** 홈플래너는 자기 고객의 A/S와 자기가 처리 담당인 A/S만 */
  private async planOnly(principal?: AuthPrincipal): Promise<Prisma.SupportTicketWhereInput> {
    const customer = await this.scope.customerView(principal);
    if (!customer) return {};
    const lead = (await this.scope.leadView(principal))!;
    const me = principal?.employeeId;
    return { OR: [{ customer }, { lead }, ...(me ? [{ assigneeEmpId: me }] : [])] };
  }

  /** 화면에 보낼 모양 — 고객 이름·전화, 관련 접수 번호, 담당 지점(접수 → 고객 → 옛 지점) */
  private view(t: TicketRow) {
    const { customer, lead, ...rest } = t;
    return {
      ...rest,
      customerName: docName(t),
      customerPhone: customer?.phonePrimary ?? null,
      leadNo: lead?.leadNo ?? null,
      orgName: lead?.orgUnit?.name ?? customer?.ownerOrg?.name ?? null,
    };
  }

  /** 접수 유형 — 순서대로(안 쓰는 것도 — 옛 접수의 유형 이름을 보여 주려고. 고르기는 active만) */
  categories() {
    return this.prisma.commonCode.findMany({
      where: { codeGroup: AS_CATEGORY },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { code: true, name: true, isActive: true },
    });
  }

  /** 접수 유형 관리 목록(숨긴 것 포함) */
  manageCategories() {
    return this.prisma.commonCode.findMany({
      where: { codeGroup: AS_CATEGORY },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { id: true, code: true, name: true, sortOrder: true, isActive: true },
    });
  }

  async createCategory(dto: { name: string }) {
    const last = await this.prisma.commonCode.aggregate({
      where: { codeGroup: AS_CATEGORY },
      _max: { sortOrder: true },
    });
    return this.prisma.commonCode.create({
      data: {
        codeGroup: AS_CATEGORY,
        // 코드는 안 보이는 값 — 겹치지 않게 시각으로
        code: `C${Date.now().toString(36).toUpperCase()}`,
        name: dto.name.trim(),
        sortOrder: (last._max.sortOrder ?? 0) + 1,
        isActive: true,
      },
      select: { id: true, code: true, name: true, sortOrder: true, isActive: true },
    });
  }

  async updateCategory(id: string, dto: { name?: string; sortOrder?: number; isActive?: boolean }) {
    const found = await this.prisma.commonCode.findFirst({
      where: { id, codeGroup: AS_CATEGORY },
      select: { id: true },
    });
    if (!found) throw new NotFoundException('접수 유형을 찾을 수 없습니다.');
    return this.prisma.commonCode.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      select: { id: true, code: true, name: true, sortOrder: true, isActive: true },
    });
  }

  /** 고객의 접수(견적건) — A/S 접수 창에서 관련 접수로 고른다(최근 순, 취소 건 빼고) */
  async customerLeads(customerId: string, principal?: AuthPrincipal) {
    await this.scope.assertCustomer(customerId, principal);
    const ids = await this.scope.orgScopeIds(principal);
    const view = await this.scope.leadView(principal);
    const rows = await this.prisma.lead.findMany({
      where: {
        customerId,
        ...(view && { AND: [view] }),
        status: { not: 'CANCELED' },
        ...(ids !== null && { orgUnitId: { in: ids } }),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        id: true,
        leadNo: true,
        moveDate: true,
        serviceLine: true,
        orgUnit: { select: { name: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      leadNo: r.leadNo,
      moveDate: r.moveDate ? r.moveDate.toISOString().slice(0, 10) : null,
      serviceLine: r.serviceLine,
      orgName: r.orgUnit?.name ?? null,
    }));
  }

  async findAll(kind?: string, status?: string, principal?: AuthPrincipal, f?: string, q?: string) {
    const ids = await this.scope.orgScopeIds(principal);
    const text = searchWhere(q, ['ticketNo', 'legacyNo', 'subject', 'content']);
    const cust = searchWhere(q, ['name', 'phonePrimary'], ['phonePrimary']);
    const rows = await this.prisma.supportTicket.findMany({
      where: {
        ...(kind ? { kind } : {}),
        ...(status ? { status } : {}),
        // 1년 지난 데이터는 대표 승인 뒤에(전화번호·문서번호로 한 건 찾기는 그대로)
        ...(await this.dataAccess.where(principal, q)),
        AND: [
          this.scopeWhere(ids),
          await this.planOnly(principal),
          ...listWhere(LIST_RULES, f),
          ...(text ? [{ OR: [...text.OR, ...(cust ? [{ customer: cust }] : [])] }] : []),
        ],
      },
      include: LIST_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: LIST_LIMIT,
    });
    return rows.map((r) => this.view(r));
  }

  async findOne(id: string, principal?: AuthPrincipal) {
    const ids = await this.scope.orgScopeIds(principal);
    const ticket = await this.prisma.supportTicket.findFirst({
      where: { id },
      include: LIST_INCLUDE,
    });
    if (!ticket) throw new NotFoundException(`접수건을 찾을 수 없습니다: ${id}`);
    if (
      ids !== null &&
      !(await this.prisma.supportTicket.count({ where: { id, ...this.scopeWhere(ids) } }))
    ) {
      throw new ForbiddenException('소속 조직의 접수건만 조회할 수 있습니다.');
    }
    const mine = await this.planOnly(principal);
    if (mine.OR && !(await this.prisma.supportTicket.count({ where: { AND: [{ id }, mine] } })))
      throw new ForbiddenException('내가 맡은 고객의 A/S만 볼 수 있습니다.');
    return this.view(ticket);
  }

  /** 고객 — 고른 고객, 아니면 같은 전화번호의 고객, 없으면 새로 만든다 */
  private async resolveCustomer(dto: CreateTicketDto, principal?: AuthPrincipal) {
    if (dto.customerId) {
      await this.scope.assertCustomer(dto.customerId, principal);
      return dto.customerId;
    }
    const phone = (dto.customerPhone ?? '').replace(/\D/g, '');
    if (phone.length < 9 || phone.length > 11)
      throw new BadRequestException('고객을 고르거나 전화번호(숫자 9~11자리)를 입력해 주세요.');
    const found = await this.prisma.customer.findFirst({
      where: { phonePrimary: phone },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (found) return found.id;
    const name = dto.customerName?.trim();
    if (!name) throw new BadRequestException('새 고객이면 고객명을 입력해 주세요.');
    const created = await this.prisma.customer.create({
      data: { name, phonePrimary: phone, ownerOrgId: principal?.employeeOrgUnitId ?? undefined },
      select: { id: true },
    });
    return created.id;
  }

  /** 붙인 사진을 확인해 저장하고, 처리 기록에 이을 값을 돌려준다 */
  private async storePhotos(list?: string[]) {
    const files = (list ?? []).map((data) => {
      const bytes = Buffer.from(data, 'base64');
      const mediaType = sniffImage(bytes);
      if (!mediaType || mediaType === 'image/heic')
        throw new BadRequestException('JPEG·PNG·WebP 사진만 올릴 수 있습니다.');
      if (bytes.length > WORK_PHOTO_MAX_BYTES)
        throw new BadRequestException('사진이 너무 큽니다. 한 장에 8MB까지 올릴 수 있습니다.');
      return { bytes, mediaType };
    });
    return Promise.all(
      files.map(async (f, i) => ({
        sortOrder: i,
        mediaType: f.mediaType,
        size: f.bytes.length,
        ...(await this.store.put(f.bytes, f.mediaType)),
      })),
    );
  }

  async create(dto: CreateTicketDto, principal?: AuthPrincipal) {
    const category = await this.prisma.commonCode.findFirst({
      where: { codeGroup: AS_CATEGORY, code: dto.category, isActive: true },
    });
    if (!category) throw new BadRequestException('접수 유형을 목록에서 다시 골라 주세요.');
    const customerId = await this.resolveCustomer(dto, principal);
    // 관련 접수(견적건)는 같은 고객의 것만
    if (dto.leadId) {
      const lead = await this.prisma.lead.findUnique({
        where: { id: dto.leadId },
        select: { customerId: true },
      });
      if (!lead || lead.customerId !== customerId)
        throw new BadRequestException('관련 접수는 이 고객의 접수에서 골라 주세요.');
    }
    await this.scope.assertContract(dto.contractId, principal);
    const kind = dto.kind ?? 'AS';
    const photos = await this.storePhotos(dto.photos);
    const created = await this.prisma.supportTicket.create({
      data: {
        ticketNo: await this.docNo.next(kind),
        kind,
        category: dto.category,
        subject: dto.subject.trim(),
        content: dto.content.trim(),
        customerId,
        leadId: dto.leadId,
        contractId: dto.contractId,
        channel: dto.channel,
        priority: dto.priority ?? 'NORMAL',
        assigneeEmpId: dto.assigneeEmpId,
        logs: {
          create: { kind: 'CREATED', empId: principal?.employeeId, photos: { create: photos } },
        },
      },
    });
    await this.eventBus.record({
      aggregateType: 'support_ticket',
      aggregateId: created.id,
      eventType: 'support.created',
      payload: {
        kind: created.kind,
        category: created.category,
        by: principal?.employeeId ?? null,
      },
    });
    return created;
  }

  async update(id: string, dto: UpdateTicketDto, principal?: AuthPrincipal) {
    await this.findOne(id, principal);
    await this.scope.assertCustomer(dto.customerId, principal);
    await this.scope.assertContract(dto.contractId, principal);
    // 고객 찾기용 칸(이름·전화)은 저장하지 않는다
    const data = { ...dto };
    delete data.customerName;
    delete data.customerPhone;
    // 담당자는 처리 기록이 남는 길(assign)로만 바꾼다
    delete data.assigneeEmpId;
    // 사진은 접수할 때와 처리 기록으로만 붙인다
    delete data.photos;
    return this.prisma.supportTicket.update({ where: { id }, data });
  }

  async transition(id: string, to: SupportTicketStatus, principal?: AuthPrincipal) {
    const ticket = await this.findOne(id, principal);
    const from = ticket.status as SupportTicketStatus;
    if (!TRANSITIONS[from]?.includes(to)) {
      throw new BadRequestException(`전이 불가: ${from} → ${to}`);
    }
    const updated = await this.prisma.supportTicket.update({
      where: { id },
      data: {
        status: to,
        logs: {
          create: { kind: 'STATUS', fromValue: from, toValue: to, empId: principal?.employeeId },
        },
      },
    });
    await this.eventBus.record({
      aggregateType: 'support_ticket',
      aggregateId: id,
      eventType: `support.${to.toLowerCase()}`,
      payload: { from, to },
    });
    return updated;
  }

  /** 처리 기록 — 오래된 것부터 */
  async logs(id: string, principal?: AuthPrincipal) {
    await this.findOne(id, principal);
    return this.prisma.supportLog.findMany({
      where: { ticketId: id },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        kind: true,
        body: true,
        fromValue: true,
        toValue: true,
        createdAt: true,
        emp: { select: EMPLOYEE_BRIEF_SELECT },
        photos: { orderBy: { sortOrder: 'asc' }, select: { id: true } },
      },
    });
  }

  /** 처리 메모 남기기 — 한 번 남긴 기록은 고치거나 지우지 않는다 */
  async addLog(id: string, dto: AddTicketLogDto, principal?: AuthPrincipal) {
    await this.findOne(id, principal);
    const text = dto.body?.trim() || null;
    if (!text && !dto.photos?.length)
      throw new BadRequestException('처리 내용을 적거나 사진을 붙여 주세요.');
    const photos = await this.storePhotos(dto.photos);
    await this.prisma.supportLog.create({
      data: {
        ticketId: id,
        kind: 'NOTE',
        body: text,
        empId: principal?.employeeId,
        photos: { create: photos },
      },
    });
    return this.logs(id, principal);
  }

  /** 처리 기록 사진 — 그 A/S를 볼 수 있는 사람만 */
  async logPhoto(photoId: string, principal?: AuthPrincipal) {
    const p = await this.prisma.supportLogPhoto.findUnique({
      where: { id: photoId },
      select: {
        mediaType: true,
        bytes: true,
        storageKey: true,
        log: { select: { ticketId: true } },
      },
    });
    if (!p) throw new NotFoundException('사진을 찾을 수 없습니다.');
    await this.findOne(p.log.ticketId, principal);
    return { mediaType: p.mediaType, bytes: await this.store.read(p) };
  }

  /** 담당자로 고를 수 있는 직원 — 본사 직원과 이 A/S의 담당 지점 직원(지점 계정은 자기 지점만) */
  async assignees(id: string, principal?: AuthPrincipal) {
    await this.findOne(id, principal);
    const ticket = await this.prisma.supportTicket.findUniqueOrThrow({
      where: { id },
      select: {
        orgUnitId: true,
        lead: { select: { orgUnitId: true } },
        customer: { select: { ownerOrgId: true } },
      },
    });
    const org = ticket.lead?.orgUnitId ?? ticket.orgUnitId ?? ticket.customer?.ownerOrgId;
    const ids = await this.scope.orgScopeIds(principal);
    return this.prisma.employee.findMany({
      where: {
        isActive: true,
        resignDate: null,
        appUsers: { some: { isActive: true } },
        ...(ids !== null
          ? { orgUnitId: { in: ids } }
          : {
              OR: [{ orgUnit: { type: { not: 'BRANCH' } } }, ...(org ? [{ orgUnitId: org }] : [])],
            }),
      },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        orgUnit: { select: { name: true } },
        position: { select: { name: true } },
      },
    });
  }

  /** 담당자 바꾸기 — 처리 기록에 남기고 새 담당자에게 알린다 */
  async assign(id: string, empId: string | null, principal?: AuthPrincipal) {
    const ticket = await this.findOne(id, principal);
    if ((ticket.assigneeEmpId ?? null) === empId) return ticket;
    const next = empId
      ? (await this.assignees(id, principal)).find((e) => e.id === empId)
      : undefined;
    if (empId && !next) throw new BadRequestException('담당자를 목록에서 다시 골라 주세요.');
    const updated = await this.prisma.supportTicket.update({
      where: { id },
      data: {
        assigneeEmpId: empId,
        logs: {
          create: {
            kind: 'ASSIGNEE',
            fromValue: ticket.assignee?.name ?? null,
            toValue: next?.name ?? null,
            empId: principal?.employeeId,
          },
        },
      },
      include: LIST_INCLUDE,
    });
    await this.eventBus.record({
      aggregateType: 'support_ticket',
      aggregateId: id,
      eventType: 'support.assigned',
      payload: { assigneeEmpId: empId, fromAssigneeEmpId: ticket.assigneeEmpId },
    });
    return this.view(updated);
  }
}
