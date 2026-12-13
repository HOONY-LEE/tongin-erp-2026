import { Body, Controller, Get, Put } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { CS_TIME_RE, type AuthPrincipal } from '@tongin/shared';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { CsSettingService } from './cs-setting.service';

class WindowDto {
  @Matches(CS_TIME_RE) from!: string;
  @Matches(CS_TIME_RE) to!: string;
}
class AiDto {
  @IsString() @MaxLength(16000) instructions!: string;
  @IsBoolean() greeting!: boolean;
  @IsString() @MaxLength(100) idlePrompt!: string;
}
class CsSettingDto {
  @IsIn(['AUTO', 'STAFF', 'AI']) mode!: 'AUTO' | 'STAFF' | 'AI';
  @IsOptional() @ValidateNested() @Type(() => WindowDto) weekday!: WindowDto | null;
  @IsOptional() @ValidateNested() @Type(() => WindowDto) saturday!: WindowDto | null;
  @IsOptional() @ValidateNested() @Type(() => WindowDto) sunday!: WindowDto | null;
  @IsString() @MaxLength(300) msgCallback!: string;
  @IsString() @MaxLength(300) msgBusy!: string;
  @IsOptional() @ValidateNested() @Type(() => AiDto) ai?: AiDto;
}

/** 상담 설정 — 전화 응대 방식·시간표(사람·AI), AI 상담원 문구, 안내 멘트. 상담 설정 그룹·슈퍼관리자만 */
@Controller('cs-settings')
export class CsSettingController {
  constructor(private readonly svc: CsSettingService) {}

  @Get()
  @RequirePermissions('CS_CALL.SETTING')
  get() {
    return this.svc.get();
  }

  @Put()
  @RequirePermissions('CS_CALL.SETTING')
  save(@Body() dto: CsSettingDto, @CurrentUser() p: AuthPrincipal) {
    return this.svc.save(
      {
        ...dto,
        weekday: dto.weekday ?? null,
        saturday: dto.saturday ?? null,
        sunday: dto.sunday ?? null,
      },
      p,
    );
  }
}
