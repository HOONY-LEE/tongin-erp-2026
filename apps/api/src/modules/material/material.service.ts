import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthPrincipal } from '@tongin/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { createWithCode, normalizeName } from '../../common/util/master-code';
import { EventBusService } from '../../events/event-bus.service';
import { ScopeService } from '../../scope/scope.service';
import { CreateMaterialDto } from './dto/create-material.dto';
import { UpdateMaterialDto } from './dto/update-material.dto';
import { CreateMovementDto } from './dto/create-movement.dto';

/**
 * 자재·재고 — 재고는 자리(본사 = null, 지점 = 그 지점)마다 따로 센다.
 * 본사는 본사 자재만, 지점은 자기가 등록한 자재와 본사에서 받은(재고가 오간) 본사 자재를 본다.
 */
@Injectable()
export class MaterialService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
    private readonly scope: ScopeService,
  ) {}

  /** 누구의 재고인가 — 본사(전체 범위)는 null, 지점은 그 지점 */
  private async place(p?: AuthPrincipal): Promise<string | null> {
    const ids = await this.scope.orgScopeIds(p);
    if (ids === null) return null;
    const own = p?.employeeOrgUnitId && ids.includes(p.employeeOrgUnitId);
    const id = own ? p.employeeOrgUnitId : ids[0];
    if (!id) throw new ForbiddenException('소속 지점이 없어 자재를 다룰 수 없습니다.');
    return id;
  }

  /** 그 자리에서 보이는 자재 */
  private visible(place: string | null): Prisma.MaterialWhereInput {
    if (place === null) return { orgUnitId: null };
    return {
      OR: [{ orgUnitId: place }, { orgUnitId: null, movements: { some: { orgUnitId: place } } }],
    };
  }

  private view<T extends { orgUnitId: string | null; safetyStock: number }>(
    m: T,
    stock: number,
    place: string | null,
  ) {
    // 안전재고는 등록한 쪽 기준 — 지점이 받은 본사 자재에는 본사 기준을 대지 않는다
    const mine = m.orgUnitId === place;
    return { ...m, stock, mine, lowStock: mine && stock < m.safetyStock };
  }

  /** 본사에 발주할 수 있는 품목 — 쓰는 중인 본사 자재(본사 재고 수는 보내지 않는다) */
  catalog() {
    return this.prisma.material.findMany({
      where: { orgUnitId: null, isActive: true },
      select: { id: true, code: true, name: true, category: true, unit: true },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
  }

  /** 자재 목록 + 현재고(수불 합산) + 안전재고 미만 경고. */
  async findAll(category?: string, p?: AuthPrincipal) {
    const place = await this.place(p);
    const materials = await this.prisma.material.findMany({
      where: { ...this.visible(place), ...(category ? { category } : {}) },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    const stockMap = await this.stockMap(place);
    return materials.map((m) => this.view(m, stockMap.get(m.id) ?? 0, place));
  }

  async findOne(id: string, p?: AuthPrincipal) {
    const place = await this.place(p);
    const material = await this.prisma.material.findFirst({
      where: { id, ...this.visible(place) },
      include: {
        movements: { where: { orgUnitId: place }, orderBy: { createdAt: 'desc' }, take: 50 },
      },
    });
    if (!material) throw new NotFoundException(`자재를 찾을 수 없습니다: ${id}`);
    return this.view(material, await this.stockOf(id, place), place);
  }

  /** 고치기·지우기는 등록한 쪽만 — 지점이 본사 자재를 바꾸지 못하게 */
  private async assertMine(id: string, p?: AuthPrincipal) {
    const m = await this.findOne(id, p);
    if (!m.mine) throw new ForbiddenException('본사가 등록한 자재는 본사에서만 고칠 수 있습니다.');
    return m;
  }

  async create(dto: CreateMaterialDto, p?: AuthPrincipal) {
    const orgUnitId = await this.place(p);
    const name = normalizeName(dto.name);
    await this.assertNameFree(name, orgUnitId);
    try {
      return await createWithCode(
        (prefix) =>
          this.prisma.material.findMany({
            where: { code: { startsWith: prefix } },
            select: { code: true },
          }),
        'MAT',
        (code) => this.prisma.material.create({ data: { ...dto, name, code, orgUnitId } }),
      );
    } catch (e) {
      throw this.mapError(e);
    }
  }

  async update(id: string, dto: UpdateMaterialDto, p?: AuthPrincipal) {
    const cur = await this.assertMine(id, p);
    const name = dto.name === undefined ? undefined : normalizeName(dto.name);
    if (name !== undefined) await this.assertNameFree(name, cur.orgUnitId, id);
    try {
      return await this.prisma.material.update({ where: { id }, data: { ...dto, name } });
    } catch (e) {
      throw this.mapError(e);
    }
  }

  async remove(id: string, p?: AuthPrincipal) {
    await this.assertMine(id, p);
    try {
      return await this.prisma.material.delete({ where: { id } });
    } catch (e) {
      // 접수·작업·견적 등에서 참조 중 — 지우면 기록이 깨진다
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2003') {
        throw new ConflictException(
          "다른 데이터에서 쓰고 있는 자재라 삭제할 수 없습니다. 더 쓰지 않으려면 '사용 안 함'으로 바꿔 주세요.",
        );
      }
      throw e;
    }
  }

  /** 입출고/조정 기록 → 현재고 갱신은 수불 합산이므로 별도 잔고 테이블 불필요. */
  async createMovement(materialId: string, dto: CreateMovementDto, p?: AuthPrincipal) {
    const place = await this.place(p);
    await this.findOne(materialId, p);
    let qtyDelta: number;
    if (dto.type === 'IN') qtyDelta = dto.qty;
    else if (dto.type === 'OUT') qtyDelta = -dto.qty;
    else qtyDelta = dto.adjustIncrease === false ? -dto.qty : dto.qty;

    if (qtyDelta < 0) {
      const current = await this.stockOf(materialId, place);
      if (current + qtyDelta < 0) {
        throw new BadRequestException(`재고 부족: 현재고 ${current}, 출고/감소 ${-qtyDelta}`);
      }
    }

    const movement = await this.prisma.stockMovement.create({
      data: {
        materialId,
        orgUnitId: place,
        type: dto.type,
        qtyDelta,
        reason: dto.reason,
      },
    });
    await this.eventBus.record({
      aggregateType: 'material',
      aggregateId: materialId,
      eventType: 'stock.moved',
      payload: { type: dto.type, qtyDelta },
    });
    return movement;
  }

  private async stockOf(materialId: string, place: string | null): Promise<number> {
    const agg = await this.prisma.stockMovement.aggregate({
      where: { materialId, orgUnitId: place },
      _sum: { qtyDelta: true },
    });
    return agg._sum.qtyDelta ?? 0;
  }

  private async stockMap(place: string | null): Promise<Map<string, number>> {
    const grouped = await this.prisma.stockMovement.groupBy({
      by: ['materialId'],
      where: { orgUnitId: place },
      _sum: { qtyDelta: true },
    });
    return new Map(grouped.map((g) => [g.materialId, g._sum.qtyDelta ?? 0]));
  }

  private mapError(e: unknown): Error {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return new ConflictException('이미 같은 값이 있습니다.');
    }
    return e as Error;
  }

  /** 이름 중복 검사(대소문자·공백 차이 무시) — 본사끼리, 같은 지점끼리만 */
  private async assertNameFree(name: string, orgUnitId: string | null, exceptId?: string) {
    const dup = await this.prisma.material.findFirst({
      where: {
        orgUnitId,
        name: { equals: name, mode: 'insensitive' },
        ...(exceptId ? { id: { not: exceptId } } : {}),
      },
      select: { id: true },
    });
    if (dup) throw new ConflictException(`이미 같은 이름의 자재가 있습니다: ${name}`);
  }
}
