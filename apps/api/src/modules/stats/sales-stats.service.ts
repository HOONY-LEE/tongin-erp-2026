import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  LEAD_SOURCE_LABEL,
  SALES_GROUP_BY,
  SERVICE_LINE_LABEL,
  type AuthPrincipal,
  type SalesGroupBy,
  type SalesStats,
  type SalesStatsRow,
  type ServiceLine,
} from '@tongin/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { ScopeService } from '../../scope/scope.service';

export interface SalesQuery {
  from?: string;
  to?: string;
  serviceLine?: string;
  orgUnitId?: string;
  partnerId?: string;
  source?: string;
  groupBy?: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * 매출 통계(필터) — 기간·상품 종류(예: 기업이전 B2B_MOVING)·지점·거래처·접수 경로로 거르고
 * 일·주·월·지점·거래처·상품 종류·접수 경로·시도별로 묶어 접수 건수·계약 건수·계약 매출을 낸다.
 * 접수는 접수일, 계약·매출은 서명일 기준. 데이터 범위(지점) 밖은 빠진다. AI 도구로도 쓴다.
 */
@Injectable()
export class SalesStatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  async sales(p: AuthPrincipal, q: SalesQuery): Promise<SalesStats> {
    for (const d of [q.from, q.to])
      if (d && !DATE.test(d)) throw new BadRequestException('기간은 YYYY-MM-DD로 넣어 주세요.');
    const groupBy = (q.groupBy || 'month') as SalesGroupBy;
    if (!(SALES_GROUP_BY as readonly string[]).includes(groupBy))
      throw new BadRequestException(`묶음(groupBy)은 ${SALES_GROUP_BY.join('·')} 중 하나입니다.`);
    const ids = await this.scope.orgScopeIds(p);
    // 볼 수 있는 지점 — null이면 전체. 범위 밖 지점을 고르면 아무것도 안 나온다
    const orgs = q.orgUnitId
      ? ids === null || ids.includes(q.orgUnitId)
        ? [q.orgUnitId]
        : []
      : ids;
    const span = (col: Prisma.Sql) => Prisma.sql`
      ${q.from ? Prisma.sql`AND ${col} >= ${new Date(`${q.from}T00:00:00+09:00`)}` : Prisma.empty}
      ${q.to ? Prisma.sql`AND ${col} < ${new Date(Date.parse(`${q.to}T00:00:00+09:00`) + 86_400_000)}` : Prisma.empty}`;
    const orgCond = (col: Prisma.Sql) =>
      orgs === null ? Prisma.empty : Prisma.sql`AND ${col} = ANY(${orgs}::uuid[])`;
    const leadCond = Prisma.sql`
      ${q.serviceLine ? Prisma.sql`AND l.service_line = ${q.serviceLine}` : Prisma.empty}
      ${q.partnerId ? Prisma.sql`AND l.partner_id = ${q.partnerId}::uuid` : Prisma.empty}
      ${q.source ? Prisma.sql`AND l.source = ${q.source}` : Prisma.empty}`;
    /** 묶는 값 — 날짜는 한국 시각으로(주는 월요일) */
    const keyOf = (at: Prisma.Sql, org: Prisma.Sql): Prisma.Sql => {
      const local = Prisma.sql`(${at} AT TIME ZONE 'Asia/Seoul')`;
      switch (groupBy) {
        case 'day':
          return Prisma.sql`to_char(${local}, 'YYYY-MM-DD')`;
        case 'week':
          return Prisma.sql`to_char(date_trunc('week', ${local}), 'YYYY-MM-DD')`;
        case 'month':
          return Prisma.sql`to_char(${local}, 'YYYY-MM')`;
        case 'branch':
          return Prisma.sql`${org}::text`;
        case 'partner':
          return Prisma.sql`coalesce(l.partner_id::text, '-')`;
        case 'serviceLine':
          return Prisma.sql`coalesce(l.service_line, '-')`;
        case 'source':
          return Prisma.sql`coalesce(l.source, '-')`;
        case 'region':
          return Prisma.sql`coalesce(l.from_sido, '-')`;
      }
    };
    // 접수가 수십만 건이라 행을 다 읽지 않고 DB에서 묶어 받는다
    const [leads, contracts] = await Promise.all([
      this.prisma.$queryRaw<{ key: string; n: number }[]>`
        SELECT ${keyOf(Prisma.sql`l.created_at`, Prisma.sql`l.org_unit_id`)} AS key, count(*)::int AS n
        FROM "lead" l
        WHERE l.status <> 'CANCELED' ${span(Prisma.sql`l.created_at`)}
          ${orgCond(Prisma.sql`l.org_unit_id`)} ${leadCond}
        GROUP BY 1`,
      this.prisma.$queryRaw<{ key: string; n: number; revenue: number }[]>`
        SELECT ${keyOf(Prisma.sql`c.signed_at`, Prisma.sql`c.org_unit_id`)} AS key, count(*)::int AS n,
               coalesce(sum(c.total_amount), 0)::float8 AS revenue
        FROM contract c JOIN "lead" l ON l.id = c.lead_id
        WHERE c.status = 'SIGNED' AND c.signed_at IS NOT NULL ${span(Prisma.sql`c.signed_at`)}
          ${orgCond(Prisma.sql`c.org_unit_id`)} ${leadCond}
        GROUP BY 1`,
    ]);

    const rows = new Map<string, SalesStatsRow>();
    const bump = (k: string) => {
      let r = rows.get(k);
      if (!r) rows.set(k, (r = { key: k, label: k, leads: 0, contracts: 0, revenue: 0 }));
      return r;
    };
    let leadCount = 0;
    for (const l of leads) {
      leadCount += l.n;
      bump(l.key).leads += l.n;
    }
    let contractCount = 0;
    let revenue = 0;
    for (const c of contracts) {
      contractCount += c.n;
      revenue += c.revenue;
      const r = bump(c.key);
      r.contracts += c.n;
      r.revenue += c.revenue;
    }

    // 이름 붙이기
    const keys = [...rows.keys()].filter((k) => k !== '-');
    if (groupBy === 'branch' && keys.length) {
      const units = await this.prisma.orgUnit.findMany({
        where: { id: { in: keys } },
        select: { id: true, name: true },
      });
      for (const o of units) rows.get(o.id)!.label = o.name;
    } else if (groupBy === 'partner' && keys.length) {
      const ps = await this.prisma.partner.findMany({
        where: { id: { in: keys } },
        select: { id: true, name: true },
      });
      for (const o of ps) rows.get(o.id)!.label = o.name;
    } else if (groupBy === 'serviceLine') {
      for (const r of rows.values()) r.label = SERVICE_LINE_LABEL[r.key as ServiceLine] ?? r.key;
    } else if (groupBy === 'source') {
      for (const r of rows.values()) r.label = LEAD_SOURCE_LABEL[r.key] ?? r.key;
    }
    const dash = rows.get('-');
    if (dash)
      dash.label =
        groupBy === 'partner'
          ? '거래처 없음(개인 고객)'
          : groupBy === 'region'
            ? '지역 없음'
            : '없음';

    const timeline = groupBy === 'day' || groupBy === 'week' || groupBy === 'month';
    const list = [...rows.values()].sort((a, b) =>
      timeline ? a.key.localeCompare(b.key) : b.revenue - a.revenue || b.leads - a.leads,
    );
    return {
      filters: {
        from: q.from ?? null,
        to: q.to ?? null,
        serviceLine: q.serviceLine ?? null,
        orgUnitId: q.orgUnitId ?? null,
        partnerId: q.partnerId ?? null,
        source: q.source ?? null,
        groupBy,
      },
      total: {
        leads: leadCount,
        contracts: contractCount,
        revenue,
        avgContract: contractCount ? Math.round(revenue / contractCount) : null,
        conversion: leadCount ? contractCount / leadCount : null,
      },
      rows: list,
    };
  }
}
