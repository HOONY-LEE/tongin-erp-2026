import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import type { AuthPrincipal } from '@tongin/shared';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { CsOpsService, kDay, type FollowupKind } from './cs-ops.service';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
class RangeQuery {
  @IsOptional() @Matches(DAY) from?: string;
  @IsOptional() @Matches(DAY) to?: string;
  /** 이 지점의 이사 건수만(마감은 그대로 전부) */
  @IsOptional() @IsUUID('loose') orgUnitId?: string;
}
class ClosureLogQuery {
  @IsOptional() @IsDateString() date?: string;
  @IsOptional() @IsDateString() from?: string;
  @IsOptional() @IsDateString() to?: string;
  @IsOptional() @IsUUID('loose') orgUnitId?: string;
}
class ClosureDto {
  @Matches(DAY) date!: string;
  @IsOptional() @IsUUID('loose') orgUnitId?: string | null;
  @IsOptional() @IsString() @MaxLength(300) memo?: string;
}
class ClosureStatusDto {
  @Matches(DAY) date!: string;
  @IsOptional() @IsUUID('loose') orgUnitId?: string | null;
  @IsIn(['CLOSED', 'OPEN']) status!: 'CLOSED' | 'OPEN';
}
class FollowupQuery {
  @IsIn(['CONFIRM', 'HAPPY']) kind!: FollowupKind;
  @IsOptional() @Matches(DAY) date?: string;
  /** 기간 끝(이사일) — 없으면 date 하루 */
  @IsOptional() @Matches(DAY) to?: string;
}
class FollowupDto {
  @IsUUID('loose') leadId!: string;
  @IsIn(['CONFIRM', 'HAPPY']) kind!: FollowupKind;
  @IsIn(['DONE', 'NO_ANSWER']) result!: 'DONE' | 'NO_ANSWER';
  @IsOptional() @IsString() @MaxLength(1000) memo?: string;
}

/** 이사일 마감 — 지점별 그날 더 받을 수 없음 표시(상담 콘솔 달력·마감 캘린더). 걸기·풀기는 LEAD.CLOSURE(본사 직원·본부장은 모든 지점, 지점장은 자기 지점) */
@Controller('move-closures')
export class MoveClosureController {
  constructor(private readonly ops: CsOpsService) {}

  @Get()
  @RequirePermissions('LEAD.READ')
  list(@CurrentUser() user: AuthPrincipal, @Query() q: RangeQuery) {
    const from = q.from ?? `${kDay().slice(0, 8)}01`;
    return this.ops.closures(user, from, q.to ?? kDay(60), q.orgUnitId);
  }

  /** 마감 기록 — 누가 언제 마감/여유로 바꿨는지 */
  @Get('logs')
  @RequirePermissions('LEAD.READ')
  logs(@CurrentUser() user: AuthPrincipal, @Query() q: ClosureLogQuery) {
    return this.ops.closureLogs(user, q);
  }

  @Post()
  @RequirePermissions('LEAD.CLOSURE')
  add(@CurrentUser() user: AuthPrincipal, @Body() dto: ClosureDto) {
    return this.ops.addClosure(user, dto);
  }

  /** 날짜 상태 — 마감 / 여유 */
  @Post('status')
  @RequirePermissions('LEAD.CLOSURE')
  setStatus(@CurrentUser() user: AuthPrincipal, @Body() dto: ClosureStatusDto) {
    return this.ops.setClosureStatus(user, dto);
  }

  @Delete(':id')
  @RequirePermissions('LEAD.CLOSURE')
  remove(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.ops.removeClosure(user, id);
  }
}

/** 이사 확인콜(2일 전)·해피콜(다음 날) */
@Controller('cs-followups')
export class CsFollowupController {
  constructor(private readonly ops: CsOpsService) {}

  @Get()
  @RequirePermissions('LEAD.CREATE')
  list(@CurrentUser() user: AuthPrincipal, @Query() q: FollowupQuery) {
    return this.ops.followups(user, q.kind, q.date, q.to);
  }

  @Get('counts')
  @RequirePermissions('LEAD.CREATE')
  counts(@CurrentUser() user: AuthPrincipal) {
    return this.ops.followupCounts(user);
  }

  @Post()
  @RequirePermissions('LEAD.CREATE')
  add(@CurrentUser() user: AuthPrincipal, @Body() dto: FollowupDto) {
    return this.ops.addFollowup(user, dto);
  }
}
