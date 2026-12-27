import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthPrincipal } from '@tongin/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { FileStoreService } from '../../prisma/file-store.service';
import { EventBusService } from '../../events/event-bus.service';
import { ScopeService } from '../../scope/scope.service';
import { EstimateService } from '../estimate/estimate.service';
import { LeadService } from '../lead/lead.service';
import type { CreateLeadDto } from '../lead/dto/create-lead.dto';
import { leadName } from '../../common/lead-name';

/** 플래너 앱 목록 한 줄 — 태블릿·폰에서 한눈에 볼 것만 */
export interface PlannerLeadRow {
  id: string;
  leadNo: string;
  status: string;
  /** 반려된 접수(상태는 RECEIVED) */
  rejected: boolean;
  /** 현장에서 바로 받은 접수(접수 경로 '현장접수') */
  site: boolean;
  customerName: string;
  customerPhone: string | null;
  serviceLine: string | null;
  fromAddr: string | null;
  fromAddrDetail: string | null;
  toAddr: string | null;
  toAddrDetail: string | null;
  receivedDate: string;
  visitDate: string | null;
  visitTime: string | null;
  moveDate: string | null;
  plannerName: string | null;
  orgUnitName: string;
  estimateId: string | null;
  totalAmount: number | null;
  /** 올린 견적서 수 */
  sheetCount: number;
}

export interface PlannerLeadDetail extends PlannerLeadRow {
  customerRequest: string | null;
  productNote: string | null;
  /** 상담 담당(고객관리부) — 궁금한 점을 물어볼 사람 */
  owner: { name: string; phone: string | null } | null;
  partnerName: string | null;
  cancelKind: string | null;
  cancelReason: string | null;
}

export interface EstimateFileMeta {
  id: string;
  estimateId: string;
  kind: string;
  fileName: string;
  mediaType: string;
  size: number;
  uploadedBy: string;
  mine: boolean;
  createdAt: string;
}

export const ESTIMATE_FILE_KINDS = ['SHEET', 'PHOTO', 'ETC', 'PAPER'] as const;
/** 견적 첨부 한 개 최대 크기 */
export const ESTIMATE_FILE_MAX_BYTES = 10 * 1024 * 1024;
/** 견적 하나에 올릴 수 있는 첨부 수 */
const ESTIMATE_FILE_MAX_COUNT = 40;

const ymd = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null);
/** 접수일은 한국 날짜로 */
const kstYmd = (d: Date) => new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);

/** 파일 앞부분(매직 바이트)으로 실제 형식을 판별한다 — 선언한 mediaType만 믿지 않는다 */
function sniff(buf: Buffer): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return 'image/png';
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  )
    return 'image/webp';
  if (buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
  if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buf.subarray(8, 12).toString('ascii');
    if (/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(brand)) return 'image/heic';
  }
  return null;
}

const LEAD_INCLUDE = {
  customer: { select: { name: true, phonePrimary: true } },
  plannerEmp: { select: { name: true } },
  orgUnit: { select: { name: true } },
  estimates: {
    select: {
      id: true,
      totalAmount: true,
      _count: { select: { files: { where: { kind: 'SHEET' } } } },
    },
    orderBy: { createdAt: 'desc' },
    take: 1,
  },
} satisfies Prisma.LeadInclude;
type LeadRow = Prisma.LeadGetPayload<{ include: typeof LEAD_INCLUDE }>;

/** 앱 목록에 보여 주는 접수 수 */
const LIST_MAX = 300;

/**
 * 플래너(견적사원) 앱 — 내게 배정된 접수, 방문 예약, 견적 첨부.
 * 견적 내용(물품·옵션·금액)은 CS works와 같은 견적 API(/estimates)를 그대로 쓴다 —
 * 앱에서 고친 것이 곧 CS works의 그 견적이다.
 */
@Injectable()
export class PlannerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly store: FileStoreService,
    private readonly eventBus: EventBusService,
    private readonly estimates: EstimateService,
    private readonly leads: LeadService,
  ) {}

  /**
   * 볼 수 있는 접수 범위.
   * - mine(기본): 내가 견적 담당(플래너)이거나 견적사원인 접수 — 조직 범위 안에서
   * - org: 내 조직 범위 전체(지점장·관리자가 지점 건을 같이 볼 때)
   * 직원과 연결되지 않은 계정은 조직 범위로 본다.
   */
  private async whereFor(p: AuthPrincipal, scope: 'mine' | 'org'): Promise<Prisma.LeadWhereInput> {
    const ids = await this.scope.orgScopeIds(p);
    if (scope === 'mine' && p.employeeId) return { id: { in: await this.myLeadIds(p, ids) } };
    return ids === null ? {} : { orgUnitId: { in: ids } };
  }

  /**
   * 내 접수 id — 최근 것부터 LIST_MAX건.
   * '플래너이거나 견적사원'을 OR 한 번으로 물으면 담당 건이 적은 사람일수록 접수 전체(옛 CS 45만 건)를
   * 날짜순으로 끝까지 훑어 수십 초가 걸린다 → 둘을 따로 찾아 합친다(각각 색인을 탄다).
   */
  private async myLeadIds(p: AuthPrincipal, orgIds: string[] | null): Promise<string[]> {
    const org =
      orgIds === null ? Prisma.empty : Prisma.sql`AND l.org_unit_id = ANY(${orgIds}::uuid[])`;
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      WITH as_planner AS (
        SELECT l.id, l.created_at FROM lead l
        WHERE l.planner_emp_id = ${p.employeeId}::uuid ${org}
        ORDER BY l.created_at DESC LIMIT ${LIST_MAX}
      ), as_estimator AS MATERIALIZED (
        SELECT DISTINCT e.lead_id FROM estimate e
        WHERE e.estimator_emp_id = ${p.employeeId}::uuid AND e.lead_id IS NOT NULL
      )
      SELECT id FROM (
        SELECT id, created_at FROM as_planner
        UNION
        SELECT l.id, l.created_at FROM as_estimator m JOIN lead l ON l.id = m.lead_id WHERE true ${org}
      ) t
      ORDER BY created_at DESC LIMIT ${LIST_MAX}`;
    return rows.map((r) => r.id);
  }

  private toRow(l: LeadRow): PlannerLeadRow {
    const est = l.estimates[0];
    return {
      id: l.id,
      leadNo: l.leadNo,
      status: l.status,
      rejected: l.status === 'RECEIVED' && !!l.rejectedAt,
      site: l.source === 'SITE',
      customerName: leadName(l) ?? '',
      customerPhone: l.customer?.phonePrimary ?? null,
      serviceLine: l.serviceLine,
      fromAddr: l.fromAddr,
      fromAddrDetail: l.fromAddrDetail,
      toAddr: l.toAddr,
      toAddrDetail: l.toAddrDetail,
      receivedDate: kstYmd(l.createdAt),
      visitDate: ymd(l.visitDate),
      visitTime: l.visitTime,
      moveDate: ymd(l.moveDate),
      plannerName: l.plannerEmp?.name ?? null,
      orgUnitName: l.orgUnit.name,
      estimateId: est?.id ?? null,
      totalAmount: est?.totalAmount != null ? Number(est.totalAmount) : null,
      sheetCount: est?._count.files ?? 0,
    };
  }

  /** 내 접수 목록 — 최근 접수부터 300건 */
  async list(p: AuthPrincipal, scope: 'mine' | 'org'): Promise<PlannerLeadRow[]> {
    const rows = await this.prisma.lead.findMany({
      where: await this.whereFor(p, scope),
      include: LEAD_INCLUDE,
      orderBy: { createdAt: 'desc' },
      take: LIST_MAX,
    });
    return rows.map((r) => this.toRow(r));
  }

  /** 범위 안의 접수인지 확인하고 돌려준다 — 없는 건 404, 범위 밖은 403 */
  private async leadOf(id: string, p: AuthPrincipal) {
    const lead = await this.prisma.lead.findUnique({
      where: { id },
      include: {
        ...LEAD_INCLUDE,
        ownerEmp: { select: { name: true, phone: true } },
        partner: { select: { name: true } },
      },
    });
    if (!lead) throw new NotFoundException('접수를 찾을 수 없습니다.');
    const ids = await this.scope.orgScopeIds(p);
    if (ids !== null && !ids.includes(lead.orgUnitId))
      throw new ForbiddenException('볼 수 없는 접수입니다.');
    return lead;
  }

  async detail(id: string, p: AuthPrincipal): Promise<PlannerLeadDetail> {
    const l = await this.leadOf(id, p);
    return {
      ...this.toRow(l),
      customerRequest: l.customerRequest,
      productNote: l.productNote,
      owner: l.ownerEmp ? { name: l.ownerEmp.name, phone: l.ownerEmp.phone } : null,
      partnerName: l.partner?.name ?? null,
      cancelKind: l.cancelKind,
      cancelReason: l.cancelReason,
    };
  }

  /**
   * 현장접수 — CS works의 접수 만들기(LeadService.create)를 그대로 쓴다(고객 찾기·만들기, 접수 번호, 범위 확인).
   * 접수 지점은 내 소속, 접수 경로는 '현장접수'(SITE), 담당 플래너는 나.
   */
  async createSite(
    input: Omit<CreateLeadDto, 'orgUnitId' | 'source'> & { visitTime?: string },
    p: AuthPrincipal,
  ): Promise<PlannerLeadDetail> {
    if (!p.employeeId || !p.employeeOrgUnitId)
      throw new ForbiddenException('직원 계정만 현장접수를 할 수 있습니다.');
    const { visitTime, ...rest } = input;
    const created = await this.leads.create(
      {
        ...rest,
        serviceLine: rest.serviceLine ?? 'MOVING',
        orgUnitId: p.employeeOrgUnitId,
        source: 'SITE',
      },
      p,
    );
    await this.prisma.lead.update({
      where: { id: created.id },
      data: {
        plannerEmpId: p.employeeId,
        visitTime: rest.visitDate ? (visitTime ?? null) : null,
      },
    });
    await this.eventBus.record({
      aggregateType: 'lead',
      aggregateId: created.id,
      eventType: 'lead.planner_assigned',
      payload: {
        leadNo: created.leadNo,
        plannerEmpId: p.employeeId,
        fromPlannerEmpId: null,
        orgUnitId: created.orgUnitId,
        by: p.employeeId,
        via: 'site',
      },
    });
    return this.detail(created.id, p);
  }

  /** 방문 예약 — 고객과 통화해 잡은 방문 견적 날짜·시각. 날짜를 비우면 예약 취소 */
  async setVisit(
    id: string,
    input: { visitDate: string | null; visitTime?: string | null },
    p: AuthPrincipal,
  ): Promise<PlannerLeadDetail> {
    const lead = await this.leadOf(id, p);
    if (['DONE', 'CANCELED', 'UNCLOSED'].includes(lead.status))
      throw new BadRequestException('끝났거나 취소된 접수는 방문 예약을 바꿀 수 없습니다.');
    const visitDate = input.visitDate ? new Date(input.visitDate) : null;
    if (visitDate && Number.isNaN(visitDate.getTime()))
      throw new BadRequestException('방문 날짜를 다시 골라 주세요.');
    const visitTime = visitDate ? (input.visitTime ?? null) : null;
    await this.prisma.lead.update({ where: { id }, data: { visitDate, visitTime } });
    await this.eventBus.record({
      aggregateType: 'lead',
      aggregateId: id,
      eventType: 'lead.visit_scheduled',
      payload: {
        leadNo: lead.leadNo,
        visitDate: input.visitDate ?? null,
        visitTime,
        orgUnitId: lead.orgUnitId,
        by: p.employeeId ?? null,
      },
    });
    return this.detail(id, p);
  }

  // ── 견적 첨부(현장에서 올린 견적서·사진) ──

  private readonly fileSelect = {
    id: true,
    estimateId: true,
    kind: true,
    fileName: true,
    mediaType: true,
    size: true,
    uploadedByUserId: true,
    createdAt: true,
    uploadedBy: { select: { loginId: true, employee: { select: { name: true } } } },
  } as const;

  private toMeta(
    f: Prisma.EstimateFileGetPayload<{ select: PlannerService['fileSelect'] }>,
    p: AuthPrincipal,
  ): EstimateFileMeta {
    return {
      id: f.id,
      estimateId: f.estimateId,
      kind: f.kind,
      fileName: f.fileName,
      mediaType: f.mediaType,
      size: f.size,
      uploadedBy: f.uploadedBy.employee?.name ?? f.uploadedBy.loginId,
      mine: f.uploadedByUserId === p.userId,
      createdAt: f.createdAt.toISOString(),
    };
  }

  /** 견적 첨부 목록 — 견적을 볼 수 있는 사람이면(CS works·플래너 앱 공용) */
  async listFiles(estimateId: string, p: AuthPrincipal): Promise<EstimateFileMeta[]> {
    await this.estimates.findOne(estimateId, p);
    const rows = await this.prisma.estimateFile.findMany({
      where: { estimateId },
      select: this.fileSelect,
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => this.toMeta(r, p));
  }

  async uploadFile(
    estimateId: string,
    input: { kind: string; fileName: string; data: string },
    p: AuthPrincipal,
  ): Promise<EstimateFileMeta> {
    await this.estimates.findOne(estimateId, p);
    const bytes = Buffer.from(input.data, 'base64');
    if (!bytes.length) throw new BadRequestException('파일 내용이 비어 있습니다.');
    if (bytes.length > ESTIMATE_FILE_MAX_BYTES)
      throw new BadRequestException(
        `파일이 너무 큽니다(${(bytes.length / 1048576).toFixed(1)}MB, 최대 ${ESTIMATE_FILE_MAX_BYTES / 1048576}MB).`,
      );
    const actual = sniff(bytes);
    if (actual === 'image/heic')
      throw new BadRequestException(
        'HEIC 사진은 바로 올릴 수 없습니다. 앱의 "사진 찍기"로 다시 올려 주세요.',
      );
    if (!actual) throw new BadRequestException('사진(JPEG·PNG·WebP)이나 PDF만 올릴 수 있습니다.');
    const count = await this.prisma.estimateFile.count({ where: { estimateId } });
    if (count >= ESTIMATE_FILE_MAX_COUNT)
      throw new BadRequestException(
        `견적 하나에 ${ESTIMATE_FILE_MAX_COUNT}개까지 올릴 수 있습니다. 필요 없는 파일을 지우고 다시 올려 주세요.`,
      );
    const row = await this.prisma.estimateFile.create({
      data: {
        estimateId,
        kind: input.kind,
        fileName: input.fileName.trim().slice(0, 200) || '파일',
        mediaType: actual,
        size: bytes.length,
        ...(await this.store.put(bytes, actual)),
        uploadedByUserId: p.userId,
      },
      select: this.fileSelect,
    });
    await this.eventBus.record({
      aggregateType: 'estimate',
      aggregateId: estimateId,
      eventType: 'estimate.file_uploaded',
      payload: { fileId: row.id, kind: row.kind, fileName: row.fileName },
    });
    return this.toMeta(row, p);
  }

  async removeFile(estimateId: string, fileId: string, p: AuthPrincipal) {
    await this.estimates.findOne(estimateId, p);
    const f = await this.prisma.estimateFile.findUnique({
      where: { id: fileId },
      select: { estimateId: true },
    });
    if (!f || f.estimateId !== estimateId) throw new NotFoundException('파일을 찾을 수 없습니다.');
    await this.prisma.estimateFile.delete({ where: { id: fileId } });
    return { ok: true };
  }

  /** 파일 내용 — 그 견적을 볼 수 있는 사람만. 범위 밖은 없는 것처럼 404 */
  async fileBytes(fileId: string, p: AuthPrincipal) {
    const f = await this.prisma.estimateFile.findUnique({
      where: { id: fileId },
      select: { estimateId: true, fileName: true, mediaType: true, bytes: true, storageKey: true },
    });
    if (!f) throw new NotFoundException('파일을 찾을 수 없습니다.');
    const ok = await this.estimates.findOne(f.estimateId, p).then(
      () => true,
      () => false,
    );
    if (!ok) throw new NotFoundException('파일을 찾을 수 없습니다.');
    return { fileName: f.fileName, mediaType: f.mediaType, bytes: await this.store.read(f) };
  }
}
