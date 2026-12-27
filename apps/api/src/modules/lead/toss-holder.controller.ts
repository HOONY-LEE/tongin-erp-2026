import { Body, Controller, Get, Put } from '@nestjs/common';
import type { AuthPrincipal } from '@tongin/shared';
import { ArrayMaxSize, IsArray, IsUUID } from 'class-validator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { TossHolderService } from './lead-toss.service';

class SetHoldersDto {
  @IsArray()
  @ArrayMaxSize(50)
  @IsUUID('loose', { each: true })
  employeeIds!: string[];
}

/** 토스 권한(누가 본사 접수를 지점에 넘길 수 있는지) — 대표가 정한다 */
@Controller('toss-holders')
export class TossHolderController {
  constructor(private readonly service: TossHolderService) {}

  @Get()
  @RequirePermissions('LEAD.TOSS_GRANT')
  list() {
    return this.service.list();
  }

  @Get('candidates')
  @RequirePermissions('LEAD.TOSS_GRANT')
  candidates() {
    return this.service.candidates();
  }

  @Put()
  @RequirePermissions('LEAD.TOSS_GRANT')
  set(@CurrentUser() user: AuthPrincipal, @Body() dto: SetHoldersDto) {
    return this.service.set(user, dto.employeeIds);
  }
}
