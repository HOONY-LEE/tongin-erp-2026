import {
  BadRequestException,
  ForbiddenException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import type { AuthPrincipal } from '@tongin/shared';
import { DocNoService } from '../../prisma/doc-no.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ScopeService } from '../../scope/scope.service';
import { EventBusService } from '../../events/event-bus.service';
import {
  StubNotificationProvider,
  type SendResult,
} from '../../notifications/notification.provider';
import { ContractService } from '../contract/contract.service';
import { StubPaymentProvider } from '../contract/payment-provider';
import { ContractRevisionService } from '../estimate/contract-revision.service';
import { PAPER_REF } from '../estimate/estimate-document';
import { EstimateService } from '../estimate/estimate.service';
import { LeadService } from '../lead/lead.service';
import { docName } from '../../common/lead-name';
import { ContractPhotoService, type PhotoSize } from './contract-photo.service';

const WEB_APP_URL = (process.env.WEB_APP_URL ?? 'http://localhost:3002').replace(/\/$/, '');
/** 플래너 문자에 넣는 현장 앱 주소(로그인해야 열린다) */
const FIELD_APP_URL = (process.env.FIELD_APP_URL ?? 'https://tongin-field.vercel.app').replace(
  /\/$/,
  '',
);
const CALL_CENTER = '1899-0123';
/** 서명 링크 유효 기간 */
const LINK_DAYS = 30;
/** 문자 배달 결과를 다시 물어보는 간격 — 45번(3분)까지 */
const FOLLOW_EVERY_MS = 4_000;
/** 사진 때문일 수 있는 실패 — 이때만 사진을 줄이거나 빼고 다시 보낸다(없는 번호·전원 꺼짐 등은 다시 안 보냄) */
const PHOTO_FAULTS = new Set([
  'invalid_message',
  'invalid_data',
  'message_too_large',
  'service_not_permitted',
]);

const won = (v: number) => `${Math.round(v).toLocaleString('ko-KR')}원`;
const round2 = (n: number) => Math.round(n * 100) / 100;
const kstDate = (d: Date) => d.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
const kstDateTime = (d: Date) =>
  d.toLocaleString('ko-KR', {
    timeZone: 'Asia/Seoul',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

type Ctx = Awaited<ReturnType<EsignService['load']>>;
interface SignatureInput {
  signature: string;
  signerName: string;
  agree: boolean;
}
/** 현장 앱 '계약서 업로드' — 서명은 있을 때만, 문자는 고른 사람에게만 */
export interface UploadContractInput {
  signature?: SignatureInput;
  notifyCustomer: boolean;
  notifyPlanner: boolean;
  photo?: boolean;
}
/** 현장 앱 '직접 업로드' — 종이 계약서에 적힌 값 */
export interface UploadPaperInput {
  totalAmount: number;
  depositAmount: number;
  moveDate: string;
}
/** 고객 문자 한 번 보낸 결과 */
interface SentTry {
  size: PhotoSize | null;
  sent: number;
  message: string;
  result: SendResult;
  row: { id: string; payload: Prisma.JsonValue };
}
interface SmsOutcome {
  ok: boolean;
  delivered: boolean;
  reason: string | null;
  to: string | null;
}

/**
 * 고객에게 견적서 보내기 → 고객이 링크에서 확인·서명 → 계약금 입금 자동 확인.
 *
 * 보내기 한 번으로: 견적을 '발송'으로, 접수를 '견적완료'로 넘기고, 계약(서명 전)과 계약금 결제(입금 대기)를
 * 만든 뒤 문자 한 통에 견적서·서명 링크와 계약금 계좌를 담아 보낸다. 다시 보내면 금액을 새로 맞춘다
 * (서명 전까지). 문자로는 PDF 파일을 붙일 수 없어서 계약서를 쪽마다 사진(JPG)으로 붙이고(MMS),
 * 서명·PDF 저장은 링크 페이지에서 한다.
 */
@Injectable()
export class EsignService {
  private readonly logger = new Logger('Esign');

  constructor(
    private readonly prisma: PrismaService,
    private readonly docNo: DocNoService,
    private readonly scope: ScopeService,
    private readonly eventBus: EventBusService,
    private readonly sms: StubNotificationProvider,
    private readonly contracts: ContractService,
    private readonly payments: StubPaymentProvider,
    private readonly estimates: EstimateService,
    private readonly leads: LeadService,
    private readonly revisions: ContractRevisionService,
    private readonly photo: ContractPhotoService,
  ) {}

  /** 보내기 전에 화면에서 문자 내용·받는 번호를 미리 보여 준다 */
  async preview(estimateId: string, principal?: AuthPrincipal) {
    const ctx = await this.load(estimateId, principal);
    return {
      to: ctx.phone,
      totalAmount: ctx.total,
      depositAmount: ctx.deposit,
      contractStatus: ctx.contract?.status ?? null,
      sentAt: ctx.contract?.sentAt ?? null,
      paymentMode: this.contracts.paymentMode,
      smsVendor: this.sms.smsVendor,
      /** 계약서를 사진으로 붙여 보낼 수 있는지 */
      canPhoto: this.canPhoto,
      problems: [...ctx.problems, ...ctx.phoneProblems],
      /** 문자 없이 올리기만 할 때 막는 이유 */
      uploadProblems: ctx.problems,
      planner: ctx.planner,
    };
  }

  /**
   * 보낸 문자가 정말 나갔는지 지켜본다 — 발송사는 먼저 접수만 하고, 통신사가 나중에 버릴 수 있다.
   * 실패면 기록을 '실패'로 고치고, 사진 때문이면 작은 사진 → 글만 순서로 다시 보낸다
   * (앞 문자가 실패로 확인된 뒤에만 보내므로 두 번 가지 않는다).
   */
  private async follow(first: SentTry, attempt: (size: PhotoSize | null) => Promise<SentTry>) {
    let now = first;
    for (;;) {
      if (!now.result.id) return;
      let done: Awaited<ReturnType<StubNotificationProvider['result']>> = null;
      for (let i = 0; i < 45 && !done; i++) {
        await new Promise((r) => setTimeout(r, FOLLOW_EVERY_MS));
        done = await this.sms.result(now.result.id);
      }
      if (!done || done.ok) return;
      this.logger.warn(`문자 배달 실패(사진 ${now.sent}장): ${done.code} ${done.reason ?? ''}`);
      await this.prisma.notification.update({
        where: { id: now.row.id },
        data: {
          status: 'FAILED',
          payload: { ...(now.row.payload as Prisma.JsonObject), reason: done.reason ?? null },
        },
      });
      if (!now.sent || !PHOTO_FAULTS.has(done.code ?? '')) return;
      now = await attempt(now.size === 'large' ? 'small' : null);
      if (!now.result.ok && now.result.rejected && now.sent) now = await attempt(null);
    }
  }

  private get canPhoto() {
    return this.photo.available && this.sms.canSendImages;
  }

  async send(estimateId: string, principal?: AuthPrincipal, photo = false) {
    const ctx = await this.load(estimateId, principal);
    const problems = [...ctx.problems, ...ctx.phoneProblems];
    if (problems.length) throw new BadRequestException(problems.join(' / '));
    const { contract, pay } = await this.prepare(ctx);
    return this.smsCustomer(ctx, contract, pay, { signed: contract.status === 'SIGNED', photo });
  }

  /**
   * 현장에서 계약서 올리기 — 계약을 만들고(금액 맞춤), 그 자리에서 받은 고객 서명을 넣고,
   * 그때 계약서를 이력에 남긴다. 문자는 고른 사람(고객·담당 플래너)에게만 보낸다.
   */
  async upload(estimateId: string, dto: UploadContractInput, principal: AuthPrincipal) {
    const ctx = await this.load(estimateId, principal);
    const problems = [...ctx.problems, ...(dto.notifyCustomer ? ctx.phoneProblems : [])];
    if (dto.notifyPlanner && !ctx.planner?.phone) problems.push('담당 플래너 연락처가 없습니다');
    if (problems.length) throw new BadRequestException(problems.join(' / '));
    // 서명이 잘못됐으면 계약을 만들기 전에 멈춘다
    if (dto.signature) this.checkSignature(dto.signature);

    const { contract, pay } = await this.prepare(ctx, dto.notifyCustomer);
    const by = principal.employeeId ?? null;
    if (dto.signature) {
      // 이미 서명한 계약서에 다시 서명 — 먼저 받은 서명이 든 계약서를 이력에 남긴다
      if (contract.status === 'SIGNED')
        await this.revisions.record({
          contractId: contract.id,
          kind: 'UPLOAD',
          summary: '다시 서명하기 전 계약서',
          html: await this.estimates.document(estimateId, principal),
          byEmpId: by,
        });
      await this.applySignature(contract, dto.signature);
    }
    await this.revisions.record({
      contractId: contract.id,
      kind: 'UPLOAD',
      summary: dto.signature ? '계약서 업로드 · 고객 서명 받음' : '계약서 업로드',
      html: await this.estimates.document(estimateId, principal),
      byEmpId: by,
    });
    await this.eventBus.record({
      aggregateType: 'estimate',
      aggregateId: estimateId,
      eventType: 'estimate.contract_uploaded',
      payload: {
        estimateNo: ctx.e.estimateNo,
        contractNo: contract.contractNo,
        signedOnSite: !!dto.signature,
        by,
      },
    });
    const signed = !!dto.signature || contract.status === 'SIGNED';
    // 문자가 안 나가도 계약서는 이미 올라갔다 — 실패는 결과로만 알린다
    const customer = dto.notifyCustomer
      ? await this.smsCustomer(ctx, contract, pay, { signed, photo: dto.photo })
      : null;
    const planner = dto.notifyPlanner ? await this.smsPlanner(ctx, contract, signed) : null;
    return { contractId: contract.id, contractNo: contract.contractNo, signed, customer, planner };
  }

  /**
   * 종이 계약서 올리기 — 찍어 둔 사진(종이 계약서)과 적은 총 금액·계약금·이사일로 계약을 만들고
   * 서명한 계약으로 본다(접수는 '계약미승인'). 총 금액은 종이에 적힌 값 — 옵션·부가세를 뺀 나머지를 이사비용으로 넣는다.
   */
  async uploadPaper(estimateId: string, dto: UploadPaperInput, principal: AuthPrincipal) {
    const { e, contract: had } = await this.load(estimateId, principal, false);
    if (had?.status === 'CANCELED') throw new BadRequestException('취소된 계약입니다');
    if (had?.status === 'SIGNED')
      throw new BadRequestException('이미 서명한 계약이 있습니다 — 사진만 더 올릴 수 있습니다');
    const papers = await this.prisma.estimateFile.count({ where: { estimateId, kind: 'PAPER' } });
    if (!papers) throw new BadRequestException('종이 계약서 사진을 먼저 올려 주세요');
    if (dto.depositAmount > dto.totalAmount)
      throw new BadRequestException('계약금이 총 금액보다 큽니다');

    const b2b = e.product.estimateForm === 'B2B';
    const vat =
      e.vatMode === 'INCLUDED' ? Number(e.vatAmount ?? 0) || Math.round(dto.totalAmount / 11) : 0;
    const move = round2(dto.totalAmount - e.addons.reduce((n, a) => n + Number(a.amount), 0) - vat);
    // 기업이전 금액은 산출내역서에서 나온다 — 종이에 적힌 금액과 다르면 산출내역서를 먼저 맞춘다
    if (b2b && Number(e.totalAmount ?? 0) !== dto.totalAmount)
      throw new BadRequestException(
        '총 금액이 산출내역서와 다릅니다 — 산출내역서 금액을 먼저 맞추고 저장하세요',
      );
    if (!b2b && move < 0)
      throw new BadRequestException(
        '총 금액이 옵션·부가세 합계보다 작습니다 — 옵션을 먼저 확인해 주세요',
      );

    if (e.lead?.moveDate?.toISOString().slice(0, 10) !== dto.moveDate)
      await this.estimates.saveBasic(estimateId, { moveDate: dto.moveDate }, principal);
    const balanceAmount = round2(dto.totalAmount - dto.depositAmount);
    const sameDeposit = e.depositAmount != null && Number(e.depositAmount) === dto.depositAmount;
    if (b2b) {
      // 기업이전은 계약금·잔금만 — 가정이사 금액 규칙(이사비용+옵션)을 타면 총액이 0으로 다시 계산된다
      if (!sameDeposit)
        await this.prisma.estimate.update({
          where: { id: estimateId },
          data: { depositAmount: dto.depositAmount, balanceAmount },
        });
    } else if (Number(e.totalAmount ?? 0) !== dto.totalAmount || !sameDeposit) {
      const r = await this.estimates.updateAmounts(
        estimateId,
        {
          moveAmount: move,
          ...(vat ? { vatAmount: vat } : {}),
          depositAmount: dto.depositAmount,
          balanceAmount,
        },
        principal,
      );
      // 이미 보낸 계약의 금액을 담당자가 바꾸면 결재부터 — 승인된 뒤 다시 올린다
      if (r && 'approvalRequested' in r) return { approvalRequested: true, message: r.message };
    }

    const ctx = await this.load(estimateId, principal);
    if (ctx.problems.length) throw new BadRequestException(ctx.problems.join(' / '));
    const { contract } = await this.prepare(ctx, false);
    await this.contracts.sign(contract.id);
    await this.prisma.contract.update({
      where: { id: contract.id },
      data: { esignRef: PAPER_REF, signerName: ctx.customerName.slice(0, 40) },
    });
    const t = await this.prisma.$transaction((tx) =>
      this.leads.advanceInTx(tx, contract.leadId, 'CONTRACT_PENDING'),
    );
    await this.leads.emitTransition(t, 'CONTRACT_PENDING');
    await this.revisions.record({
      contractId: contract.id,
      kind: 'UPLOAD',
      summary: `종이 계약서 업로드 · 사진 ${papers}장`,
      html: await this.estimates.document(estimateId, principal),
      byEmpId: principal.employeeId ?? null,
    });
    await this.eventBus.record({
      aggregateType: 'estimate',
      aggregateId: estimateId,
      eventType: 'estimate.contract_uploaded',
      payload: {
        estimateNo: ctx.e.estimateNo,
        contractNo: contract.contractNo,
        paper: true,
        by: principal.employeeId ?? null,
      },
    });
    return { approvalRequested: false, contractId: contract.id, contractNo: contract.contractNo };
  }

  /** 견적 발송 표시·계약(서명 전)·계약금 결제(입금 대기)를 만들거나 금액을 맞춘다 */
  private async prepare(ctx: Ctx, needAccount = true) {
    const { e, total, deposit } = ctx;
    // 계좌를 못 내줄 상황이면 견적 상태·계약을 건드리기 전에 멈춘다
    let canPay = deposit > 0;
    if (canPay) {
      try {
        this.payments.assertReady();
      } catch (err) {
        // 고객에게 계좌를 알리지 않고 올리기만 할 때는 계좌가 없어도 된다
        if (needAccount) throw err;
        canPay = false;
      }
    }
    const balance = round2(total - deposit);
    const expires = new Date(Date.now() + LINK_DAYS * 86_400_000);

    // 1) 견적 발송 표시 + 접수 '견적완료' + 계약(서명 전) 만들기/금액 맞추기 — 한 트랜잭션
    const { contract, transition } = await this.prisma.$transaction(async (tx) => {
      await tx.estimate.update({ where: { id: e.id }, data: { status: 'QUOTED' } });
      const t = await this.leads.advanceInTx(tx, e.leadId, 'QUOTED');
      // 서명 링크 토큰은 기본으로 안 읽는다(prisma.service PRISMA_OMIT) — 문자에 넣어야 해서 여기서만 읽는다
      let c = await tx.contract.findUnique({
        where: { estimateId: e.id },
        omit: { signToken: false },
      });
      if (!c) {
        c = await tx.contract.create({
          omit: { signToken: false },
          data: {
            contractNo: await this.docNo.next('CT'),
            estimateId: e.id,
            leadId: e.leadId,
            customerId: e.customerId,
            orgUnitId: e.orgUnitId,
            totalAmount: total,
            depositAmount: deposit,
            balanceAmount: balance,
            depositRatio: Math.round((deposit / total) * 10000) / 10000,
            signToken: randomBytes(18).toString('base64url'),
            signTokenExpiresAt: expires,
          },
        });
      } else if (c.status === 'DRAFT') {
        c = await tx.contract.update({
          where: { id: c.id },
          omit: { signToken: false },
          data: {
            totalAmount: total,
            depositAmount: deposit,
            balanceAmount: balance,
            depositRatio: Math.round((deposit / total) * 10000) / 10000,
            signToken: c.signToken ?? randomBytes(18).toString('base64url'),
            signTokenExpiresAt: expires,
          },
        });
      } else if (c.status === 'CANCELED') {
        throw new BadRequestException('취소된 계약입니다.');
      }
      return { contract: c, transition: t };
    });
    await this.leads.emitTransition(transition, 'QUOTED');

    // 2) 계약금 계좌 — 입금 대기 중인 계약금이 금액이 같으면 그대로, 다르면 새로 발급
    const pays = await this.prisma.payment.findMany({
      where: { contractId: contract.id, kind: 'DEPOSIT' },
      orderBy: { createdAt: 'desc' },
    });
    let pay = pays.find((p) => p.status === 'PAID') ?? null;
    if (!pay && canPay) {
      const pending = pays.find((p) => p.status === 'PENDING');
      if (pending && Number(pending.amount) === Number(contract.depositAmount)) {
        pay = pending;
      } else {
        if (pending) {
          await this.prisma.payment.update({
            where: { id: pending.id },
            data: { status: 'CANCELED' },
          });
        }
        pay = await this.contracts.createPayment(
          contract.id,
          { kind: 'DEPOSIT', amount: Number(contract.depositAmount) },
          undefined,
          { customerName: ctx.customerName, customerPhone: ctx.phone },
        );
      }
    }

    return { contract, pay };
  }

  /** 계약서 사진 주소 — 미리 그려 두고, 못 그리면 빈 목록(글만 보낸다) */
  private async photoLinks(
    estimateId: string,
    token: string | null,
    size: PhotoSize,
  ): Promise<{ images: string[]; whole: boolean }> {
    const none = { images: [], whole: false };
    if (!token || !this.canPhoto) return none;
    try {
      const { photos, whole } = await this.photo.photos(
        await this.estimates.document(estimateId),
        size,
      );
      const at = `${WEB_APP_URL}/api/public/sign/${token}/photo${size === 'small' ? '/small' : ''}`;
      return { images: photos.map((_, i) => `${at}/${i + 1}.jpg`), whole };
    } catch (err) {
      this.logger.warn(`계약서 사진 실패 → 글만 보냄: ${err instanceof Error ? err.message : err}`);
      return none;
    }
  }

  private customerText(
    ctx: Ctx,
    pay: {
      status: string;
      virtualAccount: string | null;
      dueAt: Date | null;
      pgProvider: string;
    } | null,
    signed: boolean,
    photos: number,
    link: string | null,
  ): string[] {
    const { e, total, deposit } = ctx;
    const balance = round2(total - deposit);
    const lines = [
      `[통인익스프레스] ${ctx.customerName}님, ${signed ? '서명하신 이사 계약서를' : '요청하신 이사 견적서를'} ${photos ? `사진 ${photos}장으로 ` : ''}보내드립니다.`,
      '',
      `견적번호 ${e.estimateNo}${ctx.moveDate ? ` · 이사일 ${ctx.moveDate}` : ''}`,
      `총 비용 ${won(total)}${e.vatMode === 'INCLUDED' ? '(부가세 포함)' : '(부가세 별도)'}`,
      `계약금 ${won(deposit)} / 잔금 ${won(balance)}`,
      ...(link ? ['', signed ? '▶ 계약서 확인' : '▶ 견적서 확인 · 전자서명', link] : []),
      '',
      '▶ 이사화물 표준약관',
      `${WEB_APP_URL}/terms`,
    ];
    if (pay && pay.status !== 'PAID') {
      lines.push(
        '',
        '▶ 계약금 입금 계좌',
        `${pay.virtualAccount ?? ''} (예금주 ${process.env.DEPOSIT_ACCOUNT_HOLDER ?? '통인익스프레스'})`,
        ...(pay.dueAt ? [`입금기한 ${kstDateTime(pay.dueAt)}`] : []),
        pay.pgProvider === 'TOSS'
          ? '입금하시면 자동으로 확인되어 계약이 확정됩니다.'
          : '입금 확인 후 계약이 확정됩니다.',
        ...(signed
          ? []
          : [
              '※ 전자서명을 하지 않으셔도 계약금을 입금하시면 견적서 내용대로 계약이 성립한 것으로 봅니다.',
            ]),
      );
    }
    lines.push('', `문의 ${CALL_CENTER}`);
    return lines;
  }

  /** 고객 문자 — 계약서 링크(서명 전이면 전자서명)와 계약금 계좌 */
  private async smsCustomer(
    ctx: Ctx,
    contract: {
      id: string;
      contractNo: string;
      signToken: string | null;
      totalAmount: unknown;
      depositAmount: unknown;
      balanceAmount: unknown;
    },
    pay: {
      status: string;
      virtualAccount: string | null;
      dueAt: Date | null;
      pgProvider: string;
    } | null,
    { signed, photo }: { signed: boolean; photo?: boolean },
  ) {
    const { e } = ctx;
    const link = `${WEB_APP_URL}/s/${contract.signToken}`;
    const title = signed ? '이사 계약서' : '이사 견적서';
    const attempt = async (size: PhotoSize | null) => {
      const { images, whole } = size
        ? await this.photoLinks(e.id, contract.signToken, size)
        : { images: [], whole: false };
      const count = images.length;
      // 사진에 다 들어 있고 더 하실 일(서명)이 없으면 링크를 빼서 스팸처럼 보이지 않게 한다
      const message = this.customerText(
        ctx,
        pay,
        signed,
        count,
        signed && whole && count ? null : link,
      ).join('\n');
      const result = await this.sms.send('SMS', ctx.phone, message, {
        title,
        transactional: true,
        images,
      });
      const row = await this.prisma.notification.create({
        data: {
          channel: 'SMS',
          eventType: 'estimate.sent',
          recipient: ctx.phone,
          message,
          status: result.ok ? 'SENT' : 'FAILED',
          payload: {
            estimateId: e.id,
            contractId: contract.id,
            photos: count,
            reason: result.reason ?? null,
          },
        },
        select: { id: true, payload: true },
      });
      return { size, sent: count, message, result, row };
    };
    let now = await attempt(photo ? 'large' : null);
    if (!now.result.ok && now.result.rejected && now.sent) {
      // 사진 문자를 발송사가 안 받으면 글만이라도 보낸다
      this.logger.warn(`사진 문자 거절 → 글만 다시 보냄: ${now.result.reason ?? ''}`);
      now = await attempt(null);
    }
    const { sent, message, result } = now;
    if (result.ok && result.id)
      void this.follow(now, attempt).catch((err) =>
        this.logger.warn(`문자 결과 확인 실패: ${err instanceof Error ? err.message : err}`),
      );
    if (result.ok) {
      await this.prisma.contract.update({
        where: { id: contract.id },
        data: { sentAt: new Date() },
      });
    }
    await this.eventBus.record({
      aggregateType: 'estimate',
      aggregateId: e.id,
      eventType: 'estimate.sent',
      payload: { estimateNo: e.estimateNo, contractNo: contract.contractNo, ok: result.ok },
    });
    return {
      ok: result.ok,
      delivered: result.delivered ?? false,
      reason: result.reason ?? null,
      to: ctx.phone,
      link,
      account: pay?.virtualAccount ?? null,
      contractId: contract.id,
      message,
      photos: sent,
      /** 사진을 붙이려 했는데 글만 갔다 */
      photoFailed: !!photo && !sent,
    };
  }

  /** 담당 플래너 문자 — 계약서가 올라왔다는 알림. 고객 서명 링크 대신 로그인해야 열리는 현장 앱 주소를 넣는다 */
  private async smsPlanner(
    ctx: Ctx,
    contract: { id: string; contractNo: string },
    signed: boolean,
  ): Promise<SmsOutcome> {
    const to = ctx.planner?.phone ?? null;
    const message = [
      `[통인익스프레스] ${ctx.customerName}님 계약서가 올라왔습니다.`,
      `${ctx.e.estimateNo}${ctx.moveDate ? ` · 이사일 ${ctx.moveDate}` : ''}`,
      `총 비용 ${won(ctx.total)} · ${signed ? '고객 서명 완료' : '고객 서명 전'}`,
      `${FIELD_APP_URL}/leads/${ctx.e.leadId}?tab=summary`,
    ].join('\n');
    const r = await this.sms.send('SMS', to, message, {
      title: '계약서 업로드',
      transactional: true,
    });
    await this.prisma.notification.create({
      data: {
        channel: 'SMS',
        eventType: 'estimate.contract_uploaded',
        recipient: to,
        message,
        status: r.ok ? 'SENT' : 'FAILED',
        payload: { estimateId: ctx.e.id, contractId: contract.id, reason: r.reason ?? null },
      },
    });
    return { ok: r.ok, delivered: r.delivered ?? false, reason: r.reason ?? null, to };
  }

  // ── 공개(고객) ──

  private async byToken(token: string) {
    const c = await this.prisma.contract.findUnique({
      where: { signToken: token },
      include: {
        customer: { select: { name: true } },
        lead: { select: { customerName: true } },
        estimate: { select: { id: true, estimateNo: true, vatMode: true } },
        payments: { where: { kind: 'DEPOSIT' }, orderBy: { createdAt: 'desc' } },
      },
    });
    if (!c) throw new NotFoundException('견적서를 찾을 수 없습니다.');
    if (c.status === 'CANCELED') throw new GoneException('취소된 견적입니다.');
    if (c.status !== 'SIGNED' && c.signTokenExpiresAt && c.signTokenExpiresAt < new Date()) {
      throw new GoneException('링크 유효기간이 지났습니다. 담당자에게 다시 요청해 주세요.');
    }
    return c;
  }

  async publicView(token: string) {
    const c = await this.byToken(token);
    const pay =
      c.payments.find((p) => p.status === 'PAID') ?? c.payments.find((p) => p.status === 'PENDING');
    return {
      customerName: docName(c) ?? '',
      estimateNo: c.estimate.estimateNo,
      contractNo: c.contractNo,
      totalAmount: Number(c.totalAmount),
      depositAmount: Number(c.depositAmount),
      balanceAmount: Number(c.balanceAmount),
      vatIncluded: c.estimate.vatMode === 'INCLUDED',
      signed: c.status === 'SIGNED',
      signedAt: c.signedAt,
      signerName: c.signerName,
      deposit: pay
        ? {
            account: pay.virtualAccount,
            holder: process.env.DEPOSIT_ACCOUNT_HOLDER ?? '통인익스프레스',
            paid: pay.status === 'PAID',
            paidAt: pay.paidAt,
            dueAt: pay.dueAt,
          }
        : null,
    };
  }

  async publicDocument(token: string) {
    const c = await this.byToken(token);
    return this.estimates.document(c.estimate.id);
  }

  async publicPhoto(token: string, page: number, size: PhotoSize = 'large'): Promise<Buffer> {
    const c = await this.byToken(token);
    if (!this.photo.available) throw new NotFoundException('사진이 없습니다.');
    const { photos } = await this.photo.photos(await this.estimates.document(c.estimate.id), size);
    if (!photos[page - 1]) throw new NotFoundException('없는 쪽입니다.');
    return photos[page - 1];
  }

  async publicSign(token: string, dto: SignatureInput) {
    const c = await this.byToken(token);
    if (c.status === 'SIGNED') return this.publicView(token);
    await this.applySignature(c, dto);
    return this.publicView(token);
  }

  private checkSignature(dto: SignatureInput) {
    if (!dto.agree)
      throw new BadRequestException('이용약관 및 개인정보 수집·활용에 동의해 주세요.');
    if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(dto.signature)) {
      throw new BadRequestException('서명 그림이 올바르지 않습니다.');
    }
    if (dto.signature.length > 400_000) throw new BadRequestException('서명 그림이 너무 큽니다.');
    if (!dto.signerName.trim()) throw new BadRequestException('서명하는 분 이름을 적어 주세요.');
  }

  /** 고객 서명 넣기 — 고객 링크·현장 앱 공통. 이미 서명한 계약이면 서명 그림·이름만 바꾼다(계약일은 그대로) */
  private async applySignature(c: { id: string; leadId: string }, dto: SignatureInput) {
    this.checkSignature(dto);
    await this.contracts.sign(c.id); // 서명 시점 금액 동결(스냅샷)
    await this.prisma.contract.update({
      where: { id: c.id },
      data: { signatureImage: dto.signature, signerName: dto.signerName.trim().slice(0, 40) },
    });
    // 고객이 서명했다 — 본사가 확인해 승인할 때까지 '계약미승인'
    const t = await this.prisma.$transaction((tx) =>
      this.leads.advanceInTx(tx, c.leadId, 'CONTRACT_PENDING'),
    );
    await this.leads.emitTransition(t, 'CONTRACT_PENDING');
  }

  // ── 입금 자동 확인 ──

  /** 토스 DEPOSIT_CALLBACK — orderId로 결제를 찾고 secret이 맞을 때만 반영 */
  async tossDepositCallback(body: { orderId?: string; secret?: string; status?: string }) {
    if (!body.orderId) return { ok: true };
    const pay = await this.prisma.payment.findFirst({
      where: { pgRef: body.orderId },
      omit: { pgSecret: false },
    });
    if (!pay) {
      this.logger.warn(`[토스 웹훅] 모르는 주문 ${body.orderId}`);
      return { ok: true };
    }
    if (!pay.pgSecret || pay.pgSecret !== body.secret) {
      this.logger.warn(`[토스 웹훅] secret 불일치 ${body.orderId}`);
      throw new ForbiddenException('invalid secret');
    }
    if (body.status === 'DONE') await this.contracts.markPaid(pay.id);
    else if (body.status === 'CANCELED' || body.status === 'EXPIRED') {
      if (pay.status === 'PENDING') {
        await this.prisma.payment.update({ where: { id: pay.id }, data: { status: 'CANCELED' } });
      }
    }
    return { ok: true };
  }

  /**
   * 시연용 — 은행 알림이 없는(고정 계좌) 환경에서 '고객이 계좌이체했다'를 흉내 낸다.
   * 실제 웹훅과 같은 처리(markPaid)를 타므로 화면 흐름이 운영과 같다.
   */
  async simulateDeposit(estimateId: string, principal?: AuthPrincipal) {
    // 시연 모드에서만 — 운영(NODE_ENV=production)에서 시연 데이터를 끄면(DEMO_SEED=off) 돈 없이 입금 처리되는 길을 막는다
    const demoOn = (process.env.DEMO_SEED ?? '').toLowerCase() !== 'off';
    if (process.env.NODE_ENV === 'production' && !demoOn) {
      throw new ForbiddenException('입금 시뮬레이션은 시연 모드에서만 쓸 수 있습니다.');
    }
    if (this.payments.autoConfirm && !(process.env.TOSS_SECRET_KEY ?? '').startsWith('test_')) {
      throw new BadRequestException('운영 결제(토스 실키)에서는 시뮬레이션할 수 없습니다.');
    }
    const ctx = await this.load(estimateId, principal, false);
    const pay = await this.prisma.payment.findFirst({
      where: { contract: { estimateId: ctx.e.id }, kind: 'DEPOSIT', status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
    });
    if (!pay)
      throw new BadRequestException('입금 대기 중인 계약금이 없습니다. 먼저 견적서를 보내세요.');
    await this.contracts.markPaid(pay.id);
    return { ok: true };
  }

  // ── 내부 ──

  private async load(estimateId: string, principal?: AuthPrincipal, validate = true) {
    const e = await this.prisma.estimate.findUnique({
      where: { id: estimateId },
      include: {
        customer: { select: { name: true, phonePrimary: true } },
        lead: { select: { moveDate: true, customerName: true } },
        contract: true,
        addons: { select: { amount: true } },
        product: { select: { estimateForm: true } },
        estimator: { select: { name: true, phone: true } },
      },
    });
    if (!e) throw new NotFoundException('견적을 찾을 수 없습니다.');
    const ids = await this.scope.orgScopeIds(principal);
    if (ids !== null && !ids.includes(e.orgUnitId)) {
      throw new ForbiddenException('소속 조직의 견적만 보낼 수 있습니다.');
    }
    // 총비용 — 금액 탭과 같은 규칙(이사비용 + 옵션 + 포함일 때 부가세)
    const options = e.addons.reduce((s, a) => s + Number(a.amount), 0);
    const total =
      e.totalAmount != null
        ? Number(e.totalAmount)
        : Number(e.moveAmount ?? e.baseAmount ?? 0) +
          options +
          (e.vatMode === 'INCLUDED' ? Number(e.vatAmount ?? 0) : 0);
    const deposit = round2(
      e.depositAmount != null ? Number(e.depositAmount) : Math.round(total * 0.1),
    );
    const problems: string[] = [];
    const phoneProblems: string[] = [];
    if (validate) {
      if (!(total > 0))
        problems.push(
          e.product.estimateForm === 'B2B'
            ? '견적가가 없습니다 — 산출내역서에 금액을 넣고 저장하세요'
            : '총 비용이 없습니다 — 4단계에서 이사비용을 입력하고 저장하세요',
        );
      if (deposit > total) problems.push('계약금이 총 비용보다 큽니다');
      if (!e.customer?.phonePrimary) phoneProblems.push('고객 연락처가 없습니다');
      if (e.contract?.status === 'CANCELED') problems.push('취소된 계약입니다');
    }
    return {
      e,
      contract: e.contract,
      total,
      deposit,
      phone: e.customer?.phonePrimary ?? null,
      customerName: docName(e) ?? '고객',
      moveDate: e.lead?.moveDate ? kstDate(e.lead.moveDate) : null,
      problems,
      phoneProblems,
      planner: e.estimator,
    };
  }
}
