import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  SUPPORT_TICKET_STATUS,
  type AuthPrincipal,
  type SupportTicketStatus,
} from '@tongin/shared';
import { SupportService } from './support.service';
import {
  CreateAsCategoryDto,
  CreateTicketDto,
  UpdateAsCategoryDto,
  UpdateTicketDto,
  AddTicketLogDto,
  AssignTicketDto,
} from './dto/support.dto';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { AccessLog } from '../../audit/access-log';

@Controller('support-tickets')
export class SupportController {
  constructor(private readonly service: SupportService) {}

  @AccessLog('support', 'LIST')
  @Get()
  @RequirePermissions('SUPPORT.READ')
  findAll(
    @CurrentUser() user: AuthPrincipal,
    @Query('kind') kind?: string,
    @Query('status') status?: string,
    @Query('f') f?: string,
    @Query('q') q?: string,
  ) {
    return this.service.findAll(kind, status, user, f, q);
  }

  /** 고객의 접수(견적건) — A/S 접수 창의 '관련 접수' */
  @Get('customer-leads')
  @RequirePermissions('SUPPORT.CREATE')
  customerLeads(
    @CurrentUser() user: AuthPrincipal,
    @Query('customerId', ParseUUIDPipe) customerId: string,
  ) {
    return this.service.customerLeads(customerId, user);
  }

  /** 접수 유형(쓰는 것만) — 접수 창에서 고른다. 고치기는 공통 코드(관리자) */
  @Get('categories')
  @RequirePermissions('SUPPORT.READ')
  categories() {
    return this.service.categories();
  }

  /** 접수 유형 관리(숨긴 것 포함) — 'A/S 접수 유형 설정' 권한 */
  @Get('categories/manage')
  @RequirePermissions('SUPPORT.MANAGE')
  manageCategories() {
    return this.service.manageCategories();
  }

  @Post('categories')
  @RequirePermissions('SUPPORT.MANAGE')
  createCategory(@Body() dto: CreateAsCategoryDto) {
    return this.service.createCategory(dto);
  }

  @Patch('categories/:id')
  @RequirePermissions('SUPPORT.MANAGE')
  updateCategory(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAsCategoryDto) {
    return this.service.updateCategory(id, dto);
  }

  @AccessLog('support', 'VIEW')
  @Get(':id')
  @RequirePermissions('SUPPORT.READ')
  findOne(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id, user);
  }

  @Post()
  @RequirePermissions('SUPPORT.CREATE')
  create(@CurrentUser() user: AuthPrincipal, @Body() dto: CreateTicketDto) {
    return this.service.create(dto, user);
  }

  @Patch(':id')
  @RequirePermissions('SUPPORT.UPDATE')
  update(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTicketDto,
  ) {
    return this.service.update(id, dto, user);
  }

  /** 처리 기록 사진 — <img>는 로그인 정보를 못 보내므로 화면이 받아서 띄운다 */
  @Get('photos/:photoId')
  @RequirePermissions('SUPPORT.READ')
  async photo(
    @CurrentUser() user: AuthPrincipal,
    @Param('photoId', ParseUUIDPipe) photoId: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const p = await this.service.logPhoto(photoId, user);
    res.set({
      'Content-Type': p.mediaType,
      'Content-Length': String(p.bytes.length),
      'Cache-Control': 'private, max-age=86400, immutable',
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(p.bytes);
  }

  /** 처리 기록 — 접수·메모·상태·담당자 변경을 시간순으로 */
  @Get(':id/logs')
  @RequirePermissions('SUPPORT.READ')
  logs(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.logs(id, user);
  }

  @Post(':id/logs')
  @RequirePermissions('SUPPORT.UPDATE')
  addLog(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddTicketLogDto,
  ) {
    return this.service.addLog(id, dto, user);
  }

  /** 담당자로 고를 수 있는 직원 */
  @Get(':id/assignees')
  @RequirePermissions('SUPPORT.UPDATE')
  assignees(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.assignees(id, user);
  }

  @Post(':id/assignee')
  @RequirePermissions('SUPPORT.UPDATE')
  assign(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignTicketDto,
  ) {
    return this.service.assign(id, dto.assigneeEmpId ?? null, user);
  }

  @Post(':id/transition')
  @RequirePermissions('SUPPORT.UPDATE')
  transition(
    @CurrentUser() user: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('to') to: string,
  ) {
    if (!(SUPPORT_TICKET_STATUS as readonly string[]).includes(to)) {
      throw new BadRequestException(
        `상태는 ${SUPPORT_TICKET_STATUS.join(' | ')} 중 하나여야 합니다.`,
      );
    }
    return this.service.transition(id, to as SupportTicketStatus, user);
  }
}
