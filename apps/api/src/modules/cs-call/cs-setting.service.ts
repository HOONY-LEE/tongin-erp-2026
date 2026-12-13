import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  type OnModuleInit,
} from '@nestjs/common';
import {
  CS_SETTING_DEFAULT,
  CS_TIME_RE,
  type AuthPrincipal,
  type CsSettingData,
  type CsStaffWindow,
} from '@tongin/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { EventBusService } from '../../events/event-bus.service';
import { CtiRoutingService } from './cti-routing.service';
import { setCsSetting } from './cs-setting.state';

const ID = 'default';
/** 기록(도메인 이벤트)용 고정 id — 설정은 한 줄뿐 */
const EVENT_ID = '00000000-0000-0000-0000-00000000c5e7';
const KAT_BASE = () => process.env.KAT_API_BASE || 'https://api.koreaaitel.com';

/** AI 상담원(한국AI통신 에이전트)에서 화면에 보여 주고 고치는 칸 */
export interface CsAiAgent {
  /** 연결된 AI 상담원이 있나(KAT_AFTER_HOURS_AGENT_ID) */
  available: boolean;
  name: string | null;
  /** 지시문 — 인사말·말투·물어볼 것 */
  instructions: string;
  /** 첫 인사를 AI가 먼저 하나 */
  greeting: boolean;
  /** 고객이 말이 없을 때 되묻는 말 */
  idlePrompt: string;
  /** 통화 최대 길이(초) */
  maxDurationSeconds: number | null;
}

export interface CsSettingInput extends CsSettingData {
  ai?: { instructions: string; greeting: boolean; idlePrompt: string };
}

const fixWindow = (w: CsStaffWindow | null | undefined, label: string) => {
  if (!w) return null;
  if (!CS_TIME_RE.test(w.from) || !CS_TIME_RE.test(w.to))
    throw new BadRequestException(`${label} 시간을 'HH:MM'(예: 09:00)으로 넣어 주세요.`);
  if (w.from >= w.to)
    throw new BadRequestException(`${label}: 끝나는 시간이 시작 시간보다 늦어야 합니다.`);
  return { from: w.from, to: w.to };
};

@Injectable()
export class CsSettingService implements OnModuleInit {
  private readonly log = new Logger('CsSetting');

  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
    private readonly routing: CtiRoutingService,
  ) {}

  async onModuleInit() {
    await this.load().catch((e) => this.log.warn(`상담 설정 읽기 실패: ${(e as Error).message}`));
  }

  private async load() {
    const row = await this.prisma.csSetting.findUnique({ where: { id: ID } });
    const data = { ...CS_SETTING_DEFAULT, ...((row?.data as Partial<CsSettingData>) ?? {}) };
    setCsSetting(data);
    return data;
  }

  private kat() {
    const acct = process.env.KAT_ACCOUNT_ID;
    const key = process.env.KAT_API_KEY;
    const agent = (process.env.KAT_AFTER_HOURS_AGENT_ID ?? '').trim();
    if (!acct || !key || !agent) return null;
    return {
      url: `${KAT_BASE()}/v1/accounts/${encodeURIComponent(acct)}/agents/${encodeURIComponent(agent)}`,
      headers: { Authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    };
  }

  private async readAgent(): Promise<CsAiAgent> {
    const none: CsAiAgent = {
      available: false,
      name: null,
      instructions: '',
      greeting: true,
      idlePrompt: '',
      maxDurationSeconds: null,
    };
    const k = this.kat();
    if (!k) return none;
    const res = await fetch(k.url, { headers: k.headers, signal: AbortSignal.timeout(10_000) })
      .then((r) => (r.ok ? (r.json() as Promise<Record<string, unknown>>) : null))
      .catch(() => null);
    const a = (res?.data ?? res) as Record<string, unknown> | null;
    if (!a) return { ...none, available: true };
    const idle = (a.idle ?? {}) as { prompt?: string };
    return {
      available: true,
      name: typeof a.name === 'string' ? a.name : null,
      instructions: typeof a.instructions === 'string' ? a.instructions : '',
      greeting: a.greeting !== false,
      idlePrompt: idle.prompt ?? '',
      maxDurationSeconds: typeof a.maxDurationSeconds === 'number' ? a.maxDurationSeconds : null,
    };
  }

  async get() {
    const [setting, ai] = await Promise.all([this.load(), this.readAgent()]);
    const row = await this.prisma.csSetting.findUnique({
      where: { id: ID },
      select: { updatedAt: true, updatedBy: true },
    });
    const by = row?.updatedBy
      ? await this.prisma.employee.findUnique({
          where: { id: row.updatedBy },
          select: { name: true },
        })
      : null;
    return {
      setting,
      ai,
      updatedAt: row?.updatedAt ?? null,
      updatedByName: by?.name ?? null,
    };
  }

  async save(input: CsSettingInput, p: AuthPrincipal) {
    if (!['AUTO', 'STAFF', 'AI'].includes(input.mode))
      throw new BadRequestException('응대 방식을 골라 주세요.');
    const data: CsSettingData = {
      mode: input.mode,
      weekday: fixWindow(input.weekday, '평일'),
      saturday: fixWindow(input.saturday, '토요일'),
      sunday: fixWindow(input.sunday, '일요일·공휴일'),
      msgCallback: input.msgCallback.trim() || CS_SETTING_DEFAULT.msgCallback,
      msgBusy: input.msgBusy.trim() || CS_SETTING_DEFAULT.msgBusy,
    };
    // AI 상담원 문구 — 바뀐 칸만 한국AI통신에 보낸다(실패하면 아무것도 저장하지 않는다)
    let aiChanged = false;
    if (input.ai) {
      const k = this.kat();
      if (!k) throw new BadRequestException('연결된 AI 상담원이 없어 AI 문구를 바꿀 수 없습니다.');
      const before = await this.readAgent();
      const patch: Record<string, unknown> = {};
      const instructions = input.ai.instructions.trim();
      if (!instructions) throw new BadRequestException('AI 상담원 지시문을 넣어 주세요.');
      if (instructions.length > 16000)
        throw new BadRequestException('AI 상담원 지시문은 16,000자까지 넣을 수 있습니다.');
      const idlePrompt = input.ai.idlePrompt.trim();
      if (idlePrompt.length > 100)
        throw new BadRequestException('되묻는 말은 100자까지 넣을 수 있습니다.');
      if (instructions !== before.instructions) patch.instructions = instructions;
      if (input.ai.greeting !== before.greeting) patch.greeting = input.ai.greeting;
      if (idlePrompt && idlePrompt !== before.idlePrompt) patch.idle = { prompt: idlePrompt };
      if (Object.keys(patch).length) {
        const res = await fetch(k.url, {
          method: 'PATCH',
          headers: k.headers,
          body: JSON.stringify(patch),
          signal: AbortSignal.timeout(15_000),
        }).catch(() => null);
        if (!res?.ok) {
          this.log.warn(`AI 상담원 수정 실패 (${res?.status ?? 'network'})`);
          throw new BadGatewayException(
            'AI 상담원 문구를 전화 서비스(한국AI통신)에 저장하지 못했습니다. 잠시 뒤 다시 해 주세요.',
          );
        }
        aiChanged = true;
      }
    }
    await this.prisma.csSetting.upsert({
      where: { id: ID },
      create: { id: ID, data: data as object, updatedBy: p.employeeId ?? null },
      update: { data: data as object, updatedBy: p.employeeId ?? null },
    });
    setCsSetting(data);
    // 응대 방식·시간이 바뀌었을 수 있으니 번호 수신 방식을 바로 맞춘다
    this.routing.sync();
    await this.eventBus.record({
      aggregateType: 'cs_setting',
      aggregateId: EVENT_ID,
      eventType: 'cs_setting.updated',
      payload: { mode: data.mode, aiChanged, by: p.employeeId ?? null },
    });
    return this.get();
  }
}
