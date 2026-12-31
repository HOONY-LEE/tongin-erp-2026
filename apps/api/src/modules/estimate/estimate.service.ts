import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  CLOSED_LEAD_STATUS,
  nextVatAmount,
  optionLabel,
  PERMISSION_WILDCARD,
  summarizeVolume,
  type AuthPrincipal,
  type EstimateMeta,
  type LeadStatus,
  type BundleRole,
  type EstimateOptionGroup,
  type OptionVariant,
  type VolumeUnit,
} from '@tongin/shared';
import { DocNoService } from '../../prisma/doc-no.service';
import { LIST_LIMIT, listWhere, type ListFilterRules } from '../../common/list-filter';
import { PrismaService } from '../../prisma/prisma.service';
import { EventBusService } from '../../events/event-bus.service';
import { ScopeService } from '../../scope/scope.service';
import { DataAccessService } from '../data-access/data-access.service';
import { LeadService } from '../lead/lead.service';
import { MoveCatalogService } from '../move-catalog/move-catalog.service';
import { CreateEstimateDto } from './dto/create-estimate.dto';
import {
  CreateAddonDto,
  CreateLineDto,
  CreateZoneDto,
  UpdateAmountsDto,
  UpdateConditionsDto,
} from './dto/estimate-child.dto';
import { CreateCostLineDto } from './dto/cost-line.dto';
import { SaveBasicDto, SaveItemsDto, SaveMemoDto, SaveOptionsDto } from './dto/estimate-tabs.dto';
import { renderLegacyContractDocument, type LegacyContractInfo } from './estimate-legacy-document';
import { PAPER_REF, renderEstimateDocument } from './estimate-document';
import { renderCorpDocument } from './estimate-corp-document';
import { GeoService } from '../geo/geo.service';
import { ContractRevisionService, type RevisionChange } from './contract-revision.service';
import { ApprovalService } from '../approval/approval.service';
import { docName } from '../../common/lead-name';

/** 계약서를 고치는 저장 종류와 그 내용 */
type ContractOp = {
  op: 'basic' | 'memo' | 'items' | 'options' | 'conditions' | 'amounts';
  body: unknown;
};
/** 담당자의 금액 변경 — 결재를 올렸다는 응답 */
export interface PriceRequested {
  approvalRequested: true;
  approvalDocId: string;
  docNo: string;
  message: string;
}
/** 계약 금액 변경 결재 문서의 내용 */
interface PricePayload {
  estimateId: string;
  contractId: string;
  op: ContractOp['op'];
  body: unknown;
  changes: RevisionChange[];
}

/** 견적 목록 필터(화면 FilterButton key → 칸) */
const LIST_RULES: ListFilterRules = {
  createdAt: { date: { createdAt: ['createdAt', 'ts'] } },
  status: { in: 'status' },
};

/** 접수 attributes.legacy 중 옛 계약서를 그릴 때 쓰는 칸 */
type LegacyAttributes = { contracts?: Record<string, LegacyContractInfo> };

@Injectable()
export class EstimateService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly docNo: DocNoService,
    private readonly eventBus: EventBusService,
    private readonly scope: ScopeService,
    private readonly dataAccess: DataAccessService,
    private readonly leadService: LeadService,
    private readonly moveCatalog: MoveCatalogService,
    private readonly geo: GeoService,
    private readonly revisions: ContractRevisionService,
    private readonly approvals: ApprovalService,
  ) {}

  async findAll(leadId?: string, principal?: AuthPrincipal, f?: string, q?: string) {
    const ids = await this.scope.orgScopeIds(principal);
    const view = await this.scope.leadView(principal);
    return this.prisma.estimate.findMany({
      where: {
        ...(view && { lead: view }),
        ...(leadId ? { leadId } : {}),
        ...(ids === null ? {} : { orgUnitId: { in: ids } }),
        // 1년 지난 데이터는 대표 승인 뒤에(전화번호·문서번호로 한 건 찾기는 그대로)
        ...(await this.dataAccess.where(principal, q)),
        AND: listWhere(LIST_RULES, f, q, ['estimateNo', 'customer.name', 'lead.customerName']),
      },
      orderBy: { createdAt: 'desc' },
      take: LIST_LIMIT,
    });
  }

  async findOne(id: string, principal?: AuthPrincipal) {
    const estimate = await this.prisma.estimate.findUnique({
      where: { id },
      include: {
        zones: { orderBy: { sortOrder: 'asc' } },
        lines: true,
        addons: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
        costLines: { include: { material: true }, orderBy: { createdAt: 'asc' } },
      },
    });
    if (!estimate) throw new NotFoundException(`견적을 찾을 수 없습니다: ${id}`);
    const ids = await this.scope.orgScopeIds(principal);
    if (ids !== null && !ids.includes(estimate.orgUnitId)) {
      throw new ForbiddenException('소속 조직의 견적만 조회할 수 있습니다.');
    }
    await this.scope.assertLeadView(estimate.leadId, principal);
    return estimate;
  }

  /**
   * 화면용 견적 상세 = 견적 본문 + 견적서 메타(접수·계약·작업에서 모은 머리 정보).
   * 메타는 쓰기 작업의 권한 확인용 findOne에는 넣지 않는다 — 옵션 하나 추가할 때마다
   * 계약·작업까지 조인할 이유가 없어서.
   */
  async detail(id: string, principal?: AuthPrincipal) {
    let estimate = await this.findOne(id, principal);
    // 예전 견적(거리 계산 전) — 처음 열 때 한 번 잰다
    if (!estimate.distanceSource && estimate.fromAddr && estimate.toAddr) {
      await this.refreshDistance(id);
      estimate = await this.findOne(id, principal);
    }
    // 기본정보 탭에서 고치는 원본 값(접수의 상담일·이사일)과 상품 서비스라인 — 메타는 표시용 파생값이라 따로 준다
    const [lead, product] = await Promise.all([
      this.prisma.lead.findUnique({
        where: { id: estimate.leadId },
        select: {
          id: true,
          leadNo: true,
          visitDate: true,
          moveDate: true,
          customerRequest: true,
          productNote: true,
          orgUnitId: true,
          rejectKind: true,
          rejectReason: true,
          rejectedAt: true,
          rejectedFromOrgId: true,
          tossedAt: true,
          tossedByEmp: { select: { id: true, name: true } },
          cancelKind: true,
          cancelReason: true,
          // 중복 접수 — 이 접수가 대체한 먼저 건 / 이 접수를 대체한 새 건
          dupOf: { select: { id: true, leadNo: true } },
          dupLeads: { select: { id: true, leadNo: true }, orderBy: { createdAt: 'asc' } },
          partner: { select: { id: true, name: true, type: true, benefit: true, intake: true } },
        },
      }),
      this.prisma.product.findUnique({
        where: { id: estimate.productId },
        select: { serviceLine: true, estimateForm: true },
      }),
    ]);
    const day = (d?: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
    return {
      ...estimate,
      lead: lead && { ...lead, visitDate: day(lead.visitDate), moveDate: day(lead.moveDate) },
      serviceLine: product?.serviceLine ?? null,
      estimateForm: product?.estimateForm ?? 'HOME',
      meta: await this.buildMeta(id),
      distanceRule: await this.distanceRule(),
      optionCatalog: await this.optionCatalog(id, estimate.productId),
      moveCatalog: await this.moveCatalog.forEstimate([
        ...new Set(estimate.lines.map((l) => l.handling)),
      ]),
    };
  }

  /**
   * 3단계 상품 목록 — 상품관리 '상품' 탭의 카탈로그 + 이 견적의 상품 구성(가정이사 등)에서의 역할.
   * 구성에 있는 상품은 역할(필수·기본선택·선택)과 구성 단가를, 구성 밖 상품은 role=null('추가 상품')로 준다.
   * '사용 안 함' 상품은 빼되, 이 견적에 이미 담긴 상품은 남겨 둔다(저장된 견적이 깨지지 않게).
   */
  private async optionCatalog(estimateId: string, productId: string) {
    const [rows, bundle] = await Promise.all([
      this.prisma.addonService.findMany({
        where: {
          OR: [{ isActive: true }, { estimateAddons: { some: { estimateId } } }],
        },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      this.prisma.productAddon.findMany({ where: { productId }, orderBy: { sortOrder: 'asc' } }),
    ]);
    const inBundle = new Map(bundle.map((b, i) => [b.addonServiceId, { ...b, order: i }]));
    return rows
      .map((r) => {
        const b = inBundle.get(r.id);
        return {
          id: r.id,
          code: r.code,
          name: r.name,
          groupCode: r.groupCode as EstimateOptionGroup,
          variants: (r.variants as OptionVariant[] | null) ?? null,
          hasDate: r.hasDate,
          hasNote: r.hasNote,
          price: r.price,
          isActive: r.isActive,
          kind: r.kind as 'VOLUME' | 'SERVICE',
          role: (b?.role as BundleRole | undefined) ?? null,
          bundlePrice: b?.priceOverride ?? r.price,
          order: b ? b.order : 1000 + r.sortOrder,
        };
      })
      .sort((a, b) => a.order - b.order)
      .map(({ order: _order, ...r }) => r);
  }

  private async buildMeta(id: string): Promise<EstimateMeta> {
    const e = await this.prisma.estimate.findUnique({
      where: { id },
      select: {
        customer: { select: { name: true, phonePrimary: true } },
        product: { select: { name: true } },
        orgUnit: { select: { name: true } },
        estimator: { select: { name: true, phone: true } },
        contract: {
          select: {
            id: true,
            contractNo: true,
            signedAt: true,
            createdAt: true,
            sentAt: true,
            approvedAt: true,
            workOrder: { select: { id: true } },
            payments: {
              where: { kind: 'DEPOSIT', status: { in: ['PAID', 'PENDING'] } },
              select: { status: true, paidAt: true, virtualAccount: true },
              orderBy: { createdAt: 'desc' },
            },
          },
        },
        lead: {
          select: {
            status: true,
            customerName: true,
            createdAt: true,
            visitDate: true,
            moveDate: true,
            workOrders: {
              where: { scheduledDate: { not: null } },
              select: { scheduledDate: true },
              orderBy: { scheduledDate: 'asc' },
              take: 1,
            },
          },
        },
      },
    });
    if (!e) throw new NotFoundException(`견적을 찾을 수 없습니다: ${id}`);

    // 시각(timestamptz)은 한국 날짜로, 날짜 전용(@db.Date) 값은 그대로 자른다.
    const kst = (d?: Date | null) =>
      d ? d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }) : null;
    const day = (d?: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

    return {
      customerName: docName(e),
      customerPhone: e.customer?.phonePrimary ?? null,
      contractId: e.contract?.id ?? null,
      contractNo: e.contract?.contractNo ?? null,
      estimatorName: e.estimator?.name ?? null,
      estimatorPhone: e.estimator?.phone ?? null,
      leadStatus: (e.lead?.status as LeadStatus | undefined) ?? null,
      productName: e.product?.name ?? null,
      orgUnitName: e.orgUnit?.name ?? null,
      receivedDate: kst(e.lead?.createdAt),
      consultDate: day(e.lead?.visitDate),
      // 계약은 견적서를 보낼 때 미리 만들어 두므로, 계약일은 고객이 서명한 날이다
      contractDate: kst(e.contract?.signedAt),
      // 이사일은 접수에 잡힌 날을 우선하고, 없으면 실제 배정된 작업일을 쓴다
      workDate: day(e.lead?.moveDate) ?? day(e.lead?.workOrders[0]?.scheduledDate),
      sentAt: e.contract?.sentAt?.toISOString() ?? null,
      signedAt: e.contract?.signedAt?.toISOString() ?? null,
      depositPaidAt:
        e.contract?.payments.find((p) => p.status === 'PAID')?.paidAt?.toISOString() ?? null,
      contractApprovedAt: e.contract?.approvedAt?.toISOString() ?? null,
      depositAccount:
        (e.contract?.payments.find((p) => p.status === 'PAID') ?? e.contract?.payments[0])
          ?.virtualAccount ?? null,
      workOrderId: e.contract?.workOrder?.id ?? null,
    };
  }

  /**
   * 접수 상세 = 견적서 화면. 접수를 열면 그 접수의 최근 견적을 돌려주고, 없으면 바로 만든다
   * (고객·지점·담당자·주소는 접수에서 그대로, 상품은 같은 서비스라인의 첫 상품 — 기본정보에서 바꾼다).
   */
  /** 같은 접수를 동시에 두 번 열어도(화면 이중 호출 등) 견적이 두 개 생기지 않게 진행 중인 요청을 함께 쓴다 */
  private readonly opening = new Map<
    string,
    Promise<{ estimateId: string | null; created: boolean }>
  >();

  async forLead(leadId: string, principal?: AuthPrincipal, force = false) {
    const key = `${leadId}:${force}`;
    const running = this.opening.get(key);
    if (running) return running;
    const job = this.openForLead(leadId, principal, force).finally(() => this.opening.delete(key));
    this.opening.set(key, job);
    return job;
  }

  private async openForLead(
    leadId: string,
    principal?: AuthPrincipal,
    force = false,
  ): Promise<{ estimateId: string | null; created: boolean }> {
    const lead = await this.prisma.lead.findUnique({ where: { id: leadId } });
    if (!lead) throw new NotFoundException(`접수를 찾을 수 없습니다: ${leadId}`);
    const ids = await this.scope.orgScopeIds(principal);
    if (ids !== null && !ids.includes(lead.orgUnitId)) {
      throw new ForbiddenException('소속 조직의 접수만 볼 수 있습니다.');
    }
    await this.scope.assertLeadView(leadId, principal);
    const existing = await this.prisma.estimate.findFirst({
      where: { leadId },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    if (existing) return { estimateId: existing.id, created: false };
    // 옛 CS에서 끝난 접수는 열어 보기만 해도 빈 견적이 생기지 않게 — '견적 새로 쓰기'를 눌러야 만든다
    const old = !!(lead.attributes as { legacy?: unknown } | null)?.legacy;
    if (old && !force && (CLOSED_LEAD_STATUS as string[]).includes(lead.status)) {
      return { estimateId: null, created: false };
    }
    if (!lead.customerId) {
      throw new BadRequestException(
        '고객이 연결되지 않은 접수입니다 — 접수에 고객 연락처를 먼저 넣어 주세요.',
      );
    }
    // 기업이전 접수는 기업이전 틀(B2B) 상품을 먼저 — 같은 서비스라인의 사무실이사보다 앞선다
    const product =
      (lead.serviceLine === 'B2B_MOVING'
        ? await this.prisma.product.findFirst({
            where: { isActive: true, serviceLine: 'B2B_MOVING', estimateForm: 'B2B' },
            orderBy: [{ createdAt: 'asc' }],
          })
        : null) ??
      (await this.prisma.product.findFirst({
        where: { isActive: true, ...(lead.serviceLine ? { serviceLine: lead.serviceLine } : {}) },
        orderBy: [{ createdAt: 'asc' }],
      })) ??
      (await this.prisma.product.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: 'asc' },
      }));
    if (!product)
      throw new BadRequestException(
        '사용 중인 상품이 없습니다 — 상품관리에서 상품을 먼저 등록하세요.',
      );
    const created = await this.create(
      {
        leadId,
        customerId: lead.customerId,
        orgUnitId: lead.orgUnitId,
        productId: product.id,
        // 견적사원 — 본사 플래너가 정해져 있으면 그 사람, 아니면 접수 담당자
        estimatorEmpId: lead.plannerEmpId ?? lead.ownerEmpId ?? undefined,
        fromZipcode: lead.fromZipcode ?? undefined,
        fromAddr: lead.fromAddr ?? undefined,
        fromAddrDetail: lead.fromAddrDetail ?? undefined,
        fromSido: lead.fromSido ?? undefined,
        fromSigungu: lead.fromSigungu ?? undefined,
        fromLat: lead.fromLat ?? undefined,
        fromLng: lead.fromLng ?? undefined,
        toZipcode: lead.toZipcode ?? undefined,
        toAddr: lead.toAddr ?? undefined,
        toAddrDetail: lead.toAddrDetail ?? undefined,
        toSido: lead.toSido ?? undefined,
        toSigungu: lead.toSigungu ?? undefined,
        toLat: lead.toLat ?? undefined,
        toLng: lead.toLng ?? undefined,
      } as CreateEstimateDto,
      principal,
    );
    return { estimateId: created.id, created: true };
  }

  async create(dto: CreateEstimateDto, principal?: AuthPrincipal) {
    const ids = await this.scope.orgScopeIds(principal);
    if (ids !== null && !ids.includes(dto.orgUnitId)) {
      throw new ForbiddenException('소속 조직으로만 견적을 만들 수 있습니다.');
    }
    await this.scope.assertLeadView(dto.leadId, principal);
    // 접수·고객도 내 범위의 것이고 서로 짝이 맞아야 한다 — 다른 지점 접수에 견적을 붙여
    // 그 고객 정보를 읽거나(견적서) 접수 주소·상태를 덮어쓰지 못하게
    if (ids !== null) {
      const lead = await this.prisma.lead.findUnique({
        where: { id: dto.leadId },
        select: { orgUnitId: true, customerId: true },
      });
      if (!lead) throw new BadRequestException('접수를 목록에서 다시 골라 주세요.');
      if (!ids.includes(lead.orgUnitId)) {
        throw new ForbiddenException('소속 조직의 접수에만 견적을 만들 수 있습니다.');
      }
      if (lead.customerId !== dto.customerId) {
        throw new BadRequestException('접수의 고객과 견적의 고객이 다릅니다.');
      }
    }
    try {
      const created = await this.prisma.estimate.create({
        data: {
          estimateNo: await this.docNo.next('ES'),
          leadId: dto.leadId,
          customerId: dto.customerId,
          orgUnitId: dto.orgUnitId,
          productId: dto.productId,
          estimatorEmpId: dto.estimatorEmpId,
          fromZipcode: dto.fromZipcode,
          fromAddr: dto.fromAddr,
          fromAddrDetail: dto.fromAddrDetail,
          fromSido: dto.fromSido,
          fromSigungu: dto.fromSigungu,
          fromLat: dto.fromLat,
          fromLng: dto.fromLng,
          fromPyeong: dto.fromPyeong,
          fromAccess: dto.fromAccess,
          fromAccessNote: dto.fromAccessNote,
          toZipcode: dto.toZipcode,
          toAddr: dto.toAddr,
          toAddrDetail: dto.toAddrDetail,
          toSido: dto.toSido,
          toSigungu: dto.toSigungu,
          toLat: dto.toLat,
          toLng: dto.toLng,
          toPyeong: dto.toPyeong,
          toAccess: dto.toAccess,
          toAccessNote: dto.toAccessNote,
          workInstructions: dto.workInstructions,
          baseAmount: dto.baseAmount,
          totalAmount: dto.totalAmount,
        },
      });
      await this.eventBus.record({
        aggregateType: 'estimate',
        aggregateId: created.id,
        eventType: 'estimate.created',
        payload: { estimateNo: created.estimateNo, leadId: created.leadId },
      });
      return created;
    } catch (e) {
      throw this.mapError(e);
    }
  }

  async addZone(estimateId: string, dto: CreateZoneDto, principal?: AuthPrincipal) {
    await this.findWritable(estimateId, principal);
    return this.prisma.estimateZone.create({
      data: { estimateId, name: dto.name, sortOrder: dto.sortOrder ?? 0 },
    });
  }

  async addLine(estimateId: string, dto: CreateLineDto, principal?: AuthPrincipal) {
    await this.findWritable(estimateId, principal);
    // 방(zone)은 이 견적의 방이어야 한다 — 남의 견적 방에 물품이 섞이지 않게
    if (dto.zoneId) {
      const zone = await this.prisma.estimateZone.findUnique({
        where: { id: dto.zoneId },
        select: { estimateId: true },
      });
      if (!zone || zone.estimateId !== estimateId) {
        throw new BadRequestException('이 견적에 없는 방(zoneId)입니다.');
      }
    }
    const qty = dto.qty ?? 1;
    let itemName = dto.itemName;
    let lineCbm = dto.cbm ?? 0;

    if (dto.cbmItemId) {
      const item = await this.prisma.cbmItem.findUnique({ where: { id: dto.cbmItemId } });
      if (!item) throw new BadRequestException('존재하지 않는 품목(cbmItemId)입니다.');
      itemName = itemName ?? item.name;
      lineCbm = Math.round(Number(item.cbm) * qty * 100) / 100; // 단위CBM × 수량
    }
    if (!itemName) throw new BadRequestException('itemName 또는 cbmItemId가 필요합니다.');

    try {
      const line = await this.prisma.estimateLine.create({
        data: {
          estimateId,
          zoneId: dto.zoneId,
          cbmItemId: dto.cbmItemId,
          itemName,
          qty,
          cbm: lineCbm,
          handling: dto.handling ?? 'CARRY',
          memo: dto.memo,
        },
      });
      await this.recomputeTotalCbm(estimateId);
      return line;
    } catch (e) {
      throw this.mapError(e);
    }
  }

  async removeLine(estimateId: string, lineId: string, principal?: AuthPrincipal) {
    await this.findWritable(estimateId, principal);
    // 주소의 견적에 딸린 물품만 지운다(다른 견적의 물품 id를 넣어 지우는 일 막기)
    const line = await this.prisma.estimateLine.findUnique({
      where: { id: lineId },
      select: { estimateId: true },
    });
    if (!line || line.estimateId !== estimateId) {
      throw new NotFoundException(`견적 물품을 찾을 수 없습니다: ${lineId}`);
    }
    await this.prisma.estimateLine.delete({ where: { id: lineId } });
    await this.recomputeTotalCbm(estimateId);
    return { deleted: true };
  }

  /** 견적 확정 → 리드 QUOTED 전이 + 이벤트 */
  async quote(estimateId: string, principal?: AuthPrincipal) {
    const estimate = await this.findWritable(estimateId, principal);
    // 견적 확정과 리드 전이는 한 트랜잭션 — 전이가 막히면 견적 상태만 바뀌는 일이 없도록
    const { updated, transition } = await this.prisma.$transaction(async (tx) => {
      const row = await tx.estimate.update({
        where: { id: estimateId },
        data: { status: 'QUOTED' },
      });
      const t = await this.leadService.advanceInTx(tx, estimate.leadId, 'QUOTED');
      return { updated: row, transition: t };
    });
    await this.leadService.emitTransition(transition, 'QUOTED');
    await this.eventBus.record({
      aggregateType: 'estimate',
      aggregateId: estimateId,
      eventType: 'estimate.quoted',
      payload: { estimateNo: estimate.estimateNo, totalCbm: Number(estimate.totalCbm) },
    });
    return updated;
  }

  // ── EST-03: 재료비 라인 ↔ 자재·재고 연동 (설계노트 F-4) ──

  /** 재료비 라인 추가 (DRAFT). 자재 마스터 참조 + 단가 → 합계 자동계산. */
  async addCostLine(estimateId: string, dto: CreateCostLineDto, principal?: AuthPrincipal) {
    await this.findOne(estimateId, principal);
    const material = await this.prisma.material.findUnique({ where: { id: dto.materialId } });
    if (!material) throw new BadRequestException('존재하지 않는 자재(materialId)입니다.');

    const unitPrice = dto.unitPrice ?? 0;
    const totalPrice = Math.round(unitPrice * dto.qty * 100) / 100;
    return this.prisma.estimateCostLine.create({
      data: {
        estimateId,
        materialId: dto.materialId,
        qty: dto.qty,
        unitPrice,
        totalPrice,
        memo: dto.memo,
      },
    });
  }

  /** 재료비 라인 삭제 (이미 차감된 라인은 전표 무결성 위해 불가). */
  async removeCostLine(estimateId: string, costLineId: string, principal?: AuthPrincipal) {
    await this.findOne(estimateId, principal);
    const line = await this.prisma.estimateCostLine.findUnique({ where: { id: costLineId } });
    if (!line || line.estimateId !== estimateId) {
      throw new NotFoundException(`재료비 라인을 찾을 수 없습니다: ${costLineId}`);
    }
    if (line.status === 'DEDUCTED') {
      throw new BadRequestException('이미 재고 차감된 라인은 삭제할 수 없습니다.');
    }
    await this.prisma.estimateCostLine.delete({ where: { id: costLineId } });
    return { deleted: true };
  }

  /**
   * 재료비 라인의 자재를 재고에서 일괄 차감(전표 OUT). 트랜잭션: 전부 성공 또는 전부 롤백.
   * 재고 부족 시 차감 없이 실패(전표 무결성). 차감된 라인은 DEDUCTED.
   */
  async deductMaterials(estimateId: string, principal?: AuthPrincipal) {
    const estimate = await this.findOne(estimateId, principal);
    const draftLines = await this.prisma.estimateCostLine.findMany({
      where: { estimateId, status: 'DRAFT' },
      include: { material: true },
    });
    if (draftLines.length === 0) {
      throw new BadRequestException('차감할 DRAFT 재료비 라인이 없습니다.');
    }

    // 자재별 소요량 합산 → 재고 충분한지 사전 검증(부분 차감 방지)
    const required = new Map<string, number>();
    for (const l of draftLines)
      required.set(l.materialId, (required.get(l.materialId) ?? 0) + l.qty);
    for (const [materialId, need] of required) {
      const agg = await this.prisma.stockMovement.aggregate({
        where: { materialId, orgUnitId: null },
        _sum: { qtyDelta: true },
      });
      const stock = agg._sum.qtyDelta ?? 0;
      if (stock < need) {
        const name =
          draftLines.find((l) => l.materialId === materialId)?.material.name ?? materialId;
        throw new BadRequestException(`재고 부족: ${name} — 현재고 ${stock}, 필요 ${need}`);
      }
    }

    const deductedAt = new Date();
    const movementsForEvent = await this.prisma.$transaction(async (tx) => {
      const result: { materialId: string; qtyDelta: number }[] = [];
      for (const l of draftLines) {
        const movement = await tx.stockMovement.create({
          data: {
            materialId: l.materialId,
            type: 'OUT',
            qtyDelta: -l.qty,
            reason: `견적 ${estimate.estimateNo} 재료 차감`,
            refType: 'ESTIMATE',
            refId: estimateId,
          },
        });
        // 트랜잭션 안에서 DRAFT인지 다시 확인하며 바꾼다 — 두 번 눌러 동시에 들어와도 한 번만 차감
        const marked = await tx.estimateCostLine.updateMany({
          where: { id: l.id, status: 'DRAFT' },
          data: { status: 'DEDUCTED', deductedAt, stockMovementId: movement.id },
        });
        if (marked.count === 0) {
          throw new ConflictException(
            '이미 재고 차감된 재료비 라인이 있습니다. 새로고침 후 확인하세요.',
          );
        }
        result.push({ materialId: l.materialId, qtyDelta: -l.qty });
      }
      return result;
    });

    // 전표 커밋 후 이벤트 발행(요약 + 자재별 stock.moved)
    await this.eventBus.record({
      aggregateType: 'estimate',
      aggregateId: estimateId,
      eventType: 'estimate.materials_deducted',
      payload: { estimateNo: estimate.estimateNo, lineCount: draftLines.length },
    });
    for (const m of movementsForEvent) {
      await this.eventBus.record({
        aggregateType: 'material',
        aggregateId: m.materialId,
        eventType: 'stock.moved',
        payload: { type: 'OUT', qtyDelta: m.qtyDelta, refType: 'ESTIMATE', refId: estimateId },
      });
    }
    return { deducted: movementsForEvent.length };
  }

  // ── EST: 견적 옵션(부가서비스) + 금액 확정 ──

  /**
   * 견적에 옵션 담기. 단가를 안 주면 상품별 단가(ProductAddon.priceOverride) →
   * 옵션 기본가(AddonService.price) 순으로 채운다. 이름·단가는 스냅샷으로 남겨
   * 나중에 카탈로그가 바뀌어도 발송한 견적 금액이 흔들리지 않게 한다.
   */
  async addAddon(estimateId: string, dto: CreateAddonDto, principal?: AuthPrincipal) {
    const estimate = await this.findWritable(estimateId, principal);

    let name = dto.name?.trim();
    let unitPrice = dto.unitPrice;

    if (dto.addonServiceId) {
      const addon = await this.prisma.addonService.findUnique({
        where: { id: dto.addonServiceId },
        include: { products: { where: { productId: estimate.productId } } },
      });
      if (!addon) throw new BadRequestException('존재하지 않는 옵션(addonServiceId)입니다.');
      name ??= addon.name;
      unitPrice ??= Number(addon.products[0]?.priceOverride ?? addon.price ?? 0);
    }
    if (!name) {
      throw new BadRequestException('옵션명(name) 또는 addonServiceId 중 하나는 필요합니다.');
    }

    const qty = dto.qty ?? 1;
    const price = unitPrice ?? 0;
    const created = await this.prisma.estimateAddon.create({
      data: {
        estimateId,
        addonServiceId: dto.addonServiceId,
        name,
        qty,
        unitPrice: price,
        amount: Math.round(qty * price * 100) / 100,
        memo: dto.memo,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
    await this.recomputeAmounts(estimateId);
    return created;
  }

  /** 견적 옵션 삭제. */
  async removeAddon(estimateId: string, addonId: string, principal?: AuthPrincipal) {
    await this.findWritable(estimateId, principal);
    const addon = await this.prisma.estimateAddon.findUnique({ where: { id: addonId } });
    if (!addon || addon.estimateId !== estimateId) {
      throw new NotFoundException(`견적 옵션을 찾을 수 없습니다: ${addonId}`);
    }
    await this.prisma.estimateAddon.delete({ where: { id: addonId } });
    await this.recomputeAmounts(estimateId);
    return { deleted: true };
  }

  // ── 견적 상세 4단계 탭 저장 (기본정보 / 물품정보 / 옵션선택) ──

  /**
   * 1. 기본정보 저장. 주소·상담일·이사일은 접수(lead)에도 같이 쓴다 —
   * 현장 작업지시서는 접수의 주소를 읽으므로, 견적에서만 고치면 현장에 옛 주소가 간다.
   */
  private async applyBasic(estimateId: string, dto: SaveBasicDto, principal?: AuthPrincipal) {
    const estimate = await this.findOne(estimateId, principal);
    if (dto.productId) {
      const product = await this.prisma.product.findUnique({ where: { id: dto.productId } });
      if (!product) throw new BadRequestException('존재하지 않는 상품(productId)입니다.');
    }
    const address = {
      fromZipcode: dto.fromZipcode,
      fromAddr: dto.fromAddr,
      fromAddrDetail: dto.fromAddrDetail,
      fromSido: dto.fromSido,
      fromSigungu: dto.fromSigungu,
      fromLat: dto.fromLat,
      fromLng: dto.fromLng,
      toZipcode: dto.toZipcode,
      toAddr: dto.toAddr,
      toAddrDetail: dto.toAddrDetail,
      toSido: dto.toSido,
      toSigungu: dto.toSigungu,
      toLat: dto.toLat,
      toLng: dto.toLng,
    };
    // 날짜 전용 컬럼은 UTC 자정으로 넣어야 하루씩 밀리지 않는다('YYYY-MM-DD' → UTC 00:00)
    const dateOnly = (v?: string | null) =>
      v === undefined ? undefined : v ? new Date(`${v.slice(0, 10)}T00:00:00Z`) : null;
    await this.prisma.$transaction([
      this.prisma.estimate.update({
        where: { id: estimateId },
        data: {
          productId: dto.productId,
          ...address,
          workInstructions:
            dto.workInstructions === undefined ? undefined : dto.workInstructions.trim() || null,
        },
      }),
      this.prisma.lead.update({
        where: { id: estimate.leadId },
        data: {
          ...address,
          fromDong: dto.fromDong,
          visitDate: dateOnly(dto.visitDate),
          moveDate: dateOnly(dto.moveDate),
        },
      }),
    ]);
    if (dto.customerName !== undefined)
      await this.leadService.rename(estimate.leadId, dto.customerName, principal);
    // 주소가 바뀌었을 수 있으니 거리를 다시 잰다
    await this.refreshDistance(estimateId);
    return this.detail(estimateId, principal);
  }

  /**
   * 출발지 → 도착지 거리를 재서 견적에 남긴다(거리 할증 근거).
   * 좌표가 없으면 주소로 찾고, 끝내 못 찾으면 NONE으로 표시해 매번 다시 시도하지 않는다.
   */
  async refreshDistance(estimateId: string) {
    const e = await this.prisma.estimate.findUnique({
      where: { id: estimateId },
      select: {
        fromAddr: true,
        fromLat: true,
        fromLng: true,
        toAddr: true,
        toLat: true,
        toLng: true,
      },
    });
    if (!e) return;
    if (!e.fromAddr || !e.toAddr) {
      await this.prisma.estimate.update({
        where: { id: estimateId },
        data: { distanceKm: null, durationMin: null, distanceSource: null },
      });
      return;
    }
    const r = await this.geo.route(
      { lat: e.fromLat, lng: e.fromLng, addr: e.fromAddr },
      { lat: e.toLat, lng: e.toLng, addr: e.toAddr },
    );
    await this.prisma.estimate.update({
      where: { id: estimateId },
      data: r
        ? {
            distanceKm: r.distanceKm,
            durationMin: r.durationMin,
            distanceSource: r.source,
          }
        : { distanceKm: null, durationMin: null, distanceSource: 'NONE' },
    });
  }

  /** 지도에 그릴 경로(출발·도착 좌표와 도로 경로) */
  async route(estimateId: string, principal?: AuthPrincipal) {
    const e = await this.findOne(estimateId, principal);
    const r = await this.geo.route(
      { lat: e.fromLat, lng: e.fromLng, addr: e.fromAddr },
      { lat: e.toLat, lng: e.toLng, addr: e.toAddr },
    );
    if (!r) throw new BadRequestException('출발지·도착지 주소를 먼저 입력하세요.');
    return {
      ...r,
      fromAddr: [e.fromAddr, e.fromAddrDetail].filter(Boolean).join(' '),
      toAddr: [e.toAddr, e.toAddrDetail].filter(Boolean).join(' '),
    };
  }

  /** 거리 할증 기준 — 공통코드 DISTANCE_SURCHARGE(FREE_KM·PER_KM). 없으면 30km 무료·km당 3,000원 */
  async distanceRule() {
    const rows = await this.prisma.commonCode.findMany({
      where: { codeGroup: 'DISTANCE_SURCHARGE', isActive: true },
    });
    const num = (code: string, def: number) => {
      const v = Number(rows.find((r) => r.code === code)?.name);
      return Number.isFinite(v) && v >= 0 ? v : def;
    };
    return { freeKm: num('FREE_KM', 30), perKm: num('PER_KM', 3000) };
  }

  async saveDistanceRule(rule: { freeKm: number; perKm: number }) {
    for (const [code, value, sortOrder] of [
      ['FREE_KM', rule.freeKm, 10],
      ['PER_KM', rule.perKm, 20],
    ] as const) {
      await this.prisma.commonCode.upsert({
        where: { codeGroup_code: { codeGroup: 'DISTANCE_SURCHARGE', code } },
        update: { name: String(value), isActive: true },
        create: { codeGroup: 'DISTANCE_SURCHARGE', code, name: String(value), sortOrder },
      });
    }
    return this.distanceRule();
  }

  /**
   * 2. 물품정보 저장 — 방·물품을 통째로 바꾼다. 화면에 있는 방은 비어 있어도 남긴다(견적자가 고른 방 목록).
   * 견적서에는 물품이 있는 방만 나온다.
   */
  private async applyItems(estimateId: string, dto: SaveItemsDto, principal?: AuthPrincipal) {
    const current = await this.findOne(estimateId, principal);
    const unit = dto.volumeUnit ?? (current.volumeUnit as VolumeUnit);
    // 화면은 넣은 물품만 보낸다 — 부피를 아직 안 적은 물품도 '넣었다'는 사실은 남긴다
    const rooms = dto.rooms.map((r, i) => ({ ...r, sortOrder: r.sortOrder ?? i }));
    const allLines = rooms.flatMap((r) => r.lines);

    // 처리방법·물품은 카탈로그에 있는 값만(지어낸 코드로 물량이 새지 않게)
    const buckets = await this.moveCatalog.bucketMap();
    const badHandling = allLines.find((l) => !buckets[l.handling]);
    if (badHandling) throw new BadRequestException(`없는 처리방법입니다: ${badHandling.handling}`);
    const itemIds = [...new Set(allLines.map((l) => l.cbmItemId).filter(Boolean))] as string[];
    if (itemIds.length) {
      const found = await this.prisma.cbmItem.count({ where: { id: { in: itemIds } } });
      if (found !== itemIds.length) throw new BadRequestException('없는 이사물품이 섞여 있습니다.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.estimateLine.deleteMany({ where: { estimateId } });
      await tx.estimateZone.deleteMany({ where: { estimateId } });
      for (const r of rooms) {
        const zone = await tx.estimateZone.create({
          data: { estimateId, name: r.name.trim(), roomKey: r.roomKey, sortOrder: r.sortOrder },
        });
        if (!r.lines.length) continue;
        await tx.estimateLine.createMany({
          data: r.lines.map((l) => ({
            estimateId,
            zoneId: zone.id,
            cbmItemId: l.cbmItemId ?? null,
            itemName: l.itemName.trim(),
            itemNameEng: l.itemNameEng?.trim() || null,
            // CBM 견적은 물품마다 CBM, 톤 견적은 물품마다 수량(톤은 합계에서 한 번)
            qty: unit === 'TON' ? (l.qty ?? 1) : 1,
            cbm: unit === 'TON' ? 0 : (l.cbm ?? 0),
            ton: null,
            handling: l.handling,
            memo: l.memo?.trim() || null,
          })),
        });
      }
      await tx.estimate.update({
        where: { id: estimateId },
        data: {
          volumeUnit: unit,
          totalCbm: unit === 'TON' ? 0 : summarizeVolume(allLines, { buckets, unit: 'CBM' }).total,
          totalTon: unit === 'TON' ? (dto.totalTon ?? Number(current.totalTon ?? 0)) : 0,
        },
      });
    });
    return this.detail(estimateId, principal);
  }

  /**
   * 3. 옵션선택 저장 — 작업조건과 고른 옵션 전체를 바꾼다.
   * 옵션 이름은 정의에서 만들어 스냅샷으로 남긴다(정의가 바뀌어도 발송한 견적서는 그대로).
   */
  private async applyOptions(estimateId: string, dto: SaveOptionsDto, principal?: AuthPrincipal) {
    await this.findOne(estimateId, principal);
    const defs = await this.prisma.addonService.findMany({
      where: { id: { in: dto.options.map((o) => o.addonServiceId) } },
    });
    const byId = new Map(defs.map((d) => [d.id, d]));
    // 상품 구성(가정이사 등) — 필수 상품은 빠질 수 없고, 구성 밖 상품은 '추가 상품'으로 표시한다.
    // 이사물량(VOLUME)은 2단계 물품정보·4단계 이사비용으로 견적하므로 이 목록에 담지 않는다.
    const estimate = await this.prisma.estimate.findUnique({
      where: { id: estimateId },
      select: { productId: true },
    });
    const bundle = await this.prisma.productAddon.findMany({
      where: { productId: estimate!.productId },
      include: { addon: { select: { name: true, kind: true } } },
    });
    const bundleIds = new Set(bundle.map((b) => b.addonServiceId));
    const chosen = new Set(dto.options.map((o) => o.addonServiceId));
    const missing = bundle.filter(
      (b) => b.role === 'REQUIRED' && b.addon.kind !== 'VOLUME' && !chosen.has(b.addonServiceId),
    );
    if (missing.length) {
      throw new BadRequestException(
        `필수 상품이 빠졌습니다: ${missing.map((m) => m.addon.name).join(', ')}`,
      );
    }
    for (const o of dto.options) {
      const def = byId.get(o.addonServiceId);
      if (!def) throw new BadRequestException(`알 수 없는 상품입니다: ${o.addonServiceId}`);
      if (def.kind === 'VOLUME') {
        throw new BadRequestException('이사물량은 물품정보·이사비용으로 견적합니다.');
      }
      const variants = (def.variants as OptionVariant[] | null) ?? null;
      if (o.variant && !variants?.some((v) => v.value === o.variant)) {
        throw new BadRequestException(`${def.name}의 종류가 올바르지 않습니다: ${o.variant}`);
      }
    }
    const note = (access: string | undefined, text: string | undefined) =>
      access === undefined ? text : access === 'ETC' ? (text?.trim() ?? null) : null;

    await this.prisma.$transaction(async (tx) => {
      await tx.estimate.update({
        where: { id: estimateId },
        data: {
          fromPyeong: dto.fromPyeong,
          fromAccess: dto.fromAccess,
          fromAccessNote: note(dto.fromAccess, dto.fromAccessNote),
          toPyeong: dto.toPyeong,
          toAccess: dto.toAccess,
          toAccessNote: note(dto.toAccess, dto.toAccessNote),
          optionsSavedAt: new Date(),
        },
      });
      await tx.estimateAddon.deleteMany({ where: { estimateId } });
      if (dto.options.length) {
        await tx.estimateAddon.createMany({
          data: dto.options.map((o, i) => {
            const def = byId.get(o.addonServiceId)!;
            return {
              estimateId,
              addonServiceId: def.id,
              code: def.code,
              variant: o.variant ?? null,
              serviceDate: o.serviceDate
                ? new Date(`${o.serviceDate.slice(0, 10)}T00:00:00Z`)
                : null,
              name: optionLabel(
                { ...def, variants: def.variants as OptionVariant[] | null },
                o.variant,
              ),
              qty: 1,
              unitPrice: o.amount,
              amount: o.amount,
              memo: o.memo?.trim() || null,
              isExtra: !bundleIds.has(def.id),
              sortOrder: i,
            };
          }),
        });
      }
    });
    await this.recomputeAmounts(estimateId);
    return this.detail(estimateId, principal);
  }

  /** 작업조건(전/후 평수·작업방식) 수정. 기타가 아니면 남아 있던 메모를 지운다. */
  private async applyConditions(
    estimateId: string,
    dto: UpdateConditionsDto,
    principal?: AuthPrincipal,
  ) {
    await this.findOne(estimateId, principal);
    const note = (access: string | undefined, text: string | undefined) =>
      access === undefined ? text : access === 'ETC' ? (text?.trim() ?? null) : null;
    return this.prisma.estimate.update({
      where: { id: estimateId },
      data: {
        fromPyeong: dto.fromPyeong,
        fromAccess: dto.fromAccess,
        fromAccessNote: note(dto.fromAccess, dto.fromAccessNote),
        toPyeong: dto.toPyeong,
        toAccess: dto.toAccess,
        toAccessNote: note(dto.toAccess, dto.toAccessNote),
      },
    });
  }

  /** 이사비용·부가세·계약금·잔금 확정. 총액은 항상 서버가 다시 계산한다. */
  private async applyAmounts(estimateId: string, dto: UpdateAmountsDto, principal?: AuthPrincipal) {
    const cur = await this.findOne(estimateId, principal);
    // 계약금이 총비용보다 크면 잔금이 음수가 된다 — 저장 전에 같은 규칙으로 총비용을 미리 계산해 막는다
    const addonTotal = Number(
      (await this.prisma.estimateAddon.aggregate({ where: { estimateId }, _sum: { amount: true } }))
        ._sum.amount ?? 0,
    );
    const vatMode = dto.vatMode ?? cur.vatMode;
    const supply = Number(dto.moveAmount ?? cur.moveAmount ?? 0) + addonTotal;
    // 부가세는 '포함'이면 공급가의 10%로 저절로 정한다. 금액을 직접 준 경우(종이 계약서)만 그 값
    const vat = this.vatOf(cur, { mode: vatMode, supply }, dto.vatAmount);
    const total = supply + (vat ?? 0);
    const deposit =
      dto.depositAmount ?? (cur.depositAmount == null ? null : Number(cur.depositAmount));
    if (deposit != null && deposit > total) {
      throw new BadRequestException(
        `계약금(${deposit.toLocaleString()}원)이 총비용(${total.toLocaleString()}원)보다 큽니다.`,
      );
    }
    await this.prisma.estimate.update({
      where: { id: estimateId },
      data: {
        moveAmount: dto.moveAmount,
        vatMode: dto.vatMode,
        // 불포함으로 되돌리면 남아 있던 부가세 금액이 총액에 섞이지 않도록 지운다(null)
        vatAmount: vat,
        depositAmount: dto.depositAmount,
        balanceAmount: dto.balanceAmount,
      },
    });
    return this.recomputeAmounts(estimateId, true);
  }

  private vatOf(
    cur: {
      vatMode: string;
      vatAmount: Prisma.Decimal | null;
      baseAmount: Prisma.Decimal | null;
    },
    next: { mode: string; supply: number },
    given?: number,
  ): number | null {
    if (next.mode === 'INCLUDED' && given !== undefined) return given;
    return nextVatAmount(
      {
        mode: cur.vatMode,
        vat: cur.vatAmount == null ? null : Number(cur.vatAmount),
        supply: Number(cur.baseAmount ?? 0),
      },
      next,
    );
  }

  // ── 견적 탭 저장(공개) — 계약이 있으면 수정 권한·금액 승인·수정 이력을 거친다 ──

  saveBasic(estimateId: string, dto: SaveBasicDto, principal?: AuthPrincipal) {
    return this.tracked(estimateId, principal, { op: 'basic', body: dto }, () =>
      this.applyBasic(estimateId, dto, principal),
    );
  }
  /** 메모 — 고객 계약서 왼쪽 칸에 나오므로 계약 뒤에는 다른 칸처럼 수정 이력을 남긴다 */
  saveMemo(estimateId: string, dto: SaveMemoDto, principal?: AuthPrincipal) {
    return this.tracked(estimateId, principal, { op: 'memo', body: dto }, async () => {
      await this.findOne(estimateId, principal); // 조직 범위
      return this.prisma.estimate.update({
        where: { id: estimateId },
        data: { memo: dto.memo.trim() || null },
        select: { id: true, memo: true },
      });
    });
  }
  saveItems(estimateId: string, dto: SaveItemsDto, principal?: AuthPrincipal) {
    return this.tracked(estimateId, principal, { op: 'items', body: dto }, () =>
      this.applyItems(estimateId, dto, principal),
    );
  }
  saveOptions(estimateId: string, dto: SaveOptionsDto, principal?: AuthPrincipal) {
    return this.tracked(estimateId, principal, { op: 'options', body: dto }, () =>
      this.applyOptions(estimateId, dto, principal),
    );
  }
  updateConditions(estimateId: string, dto: UpdateConditionsDto, principal?: AuthPrincipal) {
    return this.tracked(estimateId, principal, { op: 'conditions', body: dto }, () =>
      this.applyConditions(estimateId, dto, principal),
    );
  }
  updateAmounts(estimateId: string, dto: UpdateAmountsDto, principal?: AuthPrincipal) {
    return this.tracked(estimateId, principal, { op: 'amounts', body: dto }, () =>
      this.applyAmounts(estimateId, dto, principal),
    );
  }

  /** 이 견적의 계약(취소된 계약은 없는 것으로) */
  private contractOf(estimateId: string) {
    return this.prisma.contract.findFirst({
      where: { estimateId, status: { not: 'CANCELED' } },
      select: {
        id: true,
        contractNo: true,
        status: true,
        customer: { select: { name: true } },
        lead: { select: { ownerEmpId: true, customerName: true } },
        estimate: { select: { estimatorEmpId: true } },
      },
    });
  }

  /**
   * 계약이 있는 견적 고치기 — 담당자(접수 담당·견적 작성자) 또는 최고 관리자만.
   * 금액(이사비용·옵션·부가세·계약금·잔금)이 바뀌면 담당자는 바로 고치지 못하고 결재(승인 요청)를 올린다
   * — 승인되면 그때 반영된다. 최고 관리자는 바로 고친다. 고칠 때마다 수정 이력(이전 → 새 값 + 그때 계약서)을 남긴다.
   */
  private async tracked<T>(
    estimateId: string,
    principal: AuthPrincipal | undefined,
    op: ContractOp,
    apply: () => Promise<T>,
  ): Promise<T | PriceRequested> {
    const contract = await this.contractOf(estimateId);
    if (!contract) return apply();
    await this.findOne(estimateId, principal); // 조직 범위
    const admin = !principal || principal.permissions.includes(PERMISSION_WILDCARD);
    const owner =
      !!principal?.employeeId &&
      (contract.lead.ownerEmpId === principal.employeeId ||
        contract.estimate.estimatorEmpId === principal.employeeId);
    if (!admin && !owner)
      throw new ForbiddenException(
        '계약서는 담당자나 최고 관리자만 고칠 수 있습니다(계약이 만들어진 뒤에는 담당자에게 요청해 주세요).',
      );
    const render = () => this.document(estimateId);
    const before = await this.revisions.facts(estimateId);

    // 고객이 서명한 계약 — 금액(이사비용·옵션 선택·옵션 금액·부가세·계약금·잔금)은 누구도 바꾸지 못한다.
    // 금액이 아닌 값(주소·날짜·물품·평수·작업조건·옵션 날짜·메모 등)은 그대로 고칠 수 있다(수정 이력은 남는다).
    if (contract.status === 'SIGNED') {
      const predicted = await this.predictPrice(estimateId, op, before);
      if (predicted && this.revisions.diff(before, predicted).some((c) => c.price)) {
        throw new ConflictException(
          '고객이 서명한 계약이라 금액은 바꿀 수 없습니다. 금액 외의 내용은 고칠 수 있습니다.',
        );
      }
    }
    await this.revisions.ensureBase(contract.id, render);

    if (!admin) {
      const predicted = await this.predictPrice(estimateId, op, before);
      const priceChanges = predicted
        ? this.revisions.diff(before, predicted).filter((c) => c.price)
        : [];
      if (priceChanges.length) {
        return this.requestPriceChange(contract, estimateId, op, principal!, before, predicted!);
      }
    }
    const result = await apply();
    const changes = this.revisions.diff(before, await this.revisions.facts(estimateId));
    if (changes.length) {
      await this.revisions.record({
        contractId: contract.id,
        kind: 'EDIT',
        changes,
        html: await render(),
        byEmpId: principal?.employeeId ?? null,
      });
    }
    return result;
  }

  /**
   * 금액을 바꾸는 저장이면 저장 뒤의 값을 미리 계산한다(금액 칸만 바뀐 값으로) — 아니면 null.
   * 총액 규칙은 recomputeAmounts와 같다: 이사비용 + 옵션 합계(+ 부가세 '포함'일 때).
   */
  private async predictPrice(
    estimateId: string,
    op: ContractOp,
    before: Record<string, string>,
  ): Promise<Record<string, string> | null> {
    if (op.op !== 'amounts' && op.op !== 'options') return null;
    const cur = await this.prisma.estimate.findUnique({
      where: { id: estimateId },
      select: {
        moveAmount: true,
        vatMode: true,
        vatAmount: true,
        baseAmount: true,
        depositAmount: true,
        balanceAmount: true,
        addons: { select: { name: true, variant: true, amount: true } },
      },
    });
    if (!cur) return null;
    const won = (v: number | null | undefined) =>
      v == null ? '-' : `${Number(v).toLocaleString('ko-KR')}원`;
    const num = (v: Prisma.Decimal | null) => (v == null ? null : Number(v));
    let move = num(cur.moveAmount);
    let vatMode = cur.vatMode;
    let deposit = num(cur.depositAmount);
    let balance = num(cur.balanceAmount);
    let addons = cur.addons.map((a) => ({
      label: `옵션 · ${a.name}${a.variant ? `(${a.variant})` : ''}`,
      amount: Number(a.amount),
    }));
    if (op.op === 'amounts') {
      const d = op.body as UpdateAmountsDto;
      if (d.moveAmount !== undefined) move = d.moveAmount;
      if (d.vatMode !== undefined) vatMode = d.vatMode;
      if (d.depositAmount !== undefined) deposit = d.depositAmount;
      if (d.balanceAmount !== undefined) balance = d.balanceAmount;
    } else {
      const d = op.body as SaveOptionsDto;
      const defs = await this.prisma.addonService.findMany({
        where: { id: { in: d.options.map((o) => o.addonServiceId) } },
        select: { id: true, name: true },
      });
      const nameOf = new Map(defs.map((x) => [x.id, x.name]));
      addons = d.options.map((o) => ({
        label: `옵션 · ${nameOf.get(o.addonServiceId) ?? '옵션'}${o.variant ? `(${o.variant})` : ''}`,
        amount: Number(o.amount ?? 0),
      }));
    }
    const supply = (move ?? 0) + addons.reduce((t, a) => t + a.amount, 0);
    const vat = this.vatOf(
      cur,
      { mode: vatMode, supply },
      op.op === 'amounts' ? (op.body as UpdateAmountsDto).vatAmount : undefined,
    );
    const total = supply + (vat ?? 0);
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(before)) if (!k.startsWith('옵션 · ')) out[k] = v;
    for (const a of addons) out[a.label] = won(a.amount);
    out['이사비용'] = won(move);
    out['부가세'] = vatMode === 'INCLUDED' ? `포함 ${won(vat)}` : '불포함';
    out['총액'] = won(total);
    out['계약금'] = won(deposit);
    out['잔금'] = won(balance);
    return out;
  }

  /** 담당자의 금액 변경 — 바로 고치지 않고 결재(계약 금액 변경)를 올린다 */
  private async requestPriceChange(
    contract: {
      id: string;
      contractNo: string;
      customer: { name: string } | null;
      lead: { customerName: string | null } | null;
    },
    estimateId: string,
    op: ContractOp,
    principal: AuthPrincipal,
    before: Record<string, string>,
    predicted: Record<string, string>,
  ): Promise<PriceRequested> {
    if (!principal.employeeId)
      throw new ForbiddenException('직원과 연결된 계정만 금액 변경 승인을 요청할 수 있습니다.');
    const pending = await this.revisions.pendingPriceRequest(contract.id);
    if (pending)
      throw new ConflictException(
        `이미 결재 중인 금액 변경 요청이 있습니다(${pending.docNo}). 결재가 끝난 뒤 다시 요청해 주세요.`,
      );
    const changes = this.revisions.diff(before, predicted);
    const name = docName(contract) ?? '';
    const doc = await this.prisma.$transaction((tx) =>
      this.approvals.submit(tx, {
        docType: 'CONTRACT_PRICE',
        title: `계약 금액 변경 — ${contract.contractNo}${name ? ` ${name}` : ''}`,
        content: changes.map((c) => `${c.label}: ${c.from} → ${c.to}`).join('\n'),
        payload: {
          estimateId,
          contractId: contract.id,
          contractNo: contract.contractNo,
          customerName: name,
          op: op.op,
          body: op.body as unknown as Record<string, unknown>,
          changes: changes as unknown as Record<string, unknown>[],
        },
        requesterEmpId: principal.employeeId!,
      }),
    );
    await this.revisions.record({
      contractId: contract.id,
      kind: 'PRICE_REQUEST',
      changes,
      summary: `금액 변경 승인 요청(${doc.docNo})`,
      byEmpId: principal.employeeId,
      approvalDocId: doc.id,
    });
    return {
      approvalRequested: true,
      approvalDocId: doc.id,
      docNo: doc.docNo,
      message: `금액 변경은 승인이 필요해 결재(${doc.docNo})를 올렸습니다. 승인되면 계약서에 반영됩니다.`,
    };
  }

  /** 결재가 끝난 금액 변경 반영 — 승인이면 고치고 이력(승인), 반려·취소면 이력만 */
  onModuleInit() {
    const done =
      (kind: 'PRICE_REJECTED' | 'PRICE_CANCELED', label: string) =>
      async (
        _tx: Prisma.TransactionClient,
        doc: { id: string; payload: unknown; requesterEmpId: string },
      ) => {
        const p = doc.payload as PricePayload;
        await this.revisions.record({
          contractId: p.contractId,
          kind,
          changes: p.changes,
          summary: label,
          byEmpId: doc.requesterEmpId,
          approvalDocId: doc.id,
        });
      };
    this.approvals.registerHandler('CONTRACT_PRICE', {
      onApproved: async (_tx, doc) => {
        const p = doc.payload as PricePayload;
        const before = await this.revisions.facts(p.estimateId);
        if (p.op === 'amounts') await this.applyAmounts(p.estimateId, p.body as UpdateAmountsDto);
        else if (p.op === 'options')
          await this.applyOptions(p.estimateId, p.body as SaveOptionsDto);
        await this.revisions.record({
          contractId: p.contractId,
          kind: 'PRICE_APPROVED',
          changes: this.revisions.diff(before, await this.revisions.facts(p.estimateId)),
          summary: '금액 변경 승인 — 반영',
          html: await this.document(p.estimateId),
          byEmpId: doc.requesterEmpId,
          approvalDocId: doc.id,
        });
      },
      onRejected: done('PRICE_REJECTED', '금액 변경 반려'),
      onCanceled: done('PRICE_CANCELED', '금액 변경 요청 취소'),
    });
  }

  /** 계약서 수정 이력(최근 것부터) */
  async revisionList(estimateId: string, principal?: AuthPrincipal) {
    await this.findOne(estimateId, principal);
    const contract = await this.contractOf(estimateId);
    if (!contract) return { contractId: null, revisions: [] };
    return { contractId: contract.id, revisions: await this.revisions.list(contract.id) };
  }

  /** 그 이력 때의 계약서 문서 */
  async revisionDocument(estimateId: string, revisionId: string, principal?: AuthPrincipal) {
    await this.findOne(estimateId, principal);
    const contract = await this.contractOf(estimateId);
    if (!contract) throw new NotFoundException('계약이 없습니다.');
    return this.revisions.document(contract.id, revisionId);
  }

  /** 기업이전 견적(EstimateCorpService)도 같은 잠금 규칙을 쓴다 */
  /**
   * 기업이전 화면 저장용 — allowSigned면 서명 뒤에도 꺼낸다(기본정보·물품정보처럼 금액이 아닌 저장).
   * 산출내역서(금액)는 서명 뒤 금액이 그대로인지 corp 서비스가 따로 확인한다.
   */
  findWritableForCorp(estimateId: string, principal?: AuthPrincipal, allowSigned = false) {
    return allowSigned
      ? this.findOne(estimateId, principal)
      : this.findWritable(estimateId, principal);
  }

  /** 고객이 서명한 계약이 있는 견적인지 */
  async isSigned(estimateId: string) {
    const c = await this.prisma.contract.findUnique({
      where: { estimateId },
      select: { status: true },
    });
    return c?.status === 'SIGNED';
  }

  /** 기업이전 산출내역서 저장 뒤 총액을 같은 규칙으로 다시 낸다 */
  recomputeAmountsFor(estimateId: string) {
    return this.recomputeAmounts(estimateId);
  }

  /** 고쳐도 되는 견적만 꺼낸다 — 조직 범위 확인 + 서명된 계약 잠금. 견적을 바꾸는 곳은 모두 이걸 쓴다. */
  private async findWritable(estimateId: string, principal?: AuthPrincipal) {
    const estimate = await this.findOne(estimateId, principal);
    await this.assertNotSigned(estimateId);
    return estimate;
  }

  /**
   * 고객이 전자서명한 견적은 내용(금액·상품·물품·주소·작업조건)을 바꾸지 않는다 —
   * 고객이 보는 계약서 화면이 서명 뒤에 달라지기 때문. 바꿔야 하면 계약을 취소하고 다시 보내야 한다.
   */
  private async assertNotSigned(estimateId: string) {
    const c = await this.prisma.contract.findUnique({
      where: { estimateId },
      select: { status: true },
    });
    if (c?.status === 'SIGNED') {
      throw new ConflictException(
        '고객이 이미 서명한 견적이라 바꿀 수 없습니다(서명한 계약서와 달라집니다). 바꾸려면 계약을 취소하고 다시 보내세요.',
      );
    }
  }

  /**
   * 총액 재계산 = 이사비용 + 옵션합계 (+ 부가세는 '포함' 표기일 때만 더한다).
   * 부가세 불포함은 "총액에 세금이 안 들어간다"는 뜻이라 총액을 건드리지 않는다.
   */
  private async recomputeAmounts(estimateId: string, keepVat = false) {
    const estimate = await this.prisma.estimate.findUnique({
      where: { id: estimateId },
      select: { moveAmount: true, vatMode: true, vatAmount: true, baseAmount: true },
    });
    if (!estimate) return null;
    const agg = await this.prisma.estimateAddon.aggregate({
      where: { estimateId },
      _sum: { amount: true },
    });
    const addonTotal = Number(agg._sum.amount ?? 0);
    const move = Number(estimate.moveAmount ?? 0);
    const supply = move + addonTotal;
    // 옵션이 바뀌면 부가세도 따라 바뀐다. 금액 저장은 부가세를 이미 정했으니 그대로 둔다(keepVat)
    const vat = keepVat
      ? estimate.vatAmount == null
        ? null
        : Number(estimate.vatAmount)
      : this.vatOf(estimate, { mode: estimate.vatMode, supply });
    return this.prisma.estimate.update({
      where: { id: estimateId },
      data: {
        vatAmount: vat,
        baseAmount: supply,
        totalAmount: supply + (vat ?? 0),
      },
    });
  }

  /** 견적 전체물량 = 처리방법의 물량 칸(이사·경유·폐기) 합. '물량 제외' 처리방법은 뺀다. */
  private async recomputeTotalCbm(estimateId: string) {
    const [lines, buckets] = await Promise.all([
      this.prisma.estimateLine.findMany({
        where: { estimateId },
        select: { cbm: true, handling: true },
      }),
      this.moveCatalog.bucketMap(),
    ]);
    await this.prisma.estimate.update({
      where: { id: estimateId },
      data: {
        // 톤은 물품에서 계산하지 않는다(합계에서 직접 적은 값 그대로)
        totalCbm: summarizeVolume(lines, { buckets, unit: 'CBM' }).total,
      },
    });
  }

  /** 견적서 문서를 데이터에서 즉석 HTML로 생성(무저장, 설계노트 E-0). 브라우저에서 인쇄→PDF. */
  /** 계약서·견적서(A4 2쪽, 종이 양식 그대로) — 렌더는 estimate-document.ts */
  async document(id: string, principal?: AuthPrincipal): Promise<string> {
    await this.findOne(id, principal); // 조직 스코프 검증
    const e = await this.prisma.estimate.findUnique({
      where: { id },
      include: {
        zones: { orderBy: { sortOrder: 'asc' } },
        lines: true,
        addons: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
        contract: {
          select: {
            contractNo: true,
            legacyNo: true,
            contractDate: true,
            sentAt: true,
            signedAt: true,
            signatureImage: true,
            signerName: true,
            esignRef: true,
          },
        },
        lead: { select: { attributes: true } },
      },
    });
    if (!e) throw new NotFoundException(`견적을 찾을 수 없습니다: ${id}`);
    // 옛 CS에서 옮긴 계약 — 새 시스템에서 다시 보내거나 서명받지 않았으면 옛 자료로 그린다
    const old = e.contract;
    if (old?.legacyNo && !old.sentAt && !old.signatureImage) {
      const meta = await this.buildMeta(id);
      const legacy = (e.lead.attributes as { legacy?: LegacyAttributes } | null)?.legacy;
      return renderLegacyContractDocument({
        contractNo: old.contractNo,
        legacyNo: old.legacyNo,
        contractDate: old.contractDate?.toISOString().slice(0, 10) ?? null,
        customerName: meta.customerName,
        customerPhone: meta.customerPhone,
        orgUnitName: meta.orgUnitName,
        fromAddr: e.fromAddr,
        fromAddrDetail: e.fromAddrDetail,
        toAddr: e.toAddr,
        toAddrDetail: e.toAddrDetail,
        receivedDate: meta.receivedDate,
        consultDate: meta.consultDate,
        workDate: meta.workDate,
        totalAmount: Number(e.totalAmount ?? 0),
        depositAmount: Number(e.depositAmount ?? 0),
        balanceAmount: Number(e.balanceAmount ?? 0),
        info: legacy?.contracts?.[old.legacyNo] ?? {},
      });
    }
    // 기업이전 상품 — 옛 '기업이전 견적서' 묶음(견적서·물품내역서·산출내역서)
    const form = await this.prisma.product.findUnique({
      where: { id: e.productId },
      select: { estimateForm: true },
    });
    if (form?.estimateForm === 'B2B') return this.corpDocument(e);
    const [meta, catalog, handlings] = await Promise.all([
      this.buildMeta(id),
      this.prisma.addonService.findMany({
        where: {
          OR: [{ isActive: true }, { id: { in: e.addons.flatMap((a) => a.addonServiceId ?? []) } }],
        },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        select: { id: true, name: true, groupCode: true, kind: true, variants: true },
      }),
      this.prisma.handlingMethod.findMany({ select: { code: true, name: true, bucket: true } }),
    ]);
    return renderEstimateDocument({
      ...e,
      contractNo: e.contract?.contractNo ?? null,
      signedAt: e.contract?.signedAt ?? null,
      signatureImage: e.contract?.signatureImage ?? null,
      signerName: e.contract?.signerName ?? null,
      paperSigned: e.contract?.esignRef === PAPER_REF,
      meta,
      catalog: catalog.map((c) => ({
        ...c,
        variants: (c.variants as { value: string; label: string }[] | null) ?? null,
      })),
      handlings,
    });
  }

  /** 기업이전 문서 — 보기·고객 서명 링크·계약 변경 기록이 모두 이 HTML을 쓴다 */
  private async corpDocument(e: {
    id: string;
    estimateNo: string;
    vatMode: string;
    contract: {
      contractNo: string | null;
      signedAt: Date | null;
      signatureImage: string | null;
      signerName: string | null;
      esignRef: string | null;
    } | null;
  }): Promise<string> {
    const [basic, spaces, sheets, handlings] = await Promise.all([
      this.prisma.estimateB2b.findUnique({ where: { estimateId: e.id } }),
      this.prisma.estimateB2bSpace.findMany({
        where: { estimateId: e.id },
        orderBy: [{ sheetNo: 'asc' }, { sortOrder: 'asc' }],
        include: { items: { orderBy: { sortOrder: 'asc' } } },
      }),
      this.prisma.estimateB2bCostSheet.findMany({
        where: { estimateId: e.id },
        orderBy: { sheetNo: 'asc' },
        include: { rows: { orderBy: { sortOrder: 'asc' } } },
      }),
      this.prisma.handlingMethod.findMany({ select: { code: true, name: true, bucket: true } }),
    ]);
    return renderCorpDocument({
      estimateNo: e.estimateNo,
      contractNo: e.contract?.contractNo ?? null,
      vatMode: e.vatMode,
      signedAt: e.contract?.signedAt ?? null,
      signatureImage: e.contract?.signatureImage ?? null,
      signerName: e.contract?.signerName ?? null,
      paperSigned: e.contract?.esignRef === PAPER_REF,
      basic,
      spaces,
      sheets,
      handlings,
    });
  }

  private mapError(e: unknown): Error {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      if (e.code === 'P2002') return new ConflictException('견적번호 충돌 — 다시 시도하세요.');
      if (e.code === 'P2003')
        return new BadRequestException('참조 대상(리드/고객/조직/상품/품목)이 존재하지 않습니다.');
    }
    return e as Error;
  }
}
