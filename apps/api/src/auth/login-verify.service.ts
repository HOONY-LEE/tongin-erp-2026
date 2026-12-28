import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import {
  LOGIN_LEVELS,
  type AuthPrincipal,
  type LoginClient,
  type LoginLevel,
  type LoginResponse,
  type LoginSecurity,
  type LoginVerifyStep,
} from '@tongin/shared';
import { PrismaService } from '../prisma/prisma.service';
import { StubNotificationProvider } from '../notifications/notification.provider';
import { PushService } from './push.service';
import { JWT_SECRET } from './jwt.constants';

/** 로그인은 로그아웃할 때까지 유지한다 — 끊는 일은 auth_session(로그아웃·관리자·비밀번호 재설정)이 맡는다 */
const SESSION_TOKEN_SECONDS = 10 * 365 * 24 * 60 * 60;
const SESSION_CACHE_MS = 60_000;
const CHALLENGE_MS = 10 * 60_000;
const SMS_CODE_MS = 5 * 60_000;
export const APP_CODE_SECONDS = 180;
const ADMIN_CODE_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;
/** 문자 다시 받기 — 1분에 한 번, 하루 10통까지(비밀번호를 아는 사람이 남의 휴대폰에 문자를 쏟아붓지 못하게) */
const SMS_GAP_MS = 60_000;
const SMS_PER_DAY = 10;
const DAY_MS = 24 * 60 * 60_000;

export interface ClientInfo {
  client: LoginClient;
  label: string | null;
  ip: string | null;
}
interface Account {
  id: string;
  loginId: string;
}
interface SessionState {
  userId: string;
  client: string;
  verified: boolean;
}

const mobile = (raw: string | null | undefined): string | null => {
  const d = (raw ?? '').replace(/\D/g, '');
  return /^01[016789]\d{7,8}$/.test(d) ? d : null;
};
const maskPhone = (d: string) => `${d.slice(0, 3)}-****-${d.slice(-4)}`;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** 접속 기기 이름 — 'Windows · Chrome' 정도면 본인이 알아본다 */
export function deviceLabel(ua: string | undefined): string | null {
  if (!ua) return null;
  const os = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Mac OS/.test(ua)
            ? 'Mac'
            : null;
  const app = /Electron/.test(ua)
    ? 'WORKS'
    : /Edg\//.test(ua)
      ? 'Edge'
      : /SamsungBrowser/.test(ua)
        ? 'Samsung Internet'
        : /Whale/.test(ua)
          ? 'Whale'
          : /Chrome|CriOS/.test(ua)
            ? 'Chrome'
            : /Safari/.test(ua)
              ? 'Safari'
              : null;
  return [os, app].filter(Boolean).join(' · ') || null;
}

/**
 * 로그인 확인(2단계)과 로그인 유지.
 *  - 휴대폰 앱(통인현장앱): 처음 쓰는 휴대폰이면 등록된 번호로 문자를 보내 확인하고, 그 뒤로는 묻지 않는다
 *  - 웹·데스크톱: 확인된 휴대폰 앱이 보여 주는 번호를 넣는다
 *  - 전화번호가 없거나 휴대폰을 잃어버린 사람은 관리자가 내준 번호로 들어온다
 */
@Injectable()
export class LoginVerifyService {
  private readonly logger = new Logger('LoginVerify');
  private readonly sessions = new Map<string, { at: number; value: SessionState | null }>();
  private setting: { at: number; level: LoginLevel; test: Set<string> } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly sms: StubNotificationProvider,
    private readonly push: PushService,
  ) {}

  // ── 보안 단계 ──

  private async level() {
    if (!this.setting || Date.now() - this.setting.at > SESSION_CACHE_MS) {
      const row = await this.prisma.authSetting.findUnique({ where: { id: 'default' } });
      this.setting = {
        at: Date.now(),
        level: LOGIN_LEVELS.find((l) => l === row?.level) ?? 'PASSWORD',
        test: new Set((row?.testLoginIds ?? []).map((x) => x.toLowerCase())),
      };
    }
    return this.setting;
  }

  /** 이 계정이 이 자리에서 로그인할 때 번호 확인이 필요한지 */
  private async required(loginId: string, client: string): Promise<boolean> {
    const { level, test } = await this.level();
    if (level === 'FULL' || test.has(loginId.toLowerCase())) return true;
    return level === 'PHONE' && client === 'APP';
  }

  async security(): Promise<LoginSecurity> {
    this.setting = null;
    const { level } = await this.level();
    const row = await this.prisma.authSetting.findUnique({ where: { id: 'default' } });
    const users = await this.prisma.appUser.findMany({
      where: { isActive: true, principalType: 'HUMAN' },
      select: {
        id: true,
        loginId: true,
        employee: { select: { name: true, phone: true } },
        _count: { select: { authDevices: { where: { revokedAt: null } } } },
      },
      orderBy: { loginId: 'asc' },
    });
    return {
      level,
      testLoginIds: row?.testLoginIds ?? [],
      active: users.length,
      ready: users.filter((u) => u._count.authDevices > 0).length,
      noPhone: users
        .filter((u) => !mobile(u.employee?.phone))
        .map((u) => ({ id: u.id, loginId: u.loginId, name: u.employee?.name ?? null })),
    };
  }

  /** 단계 바꾸기(전체관리자) — 올리는 본인이 바로 잠기지 않게 본인 휴대폰부터 본다 */
  async setSecurity(level: LoginLevel, testLoginIds: string[], actor: AuthPrincipal) {
    const ids = [...new Set(testLoginIds.map((x) => x.trim().toLowerCase()).filter(Boolean))];
    const found = await this.prisma.appUser.findMany({
      where: { loginId: { in: ids, mode: 'insensitive' } },
      select: { loginId: true },
    });
    const missing = ids.filter((i) => !found.some((f) => f.loginId.toLowerCase() === i));
    if (missing.length)
      throw new BadRequestException(`없는 아이디입니다: ${missing.slice(0, 5).join(', ')}`);
    const me = await this.prisma.appUser.findUnique({
      where: { id: actor.userId },
      select: {
        employee: { select: { phone: true } },
        _count: { select: { authDevices: { where: { revokedAt: null } } } },
      },
    });
    const ready = !!me?._count.authDevices;
    const mine = ids.includes(actor.loginId.toLowerCase());
    if ((level === 'PHONE' || mine) && !ready && !mobile(me?.employee?.phone))
      throw new BadRequestException(
        '본인 휴대폰 번호가 없어 다시 로그인하지 못할 수 있습니다. 직원 정보에 번호를 먼저 넣어 주세요.',
      );
    if (level === 'FULL' && !ready)
      throw new BadRequestException(
        '본인 휴대폰 앱이 아직 확인되지 않아 다시 로그인하지 못할 수 있습니다. 2단계로 바꾼 뒤 휴대폰 앱에 먼저 로그인해 주세요.',
      );
    const data = { level, testLoginIds: ids, updatedBy: actor.userId };
    await this.prisma.authSetting.upsert({
      where: { id: 'default' },
      create: { id: 'default', ...data },
      update: data,
    });
    this.setting = null;
    this.sessions.clear();
    return this.security();
  }

  /** 비밀번호가 맞은 뒤 — 바로 들여보내거나, 번호를 물어볼 단계를 돌려준다 */
  async afterPassword(
    user: Account,
    info: ClientInfo,
    device?: { id?: string; secret?: string },
  ): Promise<LoginResponse> {
    if (!(await this.required(user.loginId, info.client)))
      return this.issue(user, info, null, null);
    if (info.client === 'APP' && device?.id && device.secret) {
      const d = await this.prisma.authDevice.findFirst({
        where: { id: device.id, userId: user.id, revokedAt: null },
      });
      if (d && same(d.secretHash, sha(device.secret))) {
        await this.prisma.authDevice.update({
          where: { id: d.id },
          data: { lastUsedAt: new Date(), label: info.label ?? d.label },
        });
        return this.issue(user, info, 'DEVICE', d.id);
      }
    }
    await this.sweep();
    const challenge = await this.prisma.authChallenge.create({
      data: {
        userId: user.id,
        client: info.client,
        label: info.label,
        ip: info.ip,
        expiresAt: new Date(Date.now() + CHALLENGE_MS),
      },
    });
    if (info.client === 'APP') return { verify: await this.smsStep(user.id, challenge.id) };
    const devices = await this.prisma.authDevice.count({
      where: { userId: user.id, revokedAt: null },
    });
    // 번호는 알림에 넣지 않는다 — 잠긴 화면에서도 보이므로 앱을 열어야 볼 수 있게
    const where = [info.client === 'DESKTOP' ? '데스크톱 앱' : null, info.label]
      .filter(Boolean)
      .join(' · ');
    const pushed = await this.push
      .toPhones(
        user.id,
        {
          title: '통인 WORKS 로그인 확인',
          body: `${where || '웹'}에서 로그인하려고 합니다. 눌러서 인증번호를 확인하세요.`,
          tag: 'login',
        },
        APP_CODE_SECONDS,
      )
      .catch(() => false);
    return { verify: { challengeId: challenge.id, kind: 'APP', appReady: devices > 0, pushed } };
  }

  /** 문자 다시 받기 */
  async resend(challengeId: string): Promise<LoginVerifyStep> {
    const c = await this.prisma.authChallenge.findUnique({ where: { id: challengeId } });
    if (!c || c.client !== 'APP' || c.usedAt || c.expiresAt < new Date()) throw this.expired();
    return this.smsStep(c.userId, c.id);
  }

  private async smsStep(userId: string, challengeId: string): Promise<LoginVerifyStep> {
    const emp = await this.prisma.appUser.findUnique({
      where: { id: userId },
      select: { employee: { select: { phone: true } } },
    });
    const phone = mobile(emp?.employee?.phone);
    const step = { challengeId, kind: 'SMS' as const };
    if (!phone) return { ...step, phone: null };
    const recent = await this.prisma.authCode.findMany({
      where: { userId, source: 'SMS', createdAt: { gt: new Date(Date.now() - DAY_MS) } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
      take: SMS_PER_DAY,
    });
    if (recent.length >= SMS_PER_DAY)
      throw new HttpException(
        '오늘 받을 수 있는 인증 문자를 모두 받았습니다. 관리자에게 인증번호를 받아 주세요.',
        429,
      );
    const wait = recent[0] ? recent[0].createdAt.getTime() + SMS_GAP_MS - Date.now() : 0;
    if (wait > 0) {
      // 방금 보낸 문자가 있다 — 새로 보내지 않고, 앞서 보낸 번호를 이 로그인에서 쓰게 한다
      const last = await this.prisma.authCode.findFirst({
        where: { userId, source: 'SMS', usedAt: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
      });
      if (last) {
        await this.prisma.authCode.update({ where: { id: last.id }, data: { challengeId } });
        return { ...step, phone: maskPhone(phone), wait: Math.ceil(wait / 1000) };
      }
    }
    const code = await this.newCode(userId, 'SMS', SMS_CODE_MS, challengeId);
    const r = await this.sms.send(
      'SMS',
      phone,
      `[통인] 인증번호 ${code.value} (5분 안에 입력). 남에게 알려 주지 마세요.`,
      { transactional: true },
    );
    if (!r.ok) {
      this.logger.warn(`인증 문자 실패(${userId}): ${r.reason ?? ''}`);
      // 나가지 않은 것이 확실하면 하루 횟수에 넣지 않는다
      if (r.rejected) await this.prisma.authCode.delete({ where: { id: code.id } });
      throw new HttpException(
        '인증 문자를 보내지 못했습니다. 잠시 뒤 다시 하거나 관리자에게 인증번호를 받아 주세요.',
        503,
      );
    }
    return { ...step, phone: maskPhone(phone), wait: SMS_GAP_MS / 1000 };
  }

  /** 번호 확인 → 로그인 */
  async verify(challengeId: string, code: string, info: ClientInfo): Promise<LoginResponse> {
    // 횟수부터 올린다 — 동시에 여러 번 보내도 다섯 번을 넘지 못한다
    const live = {
      id: challengeId,
      usedAt: null,
      expiresAt: { gt: new Date() },
    };
    const bumped = await this.prisma.authChallenge.updateMany({
      where: { ...live, attempts: { lt: MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    const c = await this.prisma.authChallenge.findUnique({
      where: { id: challengeId },
      include: { user: { select: { id: true, loginId: true, isActive: true } } },
    });
    if (!bumped.count || !c || !c.user.isActive) throw this.expired();

    const codes = await this.prisma.authCode.findMany({
      where: {
        userId: c.userId,
        usedAt: null,
        expiresAt: { gt: new Date() },
        OR: [
          { source: 'ADMIN' },
          c.client === 'APP' ? { source: 'SMS', challengeId: c.id } : { source: 'APP' },
        ],
      },
    });
    const hit = codes.find((x) => same(x.codeHash, this.hash(c.userId, code)));
    if (!hit) {
      const left = MAX_ATTEMPTS - c.attempts;
      throw new BadRequestException(
        left > 0
          ? `인증번호가 맞지 않습니다. ${left}번 더 넣을 수 있습니다.`
          : '인증번호를 여러 번 틀렸습니다. 처음부터 다시 로그인해 주세요.',
      );
    }
    // 한 번호는 한 번만
    const now = new Date();
    const [usedCode, usedChallenge] = await this.prisma.$transaction([
      this.prisma.authCode.updateMany({
        where: { id: hit.id, usedAt: null },
        // 어느 로그인에 썼는지 — 앱이 '로그인되었습니다'로 바꾼다
        data: { usedAt: now, challengeId: c.id },
      }),
      this.prisma.authChallenge.updateMany({ where: live, data: { usedAt: now } }),
    ]);
    if (!usedCode.count || !usedChallenge.count) throw this.expired();

    const as: ClientInfo = { ...info, client: c.client as LoginClient };
    if (as.client !== 'APP') return this.issue(c.user, as, hit.source, null);
    const secret = randomBytes(32).toString('hex');
    const device = await this.prisma.authDevice.create({
      data: { userId: c.userId, secretHash: sha(secret), label: info.label },
    });
    const r = await this.issue(c.user, as, hit.source, device.id);
    return { ...r, device: { id: device.id, secret } };
  }

  /** 휴대폰 앱에서 — 웹·데스크톱 로그인에 넣을 번호 내주기(3분). 새로 내주면 앞 번호는 못 쓴다 */
  async appCode(user: AuthPrincipal) {
    if (!user.loginCode)
      throw new ForbiddenException(
        '이 휴대폰은 아직 확인되지 않았습니다. 로그아웃한 뒤 다시 로그인해 주세요.',
      );
    await this.prisma.authCode.updateMany({
      where: { userId: user.userId, source: 'APP', usedAt: null },
      data: { usedAt: new Date() },
    });
    const c = await this.newCode(user.userId, 'APP', APP_CODE_SECONDS * 1000);
    return { id: c.id, code: c.value, seconds: APP_CODE_SECONDS };
  }

  /** 앱이 띄운 번호 — done: 이 번호로 로그인됨, live: 아직 쓸 수 있음 */
  async appCodeState(user: AuthPrincipal, id: string) {
    const c = await this.prisma.authCode.findFirst({
      where: { id, userId: user.userId, source: 'APP' },
      select: { usedAt: true, challengeId: true, expiresAt: true },
    });
    return {
      done: !!c?.usedAt && !!c.challengeId,
      live: !!c && !c.usedAt && c.expiresAt > new Date(),
    };
  }

  /** 지금 웹·데스크톱에서 번호를 기다리는 내 로그인 — 앱을 열면 번호를 바로 띄운다 */
  async pending(user: AuthPrincipal) {
    if (!user.loginCode) return { pending: null };
    const c = await this.prisma.authChallenge.findFirst({
      where: {
        userId: user.userId,
        client: { not: 'APP' },
        usedAt: null,
        attempts: { lt: MAX_ATTEMPTS },
        // 묵은 요청으로는 띄우지 않는다
        createdAt: { gt: new Date(Date.now() - 3 * 60_000) },
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, client: true, label: true, createdAt: true },
    });
    return { pending: c };
  }

  /** 관리자가 내주는 번호(10분) — 전화번호가 없거나 휴대폰을 잃어버린 사람용 */
  async adminCode(userId: string) {
    await this.prisma.authCode.updateMany({
      where: { userId, source: 'ADMIN', usedAt: null },
      data: { usedAt: new Date() },
    });
    const c = await this.newCode(userId, 'ADMIN', ADMIN_CODE_MS);
    // 이름에 secret을 넣어야 감사 기록(redactForAudit)에서 가려진다
    return { secretCode: c.value, seconds: ADMIN_CODE_MS / 1000 };
  }

  // ── 로그인 유지(세션) ──

  private async issue(
    user: Account,
    info: ClientInfo,
    verifiedBy: string | null,
    deviceId: string | null,
  ): Promise<LoginResponse> {
    const s = await this.prisma.authSession.create({
      data: {
        userId: user.id,
        client: info.client,
        label: info.label,
        ip: info.ip,
        verifiedBy,
        deviceId,
      },
    });
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, loginId: user.loginId, sid: s.id },
      { expiresIn: SESSION_TOKEN_SECONDS },
    );
    return { accessToken, tokenType: 'Bearer', expiresIn: SESSION_TOKEN_SECONDS };
  }

  /** 요청마다 — 끊긴 로그인이면 null(60초 캐시) */
  async session(sid: string, userId: string, loginId: string): Promise<SessionState | null> {
    let hit = this.sessions.get(sid);
    if (!hit || Date.now() - hit.at >= SESSION_CACHE_MS) {
      const s = await this.prisma.authSession.findUnique({ where: { id: sid } });
      const ok = !!s && !s.revokedAt;
      hit = {
        at: Date.now(),
        value: ok ? { userId: s.userId, client: s.client, verified: !!s.verifiedBy } : null,
      };
      if (this.sessions.size > 5000) this.sessions.clear();
      this.sessions.set(sid, hit);
      // 마지막으로 쓴 시각은 한 시간에 한 번만
      if (ok && Date.now() - s.lastSeenAt.getTime() > 60 * 60_000) {
        void this.prisma.authSession
          .update({ where: { id: sid }, data: { lastSeenAt: new Date() } })
          .catch(() => undefined);
      }
    }
    const v = hit.value;
    if (!v || v.userId !== userId) return null;
    // 보안 단계를 올리기 전에 비밀번호만으로 들어온 로그인은 다시 로그인하게 한다
    if (!v.verified && (await this.required(loginId, v.client))) return null;
    return v;
  }

  async logout(sid: string | undefined) {
    if (sid) {
      await this.prisma.authSession.updateMany({
        where: { id: sid, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      this.sessions.delete(sid);
    }
    return { ok: true };
  }

  /** 이 사람의 로그인을 모두 끊는다. devices면 확인한 휴대폰도 잊는다(잃어버렸을 때 — 다음엔 문자부터) */
  async revokeAll(userId: string, opts: { devices?: boolean; except?: string } = {}) {
    const now = new Date();
    const [n] = await this.prisma.$transaction([
      this.prisma.authSession.updateMany({
        where: { userId, revokedAt: null, ...(opts.except ? { id: { not: opts.except } } : {}) },
        data: { revokedAt: now },
      }),
      this.prisma.authCode.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } }),
      ...(opts.devices
        ? [
            this.prisma.authDevice.updateMany({
              where: { userId, revokedAt: null },
              data: { revokedAt: now },
            }),
          ]
        : []),
    ]);
    this.sessions.clear();
    return { sessions: n.count };
  }

  // ── 안쪽 ──

  private hash(userId: string, code: string) {
    return createHmac('sha256', JWT_SECRET).update(`${userId}:${code}`).digest('hex');
  }

  private async newCode(userId: string, source: string, ms: number, challengeId?: string) {
    const value = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const row = await this.prisma.authCode.create({
      data: {
        userId,
        source,
        challengeId,
        codeHash: this.hash(userId, value),
        expiresAt: new Date(Date.now() + ms),
      },
    });
    return { id: row.id, value };
  }

  private expired() {
    return new BadRequestException('인증 시간이 지났습니다. 처음부터 다시 로그인해 주세요.');
  }

  /** 이틀 지난 요청·번호는 지운다 */
  private async sweep() {
    const old = { createdAt: { lt: new Date(Date.now() - 2 * DAY_MS) } };
    await this.prisma.authChallenge.deleteMany({ where: old });
    await this.prisma.authCode.deleteMany({ where: old });
  }
}
