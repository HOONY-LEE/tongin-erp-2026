import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthPrincipal } from '@tongin/shared';
import { LIST_LIMIT, listWhere, type ListFilterRules } from '../../common/list-filter';
import { PrismaService } from '../../prisma/prisma.service';
import { ScopeService } from '../../scope/scope.service';
import { DataAccessService } from '../data-access/data-access.service';
import { ContractService } from '../contract/contract.service';
import { docName } from '../../common/lead-name';

/**
 * 입금확인 상태: 입금전(미계약) → 계약금완료 → 완료.
 * 지점에 넘긴(견적이 가맹점 것인) 건은 잔금을 지점이 직접 받으니, 계약금이 들어오면 '지점 토스'로 끝난다.
 */
export type PayConfirmStatus = 'AWAITING' | 'DEPOSIT_PAID' | 'COMPLETED' | 'BRANCH';

interface PayConfirmRow {
  estimateId: string;
  estimateNo: string;
  contractId: string | null;
  contractNo: string | null;
  customerName: string;
  totalAmount: number | null;
  depositAmount: number | null;
  balanceAmount: number | null;
  depositPaid: boolean;
  balancePaid: boolean;
  status: PayConfirmStatus;
  leadId: string;
  /** 고객에게 견적서를 보낸 시각 */
  sentAt: Date | null;
  /** 고객 전자서명 */
  signed: boolean;
  /** 계약금 입금 계좌(입금 대기 중인 것) */
  depositAccount: string | null;
  /** TOSS = 입금되면 자동 확인 | MANUAL = 고정 계좌(직접 확인) */
  depositProvider: string | null;
  depositPaidAt: Date | null;
  /** 지점(가맹점)에 넘긴 건이면 그 지점 이름 — 잔금은 지점이 받는다 */
  branchName: string | null;
}

/**
 * 입금확인 — 견적서 전달 후 고객의 계약금/잔금 입금을 추적.
 * 견적(QUOTED)이 생기면 목록에 '입금전'으로 나타나고, 계약금 입금 시 계약 성립(계약금완료), 잔금 입금 시 완료.
 * 토스페이먼츠 실연동 시 결제 웹훅이 confirmDeposit/confirmBalance 를 자동 호출하게 된다(현재는 수동/스텁).
 */
/** 'YYYY-MM-DD' 범위 → 한국 날짜 기준 시각 조건 */
const kstRange = (from?: string, to?: string) => {
  const day = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const f = day(from);
  const t = day(to);
  if (!f && !t) return null;
  return {
    ...(f ? { gte: new Date(`${f}T00:00:00+09:00`) } : {}),
    ...(t ? { lt: new Date(new Date(`${t}T00:00:00+09:00`).getTime() + 86_400_000) } : {}),
  };
};
const PAID_DEPOSIT = { kind: 'DEPOSIT', status: 'PAID' };
const PAID_BALANCE = { kind: 'BALANCE', status: 'PAID' };
/** 지점(가맹점)으로 넘어간 견적 — 잔금은 지점이 받으니 본사가 확인하지 않는다 */
const AT_BRANCH = { orgUnit: { type: 'BRANCH' } };

/** 입금확인 목록 필터(화면 FilterButton key → 견적 조건) — 상태·방식은 계약의 결제로 가른다 */
const LIST_RULES: ListFilterRules = {
  period: {
    custom: (v) => {
      const r = v as { from?: string; to?: string; on?: string };
      const range = kstRange(r.from, r.to);
      if (!range) return null;
      return r.on === 'depositPaidAt'
        ? { contract: { payments: { some: { ...PAID_DEPOSIT, paidAt: range } } } }
        : { contract: { sentAt: range } };
    },
  },
  status: {
    custom: (v) => {
      const list = Array.isArray(v) ? v : [];
      const or: Prisma.EstimateWhereInput[] = [];
      if (list.includes('AWAITING'))
        or.push({
          OR: [{ contract: null }, { contract: { payments: { none: PAID_DEPOSIT } } }],
        });
      if (list.includes('DEPOSIT_PAID'))
        or.push({
          contract: { payments: { some: PAID_DEPOSIT, none: PAID_BALANCE } },
          NOT: AT_BRANCH,
        });
      if (list.includes('COMPLETED'))
        or.push({ contract: { payments: { some: PAID_BALANCE } }, NOT: AT_BRANCH });
      if (list.includes('BRANCH'))
        or.push({ contract: { payments: { some: PAID_DEPOSIT } }, ...AT_BRANCH });
      return or.length ? { OR: or } : null;
    },
  },
  signed: {
    one: {
      yes: { contract: { status: 'SIGNED' } },
      no: { OR: [{ contract: null }, { contract: { status: { not: 'SIGNED' } } }] },
    },
  },
  // 계약금 결제(입금됐으면 그것, 아니면 대기 중인 것)가 토스면 자동
  method: {
    one: {
      auto: {
        contract: {
          payments: {
            some: { kind: 'DEPOSIT', status: { in: ['PAID', 'PENDING'] }, pgProvider: 'TOSS' },
          },
        },
      },
      manual: {
        NOT: {
          contract: {
            payments: {
              some: { kind: 'DEPOSIT', status: { in: ['PAID', 'PENDING'] }, pgProvider: 'TOSS' },
            },
          },
        },
      },
    },
  },
};

@Injectable()
export class PaymentConfirmationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly dataAccess: DataAccessService,
    private readonly contractService: ContractService,
  ) {}

  /** 소속 조직의 견적인지 검증. */
  private async assertScope(
    { orgUnitId, leadId }: { orgUnitId: string; leadId: string },
    principal?: AuthPrincipal,
  ) {
    const ids = await this.scope.orgScopeIds(principal);
    if (ids !== null && !ids.includes(orgUnitId)) {
      throw new ForbiddenException('소속 조직의 견적만 조회할 수 있습니다.');
    }
    await this.scope.assertLeadView(leadId, principal);
  }

  /** 견적서가 전달된(QUOTED) 건들의 입금 현황 목록. */
  async list(principal?: AuthPrincipal, f?: string, q?: string): Promise<PayConfirmRow[]> {
    const ids = await this.scope.orgScopeIds(principal);
    const view = await this.scope.leadView(principal);
    const estimates = await this.prisma.estimate.findMany({
      where: {
        status: 'QUOTED',
        ...(ids === null ? {} : { orgUnitId: { in: ids } }),
        ...(view && { lead: view }),
        // 1년 지난 데이터는 대표 승인 뒤에(전화번호·문서번호로 한 건 찾기는 그대로)
        ...(await this.dataAccess.where(principal, q)),
        AND: listWhere(
          LIST_RULES,
          f,
          q,
          [
            'estimateNo',
            'contract.contractNo',
            'customer.name',
            'lead.customerName',
            'customer.phonePrimary',
          ],
          ['customer.phonePrimary'],
        ),
      },
      select: {
        id: true,
        estimateNo: true,
        leadId: true,
        totalAmount: true,
        customer: { select: { name: true } },
        lead: { select: { customerName: true } },
        orgUnit: { select: { name: true, type: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: LIST_LIMIT,
    });
    const contracts = await this.prisma.contract.findMany({
      where: { estimateId: { in: estimates.map((e) => e.id) } },
      select: {
        id: true,
        contractNo: true,
        estimateId: true,
        totalAmount: true,
        depositAmount: true,
        balanceAmount: true,
        status: true,
        sentAt: true,
        payments: {
          select: {
            kind: true,
            status: true,
            virtualAccount: true,
            pgProvider: true,
            paidAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    const byEstimate = new Map(contracts.map((c) => [c.estimateId, c]));

    return estimates.map((e) => {
      const c = byEstimate.get(e.id);
      const depositPay =
        c?.payments.find((p) => p.kind === 'DEPOSIT' && p.status === 'PAID') ??
        c?.payments.find((p) => p.kind === 'DEPOSIT' && p.status === 'PENDING');
      const depositPaid = !!c?.payments.some((p) => p.kind === 'DEPOSIT' && p.status === 'PAID');
      const balancePaid = !!c?.payments.some((p) => p.kind === 'BALANCE' && p.status === 'PAID');
      const total = c
        ? Number(c.totalAmount)
        : e.totalAmount != null
          ? Number(e.totalAmount)
          : null;
      const deposit = c ? Number(c.depositAmount) : total != null ? Math.round(total * 0.1) : null;
      const balance = c
        ? Number(c.balanceAmount)
        : total != null && deposit != null
          ? total - deposit
          : null;
      const atBranch = e.orgUnit?.type === 'BRANCH';
      const status: PayConfirmStatus =
        atBranch && depositPaid
          ? 'BRANCH'
          : balancePaid
            ? 'COMPLETED'
            : depositPaid
              ? 'DEPOSIT_PAID'
              : 'AWAITING';
      return {
        estimateId: e.id,
        estimateNo: e.estimateNo,
        contractId: c?.id ?? null,
        contractNo: c?.contractNo ?? null,
        customerName: docName(e) ?? '-',
        totalAmount: total,
        depositAmount: deposit,
        balanceAmount: balance,
        depositPaid,
        balancePaid,
        status,
        leadId: e.leadId,
        sentAt: c?.sentAt ?? null,
        signed: c?.status === 'SIGNED',
        depositAccount: depositPay?.virtualAccount ?? null,
        depositProvider: depositPay?.pgProvider ?? null,
        depositPaidAt: depositPay?.status === 'PAID' ? depositPay.paidAt : null,
        branchName: atBranch ? (e.orgUnit?.name ?? null) : null,
      };
    });
  }

  /** 계약금 입금확인 = 계약 성립. 계약 없으면 생성·서명 후 계약금 결제 생성·확인. */
  async confirmDeposit(estimateId: string, totalAmount?: number, principal?: AuthPrincipal) {
    const estimate = await this.prisma.estimate.findUnique({ where: { id: estimateId } });
    if (!estimate) throw new NotFoundException('견적을 찾을 수 없습니다.');
    await this.assertScope(estimate, principal);

    let contract = await this.prisma.contract.findUnique({ where: { estimateId } });
    if (!contract) {
      const amount =
        totalAmount ?? (estimate.totalAmount != null ? Number(estimate.totalAmount) : undefined);
      if (amount == null) {
        throw new BadRequestException('견적 총액이 없습니다. 총액을 입력해 주세요.');
      }
      // 계약금은 견적에 적은 금액(없으면 10%) — create가 견적 계약금을 먼저 쓴다
      contract = await this.contractService.create({ estimateId, totalAmount: amount });
    }
    // 계약금 입금 = 계약 성립 — 접수는 '계약'으로 넘어간다(markPaid). 전자서명은 고객이 링크로 하므로
    // 여기서 임의로 서명 처리하지 않는다(서명 없는 '서명 완료' 계약서가 생기지 않게).
    await this.confirmPaymentOfKind(contract.id, 'DEPOSIT');
    return { ok: true };
  }

  /** 잔금 입금확인. 계약금 완료 후 가능. */
  async confirmBalance(estimateId: string, principal?: AuthPrincipal) {
    const contract = await this.prisma.contract.findUnique({
      where: { estimateId },
      include: { payments: true },
    });
    if (!contract) throw new BadRequestException('아직 계약(계약금 입금)이 없습니다.');
    await this.assertScope(contract, principal);
    const org = await this.prisma.orgUnit.findUnique({
      where: { id: contract.orgUnitId },
      select: { type: true },
    });
    if (org?.type === 'BRANCH')
      throw new BadRequestException(
        '지점에 넘긴 건은 잔금을 지점이 받습니다. 잔금 확인이 필요 없습니다.',
      );
    const depositPaid = contract.payments.some((p) => p.kind === 'DEPOSIT' && p.status === 'PAID');
    if (!depositPaid) throw new BadRequestException('계약금 입금이 먼저 확인되어야 합니다.');
    await this.confirmPaymentOfKind(contract.id, 'BALANCE');
    return { ok: true };
  }

  /** 해당 종류의 결제를 생성(없으면)하고 입금확인(PAID) 처리. */
  private async confirmPaymentOfKind(contractId: string, kind: 'DEPOSIT' | 'BALANCE') {
    const payments = await this.contractService.listPayments(contractId);
    const mine = payments.filter((p) => p.kind === kind);
    if (mine.some((p) => p.status === 'PAID')) return; // 이미 완료
    // 견적서 보내기로 발급해 둔 입금 대기 건이 있으면 그것을 확인 처리(취소된 건은 건너뜀)
    let payment = mine.find((p) => p.status === 'PENDING');
    if (!payment) {
      payment = await this.contractService.createPayment(contractId, { kind });
    }
    await this.contractService.markPaid(payment.id);
  }
}
