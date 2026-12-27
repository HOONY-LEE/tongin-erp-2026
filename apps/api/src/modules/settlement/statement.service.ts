import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  SETTLEMENT_SETTING_DEFAULT,
  isCapitalSido,
  moveFeeOf,
  type MoveTier,
  type AuthPrincipal,
  type SettlementSettingData,
  type StatementLine,
  type StatementSummary,
} from '@tongin/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { ScopeService } from '../../scope/scope.service';
import { leadName } from '../../common/lead-name';

const SETTING_ID = 'default';
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** 한국 날짜 'YYYY-MM-DD'의 끝(다음 날 0시, 한국 시각) */
const endOfKstDay = (d: string) => new Date(new Date(`${d}T00:00:00+09:00`).getTime() + 86_400_000);
const kstDate = (v: Date | null) =>
  v ? new Date(v.getTime() + 9 * 3_600_000).toISOString().slice(0, 10) : null;
const todayKst = () => kstDate(new Date())!;
const num = (v: Prisma.Decimal | number | null | undefined) => (v == null ? 0 : Number(v));

/** 저장된 설정을 기본값과 합쳐 모양을 맞춘다(잘못된 값은 기본값으로) */
function normalize(raw: unknown): SettlementSettingData {
  const r = (raw ?? {}) as Partial<SettlementSettingData>;
  const d = SETTLEMENT_SETTING_DEFAULT;
  const money = (v: unknown, def: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 10_000_000 ? Math.round(v) : def;
  const rate = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
  const branchMoveRates: Record<string, number> = {};
  for (const [k, v] of Object.entries(r.branchMoveRates ?? {}))
    if (/^[0-9a-f-]{36}$/i.test(k) && rate(v)) branchMoveRates[k] = Math.round(v * 10000) / 10000;
  const productMoveRates: Record<string, number> = {};
  const pr = r.productMoveRates ?? d.productMoveRates;
  for (const [k, v] of Object.entries(pr))
    if (/^[A-Z0-9-]{1,40}$/.test(k) && rate(v)) productMoveRates[k] = Math.round(v * 10000) / 10000;
  return {
    tossFee: {
      capital: money(r.tossFee?.capital, d.tossFee.capital),
      local: money(r.tossFee?.local, d.tossFee.local),
    },
    tossFeeOnCanceled:
      typeof r.tossFeeOnCanceled === 'boolean' ? r.tossFeeOnCanceled : d.tossFeeOnCanceled,
    moveRate: rate(r.moveRate) ? Math.round(r.moveRate! * 10000) / 10000 : d.moveRate,
    branchMoveRates,
    productMoveRates,
    moveTiers: tiers(r.moveTiers) ?? d.moveTiers,
    smallMoveLimit: money(r.smallMoveLimit, d.smallMoveLimit),
    smallMoveRate: rate(r.smallMoveRate)
      ? Math.round(r.smallMoveRate! * 10000) / 10000
      : d.smallMoveRate,
    moveVatExcluded: typeof r.moveVatExcluded === 'boolean' ? r.moveVatExcluded : d.moveVatExcluded,
  };
  /** 구간표 — 단가 오름차순, 마지막 줄만 upTo null. 모양이 틀리면 기본값 */
  function tiers(v: unknown): MoveTier[] | null {
    if (!Array.isArray(v) || !v.length || v.length > 20) return null;
    const out: MoveTier[] = [];
    for (const [i, t] of v.entries()) {
      const x = t as Partial<MoveTier>;
      const last = i === v.length - 1;
      if (!rate(x.rate)) return null;
      if (last ? x.upTo != null : typeof x.upTo !== 'number' || !(x.upTo > 0)) return null;
      if (!last && i > 0 && (x.upTo as number) <= (out[i - 1].upTo as number)) return null;
      out.push({
        upTo: last ? null : Math.round(x.upTo as number),
        rate: Math.round(x.rate! * 10000) / 10000,
      });
    }
    return out;
  }
}

/**
 * 가맹점 정산서 — 토스수수료(견적 토스한 접수마다 정액) + 이사수수료(작업 토스한 계약: 이사비 × 비율 − 본사 계약금).
 * '이 날까지' 쌓였고 아직 정산서에 안 들어간 것을 지점마다 모아 한 장으로 만든다(취소된 정산서의 건은 다시 들어간다).
 */
@Injectable()
export class StatementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  /** 미정산·설정·발행은 본사(지점 제한이 없는 사람)만 */
  private async assertHq(p: AuthPrincipal) {
    if ((await this.scope.orgScopeIds(p)) !== null)
      throw new ForbiddenException('가맹점 정산은 본사만 다룰 수 있습니다.');
  }

  private async setting(): Promise<SettlementSettingData> {
    const row = await this.prisma.settlementSetting.findUnique({ where: { id: SETTING_ID } });
    return normalize(row?.data);
  }

  async getSetting(p: AuthPrincipal) {
    await this.assertHq(p);
    const row = await this.prisma.settlementSetting.findUnique({ where: { id: SETTING_ID } });
    const branches = await this.prisma.orgUnit.findMany({
      where: { type: 'BRANCH', isActive: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
    const products = await this.prisma.product.findMany({
      where: { isActive: true },
      select: { code: true, name: true },
      orderBy: { code: 'asc' },
    });
    return {
      setting: normalize(row?.data),
      branches,
      products,
      updatedAt: row?.updatedAt ?? null,
    };
  }

  async saveSetting(input: unknown, p: AuthPrincipal) {
    await this.assertHq(p);
    const data = normalize(input);
    const json = data as unknown as Prisma.InputJsonValue;
    await this.prisma.settlementSetting.upsert({
      where: { id: SETTING_ID },
      create: { id: SETTING_ID, data: json, updatedBy: p.userId },
      update: { data: json, updatedBy: p.userId },
    });
    return this.getSetting(p);
  }

  /** 아직 정산서에 안 들어간 건(지점별 줄) — orgUnitId를 주면 그 지점만 */
  private async pendingLines(cutoff: string, orgUnitId?: string) {
    if (!DATE_RE.test(cutoff)) throw new BadRequestException('기준일 형식이 잘못되었습니다.');
    const until = endOfKstDay(cutoff);
    const set = await this.setting();
    const leads = await this.prisma.lead.findMany({
      where: {
        tossedAt: { not: null, lt: until },
        orgUnit: { type: 'BRANCH' },
        ...(orgUnitId ? { orgUnitId } : {}),
      },
      select: {
        id: true,
        leadNo: true,
        orgUnitId: true,
        status: true,
        tossedAt: true,
        moveDate: true,
        fromSido: true,
        fromSigungu: true,
        customerName: true,
        customer: { select: { name: true } },
        contracts: {
          where: { status: { not: 'CANCELED' } },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            id: true,
            totalAmount: true,
            estimate: {
              select: {
                moveAmount: true,
                baseAmount: true,
                totalCbm: true,
                volumeUnit: true,
                product: { select: { code: true } },
              },
            },
            payments: { where: { kind: 'DEPOSIT', status: 'PAID' }, select: { amount: true } },
          },
        },
      },
    });
    if (!leads.length) return new Map<string, StatementLine[]>();
    const ids = leads.map((l) => l.id);
    // 이미 정산서(취소 안 된)에 들어간 건
    const billed = await this.prisma.branchStatementLine.findMany({
      where: { leadId: { in: ids }, statement: { status: { not: 'CANCELED' } } },
      select: { leadId: true, kind: true },
    });
    const done = new Set(billed.map((b) => `${b.leadId}:${b.kind}`));
    // 어떤 토스였나 — 마지막으로 이 지점에 넘긴 기록(작업 토스면 tossKind: 'ESTIMATE')
    const events = await this.prisma.domainEvent.findMany({
      where: { aggregateType: 'lead', aggregateId: { in: ids }, eventType: 'lead.org_changed' },
      select: { aggregateId: true, payload: true },
      orderBy: { occurredAt: 'asc' },
    });
    const kindOf = new Map<string, 'CONSULT' | 'ESTIMATE'>();
    for (const e of events) {
      const pl = (e.payload ?? {}) as { toss?: boolean; tossKind?: string; orgUnitId?: string };
      if (!pl.toss) continue;
      kindOf.set(
        `${e.aggregateId}:${pl.orgUnitId}`,
        pl.tossKind === 'ESTIMATE' ? 'ESTIMATE' : 'CONSULT',
      );
    }

    const out = new Map<string, StatementLine[]>();
    const push = (org: string, line: StatementLine) => {
      const list = out.get(org) ?? [];
      list.push(line);
      out.set(org, list);
    };
    for (const l of leads) {
      const kind = kindOf.get(`${l.id}:${l.orgUnitId}`) ?? 'CONSULT';
      const region = [l.fromSido, l.fromSigungu].filter(Boolean).join(' ') || '-';
      const base = {
        leadId: l.id,
        leadNo: l.leadNo,
        customerName: leadName(l) ?? '-',
        region,
      };
      if (kind === 'CONSULT') {
        if (done.has(`${l.id}:TOSS_FEE`)) continue;
        if (l.status === 'CANCELED' && !set.tossFeeOnCanceled) continue;
        const fee = isCapitalSido(l.fromSido) ? set.tossFee.capital : set.tossFee.local;
        if (fee <= 0) continue;
        push(l.orgUnitId, {
          ...base,
          kind: 'TOSS_FEE',
          contractId: null,
          date: kstDate(l.tossedAt),
          base: null,
          rate: null,
          fee,
          deposit: 0,
          amount: fee,
        });
      } else {
        if (done.has(`${l.id}:MOVE_FEE`)) continue;
        if (!['CONTRACTED', 'WORK_TOSS', 'DONE'].includes(l.status)) continue;
        if (!l.moveDate || l.moveDate.getTime() >= until.getTime()) continue;
        const c = l.contracts[0];
        if (!c) continue;
        // 이사비 = 옵션 뺀 작업비(견적의 이사비용), 없으면 기본가·총액. CBM 견적이면 CBM 단가 구간표로
        const e = c.estimate;
        const moveAmount = num(e?.moveAmount ?? e?.baseAmount ?? c.totalAmount);
        const cbm = e?.volumeUnit === 'TON' ? 0 : num(e?.totalCbm);
        const { rate, fee, unitPrice } = moveFeeOf(
          set,
          moveAmount,
          cbm,
          set.branchMoveRates[l.orgUnitId] ??
            (e?.product ? set.productMoveRates[e.product.code] : undefined),
        );
        const deposit = Math.round(c.payments.reduce((s, pay) => s + num(pay.amount), 0));
        push(l.orgUnitId, {
          ...base,
          kind: 'MOVE_FEE',
          contractId: c.id,
          date: l.moveDate.toISOString().slice(0, 10),
          base: moveAmount,
          unitPrice,
          rate,
          fee,
          deposit,
          amount: fee - deposit,
        });
      }
    }
    for (const list of out.values())
      list.sort(
        (a, b) => a.kind.localeCompare(b.kind) || (a.date ?? '').localeCompare(b.date ?? ''),
      );
    return out;
  }

  private summarize(
    orgUnitId: string,
    orgUnitName: string,
    lines: StatementLine[],
  ): StatementSummary {
    const toss = lines.filter((l) => l.kind === 'TOSS_FEE');
    const move = lines.filter((l) => l.kind === 'MOVE_FEE');
    const sum = (ls: StatementLine[], k: 'fee' | 'deposit' | 'amount') =>
      ls.reduce((s, l) => s + l[k], 0);
    return {
      orgUnitId,
      orgUnitName,
      tossCount: toss.length,
      tossFee: sum(toss, 'fee'),
      moveCount: move.length,
      moveFee: sum(move, 'fee'),
      depositOffset: sum(move, 'deposit'),
      total: sum(lines, 'amount'),
    };
  }

  private async names(ids: string[]) {
    const orgs = await this.prisma.orgUnit.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    return new Map(orgs.map((o) => [o.id, o.name]));
  }

  /** 지점별 미정산 합계 */
  async pending(cutoff: string | undefined, p: AuthPrincipal) {
    await this.assertHq(p);
    const day = cutoff || todayKst();
    const byOrg = await this.pendingLines(day);
    const names = await this.names([...byOrg.keys()]);
    return [...byOrg.entries()]
      .map(([org, lines]) => this.summarize(org, names.get(org) ?? '-', lines))
      .sort((a, b) => a.orgUnitName.localeCompare(b.orgUnitName, 'ko'));
  }

  /** 한 지점의 미정산 줄(정산서 미리 보기) */
  async pendingOf(orgUnitId: string, cutoff: string | undefined, p: AuthPrincipal) {
    await this.assertHq(p);
    const day = cutoff || todayKst();
    const lines = (await this.pendingLines(day, orgUnitId)).get(orgUnitId) ?? [];
    const names = await this.names([orgUnitId]);
    return {
      cutoff: day,
      summary: this.summarize(orgUnitId, names.get(orgUnitId) ?? '-', lines),
      lines,
    };
  }

  /** 정산서 발행 — orgUnitIds가 비면 미정산이 있는 모든 지점 */
  async issue(input: { cutoff?: string; orgUnitIds?: string[]; memo?: string }, p: AuthPrincipal) {
    await this.assertHq(p);
    const day = input.cutoff || todayKst();
    if (day > todayKst()) throw new BadRequestException('기준일은 오늘까지만 고를 수 있습니다.');
    const memo = input.memo?.trim().slice(0, 500) || null;
    const byOrg = await this.pendingLines(day);
    const targets = input.orgUnitIds?.length
      ? input.orgUnitIds.filter((id) => byOrg.has(id))
      : [...byOrg.keys()];
    if (!targets.length) throw new BadRequestException('정산할 건이 없습니다.');
    const names = await this.names(targets);
    const issued: { id: string; statementNo: string; orgUnitName: string; total: number }[] = [];
    for (const org of targets) {
      const lines = byOrg.get(org)!;
      const s = this.summarize(org, names.get(org) ?? '-', lines);
      const row = await this.prisma.$transaction(async (tx) => {
        // 그사이 다른 사람이 같은 건을 발행했으면 멈춘다
        const dup = await tx.branchStatementLine.count({
          where: {
            statement: { status: { not: 'CANCELED' } },
            OR: lines.map((l) => ({ leadId: l.leadId, kind: l.kind })),
          },
        });
        if (dup)
          throw new BadRequestException(
            `${s.orgUnitName}: 이미 다른 정산서에 들어간 건이 있습니다. 새로 고쳐 주세요.`,
          );
        const [{ no }] = await tx.$queryRaw<{ no: string }[]>`SELECT next_doc_no('ST') AS no`;
        return tx.branchStatement.create({
          data: {
            statementNo: no,
            orgUnitId: org,
            cutoff: new Date(`${day}T00:00:00Z`),
            tossCount: s.tossCount,
            tossFee: s.tossFee,
            moveCount: s.moveCount,
            moveFee: s.moveFee,
            depositOffset: s.depositOffset,
            total: s.total,
            memo,
            issuedBy: p.userId,
            lines: {
              create: lines.map((l) => ({
                kind: l.kind,
                leadId: l.leadId,
                leadNo: l.leadNo,
                contractId: l.contractId,
                customerName: l.customerName,
                region: l.region,
                date: l.date ? new Date(`${l.date}T00:00:00Z`) : null,
                base: l.base,
                rate: l.rate,
                fee: l.fee,
                deposit: l.deposit,
                amount: l.amount,
              })),
            },
          },
          select: { id: true, statementNo: true },
        });
      });
      issued.push({ ...row, orgUnitName: s.orgUnitName, total: s.total });
    }
    return { issued };
  }

  /** 정산서 목록 — 지점 사람은 자기 지점 것만 */
  async list(p: AuthPrincipal) {
    const ids = await this.scope.orgScopeIds(p);
    const rows = await this.prisma.branchStatement.findMany({
      where: ids === null ? {} : { orgUnitId: { in: ids }, status: { not: 'CANCELED' } },
      orderBy: { issuedAt: 'desc' },
      take: 500,
      include: { orgUnit: { select: { name: true } } },
    });
    return rows.map((r) => ({
      id: r.id,
      statementNo: r.statementNo,
      orgUnitId: r.orgUnitId,
      orgUnitName: r.orgUnit.name,
      cutoff: r.cutoff.toISOString().slice(0, 10),
      status: r.status,
      tossCount: r.tossCount,
      tossFee: num(r.tossFee),
      moveCount: r.moveCount,
      moveFee: num(r.moveFee),
      depositOffset: num(r.depositOffset),
      total: num(r.total),
      memo: r.memo,
      issuedAt: r.issuedAt,
      paidAt: r.paidAt,
      canceledAt: r.canceledAt,
    }));
  }

  async get(id: string, p: AuthPrincipal) {
    const r = await this.prisma.branchStatement.findUnique({
      where: { id },
      include: {
        orgUnit: {
          select: {
            name: true,
            addr: true,
            franchiseInfo: { select: { ownerName: true, bizNo: true } },
          },
        },
        lines: { orderBy: [{ kind: 'desc' }, { date: 'asc' }] },
      },
    });
    if (!r) throw new NotFoundException('정산서를 찾을 수 없습니다.');
    const ids = await this.scope.orgScopeIds(p);
    if (ids !== null && (!ids.includes(r.orgUnitId) || r.status === 'CANCELED'))
      throw new ForbiddenException('소속 지점의 정산서만 볼 수 있습니다.');
    const issuer = r.issuedBy
      ? await this.prisma.appUser.findUnique({
          where: { id: r.issuedBy },
          select: { employee: { select: { name: true } } },
        })
      : null;
    return {
      id: r.id,
      statementNo: r.statementNo,
      orgUnitId: r.orgUnitId,
      orgUnitName: r.orgUnit.name,
      orgUnitAddr: r.orgUnit.addr,
      ownerName: r.orgUnit.franchiseInfo?.ownerName ?? null,
      bizNo: r.orgUnit.franchiseInfo?.bizNo ?? null,
      cutoff: r.cutoff.toISOString().slice(0, 10),
      status: r.status,
      tossCount: r.tossCount,
      tossFee: num(r.tossFee),
      moveCount: r.moveCount,
      moveFee: num(r.moveFee),
      depositOffset: num(r.depositOffset),
      total: num(r.total),
      memo: r.memo,
      issuedAt: r.issuedAt,
      issuedByName: issuer?.employee?.name ?? null,
      paidAt: r.paidAt,
      canceledAt: r.canceledAt,
      lines: r.lines.map(
        (l): StatementLine => ({
          kind: l.kind as StatementLine['kind'],
          leadId: l.leadId,
          leadNo: l.leadNo,
          contractId: l.contractId,
          customerName: l.customerName,
          region: l.region,
          date: l.date ? l.date.toISOString().slice(0, 10) : null,
          base: l.base == null ? null : num(l.base),
          rate: l.rate == null ? null : num(l.rate),
          fee: num(l.fee),
          deposit: num(l.deposit),
          amount: num(l.amount),
        }),
      ),
    };
  }

  /** 입금 완료(지점이 정산액을 냈다) / 되돌리기 */
  async setPaid(id: string, paid: boolean, p: AuthPrincipal) {
    await this.assertHq(p);
    const r = await this.prisma.branchStatement.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!r) throw new NotFoundException('정산서를 찾을 수 없습니다.');
    if (r.status === 'CANCELED') throw new BadRequestException('취소된 정산서입니다.');
    await this.prisma.branchStatement.update({
      where: { id },
      data: paid ? { status: 'PAID', paidAt: new Date() } : { status: 'ISSUED', paidAt: null },
    });
    return this.get(id, p);
  }

  /** 취소 — 들어 있던 건은 다시 미정산으로 돌아간다 */
  async cancel(id: string, p: AuthPrincipal) {
    await this.assertHq(p);
    const r = await this.prisma.branchStatement.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!r) throw new NotFoundException('정산서를 찾을 수 없습니다.');
    if (r.status === 'PAID')
      throw new BadRequestException('입금 완료된 정산서는 먼저 입금 완료를 되돌려 주세요.');
    await this.prisma.branchStatement.update({
      where: { id },
      data: { status: 'CANCELED', canceledAt: new Date() },
    });
    return this.get(id, p);
  }
}
