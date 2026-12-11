import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';
import type { AuthPrincipal } from '@tongin/shared';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { AccessLog } from '../../audit/access-log';
import { ESTIMATE_FILE_KINDS, PlannerService } from './planner.service';

class SetVisitDto {
  /** YYYY-MM-DD — null이면 예약 취소 */
  @ValidateIf((o: SetVisitDto) => o.visitDate !== null)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: '방문 날짜를 다시 골라 주세요.' })
  visitDate!: string | null;

  /** HH:mm */
  @IsOptional()
  @ValidateIf((o: SetVisitDto) => o.visitTime !== null)
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: '방문 시각을 다시 골라 주세요.' })
  visitTime?: string | null;
}

/** 견적 첨부 올리기 — 내용은 base64(JSON 본문 한도 30MB 안에서, 한 개 최대 10MB) */
class UploadEstimateFileDto {
  @IsIn(ESTIMATE_FILE_KINDS)
  kind!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  fileName!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(14_000_000) // base64 ≈ 10MB
  data!: string;
}

/**
 * 플래너(견적사원) 앱 API.
 * - 내 접수: /planner/leads (목록·상세·방문 예약)
 * - 견적 첨부: /estimates/:id/files — 플래너 앱이 올리고 CS works가 함께 본다
 */
@Controller()
export class PlannerController {
  constructor(private readonly planner: PlannerService) {}

  @AccessLog('lead', 'LIST')
  @Get('planner/leads')
  @RequirePermissions('LEAD.READ')
  list(@CurrentUser() user: AuthPrincipal, @Query('scope') scope?: string) {
    return this.planner.list(user, scope === 'org' ? 'org' : 'mine');
  }

  @AccessLog('lead', 'VIEW')
  @Get('planner/leads/:id')
  @RequirePermissions('LEAD.READ')
  detail(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.planner.detail(id, user);
  }

  @Put('planner/leads/:id/visit')
  @RequirePermissions('LEAD.UPDATE')
  setVisit(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetVisitDto,
  ) {
    return this.planner.setVisit(id, dto, user);
  }

  @Get('estimates/:id/files')
  @RequirePermissions('ESTIMATE.READ')
  files(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.planner.listFiles(id, user);
  }

  @Post('estimates/:id/files')
  @RequirePermissions('ESTIMATE.UPDATE')
  upload(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UploadEstimateFileDto,
  ) {
    return this.planner.uploadFile(id, dto, user);
  }

  @Delete('estimates/:id/files/:fileId')
  @RequirePermissions('ESTIMATE.UPDATE')
  remove(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
  ) {
    return this.planner.removeFile(id, fileId, user);
  }

  /** 파일 내용 — <img>는 Authorization 헤더를 못 보내므로 화면이 fetch → blob URL로 띄운다 */
  @Get('estimate-files/:id')
  @RequirePermissions('ESTIMATE.READ')
  async file(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const f = await this.planner.fileBytes(id, user);
    res.set({
      'Content-Type': f.mediaType,
      'Content-Length': String(f.bytes.length),
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(f.fileName)}`,
      'Cache-Control': 'private, max-age=86400, immutable',
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(f.bytes);
  }
}
