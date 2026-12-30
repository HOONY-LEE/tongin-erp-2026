import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  Param,
  ParseUUIDPipe,
  Put,
  Query,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { IsObject, IsString, Matches, MaxLength } from 'class-validator';
import type { AuthPrincipal } from '@tongin/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';

/** 한 화면에 저장할 수 있는 필터 수 */
const MAX_PER_SCREEN = 30;
const MAX_BYTES = 20_000;

class SaveFilterDto {
  @IsString() @Matches(/^[a-z][a-z-]{1,39}$/) screen!: string;
  @IsString() @MaxLength(30) name!: string;
  @IsObject() values!: Record<string, unknown>;
}

@Injectable()
export class SavedFilterService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string, screen: string) {
    return this.prisma.userSavedFilter.findMany({
      where: { userId, screen },
      select: { id: true, name: true, values: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** 같은 이름이면 덮어쓴다 */
  async save(userId: string, dto: SaveFilterDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('필터 이름을 적어 주세요.');
    if (JSON.stringify(dto.values).length > MAX_BYTES)
      throw new BadRequestException('고른 조건이 너무 많아 저장할 수 없습니다.');
    const key = { userId, screen: dto.screen, name };
    const others = await this.prisma.userSavedFilter.count({
      where: { userId, screen: dto.screen, name: { not: name } },
    });
    if (others >= MAX_PER_SCREEN)
      throw new BadRequestException(
        `필터는 ${MAX_PER_SCREEN}개까지 저장할 수 있습니다. 안 쓰는 것을 지워 주세요.`,
      );
    const values = dto.values as Prisma.InputJsonValue;
    return this.prisma.userSavedFilter.upsert({
      where: { userId_screen_name: key },
      create: { ...key, values },
      update: { values },
      select: { id: true, name: true, values: true },
    });
  }

  async remove(userId: string, id: string) {
    await this.prisma.userSavedFilter.deleteMany({ where: { id, userId } });
  }
}

/** 내가 저장한 목록 필터 — 로그인한 사람 본인 것만(권한 없이) */
@Controller('me/filters')
export class SavedFilterController {
  constructor(private readonly filters: SavedFilterService) {}

  @Get()
  list(@CurrentUser() user: AuthPrincipal, @Query('screen') screen = '') {
    return this.filters.list(user.userId, String(screen));
  }

  @Put()
  save(@CurrentUser() user: AuthPrincipal, @Body() dto: SaveFilterDto) {
    return this.filters.save(user.userId, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.filters.remove(user.userId, id);
  }
}

@Module({ controllers: [SavedFilterController], providers: [SavedFilterService] })
export class SavedFilterModule {}
