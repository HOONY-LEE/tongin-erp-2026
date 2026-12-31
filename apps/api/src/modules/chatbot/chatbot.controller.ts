import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Public } from '../../auth/decorators/public.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthPrincipal } from '@tongin/shared';
import { ChatbotService } from './chatbot.service';
import { CHATBOT_DOCS_HTML, CHATBOT_OPENAPI } from './chatbot.openapi';

const ID = /^[A-Za-z0-9_.:-]{1,80}$/;

class ConsentDto {
  @IsBoolean() agreed!: boolean;
  @IsOptional() @IsDateString() agreedAt?: string;
  @IsOptional() @IsString() @MaxLength(40) version?: string;
}
class MessageDto {
  @IsString() @Matches(ID) id!: string;
  @IsIn(['CUSTOMER', 'BOT', 'AGENT']) role!: 'CUSTOMER' | 'BOT' | 'AGENT';
  @IsString() @MaxLength(4000) text!: string;
  @IsOptional() @IsDateString() at?: string;
}
class SessionDto {
  @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @IsOptional() @IsString() @MaxLength(50) customerName?: string;
  @IsOptional() @ValidateNested() @Type(() => ConsentDto) consent?: ConsentDto;
  @IsOptional() @IsObject() fields?: Record<string, unknown>;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => MessageDto)
  messages?: MessageDto[];
  @IsOptional() @IsBoolean() ended?: boolean;
}
class IntakeDto {
  @IsOptional() @IsString() @Matches(ID) sessionId?: string;
  @IsString() @MaxLength(50) customerName!: string;
  @IsString() @MaxLength(20) phone!: string;
  @ValidateNested() @Type(() => ConsentDto) consent!: ConsentDto;
  @IsOptional() @IsIn(['HOME', 'OFFICE']) moveType?: 'HOME' | 'OFFICE';
  @IsOptional() @IsDateString() moveDate?: string;
  @IsOptional() @IsString() @MaxLength(200) fromAddr?: string;
  @IsOptional() @IsString() @MaxLength(100) fromAddrDetail?: string;
  @IsOptional() @IsString() @MaxLength(200) toAddr?: string;
  @IsOptional() @IsString() @MaxLength(100) toAddrDetail?: string;
  @IsOptional() @IsString() @MaxLength(1000) memo?: string;
}
class ListQuery {
  @IsOptional() @IsString() @MaxLength(50) q?: string;
  @IsOptional() @IsIn(['chat', 'pending', 'done']) stage?: 'chat' | 'pending' | 'done';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
}

const ipOf = (req: Request) =>
  String(req.headers['cf-connecting-ip'] ?? req.ip ?? req.socket.remoteAddress ?? '');

/**
 * 홈페이지 챗봇 → 우리(공개 주소, 비밀 열쇠 X-Api-Key 필요).
 * 사용 설명서: docs/chatbot-api.md · 명세: GET /api/public/chatbot/openapi.json
 */
@Controller('public/chatbot')
export class ChatbotPublicController {
  constructor(private readonly service: ChatbotService) {}

  /** 명세(OpenAPI) — 열쇠 없이 볼 수 있다 */
  @Public()
  @Get('openapi.json')
  openapi() {
    return CHATBOT_OPENAPI;
  }

  /** 명세 보기 화면(Swagger UI) */
  @Public()
  @Get('docs')
  @Header('Content-Type', 'text/html; charset=utf-8')
  docs() {
    return CHATBOT_DOCS_HTML;
  }

  /** 열쇠·연결 확인 */
  @Public()
  @Get('ping')
  ping(@Headers('x-api-key') key: string, @Req() req: Request) {
    this.service.limit(ipOf(req));
    this.service.assertKey(key);
    return { ok: true, time: new Date().toISOString() };
  }

  /** 대화 저장 — 같은 sessionId로 여러 번 보내면 이어 붙인다 */
  @Public()
  @Put('sessions/:sessionId')
  session(
    @Headers('x-api-key') key: string,
    @Req() req: Request,
    @Param('sessionId') sessionId: string,
    @Body() dto: SessionDto,
    @Headers('x-dry-run') dry?: string,
  ) {
    this.service.limit(ipOf(req));
    this.service.assertKey(key);
    if (!ID.test(sessionId))
      throw new BadRequestException('sessionId는 영문·숫자·_.:- 1~80자로 보내 주세요.');
    return this.service.upsertSession(sessionId, dto, dry === 'true');
  }

  /** 접수 — 날짜·출발지가 있으면 접수, 없으면 상담원 콜백 목록 */
  @Public()
  @Post('intakes')
  @HttpCode(200)
  intake(
    @Headers('x-api-key') key: string,
    @Req() req: Request,
    @Body() dto: IntakeDto,
    @Headers('x-dry-run') dry?: string,
  ) {
    this.service.limit(`intake:${ipOf(req)}`, 30);
    this.service.assertKey(key);
    return this.service.intake(dto, dry === 'true');
  }
}

/** 우리 화면 — 챗봇 상담 목록·대화 보기·전화 온 번호의 대화 */
@Controller('chat-sessions')
export class ChatSessionController {
  constructor(private readonly service: ChatbotService) {}

  @Get()
  @RequirePermissions('LEAD.READ')
  list(@CurrentUser() user: AuthPrincipal, @Query() q: ListQuery) {
    return this.service.list(q, user);
  }

  @Get('by-phone/:phone')
  @RequirePermissions('LEAD.READ')
  byPhone(@CurrentUser() user: AuthPrincipal, @Param('phone') phone: string) {
    return this.service.byPhone(phone, user);
  }

  @Get(':id')
  @RequirePermissions('LEAD.READ')
  detail(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.detail(id, user);
  }
}
