import { Body, Controller, Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import type { AuthPrincipal } from '@tongin/shared';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Public } from '../../auth/decorators/public.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { LeadLinkService } from './lead-link.service';

/** 고객이 고치는 칸 — 서비스에서 한 번 더 확인한다 */
export class PublicLeadEditDto {
  @IsOptional() @IsString() @MaxLength(10) moveDate?: string;
  @IsOptional() @IsString() @MaxLength(10) fromZipcode?: string;
  @IsOptional() @IsString() @MaxLength(200) fromAddr?: string;
  @IsOptional() @IsString() @MaxLength(100) fromAddrDetail?: string;
  @IsOptional() @IsString() @MaxLength(30) fromSido?: string;
  @IsOptional() @IsString() @MaxLength(30) fromSigungu?: string;
  @IsOptional() @IsString() @MaxLength(30) fromDong?: string;
  @IsOptional() @IsString() @MaxLength(10) toZipcode?: string;
  @IsOptional() @IsString() @MaxLength(200) toAddr?: string;
  @IsOptional() @IsString() @MaxLength(100) toAddrDetail?: string;
  @IsOptional() @IsString() @MaxLength(30) toSido?: string;
  @IsOptional() @IsString() @MaxLength(30) toSigungu?: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

/** 접수결과 링크 문자 — 상담원이 보낸다 */
@Controller('leads')
export class LeadLinkController {
  constructor(private readonly links: LeadLinkService) {}

  @Get(':id/result-link')
  @RequirePermissions('LEAD.UPDATE')
  preview(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() principal: AuthPrincipal) {
    return this.links.preview(id, principal);
  }

  @Post(':id/result-link')
  @RequirePermissions('LEAD.UPDATE')
  send(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() principal: AuthPrincipal) {
    return this.links.send(id, principal);
  }
}

/** 고객이 링크로 여는 접수 내용 — 로그인 없이 */
@Controller('public')
export class PublicLeadController {
  constructor(private readonly links: LeadLinkService) {}

  @Public()
  @Get('lead/:token')
  view(@Param('token') token: string) {
    return this.links.publicView(token);
  }

  @Public()
  @Post('lead/:token')
  edit(@Param('token') token: string, @Body() body: PublicLeadEditDto) {
    return this.links.publicEdit(token, body);
  }
}
