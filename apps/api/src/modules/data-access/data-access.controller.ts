import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import type { AuthPrincipal } from '@tongin/shared';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { DATA_ACCESS_MINUTES, DataAccessService } from './data-access.service';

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

/** 1년 지난 데이터 열람 요청·승인 */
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
