import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  FRANCHISE_RENEWAL_DAYS,
  type AuthPrincipal,
  type BranchKind,
  type FranchiseBranchRow,
  type FranchiseStatus,
  type RoyaltyPlan,
} from '@tongin/shared';
import { PrismaService } from '../../prisma/prisma.service';

export interface FranchiseInfoInput {
  branchKind?: BranchKind;
  status?: FranchiseStatus;
  ownerName?: string | null;
  ownerPhone?: string | null;
  bizNo?: string | null;
  contractStart?: string | null;
  contractEnd?: string | null;
  franchiseFee?: number | null;
  feePaidAt?: string | null;
  deposit?: number | null;
  depositPaidAt?: string | null;
  royalty?: number | null;
  /** 상호이용료 옵션(null = 직접 입력) */
  royaltyPlanId?: string | null;
  memo?: string | null;
}

export interface RoyaltyPlanInput {
  /** 있으면 고치고, 없으면 새로 */
  id?: string;
  name: string;
  amount: number;
}

const ymd = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
const day = (s: string | null | undefined) =>
  s === undefined ? undefined : s ? new Date(`${s}T00:00:00Z`) : null;
const num = (d: Prisma.Decimal | null) => (d === null ? null : Number(d));
const text = (v: string | null | undefined) =>
  v === undefined ? undefined : v === null ? null : v.trim() || null;
/** 오늘(한국 날짜) */
const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

/**
 * 가맹 — 가맹점 현황(지점별 계약·가맹비·보증금·재계약)과 가맹 영업 CRM(가맹점 모집 상담).
 * 권한: FRANCHISE.READ 보기, CREATE 영업 대상 등록, UPDATE 계약 정보·상담 기록·단계, DELETE 영업 대상 지우기
 */
@Injectable()
export class FranchiseService {
  constructor(private readonly prisma: PrismaService) {}

  // ── 가맹점 현황 ──

  async branches(): Promise<{ rows: FranchiseBranchRow[]; summary: Record<string, number> }> {
    const units = await this.prisma.orgUnit.findMany({
      where: { type: 'BRANCH' },
      select: {
        id: true,
        name: true,
        branchKind: true,
        addr: true,
        isActive: true,
        parent: { select: { name: true } },
        franchiseInfo: {
          include: { royaltyPlan: { select: { id: true, name: true, amount: true } } },
        },
        _count: { select: { employees: { where: { isActive: true } } } },
      },
      orderBy: { name: 'asc' },
    });
    const t = today();
    const tMs = Date.parse(`${t}T00:00:00Z`);
    const rows: FranchiseBranchRow[] = units.map((u) => {
      const f = u.franchiseInfo;
      const status = (f?.status ?? (u.isActive ? 'OPERATING' : 'TERMINATED')) as FranchiseStatus;
      const end = ymd(f?.contractEnd);
      const daysLeft = end ? Math.round((Date.parse(`${end}T00:00:00Z`) - tMs) / 86_400_000) : null;
      const fee = num(f?.franchiseFee ?? null);
      const deposit = num(f?.deposit ?? null);
      return {
        orgUnitId: u.id,
        name: u.name,
        parentName: u.parent?.name ?? null,
        branchKind: (u.branchKind ?? 'MOVING') as BranchKind,
        addr: u.addr,
        status,
        ownerName: f?.ownerName ?? null,
        ownerPhone: f?.ownerPhone ?? null,
        bizNo: f?.bizNo ?? null,
        contractStart: ymd(f?.contractStart),
        contractEnd: end,
        daysLeft,
        renewalDue:
          status !== 'TERMINATED' && daysLeft !== null && daysLeft <= FRANCHISE_RENEWAL_DAYS,
        franchiseFee: fee,
        feePaidAt: ymd(f?.feePaidAt),
        deposit,
        depositPaidAt: ymd(f?.depositPaidAt),
        royalty: f?.royaltyPlan ? Number(f.royaltyPlan.amount) : num(f?.royalty ?? null),
        royaltyPlanId: f?.royaltyPlan?.id ?? null,
        royaltyPlanName: f?.royaltyPlan?.name ?? null,
        unpaid:
          status !== 'TERMINATED' && ((!!fee && !f?.feePaidAt) || (!!deposit && !f?.depositPaidAt)),
        memo: f?.memo ?? null,
        empty: !f,
        employeeCount: u._count.employees,
      };
    });
    const year = t.slice(0, 4);
    const live = rows.filter((r) => r.status !== 'TERMINATED');
    const [leadsOpen, wonThisYear] = await Promise.all([
      this.prisma.crmLead.count({
        where: { pipeline: 'FRANCHISE', stage: { notIn: ['WON', 'LOST', 'HOLD'] } },
      }),
      this.prisma.crmActivity.count({
        where: {
          kind: 'STAGE',
          toStage: 'WON',
          lead: { pipeline: 'FRANCHISE' },
          at: { gte: new Date(`${year}-01-01T00:00:00+09:00`) },
        },
      }),
    ]);
    return {
      rows,
      summary: {
        total: live.length,
        operating: rows.filter((r) => r.status === 'OPERATING').length,
        newThisYear: live.filter((r) => r.contractStart?.startsWith(year)).length,
        renewalDue: rows.filter((r) => r.renewalDue).length,
        unpaid: rows.filter((r) => r.unpaid).length,
        missing: rows.filter((r) => r.empty).length,
        leadsOpen,
        wonThisYear,
      },
    };
  }

  async saveInfo(p: AuthPrincipal, orgUnitId: string, input: FranchiseInfoInput) {
    const u = await this.prisma.orgUnit.findUnique({ where: { id: orgUnitId } });
    if (!u || u.type !== 'BRANCH') throw new NotFoundException('가맹점(지점)을 찾을 수 없습니다.');
    if (input.contractStart && input.contractEnd && input.contractEnd < input.contractStart)
      throw new BadRequestException('계약 만료일이 시작일보다 앞입니다.');
    const data = {
      status: input.status,
      ownerName: text(input.ownerName),
      ownerPhone: text(input.ownerPhone),
      bizNo: text(input.bizNo),
      contractStart: day(input.contractStart),
      contractEnd: day(input.contractEnd),
      franchiseFee: input.franchiseFee,
      feePaidAt: day(input.feePaidAt),
      deposit: input.deposit,
      depositPaidAt: day(input.depositPaidAt),
      royalty: input.royalty,
      royaltyPlanId: input.royaltyPlanId,
      memo: text(input.memo),
      updatedByUserId: p.userId,
    };
    if (input.royaltyPlanId) {
      const plan = await this.prisma.royaltyPlan.findUnique({ where: { id: input.royaltyPlanId } });
      if (!plan) throw new BadRequestException('상호이용료 옵션을 찾을 수 없습니다.');
    }
    await this.prisma.$transaction([
      this.prisma.franchiseInfo.upsert({
        where: { orgUnitId },
        create: { orgUnitId, ...data },
        update: data,
      }),
      ...(input.branchKind
        ? [
            this.prisma.orgUnit.update({
              where: { id: orgUnitId },
              data: { branchKind: input.branchKind },
            }),
          ]
        : []),
    ]);
    return { ok: true };
  }

  // ── 가맹상호이용료 옵션 ──

  /**
   * 지점별 상호이용료 옵션 한꺼번에 지정 — 가맹점 정보가 없던 지점은 새로 만든다.
   * 옵션을 빼면(null) 그 옵션 금액을 직접 입력 금액으로 남겨 금액이 갑자기 비지 않게 한다.
   */
  async assignRoyalty(
    u: AuthPrincipal,
    items: { orgUnitId: string; royaltyPlanId?: string | null }[],
  ) {
    const plans = await this.prisma.royaltyPlan.findMany({ select: { id: true, amount: true } });
    const planIds = new Set(plans.map((p) => p.id));
    if (items.some((i) => i.royaltyPlanId && !planIds.has(i.royaltyPlanId)))
      throw new BadRequestException('없는 옵션이 있어요. 옵션 목록을 새로 불러와 주세요.');
    const units = await this.prisma.orgUnit.findMany({
      where: { id: { in: items.map((i) => i.orgUnitId) }, type: 'BRANCH' },
      select: {
        id: true,
        franchiseInfo: { select: { royaltyPlan: { select: { amount: true } } } },
      },
    });
    const ok = new Map(units.map((x) => [x.id, x]));
    const by = u.userId ?? null;
    await this.prisma.$transaction(
      items
        .filter((i) => ok.has(i.orgUnitId))
        .map((i) => {
          const planId = i.royaltyPlanId ?? null;
          const prevAmount = ok.get(i.orgUnitId)?.franchiseInfo?.royaltyPlan?.amount ?? undefined;
          const data = planId
            ? { royaltyPlanId: planId, updatedByUserId: by }
            : {
                royaltyPlanId: null,
                ...(prevAmount && { royalty: prevAmount }),
                updatedByUserId: by,
              };
          return this.prisma.franchiseInfo.upsert({
            where: { orgUnitId: i.orgUnitId },
            create: { orgUnitId: i.orgUnitId, ...data },
            update: data,
          });
        }),
    );
    return { updated: items.filter((i) => ok.has(i.orgUnitId)).length };
  }

  async royaltyPlans(): Promise<RoyaltyPlan[]> {
    const rows = await this.prisma.royaltyPlan.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: { _count: { select: { branches: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      amount: Number(r.amount),
      branchCount: r._count.branches,
    }));
  }

  /**
   * 옵션 목록을 통째로 저장 — 목록에 없는 옵션은 지운다.
   * 지운 옵션을 쓰던 지점은 그 금액을 '직접 입력'으로 옮겨 금액이 사라지지 않게 한다.
   */
  async saveRoyaltyPlans(items: RoyaltyPlanInput[]) {
    const names = items.map((x) => x.name.trim());
    if (names.some((n) => !n)) throw new BadRequestException('옵션 이름을 넣어 주세요.');
    if (new Set(names).size !== names.length)
      throw new BadRequestException('같은 이름의 옵션이 있습니다.');
    const keep = items.map((x) => x.id).filter((x): x is string => !!x);
    await this.prisma.$transaction(async (tx) => {
      const gone = await tx.royaltyPlan.findMany({
        where: keep.length ? { id: { notIn: keep } } : {},
        select: { id: true, amount: true },
      });
      for (const g of gone)
        await tx.franchiseInfo.updateMany({
          where: { royaltyPlanId: g.id },
          data: { royalty: g.amount, royaltyPlanId: null },
        });
      if (gone.length)
        await tx.royaltyPlan.deleteMany({ where: { id: { in: gone.map((g) => g.id) } } });
      for (const [i, x] of items.entries()) {
        const data = { name: x.name.trim(), amount: x.amount, sortOrder: (i + 1) * 10 };
        if (x.id) await tx.royaltyPlan.update({ where: { id: x.id }, data });
        else await tx.royaltyPlan.create({ data });
      }
    });
    return this.royaltyPlans();
  }
}
