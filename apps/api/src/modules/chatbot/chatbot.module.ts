import { Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { LeadModule } from '../lead/lead.module';
import { ChatSessionController, ChatbotPublicController } from './chatbot.controller';
import { ChatbotService } from './chatbot.service';

/** 홈페이지 챗봇 연동 — 대화 저장·접수(공개, 비밀 열쇠) + 우리 화면 */
@Module({
  imports: [LeadModule],
  controllers: [ChatbotPublicController, ChatSessionController],
  providers: [ChatbotService],
})
export class ChatbotModule implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private idle?: NodeJS.Timeout;
  constructor(private readonly service: ChatbotService) {}
  // 보관 기간 지난 대화는 하루에 한 번 지운다
  onModuleInit() {
    this.timer = setInterval(() => void this.service.purgeAnonymous().catch(() => 0), 86_400_000);
    this.timer.unref();
    // 말 없이 30분 지난 대화 마무리 · 접수 전 이탈은 콜백 목록으로 — 5분마다
    this.idle = setInterval(() => void this.service.sweepIdle().catch(() => 0), 5 * 60_000);
    this.idle.unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    if (this.idle) clearInterval(this.idle);
  }
}
