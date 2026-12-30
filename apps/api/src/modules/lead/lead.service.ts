import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  canTransition,
  CLOSED_LEAD_STATUS,
  formatPhone,
  LEAD_STATUS,
  LEAD_STATUS_LABEL,
  LEAD_SOURCE_LABEL,
  legacyLeadSource,
  PERM_LEAD_CANCEL,
  PERM_LEAD_SOURCE,
  type AuthPrincipal,
  type LeadStatus,
} from '@tongin/shared';
import { DocNoService } from '../../prisma/doc-no.service';
import { PrismaService } from '../../prisma/prisma.service';
import { EMPLOYEE_BRIEF_SELECT } from '../../common/employee-brief';
import { EventBusService } from '../../events/event-bus.service';
import { ScopeService } from '../../scope/scope.service';
import { DataAccessService } from '../data-access/data-access.service';
import { CreateLeadDto } from './dto/create-lead.dto';
import { UpdateLeadDto } from './dto/update-lead.dto';
import { assignRule } from './assign-rule.state';
import { leadName, withLeadName } from '../../common/lead-name';
import { missingLeads } from './lead-missing';

interface LeadFilter {
  status?: string;
  source?: string;
  orgUnitId?: string;
}

/** 접수 목록 검색 — 화면의 필터·검색·상태 탭을 서버에서 건다 */
export interface LeadSearch {
  q?: string;
  /** ALL | 상태 | REJECTED(반려) | CONTRACT_PENDING(견적완료 포함) */
  stage?: string;
  /** 기간 기준 칸 */
  period?: 'createdAt' | 'moveDate' | 'visitDate';
  from?: string;
  to?: string;
  source?: string[];
  serviceLine?: string[];
  fromSido?: string[];
  /** 담당 지점(조직 id) — 대시보드에서 지점을 눌러 들어올 때 */
  orgUnitId?: string[];
  owner?: 'yes' | 'no';
  /** 담당자·플래너(직원 id 여러 명) — 'none'은 아직 없는 접수 */
  ownerIds?: string[];
  plannerIds?: string[];
  contract?: 'yes' | 'no';
  /** 기업이전 접수만 — 상품이 기업이전이거나 옛 CS에서 기업이전팀이 맡은 접수 */
  b2b?: boolean;
  /** 중복 접수만 */
  dup?: boolean;
  /** 주소·이사일을 다시 확인해야 하는 접수만 */
  missing?: boolean;
  /** 이 접수와 중복된 건들만(접수 id) — 전화번호를 주소줄에 싣지 않으려고 id로 */
  dupOf?: string;
}

interface StaffRow {
  id: string;
  name: string;
  team: string | null;
  resigned: boolean;
}
interface LeadStaff {
  owners: StaffRow[];
  planners: StaffRow[];
}

/** 한 번에 보내는 최대 행 수 — 넘으면 limited로 알린다(필터·검색으로 좁히게) */
const SEARCH_LIMIT = 1000;
/** 같은 전화번호로 이 날수 안에 이어 들어온 접수를 중복으로 본다(접수 전 확인 창과 같은 기준) */
const DUP_DAYS = 30;
const REGION_CACHE_MS = 10 * 60_000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 검색에 걸린 고객이 이보다 많으면(성만 친 경우 등) 고객 목록 대신 조건을 그대로 건다 */
const CUSTOMER_HIT_LIMIT = 2000;

@Injectable()
export class LeadService {
  /** 출발지 지역 고르기 목록 — 거의 안 바뀌는데 접수 전체를 훑으므로 잠깐 기억한다(볼 수 있는 조직마다) */
  private readonly regionCache = new Map<string, { at: number; value: Promise<string[]> }>();
  private readonly staffCache = new Map<string, { at: number; value: Promise<LeadStaff> }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly docNo: DocNoService,
    private readonly eventBus: EventBusService,
    private readonly scope: ScopeService,
    private readonly dataAccess: DataAccessService,
  ) {}

  async findAll(filter: LeadFilter, principal?: AuthPrincipal) {
    const ids = await this.scope.orgScopeIds(principal);
    const view = await this.scope.leadView(principal);
    const rows = await this.prisma.lead.findMany({
      where: {
        status: filter.status ?? { not: 'UNCLOSED' },
        source: filter.source,
        orgUnitId: ids === null ? filter.orgUnitId : { in: ids },
        ...(view && { AND: [view] }),
        ...(await this.dataAccess.where(principal, null)),
      },
      // 옛 CS 기록은 상세에서만 — 목록에 실으면 무겁다
      omit: { attributes: true },
      include: {
        customer: { select: { id: true, name: true, phonePrimary: true } },
        partner: { select: { id: true, name: true, type: true } },
        // 계약서 칸 — 최근 계약 1건(누르면 계약서 문서)
        contracts: {
          select: { id: true, contractNo: true, status: true, estimateId: true, signedAt: true },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
        // 담당자 칩 — 누르면 프로필 요약(이름·직책·소속·연락처)
        ownerEmp: { select: EMPLOYEE_BRIEF_SELECT },
        tossedByEmp: { select: EMPLOYEE_BRIEF_SELECT },
        plannerEmp: { select: EMPLOYEE_BRIEF_SELECT },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return rows.map(withLeadName);
  }

  /** 화면 상태(탭) 조건 — 반려는 접수 상태 중 반려된 것, 계약미승인에는 견적완료(QUOTED)도 */
  private stageWhere(stage?: string): Prisma.LeadWhereInput {
    if (!stage || stage === 'ALL') return {};
    // 여러 상태(쉼표로 이어 보냄) — 하나라도 맞으면
    const many = stage.split(',').filter(Boolean);
    if (many.length > 1) return { OR: many.map((s) => this.stageWhere(s)) };
    if (stage === 'REJECTED') return { status: 'RECEIVED', rejectedAt: { not: null } };
    if (stage === 'RECEIVED') return { status: 'RECEIVED', rejectedAt: null };
    if (stage === 'CONTRACT_PENDING') return { status: { in: ['CONTRACT_PENDING', 'QUOTED'] } };
    return { status: stage };
  }

  /**
   * 중복 접수 묶음 — 같은 전화번호로 30일 안에 이어 들어온, 아직 안 끝난(취소·작업완료·옛 미종결 아닌) 접수.
   * 1년·6개월 뒤 다시 이사하는 손님은 묶이지 않는다. 볼 수 있는 조직의 접수끼리만 센다.
   */
  private async dupGroups(ids: string[] | null) {
    const scope = ids === null ? Prisma.empty : Prisma.sql`AND l.org_unit_id = ANY(${ids}::uuid[])`;
    const rows = await this.prisma.$queryRaw<{ id: string; k: string; n: number }[]>`
      WITH a AS (
        SELECT l.id, regexp_replace(c.phone_primary, '[^0-9]', '', 'g') p, l.created_at t
        FROM lead l JOIN customer c ON c.id = l.customer_id
        WHERE l.status NOT IN ('CANCELED', 'DONE', 'UNCLOSED') AND length(c.phone_primary) >= 9 ${scope}
      ), b AS (
        SELECT *, CASE WHEN t - lag(t) OVER w <= make_interval(days => ${DUP_DAYS}::int) THEN 0 ELSE 1 END s
        FROM a WHERE length(p) >= 9 WINDOW w AS (PARTITION BY p ORDER BY t, id)
      ), g AS (SELECT id, p, sum(s) OVER (PARTITION BY p ORDER BY t, id) g FROM b),
      n AS (SELECT id, p || ':' || g k, (count(*) OVER (PARTITION BY p, g))::int n FROM g)
      SELECT id, k, n FROM n WHERE n > 1`;
    return new Map(rows.map((r) => [r.id, r]));
  }

  async search(f: LeadSearch, principal?: AuthPrincipal) {
    const ids = await this.scope.orgScopeIds(principal);
    const and: Prisma.LeadWhereInput[] = [];
    const [dups, missing] = await Promise.all([
      this.dupGroups(ids),
      missingLeads(this.prisma, ids),
    ]);
    if (f.missing) and.push({ id: { in: [...missing.keys()] } });
    if (f.dupOf) {
      const k = dups.get(f.dupOf)?.k;
      const same = k ? [...dups.values()].filter((d) => d.k === k).map((d) => d.id) : [f.dupOf];
      and.push({ id: { in: same } });
    } else if (f.dup) and.push({ id: { in: [...dups.keys()] } });
    if (ids !== null) and.push({ orgUnitId: { in: ids } });
    // 제휴·전속 쪽 팀은 제휴·전속·기업이전·무브제 접수만
    const view = await this.scope.leadView(principal);
    if (view) and.push(view);
    const q = f.q?.trim();
    // 1년 지난 접수는 대표 승인 뒤에(전화번호·접수번호로 한 건 찾기는 그대로)
    const access = await this.dataAccess.where(principal, q);
    and.push(access);
    if (q) {
      const digits = q.replace(/\D/g, '');
      const has = (v: string) => ({ contains: v, mode: 'insensitive' as const });
      const customerWhere: Prisma.CustomerWhereInput = {
        OR: [
          { name: has(q) },
          { phonePrimary: { contains: q } },
          // 하이픈 없이 친 번호(01012345678)도 — 저장값은 010-1234-5678
          ...(digits.length >= 4 && digits !== q ? [{ phonePrimary: { contains: digits } }] : []),
          ...(digits.length >= 7 && /^\d+$/.test(q)
            ? [
                {
                  phonePrimary: {
                    contains: digits.replace(/^(\d{2,3})(\d{3,4})(\d{4})$/, '$1-$2-$3'),
                  },
                },
              ]
            : []),
        ],
      };
      // 고객을 먼저 찾아 그 고객의 접수로 좁힌다 — 접수·고객 조건을 한 번에 걸면 접수 수십만 건을 다 훑는다
      const customers = await this.prisma.customer.findMany({
        where: customerWhere,
        select: { id: true },
        take: CUSTOMER_HIT_LIMIT + 1,
      });
      and.push({
        OR: [
          { leadNo: has(q) },
          { legacyNo: has(q) },
          { customerName: has(q) },
          { fromAddr: has(q) },
          customers.length > CUSTOMER_HIT_LIMIT
            ? { customer: customerWhere }
            : { customerId: { in: customers.map((c) => c.id) } },
        ],
      });
    }
    if ((f.from && DAY_RE.test(f.from)) || (f.to && DAY_RE.test(f.to))) {
      const key = f.period ?? 'createdAt';
      const from = f.from && DAY_RE.test(f.from) ? f.from : undefined;
      const to = f.to && DAY_RE.test(f.to) ? f.to : undefined;
      if (key === 'createdAt') {
        // 접수일시는 한국 시각 날짜로
        const next = to
          ? new Date(new Date(`${to}T00:00:00+09:00`).getTime() + 86_400_000)
          : undefined;
        and.push({
          createdAt: {
            ...(from ? { gte: new Date(`${from}T00:00:00+09:00`) } : {}),
            ...(next ? { lt: next } : {}),
          },
        });
      } else {
        and.push({
          [key]: {
            ...(from ? { gte: new Date(`${from}T00:00:00Z`) } : {}),
            ...(to ? { lte: new Date(`${to}T00:00:00Z`) } : {}),
          },
        });
      }
    }
    if (f.b2b) and.push({ OR: [{ serviceLine: 'B2B_MOVING' }, { deskKind: 'B2B' }] });
    if (f.source?.length) and.push({ source: { in: f.source } });
    if (f.serviceLine?.length) and.push({ serviceLine: { in: f.serviceLine } });
    if (f.fromSido?.length) and.push({ fromSido: { in: f.fromSido } });
    if (f.orgUnitId?.length) and.push({ orgUnitId: { in: f.orgUnitId } });
    if (f.owner === 'yes') and.push({ ownerEmpId: { not: null } });
    if (f.owner === 'no') and.push({ ownerEmpId: null });
    const people = (key: 'ownerEmpId' | 'plannerEmpId', picked?: string[]) => {
      if (!picked?.length) return;
      const or: Prisma.LeadWhereInput[] = [{ [key]: { in: picked.filter((x) => x !== 'none') } }];
      if (picked.includes('none')) or.push({ [key]: null });
      and.push({ OR: or });
    };
    people('ownerEmpId', f.ownerIds);
    people('plannerEmpId', f.plannerIds);
    if (f.contract === 'yes') and.push({ contracts: { some: {} } });
    if (f.contract === 'no') and.push({ contracts: { none: {} } });

    // 옛 미종결(옛 CS에서 안 닫힌 지난 접수)은 그 상태를 고르거나 검색했을 때만 — 평소 목록에 섞지 않는다
    // (기업이전 메뉴는 옛 접수를 보려고 여는 곳이라 섞는다)
    const hideOld = !q && !f.b2b && (!f.stage || f.stage === 'ALL');
    const base: Prisma.LeadWhereInput = { AND: and };
    const where: Prisma.LeadWhereInput = {
      AND: [
        ...and,
        this.stageWhere(f.stage),
        ...(hideOld ? [{ status: { not: 'UNCLOSED' } }] : []),
      ],
    };
    const [rows, byStatus, rejected, regions, staff] = await Promise.all([
      this.prisma.lead.findMany({
        where,
        omit: { attributes: true },
        include: {
          customer: { select: { id: true, name: true, phonePrimary: true } },
          partner: { select: { id: true, name: true, type: true } },
          contracts: {
            select: { id: true, contractNo: true, status: true, estimateId: true, signedAt: true },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
          ownerEmp: { select: EMPLOYEE_BRIEF_SELECT },
          tossedByEmp: { select: EMPLOYEE_BRIEF_SELECT },
          plannerEmp: { select: EMPLOYEE_BRIEF_SELECT },
        },
        orderBy: { createdAt: 'desc' },
        take: SEARCH_LIMIT + 1,
      }),
      // 상태 탭 숫자 — 필터·검색은 걸고 탭(상태)만 빼고 센다
      this.prisma.lead.groupBy({ by: ['status'], where: base, _count: { _all: true } }),
      this.prisma.lead.count({ where: { AND: [...and, this.stageWhere('REJECTED')] } }),
      // 출발지 지역 고르기 목록 — 볼 수 있는 접수 전체 기준
      this.regions(ids, view),
      this.staff(ids, access, view),
    ]);
    const counts: Record<string, number> = { ALL: 0, REJECTED: rejected };
    for (const g of byStatus) {
      if (q || f.b2b || g.status !== 'UNCLOSED') counts.ALL += g._count._all;
      const k = g.status === 'QUOTED' ? 'CONTRACT_PENDING' : g.status;
      counts[k] = (counts[k] ?? 0) + g._count._all;
    }
    counts.RECEIVED = (counts.RECEIVED ?? 0) - rejected;
    const shown = rows.slice(0, SEARCH_LIMIT);
    const paths = await this.legacyPaths(shown.map((r) => r.id));
    return {
      rows: shown.map((r) => ({
        ...withLeadName(r),
        dupCount: dups.get(r.id)?.n ?? 0,
        missing: missing.get(r.id) ?? [],
        legacyPath: paths.get(r.id) ?? null,
      })),
      limited: rows.length > SEARCH_LIMIT,
      counts,
      regions,
      staff,
    };
  }

  /**
   * 옛 CS에서 온 접수의 원래 경로 이름(신한카드·인터넷 …) — 우리 접수경로 옆에 같이 보여 준다.
   * 직원이 접수경로를 다른 것으로 고쳤으면 원래 이름은 맞지 않으니 뺀다.
   */
  private async legacyPaths(ids: string[]) {
    if (!ids.length) return new Map<string, string>();
    const rows = await this.prisma.$queryRaw<
      { id: string; source: string | null; code: string | null; p: string }[]
    >`
      SELECT id, source, attributes #>> '{legacy,path}' code,
             trim(attributes #>> '{legacy,pathName}') p FROM lead
      WHERE id = ANY(${ids}::uuid[]) AND trim(attributes #>> '{legacy,pathName}') <> ''`;
    return new Map(
      rows
        .filter((r) => !r.source || r.source === legacyLeadSource(r.code, r.p))
        .map((r) => [r.id, r.p]),
    );
  }

  /** 지금 접수경로와 고친 기록 — 접수 상세·경로 수정 창 */
  async sourceInfo(id: string, principal?: AuthPrincipal) {
    const lead = await this.findOne(id, principal);
    const events = await this.prisma.domainEvent.findMany({
      where: { aggregateType: 'lead', aggregateId: id, eventType: 'lead.source_changed' },
      orderBy: { occurredAt: 'desc' },
      take: 50,
      select: { id: true, occurredAt: true, payload: true },
    });
    return {
      source: lead.source,
      legacyPath: (await this.legacyPaths([id])).get(id) ?? null,
      log: events.map((e) => {
        const p = e.payload as Record<string, string | null>;
        return {
          id: e.id,
          at: e.occurredAt,
          from: p.from,
          fromLegacy: p.fromLegacy,
          to: p.to,
          byName: p.byName,
        };
      }),
    };
  }

  /** 접수경로 고치기 — 고객관리부만. 누가 무엇을 무엇으로 바꿨는지 남긴다 */
  async changeSource(id: string, source: string, principal?: AuthPrincipal) {
    if (
      principal &&
      !principal.permissions.includes('*') &&
      !principal.permissions.includes(PERM_LEAD_SOURCE)
    )
      throw new ForbiddenException('접수경로는 고객관리부만 고칠 수 있습니다.');
    if (!Object.hasOwn(LEAD_SOURCE_LABEL, source))
      throw new BadRequestException('접수경로를 목록에서 골라 주세요.');
    const before = await this.findOne(id, principal);
    if (before.source === source) return { source };
    const legacyPath = (await this.legacyPaths([id])).get(id) ?? null;
    const customer = before.customerId
      ? await this.prisma.customer.findUnique({
          where: { id: before.customerId },
          select: { name: true },
        })
      : null;
    // 그사이 다른 사람이 고쳤으면 기록이 어긋나지 않게 다시 보게 한다
    const r = await this.prisma.lead.updateMany({
      where: { id, source: before.source },
      data: { source },
    });
    if (!r.count)
      throw new ConflictException('다른 직원이 먼저 접수경로를 고쳤습니다. 다시 확인해 주세요.');
    await this.eventBus.record({
      aggregateType: 'lead',
      aggregateId: id,
      eventType: 'lead.source_changed',
      payload: {
        leadNo: before.leadNo,
        customerId: before.customerId,
        customerName: before.customerName ?? customer?.name ?? null,
        from: before.source,
        fromLegacy: legacyPath,
        to: source,
        by: principal?.employeeId ?? null,
        byName: principal?.employeeName ?? principal?.loginId ?? null,
      },
    });
    return { source };
  }

  /** 담당자·플래너 고르기 목록 — 볼 수 있는 접수를 맡은 적 있는 직원(재직 먼저, 소속·이름 순) */
  private staff(
    ids: string[] | null,
    access: Prisma.LeadWhereInput,
    view: Prisma.LeadWhereInput | null,
  ) {
    // 볼 수 없는 옛 접수(1년 지남)만 맡았던 직원은 골라도 0건이라 뺀다
    const key = `${view ? 'partner:' : ''}${'createdAt' in access ? 'recent' : 'all'}:${ids === null ? '*' : [...ids].sort().join()}`;
    const hit = this.staffCache.get(key);
    if (hit && Date.now() - hit.at < REGION_CACHE_MS) return hit.value;
    const where: Prisma.LeadWhereInput = {
      ...access,
      ...(ids !== null && { orgUnitId: { in: ids } }),
      ...(view && { AND: [view] }),
    };
    const value = (async () => {
      const [owners, planners] = await Promise.all([
        this.prisma.lead.groupBy({
          by: ['ownerEmpId'],
          where: { ...where, ownerEmpId: { not: null } },
        }),
        this.prisma.lead.groupBy({
          by: ['plannerEmpId'],
          where: { ...where, plannerEmpId: { not: null } },
        }),
      ]);
      const ownerIds = new Set(owners.map((x) => x.ownerEmpId));
      const plannerIds = new Set(planners.map((x) => x.plannerEmpId));
      const emps = await this.prisma.employee.findMany({
        where: { id: { in: [...ownerIds, ...plannerIds].filter((x): x is string => !!x) } },
        select: { id: true, name: true, resignDate: true, orgUnit: { select: { name: true } } },
      });
      const rows = emps
        .map((e) => ({
          id: e.id,
          name: e.name,
          team: e.orgUnit?.name ?? null,
          resigned: !!e.resignDate,
        }))
        .sort(
          (a, b) =>
            Number(a.resigned) - Number(b.resigned) ||
            (a.team ?? '').localeCompare(b.team ?? '', 'ko') ||
            a.name.localeCompare(b.name, 'ko'),
        );
      return {
        owners: rows.filter((r) => ownerIds.has(r.id)),
        planners: rows.filter((r) => plannerIds.has(r.id)),
      };
    })();
    value.catch(() => this.staffCache.delete(key));
    if (this.staffCache.size > 500) this.staffCache.clear();
    this.staffCache.set(key, { at: Date.now(), value });
    return value;
  }

  private regions(ids: string[] | null, view: Prisma.LeadWhereInput | null) {
    const key = `${view ? 'partner:' : ''}${ids === null ? '*' : [...ids].sort().join()}`;
    const hit = this.regionCache.get(key);
    if (hit && Date.now() - hit.at < REGION_CACHE_MS) return hit.value;
    const value = this.prisma.lead
      .groupBy({
        by: ['fromSido'],
        where: {
          ...(ids === null ? {} : { orgUnitId: { in: ids } }),
          ...(view && { AND: [view] }),
          fromSido: { not: null },
        },
        orderBy: { fromSido: 'asc' },
      })
      .then((r) => r.map((x) => x.fromSido as string));
    value.catch(() => this.regionCache.delete(key));
    if (this.regionCache.size > 500) this.regionCache.clear();
    this.regionCache.set(key, { at: Date.now(), value });
    return value;
  }

  async findOne(id: string, principal?: AuthPrincipal) {
    const lead = await this.prisma.lead.findUnique({ where: { id } });
    if (!lead) throw new NotFoundException(`리드를 찾을 수 없습니다: ${id}`);
    const ids = await this.scope.orgScopeIds(principal);
    if (ids !== null && !ids.includes(lead.orgUnitId)) {
      throw new ForbiddenException('소속 조직의 리드만 조회할 수 있습니다.');
    }
    const view = await this.scope.leadView(principal);
    if (view && !(await this.prisma.lead.count({ where: { AND: [{ id }, view] } })))
      throw new ForbiddenException('제휴·전속·기업이전·무브제 접수만 볼 수 있습니다.');
    return lead;
  }

  /** 옛 CS에서 옮긴 기록 — 접수 상세·상담 콘솔의 '옛 CS 기록' 카드. 옛 접수가 아니면 legacy=null */
  async legacyRecord(id: string, principal?: AuthPrincipal) {
    const lead = await this.findOne(id, principal);
    const legacy = (lead.attributes as { legacy?: Prisma.JsonObject } | null)?.legacy ?? null;
    if (!legacy) return { total: null, legacy: null };
    const rest = await this.prisma.leadLegacyRecord.findUnique({ where: { leadId: id } });
    return {
      total: lead.expectedAmount == null ? null : Number(lead.expectedAmount),
      legacy: { ...legacy, detail: rest?.data ?? null },
    };
  }

  /** 케이스 뷰: 한 접수의 전체 여정(고객 + 견적·계약·결제·작업 문서흐름 + CS·AS 이력)을 한 번에. */
  async caseView(id: string, principal?: AuthPrincipal) {
    await this.findOne(id, principal); // 존재 + 조직 스코프 검증
    const ids = await this.scope.orgScopeIds(principal);
    const lead = await this.prisma.lead.findUnique({
      where: { id },
      include: {
        customer: { select: { id: true, name: true, phonePrimary: true } },
        orgUnit: { select: { id: true, name: true } },
        ownerEmp: { select: { id: true, name: true } },
        plannerEmp: { select: { id: true, name: true } },
        partner: { select: { id: true, name: true, type: true, benefit: true, intake: true } },
        estimates: {
          select: {
            id: true,
            estimateNo: true,
            status: true,
            totalCbm: true,
            totalAmount: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'asc' },
        },
        contracts: {
          select: {
            id: true,
            contractNo: true,
            status: true,
            totalAmount: true,
            signedAt: true,
            createdAt: true,
            payments: {
              select: { id: true, kind: true, amount: true, status: true, paidAt: true },
              orderBy: { createdAt: 'asc' },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
        workOrders: {
          select: { id: true, workNo: true, status: true, scheduledDate: true, createdAt: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    // CS·AS 이력은 고객 기준(접수에 직접 FK 없음) — 다른 지점이 받은 건은 내 범위 밖이라 뺀다
    const supportTickets = lead?.customerId
      ? await this.prisma.supportTicket.findMany({
          where: {
            customerId: lead.customerId,
            ...(ids === null ? {} : { orgUnitId: { in: ids } }),
          },
          select: {
            id: true,
            kind: true,
            subject: true,
            status: true,
            priority: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        })
      : [];
    return { ...(lead && withLeadName(lead)), supportTickets };
  }

  /**
   * 중복 접수 찾기(취소 건 빼고) — 접수 전에 알려 하나로 진행하게 한다.
   * - 같은 출발지 주소·같은 서비스 요청일(이사일): 부부가 따로 전화하는 경우 등
   * - 같은 전화번호로 최근 30일 안에 들어왔고 아직 안 끝난 접수: 홈페이지로 접수하고 전화도 한 경우 등
   *   (주소를 다르게 적었거나 이사일이 바뀌었어도 찾는다)
   */
  async duplicates(fromAddr: string, moveDate: string, phone = '', principal?: AuthPrincipal) {
    const addr = fromAddr.trim();
    const or: Prisma.LeadWhereInput[] = [];
    if (addr && /^\d{4}-\d{2}-\d{2}/.test(moveDate)) {
      or.push({
        fromAddr: { equals: addr, mode: 'insensitive' },
        moveDate: new Date(moveDate.slice(0, 10)),
      });
    }
    const digits = phone.replace(/\D/g, '');
    if (digits.length >= 9) {
      or.push({
        customer: { phonePrimary: { in: [...new Set([digits, formatPhone(digits)])] } },
        createdAt: { gte: new Date(Date.now() - DUP_DAYS * 86_400_000) },
        status: { not: 'DONE' },
      });
    }
    if (!or.length) return [];
    const ids = await this.scope.orgScopeIds(principal);
    const rows = await this.prisma.lead.findMany({
      where: {
        OR: or,
        status: { not: 'CANCELED' },
        ...(ids !== null && { orgUnitId: { in: ids } }),
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: {
        id: true,
        leadNo: true,
        status: true,
        rejectedAt: true,
        createdAt: true,
        moveDate: true,
        fromAddr: true,
        fromAddrDetail: true,
        customerName: true,
        customer: { select: { name: true, phonePrimary: true } },
        orgUnit: { select: { name: true } },
        ownerEmp: { select: { name: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      leadNo: r.leadNo,
      status: r.status,
      rejected: !!r.rejectedAt && r.status === 'RECEIVED',
      createdAt: r.createdAt,
      moveDate: r.moveDate,
      fromAddr: r.fromAddr,
      fromAddrDetail: r.fromAddrDetail,
      customerName: leadName(r),
      customerPhone: r.customer?.phonePrimary ?? null,
      orgName: r.orgUnit?.name ?? null,
      ownerName: r.ownerEmp?.name ?? null,
      // 새 접수로 대체(먼저 건 취소)할 수 있는지 — 작업까지 끝난 건은 못 바꾼다
      replaceable: canTransition(r.status as LeadStatus, 'CANCELED'),
    }));
  }

  async create(dto: CreateLeadDto, principal?: AuthPrincipal) {
    // 중복 접수를 대체하면 먼저 건을 볼 수 있고 취소할 수 있는지 먼저 확인한다(새 접수만 남는 일이 없게)
    if (
      dto.replaceLeadId &&
      principal &&
      !principal.permissions.includes('*') &&
      !principal.permissions.includes(PERM_LEAD_CANCEL)
    )
      throw new ForbiddenException(
        '먼저 접수된 건을 취소하고 새로 접수하는 것은 고객관리부만 할 수 있습니다.',
      );
    const replaced = dto.replaceLeadId ? await this.findOne(dto.replaceLeadId, principal) : null;
    if (replaced && !canTransition(replaced.status as LeadStatus, 'CANCELED'))
      throw new BadRequestException('먼저 접수된 건은 이미 끝나 대체할 수 없습니다.');
    const ids = await this.scope.orgScopeIds(principal);
    if (ids !== null && !ids.includes(dto.orgUnitId)) {
      throw new ForbiddenException('소속 조직으로만 접수할 수 있습니다.');
    }
    // 없는 지점이면 고객부터 만들다 FK 오류(500)가 나므로 먼저 확인한다
    const org = await this.prisma.orgUnit.findUnique({
      where: { id: dto.orgUnitId },
      select: { id: true },
    });
    if (!org) throw new BadRequestException('담당 지점을 목록에서 다시 골라 주세요.');
    await this.assertPartnerAssignable(dto.partnerId, dto.orgUnitId);
    if (dto.customerPhone?.trim()) {
      const digits = dto.customerPhone.replace(/\D/g, '');
      if (digits.length < 9 || digits.length > 11) {
        throw new BadRequestException('연락처는 숫자 9~11자리로 입력해 주세요(예: 010-1234-5678).');
      }
    }
    if (!dto.customerId && !dto.customerName?.trim()) {
      throw new BadRequestException('고객명을 입력해 주세요.');
    }
    // 신규 접수: 고객명 입력 시 고객 자동 생성·연결(드롭다운 선택은 customerId).
    // 같은 전화번호의 고객이 이미 있으면 새로 만들지 않고 그 고객에 잇는다(같은 사람이 두 번 생기면
    // 문자가 두 번 가고 이력이 갈라진다). 번호는 하이픈·공백을 빼고 비교한다.
    // 고른 고객도, 번호로 찾는 고객도 내 범위 안에서만 — 다른 지점 고객 번호를 넣어 이름·이력을 알아내지 못하게
    // (범위 밖 같은 번호 고객이 있어도 알려 주지 않고 내 지점 고객을 새로 만든다)
    await this.scope.assertCustomer(dto.customerId, principal);
    let customerId = dto.customerId;
    if (!customerId && dto.customerPhone?.trim()) {
      const existing = await this.findCustomerByPhone(dto.customerPhone, ids);
      if (existing) customerId = existing.id;
    }
    // 기존 고객(고른 고객·같은 번호 고객)인데 접수 화면에서 이름을 고쳐 적었으면 고객 이름도 바꾼다
    // (원장에는 가장 최근 이름을 보여 준다). 지난 접수에는 그때 이름이 남는다 — DB 트리거 keep_lead_customer_name
    const typedName = dto.customerName?.trim();
    if (customerId && typedName) {
      await this.prisma.customer.updateMany({
        where: { id: customerId, NOT: { name: typedName } },
        data: { name: typedName },
      });
    }
    if (!customerId && dto.customerName?.trim()) {
      const customer = await this.prisma.customer.create({
        data: {
          name: dto.customerName.trim(),
          phonePrimary: dto.customerPhone,
          ownerOrgId: dto.orgUnitId,
        },
      });
      customerId = customer.id;
      await this.eventBus.record({
        aggregateType: 'customer',
        aggregateId: customer.id,
        eventType: 'customer.created',
        payload: { ownerOrgId: customer.ownerOrgId, via: 'lead' },
      });
    }
    // 담당자는 등록한 본인 — 슈퍼관리자만 다른 직원으로 정할 수 있다
    const superAdmin = !!principal?.permissions.includes('*');
    const data = {
      leadNo: await this.docNo.next('RC'),
      orgUnitId: dto.orgUnitId,
      customerId,
      customerName: typedName || undefined,
      ownerEmpId: superAdmin ? dto.ownerEmpId : (principal?.employeeId ?? dto.ownerEmpId),
      partnerId: dto.partnerId,
      source: dto.source,
      // 제휴·전속 상품이면 상품 구분은 이사(MOVING)
      serviceLine: dto.serviceLine ?? (dto.partnerId ? 'MOVING' : undefined),
      fromZipcode: dto.fromZipcode,
      fromAddr: dto.fromAddr,
      fromAddrDetail: dto.fromAddrDetail,
      fromSido: dto.fromSido,
      fromSigungu: dto.fromSigungu,
      fromDong: dto.fromDong,
      fromLat: dto.fromLat,
      fromLng: dto.fromLng,
      toZipcode: dto.toZipcode,
      toAddr: dto.toAddr,
      toAddrDetail: dto.toAddrDetail,
      toSido: dto.toSido,
      toSigungu: dto.toSigungu,
      toLat: dto.toLat,
      toLng: dto.toLng,
      moveDate: dto.moveDate ? new Date(dto.moveDate) : undefined,
      visitDate: dto.visitDate ? new Date(dto.visitDate) : undefined,
      customerRequest: dto.customerRequest?.trim() || undefined,
      productNote: dto.productNote?.trim() || (await this.partnerNote(dto.partnerId)) || undefined,
      dupOfLeadId: replaced?.id,
    };
    try {
      const created = await this.prisma.lead.create({ data });
      await this.eventBus.record({
        aggregateType: 'lead',
        aggregateId: created.id,
        eventType: 'lead.created',
        payload: {
          leadNo: created.leadNo,
          source: created.source,
          orgUnitId: created.orgUnitId,
          customerId: created.customerId,
          ownerEmpId: created.ownerEmpId,
          by: principal?.employeeId ?? null,
        },
      });
      // 중복 접수 대체 — 먼저 건은 '중복 접수'로 취소(사유에 새 접수 번호)
      if (replaced)
        await this.cancel(
          replaced.id,
          { kind: '중복 접수', reason: `${created.leadNo}(으)로 다시 접수해 진행` },
          principal,
        );
      return created;
    } catch (e) {
      throw this.mapError(e);
    }
  }

  /**
   * 전속이사(전속 계약사 임직원 이사) 견적은 본사에서만 한다 — 접수를 지점에 바로 걸 수 없다(계약 뒤 작업 토스는 가능).
   * 제휴이사는 견적도 가맹점에 줄 수 있다.
   */
  private async assertPartnerAssignable(partnerId: string | null | undefined, orgUnitId: string) {
    if (!partnerId) return;
    const [partner, org] = await Promise.all([
      this.prisma.partner.findUnique({
        where: { id: partnerId },
        select: { type: true, name: true },
      }),
      this.prisma.orgUnit.findUnique({
        where: { id: orgUnitId },
        select: { type: true, name: true },
      }),
    ]);
    if (!partner) throw new BadRequestException('제휴·전속 업체를 목록에서 다시 골라 주세요.');
    if (partner.type === 'EXCLUSIVE' && (org?.type === 'BRANCH' || org?.type === 'PARTNER'))
      throw new BadRequestException(
        `전속이사(${partner.name})는 본사에서만 배정합니다. 담당을 본사 부서로 바꿔 주세요(지금: ${org?.name ?? '지점'}).`,
      );
  }

  /** 전화번호(숫자만 비교)로 고객 찾기 — 가장 먼저 등록된 고객. ids(데이터 범위)가 있으면 그 안(+담당 지점 없음)에서만 */
  /** 제휴·전속 업체의 혜택·메모 → 접수의 상품 특이사항 */
  private async partnerNote(partnerId?: string | null) {
    if (!partnerId) return null;
    const p = await this.prisma.partner.findUnique({
      where: { id: partnerId },
      select: { benefit: true, memo: true },
    });
    const text = [p?.benefit?.trim(), p?.memo?.trim()].filter(Boolean).join('\n\n');
    return text || null;
  }

  private async findCustomerByPhone(phone: string, ids: string[] | null) {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 9) return null;
    const rows =
      ids === null
        ? await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM customer
      WHERE regexp_replace(coalesce(phone_primary, ''), '[^0-9]', '', 'g') = ${digits}
      ORDER BY created_at ASC
      LIMIT 1`
        : await this.prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM customer
      WHERE regexp_replace(coalesce(phone_primary, ''), '[^0-9]', '', 'g') = ${digits}
        AND (owner_org_id IS NULL OR owner_org_id = ANY(${ids}::uuid[]))
      ORDER BY created_at ASC
      LIMIT 1`;
    return rows[0] ?? null;
  }

  async update(id: string, dto: UpdateLeadDto, principal?: AuthPrincipal) {
    const before = await this.findOne(id, principal);
    // 이미 전속인 접수를 작업 토스로 지점이 맡은 뒤 다른 칸을 고치는 것은 막지 않는다
    if (dto.partnerId && dto.partnerId !== before.partnerId)
      await this.assertPartnerAssignable(dto.partnerId, before.orgUnitId);
    await this.scope.assertCustomer(dto.customerId, principal);
    // 접수경로는 권한을 확인하고 기록을 남기는 길로만 바꾼다
    if (dto.source !== undefined && dto.source !== before.source)
      await this.changeSource(id, dto.source, principal);
    let updated;
    try {
      updated = await this.prisma.lead.update({
        where: { id },
        data: {
          customerId: dto.customerId,
          // 다른 고객으로 바꾸면 이름도 그 고객 것으로
          customerName: dto.customerId && dto.customerId !== before.customerId ? null : undefined,
          ownerEmpId: dto.ownerEmpId,
          partnerId: dto.partnerId,
          serviceLine: dto.serviceLine,
          // 주소는 생성 때와 동일하게 구조적 필드(상세·시도/시군구·좌표)까지 함께 갱신
          fromZipcode: dto.fromZipcode,
          fromAddr: dto.fromAddr,
          fromAddrDetail: dto.fromAddrDetail,
          fromSido: dto.fromSido,
          fromSigungu: dto.fromSigungu,
          fromDong: dto.fromDong,
          fromLat: dto.fromLat,
          fromLng: dto.fromLng,
          toZipcode: dto.toZipcode,
          toAddr: dto.toAddr,
          toAddrDetail: dto.toAddrDetail,
          toSido: dto.toSido,
          toSigungu: dto.toSigungu,
          toLat: dto.toLat,
          toLng: dto.toLng,
          moveDate: dto.moveDate ? new Date(dto.moveDate) : undefined,
          visitDate: dto.visitDate ? new Date(dto.visitDate) : undefined,
          customerRequest:
            dto.customerRequest === undefined ? undefined : dto.customerRequest.trim() || null,
          // 업체를 바꾸면(적어 준 내용이 없을 때) 새 업체의 혜택·메모로 바꾼다
          productNote:
            dto.productNote !== undefined
              ? dto.productNote.trim() || null
              : dto.partnerId !== undefined && dto.partnerId !== before.partnerId
                ? await this.partnerNote(dto.partnerId)
                : undefined,
        },
      });
    } catch (e) {
      throw this.mapError(e);
    }
    // 담당자가 새로 정해지거나 바뀌면 배정 이벤트(담당자 안내·자동 배분 에이전트용)
    if (updated.ownerEmpId && updated.ownerEmpId !== before.ownerEmpId) {
      await this.eventBus.record({
        aggregateType: 'lead',
        aggregateId: updated.id,
        eventType: 'lead.assigned',
        payload: {
          leadNo: updated.leadNo,
          ownerEmpId: updated.ownerEmpId,
          fromOwnerEmpId: before.ownerEmpId ?? null,
          orgUnitId: updated.orgUnitId,
          by: principal?.employeeId ?? null,
        },
      });
    }
    // 담당 지점이 바뀌면(이관) 고객 이력에 남긴다
    if (updated.orgUnitId !== before.orgUnitId) {
      await this.eventBus.record({
        aggregateType: 'lead',
        aggregateId: updated.id,
        eventType: 'lead.org_changed',
        payload: {
          leadNo: updated.leadNo,
          orgUnitId: updated.orgUnitId,
          fromOrgUnitId: before.orgUnitId,
          by: principal?.employeeId ?? null,
        },
      });
    }
    return updated;
  }

  /**
   * 이 접수의 고객명만 고친다 — 같은 고객의 다른 접수는 그대로.
   * 그 고객의 가장 최근 접수면 고객 원장(대표 이름)도 같이 바꾼다.
   */
  async rename(id: string, name: string, principal?: AuthPrincipal) {
    const next = name.trim();
    if (!next) throw new BadRequestException('고객명을 입력해 주세요.');
    const lead = await this.prisma.lead.findUniqueOrThrow({
      where: { id },
      select: { customerId: true, customerName: true, customer: { select: { name: true } } },
    });
    if (leadName(lead) === next) return;
    const can = (code: string) => !principal || principal.permissions.includes(code);
    if (!can('*') && !can('CUSTOMER.UPDATE'))
      throw new ForbiddenException('고객명을 고칠 권한이 없습니다.');
    await this.prisma.$transaction(async (tx) => {
      // 접수부터 — 원장을 먼저 바꾸면 이 접수에도 예전 이름이 남는다
      await tx.lead.update({ where: { id }, data: { customerName: next } });
      if (!lead.customerId) return;
      const latest = await tx.lead.findFirst({
        where: { customerId: lead.customerId },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      if (latest?.id === id)
        await tx.customer.update({ where: { id: lead.customerId }, data: { name: next } });
    });
  }

  /** 상태 전이(상태머신). 다른 모듈(계약·작업)에서도 호출. */
  async transitionTo(id: string, to: LeadStatus, principal?: AuthPrincipal) {
    const lead = await this.findOne(id, principal);
    const result = await this.transitionInTx(this.prisma, id, to);
    await this.emitTransition(result, to, principal?.employeeId);
    return result.changed ? result.lead : lead;
  }

  /**
   * 트랜잭션 안에서의 상태 전이 — 문서(견적확정·계약·작업오더) 생성과 원자적으로 묶기 위해
   * tx 클라이언트를 받는다. 전이가 막히면 예외로 문서 쓰기까지 함께 롤백된다.
   * 조직 스코프는 호출한 문서 쪽에서 이미 검증된 것으로 본다(같은 조직의 리드).
   * 이벤트 기록은 커밋 후 emitTransition()으로 따로 한다.
   */
  async transitionInTx(tx: Prisma.TransactionClient, id: string, to: LeadStatus) {
    const lead = await tx.lead.findUnique({ where: { id } });
    if (!lead) throw new NotFoundException(`리드를 찾을 수 없습니다: ${id}`);
    const from = lead.status as LeadStatus;
    if (from === to) return { lead, from, changed: false };
    if (!canTransition(from, to)) {
      throw new BadRequestException(`허용되지 않은 상태 전이: ${from} → ${to}`);
    }
    const updated = await tx.lead.update({ where: { id }, data: { status: to } });
    return { lead: updated, from, changed: true };
  }

  /**
   * 업무 흐름이 앞으로 나아가며 생기는 전이(견적 확정·계약·작업 생성) — 중간 단계를 건너뛰어도 된다.
   * 예: 접수 상태에서 바로 견적을 확정하면 상담배정·견적토스를 건너 견적완료로.
   * 이미 그 단계거나 지났으면 그대로 두고(두 번째 견적 확정 등), 완료·취소된 접수만 막는다.
   */
  async advanceInTx(tx: Prisma.TransactionClient, id: string, to: LeadStatus) {
    const lead = await tx.lead.findUnique({ where: { id } });
    if (!lead) throw new NotFoundException(`리드를 찾을 수 없습니다: ${id}`);
    const from = lead.status as LeadStatus;
    if (CLOSED_LEAD_STATUS.includes(from)) {
      throw new BadRequestException(
        `${LEAD_STATUS_LABEL[from]}된 접수입니다 — ${LEAD_STATUS_LABEL[to]}(으)로 진행할 수 없습니다.`,
      );
    }
    if (LEAD_STATUS.indexOf(from) >= LEAD_STATUS.indexOf(to)) {
      return { lead, from, changed: false };
    }
    const updated = await tx.lead.update({ where: { id }, data: { status: to } });
    return { lead: updated, from, changed: true };
  }

  /** transitionInTx 커밋 후 상태변경 이벤트 기록(전이가 실제로 일어났을 때만). */
  async emitTransition(
    result: { lead: { id: string; leadNo: string }; from: LeadStatus; changed: boolean },
    to: LeadStatus,
    by?: string | null,
  ) {
    if (!result.changed) return;
    await this.eventBus.record({
      aggregateType: 'lead',
      aggregateId: result.lead.id,
      eventType: 'lead.status_changed',
      payload: { from: result.from, to, leadNo: result.lead.leadNo, by: by ?? null },
    });
  }

  /**
   * 지점 반려 — 지점에서 처리할 수 없거나 마감이라 본사로 되돌린다.
   * 담당 지점은 본사(CO-MOVING), 담당자는 비우고 상태는 '접수'로. 형태·사유·반려한 지점을 남긴다.
   * 계약 이후(계약·작업)에는 반려할 수 없다.
   */
  async reject(id: string, input: { kind: string; reason?: string }, principal?: AuthPrincipal) {
    const lead = await this.findOne(id, principal);
    const hq = await this.prisma.orgUnit.findFirst({
      where: { code: 'CO-MOVING' },
      select: { id: true },
    });
    if (!hq) throw new BadRequestException('본사 조직(CO-MOVING)을 찾지 못했습니다.');
    const org = await this.prisma.orgUnit.findUnique({
      where: { id: lead.orgUnitId },
      select: { type: true },
    });
    if (lead.orgUnitId === hq.id || (org?.type !== 'BRANCH' && org?.type !== 'PARTNER'))
      throw new BadRequestException('지점(가맹점)에 배정된 접수만 반려할 수 있습니다.');
    const from = lead.status as LeadStatus;
    if (LEAD_STATUS.indexOf(from) >= LEAD_STATUS.indexOf('CONTRACT_PENDING'))
      throw new BadRequestException(
        `${LEAD_STATUS_LABEL[from]} 단계의 접수는 반려할 수 없습니다(계약 이후).`,
      );
    // 배정 관리의 '반려 가능 시간' — 견적 토스를 받은 뒤 그 시간이 지나면 지점에서 반려할 수 없다(본사는 된다)
    const hours = assignRule().rejectHours;
    const isHq =
      principal?.permissions.includes('*') || principal?.permissions.includes('LEAD.TOSS');
    if (hours && lead.tossedAt && !isHq && Date.now() - lead.tossedAt.getTime() > hours * 3600_000)
      throw new BadRequestException(
        `넘겨받은 지 ${hours}시간이 지나 반려할 수 없습니다. 본사에 연락해 주세요.`,
      );
    const reason = input.reason?.trim() || null; // 메모(선택)
    const updated = await this.prisma.lead.update({
      where: { id },
      data: {
        orgUnitId: hq.id,
        ownerEmpId: null,
        status: 'RECEIVED',
        rejectKind: input.kind,
        rejectReason: reason,
        rejectedAt: new Date(),
        rejectedFromOrgId: lead.orgUnitId,
      },
    });
    // 견적도 본사로 — 다음에 배정받는 지점이 이어서 보게(계약 전이라 문서는 아직 견적뿐)
    await this.prisma.estimate.updateMany({ where: { leadId: id }, data: { orgUnitId: hq.id } });
    await this.eventBus.record({
      aggregateType: 'lead',
      aggregateId: id,
      eventType: 'lead.rejected',
      payload: {
        leadNo: lead.leadNo,
        fromOrgUnitId: lead.orgUnitId,
        orgUnitId: hq.id,
        fromOwnerEmpId: lead.ownerEmpId,
        fromStatus: from,
        kind: input.kind,
        reason,
        by: principal?.employeeId ?? null,
      },
    });
    return updated;
  }

  /** 접수 취소 — 형태·사유를 남긴다 */
  async cancel(id: string, input: { kind: string; reason?: string }, principal?: AuthPrincipal) {
    await this.findOne(id, principal);
    const reason = input.reason?.trim() || null;
    if (input.kind === '기타' && !reason)
      throw new BadRequestException('기타로 취소할 때는 사유를 적어 주세요.');
    // 접수만 취소되고 계약·입금 대기·작업이 살아 있으면 미수금·매출·작업팀 화면에 계속 남는다 — 한 번에 같이 닫는다
    const { result, updated, refundDue } = await this.prisma.$transaction(async (tx) => {
      const working = await tx.workOrder.count({ where: { leadId: id, status: 'IN_PROGRESS' } });
      if (working) {
        throw new BadRequestException(
          '작업이 진행 중인 접수는 취소할 수 없습니다. 작업을 먼저 마치거나 작업팀에 확인해 주세요.',
        );
      }
      const now = await tx.lead.findUnique({ where: { id }, select: { status: true } });
      if (now?.status === 'CANCELED') throw new BadRequestException('이미 취소된 접수입니다.');
      const result = await this.transitionInTx(tx, id, 'CANCELED');
      const updated = await tx.lead.update({
        where: { id },
        data: { cancelKind: input.kind, cancelReason: reason },
        include: { customer: { select: { name: true } } },
      });
      const contracts = await tx.contract.findMany({
        where: { leadId: id, status: { in: ['DRAFT', 'SIGNED'] } },
        select: { id: true },
      });
      const contractIds = contracts.map((c) => c.id);
      let refundDue = 0;
      if (contractIds.length) {
        await tx.contract.updateMany({
          where: { id: { in: contractIds } },
          data: { status: 'CANCELED' },
        });
        // 아직 안 들어온 입금 요청은 닫는다(고객이 뒤늦게 넣지 않게). 이미 받은 돈은 그대로 두고 환불할 금액으로 알린다
        await tx.payment.updateMany({
          where: { contractId: { in: contractIds }, status: 'PENDING' },
          data: { status: 'CANCELED' },
        });
        const paid = await tx.payment.aggregate({
          where: { contractId: { in: contractIds }, status: 'PAID' },
          _sum: { amount: true },
        });
        refundDue = Number(paid._sum.amount ?? 0);
      }
      await tx.workOrder.updateMany({
        where: { leadId: id, status: 'ASSIGNED' },
        data: { status: 'CANCELED' },
      });
      return { result, updated, refundDue };
    });
    await this.emitTransition(result, 'CANCELED', principal?.employeeId);
    await this.eventBus.record({
      aggregateType: 'lead',
      aggregateId: id,
      eventType: 'lead.canceled',
      payload: {
        leadNo: updated.leadNo,
        // 나중에 이름이 바뀌거나 접수가 지워져도 누구를 취소했는지 남게 그때 이름을 적는다
        customerId: updated.customerId,
        customerName: leadName(updated),
        fromStatus: result.from,
        kind: input.kind,
        reason,
        refundDue,
        by: principal?.employeeId ?? null,
        byName: principal?.employeeName ?? principal?.loginId ?? null,
      },
    });
    return { ...updated, refundDue };
  }

  /** 취소·접수경로 변경 기록 — 누가·언제·어떤 고객의 접수를(최근 것부터). 볼 수 있는 조직의 접수만 */
  async changeLog(kind: 'cancel' | 'source', principal?: AuthPrincipal, q = '') {
    const ids = await this.scope.orgScopeIds(principal);
    const events = await this.prisma.domainEvent.findMany({
      where: {
        aggregateType: 'lead',
        eventType: kind === 'cancel' ? 'lead.canceled' : 'lead.source_changed',
      },
      orderBy: { occurredAt: 'desc' },
      take: 2000,
      select: { id: true, aggregateId: true, occurredAt: true, payload: true },
    });
    const view = await this.scope.leadView(principal);
    const leads = await this.prisma.lead.findMany({
      where: {
        id: { in: [...new Set(events.map((e) => e.aggregateId))] },
        ...(view && { AND: [view] }),
      },
      select: {
        id: true,
        leadNo: true,
        orgUnitId: true,
        customerName: true,
        customer: { select: { name: true } },
      },
    });
    const leadOf = new Map(leads.map((l) => [l.id, l]));
    const str = (v: unknown) => (typeof v === 'string' && v ? v : null);
    const payloads = events.map((e) => e.payload as Record<string, unknown>);
    const byIds = [...new Set(payloads.map((p) => str(p.by)).filter((v): v is string => !!v))];
    const emps = await this.prisma.employee.findMany({
      where: { id: { in: byIds } },
      select: { id: true, name: true, orgUnit: { select: { name: true } } },
    });
    const empOf = new Map(emps.map((e) => [e.id, e]));
    const needle = q.trim().toLowerCase();
    return events
      .map((e, i) => {
        const p = payloads[i];
        const l = leadOf.get(e.aggregateId);
        const by = empOf.get(str(p.by) ?? '');
        return {
          id: e.id,
          leadId: l?.id ?? null,
          orgUnitId: l?.orgUnitId ?? null,
          at: e.occurredAt,
          leadNo: l?.leadNo ?? str(p.leadNo),
          customerName: str(p.customerName) ?? (l ? leadName(l) : null),
          kind: str(p.kind),
          reason: str(p.reason),
          // 접수경로 변경 — 고치기 전(옛 CS 접수면 그때 경로 이름)과 뒤
          from: str(p.from),
          fromLegacy: str(p.fromLegacy),
          to: str(p.to),
          byName: by?.name ?? str(p.byName),
          byOrg: by?.orgUnit?.name ?? null,
        };
      })
      .filter((r) => ids === null || (!!r.orgUnitId && ids.includes(r.orgUnitId)))
      .filter((r) => !view || !!r.leadId)
      .filter(
        (r) =>
          !needle ||
          [r.leadNo, r.customerName, r.byName].some((v) => v?.toLowerCase().includes(needle)),
      )
      .slice(0, 300)
      .map(({ orgUnitId: _orgUnitId, ...r }) => r);
  }

  async remove(id: string, principal?: AuthPrincipal) {
    await this.findOne(id, principal);
    return this.prisma.lead.delete({ where: { id } });
  }

  private mapError(e: unknown): Error {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === 'P2002') return new ConflictException('접수번호 충돌 — 다시 시도하세요.');
      if (e.code === 'P2003')
        return new BadRequestException('참조 대상(조직/고객/직원/거래처)이 존재하지 않습니다.');
    }
    return e as Error;
  }
}
