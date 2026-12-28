import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import webpush, { WebPushError } from 'web-push';
import { PrismaService } from '../prisma/prisma.service';

/** 브라우저 회사의 푸시 서버만 — 아무 주소나 받으면 서버가 엉뚱한 곳에 요청을 보내게 된다 */
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/,
  /^(.+\.)?push\.apple\.com$/,
  /^(.+\.)?push\.services\.mozilla\.com$/,
  /^(.+\.)?notify\.windows\.com$/,
];
const allowed = (endpoint: string) => {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && PUSH_HOSTS.some((h) => h.test(u.hostname));
  } catch {
    return false;
  }
};

export interface PushMessage {
  title: string;
  body: string;
  /** 같은 tag의 알림은 새것으로 바뀐다 */
  tag: string;
}

/** 휴대폰 앱 푸시 알림(웹 푸시). 열쇠(VAPID_*)가 없으면 꺼져 있다 */
@Injectable()
export class PushService {
  private readonly logger = new Logger('Push');
  readonly publicKey = process.env.VAPID_PUBLIC_KEY || null;

  constructor(private readonly prisma: PrismaService) {
    if (this.publicKey && process.env.VAPID_PRIVATE_KEY)
      webpush.setVapidDetails(
        process.env.FIELD_APP_URL || 'https://tongin-field.vercel.app',
        this.publicKey,
        process.env.VAPID_PRIVATE_KEY,
      );
    else this.publicKey = null;
  }

  async subscribe(sessionId: string, sub: { endpoint: string; p256dh: string; auth: string }) {
    if (!this.publicKey || !allowed(sub.endpoint))
      throw new BadRequestException('이 휴대폰에서는 알림을 켤 수 없습니다.');
    // 같은 휴대폰을 다른 사람이 쓰기 시작하면 그 사람 것으로 바뀐다
    await this.prisma.pushSubscription.upsert({
      where: { endpoint: sub.endpoint },
      create: { sessionId, ...sub },
      update: { sessionId, p256dh: sub.p256dh, auth: sub.auth },
    });
    return { ok: true };
  }

  async unsubscribe(sessionId: string) {
    await this.prisma.pushSubscription.deleteMany({ where: { sessionId } });
    return { ok: true };
  }

  /**
   * 이 사람의 휴대폰 앱(지금 로그인돼 있는 것)에 보낸다. 보낼 곳이 있었는지 돌려준다 — 결과는 기다리지 않는다.
   * 로그인 확인은 문자로 확인된 휴대폰에만(기본), 업무 알림은 anyPhone으로 로그인만 돼 있으면 보낸다.
   */
  async toPhones(
    userId: string,
    message: PushMessage,
    ttlSeconds: number,
    { anyPhone = false } = {},
  ): Promise<boolean> {
    if (!this.publicKey) return false;
    const subs = await this.prisma.pushSubscription.findMany({
      where: {
        session: {
          userId,
          client: 'APP',
          revokedAt: null,
          ...(!anyPhone && { verifiedBy: { not: null } }),
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    for (const s of subs) void this.send(s, message, ttlSeconds);
    return subs.length > 0;
  }

  private async send(
    s: { id: string; endpoint: string; p256dh: string; auth: string },
    message: PushMessage,
    TTL: number,
  ) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(message),
        { TTL, urgency: 'high', timeout: 10_000 },
      );
    } catch (e) {
      const status = e instanceof WebPushError ? e.statusCode : 0;
      // 앱을 지웠거나 알림을 끈 휴대폰
      if (status === 404 || status === 410)
        await this.prisma.pushSubscription
          .deleteMany({ where: { id: s.id } })
          .catch(() => undefined);
      else this.logger.warn(`알림 실패(${status}): ${(e as Error).message}`);
    }
  }
}
