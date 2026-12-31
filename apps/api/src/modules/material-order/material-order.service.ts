import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthPrincipal } from '@tongin/shared';
import { DocNoService } from '../../prisma/doc-no.service';
import { PrismaService } from '../../prisma/prisma.service';
import { EventBusService } from '../../events/event-bus.service';
import { ScopeService } from '../../scope/scope.service';
import { LIST_LIMIT, listWhere, type ListFilterRules } from '../../common/list-filter';
import { CreateMaterialOrderDto } from './dto/create-material-order.dto';

/** 발주 목록 필터(화면 FilterButton key → 칸) */
const LIST_RULES: ListFilterRules = {
  createdAt: { date: { createdAt: ['createdAt', 'ts'] } },
  status: { in: 'status' },
  orgUnitId: { in: 'orgUnitId' },
};

/**
 * MM-02: 가맹점 발주. 지점이 본사에 자재(박스·포장지·유니폼)를 발주 →
 * 승인 → 출고(SHIPPED) 시 본사 재고를 전표(OUT)로 차감하고 그 지점 재고에 입고(IN)로 넣는다. EST-03 차감 패턴 재사용.
 */
@Injectable()
export class MaterialOrderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly docNo: DocNoService,
    private readonly eventBus: EventBusService,
    private readonly scope: ScopeService,
  ) {}

  async findAll(
    orgUnitId?: string,
    status?: string,
    principal?: AuthPrincipal,
    f?: string,
    q?: string,
  ) {
    const ids = await this.scope.orgScopeIds(principal);
    return this.prisma.materialOrder.findMany({
      where: {
        ...(ids === null ? (orgUnitId ? { orgUnitId } : {}) : { orgUnitId: { in: ids } }),
        ...(status ? { status } : {}),
        AND: listWhere(LIST_RULES, f, q, ['orderNo', 'legacyNo', 'note', 'orgUnit.name']),
      },
      include: { orgUnit: true, lines: { include: { material: true } } },
      orderBy: { createdAt: 'desc' },
      take: LIST_LIMIT,
    });
  }

  async findOne(id: string, principal?: AuthPrincipal) {
    const order = await this.prisma.materialOrder.findUnique({
      where: { id },
      include: { orgUnit: true, lines: { include: { material: true } } },
    });
    if (!order) throw new NotFoundException(`발주를 찾을 수 없습니다: ${id}`);
    const ids = await this.scope.orgScopeIds(principal);
    if (ids !== null && !ids.includes(order.orgUnitId)) {
      throw new ForbiddenException('소속 조직의 발주만 조회할 수 있습니다.');
    }
    return order;
  }

  async create(dto: CreateMaterialOrderDto, principal?: AuthPrincipal) {
    const ids = await this.scope.orgScopeIds(principal);
    if (ids !== null && !ids.includes(dto.orgUnitId)) {
      throw new ForbiddenException('소속 조직으로만 발주할 수 있습니다.');
    }
    const org = await this.prisma.orgUnit.findUnique({ where: { id: dto.orgUnitId } });
    if (!org) throw new BadRequestException('존재하지 않는 발주 지점(orgUnitId)입니다.');
    const materialIds = [...new Set(dto.lines.map((l) => l.materialId))];
    const found = await this.prisma.material.count({
      where: { id: { in: materialIds }, orgUnitId: null },
    });
    if (found !== materialIds.length)
      throw new BadRequestException('본사에 발주할 수 없는 자재가 들어 있습니다.');

    return this.prisma.materialOrder.create({
      data: {
        orderNo: await this.docNo.next('MO'),
        orgUnitId: dto.orgUnitId,
        note: dto.note,
        lines: { create: dto.lines.map((l) => ({ materialId: l.materialId, qty: l.qty })) },
      },
      include: { lines: true },
    });
  }

  /**
   * 승인·출고는 본사(전체 범위)만 — 지점 계정도 발주 쓰기 권한(MATERIAL_ORDER.UPDATE)이 있어
   * 자기 발주를 스스로 승인·출고해 본사 재고를 빼 갈 수 있었다
   */
  private async assertHq(principal?: AuthPrincipal) {
    if ((await this.scope.orgScopeIds(principal)) !== null) {
      throw new ForbiddenException('발주 승인·출고는 본사에서만 할 수 있습니다.');
    }
  }

  async approve(id: string, principal?: AuthPrincipal) {
    await this.assertHq(principal);
    const order = await this.findOne(id, principal);
    if (order.status !== 'REQUESTED')
      throw new BadRequestException(`승인 불가 상태: ${order.status}`);
    return this.prisma.materialOrder.update({ where: { id }, data: { status: 'APPROVED' } });
  }

  async cancel(id: string, principal?: AuthPrincipal) {
    const order = await this.findOne(id, principal);
    if (order.status === 'SHIPPED')
      throw new BadRequestException('이미 출고된 발주는 취소할 수 없습니다.');
    if (order.status === 'CANCELED') return order;
    return this.prisma.materialOrder.update({ where: { id }, data: { status: 'CANCELED' } });
  }

  /** 출고: 승인된 발주의 자재를 본사 재고에서 일괄 OUT(전표). 트랜잭션·재고부족 방지. */
  async ship(id: string, principal?: AuthPrincipal) {
    await this.assertHq(principal);
    const order = await this.prisma.materialOrder.findUnique({
      where: { id },
      include: { lines: { include: { material: true } } },
    });
    if (!order) throw new NotFoundException(`발주를 찾을 수 없습니다: ${id}`);
    const ids = await this.scope.orgScopeIds(principal);
    if (ids !== null && !ids.includes(order.orgUnitId)) {
      throw new ForbiddenException('소속 조직의 발주만 출고할 수 있습니다.');
    }
    if (order.status !== 'APPROVED')
      throw new BadRequestException(`출고 불가 상태: ${order.status} (APPROVED만 가능)`);

    // 자재별 소요량 합산 → 재고 사전 검증(부분 출고 방지)
    const required = new Map<string, number>();
    for (const l of order.lines)
      required.set(l.materialId, (required.get(l.materialId) ?? 0) + l.qty);
    for (const [materialId, need] of required) {
      const agg = await this.prisma.stockMovement.aggregate({
        where: { materialId, orgUnitId: null },
        _sum: { qtyDelta: true },
      });
      const stock = agg._sum.qtyDelta ?? 0;
      if (stock < need) {
        const name =
          order.lines.find((l) => l.materialId === materialId)?.material.name ?? materialId;
        throw new BadRequestException(`재고 부족: ${name} — 현재고 ${stock}, 필요 ${need}`);
      }
    }

    const shippedAt = new Date();
    const moved = await this.prisma.$transaction(async (tx) => {
      const result: { materialId: string; qtyDelta: number }[] = [];
      for (const l of order.lines) {
        const movement = await tx.stockMovement.create({
          data: {
            materialId: l.materialId,
            type: 'OUT',
            qtyDelta: -l.qty,
            reason: `가맹점 발주 ${order.orderNo} 출고`,
            refType: 'MATERIAL_ORDER',
            refId: id,
          },
        });
        // 받는 지점 재고에 입고
        await tx.stockMovement.create({
          data: {
            materialId: l.materialId,
            orgUnitId: order.orgUnitId,
            type: 'IN',
            qtyDelta: l.qty,
            reason: `본사 발주 ${order.orderNo} 입고`,
            refType: 'MATERIAL_ORDER',
            refId: id,
          },
        });
        await tx.materialOrderLine.update({
          where: { id: l.id },
          data: { stockMovementId: movement.id },
        });
        result.push({ materialId: l.materialId, qtyDelta: -l.qty });
      }
      await tx.materialOrder.update({ where: { id }, data: { status: 'SHIPPED', shippedAt } });
      return result;
    });

    await this.eventBus.record({
      aggregateType: 'material_order',
      aggregateId: id,
      eventType: 'material_order.shipped',
      payload: {
        orderNo: order.orderNo,
        orgUnitId: order.orgUnitId,
        lineCount: order.lines.length,
      },
    });
    for (const m of moved) {
      await this.eventBus.record({
        aggregateType: 'material',
        aggregateId: m.materialId,
        eventType: 'stock.moved',
        payload: { type: 'OUT', qtyDelta: m.qtyDelta, refType: 'MATERIAL_ORDER', refId: id },
      });
    }
    return { shipped: moved.length };
  }
}
