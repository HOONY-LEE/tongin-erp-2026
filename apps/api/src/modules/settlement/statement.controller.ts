import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  IsArray,
  IsBoolean,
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
import { Public } from '../../auth/decorators/public.decorator';
import { StatementService } from './statement.service';

class IssueStatementDto {
  @Matches(/^\d{4}-\d{2}$/)
  month!: string;

  /** 정산 기간의 시작 — 비우면 앞 정산서가 끝난 다음 날 */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  /** 시작보다 앞서 생긴 건은 넣지 않기 */
  @IsOptional()
  @IsBoolean()
  skipEarlier?: boolean;

  /** 정산 기간의 끝 — 비우면 그 달 말일 */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  until?: string;

  @IsOptional()
  @IsArray()
  @IsUUID('loose', { each: true })
  orgUnitIds?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  memo?: string;
}

class LedgerEntryEditDto {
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

  /** 결제정보 */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  paymentInfo?: string;
}

class LedgerEntryDto extends LedgerEntryEditDto {
  @IsUUID('loose')
  orgUnitId!: string;
}

/** 가맹점 정산서(토스수수료·이사수수료) — 가맹점 정산 메뉴 */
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
  monthly(
    @CurrentUser() user: AuthPrincipal,
    @Query('month') month: string,
    @Query('until') until?: string,
  ) {
    return this.service.monthly(month ?? '', user, until);
  }

  /** 발행 전 미리 보기 */
  @Get('statement-month/:orgUnitId')
  @RequirePermissions('SETTLEMENT.READ')
  preview(
    @CurrentUser() user: AuthPrincipal,
    @Param('orgUnitId', ParseUUIDPipe) orgUnitId: string,
    @Query('month') month: string,
    @Query('until') until?: string,
    @Query('from') from?: string,
    @Query('skipEarlier') skipEarlier?: string,
  ) {
    return this.service.preview(orgUnitId, month ?? '', user, until, {
      from: from || undefined,
      skipEarlier: skipEarlier === '1',
    });
  }

  /** 가맹점 정산 — 지점 목록(마지막 잔액) */
  @Get('ledger-branches')
  @RequirePermissions('SETTLEMENT.READ')
  ledgerBranches(@CurrentUser() user: AuthPrincipal) {
    return this.service.ledgerBranches(user);
  }

  /** 한 지점의 정산 내역 */
  @Get('ledger/:orgUnitId')
  @RequirePermissions('SETTLEMENT.READ')
  ledger(@CurrentUser() user: AuthPrincipal, @Param('orgUnitId', ParseUUIDPipe) orgUnitId: string) {
    return this.service.ledger(orgUnitId, user);
  }

  /** 입금·지급·가맹비·보증금·기타·조정 넣기 */
  @Post('ledger')
  @RequirePermissions('SETTLEMENT.CREATE')
  addEntry(@CurrentUser() user: AuthPrincipal, @Body() dto: LedgerEntryDto) {
    return this.service.addEntry(dto, user);
  }

  @Patch('ledger/:id')
  @RequirePermissions('SETTLEMENT.CREATE')
  updateEntry(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LedgerEntryEditDto,
  ) {
    return this.service.updateEntry(id, dto, user);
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

  /** 지점에 보낼 문자 미리 보기 */
  @Get('statements/:id/send')
  @RequirePermissions('SETTLEMENT.CREATE')
  sendPreview(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.sendPreview(id, user);
  }

  @Post('statements/:id/send')
  @RequirePermissions('SETTLEMENT.CREATE')
  send(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.send(id, user);
  }

  @Post('statements/:id/cancel')
  @RequirePermissions('SETTLEMENT.UPDATE')
  cancel(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.cancel(id, user);
  }
}

/** 지점이 문자 링크로 여는 정산서 — 로그인 없이 */
@Controller('public')
export class PublicStatementController {
  constructor(private readonly service: StatementService) {}

  @Public()
  @Get('statement/:token')
  view(@Param('token') token: string) {
    return this.service.publicView(token);
  }
}
