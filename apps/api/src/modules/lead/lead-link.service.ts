import { BadRequestException, GoneException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { AuthPrincipal } from '@tongin/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { EventBusService } from '../../events/event-bus.service';
import { StubNotificationProvider } from '../../notifications/notification.provider';
import { GeoService } from '../geo/geo.service';
import { LeadService } from './lead.service';
import { leadName } from '../../common/lead-name';

const WEB_APP_URL = (process.env.WEB_APP_URL ?? 'http://localhost:3002').replace(/\/$/, '');
const CALL_CENTER = '1899-0123';
/** 링크 유효 기간 */
const LINK_DAYS = 30;
/** 고객이 고칠 수 있는 진행상태 — 계약 전까지 */
const EDITABLE = ['RECEIVED', 'CONSULT_TOSS', 'QUOTED'];
const kstToday = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
const ymd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
/** 고객이 남긴 말은 요청사항에 이 머리로 붙인다 */
const NOTE_PREFIX = '[고객 남김]';

export interface PublicLeadEdit {
  moveDate?: string;
  fromZipcode?: string;
  fromAddr?: string;
  fromAddrDetail?: string;
  fromSido?: string;
  fromSigungu?: string;
  fromDong?: string;
  toZipcode?: string;
  toAddr?: string;
  toAddrDetail?: string;
  toSido?: string;
  toSigungu?: string;
  note?: string;
}

/**
 * 접수결과 링크 문자 — 상담원이 접수 상세에서 보내면 고객이 링크(/r/:token)에서
 * 접수 내용(이사일·출발·도착 주소)을 확인하고 직접 고친다. 사이트 직접 접수처럼 주소가 불분명할 때 쓴다.
 * 계약 전까지만 고칠 수 있고, 고친 내용은 이력(lead.customer_edited)에 전·후로 남긴다.
 */
@Injectable()
export class LeadLinkService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly leads: LeadService,
    private readonly sms: StubNotificationProvider,
    private readonly geo: GeoService,
    private readonly eventBus: EventBusService,
  ) {}

  private async load(leadId: string, principal?: AuthPrincipal) {
    await this.leads.findOne(leadId, principal); // 볼 수 있는 접수인지(데이터 범위)
    const l = await this.prisma.lead.findUniqueOrThrow({
      where: { id: leadId },
      include: { customer: { select: { name: true, phonePrimary: true } } },
    });
    const phone = l.customer?.phonePrimary?.trim() || null;
    const problems: string[] = [];
    if (!phone) problems.push('고객 휴대폰 번호가 없습니다.');
    if (!EDITABLE.includes(l.status)) problems.push('계약 뒤에는 고객이 고칠 수 없습니다.');
    return { l, phone, problems };
  }

  private message(
    l: { leadNo: string; moveDate: Date | null; fromAddr: string | null; toAddr: string | null },
    name: string | null,
    link: string,
  ) {
    return [
      `[통인익스프레스] ${name ? `${name}님, ` : ''}이사 접수가 완료되었습니다.`,
      '',
      `접수번호 ${l.leadNo}`,
      `이사일 ${ymd(l.moveDate) ?? '미정'}`,
      `출발 ${l.fromAddr ?? '미정'}`,
      `도착 ${l.toAddr ?? '미정'}`,
      '',
      '▶ 접수 내용 확인 · 수정',
      link,
      '이사일이나 주소가 다르면 링크에서 직접 고쳐 주세요.',
      '',
      `문의 ${CALL_CENTER}`,
    ].join('\n');
  }

  async preview(leadId: string, principal?: AuthPrincipal) {
    const { l, phone, problems } = await this.load(leadId, principal);
    const link = `${WEB_APP_URL}/r/${l.editToken ?? '…'}`;
    return {
      to: phone,
      message: this.message(l, leadName(l), link),
      problems,
      smsVendor: this.sms.smsVendor,
      customerEditedAt: l.customerEditedAt,
    };
  }

  async send(leadId: string, principal?: AuthPrincipal) {
    const { l, phone, problems } = await this.load(leadId, principal);
    if (problems.length) throw new BadRequestException(problems.join(' / '));
    // 링크는 다시 보내도 같은 것(만료됐으면 새로)
    const valid = l.editToken && l.editTokenExpires && l.editTokenExpires > new Date();
    const token = valid ? l.editToken! : randomBytes(18).toString('base64url');
    await this.prisma.lead.update({
      where: { id: l.id },
      data: {
        editToken: token,
        editTokenExpires: new Date(Date.now() + LINK_DAYS * 86400_000),
      },
    });
    const link = `${WEB_APP_URL}/r/${token}`;
    const message = this.message(l, leadName(l), link);
    const result = await this.sms.send('SMS', phone!, message, {
      title: '이사 접수 완료',
      transactional: true,
    });
    await this.prisma.notification.create({
      data: {
        channel: 'SMS',
        eventType: 'lead.result_link',
        recipient: phone!,
        message,
        status: result.ok ? 'SENT' : 'FAILED',
        payload: { leadId: l.id, reason: result.reason ?? null },
      },
    });
    await this.eventBus.record({
      aggregateType: 'lead',
      aggregateId: l.id,
      eventType: 'lead.result_link_sent',
      payload: { leadNo: l.leadNo, ok: result.ok, by: principal?.employeeId ?? null },
    });
    return {
      ok: result.ok,
      delivered: result.delivered ?? false,
      reason: result.reason ?? null,
      to: phone,
      link,
    };
  }

  // ── 공개(고객) ──

  private async byToken(token: string) {
    const l = await this.prisma.lead.findUnique({
      where: { editToken: token },
      include: {
        customer: { select: { name: true } },
        orgUnit: { select: { name: true } },
      },
    });
    if (!l) throw new NotFoundException('접수를 찾을 수 없습니다.');
    if (l.editTokenExpires && l.editTokenExpires < new Date())
      throw new GoneException('링크 유효기간이 지났습니다. 고객센터로 문의해 주세요.');
    if (l.status === 'CANCELED') throw new GoneException('취소된 접수입니다.');
    return l;
  }

  async publicView(token: string) {
    const l = await this.byToken(token);
    return {
      leadNo: l.leadNo,
      customerName: leadName(l),
      moveDate: ymd(l.moveDate),
      fromZipcode: l.fromZipcode,
      fromAddr: l.fromAddr,
      fromAddrDetail: l.fromAddrDetail,
      toZipcode: l.toZipcode,
      toAddr: l.toAddr,
      toAddrDetail: l.toAddrDetail,
      editable: EDITABLE.includes(l.status),
      editedAt: l.customerEditedAt,
      callCenter: CALL_CENTER,
    };
  }

  async publicEdit(token: string, dto: PublicLeadEdit) {
    const l = await this.byToken(token);
    if (!EDITABLE.includes(l.status))
      throw new BadRequestException(
        '계약이 끝나 링크에서 고칠 수 없습니다. 고객센터로 문의해 주세요.',
      );
    const str = (v: unknown, max: number) =>
      typeof v === 'string' ? v.trim().slice(0, max) : undefined;
    if (dto.moveDate !== undefined) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dto.moveDate) || Number.isNaN(Date.parse(dto.moveDate)))
        throw new BadRequestException('이사일을 다시 골라 주세요.');
      if (dto.moveDate < kstToday())
        throw new BadRequestException('이사일은 오늘이나 그 뒤로 골라 주세요.');
    }
    const data: Record<string, unknown> = {};
    if (dto.moveDate && dto.moveDate !== ymd(l.moveDate)) data.moveDate = new Date(dto.moveDate);
    for (const side of ['from', 'to'] as const) {
      const addr = str(dto[`${side}Addr`], 200);
      const detail = str(dto[`${side}AddrDetail`], 100);
      if (addr && addr !== l[`${side}Addr`]) {
        // 주소를 새로 골랐으면 우편번호·시도·시군구와 좌표까지 함께
        const geo = await this.geo.geocode(addr);
        Object.assign(data, {
          [`${side}Addr`]: addr,
          [`${side}Zipcode`]: str(dto[`${side}Zipcode`], 10) || null,
          [`${side}Sido`]: str(dto[`${side}Sido`], 30) || geo.sido,
          [`${side}Sigungu`]: str(dto[`${side}Sigungu`], 30) || geo.sigungu,
          [`${side}Lat`]: geo.lat,
          [`${side}Lng`]: geo.lng,
        });
        if (side === 'from') data.fromDong = str(dto.fromDong, 30) || null;
      }
      if (detail !== undefined && detail !== (l[`${side}AddrDetail`] ?? ''))
        data[`${side}AddrDetail`] = detail || null;
    }
    const note = str(dto.note, 500);
    if (note) {
      data.customerRequest = [l.customerRequest?.trim(), `${NOTE_PREFIX} ${note}`]
        .filter(Boolean)
        .join('\n');
    }
    if (!Object.keys(data).length) return this.publicView(token);
    const before: Record<string, unknown> = {};
    for (const k of Object.keys(data)) {
      const v = (l as Record<string, unknown>)[k];
      before[k] = v instanceof Date ? ymd(v) : v;
    }
    const after: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data)) after[k] = v instanceof Date ? ymd(v) : v;
    await this.prisma.lead.update({
      where: { id: l.id },
      data: { ...data, customerEditedAt: new Date() },
    });
    await this.eventBus.record({
      aggregateType: 'lead',
      aggregateId: l.id,
      eventType: 'lead.customer_edited',
      payload: { leadNo: l.leadNo, before, after },
    });
    return this.publicView(token);
  }
}
