import { Body, Controller, Get, Post, Put } from '@nestjs/common';
import { IsNumber, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import type { AuthPrincipal } from '@tongin/shared';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { AssignRuleService } from './assign-rule.service';

class PreviewDto {
  @IsString() @MaxLength(30) sido!: string;
  @IsOptional() @IsString() @MaxLength(30) sigungu?: string;
  @IsOptional() @IsString() @MaxLength(30) dong?: string;
  @IsOptional() @IsString() @MaxLength(200) addr?: string;
  @IsOptional() @IsNumber() lat?: number;
  @IsOptional() @IsNumber() lng?: number;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) moveDate?: string;
  @IsOptional() @IsString() @MaxLength(40) at?: string;
  /** 저장 안 한 규칙으로 시험할 때 */
  @IsOptional() rule?: unknown;
}

/** 배정 관리 — 자동 배정 시간·순서, 견적·작업 토스 규칙. 배정·마감 관리 그룹(본부장)·슈퍼관리자 */
@Controller('assign-rules')
export class AssignRuleController {
  constructor(private readonly svc: AssignRuleService) {}

  @Get()
  @RequirePermissions('LEAD.ASSIGN_RULE')
  get() {
    return this.svc.get();
  }

  /** 규칙 전체를 받아 검사해서 저장(본문 검사는 서비스의 normalizeAssignRule) */
  @Put()
  @RequirePermissions('LEAD.ASSIGN_RULE')
  save(@Body() body: unknown, @CurrentUser() p: AuthPrincipal) {
    return this.svc.save(body, p);
  }

  @Post('preview')
  @RequirePermissions('LEAD.ASSIGN_RULE')
  preview(@Body() dto: PreviewDto) {
    return this.svc.preview(dto);
  }
}
