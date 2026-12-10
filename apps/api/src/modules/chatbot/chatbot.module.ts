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
  constructor(private readonly service: ChatbotService) {}
  // 연락처 없이 끝난 오래된 대화는 하루에 한 번 지운다
  onModuleInit() {
    this.timer = setInterval(() => void this.service.purgeAnonymous().catch(() => 0), 86_400_000);
    this.timer.unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
}
