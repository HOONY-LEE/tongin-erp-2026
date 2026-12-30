import {
  BadRequestException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Prisma } from '@prisma/client';
import {
  SETTLEMENT_SETTING_DEFAULT,
  isCapitalSido,
  moveFeeOf,
  LEDGER_CATEGORIES,
  STATEMENT_START_MONTH,
  addMonths,
  buildStatementForm,
  monthEnd,
  workCostOf,
  type AuthPrincipal,
  type LedgerCategory,
  type LedgerEntryRow,
  type MoveTier,
  type SettlementSettingData,
  type StatementDiv,
  type StatementDoc,
  type StatementForm,
  type StatementLine,
  type StatementMonthRow,
} from '@tongin/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { ScopeService } from '../../scope/scope.service';
import { StubNotificationProvider } from '../../notifications/notification.provider';
import { leadName } from '../../common/lead-name';
import { hqEstimateOnly } from '../lead/lead-toss.service';

const SETTING_ID = 'default';
const WEB_APP_URL = (process.env.WEB_APP_URL ?? 'http://localhost:3002').replace(/\/$/, '');
/** 정산서 링크 유효 기간 */
const LINK_DAYS = 60;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^20\d{2}-(0[1-9]|1[0-2])$/;
/** 기업이전 상품 — 고객사 돈을 본사가 받고 지점에 작업비를 준다 */
const B2B_PRODUCTS = ['P-B2B', 'P-OFFICE'];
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
    workShareRate: rate(r.workShareRate)
      ? Math.round(r.workShareRate! * 10000) / 10000
      : d.workShareRate,
    workShareSmallLimit: money(r.workShareSmallLimit, d.workShareSmallLimit),
    workShareSmallRate: rate(r.workShareSmallRate)
      ? Math.round(r.workShareSmallRate! * 10000) / 10000
      : d.workShareSmallRate,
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

/** 정산서 줄·직접 넣은 돈·앞달 잔액·상호사용료를 모은 한 지점의 한 달 */
interface MonthParts {
  lines: StatementLine[];
  entries: LedgerEntryRow[];
  royalty: number;
  balances: Map<string, number>;
  /** 이 정산서 기간의 시작 — 마지막 정산서가 끝난 다음 날(없으면 그 달 1일) */
  from: string;
  /** 앞달 정산서의 상호사용료(부가세 포함) */
  lastRoyalty: number | null;
}

/**
 * 가맹점 정산서 — 지점마다 한 달에 한 장. 그 달 말일까지 쌓였고 아직 정산서에 안 들어간 것을 모은다
 * (취소된 정산서의 건은 다시 들어간다). 계산은 shared buildStatementForm.
 */
@Injectable()
export class StatementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly sms: StubNotificationProvider,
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

  /** 정산 기간의 끝 — 안 주면 그 달 말일. 그 달 안의 날이어야 한다 */
  private untilOf(month: string, until?: string) {
    if (!until) return monthEnd(month);
    if (!DATE_RE.test(until) || until.slice(0, 7) !== month || until > monthEnd(month))
      throw new BadRequestException('정산 기간의 끝은 그 달 안에서 골라 주세요.');
    return until;
  }

  /** 그 날(until)까지 쌓였고 아직 정산서에 안 들어간 건(지점별 줄) — orgUnitId를 주면 그 지점만 */
  private async pendingLines(day: string, orgUnitId?: string) {
    const until = endOfKstDay(day);
    const start = new Date(`${STATEMENT_START_MONTH}-01T00:00:00Z`);
    const lastDay = new Date(`${day}T00:00:00Z`);
    const set = await this.setting();
    const leads = await this.prisma.lead.findMany({
      where: {
        orgUnit: { type: 'BRANCH' },
        ...(orgUnitId ? { orgUnitId } : {}),
        OR: [
          { tossedAt: { not: null, lt: until } },
          // 옛 CS에서 본사가 계약해 지점에 맡긴 건 — 새 시스템을 쓰는 달부터 이사하는 것만(그 전은 옛 정산에 있다)
          {
            tossedAt: null,
            legacyNo: { not: null },
            moveDate: { gte: start, lte: lastDay },
            status: { not: 'CANCELED' },
            contracts: {
              some: {
                status: { not: 'CANCELED' },
                estimate: { estimator: { orgUnit: { type: { not: 'BRANCH' } } } },
              },
            },
          },
        ],
      },
      select: {
        id: true,
        leadNo: true,
        orgUnitId: true,
        status: true,
        source: true,
        tossedAt: true,
        moveDate: true,
        visitDate: true,
        fromSido: true,
        fromSigungu: true,
        fromAddr: true,
        fromAddrDetail: true,
        customerName: true,
        attributes: true,
        customer: { select: { name: true } },
        partner: { select: { name: true, type: true } },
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
                vatAmount: true,
                totalCbm: true,
                volumeUnit: true,
                product: { select: { code: true, name: true } },
              },
            },
            payments: { where: { kind: 'DEPOSIT', status: 'PAID' }, select: { amount: true } },
          },
        },
      },
    });
    const out = new Map<string, StatementLine[]>();
    if (!leads.length) return out;
    const ids = leads.map((l) => l.id);
    const [billed, events] = await Promise.all([
      // 이미 정산서(취소 안 된)에 들어간 건
      this.prisma.branchStatementLine.findMany({
        where: { leadId: { in: ids }, statement: { status: { not: 'CANCELED' } } },
        select: { leadId: true, kind: true },
      }),
      // 어떤 토스였나 — 마지막으로 이 지점에 넘긴 기록(작업 토스면 tossKind: 'ESTIMATE')
      this.prisma.domainEvent.findMany({
        where: { aggregateType: 'lead', aggregateId: { in: ids }, eventType: 'lead.org_changed' },
        select: { aggregateId: true, payload: true },
        orderBy: { occurredAt: 'asc' },
      }),
    ]);
    const done = new Set(
      billed.map((b) => `${b.leadId}:${b.kind === 'TOSS_FEE' ? 'TOSS' : 'WORK'}`),
    );
    const kindOf = new Map<string, 'CONSULT' | 'ESTIMATE'>();
    for (const e of events) {
      const pl = (e.payload ?? {}) as { toss?: boolean; tossKind?: string; orgUnitId?: string };
      if (!pl.toss) continue;
      kindOf.set(
        `${e.aggregateId}:${pl.orgUnitId}`,
        pl.tossKind === 'ESTIMATE' ? 'ESTIMATE' : 'CONSULT',
      );
    }

    for (const l of leads) {
      const toss = l.tossedAt && (kindOf.get(`${l.id}:${l.orgUnitId}`) ?? 'CONSULT') === 'CONSULT';
      const base = {
        leadId: l.id,
        leadNo: l.leadNo,
        customerName: leadName(l) ?? '-',
        region: [l.fromSido, l.fromSigungu].filter(Boolean).join(' ') || '-',
      };
      const push = (line: StatementLine) =>
        out.set(l.orgUnitId, [...(out.get(l.orgUnitId) ?? []), line]);
      if (toss) {
        if (done.has(`${l.id}:TOSS`)) continue;
        if (l.status === 'CANCELED' && !set.tossFeeOnCanceled) continue;
        const fee = isCapitalSido(l.fromSido) ? set.tossFee.capital : set.tossFee.local;
        if (fee <= 0) continue;
        push({
          ...base,
          kind: 'TOSS_FEE',
          contractId: null,
          date: l.visitDate ? l.visitDate.toISOString().slice(0, 10) : kstDate(l.tossedAt),
          div: null,
          base: null,
          optionBase: 0,
          rate: null,
          fee,
          deposit: 0,
          workCost: 0,
          amount: Math.round(fee * 1.1),
          note: null,
          address: [l.fromAddr, l.fromAddrDetail].filter(Boolean).join(' ') || null,
        });
        continue;
      }
      if (done.has(`${l.id}:WORK`)) continue;
      if (l.tossedAt && !['CONTRACTED', 'WORK_TOSS', 'DONE'].includes(l.status)) continue;
      if (!l.moveDate || l.moveDate.getTime() > lastDay.getTime()) continue;
      const c = l.contracts[0];
      if (!c) continue;
      const e = c.estimate;
      // 이사매출 = 옵션 뺀 작업비(견적의 이사비용), 없으면 기본가·총액
      const total = num(c.totalAmount);
      const move = Math.round(num(e?.moveAmount ?? e?.baseAmount ?? c.totalAmount));
      const option = Math.max(0, Math.round(total - num(e?.vatAmount) - move));
      const exclusive = hqEstimateOnly(l);
      const div: StatementDiv = exclusive
        ? 'EXCLUSIVE'
        : e?.product && B2B_PRODUCTS.includes(e.product.code)
          ? 'B2B'
          : 'GENERAL';
      const old = legacyItem(l.attributes);
      const common = {
        ...base,
        contractId: c.id,
        date: l.moveDate.toISOString().slice(0, 10),
        div,
        base: move,
        optionBase: option,
        address: null,
        note: l.partner
          ? exclusive
            ? `(전속)${l.partner.name.replace(/^\(전속\)/, '')}`
            : l.partner.name
          : (old ?? e?.product?.name ?? null),
      };
      if (div !== 'GENERAL') {
        // 고객사 돈은 본사가 받는다 — 지점에는 작업비를 준다
        const { rate, cost } = workCostOf(set, move + option);
        push({
          ...common,
          kind: 'WORK_COST',
          rate,
          fee: 0,
          deposit: 0,
          workCost: cost,
          amount: -Math.round(cost * 1.1),
        });
        continue;
      }
      const cbm = e?.volumeUnit === 'TON' ? 0 : num(e?.totalCbm);
      const { rate, fee } = moveFeeOf(
        set,
        move,
        cbm,
        set.branchMoveRates[l.orgUnitId] ??
          (e?.product ? set.productMoveRates[e.product.code] : undefined),
      );
      const deposit = Math.round(c.payments.reduce((s, pay) => s + num(pay.amount), 0));
      push({
        ...common,
        kind: 'MOVE_FEE',
        rate,
        fee,
        deposit,
        workCost: 0,
        amount: Math.round(fee * 1.1) - deposit,
      });
    }
    for (const list of out.values())
      list.sort(
        (a, b) =>
          Number(a.kind === 'TOSS_FEE') - Number(b.kind === 'TOSS_FEE') ||
          (a.date ?? '').localeCompare(b.date ?? ''),
      );
    return out;
  }

  private checkMonth(month: string) {
    if (!MONTH_RE.test(month)) throw new BadRequestException('정산 달 형식이 잘못되었습니다.');
  }

  /** 아직 발행 안 한 지점들의 한 달 재료 */
  private async parts(
    month: string,
    day: string,
    orgUnitIds: string[],
  ): Promise<Map<string, MonthParts>> {
    const one = orgUnitIds.length === 1 ? orgUnitIds[0] : undefined;
    const [lines, entries, infos, prev, last] = await Promise.all([
      this.pendingLines(day, one),
      this.prisma.branchLedgerEntry.findMany({
        where: {
          orgUnitId: { in: orgUnitIds },
          statementId: null,
          date: { lte: new Date(`${day}T00:00:00Z`) },
        },
        orderBy: { date: 'asc' },
      }),
      this.prisma.franchiseInfo.findMany({
        where: { orgUnitId: { in: orgUnitIds } },
        select: {
          orgUnitId: true,
          status: true,
          contractStart: true,
          royalty: true,
          royaltyPlan: { select: { amount: true } },
        },
      }),
      this.prisma.branchStatement.findMany({
        where: {
          orgUnitId: { in: orgUnitIds },
          status: { not: 'CANCELED' },
          month: { lt: month },
        },
        select: { orgUnitId: true, month: true, closing: true, cutoff: true },
      }),
      this.prisma.branchStatement.findMany({
        where: {
          orgUnitId: { in: orgUnitIds },
          status: { not: 'CANCELED' },
          month: addMonths(month, -1),
        },
        select: { orgUnitId: true, form: true },
      }),
    ]);
    const map = new Map<string, MonthParts>();
    for (const id of orgUnitIds)
      map.set(id, {
        lines: lines.get(id) ?? [],
        entries: [],
        royalty: 0,
        balances: new Map(),
        from: `${month}-01`,
        lastRoyalty: null,
      });
    for (const e of entries) map.get(e.orgUnitId)!.entries.push(entryRow(e));
    for (const f of infos) {
      if (f.status !== 'OPERATING') continue;
      if (f.contractStart && f.contractStart.toISOString().slice(0, 7) > month) continue;
      map.get(f.orgUnitId)!.royalty = num(f.royaltyPlan?.amount ?? f.royalty);
    }
    for (const b of prev.sort((x, y) => x.month.localeCompare(y.month))) {
      const m = map.get(b.orgUnitId)!;
      m.balances.set(b.month, num(b.closing));
      m.from = new Date(b.cutoff.getTime() + 86_400_000).toISOString().slice(0, 10);
    }
    for (const b of last)
      map.get(b.orgUnitId)!.lastRoyalty =
        (b.form as unknown as StatementForm | null)?.charges.royalty ?? null;
    return map;
  }

  private formOf(
    month: string,
    p: MonthParts,
  ): { form: StatementForm; prevMissing: boolean; royaltyWas: number | null } {
    const months = [...p.balances.keys()].sort();
    const last = months.at(-1);
    const form = buildStatementForm({
      lines: p.lines,
      entries: p.entries,
      royalty: p.royalty,
      prevBalance: last ? p.balances.get(last)! : 0,
      history: [5, 4, 3, 2, 1].map((n) => {
        const m = addMonths(month, -n);
        return { month: m, balance: p.balances.get(m) ?? null };
      }),
    });
    return {
      form,
      royaltyWas: p.lastRoyalty === form.charges.royalty ? null : p.lastRoyalty,
      prevMissing: last
        ? last !== addMonths(month, -1)
        : month > STATEMENT_START_MONTH && p.royalty > 0,
    };
  }

  /** 한 달의 지점별 정산 — 발행한 것은 그 값, 아직이면 지금까지 계산 */
  async monthly(month: string, p: AuthPrincipal, until?: string): Promise<StatementMonthRow[]> {
    await this.assertHq(p);
    this.checkMonth(month);
    const day = this.untilOf(month, until);
    const [branches, issued] = await Promise.all([
      this.prisma.orgUnit.findMany({
        where: { type: 'BRANCH' },
        select: { id: true, name: true, isActive: true },
      }),
      this.prisma.branchStatement.findMany({
        where: { month, status: { not: 'CANCELED' } },
        select: {
          id: true,
          statementNo: true,
          orgUnitId: true,
          legacy: true,
          prevBalance: true,
          chargeTotal: true,
          depositTotal: true,
          closing: true,
          moveCount: true,
          tossCount: true,
          issuedAt: true,
          sentAt: true,
        },
      }),
    ]);
    const nameOf = new Map(branches.map((b) => [b.id, b.name]));
    const rows: StatementMonthRow[] = issued.map((r) => ({
      orgUnitId: r.orgUnitId,
      orgUnitName: nameOf.get(r.orgUnitId) ?? '-',
      statementId: r.id,
      statementNo: r.statementNo,
      status: r.legacy ? 'LEGACY' : 'ISSUED',
      prevBalance: num(r.prevBalance),
      chargeTotal: num(r.chargeTotal),
      depositTotal: num(r.depositTotal),
      closing: num(r.closing),
      workCount: r.moveCount,
      tossCount: r.tossCount,
      issuedAt: r.legacy ? null : r.issuedAt.toISOString(),
      sentAt: r.sentAt?.toISOString() ?? null,
    }));
    if (month >= STATEMENT_START_MONTH) {
      const has = new Set(issued.map((r) => r.orgUnitId));
      const rest = branches.filter((b) => !has.has(b.id));
      const parts = await this.parts(
        month,
        day,
        rest.map((b) => b.id),
      );
      for (const b of rest) {
        const part = parts.get(b.id)!;
        const { form, royaltyWas } = this.formOf(month, part);
        // 문 닫은 지점은 정산할 것이 남아 있을 때만
        if (!b.isActive && !form.closing && !form.chargeTotal && !form.depositTotal) continue;
        const toss = part.lines.filter((l) => l.kind === 'TOSS_FEE').length;
        rows.push({
          orgUnitId: b.id,
          orgUnitName: b.name,
          statementId: null,
          statementNo: null,
          status: 'PENDING',
          prevBalance: form.prevBalance,
          chargeTotal: form.chargeTotal,
          depositTotal: form.depositTotal,
          closing: form.closing,
          workCount: part.lines.length - toss,
          tossCount: toss,
          issuedAt: null,
          royaltyWas,
        });
      }
    }
    return rows.sort((a, b) => a.orgUnitName.localeCompare(b.orgUnitName, 'ko'));
  }

  private async org(id: string) {
    const o = await this.prisma.orgUnit.findUnique({
      where: { id },
      select: {
        name: true,
        type: true,
        code: true,
        franchiseInfo: { select: { ownerName: true } },
      },
    });
    if (!o || o.type !== 'BRANCH') throw new NotFoundException('지점을 찾을 수 없습니다.');
    return o;
  }

  /** 아직 발행 안 한 정산서 미리 보기 */
  async preview(
    orgUnitId: string,
    month: string,
    p: AuthPrincipal,
    until?: string,
  ): Promise<StatementDoc> {
    await this.assertHq(p);
    this.checkMonth(month);
    if (month < STATEMENT_START_MONTH)
      throw new BadRequestException('이 달의 정산은 옛 CS에서 했습니다.');
    const day = this.untilOf(month, until);
    const o = await this.org(orgUnitId);
    const part = (await this.parts(month, day, [orgUnitId])).get(orgUnitId)!;
    return {
      id: null,
      statementNo: null,
      orgUnitId,
      orgUnitName: o.name,
      orgUnitCode: o.code,
      ownerName: o.franchiseInfo?.ownerName ?? null,
      month,
      from: part.from,
      until: day,
      sentAt: null,
      status: 'PENDING',
      legacy: false,
      memo: null,
      issuedAt: null,
      issuedByName: null,
      ...this.formOf(month, part),
      lines: part.lines,
      entries: part.entries,
    };
  }

  /** 정산서 발행 — orgUnitIds가 비면 아직 발행 안 한 모든 지점 */
  async issue(
    input: { month: string; until?: string; orgUnitIds?: string[]; memo?: string },
    p: AuthPrincipal,
  ) {
    await this.assertHq(p);
    const { month } = input;
    this.checkMonth(month);
    if (month < STATEMENT_START_MONTH)
      throw new BadRequestException('이 달의 정산은 옛 CS에서 했습니다.');
    if (month > todayKst().slice(0, 7))
      throw new BadRequestException('아직 시작하지 않은 달은 발행할 수 없습니다.');
    const day = this.untilOf(month, input.until);
    const memo = input.memo?.trim().slice(0, 500) || null;
    const rows = (await this.monthly(month, p, day)).filter((r) => r.status === 'PENDING');
    const targets = input.orgUnitIds?.length
      ? rows.filter((r) => input.orgUnitIds!.includes(r.orgUnitId))
      : // 한꺼번에 발행할 때 움직임도 잔액도 없는 지점은 만들지 않는다
        rows.filter((r) => r.closing || r.chargeTotal || r.depositTotal);
    if (!targets.length) throw new BadRequestException('발행할 정산서가 없습니다.');
    const issued: { id: string; statementNo: string; orgUnitName: string }[] = [];
    for (const t of targets) {
      const org = t.orgUnitId;
      const row = await this.prisma
        .$transaction(
          async (tx) => {
            // 같은 지점 정산을 두 사람이 동시에 만들지 않게
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`statement:${org}`}))`;
            const later = await tx.branchStatement.findFirst({
              where: { orgUnitId: org, status: { not: 'CANCELED' }, month: { gte: month } },
              select: { month: true },
            });
            if (later)
              throw new BadRequestException(
                `${t.orgUnitName}: ${later.month} 정산서가 이미 있습니다. 새로 고쳐 주세요.`,
              );
            const part = (await this.parts(month, day, [org])).get(org)!;
            const { form } = this.formOf(month, part);
            const toss = part.lines.filter((l) => l.kind === 'TOSS_FEE');
            const work = part.lines.filter((l) => l.kind !== 'TOSS_FEE');
            const [{ no }] = await tx.$queryRaw<{ no: string }[]>`SELECT next_doc_no('ST') AS no`;
            const st = await tx.branchStatement.create({
              data: {
                statementNo: no,
                orgUnitId: org,
                month,
                cutoff: new Date(`${day}T00:00:00Z`),
                periodFrom: new Date(`${part.from}T00:00:00Z`),
                tossCount: toss.length,
                tossFee: form.charges.tossFee,
                moveCount: work.length,
                moveFee: form.charges.moveFee,
                depositOffset: form.deposits.contract,
                total: form.chargeTotal - form.depositTotal,
                chargeTotal: form.chargeTotal,
                depositTotal: form.depositTotal,
                prevBalance: form.prevBalance,
                closing: form.closing,
                form: form as unknown as Prisma.InputJsonValue,
                memo,
                issuedBy: p.userId,
                lines: {
                  create: part.lines.map((l) => ({
                    ...l,
                    date: l.date ? new Date(`${l.date}T00:00:00Z`) : null,
                  })),
                },
              },
              select: { id: true, statementNo: true },
            });
            await tx.branchLedgerEntry.updateMany({
              where: { id: { in: part.entries.map((e) => e.id) } },
              data: { statementId: st.id },
            });
            return st;
          },
          { timeout: 30_000 },
        )
        .catch((e: unknown) => {
          if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
            throw new BadRequestException(`${t.orgUnitName}: 이미 이 달 정산서가 있습니다.`);
          throw e;
        });
      issued.push({ ...row, orgUnitName: t.orgUnitName });
    }
    return { issued };
  }

  /** 발행한 정산서 목록 — 지점 사람은 자기 지점 것만 */
  async list(p: AuthPrincipal) {
    const ids = await this.scope.orgScopeIds(p);
    const rows = await this.prisma.branchStatement.findMany({
      where: { status: { not: 'CANCELED' }, ...(ids !== null && { orgUnitId: { in: ids } }) },
      orderBy: [{ month: 'desc' }, { issuedAt: 'desc' }],
      take: 500,
      include: { orgUnit: { select: { name: true } } },
    });
    return rows.map((r) => ({
      statementId: r.id,
      statementNo: r.statementNo,
      orgUnitId: r.orgUnitId,
      orgUnitName: r.orgUnit.name,
      month: r.month,
      status: r.legacy ? 'LEGACY' : 'ISSUED',
      prevBalance: num(r.prevBalance),
      chargeTotal: num(r.chargeTotal),
      depositTotal: num(r.depositTotal),
      closing: num(r.closing),
      workCount: r.moveCount,
      tossCount: r.tossCount,
      issuedAt: r.legacy ? null : r.issuedAt.toISOString(),
    }));
  }

  async get(id: string, p: AuthPrincipal): Promise<StatementDoc> {
    const doc = await this.load(id);
    const ids = await this.scope.orgScopeIds(p);
    if (ids !== null && (!ids.includes(doc.orgUnitId) || doc.status === 'CANCELED'))
      throw new ForbiddenException('소속 지점의 정산서만 볼 수 있습니다.');
    return doc;
  }

  private async load(id: string): Promise<StatementDoc> {
    const r = await this.prisma.branchStatement.findUnique({
      where: { id },
      include: {
        lines: { orderBy: [{ date: 'asc' }, { leadNo: 'asc' }] },
        entries: { orderBy: { date: 'asc' } },
      },
    });
    if (!r) throw new NotFoundException('정산서를 찾을 수 없습니다.');
    const [o, issuer] = await Promise.all([
      this.org(r.orgUnitId),
      r.issuedBy
        ? this.prisma.appUser.findUnique({
            where: { id: r.issuedBy },
            select: { employee: { select: { name: true } } },
          })
        : null,
    ]);
    return {
      id: r.id,
      statementNo: r.statementNo,
      orgUnitId: r.orgUnitId,
      orgUnitName: o.name,
      orgUnitCode: o.code,
      ownerName: o.franchiseInfo?.ownerName ?? null,
      month: r.month,
      from: (r.periodFrom?.toISOString() ?? `${r.month}-01`).slice(0, 10),
      until: r.cutoff.toISOString().slice(0, 10),
      sentAt: r.sentAt?.toISOString() ?? null,
      status: r.status as StatementDoc['status'],
      legacy: r.legacy,
      memo: r.memo,
      issuedAt: r.legacy ? null : r.issuedAt.toISOString(),
      issuedByName: issuer?.employee?.name ?? null,
      form: r.form as unknown as StatementForm,
      prevMissing: false,
      royaltyWas: null,
      entries: r.entries.map(entryRow),
      lines: r.lines.map(
        (l): StatementLine => ({
          kind: l.kind as StatementLine['kind'],
          leadId: l.leadId,
          leadNo: l.leadNo,
          contractId: l.contractId,
          customerName: l.customerName,
          region: l.region,
          date: l.date ? l.date.toISOString().slice(0, 10) : null,
          div: l.div as StatementDiv | null,
          base: l.base == null ? null : num(l.base),
          optionBase: num(l.optionBase),
          rate: l.rate == null ? null : num(l.rate),
          fee: num(l.fee),
          deposit: num(l.deposit),
          workCost: num(l.workCost),
          amount: num(l.amount),
          note: l.note,
          address: l.address,
        }),
      ),
    };
  }

  // ── 지점에 문자로 보내기 ──

  private async sendTarget(id: string) {
    const r = await this.prisma.branchStatement.findUnique({
      where: { id },
      select: {
        id: true,
        statementNo: true,
        month: true,
        status: true,
        legacy: true,
        chargeTotal: true,
        depositTotal: true,
        closing: true,
        shareToken: true,
        shareExpires: true,
        sentAt: true,
        orgUnit: { select: { name: true, franchiseInfo: { select: { ownerPhone: true } } } },
      },
    });
    if (!r) throw new NotFoundException('정산서를 찾을 수 없습니다.');
    const phone = (r.orgUnit.franchiseInfo?.ownerPhone ?? '').replace(/\D/g, '');
    const problems: string[] = [];
    if (r.status !== 'ISSUED' || r.legacy) problems.push('발행한 정산서만 보낼 수 있습니다.');
    if (!/^01\d{8,9}$/.test(phone))
      problems.push('가맹점 정보에 대표 휴대폰 번호가 없습니다. 가맹점 관리에서 넣어 주세요.');
    return { r, phone, problems };
  }

  private sendMessage(r: Awaited<ReturnType<StatementService['sendTarget']>>['r'], link: string) {
    const won = (v: Prisma.Decimal) => `${num(v).toLocaleString('ko-KR')}원`;
    return [
      `[통인] ${r.orgUnit.name} ${Number(r.month.slice(0, 4))}년 ${Number(r.month.slice(5))}월 정산서`,
      '',
      `청구내역 ${won(r.chargeTotal)}`,
      `입금내역 ${won(r.depositTotal)}`,
      `당월누적잔액 ${won(r.closing)}`,
      '',
      '▶ 정산서 보기',
      link,
    ].join('\n');
  }

  async sendPreview(id: string, p: AuthPrincipal) {
    await this.assertHq(p);
    const { r, phone, problems } = await this.sendTarget(id);
    return {
      to: phone || null,
      message: this.sendMessage(r, `${WEB_APP_URL}/st/${r.shareToken ?? '…'}`),
      problems,
      smsVendor: this.sms.smsVendor,
      sentAt: r.sentAt,
    };
  }

  async send(id: string, p: AuthPrincipal) {
    await this.assertHq(p);
    const { r, phone, problems } = await this.sendTarget(id);
    if (problems.length) throw new BadRequestException(problems.join(' / '));
    // 링크는 다시 보내도 같은 것(만료됐으면 새로)
    const valid = r.shareToken && r.shareExpires && r.shareExpires > new Date();
    const token = valid ? r.shareToken! : randomBytes(24).toString('base64url');
    await this.prisma.branchStatement.update({
      where: { id },
      data: {
        shareToken: token,
        shareExpires: new Date(Date.now() + LINK_DAYS * 86_400_000),
      },
    });
    const message = this.sendMessage(r, `${WEB_APP_URL}/st/${token}`);
    const result = await this.sms.send('SMS', phone, message, {
      title: '가맹점 정산서',
      transactional: true,
    });
    await this.prisma.notification.create({
      data: {
        channel: 'SMS',
        eventType: 'statement.sent',
        recipient: phone,
        message,
        status: result.ok ? 'SENT' : 'FAILED',
        payload: { statementId: id, by: p.employeeId ?? null, reason: result.reason ?? null },
      },
    });
    if (result.ok)
      await this.prisma.branchStatement.update({
        where: { id },
        data: { sentAt: new Date(), sentTo: phone },
      });
    return { ok: result.ok, reason: result.reason ?? null, to: phone };
  }

  /** 지점이 문자 링크로 여는 정산서 — 로그인 없이, 안쪽 번호는 뺀다 */
  async publicView(token: string): Promise<StatementDoc> {
    const r = await this.prisma.branchStatement.findUnique({
      where: { shareToken: token },
      select: { id: true, status: true, shareExpires: true },
    });
    if (!r) throw new NotFoundException('정산서를 찾을 수 없습니다.');
    if (r.status === 'CANCELED') throw new GoneException('취소된 정산서입니다.');
    if (!r.shareExpires || r.shareExpires < new Date())
      throw new GoneException('링크 유효기간이 지났습니다. 본사에 다시 요청해 주세요.');
    const doc = await this.load(r.id);
    return {
      ...doc,
      issuedByName: null,
      lines: doc.lines.map((l) => ({ ...l, leadId: null, contractId: null })),
    };
  }

  /** 취소 — 들어 있던 건은 다시 미발행으로 돌아간다. 뒤 달 잔액이 이어지므로 마지막 달만 취소할 수 있다 */
  async cancel(id: string, p: AuthPrincipal) {
    await this.assertHq(p);
    const r = await this.prisma.branchStatement.findUnique({
      where: { id },
      select: { status: true, legacy: true, month: true, orgUnitId: true },
    });
    if (!r) throw new NotFoundException('정산서를 찾을 수 없습니다.');
    if (r.legacy) throw new BadRequestException('옛 CS에서 옮긴 정산은 취소할 수 없습니다.');
    if (r.status === 'CANCELED') throw new BadRequestException('이미 취소한 정산서입니다.');
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`statement:${r.orgUnitId}`}))`;
      const later = await tx.branchStatement.findFirst({
        where: { orgUnitId: r.orgUnitId, status: { not: 'CANCELED' }, month: { gt: r.month } },
        select: { month: true },
      });
      if (later)
        throw new BadRequestException(
          `${later.month} 정산서가 이 정산서의 잔액을 이어받았습니다. 그 정산서부터 취소해 주세요.`,
        );
      await tx.branchLedgerEntry.updateMany({
        where: { statementId: id },
        data: { statementId: null },
      });
      await tx.branchStatement.update({
        where: { id },
        data: { status: 'CANCELED', canceledAt: new Date() },
      });
    });
    return { ok: true };
  }

  /** 입금·지급·가맹비·보증금·기타·조정 넣기(부가세 포함 금액) */
  async addEntry(
    input: { orgUnitId: string; date: string; category: string; amount: number; memo?: string },
    p: AuthPrincipal,
  ) {
    await this.assertHq(p);
    if (!LEDGER_CATEGORIES.includes(input.category as LedgerCategory))
      throw new BadRequestException('항목을 골라 주세요.');
    if (!input.amount) throw new BadRequestException('금액을 넣어 주세요.');
    if (input.date.slice(0, 7) < STATEMENT_START_MONTH)
      throw new BadRequestException(`${STATEMENT_START_MONTH}-01부터 넣을 수 있습니다.`);
    await this.org(input.orgUnitId);
    const date = new Date(`${input.date}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) throw new BadRequestException('날짜가 잘못되었습니다.');
    const closed = await this.prisma.branchStatement.findFirst({
      where: {
        orgUnitId: input.orgUnitId,
        status: { not: 'CANCELED' },
        cutoff: { gte: date },
      },
      select: { month: true },
    });
    if (closed)
      throw new BadRequestException(
        `${closed.month} 정산서를 이미 발행한 기간입니다. 그 뒤 날짜로 넣거나 정산서를 취소한 뒤 넣어 주세요.`,
      );
    const row = await this.prisma.branchLedgerEntry.create({
      data: {
        orgUnitId: input.orgUnitId,
        date,
        category: input.category,
        amount: Math.round(input.amount),
        memo: input.memo?.trim().slice(0, 200) || null,
        createdBy: p.userId,
      },
    });
    return entryRow(row);
  }

  async removeEntry(id: string, p: AuthPrincipal) {
    await this.assertHq(p);
    // 발행한 정산서에 들어간 것은 지울 수 없다
    const res = await this.prisma.branchLedgerEntry.deleteMany({
      where: { id, statementId: null },
    });
    if (!res.count)
      throw new BadRequestException('이미 발행한 정산서에 들어갔거나 없는 항목입니다.');
    return { ok: true };
  }
}

/** 옛 CS 계약의 첫 상품 이름 — '(전속)업체'·'본사이벤트' 같은 비고로 쓴다 */
function legacyItem(attributes: Prisma.JsonValue): string | null {
  const c = (
    attributes as { legacy?: { contracts?: Record<string, { lines?: { name?: string }[] }> } }
  )?.legacy?.contracts;
  return (c && Object.values(c).at(-1)?.lines?.[0]?.name?.trim()) || null;
}

function entryRow(e: {
  id: string;
  date: Date;
  category: string;
  amount: Prisma.Decimal;
  memo: string | null;
}): LedgerEntryRow {
  return {
    id: e.id,
    date: e.date.toISOString().slice(0, 10),
    category: e.category as LedgerCategory,
    amount: Number(e.amount),
    memo: e.memo,
  };
}
