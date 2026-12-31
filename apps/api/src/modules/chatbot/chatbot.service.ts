import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { LeadService } from '../lead/lead.service';
import { ScopeService } from '../../scope/scope.service';
import type { AuthPrincipal } from '@tongin/shared';

/** 콜백 목록에 남길 때의 경로 이름 — 상담 콘솔이 '챗봇' 칩으로 보여 준다 */
export const CHATBOT_CHANNEL = '챗봇 접수(홈페이지)';
/** 연락처를 끝내 못 받은 대화는 이 날수가 지나면 지운다(개인정보 최소 보관) */
export const ANON_KEEP_DAYS = 90;
/** 연락처를 남겼지만 접수하지 않은 대화는 상담 종료 후 이 기간(3년)이 지나면 지운다 — 동의 문구와 같게 */
export const CONTACT_KEEP_DAYS = 365 * 3;
/** 마지막 메시지 뒤 이만큼 말이 없으면 대화가 끝난 것으로 본다 */
export const IDLE_MINUTES = 30;
/** 연락처까지 받고 접수하지 않고 나간 대화 — 콜백 목록 경로 이름 */
export const CHATBOT_PENDING_CHANNEL = '챗봇 접수 전(홈페이지)';
/** 챗봇 상담 단계 — 대화만 / 접수 전(연락처 있음) / 접수 완료 */
export type ChatStage = 'chat' | 'pending' | 'done';

const digits = (s?: string | null) => (s ?? '').replace(/\D/g, '');
const validPhone = (d: string) => d.length >= 9 && d.length <= 11;

/** 주소 앞 두 마디 → 시도(짧은 이름)·시군구 — 담당 지점·플래너 추천에 쓴다 */
const SIDO: Record<string, string> = {
  서울특별시: '서울',
  서울시: '서울',
  부산광역시: '부산',
  대구광역시: '대구',
  인천광역시: '인천',
  광주광역시: '광주',
  대전광역시: '대전',
  울산광역시: '울산',
  세종특별자치시: '세종',
  경기도: '경기',
  강원도: '강원',
  강원특별자치도: '강원',
  충청북도: '충북',
  충청남도: '충남',
  전라북도: '전북',
  전북특별자치도: '전북',
  전라남도: '전남',
  경상북도: '경북',
  경상남도: '경남',
  제주특별자치도: '제주',
};
function region(addr?: string | null): { sido?: string; sigungu?: string } {
  const parts = (addr ?? '').trim().split(/\s+/);
  if (parts.length < 2) return {};
  const sido = SIDO[parts[0]] ?? parts[0];
  // '성남시 분당구'처럼 시 + 구
  const sigungu =
    /시$/.test(parts[1]) && /구$/.test(parts[2] ?? '') ? `${parts[1]} ${parts[2]}` : parts[1];
  return { sido, sigungu };
}

export interface ChatMessageIn {
  id: string;
  role: 'CUSTOMER' | 'BOT' | 'AGENT';
  text: string;
  at?: string;
}
export interface ConsentIn {
  agreed: boolean;
  agreedAt?: string;
  version?: string;
}
export interface SessionIn {
  phone?: string;
  customerName?: string;
  consent?: ConsentIn;
  fields?: Record<string, unknown>;
  messages?: ChatMessageIn[];
  ended?: boolean;
}
export interface IntakeIn {
  sessionId?: string;
  customerName: string;
  phone: string;
  consent: ConsentIn;
  moveType?: 'HOME' | 'OFFICE';
  moveDate?: string;
  fromAddr?: string;
  fromAddrDetail?: string;
  toAddr?: string;
  toAddrDetail?: string;
  memo?: string;
}

/**
 * 홈페이지 챗봇 연동 — 대화 저장(여러 번 나눠 보내도 이어 붙임), 접수 만들기,
 * 상담 콘솔·챗봇 상담 화면에서 보기.
 */
@Injectable()
export class ChatbotService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly leads: LeadService,
    private readonly scope: ScopeService,
  ) {}

  // ── 비밀 열쇠 ──
  /** CHATBOT_API_KEYS(쉼표로 여러 개 — 바꿀 때 잠깐 둘 다) 중 하나와 같아야 한다 */
  assertKey(key?: string) {
    const keys = (process.env.CHATBOT_API_KEYS ?? '')
      .split(',')
      .map((k) => k.trim())
      .filter((k) => k.length >= 24);
    const got = Buffer.from(key ?? '');
    const ok = keys.some((k) => {
      const want = Buffer.from(k);
      return want.length === got.length && timingSafeEqual(want, got);
    });
    if (!ok) throw new UnauthorizedException('비밀 열쇠가 맞지 않습니다.');
  }

  // ── 요청 제한(서버 한 대 메모리) — 열쇠가 새어도 한꺼번에 쏟아붓지 못하게 ──
  private hits = new Map<string, { n: number; until: number }>();
  limit(who: string, max = 300) {
    const now = Date.now();
    const h = this.hits.get(who);
    if (!h || h.until < now) {
      this.hits.set(who, { n: 1, until: now + 60_000 });
      if (this.hits.size > 5000) this.hits.clear();
      return;
    }
    h.n += 1;
    if (h.n > max) throw new BadRequestException('요청이 너무 많습니다. 잠시 뒤 다시 보내 주세요.');
  }

  private async customerByPhone(d: string) {
    if (!validPhone(d)) return null;
    const rows = await this.prisma.$queryRaw<{ id: string; name: string }[]>`
      SELECT id, name FROM customer
      WHERE regexp_replace(coalesce(phone_primary, ''), '[^0-9]', '', 'g') = ${d}
      ORDER BY created_at DESC LIMIT 1`;
    return rows[0] ?? null;
  }

  // ── 홈페이지 → 우리 ──
  /** 대화 저장 — 없으면 만들고, 있으면 새 메시지만 이어 붙인다(같은 메시지 id는 한 번만) */
  async upsertSession(externalId: string, input: SessionIn, dryRun = false) {
    const phone = input.phone ? digits(input.phone) : undefined;
    if (phone !== undefined && phone && !validPhone(phone))
      throw new BadRequestException('연락처는 숫자 9~11자리로 보내 주세요.');
    if (phone && !input.consent?.agreed) {
      // 이미 동의를 받아 둔 대화면 괜찮다
      const prev = await this.prisma.chatSession.findUnique({
        where: { externalId },
        select: { consent: true },
      });
      if (!prev?.consent)
        throw new BadRequestException(
          '연락처를 보낼 때는 개인정보 수집 동의(consent.agreed=true)가 필요합니다.',
        );
    }
    // 시험 모드 — 검사만 하고 저장하지 않는다
    if (dryRun)
      return {
        sessionId: externalId,
        messageCount: input.messages?.length ?? 0,
        hasContact: !!phone,
        knownCustomer: false,
        dryRun: true,
      };
    const customer = phone ? await this.customerByPhone(phone) : null;
    const consent = input.consent?.agreed
      ? {
          consent: true,
          consentAt: input.consent.agreedAt ? new Date(input.consent.agreedAt) : new Date(),
          consentVersion: input.consent.version?.slice(0, 40) ?? null,
        }
      : {};
    const base = {
      ...(phone && { phone }),
      ...(input.customerName?.trim() && { customerName: input.customerName.trim().slice(0, 50) }),
      ...(customer && { customerId: customer.id }),
      ...consent,
      ...(input.ended && { endedAt: new Date() }),
    };
    const session = await this.prisma.chatSession.upsert({
      where: { externalId },
      create: { externalId, ...base },
      update: base,
    });
    // 뽑은 값은 이전 값 위에 덮어 합친다(빈 값은 무시)
    if (input.fields && Object.keys(input.fields).length) {
      const prev = (session.fields ?? {}) as Record<string, unknown>;
      const merged: Record<string, unknown> = { ...prev };
      for (const [k, v] of Object.entries(input.fields).slice(0, 40))
        if (v !== null && v !== undefined && v !== '') merged[k.slice(0, 40)] = v;
      await this.prisma.chatSession.update({
        where: { id: session.id },
        data: { fields: merged as Prisma.InputJsonValue },
      });
    }
    if (input.messages?.length) {
      const rows = input.messages.slice(0, 200).map((m) => ({
        sessionId: session.id,
        externalId: m.id.slice(0, 80),
        role: m.role,
        text: m.text.slice(0, 4000),
        at: m.at ? new Date(m.at) : new Date(),
      }));
      await this.prisma.chatMessage.createMany({ data: rows, skipDuplicates: true });
      const agg = await this.prisma.chatMessage.aggregate({
        where: { sessionId: session.id },
        _count: true,
        _max: { at: true },
      });
      await this.prisma.chatSession.update({
        where: { id: session.id },
        data: { messageCount: agg._count, lastMessageAt: agg._max.at },
      });
    }
    const now = await this.prisma.chatSession.findUnique({ where: { id: session.id } });
    return {
      sessionId: externalId,
      messageCount: now?.messageCount ?? 0,
      hasContact: !!now?.phone,
      knownCustomer: !!now?.customerId,
    };
  }

  /**
   * 접수 — 이사 날짜와 출발지가 있으면 접수(경로: 챗봇)를 만들고,
   * 빠졌으면 상담원 콜백 목록에 '챗봇' 칩으로 남긴다. 같은 대화로 두 번 오면 처음 결과를 돌려준다.
   */
  async intake(input: IntakeIn, dryRun = false) {
    if (!input.consent?.agreed)
      throw new BadRequestException('개인정보 수집 동의(consent.agreed=true)가 필요합니다.');
    const phone = digits(input.phone);
    if (!validPhone(phone)) throw new BadRequestException('연락처는 숫자 9~11자리로 보내 주세요.');
    const name = input.customerName?.trim();
    if (!name) throw new BadRequestException('고객 이름(customerName)이 필요합니다.');

    if (dryRun) {
      const ok = !!input.moveDate && !!input.fromAddr?.trim();
      return {
        result: ok ? ('LEAD' as const) : ('CALLBACK' as const),
        leadNo: ok ? 'RC0000000000' : null,
        duplicated: false,
        dryRun: true,
      };
    }
    // 대화가 있으면 연락처·동의를 붙이고, 이미 접수했으면 그 결과를 돌려준다
    let session = input.sessionId
      ? await this.prisma.chatSession.findUnique({ where: { externalId: input.sessionId } })
      : null;
    if (input.sessionId && !session) {
      await this.upsertSession(input.sessionId, {
        phone,
        customerName: name,
        consent: input.consent,
      });
      session = await this.prisma.chatSession.findUnique({
        where: { externalId: input.sessionId },
      });
    }
    if (session?.leadId) {
      const lead = await this.prisma.lead.findUnique({
        where: { id: session.leadId },
        select: { leadNo: true },
      });
      return { result: 'LEAD' as const, leadNo: lead?.leadNo ?? null, duplicated: true };
    }
    if (session)
      await this.upsertSession(session.externalId, {
        phone,
        customerName: name,
        consent: input.consent,
      });

    const transcript = session ? await this.transcriptText(session.id, 1500) : '';
    const memo = [input.memo?.trim(), transcript && `[챗봇 대화]\n${transcript}`]
      .filter(Boolean)
      .join('\n\n')
      .slice(0, 2000);

    const enough = !!input.moveDate && !!input.fromAddr?.trim();
    // 이미 콜백 목록에 올라간 대화(접수 전 이탈 등)는 날짜·출발지가 모자라면 다시 올리지 않는다
    if (!enough && session?.csCallId)
      return { result: 'CALLBACK' as const, leadNo: null, duplicated: true };
    if (!enough) {
      const customer = await this.customerByPhone(phone);
      const call = await this.prisma.csCall.create({
        data: {
          phone,
          status: 'OUTCALL',
          channel: CHATBOT_CHANNEL,
          customerId: customer?.id ?? null,
          memo: `[챗봇] ${name} · 날짜·출발지를 다 받지 못함\n${memo}`.slice(0, 1000),
          endedAt: new Date(),
        },
      });
      if (session)
        await this.prisma.chatSession.update({
          where: { id: session.id },
          data: { csCallId: call.id },
        });
      return { result: 'CALLBACK' as const, leadNo: null, duplicated: false };
    }

    const hq = await this.prisma.orgUnit.findFirst({ where: { code: 'HQ' }, select: { id: true } });
    if (!hq) throw new BadRequestException('본사 조직(HQ)을 찾지 못했습니다.');
    const from = region(input.fromAddr);
    const to = region(input.toAddr);
    const lead = await this.leads.create({
      orgUnitId: hq.id,
      customerName: name,
      customerPhone: phone,
      source: 'CHATBOT',
      serviceLine: input.moveType === 'OFFICE' ? 'B2B_MOVING' : 'MOVING',
      moveDate: input.moveDate,
      fromAddr: input.fromAddr?.trim(),
      fromAddrDetail: input.fromAddrDetail?.trim() || undefined,
      fromSido: from.sido,
      fromSigungu: from.sigungu,
      toAddr: input.toAddr?.trim() || undefined,
      toAddrDetail: input.toAddrDetail?.trim() || undefined,
      toSido: to.sido,
      toSigungu: to.sigungu,
      customerRequest: memo || undefined,
    } as Parameters<LeadService['create']>[0]);
    if (session)
      await this.prisma.chatSession.update({
        where: { id: session.id },
        data: { leadId: lead.id, customerId: lead.customerId },
      });
    return { result: 'LEAD' as const, leadNo: lead.leadNo, duplicated: false };
  }

  private async transcriptText(sessionId: string, max: number) {
    const msgs = await this.prisma.chatMessage.findMany({
      where: { sessionId },
      orderBy: { at: 'asc' },
      select: { role: true, text: true },
      take: 200,
    });
    const who = { CUSTOMER: '고객', BOT: '챗봇', AGENT: '상담원' } as Record<string, string>;
    const all = msgs.map((m) => `${who[m.role] ?? m.role}: ${m.text}`).join('\n');
    return all.length > max ? `…${all.slice(-max)}` : all;
  }

  // ── 우리 화면 ──
  /** 챗봇 상담 목록 — 연락처 있음/없음·검색(번호·이름) */
  /**
   * 지점 계정·접수를 좁혀 보는 팀은 볼 수 있는 접수로 이어진 대화만(접수 전 대화의 연락처는 본사만).
   * null = 좁히지 않음
   */
  private async limitTo(p: AuthPrincipal): Promise<Prisma.ChatSessionWhereInput | null> {
    const view = await this.scope.leadLimit(p);
    if (!view) return null;
    const linked = await this.prisma.chatSession.findMany({
      where: { leadId: { not: null } },
      distinct: ['leadId'],
      select: { leadId: true },
    });
    const leads = await this.prisma.lead.findMany({
      where: { AND: [{ id: { in: linked.map((s) => s.leadId as string) } }, view] },
      select: { id: true },
    });
    return { leadId: { in: leads.map((l) => l.id) } };
  }

  async list(
    q: { q?: string; stage?: ChatStage; page?: number; limit?: number },
    p: AuthPrincipal,
  ) {
    const mine = await this.limitTo(p);
    const limit = Math.min(Math.max(q.limit ?? 50, 1), 200);
    const page = Math.max(q.page ?? 1, 1);
    const kw = q.q?.trim();
    const d = digits(kw);
    const where: Prisma.ChatSessionWhereInput = {
      ...(mine && { AND: [mine] }),
      ...(q.stage === 'chat' && { phone: null, leadId: null }),
      ...(q.stage === 'pending' && { phone: { not: null }, leadId: null }),
      ...(q.stage === 'done' && { leadId: { not: null } }),
      ...(kw && {
        OR: [
          ...(d.length >= 3 ? [{ phone: { contains: d } }] : []),
          { customerName: { contains: kw, mode: 'insensitive' as const } },
          { externalId: { contains: kw } },
        ],
      }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.chatSession.findMany({
        where,
        orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.chatSession.count({ where }),
    ]);
    const leadIds = rows.map((r) => r.leadId).filter((x): x is string => !!x);
    const leads = leadIds.length
      ? await this.prisma.lead.findMany({
          where: { id: { in: leadIds } },
          select: { id: true, leadNo: true },
        })
      : [];
    return {
      total,
      rows: rows.map((r) => ({
        id: r.id,
        externalId: r.externalId,
        phone: r.phone,
        customerName: r.customerName,
        customerId: r.customerId,
        consent: r.consent,
        messageCount: r.messageCount,
        lastMessageAt: r.lastMessageAt,
        createdAt: r.createdAt,
        endedAt: r.endedAt,
        leadId: r.leadId,
        leadNo: leads.find((l) => l.id === r.leadId)?.leadNo ?? null,
        callback: !!r.csCallId,
        stage: (r.leadId ? 'done' : r.phone ? 'pending' : 'chat') as ChatStage,
        fields: r.fields,
      })),
    };
  }

  async detail(id: string, p: AuthPrincipal) {
    const mine = await this.limitTo(p);
    const s = await this.prisma.chatSession.findFirst({
      where: { id, ...(mine && { AND: [mine] }) },
      include: { messages: { orderBy: { at: 'asc' }, take: 1000 } },
    });
    if (!s) throw new NotFoundException('대화를 찾을 수 없습니다.');
    const lead = s.leadId
      ? await this.prisma.lead.findUnique({ where: { id: s.leadId }, select: { leadNo: true } })
      : null;
    return {
      ...s,
      leadNo: lead?.leadNo ?? null,
      messages: s.messages.map((m) => ({ id: m.id, role: m.role, text: m.text, at: m.at })),
    };
  }

  /** 전화 온 번호의 챗봇 대화(상담 콘솔) — 최근 것부터 */
  async byPhone(phone: string, p: AuthPrincipal) {
    const d = digits(phone);
    if (!validPhone(d)) return [];
    const mine = await this.limitTo(p);
    const rows = await this.prisma.chatSession.findMany({
      where: { phone: d, ...(mine && { AND: [mine] }) },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        createdAt: true,
        lastMessageAt: true,
        messageCount: true,
        fields: true,
        messages: { orderBy: { at: 'desc' }, take: 1, select: { text: true, role: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      lastMessageAt: r.lastMessageAt,
      messageCount: r.messageCount,
      fields: r.fields,
      last: r.messages[0] ?? null,
    }));
  }

  /**
   * 오래된 대화 지우기(개인정보 보관 기간) — 하루 한 번.
   * 연락처 없음: 90일 · 연락처 있고 접수 안 함: 상담 종료 후 3년 · 접수된 대화: 접수 기록을 따라 남긴다
   */
  async purgeAnonymous() {
    const day = 86_400_000;
    const a = await this.prisma.chatSession.deleteMany({
      where: {
        phone: null,
        leadId: null,
        createdAt: { lt: new Date(Date.now() - ANON_KEEP_DAYS * day) },
      },
    });
    const b = await this.prisma.chatSession.deleteMany({
      where: {
        phone: { not: null },
        leadId: null,
        createdAt: { lt: new Date(Date.now() - CONTACT_KEEP_DAYS * day) },
      },
    });
    return a.count + b.count;
  }

  /**
   * 말 없이 30분 지난 대화 마무리 — 몇 분마다.
   * 끝난 것으로 표시하고, 연락처·동의까지 받았는데 접수하지 않은 대화는 상담원 콜백 목록에 올린다.
   */
  async sweepIdle() {
    const cutoff = new Date(Date.now() - IDLE_MINUTES * 60_000);
    // 끝 표시(연락처 없는 대화 포함)
    await this.prisma.chatSession.updateMany({
      where: { endedAt: null, lastMessageAt: { lt: cutoff } },
      data: { endedAt: new Date() },
    });
    const pending = await this.prisma.chatSession.findMany({
      where: {
        phone: { not: null },
        consent: true,
        leadId: null,
        csCallId: null,
        OR: [{ lastMessageAt: { lt: cutoff } }, { lastMessageAt: null, updatedAt: { lt: cutoff } }],
      },
      take: 50,
    });
    for (const s of pending) {
      const f = (s.fields ?? {}) as Record<string, unknown>;
      const got = ['moveDate', 'fromAddr', 'toAddr']
        .map((k) => f[k])
        .filter((v) => typeof v === 'string' && v)
        .join(' · ');
      const transcript = await this.transcriptText(s.id, 800);
      const customer = await this.customerByPhone(s.phone!);
      const memo = [
        `[챗봇 접수 전] ${s.customerName ?? ''} · 연락처만 남기고 접수하지 않음`.trim(),
        got && `받은 내용: ${got}`,
        transcript && `[챗봇 대화]\n${transcript}`,
      ]
        .filter(Boolean)
        .join('\n')
        .slice(0, 1000);
      // 다른 작업이 먼저 올렸으면 건너뛴다(csCallId가 비어 있을 때만 잇는다)
      await this.prisma
        .$transaction(async (tx) => {
          const call = await tx.csCall.create({
            data: {
              phone: s.phone!,
              status: 'OUTCALL',
              channel: CHATBOT_PENDING_CHANNEL,
              customerId: customer?.id ?? s.customerId ?? null,
              memo,
              endedAt: new Date(),
            },
          });
          const r = await tx.chatSession.updateMany({
            where: { id: s.id, csCallId: null, leadId: null },
            data: { csCallId: call.id },
          });
          if (!r.count) throw new Error('skip');
        })
        .catch(() => undefined);
    }
    return pending.length;
  }
}
