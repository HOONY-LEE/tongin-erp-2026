import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthPrincipal, ServiceOrderStatus } from '@tongin/shared';
import { DocNoService } from '../../prisma/doc-no.service';
import { LIST_LIMIT, listWhere, searchWhere, type ListFilterRules } from '../../common/list-filter';
import { PrismaService } from '../../prisma/prisma.service';
import { EventBusService } from '../../events/event-bus.service';
import { ScopeService } from '../../scope/scope.service';
import { DataAccessService } from '../data-access/data-access.service';
import { CreateServiceOrderDto } from './dto/create-service-order.dto';
import { UpdateServiceOrderDto } from './dto/update-service-order.dto';

// 상태 전이: 요청→일정확정→완료, 종료 전 어디서든 취소.
const TRANSITIONS: Record<ServiceOrderStatus, ServiceOrderStatus[]> = {
  REQUESTED: ['SCHEDULED', 'CANCELED'],
  SCHEDULED: ['DONE', 'CANCELED'],
  DONE: [],
  CANCELED: [],
};

/** 서비스 주문 목록 필터(화면 FilterButton key → 칸) */
const LIST_RULES: ListFilterRules = {
  period: {
    date: { scheduledDate: ['scheduledDate', 'date'], createdAt: ['createdAt', 'ts'] },
  },
  serviceLine: { in: 'serviceLine' },
  status: { in: 'status' },
  orgUnitId: { in: 'orgUnitId' },
};

@Injectable()
export class ServiceOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly docNo: DocNoService,
    private readonly eventBus: EventBusService,
    private readonly scope: ScopeService,
    private readonly dataAccess: DataAccessService,
  ) {}

  async findAll(
    serviceLine?: string,
    status?: string,
    principal?: AuthPrincipal,
    f?: string,
    q?: string,
  ) {
    const ids = await this.scope.orgScopeIds(principal);
    // 고객은 관계가 없어(customerId만) 이름·전화로 찾은 고객 id로 잇는다
    const text = searchWhere(q, ['orderNo', 'legacyNo', 'address', 'note']);
    const cust = searchWhere(q, ['name', 'phonePrimary'], ['phonePrimary']);
    const custIds = cust
      ? (await this.prisma.customer.findMany({ where: cust, select: { id: true }, take: 500 })).map(
          (c) => c.id,
        )
      : [];
    return this.prisma.serviceOrder.findMany({
      where: {
        ...(serviceLine ? { serviceLine } : {}),
        ...(status ? { status } : {}),
        ...(ids === null ? {} : { orgUnitId: { in: ids } }),
        // 1년 지난 데이터는 대표 승인 뒤에(전화번호·문서번호로 한 건 찾기는 그대로)
        ...(await this.dataAccess.where(principal, q)),
        AND: [
          ...listWhere(LIST_RULES, f),
          ...(text
            ? [{ OR: [...text.OR, ...(custIds.length ? [{ customerId: { in: custIds } }] : [])] }]
            : []),
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: LIST_LIMIT,
    });
  }

  async findOne(id: string, principal?: AuthPrincipal) {
    const order = await this.prisma.serviceOrder.findUnique({ where: { id } });
    if (!order) throw new NotFoundException(`서비스 주문을 찾을 수 없습니다: ${id}`);
    const ids = await this.scope.orgScopeIds(principal);
    if (ids !== null && !ids.includes(order.orgUnitId)) {
      throw new ForbiddenException('소속 조직의 서비스 주문만 조회할 수 있습니다.');
    }
    return order;
  }

  async create(dto: CreateServiceOrderDto, principal?: AuthPrincipal) {
    const ids = await this.scope.orgScopeIds(principal);
    if (ids !== null && !ids.includes(dto.orgUnitId)) {
      throw new ForbiddenException('소속 조직으로만 등록할 수 있습니다.');
    }
    await this.scope.assertCustomer(dto.customerId, principal);
    const created = await this.prisma.serviceOrder.create({
      data: {
        orderNo: await this.docNo.next('SV'),
        serviceLine: dto.serviceLine,
        orgUnitId: dto.orgUnitId,
        productId: dto.productId,
        customerId: dto.customerId,
        scheduledDate: dto.scheduledDate ? new Date(dto.scheduledDate) : undefined,
        address: dto.address,
        amount: dto.amount,
        note: dto.note,
        assignedEmpId: dto.assignedEmpId,
      },
    });
    await this.eventBus.record({
      aggregateType: 'service_order',
      aggregateId: created.id,
      eventType: 'service_order.created',
      payload: { serviceLine: created.serviceLine },
    });
    return created;
  }

  async update(id: string, dto: UpdateServiceOrderDto, principal?: AuthPrincipal) {
    await this.findOne(id, principal);
    // 담당 지점을 바꿀 때도 내 범위 안 조직으로만(남의 지점으로 넘기지 못하게)
    if (dto.orgUnitId) {
      const ids = await this.scope.orgScopeIds(principal);
      if (ids !== null && !ids.includes(dto.orgUnitId)) {
        throw new ForbiddenException('소속 조직으로만 옮길 수 있습니다.');
      }
    }
    await this.scope.assertCustomer(dto.customerId, principal);
    return this.prisma.serviceOrder.update({
      where: { id },
      data: {
        ...dto,
        scheduledDate: dto.scheduledDate ? new Date(dto.scheduledDate) : undefined,
      },
    });
  }

  /** 상태 전이(요청→일정확정→완료/취소). */
  async transition(id: string, to: ServiceOrderStatus, principal?: AuthPrincipal) {
    const order = await this.findOne(id, principal);
    const from = order.status as ServiceOrderStatus;
    if (!TRANSITIONS[from]?.includes(to)) {
      throw new BadRequestException(`전이 불가: ${from} → ${to}`);
    }
    const updated = await this.prisma.serviceOrder.update({ where: { id }, data: { status: to } });
    await this.eventBus.record({
      aggregateType: 'service_order',
      aggregateId: id,
      eventType: `service_order.${to.toLowerCase()}`,
      payload: { from, to },
    });
    return updated;
  }
}
