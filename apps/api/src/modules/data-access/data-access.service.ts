import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PERM_DATA_APPROVE, PERMISSION_WILDCARD, type AuthPrincipal } from '@tongin/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { InboxService } from '../../inbox/inbox.service';
import { PushService } from '../../auth/push.service';
import { currentResponse } from '../../events/request-context';

/** 목록이 기본으로 보여 주는 기간(일) — 이보다 오래된 데이터는 대표 승인 */
export const DATA_RECENT_DAYS = 365;
/** 요청할 수 있는 열람 시간(분) */
export const DATA_ACCESS_MINUTES = [20, 40, 60, 120, 240];
/** 승인된 내보내기를 내려받을 수 있는 시간(분) */
export const EXPORT_MINUTES = 24 * 60;

const PERSON = {
  select: {
    id: true,
    loginId: true,
    employee: {
      select: {
        id: true,
        name: true,
        position: { select: { name: true } },
        orgUnit: { select: { name: true } },
      },
    },
  },
} as const;

/**
 * 1년 지난 데이터 열람 — 고객 데이터를 몰래 빼 가는 일을 막는다.
 * 목록은 기본으로 최근 1년(등록일 기준)만 보여 주고, 그보다 오래된 데이터를 보거나 내려받으려면
 * 대표에게 요청해 승인받는다(정한 시간 동안만). 전화번호·문서번호처럼 한 건을 찾는 검색은 그대로 된다.
 * 대표(DATA_ACCESS.APPROVE)와 최고 관리자는 승인 없이 본다.
 */
@Injectable()
export class DataAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inbox: InboxService,
    private readonly push: PushService,
  ) {}

  /** 승인 없이 오래된 데이터를 보는 사람 */
  exempt(p?: AuthPrincipal | null) {
    return (
      !p || p.permissions.includes(PERMISSION_WILDCARD) || p.permissions.includes(PERM_DATA_APPROVE)
    );
  }

  /** 한 건을 찾는 검색인가 — 숫자 7자리 이상(전화번호) 또는 문서번호(RC2611... 같은) */
  static specific(q?: string | null): boolean {
    const s = (q ?? '').trim();
    if (!s) return false;
    if (s.replace(/\D/g, '').length >= 7) return true;
    return /^[A-Za-z]{1,4}-?\d{6,}$/.test(s);
  }

  private activeGrant(userId: string) {
    return this.prisma.dataAccessRequest.findFirst({
      where: {
        requesterUserId: userId,
        kind: 'VIEW',
        status: 'APPROVED',
        expiresAt: { gt: new Date() },
      },
      orderBy: { expiresAt: 'desc' },
      select: { expiresAt: true },
    });
  }

  /**
   * 목록에 걸 기준 — 이 시각 이후 등록된 것만. null이면 제한 없음.
   * 화면이 알 수 있게 응답 머리말(X-Data-Cutoff / X-Data-Grant)을 단다.
   */
  async cutoff(p?: AuthPrincipal | null, q?: string | null): Promise<Date | null> {
    if (this.exempt(p) || DataAccessService.specific(q)) return null;
    const grant = await this.activeGrant(p!.userId);
    const res = currentResponse();
    if (grant?.expiresAt) {
      res?.setHeader('X-Data-Grant', grant.expiresAt.toISOString());
      return null;
    }
    const c = new Date(Date.now() - DATA_RECENT_DAYS * 86_400_000);
    res?.setHeader('X-Data-Cutoff', c.toISOString());
    return c;
  }

  /** Prisma where 한 조각 — 기준이 없으면 빈 조건 */
  async where(
    p: AuthPrincipal | null | undefined,
    q: string | null | undefined,
    field = 'createdAt',
  ) {
    const c = await this.cutoff(p, q);
    return c ? { [field]: { gte: c } } : {};
  }

  /** 내 상태 — 승인 없이 보는지, 기다리는 요청, 열람 중인 승인 */
  async mine(p: AuthPrincipal) {
    if (this.exempt(p)) return { exempt: true, pending: null, grantUntil: null };
    const [pending, grant] = await Promise.all([
      this.prisma.dataAccessRequest.findFirst({
        where: { requesterUserId: p.userId, kind: 'VIEW', status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
        select: { id: true, reason: true, minutes: true, menu: true, createdAt: true },
      }),
      this.activeGrant(p.userId),
    ]);
    return { exempt: false, pending, grantUntil: grant?.expiresAt ?? null };
  }

  /** 승인할 사람(대표) 계정 — '*'(최고 관리자)는 빼고 권한을 직접 가진 사람만 */
  private async approverUserIds() {
    const users = await this.prisma.appUser.findMany({
      where: {
        isActive: true,
        userRoles: {
          some: { role: { rolePerms: { some: { permission: { code: PERM_DATA_APPROVE } } } } },
        },
      },
      select: { id: true },
    });
    return users.map((u) => u.id);
  }

  async request(p: AuthPrincipal, dto: { reason: string; minutes: number; menu?: string }) {
    if (this.exempt(p)) throw new BadRequestException('승인 없이 볼 수 있는 계정입니다.');
    if (!DATA_ACCESS_MINUTES.includes(dto.minutes))
      throw new BadRequestException('열람 시간을 골라 주세요.');
    const reason = dto.reason.trim();
    if (reason.length < 2) throw new BadRequestException('요청 사유를 적어 주세요.');
    const pending = await this.prisma.dataAccessRequest.findFirst({
      where: { requesterUserId: p.userId, kind: 'VIEW', status: 'PENDING' },
    });
    if (pending) throw new BadRequestException('승인을 기다리는 요청이 이미 있어요.');
    const row = await this.prisma.dataAccessRequest.create({
      data: {
        requesterUserId: p.userId,
        reason,
        minutes: dto.minutes,
        menu: dto.menu?.slice(0, 100) || null,
      },
      include: { requester: PERSON },
    });
    const who = row.requester.employee?.name ?? row.requester.loginId;
    await this.tellApprovers(p, row.id, {
      title: `${who}님이 1년 지난 데이터 열람을 요청했어요 (${dto.minutes}분)`,
      reason,
    });
    return row;
  }

  /** 대표에게 알리기 — 알림함 + 현장앱 푸시 */
  private async tellApprovers(p: AuthPrincipal, id: string, m: { title: string; reason: string }) {
    const approvers = await this.approverUserIds();
    await this.inbox.toUsers(approvers, {
      kind: 'DATA_ACCESS_REQUEST',
      title: m.title,
      body: m.reason,
      link: '/ceo-approvals',
      entityType: 'data_access_request',
      entityId: id,
      actorUserId: p.userId,
    });
    for (const userId of approvers)
      await this.push
        .toPhones(
          userId,
          { title: '승인 요청', body: `${m.title}\n${m.reason.slice(0, 100)}`, tag: 'approval' },
          EXPORT_MINUTES * 60,
          { anyPhone: true },
        )
        .catch(() => false);
  }

  // ── 내보내기 승인 — 조건(params)째로 승인하고, 승인된 조건 그대로만 내려받는다 ──

  async requestExport(
    p: AuthPrincipal,
    dto: { reason: string; menu: string; what: string; params: object; rowCount: number },
  ) {
    const reason = dto.reason.trim();
    if (reason.length < 2) throw new BadRequestException('요청 사유를 적어 주세요.');
    const waiting = await this.prisma.dataAccessRequest.count({
      where: { requesterUserId: p.userId, kind: 'EXPORT', status: 'PENDING' },
    });
    if (waiting >= 3)
      throw new BadRequestException('승인을 기다리는 내보내기 요청이 이미 3건 있습니다.');
    const row = await this.prisma.dataAccessRequest.create({
      data: {
        requesterUserId: p.userId,
        kind: 'EXPORT',
        reason,
        minutes: EXPORT_MINUTES,
        menu: dto.menu,
        params: dto.params as Prisma.InputJsonObject,
        rowCount: dto.rowCount,
      },
      include: { requester: PERSON },
    });
    const who = row.requester.employee?.name ?? row.requester.loginId;
    await this.tellApprovers(p, row.id, {
      title: `${who}님이 ${dto.what} 내보내기 승인을 요청했습니다 (${dto.rowCount.toLocaleString('ko-KR')}건)`,
      reason,
    });
    return { id: row.id };
  }

  /** 이 화면에서 내가 요청한 내보내기 — 최근 7일 */
  myExports(p: AuthPrincipal, menu: string) {
    return this.prisma.dataAccessRequest.findMany({
      where: {
        requesterUserId: p.userId,
        kind: 'EXPORT',
        menu,
        status: { not: 'CANCELED' },
        createdAt: { gt: new Date(Date.now() - 7 * 86_400_000) },
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: {
        id: true,
        createdAt: true,
        status: true,
        params: true,
        rowCount: true,
        expiresAt: true,
        decisionNote: true,
        downloadedAt: true,
      },
    });
  }

  /** 승인된 내보내기 — 본인 것이고 기한이 남았을 때만. 조건을 돌려준다 */
  async approvedExport(p: AuthPrincipal, id: string, menu: string) {
    const r = await this.prisma.dataAccessRequest.findUnique({ where: { id } });
    if (!r || r.kind !== 'EXPORT' || r.menu !== menu || r.requesterUserId !== p.userId)
      throw new NotFoundException('요청을 찾을 수 없습니다.');
    if (r.status !== 'APPROVED') throw new ForbiddenException('아직 승인되지 않은 요청입니다.');
    if (!r.expiresAt || r.expiresAt.getTime() <= Date.now())
      throw new ForbiddenException('내려받을 수 있는 시간이 지났습니다. 다시 요청해 주세요.');
    return r;
  }

  async markDownloaded(id: string) {
    await this.prisma.dataAccessRequest.update({
      where: { id },
      data: { downloadedAt: new Date() },
    });
  }

  async cancel(p: AuthPrincipal, id: string) {
    const r = await this.prisma.dataAccessRequest.findUnique({ where: { id } });
    if (!r || r.requesterUserId !== p.userId) throw new NotFoundException('요청을 찾을 수 없어요.');
    if (r.status !== 'PENDING') throw new BadRequestException('이미 처리된 요청이에요.');
    return this.prisma.dataAccessRequest.update({ where: { id }, data: { status: 'CANCELED' } });
  }

  /** 요청 목록(대표 화면) — 최근 것부터 */
  async list(status?: string) {
    const rows = await this.prisma.dataAccessRequest.findMany({
      where: status && status !== 'ALL' ? { status } : {},
      orderBy: { createdAt: 'desc' },
      take: 500,
      include: { requester: PERSON, decidedBy: PERSON },
    });
    const now = Date.now();
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      params: r.params,
      rowCount: r.rowCount,
      downloadedAt: r.downloadedAt,
      createdAt: r.createdAt,
      requesterName: r.requester.employee?.name ?? r.requester.loginId,
      requesterOrg: r.requester.employee?.orgUnit?.name ?? null,
      requesterPosition: r.requester.employee?.position?.name ?? null,
      menu: r.menu,
      reason: r.reason,
      minutes: r.minutes,
      status: r.status,
      // 승인했지만 시간이 지났으면 '만료'로 보여 준다
      expired: r.status === 'APPROVED' && !!r.expiresAt && r.expiresAt.getTime() <= now,
      expiresAt: r.expiresAt,
      decidedAt: r.decidedAt,
      deciderName: r.decidedBy?.employee?.name ?? r.decidedBy?.loginId ?? null,
      decisionNote: r.decisionNote,
    }));
  }

  /** 승인·거절 — 대표(권한을 직접 가진 사람)만 */
  async decide(
    p: AuthPrincipal,
    id: string,
    dto: { approve: boolean; minutes?: number; note?: string },
  ) {
    if (!p.permissions.includes(PERM_DATA_APPROVE))
      throw new ForbiddenException('대표만 승인할 수 있어요.');
    const r = await this.prisma.dataAccessRequest.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('요청을 찾을 수 없어요.');
    if (r.status !== 'PENDING') throw new BadRequestException('이미 처리된 요청이에요.');
    const isExport = r.kind === 'EXPORT';
    const minutes = isExport ? r.minutes : (dto.minutes ?? r.minutes);
    if (dto.approve && !isExport && !DATA_ACCESS_MINUTES.includes(minutes))
      throw new BadRequestException('열람 시간을 골라 주세요.');
    const now = new Date();
    // 두 곳(웹·휴대폰)에서 거의 동시에 눌러도 한 번만 처리한다
    const { count } = await this.prisma.dataAccessRequest.updateMany({
      where: { id, status: 'PENDING' },
      data: {
        status: dto.approve ? 'APPROVED' : 'REJECTED',
        minutes: dto.approve ? minutes : r.minutes,
        decidedByUserId: p.userId,
        decidedAt: now,
        decisionNote: dto.note?.trim() || null,
        expiresAt: dto.approve ? new Date(now.getTime() + minutes * 60_000) : null,
      },
    });
    if (!count) throw new BadRequestException('이미 처리된 요청이에요.');
    const title = isExport
      ? dto.approve
        ? '내보내기가 승인됐습니다. 24시간 안에 내려받아 주세요'
        : '내보내기 요청이 거절됐습니다'
      : dto.approve
        ? `1년 지난 데이터 열람이 승인됐어요 (${minutes}분)`
        : '1년 지난 데이터 열람 요청이 거절됐어요';
    await this.inbox.toUsers([r.requesterUserId], {
      kind: 'DATA_ACCESS_RESULT',
      title,
      body: dto.note?.trim() || null,
      link: r.menu ? (isExport ? `${r.menu}?export=1` : r.menu) : null,
      entityType: 'data_access_request',
      entityId: r.id,
      actorUserId: p.userId,
    });
    return { ok: true };
  }
}
