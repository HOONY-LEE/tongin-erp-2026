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
} from '@nestjs/common';
import {
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { AuthPrincipal } from '@tongin/shared';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { StatementService } from './statement.service';

class IssueStatementDto {
  @Matches(/^\d{4}-\d{2}$/)
  month!: string;

  @IsOptional()
  @IsArray()
  @IsUUID('loose', { each: true })
  orgUnitIds?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  memo?: string;
}

class LedgerEntryDto {
  @IsUUID('loose')
  orgUnitId!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;

  @IsString()
  @MaxLength(30)
  category!: string;

  /** 원(부가세 포함). 조정이면 음수도 된다 */
  @IsInt()
  @Min(-1_000_000_000)
  @Max(1_000_000_000)
  amount!: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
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

  /** 한 달의 지점별 정산(발행한 것 + 아직 계산만) */
  @Get('statement-month')
  @RequirePermissions('SETTLEMENT.READ')
  monthly(@CurrentUser() user: AuthPrincipal, @Query('month') month: string) {
    return this.service.monthly(month ?? '', user);
  }

  /** 발행 전 미리 보기 */
  @Get('statement-month/:orgUnitId')
  @RequirePermissions('SETTLEMENT.READ')
  preview(
    @CurrentUser() user: AuthPrincipal,
    @Param('orgUnitId', ParseUUIDPipe) orgUnitId: string,
    @Query('month') month: string,
  ) {
    return this.service.preview(orgUnitId, month ?? '', user);
  }

  /** 입금·지급·가맹비·보증금·기타·조정 넣기 */
  @Post('ledger')
  @RequirePermissions('SETTLEMENT.CREATE')
  addEntry(@CurrentUser() user: AuthPrincipal, @Body() dto: LedgerEntryDto) {
    return this.service.addEntry(dto, user);
  }

  @Delete('ledger/:id')
  @RequirePermissions('SETTLEMENT.CREATE')
  removeEntry(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.removeEntry(id, user);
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

  @Post('statements/:id/cancel')
  @RequirePermissions('SETTLEMENT.UPDATE')
  cancel(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.cancel(id, user);
  }
}
