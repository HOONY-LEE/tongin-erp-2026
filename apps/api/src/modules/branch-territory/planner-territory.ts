import { BadRequestException, Body, Controller, Get, Injectable, Put } from '@nestjs/common';
import { territoryCandidates } from '@tongin/shared';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { PrismaService } from '../../prisma/prisma.service';

/** 플래너 담당 영역(시·군·구 → 본사 플래너) — 배분 순위의 플래너만 맡을 수 있다 */
@Injectable()
export class PlannerTerritoryService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.plannerTerritory.findMany({
      select: { sido: true, sigungu: true, employeeId: true },
      orderBy: [{ sido: 'asc' }, { sigungu: 'asc' }],
    });
  }

  async save(items: { sido: string; sigungu: string; employeeId: string | null }[]) {
    const ids = [...new Set(items.map((x) => x.employeeId).filter((x): x is string => !!x))];
    if (ids.length) {
      const ok = await this.prisma.tossRank.count({
        where: { kind: 'PLANNER', employeeId: { in: ids } },
      });
      if (ok !== ids.length)
        throw new BadRequestException(
          '배분 순위에 없는 플래너가 있습니다. 먼저 순위표에 넣어 주세요.',
        );
    }
    await this.prisma.$transaction(
      items.map((x) =>
        x.employeeId
          ? this.prisma.plannerTerritory.upsert({
              where: { sido_sigungu: { sido: x.sido, sigungu: x.sigungu } },
              create: { sido: x.sido, sigungu: x.sigungu, employeeId: x.employeeId },
              update: { employeeId: x.employeeId },
            })
          : this.prisma.plannerTerritory.deleteMany({
              where: { sido: x.sido, sigungu: x.sigungu },
            }),
      ),
    );
    return { ok: true, count: items.length };
  }

  /** 출발지 구역을 맡은 플래너(같은 구역 → 바뀐 이름 순) */
  async resolve(sido?: string | null, sigungu?: string | null): Promise<string | null> {
    const pairs = territoryCandidates(sido ?? undefined, sigungu ?? undefined).map((k) => {
      const [s, g] = k.split('|');
      return { sido: s, sigungu: g };
    });
    if (!pairs.length) return null;
    const rows = await this.prisma.plannerTerritory.findMany({ where: { OR: pairs } });
    for (const p of pairs) {
      const hit = rows.find((r) => r.sido === p.sido && r.sigungu === p.sigungu);
      if (hit) return hit.employeeId;
    }
    return null;
  }
}

class PlannerAreaItemDto {
  @IsString() @MaxLength(10) sido!: string;
  @IsString() @MaxLength(40) sigungu!: string;
  @IsOptional() @IsUUID() employeeId?: string | null;
}
class SavePlannerAreaDto {
  @IsArray()
  @ArrayMaxSize(400)
  @ValidateNested({ each: true })
  @Type(() => PlannerAreaItemDto)
  items!: PlannerAreaItemDto[];
}

/** 플래너 담당 영역 — 담당 영역 지도의 [플래너] 탭. 고치기는 토스 권한(LEAD.TOSS) */
@Controller('planner-territories')
export class PlannerTerritoryController {
  constructor(private readonly service: PlannerTerritoryService) {}

  @Get()
  @RequirePermissions('LEAD.READ')
  list() {
    return this.service.list();
  }

  @Put()
  @RequirePermissions('LEAD.TOSS')
  save(@Body() dto: SavePlannerAreaDto) {
    return this.service.save(
      dto.items.map((x) => ({
        sido: x.sido,
        sigungu: x.sigungu,
        employeeId: x.employeeId ?? null,
      })),
    );
  }
}
