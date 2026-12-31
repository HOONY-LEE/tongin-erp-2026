import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import type { AuthPrincipal, MenuLayout, MenuTargetKind } from '@tongin/shared';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { MenuService } from './menu.service';

class TargetDto {
  @IsIn(['ORG', 'ROLE', 'POSITION', 'USER'])
  kind!: MenuTargetKind;

  @IsUUID('loose')
  targetId!: string;
}

class ProfileDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  description?: string | null;

  @IsOptional()
  @IsObject()
  layout?: MenuLayout;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(9999)
  priority?: number;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => TargetDto)
  targets?: TargetDto[];
}

/** 사이드바 메뉴 — 내 메뉴(권한 없이) + 관리자 메뉴 구성(MENU.*) */
@Controller('menus')
export class MenuController {
  constructor(private readonly menus: MenuService) {}

  @Get('me')
  me(@CurrentUser() user: AuthPrincipal) {
    return this.menus.layoutFor(user);
  }

  @Get('profiles')
  @RequirePermissions('MENU.READ')
  list() {
    return this.menus.list();
  }

  @Get('profiles/:id')
  @RequirePermissions('MENU.READ')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.menus.get(id);
  }

  @Post('profiles')
  @RequirePermissions('MENU.CREATE')
  create(@Body() dto: ProfileDto) {
    return this.menus.create(dto);
  }

  @Patch('profiles/:id')
  @RequirePermissions('MENU.UPDATE')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ProfileDto) {
    return this.menus.update(id, dto);
  }

  @Delete('profiles/:id')
  @RequirePermissions('MENU.DELETE')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.menus.remove(id);
  }

  @Get('preview/:userId')
  @RequirePermissions('MENU.READ')
  preview(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.menus.previewFor(userId);
  }
}
