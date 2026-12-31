import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthPrincipal } from '@tongin/shared';
import { LIST_LIMIT, listWhere, searchWhere, type ListFilterRules } from '../../common/list-filter';
import { PrismaService } from '../../prisma/prisma.service';
import { EventBusService } from '../../events/event-bus.service';
import { ScopeService } from '../../scope/scope.service';
import { DataAccessService } from '../data-access/data-access.service';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { UpdateCustomerDto } from './dto/update-customer.dto';

const GRADE_GROUP = 'CUSTOMER_GRADE';

/** 고객 목록 필터(화면 FilterButton key → 칸) */
const LIST_RULES: ListFilterRules = {
  createdAt: { date: { createdAt: ['createdAt', 'ts'] } },
  grade: { in: 'grade' },
  ownerOrgId: { in: 'ownerOrgId' },
  smsOptOut: { one: { true: { smsOptOut: true }, false: { smsOptOut: false } } },
};

@Injectable()
export class CustomerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly dataAccess: DataAccessService,
    private readonly eventBus: EventBusService,
  ) {}

  /**
   * 지점 계정은 자기 지점 고객만 — 담당 지점이 우리 지점이거나, 우리 지점 접수가 있는 고객.
   * 옛 CS에서 옮긴 고객은 담당 지점이 비어 있으므로(null) 비었다고 보여 주면 전 고객이 보인다.
   */
  private async scopeWhere(principal?: AuthPrincipal): Promise<Prisma.CustomerWhereInput | null> {
    const ids = await this.scope.orgScopeIds(principal);
    if (ids === null) return null;
    return {
      OR: [{ ownerOrgId: { in: ids } }, { leads: { some: { orgUnitId: { in: ids } } } }],
    };
  }

  private async assertScope(ownerOrgId: string | null, principal?: AuthPrincipal) {
    const ids = await this.scope.orgScopeIds(principal);
    if (ids === null || ownerOrgId === null) return;
    if (!ids.includes(ownerOrgId)) {
      throw new ForbiddenException('소속 지점의 고객만 다룰 수 있습니다.');
    }
  }

  async findAll(phone?: string, principal?: AuthPrincipal, f?: string, q?: string) {
    const scoped = await this.scopeWhere(principal);
    const mine = await this.scope.customerView(principal);
    // 다른 이름으로 접수한 적이 있는 고객도 그 이름으로 찾는다
    const word = q?.trim();
    const aliased = word
      ? await this.prisma.lead.findMany({
          where: {
            customerName: { contains: word, mode: 'insensitive' },
            customerId: { not: null },
          },
          distinct: ['customerId'],
          select: { customerId: true },
          take: LIST_LIMIT,
        })
      : [];
    const rows = await this.prisma.customer.findMany({
      where: {
        ...(phone ? { phonePrimary: phone.replace(/\D/g, '') } : {}),
        // 1년 지난 데이터는 대표 승인 뒤에(전화번호·문서번호로 한 건 찾기는 그대로)
        ...(await this.dataAccess.where(principal, q)),
        AND: [
          ...(scoped ? [scoped] : []),
          ...(mine ? [mine] : []),
          ...listWhere(LIST_RULES, f),
          ...(word
            ? [
                {
                  OR: [
                    searchWhere(
                      word,
                      ['customerNo', 'legacyNo', 'name', 'addr', 'phonePrimary'],
                      ['phonePrimary'],
                    )!,
                    { id: { in: aliased.map((l) => l.customerId as string) } },
                  ],
                },
              ]
            : []),
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: LIST_LIMIT,
    });
    return this.withOtherNames(rows, principal);
  }

  /** 대표 이름과 다른 이름으로 접수한 적이 있으면 그 이름들을 붙인다 — 내가 볼 수 있는 접수에서만 */
  private async withOtherNames<T extends { id: string; name: string }>(
    rows: T[],
    principal?: AuthPrincipal,
  ) {
    const ids = await this.scope.orgScopeIds(principal);
    const used = rows.length
      ? await this.prisma.lead.groupBy({
          by: ['customerId', 'customerName'],
          where: {
            customerId: { in: rows.map((r) => r.id) },
            customerName: { not: null },
            ...(ids === null ? {} : { orgUnitId: { in: ids } }),
          },
        })
      : [];
    const names = new Map<string, string[]>();
    for (const u of used)
      names.set(u.customerId!, [...(names.get(u.customerId!) ?? []), u.customerName!]);
    return rows.map((r) => ({
      ...r,
      otherNames: (names.get(r.id) ?? []).filter((n) => n !== r.name),
    }));
  }

  /** 고객 등급 — 공통코드 CUSTOMER_GRADE(관리자가 고객관리 설정에서 정의) */
  grades() {
    return this.prisma.commonCode.findMany({
      where: { codeGroup: GRADE_GROUP, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { code: true, name: true },
    });
  }

  /** 등급은 정의된 값만 — 없는 값이면 400 */
  private async assertGrade(grade?: string | null) {
    if (!grade) return;
    const ok = await this.prisma.commonCode.findFirst({
      where: { codeGroup: GRADE_GROUP, code: grade },
      select: { id: true },
    });
    if (!ok) throw new BadRequestException(`없는 고객 등급입니다: ${grade}`);
  }

  async findOne(id: string, principal?: AuthPrincipal) {
    const found = await this.prisma.customer.findUnique({ where: { id } });
    if (!found) throw new NotFoundException(`고객을 찾을 수 없습니다: ${id}`);
    const limits = [await this.scopeWhere(principal), await this.scope.customerView(principal)];
    const mine = limits.filter((x) => x !== null);
    if (mine.length && !(await this.prisma.customer.count({ where: { AND: [{ id }, ...mine] } })))
      throw new ForbiddenException('내가 맡은 고객만 볼 수 있습니다.');
    return found;
  }

  /** 화면용 상세 — 다른 이름으로 접수한 적이 있으면 그 이름도 */
  async detail(id: string, principal?: AuthPrincipal) {
    return (await this.withOtherNames([await this.findOne(id, principal)], principal))[0];
  }

  /** 고객의 계약서(취소 제외, 최근 순 20건) */
  async contracts(id: string, principal?: AuthPrincipal) {
    await this.findOne(id, principal);
    const view = await this.scope.leadLimit(principal);
    const rows = await this.prisma.contract.findMany({
      where: { customerId: id, status: { not: 'CANCELED' }, ...(view && { lead: view }) },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        contractNo: true,
        estimateId: true,
        status: true,
        contractDate: true,
        lead: { select: { leadNo: true, moveDate: true } },
      },
    });
    return rows.map((c) => ({
      id: c.id,
      contractNo: c.contractNo,
      estimateId: c.estimateId,
      status: c.status,
      contractDate: c.contractDate ? c.contractDate.toISOString().slice(0, 10) : null,
      leadNo: c.lead?.leadNo ?? null,
      moveDate: c.lead?.moveDate ? c.lead.moveDate.toISOString().slice(0, 10) : null,
    }));
  }

  /**
   * 전화번호는 고객 한 명에게만 — 같은 번호가 이미 있으면 409.
   * 하이픈·공백을 빼고 비교한다. 다른 지점 고객이어도 막되, 이름 등은 알려 주지 않는다.
   */
  private async assertPhoneFree(phone: string | null | undefined, exceptId?: string) {
    const d = (phone ?? '').replace(/\D/g, '');
    if (d.length < 9) return;
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM customer
      WHERE regexp_replace(coalesce(phone_primary, ''), '[^0-9]', '', 'g') = ${d}
      LIMIT 2`;
    if (rows.some((r) => r.id !== exceptId))
      throw new ConflictException(
        '이미 등록된 전화번호입니다. 고객 목록에서 그 번호로 찾아 주세요(다른 지점 고객이면 본사에 문의).',
      );
  }

  async create(dto: CreateCustomerDto, principal?: AuthPrincipal) {
    await this.assertScope(dto.ownerOrgId ?? null, principal);
    await this.assertGrade(dto.grade);
    await this.assertPhoneFree(dto.phonePrimary);
    let created;
    try {
      created = await this.prisma.customer.create({
        data: { ...dto, ...(dto.smsOptOut ? { smsOptOutAt: new Date() } : {}) },
      });
    } catch (e) {
      throw this.mapError(e);
    }
    // 이름·연락처는 싣지 않는다(개인정보) — 필요하면 id로 조회
    await this.eventBus.record({
      aggregateType: 'customer',
      aggregateId: created.id,
      eventType: 'customer.created',
      payload: { ownerOrgId: created.ownerOrgId, via: 'customer' },
    });
    return created;
  }

  async update(id: string, dto: UpdateCustomerDto, principal?: AuthPrincipal) {
    const cur = await this.findOne(id, principal);
    if (dto.ownerOrgId !== undefined) await this.assertScope(dto.ownerOrgId ?? null, principal);
    if (dto.grade !== undefined) await this.assertGrade(dto.grade);
    // 번호를 바꿀 때만 확인(예전부터 겹쳐 있던 고객도 이름·등급은 고칠 수 있게)
    const digitsOf = (x: string | null | undefined) => (x ?? '').replace(/\D/g, '');
    if (dto.phonePrimary && digitsOf(dto.phonePrimary) !== digitsOf(cur.phonePrimary))
      await this.assertPhoneFree(dto.phonePrimary, id);
    try {
      // 수신거부를 켠 시각을 남긴다(끄면 비운다)
      const optOut =
        dto.smsOptOut === undefined || dto.smsOptOut === cur.smsOptOut
          ? {}
          : { smsOptOutAt: dto.smsOptOut ? new Date() : null };
      return await this.prisma.customer.update({ where: { id }, data: { ...dto, ...optOut } });
    } catch (e) {
      throw this.mapError(e);
    }
  }

  async remove(id: string, principal?: AuthPrincipal) {
    await this.findOne(id, principal);
    return this.prisma.customer.delete({ where: { id } });
  }

  private mapError(e: unknown): Error {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2003') {
      return new BadRequestException('존재하지 않는 조직단위(ownerOrgId)입니다.');
    }
    return e as Error;
  }
}
