import { Body, Controller, Get, Param, ParseEnumPipe, Put } from '@nestjs/common';
import type { AuthPrincipal } from '@tongin/shared';
import { ArrayMaxSize, IsArray, IsUUID } from 'class-validator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { LeadTossService, TossRankService, type TossRankKind } from './lead-toss.service';

class SetRanksDto {
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('loose', { each: true })
  ids!: string[];
}

enum Kind {
  BRANCH = 'BRANCH',
  PLANNER = 'PLANNER',
}

/** 배정 순위표 — 가맹점 순위·본사 플래너 순위. 넘기기 창에서 보고 고친다 */
@Controller('toss-ranks')
export class TossRankController {
  constructor(private readonly service: TossRankService) {}

  @Get(':kind')
  @RequirePermissions('LEAD.TOSS')
  list(@Param('kind', new ParseEnumPipe(Kind)) kind: TossRankKind) {
    return this.service.list(kind);
  }

  @Get(':kind/candidates')
  @RequirePermissions('LEAD.TOSS')
  candidates(@Param('kind', new ParseEnumPipe(Kind)) kind: TossRankKind) {
    return this.service.candidates(kind);
  }

  @Put(':kind')
  @RequirePermissions('LEAD.TOSS')
  set(
    @CurrentUser() user: AuthPrincipal,
    @Param('kind', new ParseEnumPipe(Kind)) kind: TossRankKind,
    @Body() dto: SetRanksDto,
  ) {
    return this.service.set(user, kind, dto.ids);
  }
}

enum QueueKind {
  CONSULT = 'CONSULT',
  ESTIMATE = 'ESTIMATE',
}

/** 견적·작업 토스 메뉴 — 넘길 차례인 본사 접수 */
@Controller('toss-queue')
export class TossQueueController {
  constructor(private readonly service: LeadTossService) {}

  @Get(':kind')
  @RequirePermissions('LEAD.TOSS')
  list(
    @CurrentUser() user: AuthPrincipal,
    @Param('kind', new ParseEnumPipe(QueueKind)) kind: 'CONSULT' | 'ESTIMATE',
  ) {
    return this.service.queue(kind, user);
  }
}
