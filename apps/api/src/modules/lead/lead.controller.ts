import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { IsString, IsUUID, MaxLength } from 'class-validator';
import { LeadService, type LeadSearch } from './lead.service';
import { LeadTossService } from './lead-toss.service';
import { CancelLeadDto, RejectLeadDto } from './dto/reject-lead.dto';
import { CreateLeadDto } from './dto/create-lead.dto';
import { UpdateLeadDto } from './dto/update-lead.dto';
import { TransitionLeadDto } from './dto/transition-lead.dto';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import type { AuthPrincipal } from '@tongin/shared';
import { AccessLog } from '../../audit/access-log';

class TossLeadDto {
  @IsUUID('loose') orgUnitId!: string;
}

class ChangeSourceDto {
  @IsString() @MaxLength(30) source!: string;
}

class AssignPlannerDto {
  @IsUUID('loose') employeeId!: string;
}

@Controller('leads')
export class LeadController {
  constructor(
    private readonly leadService: LeadService,
    private readonly toss: LeadTossService,
  ) {}

  @AccessLog('lead', 'LIST')
  @Get()
  @RequirePermissions('LEAD.READ')
  findAll(
    @CurrentUser() user: AuthPrincipal,
    @Query('status') status?: string,
    @Query('source') source?: string,
    @Query('orgUnitId') orgUnitId?: string,
  ) {
    return this.leadService.findAll({ status, source, orgUnitId }, user);
  }

  /** 접수 목록 화면 — 필터·검색·상태 탭을 서버에서(목록 + 탭 숫자 + 지역 목록) */
  @AccessLog('lead', 'LIST')
  @Get('search')
  @RequirePermissions('LEAD.READ')
  search(@CurrentUser() user: AuthPrincipal, @Query() q: Record<string, string>) {
    const list = (v?: string) => (v ? v.split(',').filter(Boolean) : undefined);
    const people = (v?: string) =>
      list(v)
        ?.filter((x) => x === 'none' || /^[0-9a-f-]{36}$/i.test(x))
        .slice(0, 200);
    const yn = (v?: string) => (v === 'yes' || v === 'no' ? v : undefined);
    const period = ['createdAt', 'moveDate', 'visitDate'].includes(q.period)
      ? (q.period as LeadSearch['period'])
      : undefined;
    return this.leadService.search(
      {
        q: q.q?.slice(0, 100),
        stage: q.stage,
        period,
        from: q.from,
        to: q.to,
        source: list(q.source),
        serviceLine: list(q.serviceLine),
        fromSido: list(q.fromSido),
        orgUnitId: list(q.org)
          ?.filter((x) => /^[0-9a-f-]{36}$/i.test(x))
          .slice(0, 50),
        owner: yn(q.owner),
        ownerIds: people(q.ownerIds),
        plannerIds: people(q.plannerIds),
        contract: yn(q.contract),
        b2b: q.b2b === 'yes',
        dup: q.dup === 'yes',
        missing: q.missing === 'yes',
        dupOf: /^[0-9a-f-]{36}$/i.test(q.dupOf ?? '') ? q.dupOf : undefined,
      },
      user,
    );
  }

  /** 중복 접수 찾기 — 같은 출발지 주소·서비스 요청일, 또는 같은 전화번호로 이미 들어온 접수 */
  @Get('duplicates')
  @RequirePermissions('LEAD.CREATE')
  duplicates(
    @CurrentUser() user: AuthPrincipal,
    @Query('fromAddr') fromAddr = '',
    @Query('moveDate') moveDate = '',
    @Query('phone') phone = '',
  ) {
    return this.leadService.duplicates(
      fromAddr.slice(0, 300),
      moveDate.slice(0, 10),
      phone.slice(0, 30),
      user,
    );
  }

  /** 취소 기록 — 누가·언제·어떤 고객의 접수를 취소했는지 */
  @AccessLog('lead', 'LIST')
  @Get('cancel-log')
  @RequirePermissions('LEAD.READ')
  cancelLog(@CurrentUser() user: AuthPrincipal, @Query('q') q = '') {
    return this.leadService.changeLog('cancel', user, q.slice(0, 50));
  }

  /** 접수경로 변경 기록 — 누가·언제·어떤 고객의 접수경로를 무엇에서 무엇으로 */
  @AccessLog('lead', 'LIST')
  @Get('source-log')
  @RequirePermissions('LEAD.READ')
  sourceLog(@CurrentUser() user: AuthPrincipal, @Query('q') q = '') {
    return this.leadService.changeLog('source', user, q.slice(0, 50));
  }

  @AccessLog('lead', 'VIEW')
  @Get(':id')
  @RequirePermissions('LEAD.READ')
  findOne(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.leadService.findOne(id, user);
  }

  /** 옛 CS에서 옮긴 기록(금액·메모·품목) — 옛 접수가 아니면 null */
  @AccessLog('lead', 'VIEW')
  @Get(':id/legacy')
  @RequirePermissions('LEAD.READ')
  legacyRecord(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.leadService.legacyRecord(id, user);
  }

  @AccessLog('lead', 'VIEW')
  @Get(':id/case')
  @RequirePermissions('LEAD.READ')
  caseView(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.leadService.caseView(id, user);
  }

  @Post()
  @RequirePermissions('LEAD.CREATE')
  create(@CurrentUser() user: AuthPrincipal, @Body() dto: CreateLeadDto) {
    return this.leadService.create(dto, user);
  }

  @Patch(':id')
  @RequirePermissions('LEAD.UPDATE')
  update(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLeadDto,
  ) {
    return this.leadService.update(id, dto, user);
  }

  @Post(':id/transition')
  @RequirePermissions('LEAD.UPDATE')
  transition(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TransitionLeadDto,
  ) {
    // 취소는 누가·왜를 남겨야 하므로 [접수 취소]로만
    if (dto.to === 'CANCELED')
      throw new BadRequestException('접수 취소는 [접수 취소] 단추로 해 주세요.');
    return this.leadService.transitionTo(id, dto.to, user);
  }

  /** 지점 반려 — 본사로 되돌린다(형태·사유) */
  @Post(':id/reject')
  @RequirePermissions('LEAD.UPDATE')
  reject(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectLeadDto,
  ) {
    return this.leadService.reject(id, dto, user);
  }

  /** 지점에 넘기기 — 출발지에서 가까운 지점 추천(이사 날짜 마감·반려했던 지점 표시) */
  @Get(':id/branch-suggestions')
  @RequirePermissions('LEAD.TOSS')
  branchSuggestions(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.toss.suggestions(id, user);
  }

  /** 지점에 넘기기 — 본사 접수(새 접수·반려 건)를 고른 지점으로. 마감한 지점은 안 된다 */
  @Post(':id/toss')
  @RequirePermissions('LEAD.TOSS')
  tossToBranch(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TossLeadDto,
  ) {
    return this.toss.toss(id, dto.orgUnitId, user);
  }

  /** 작업 토스 — 계약금이 들어온 본사 건을 가맹점에 넘긴다(마감 지점 안 됨) */
  @Post(':id/estimate-toss')
  @RequirePermissions('LEAD.TOSS')
  estimateToss(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TossLeadDto,
  ) {
    return this.toss.estimateToss(id, dto.orgUnitId, user);
  }

  /** 본사 플래너에게 상담 배정 — 재직 중인 본사 직원(순위표는 추천 순서) */
  @Post(':id/assign-planner')
  @RequirePermissions('LEAD.TOSS')
  assignPlanner(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignPlannerDto,
  ) {
    return this.toss.assignPlanner(id, dto.employeeId, user);
  }

  /** 지금 접수경로와 고친 기록 */
  @Get(':id/source')
  @RequirePermissions('LEAD.READ')
  sourceInfo(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.leadService.sourceInfo(id, user);
  }

  /** 접수경로 고치기 — 고객관리부만(기록이 남는다) */
  @Post(':id/source')
  @RequirePermissions('LEAD.SOURCE')
  changeSource(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeSourceDto,
  ) {
    return this.leadService.changeSource(id, dto.source, user);
  }

  /** 접수 취소 — 형태·사유. 고객관리부만 */
  @Post(':id/cancel')
  @RequirePermissions('LEAD.CANCEL')
  cancel(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelLeadDto,
  ) {
    return this.leadService.cancel(id, dto, user);
  }

  // 지우기로 취소 기록을 피해 가지 못하게 취소 권한도 함께 본다
  @Delete(':id')
  @RequirePermissions('LEAD.DELETE', 'LEAD.CANCEL')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.leadService.remove(id, user);
  }
}
