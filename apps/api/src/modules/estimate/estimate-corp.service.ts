import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  B2B_COST_SECTIONS,
  B2B_SECTION_ROWS,
  b2bSheetTotals,
  type AuthPrincipal,
} from '@tongin/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { EventBusService } from '../../events/event-bus.service';
import { EstimateService } from './estimate.service';
import { SaveCorpBasicDto, SaveCorpCostDto, SaveCorpItemsDto } from './dto/estimate-corp.dto';
import { docName } from '../../common/lead-name';

/** 견적서 '발신' 칸 기본값 — 지점 견적이어도 계약 주체는 본사 법인 */
const HQ_COMPANY = '(주)통인익스프레스';

const day = (d?: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const toDate = (s?: string | null) => (s ? new Date(s) : null);
const blank = (s?: string | null) => (s?.trim() ? s.trim() : null);

/**
 * 기업이전 견적 — 옛 전자계약시스템 '기업이전 견적서'와 같은 3단계(기본정보·물품정보·산출내역서).
 * 상품의 견적 틀(product.estimate_form)이 B2B인 견적만 쓴다.
 * 견적 금액(이사비용) = 산출내역서 장마다의 견적가 합 → 견적 총액은 기존 규칙(옵션·부가세)대로 다시 낸다.
 */
type MoneySheet = {
  overheadRate: Num;
  adminRate: Num;
  profitRate: Num;
  quotedOverride?: Num | null;
  rows: { section: string; qty: Num; unitPrice: Num }[];
};
type Num = number | string | { toString(): string };

/** 산출내역서의 금액에 닿는 값만 모은 글자 — 서명 뒤 금액이 그대로인지 견줄 때. 빈 줄(수량·단가 0)은 뺀다 */
function moneyKey(sheets: MoneySheet[]): string {
  const f = (v: Num | null | undefined) => (v == null ? '' : String(Number(v)));
  return JSON.stringify(
    sheets.map((s) => [
      f(s.overheadRate),
      f(s.adminRate),
      f(s.profitRate),
      f(s.quotedOverride),
      s.rows
        .filter((r) => Number(r.qty) || Number(r.unitPrice))
        .map((r) => [r.section, f(r.qty), f(r.unitPrice)]),
    ]),
  );
}

@Injectable()
export class EstimateCorpService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
    private readonly estimates: EstimateService,
  ) {}

  /** 화면에 필요한 사전(공간 종류·물품·산출내역서 기본 줄·처리방법) */
  async catalog() {
    const [spaces, items, presets, handlings] = await Promise.all([
      this.prisma.b2bSpace.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.b2bItem.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.b2bCostPreset.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.handlingMethod.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
        select: { code: true, name: true },
      }),
    ]);
    const categories = [...new Set(items.map((i) => i.category))];
    return {
      spaces: spaces.map((s) => ({ code: s.code, name: s.name, nameEng: s.nameEng })),
      categories,
      items: items.map((i) => ({
        id: i.id,
        category: i.category,
        name: i.name,
        unitCbm: Number(i.unitCbm),
      })),
      presets: presets.map((p) => ({
        section: p.section,
        name: p.name,
        spec: p.spec,
        unit: p.unit,
      })),
      handlings,
      sectionRows: B2B_SECTION_ROWS,
    };
  }

  /** 견적 하나의 기업이전 내용 전체. 아직 저장 전이면 접수·고객·견적사원에서 채운 기본값을 준다. */
  async get(estimateId: string, principal?: AuthPrincipal) {
    const estimate = await this.estimates.findOne(estimateId, principal);
    const [b2b, spaces, sheets, presets, ctx] = await Promise.all([
      this.prisma.estimateB2b.findUnique({ where: { estimateId } }),
      this.prisma.estimateB2bSpace.findMany({
        where: { estimateId },
        orderBy: [{ sheetNo: 'asc' }, { sortOrder: 'asc' }],
        include: { items: { orderBy: { sortOrder: 'asc' } } },
      }),
      this.prisma.estimateB2bCostSheet.findMany({
        where: { estimateId },
        orderBy: { sheetNo: 'asc' },
        include: { rows: { orderBy: { sortOrder: 'asc' } } },
      }),
      this.prisma.b2bCostPreset.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.estimate.findUnique({
        where: { id: estimateId },
        select: {
          customer: { select: { name: true, phonePrimary: true } },
          estimator: { select: { name: true, phone: true, email: true } },
          lead: {
            select: { moveDate: true, customerName: true, partner: { select: { name: true } } },
          },
        },
      }),
    ]);

    const basic = b2b
      ? {
          clientCompany: b2b.clientCompany,
          clientContact: b2b.clientContact,
          clientPhone: b2b.clientPhone,
          clientEmail: b2b.clientEmail,
          hqCompany: b2b.hqCompany,
          hqContact: b2b.hqContact,
          hqPhone: b2b.hqPhone,
          hqEmail: b2b.hqEmail,
          title: b2b.title,
          employeeCount: b2b.employeeCount,
          workDate1: day(b2b.workDate1),
          workDate2: day(b2b.workDate2),
          quoteDate: day(b2b.quoteDate),
          conditions: b2b.conditions,
          addresses: b2b.addresses as unknown[],
          workDetail1: b2b.workDetail1,
          workDetail2: b2b.workDetail2,
        }
      : {
          clientCompany: ctx?.lead?.partner?.name ?? (ctx && docName(ctx)),
          clientContact: ctx && docName(ctx),
          clientPhone: ctx?.customer?.phonePrimary ?? null,
          clientEmail: null,
          hqCompany: HQ_COMPANY,
          hqContact: ctx?.estimator?.name ?? null,
          hqPhone: ctx?.estimator?.phone ?? null,
          hqEmail: ctx?.estimator?.email ?? null,
          title: null,
          employeeCount: null,
          workDate1: day(ctx?.lead?.moveDate),
          workDate2: null,
          quoteDate: new Date().toISOString().slice(0, 10),
          conditions: null,
          addresses: [
            {
              from: {
                zipcode: estimate.fromZipcode,
                addr: estimate.fromAddr,
                addrDetail: estimate.fromAddrDetail,
              },
              to: {
                zipcode: estimate.toZipcode,
                addr: estimate.toAddr,
                addrDetail: estimate.toAddrDetail,
              },
            },
          ],
          workDetail1: null,
          workDetail2: null,
        };

    const sheetList = sheets.length
      ? sheets.map((s) => ({
          itemName: s.itemName,
          workType: s.workType,
          workContent: s.workContent,
          note: s.note,
          overheadRate: Number(s.overheadRate),
          adminRate: Number(s.adminRate),
          profitRate: Number(s.profitRate),
          quotedOverride: s.quotedOverride === null ? null : Number(s.quotedOverride),
          rows: s.rows.map((r) => ({
            section: r.section,
            name: r.name,
            spec: r.spec,
            qty: Number(r.qty),
            unit: r.unit,
            unitPrice: Number(r.unitPrice),
            note: r.note,
          })),
        }))
      : [this.blankSheet(presets)];

    return {
      saved: { basic: !!b2b, items: spaces.length > 0, cost: sheets.length > 0 },
      basic,
      spaces: spaces.map((s) => ({
        sheetNo: s.sheetNo,
        spaceCode: s.spaceCode,
        name: s.name,
        items: s.items.map((i) => ({
          b2bItemId: i.b2bItemId,
          category: i.category,
          name: i.name,
          unitCbm: Number(i.unitCbm),
          qty: i.qty,
          handling: i.handling,
        })),
      })),
      sheets: sheetList.map((s) => ({ ...s, totals: b2bSheetTotals(s) })),
    };
  }

  /** 새 산출내역서 한 장 — 섹션마다 정해진 줄 수, 기본 줄(포장용 박스·차량 …)은 이름·규격·단위를 채워 둔다 */
  private blankSheet(
    presets: { section: string; name: string; spec: string | null; unit: string | null }[],
  ) {
    const rows = B2B_COST_SECTIONS.flatMap((section) => {
      const pre = presets.filter((p) => p.section === section);
      return Array.from({ length: Math.max(B2B_SECTION_ROWS[section], pre.length) }, (_, i) => ({
        section,
        name: pre[i]?.name ?? null,
        spec: pre[i]?.spec ?? null,
        qty: 0,
        unit: pre[i]?.unit ?? null,
        unitPrice: 0,
        note: null,
      }));
    });
    return {
      itemName: null,
      workType: null,
      workContent: null,
      note: null,
      overheadRate: 0.05,
      adminRate: 0.1,
      profitRate: 0.1,
      quotedOverride: null,
      rows,
    };
  }

  /**
   * 기업이전 틀의 견적인지 + 고쳐도 되는지(범위). 고객 서명 뒤에도 고칠 수 있다 —
   * 다만 산출내역서의 금액(수량·단가·비율·견적가)은 서명 뒤 바꾸지 못한다(saveCost에서 확인).
   */
  private async writable(estimateId: string, principal?: AuthPrincipal) {
    const estimate = await this.estimates.findWritableForCorp(estimateId, principal, true);
    const product = await this.prisma.product.findUnique({
      where: { id: estimate.productId },
      select: { estimateForm: true },
    });
    if (product?.estimateForm !== 'B2B')
      throw new BadRequestException('기업이전 상품의 견적만 이 화면에서 고칠 수 있습니다.');
    return estimate;
  }

  async saveBasic(estimateId: string, dto: SaveCorpBasicDto, principal?: AuthPrincipal) {
    const estimate = await this.writable(estimateId, principal);
    const data = {
      clientCompany: blank(dto.clientCompany),
      clientContact: blank(dto.clientContact),
      clientPhone: blank(dto.clientPhone),
      clientEmail: blank(dto.clientEmail),
      hqCompany: blank(dto.hqCompany),
      hqContact: blank(dto.hqContact),
      hqPhone: blank(dto.hqPhone),
      hqEmail: blank(dto.hqEmail),
      title: blank(dto.title),
      employeeCount: dto.employeeCount ?? null,
      workDate1: toDate(dto.workDate1),
      workDate2: toDate(dto.workDate2),
      quoteDate: toDate(dto.quoteDate),
      conditions: blank(dto.conditions),
      workDetail1: blank(dto.workDetail1),
      workDetail2: blank(dto.workDetail2),
      addresses: dto.addresses as unknown as Prisma.InputJsonValue,
    };
    const first = dto.addresses[0];
    await this.prisma.$transaction([
      this.prisma.estimateB2b.upsert({
        where: { estimateId },
        update: data,
        create: { estimateId, ...data },
      }),
      // 첫 주소 쌍·첫 작업날짜는 견적·접수 본문에도 둔다(목록·달력·배정이 그 값을 본다)
      this.prisma.estimate.update({
        where: { id: estimateId },
        data: {
          fromZipcode: blank(first?.from.zipcode),
          fromAddr: blank(first?.from.addr),
          fromAddrDetail: blank(first?.from.addrDetail),
          toZipcode: blank(first?.to.zipcode),
          toAddr: blank(first?.to.addr),
          toAddrDetail: blank(first?.to.addrDetail),
        },
      }),
      this.prisma.lead.update({
        where: { id: estimate.leadId },
        data: {
          moveDate: toDate(dto.workDate1),
          fromZipcode: blank(first?.from.zipcode),
          fromAddr: blank(first?.from.addr),
          fromAddrDetail: blank(first?.from.addrDetail),
          toZipcode: blank(first?.to.zipcode),
          toAddr: blank(first?.to.addr),
          toAddrDetail: blank(first?.to.addrDetail),
        },
      }),
    ]);
    await this.record(estimateId, estimate.estimateNo, 'basic');
    return this.get(estimateId, principal);
  }

  async saveItems(estimateId: string, dto: SaveCorpItemsDto, principal?: AuthPrincipal) {
    const estimate = await this.writable(estimateId, principal);
    const spaces = [...dto.spaces].sort((a, b) => a.sheetNo - b.sheetNo);
    await this.prisma.$transaction(async (tx) => {
      await tx.estimateB2bSpace.deleteMany({ where: { estimateId } });
      for (const [si, s] of spaces.entries()) {
        await tx.estimateB2bSpace.create({
          data: {
            estimateId,
            sheetNo: s.sheetNo,
            spaceCode: s.spaceCode ?? null,
            name: s.name.trim() || '-',
            sortOrder: si,
            items: {
              create: s.items.map((i, ii) => ({
                estimateId,
                b2bItemId: i.b2bItemId ?? null,
                category: i.category,
                name: i.name.trim() || '-',
                unitCbm: i.unitCbm,
                qty: i.qty,
                handling: i.handling,
                sortOrder: ii,
              })),
            },
          },
        });
      }
      // 견적 전체 물량(CBM) = 공간 물품 부피 합 — 목록·배차가 보는 값
      const totalCbm = spaces.reduce(
        (sum, s) => sum + s.items.reduce((a, i) => a + i.unitCbm * i.qty, 0),
        0,
      );
      await tx.estimate.update({
        where: { id: estimateId },
        data: { totalCbm: Math.round(totalCbm * 100) / 100 },
      });
    });
    await this.record(estimateId, estimate.estimateNo, 'items');
    return this.get(estimateId, principal);
  }

  async saveCost(estimateId: string, dto: SaveCorpCostDto, principal?: AuthPrincipal) {
    const estimate = await this.writable(estimateId, principal);
    if (!dto.sheets.length) throw new BadRequestException('산출내역서는 한 장 이상 있어야 합니다.');
    if (await this.estimates.isSigned(estimateId)) {
      const before = await this.prisma.estimateB2bCostSheet.findMany({
        where: { estimateId },
        orderBy: { sheetNo: 'asc' },
        include: { rows: { orderBy: { sortOrder: 'asc' } } },
      });
      if (moneyKey(before) !== moneyKey(dto.sheets))
        throw new ConflictException(
          '고객이 서명한 계약이라 산출내역서 금액(수량·단가·비율·견적가)은 바꿀 수 없습니다. 품명·내용·비고 등은 고칠 수 있습니다.',
        );
    }
    const quoted = dto.sheets.reduce((sum, s) => sum + b2bSheetTotals(s).quoted, 0);
    await this.prisma.$transaction(async (tx) => {
      await tx.estimateB2bCostSheet.deleteMany({ where: { estimateId } });
      for (const [si, s] of dto.sheets.entries()) {
        await tx.estimateB2bCostSheet.create({
          data: {
            estimateId,
            sheetNo: si + 1,
            itemName: blank(s.itemName),
            workType: blank(s.workType),
            workContent: blank(s.workContent),
            note: blank(s.note),
            overheadRate: s.overheadRate,
            adminRate: s.adminRate,
            profitRate: s.profitRate,
            quotedOverride: s.quotedOverride ?? null,
            rows: {
              create: s.rows.map((r, ri) => ({
                section: r.section,
                sortOrder: ri,
                name: blank(r.name),
                spec: blank(r.spec),
                qty: r.qty,
                unit: blank(r.unit),
                unitPrice: r.unitPrice,
                note: blank(r.note),
              })),
            },
          },
        });
      }
      await tx.estimate.update({ where: { id: estimateId }, data: { moveAmount: quoted } });
    });
    await this.estimates.recomputeAmountsFor(estimateId);
    await this.record(estimateId, estimate.estimateNo, 'cost');
    return this.get(estimateId, principal);
  }

  private record(estimateId: string, estimateNo: string | null, tab: string) {
    return this.eventBus.record({
      aggregateType: 'estimate',
      aggregateId: estimateId,
      eventType: 'estimate.corp_saved',
      payload: { estimateNo, tab },
    });
  }
}
