import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { IsArray, IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import type { AuthPrincipal } from '@tongin/shared';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { StatementService } from './statement.service';

class IssueStatementDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  cutoff?: string;

  @IsOptional()
  @IsArray()
  @IsUUID('loose', { each: true })
  orgUnitIds?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  memo?: string;
}

/** 가맹점 정산서(토스수수료·이사수수료) — 가맹점 관리 > 정산 */
@Controller('settlements')
export class StatementController {
  constructor(private readonly service: StatementService) {}

  @Get('statement-setting')
  @RequirePermissions('SETTLEMENT.READ')
  getSetting(@CurrentUser() user: AuthPrincipal) {
    return this.service.getSetting(user);
  }

  /** 모양은 서비스가 맞춘다(잘못된 값은 기본값으로) */
  @Put('statement-setting')
  @RequirePermissions('SETTLEMENT.SETTING')
  saveSetting(@CurrentUser() user: AuthPrincipal, @Body() body: Record<string, unknown>) {
    return this.service.saveSetting(body, user);
  }

  @Get('pending')
  @RequirePermissions('SETTLEMENT.READ')
  pending(@CurrentUser() user: AuthPrincipal, @Query('cutoff') cutoff?: string) {
    return this.service.pending(cutoff, user);
  }

  @Get('pending/:orgUnitId')
  @RequirePermissions('SETTLEMENT.READ')
  pendingOf(
    @CurrentUser() user: AuthPrincipal,
    @Param('orgUnitId', ParseUUIDPipe) orgUnitId: string,
    @Query('cutoff') cutoff?: string,
  ) {
    return this.service.pendingOf(orgUnitId, cutoff, user);
  }

  @Get('statements')
  @RequirePermissions('SETTLEMENT.READ')
  list(@CurrentUser() user: AuthPrincipal) {
    return this.service.list(user);
  }

  @Post('statements')
  @RequirePermissions('SETTLEMENT.CREATE')
  issue(@CurrentUser() user: AuthPrincipal, @Body() dto: IssueStatementDto) {
    return this.service.issue(dto, user);
  }

  @Get('statements/:id')
  @RequirePermissions('SETTLEMENT.READ')
  get(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(id, user);
  }

  @Post('statements/:id/paid')
  @RequirePermissions('SETTLEMENT.UPDATE')
  paid(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.setPaid(id, true, user);
  }

  @Post('statements/:id/unpaid')
  @RequirePermissions('SETTLEMENT.UPDATE')
  unpaid(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.setPaid(id, false, user);
  }

  @Post('statements/:id/cancel')
  @RequirePermissions('SETTLEMENT.UPDATE')
  cancel(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.cancel(id, user);
  }
}
