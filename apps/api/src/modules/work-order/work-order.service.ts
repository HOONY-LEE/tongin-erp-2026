import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthPrincipal } from '@tongin/shared';
import { DocNoService } from '../../prisma/doc-no.service';
import { LIST_LIMIT, listWhere, type ListFilterRules } from '../../common/list-filter';
import { PrismaService } from '../../prisma/prisma.service';
import { EventBusService } from '../../events/event-bus.service';
import { ScopeService } from '../../scope/scope.service';
import { DataAccessService } from '../data-access/data-access.service';
import { LeadService } from '../lead/lead.service';
import { CreateAssignmentDto, CreateWorkOrderDto } from './dto/work-order.dto';

/** 작업오더 목록 필터(화면 FilterButton key → 칸) */
const LIST_RULES: ListFilterRules = {
  period: {
    date: { scheduledDate: ['scheduledDate', 'date'], createdAt: ['createdAt', 'ts'] },
  },
  status: { in: 'status' },
};

@Injectable()
export class WorkOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly docNo: DocNoService,
    private readonly eventBus: EventBusService,
    private readonly scope: ScopeService,
    private readonly dataAccess: DataAccessService,
    private readonly leadService: LeadService,
  ) {}

  /**
   * 조회 가능한 조직 id. 전속업체 사용자는 조직이 아니라 partnerId로 제한되므로 스코프를 적용하지 않는다.
   * null = 제한 없음.
   */
  private async orgIds(principal?: AuthPrincipal): Promise<string[] | null> {
    if (principal?.partnerId) return null;
    return this.scope.orgScopeIds(principal);
  }

  /** 전속업체 사용자(principal.partnerId)는 본인 소속 작업오더만 + 원가(billedCost) 마스킹 (OPS-04). */
  async findAll(status?: string, principal?: AuthPrincipal, f?: string, q?: string) {
    const ids = await this.orgIds(principal);
    const rows = await this.prisma.workOrder.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(principal?.partnerId ? { partnerId: principal.partnerId } : {}),
        ...(ids === null ? {} : { orgUnitId: { in: ids } }),
        // 1년 지난 데이터는 대표 승인 뒤에(전화번호·문서번호로 한 건 찾기는 그대로)
        ...(await this.dataAccess.where(principal, q)),
        AND: listWhere(LIST_RULES, f, q, [
          'workNo',
          'legacyNo',
          'contract.contractNo',
          'contract.customer.name',
          'lead.customerName',
        ]),
      },
      orderBy: { createdAt: 'desc' },
      take: LIST_LIMIT,
    });
    if (principal?.partnerId) rows.forEach((r) => this.maskCost(r));
    return rows;
  }

  async findOne(id: string, principal?: AuthPrincipal) {
    const wo = await this.prisma.workOrder.findUnique({
      where: { id },
      include: { assignments: true },
    });
    if (!wo) throw new NotFoundException(`작업오더를 찾을 수 없습니다: ${id}`);
    if (principal?.partnerId && wo.partnerId !== principal.partnerId) {
      throw new ForbiddenException('해당 작업오더에 접근 권한이 없습니다.');
    }
    const ids = await this.orgIds(principal);
    if (ids !== null && !ids.includes(wo.orgUnitId)) {
      throw new ForbiddenException('소속 조직의 작업오더만 조회할 수 있습니다.');
    }
    if (principal?.partnerId) this.maskCost(wo);
    return wo;
  }

  /** 외부 전속업체엔 원가/정산금액(billedCost) 노출 금지 (설계노트: 단가·정산금액 마스킹). */
  private maskCost(wo: { billedCost: unknown }) {
    wo.billedCost = null;
  }

  /** 작업토스: 계약(SIGNED)→작업오더 전환 + 리드 CONTRACTED→WORK_TOSS */
  async create(dto: CreateWorkOrderDto, principal?: AuthPrincipal) {
    const contract = await this.prisma.contract.findUnique({ where: { id: dto.contractId } });
    if (!contract) throw new BadRequestException('존재하지 않는 계약입니다.');
    const ids = await this.orgIds(principal);
    if (ids !== null && !ids.includes(contract.orgUnitId)) {
      throw new ForbiddenException('소속 조직의 계약만 작업토스할 수 있습니다.');
    }
    // 고객 서명 또는 계약금 입금(= 계약 성립) 중 하나면 작업을 잡을 수 있다
    if (contract.status !== 'SIGNED') {
      const depositPaid = await this.prisma.payment.count({
        where: { contractId: contract.id, kind: 'DEPOSIT', status: 'PAID' },
      });
      if (contract.status === 'CANCELED' || !depositPaid) {
        throw new BadRequestException('고객 서명 또는 계약금 입금 후에 작업을 만들 수 있습니다.');
      }
    }
    if (!contract.approvedAt)
      throw new BadRequestException('본사 계약 승인 뒤에 작업을 만들 수 있습니다.');
    const dup = await this.prisma.workOrder.findUnique({ where: { contractId: dto.contractId } });
    if (dup) throw new BadRequestException('이미 작업오더가 생성된 계약입니다.');

    // 작업오더 생성과 리드 전이는 한 트랜잭션 — 전이가 막히면 작업오더만 남는 일이 없도록
    const { created, transition } = await this.prisma.$transaction(async (tx) => {
      const row = await tx.workOrder.create({
        data: {
          workNo: await this.docNo.next('WO'),
          contractId: contract.id,
          leadId: contract.leadId,
          orgUnitId: contract.orgUnitId,
          partnerId: dto.partnerId,
          scheduledDate: dto.scheduledDate ? new Date(dto.scheduledDate) : undefined,
          billedCost: dto.billedCost,
        },
      });
      const t = await this.leadService.advanceInTx(tx, contract.leadId, 'WORK_TOSS');
      return { created: row, transition: t };
    });
    await this.leadService.emitTransition(transition, 'WORK_TOSS');
    await this.eventBus.record({
      aggregateType: 'work_order',
      aggregateId: created.id,
      eventType: 'work_order.created',
      payload: { workNo: created.workNo, contractId: contract.id },
    });
    // 전속업체는 앱을 설치하지 않으므로 알림톡이 유일하게 닿는 채널(OPS-04)
    if (created.partnerId) await this.notifyOutsource(created.id, created.partnerId);
    return created;
  }

  async addAssignment(workOrderId: string, dto: CreateAssignmentDto, principal?: AuthPrincipal) {
    const wo = await this.findOne(workOrderId, principal);
    const created = await this.prisma.workAssignment.create({
      data: {
        workOrderId,
        employeeId: dto.employeeId,
        resourceType: dto.resourceType,
        resourceRef: dto.resourceRef,
        scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : undefined,
      },
    });
    // 배정된 직원에게 알림톡 — 현장은 앱 푸시 대신 알림톡으로 받는다.
    // 페이로드에 전화번호는 싣지 않는다(에이전트 입력으로 넘어감) — 알림 리스너가 employeeId로 조회
    if (dto.employeeId) {
      await this.eventBus.record({
        aggregateType: 'work_order',
        aggregateId: workOrderId,
        eventType: 'work_order.assigned',
        payload: {
          workNo: wo.workNo,
          scheduledDate: wo.scheduledDate ? wo.scheduledDate.toISOString().slice(0, 10) : null,
          workOrderId,
          employeeId: dto.employeeId,
        },
      });
    }
    return created;
  }

  /** 전속업체 담당자에게 작업 배정 알림톡. 연락처 조회·없으면 건너뛰기는 알림 리스너가 한다. */
  private async notifyOutsource(workOrderId: string, partnerId: string) {
    const wo = await this.prisma.workOrder.findUnique({ where: { id: workOrderId } });
    if (!wo) return;
    await this.eventBus.record({
      aggregateType: 'work_order',
      aggregateId: workOrderId,
      eventType: 'work_order.assigned',
      payload: {
        workNo: wo.workNo,
        scheduledDate: wo.scheduledDate ? wo.scheduledDate.toISOString().slice(0, 10) : null,
        workOrderId,
        partnerId,
      },
    });
  }

  /** 작업 시작 → 작업오더만 IN_PROGRESS(접수는 작업토스 그대로 — 완료 때 바로 작업완료) */
  async start(id: string, principal?: AuthPrincipal) {
    const wo = await this.findOne(id, principal);
    if (wo.status !== 'ASSIGNED') throw new BadRequestException(`시작 불가 상태: ${wo.status}`);
    const updated = await this.prisma.workOrder.update({
      where: { id },
      data: { status: 'IN_PROGRESS' },
    });
    await this.emit(id, 'work_order.started', wo.workNo);
    return updated;
  }

  /** 작업 완료 → DONE + 리드 DONE (잔금은 contract payment kind=BALANCE로 처리) */
  async complete(id: string, principal?: AuthPrincipal) {
    const wo = await this.findOne(id, principal);
    if (wo.status !== 'IN_PROGRESS') throw new BadRequestException(`완료 불가 상태: ${wo.status}`);
    const { updated, transition } = await this.prisma.$transaction(async (tx) => {
      const row = await tx.workOrder.update({ where: { id }, data: { status: 'DONE' } });
      const t = await this.leadService.transitionInTx(tx, wo.leadId, 'DONE');
      return { updated: row, transition: t };
    });
    await this.leadService.emitTransition(transition, 'DONE');
    await this.emit(id, 'work_order.completed', wo.workNo);
    return updated;
  }

  private emit(id: string, eventType: string, workNo: string) {
    return this.eventBus.record({
      aggregateType: 'work_order',
      aggregateId: id,
      eventType,
      payload: { workNo },
    });
  }
}
