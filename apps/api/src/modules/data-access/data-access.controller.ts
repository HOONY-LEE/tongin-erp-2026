import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  StreamableFile,
} from '@nestjs/common';
import type { AuthPrincipal } from '@tongin/shared';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { EXPORT_TYPES, type ExportCell } from '../../common/util/table-file';
import { DATA_ACCESS_MINUTES, DataAccessService, TABLE_EXPORT_LIMITS } from './data-access.service';

class RequestDto {
  @IsString() @MaxLength(500) reason!: string;
  @IsInt() @IsIn(DATA_ACCESS_MINUTES) minutes!: number;
  @IsOptional() @IsString() @MaxLength(100) menu?: string;
}
class DecideDto {
  @IsBoolean() approve!: boolean;
  @IsOptional() @IsInt() @IsIn(DATA_ACCESS_MINUTES) minutes?: number;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

class TableExportDto {
  @IsString() @MaxLength(100) @Matches(/^\/[\w/-]*$/) menu!: string;
  @IsString() @MaxLength(60) what!: string;
  @IsString() @MaxLength(500) reason!: string;
  @IsBoolean() unmask!: boolean;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsArray()
  @ArrayMaxSize(TABLE_EXPORT_LIMITS.columns)
  @IsString({ each: true })
  headers!: string[];
  @IsArray() @ArrayMaxSize(TABLE_EXPORT_LIMITS.rows) rows!: ExportCell[][];
}
class FileQuery {
  @IsIn(['csv', 'xlsx']) format!: 'csv' | 'xlsx';
}

/** 1년 지난 데이터 열람·고객 정보 내보내기 요청과 승인 */
@Controller('data-access')
export class DataAccessController {
  constructor(private readonly service: DataAccessService) {}

  /** 내 상태 — 로그인한 누구나 */
  @Get('me')
  mine(@CurrentUser() user: AuthPrincipal) {
    return this.service.mine(user);
  }

  @Post('requests')
  request(@CurrentUser() user: AuthPrincipal, @Body() dto: RequestDto) {
    return this.service.request(user, dto);
  }

  @Post('requests/:id/cancel')
  cancel(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.cancel(user, id);
  }

  /** 표 내보내기 승인 요청 — 누구나 자기 화면의 표로 */
  @Post('exports')
  requestTable(@CurrentUser() user: AuthPrincipal, @Body() dto: TableExportDto) {
    return this.service.requestTable(user, dto);
  }

  /** 이 화면에서 내가 요청한 내보내기 */
  @Get('exports')
  myExports(@CurrentUser() user: AuthPrincipal, @Query('menu') menu = '') {
    return this.service.myExports(user, menu);
  }

  @Get('exports/:id/file')
  async tableFile(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: FileQuery,
  ) {
    return new StreamableFile(await this.service.tableFile(user, id, q.format), {
      type: EXPORT_TYPES[q.format],
    });
  }

  @Get('requests')
  @RequirePermissions('DATA_ACCESS.APPROVE')
  list(@Query('status') status?: string) {
    return this.service.list(status);
  }

  @Post('requests/:id/decide')
  @RequirePermissions('DATA_ACCESS.APPROVE')
  decide(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecideDto,
  ) {
    return this.service.decide(user, id, dto);
  }
}
