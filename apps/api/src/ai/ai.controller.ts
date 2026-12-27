import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import {
  AI_ATTACHMENT_MAX_BYTES,
  AI_ATTACHMENT_MAX_COUNT,
  type AuthPrincipal,
} from '@tongin/shared';
import { RequirePermissions } from '../auth/decorators/require-permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AiService, ATTACHMENT_TYPES, TITLE_INPUT_MAX } from './ai.service';
import { AiFiles, contentDisposition } from './ai-files.service';
import { AccessLog } from '../audit/access-log';

/** 첨부 — 이미지(png·jpg·gif·webp), PDF, 텍스트(txt·csv·json·md). 내용은 base64 */
class AttachmentInput {
  @IsString()
  @MaxLength(200)
  name!: string;

  @IsIn(ATTACHMENT_TYPES)
  mediaType!: string;

  @IsString()
  @MaxLength(Math.ceil((AI_ATTACHMENT_MAX_BYTES * 4) / 3) + 100) // base64
  data!: string;
}

class SendMessageDto {
  @IsString()
  @MaxLength(4000)
  text!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(AI_ATTACHMENT_MAX_COUNT)
  @ValidateNested({ each: true })
  @Type(() => AttachmentInput)
  attachments?: AttachmentInput[];

  /** 이 대화에 쓸 Claude 모델 — 닫힌 모델·모르는 값은 서버가 기본 모델(Sonnet)로 바꾼다 */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  model?: string;
}

/** 대화 제목 바꾸기 — 1~60자 */
class RenameDto {
  @IsString()
  @MinLength(1)
  @MaxLength(TITLE_INPUT_MAX)
  title!: string;
}

class DecisionInput {
  @IsString()
  toolUseId!: string;

  @IsBoolean()
  approve!: boolean;

  /** 문자 발송 — 직원이 고친 받는 사람 */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(300)
  @IsUUID('loose', { each: true })
  customerIds?: string[];

  /** 문자 발송 — 직원이 고친 본문 */
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  message?: string;
}

class DecideDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => DecisionInput)
  decisions!: DecisionInput[];
}

/**
 * AIX-03: AI 비서. 대화는 사용자 본인 것만 보이고, 도구는 본인 권한으로 실행된다.
 * 응답이 오래 걸릴 수 있다(모델이 도구를 여러 번 오가며 처리) — 화면은 기다리는 동안 진행 표시.
 */
@Controller('ai')
@RequirePermissions('AI.USE')
export class AiController {
  constructor(
    private readonly ai: AiService,
    private readonly files: AiFiles,
  ) {}

  @Get('status')
  status(@CurrentUser() user: AuthPrincipal) {
    return this.ai.status(user.userId);
  }

  @Get('tools')
  tools(@CurrentUser() user: AuthPrincipal) {
    return this.ai.catalogFor(user);
  }

  /** 승인 카드에서 받는 사람 더하기 — 내 범위 고객 검색 */
  @Get('customers')
  customers(@CurrentUser() user: AuthPrincipal, @Query('q') q = '') {
    return this.ai.findCustomers(q, user);
  }

  @Get('conversations')
  list(@CurrentUser() user: AuthPrincipal) {
    return this.ai.list(user.userId);
  }

  @Post('conversations')
  create(@CurrentUser() user: AuthPrincipal) {
    return this.ai.create(user.userId);
  }

  @Get('conversations/:id')
  get(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.ai.view(id, user.userId);
  }

  @Patch('conversations/:id')
  rename(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RenameDto,
  ) {
    return this.ai.rename(id, user.userId, dto.title);
  }

  @Delete('conversations/:id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.ai.remove(id, user.userId);
  }

  @Post('conversations/:id/messages')
  send(
    @CurrentUser() user: AuthPrincipal,
    @Headers('authorization') authorization: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.ai.send(
      id,
      dto.text,
      { principal: user, authorization },
      dto.attachments ?? [],
      dto.model,
    );
  }

  @Post('conversations/:id/decisions')
  decide(
    @CurrentUser() user: AuthPrincipal,
    @Headers('authorization') authorization: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecideDto,
  ) {
    return this.ai.decide(id, dto.decisions, { principal: user, authorization });
  }

  @Post('conversations/:id/retry')
  retry(
    @CurrentUser() user: AuthPrincipal,
    @Headers('authorization') authorization: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.ai.retry(id, { principal: user, authorization });
  }

  /** AI가 만든 파일 내려받기(엑셀·PDF·CSV·차트) — 내 대화의 파일만 */
  @AccessLog('ai-file', 'EXPORT')
  @Get('files/:id')
  async file(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const f = await this.files.get(id, user.userId);
    res.set({
      'Content-Type': f.mediaType,
      'Content-Disposition': contentDisposition(f.name),
      'Content-Length': String(f.bytes.length),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(f.bytes);
  }
}
