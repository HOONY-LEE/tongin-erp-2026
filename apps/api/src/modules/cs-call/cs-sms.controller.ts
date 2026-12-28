import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { AuthPrincipal } from '@tongin/shared';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { CsSmsExportService, type SmsExportParams } from './cs-sms-export.service';
import { CsSmsService } from './cs-sms.service';

class TemplateDto {
  @IsOptional() @IsUUID('loose') id?: string;
  @IsString() @MinLength(1) @MaxLength(40) title!: string;
  @IsString() @MinLength(1) @MaxLength(2000) body!: string;
  @IsOptional() @IsBoolean() shared?: boolean;
}
class SendDto {
  @IsString() @MinLength(8) @MaxLength(20) phone!: string;
  @IsString() @MinLength(1) @MaxLength(2000) body!: string;
  @IsOptional() @IsString() @MaxLength(40) title?: string;
  @IsOptional() @IsUUID('loose') callId?: string;
}

class SmsFilterQuery {
  @IsOptional() @IsIn(['mine', 'all']) scope?: 'mine' | 'all';
  /** 화면 필터(FilterButton) 값 JSON */
  @IsOptional() @IsString() @MaxLength(4000) f?: string;
  /** 검색어(번호·제목·본문·고객명) */
  @IsOptional() @IsString() @MaxLength(100) q?: string;
}
class HistoryQuery extends SmsFilterQuery {
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) from?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) to?: string;
}
class ExportDto extends SmsFilterQuery {
  @Matches(/^\d{4}-\d{2}-\d{2}$/) from!: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) to!: string;
  /** '1'이면 고객명·전화번호를 가리지 않고 */
  @IsOptional() @IsIn(['0', '1']) unmask?: '0' | '1';
}
class ExportFileQuery extends ExportDto {
  @IsIn(['csv', 'xlsx']) format!: 'csv' | 'xlsx';
}
class ApprovedFileQuery {
  @IsIn(['csv', 'xlsx']) format!: 'csv' | 'xlsx';
}
class ExportRequestDto extends ExportDto {
  @IsString() @MinLength(2) @MaxLength(500) reason!: string;
}
const params = ({ scope, from, to, f, q, unmask }: ExportDto): SmsExportParams => ({
  scope,
  from,
  to,
  f,
  q,
  unmask: unmask === '1',
});

/** 상담 콘솔 문자 — 템플릿과 보내기 */
@Controller('cs-sms')
export class CsSmsController {
  constructor(
    private readonly svc: CsSmsService,
    private readonly exports: CsSmsExportService,
  ) {}

  @Get('templates')
  @RequirePermissions('LEAD.CREATE')
  templates(@CurrentUser() user: AuthPrincipal) {
    return this.svc.templates(user);
  }

  @Post('templates')
  @RequirePermissions('LEAD.CREATE')
  save(@CurrentUser() user: AuthPrincipal, @Body() dto: TemplateDto) {
    return this.svc.saveTemplate(user, dto);
  }

  @Delete('templates/:id')
  @RequirePermissions('LEAD.CREATE')
  remove(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.svc.deleteTemplate(user, id);
  }

  @Get('status')
  @RequirePermissions('LEAD.CREATE')
  status() {
    return this.svc.status();
  }

  /** 보낸 문자 내역 — 기본은 내가 보낸 것. '전체'는 상담 콘솔 전체 보기 권한 */
  @Get('history')
  @RequirePermissions('LEAD.CREATE')
  history(@CurrentUser() user: AuthPrincipal, @Query() q: HistoryQuery) {
    return this.svc.history(user, q);
  }

  // ── 내보내기 — 가리지 않거나 1년치 이상이면 대표 승인 ──

  /** 몇 건인지, 승인이 필요한지 */
  @Get('export/check')
  @RequirePermissions('LEAD.CREATE')
  exportCheck(@CurrentUser() user: AuthPrincipal, @Query() q: ExportDto) {
    return this.exports.check(user, params(q));
  }

  @Get('export/requests')
  @RequirePermissions('LEAD.CREATE')
  exportRequests(@CurrentUser() user: AuthPrincipal) {
    return this.exports.mine(user);
  }

  @Post('export/requests')
  @RequirePermissions('LEAD.CREATE')
  exportRequest(@CurrentUser() user: AuthPrincipal, @Body() dto: ExportRequestDto) {
    return this.exports.request(user, params(dto), dto.reason);
  }

  @Get('export/file')
  @RequirePermissions('LEAD.CREATE')
  exportFile(
    @CurrentUser() user: AuthPrincipal,
    @Query() q: ExportFileQuery,
    @Res() res: Response,
  ) {
    return this.exports.direct(user, params(q), q.format, res);
  }

  @Get('export/requests/:id/file')
  @RequirePermissions('LEAD.CREATE')
  exportApproved(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ApprovedFileQuery,
    @Res() res: Response,
  ) {
    return this.exports.approved(user, id, q.format, res);
  }

  @Post('send')
  @RequirePermissions('LEAD.CREATE')
  send(@CurrentUser() user: AuthPrincipal, @Body() dto: SendDto) {
    return this.svc.send(user, dto);
  }
}
