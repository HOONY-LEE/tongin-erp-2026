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

export interface AreaRankHit {
  sido: string;
  sigungu: string;
  /** 맞은 동(없으면 null) */
  dong: string | null;
  /** dong: 그 동의 순위표 · gu: 구 전체 순위표 · mixed: 동을 몰라 그 구의 동 순위표들을 합친 것 */
  level: 'dong' | 'gu' | 'mixed';
  items: { rank: number; orgUnitId: string | null; employeeId: string | null }[];
}

/**
 * 지역별 토스 순위 — 시·군·구(또는 동)마다 1순위·2순위…(가맹점이나 본사 플래너).
 * 옛 CS의 지역별 순위표(TossAreaBelong)와 같은 구조. 동 줄이 있으면 동이 먼저, 그 뒤에 구 전체 순위.
 */
/**
 * 동 이름 쪼개기 — 순위표는 행정동('성수1가1동'·'금호1가동'·'행당1동'·'한강로동'),
 * 주소 검색은 법정동('성수동1가'·'금호동1가'·'행당동'·'한강로2가')이라 뿌리와 '몇 가'로 맞춘다.
 */
function dongParts(name: string): { stem: string; ga: string | null } {
  const ga = /([0-9])가/.exec(name)?.[1] ?? null;
  const stem = name
    .replace(/[0-9]가/g, '')
    .replace(/[0-9]/g, '')
    .replace(/동/g, '');
  return { stem, ga };
}
/** 순위표의 동 중 이 동(법정동·행정동)에 해당하는 것 — 뿌리가 같고(또는 포함) '몇 가'가 맞는 쪽 먼저 */
export function matchDong(dongs: string[], name: string): string | null {
  const w = dongParts(name);
  if (w.stem.length < 2) return null;
  const same = dongs
    .map((d) => ({ d, p: dongParts(d) }))
    .filter(({ p }) => p.stem === w.stem || p.stem.includes(w.stem) || w.stem.includes(p.stem))
    .sort(
      (a, b) =>
        Number(b.p.stem === w.stem) - Number(a.p.stem === w.stem) ||
        Number(b.p.ga === w.ga) - Number(a.p.ga === w.ga) ||
        a.d.localeCompare(b.d, 'ko'),
    );
  return same[0]?.d ?? null;
}

@Injectable()
export class AreaRankService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const rows = await this.prisma.areaTossRank.findMany({
      orderBy: [{ sido: 'asc' }, { sigungu: 'asc' }, { dong: 'asc' }, { rank: 'asc' }],
      select: {
        sido: true,
        sigungu: true,
        dong: true,
        rank: true,
        orgUnitId: true,
        employeeId: true,
        orgUnit: { select: { name: true } },
        employee: { select: { name: true } },
      },
    });
    return rows.map(({ orgUnit, employee, ...r }) => ({
      ...r,
      name: orgUnit?.name ?? employee?.name ?? '',
    }));
  }

  /** 한 시·군·구의 순위표를 통째로 바꾼다(구 전체 + 동마다) */
  async saveRegion(
    sido: string,
    sigungu: string,
    groups: { dong: string; items: { orgUnitId?: string | null; employeeId?: string | null }[] }[],
  ) {
    const data: {
      sido: string;
      sigungu: string;
      dong: string;
      rank: number;
      orgUnitId: string | null;
      employeeId: string | null;
    }[] = [];
    const seenDong = new Set<string>();
    for (const g of groups) {
      const dong = g.dong.trim();
      if (seenDong.has(dong)) throw new BadRequestException(`같은 동이 두 번 있습니다: ${dong}`);
      seenDong.add(dong);
      const seen = new Set<string>();
      for (const it of g.items) {
        const orgUnitId = it.orgUnitId ?? null;
        const employeeId = it.employeeId ?? null;
        if (!!orgUnitId === !!employeeId)
          throw new BadRequestException('순위마다 가맹점이나 플래너 한쪽만 넣어 주세요.');
        const key = orgUnitId ?? employeeId!;
        if (seen.has(key)) continue;
        seen.add(key);
        data.push({ sido, sigungu, dong, rank: seen.size, orgUnitId, employeeId });
      }
    }
    const orgIds = [...new Set(data.map((d) => d.orgUnitId).filter((x): x is string => !!x))];
    const empIds = [...new Set(data.map((d) => d.employeeId).filter((x): x is string => !!x))];
    const [orgs, emps] = await Promise.all([
      this.prisma.orgUnit.count({ where: { id: { in: orgIds }, type: 'BRANCH' } }),
      this.prisma.employee.count({ where: { id: { in: empIds } } }),
    ]);
    if (orgs !== orgIds.length) throw new BadRequestException('지점이 아닌 조직이 있습니다.');
    if (emps !== empIds.length) throw new BadRequestException('없는 직원이 있습니다.');
    await this.prisma.$transaction([
      this.prisma.areaTossRank.deleteMany({ where: { sido, sigungu } }),
      this.prisma.areaTossRank.createMany({ data }),
    ]);
    return { ok: true, count: data.length };
  }

  /**
   * 출발지의 순위표 찾기 — 동을 알면 그 동, 모르면 주소 글에서 그 구의 동 이름을 찾아보고,
   * 그래도 없으면 구 전체 순위(없으면 그 구 동 순위표들을 합친 것).
   */
  async resolve(
    sido?: string | null,
    sigungu?: string | null,
    dong?: string | null,
    addrText?: string | null,
  ): Promise<AreaRankHit | null> {
    const pairs = territoryCandidates(sido ?? undefined, sigungu ?? undefined).map((k) => {
      const [s, g] = k.split('|');
      return { sido: s, sigungu: g };
    });
    if (!pairs.length) return null;
    const all = await this.prisma.areaTossRank.findMany({
      where: { OR: pairs },
      orderBy: { rank: 'asc' },
      select: {
        sido: true,
        sigungu: true,
        dong: true,
        rank: true,
        orgUnitId: true,
        employeeId: true,
      },
    });
    const pair = pairs.find((p) => all.some((r) => r.sido === p.sido && r.sigungu === p.sigungu));
    if (!pair) return null;
    const rows = all.filter((r) => r.sido === pair.sido && r.sigungu === pair.sigungu);
    const keyOf = (r: { orgUnitId: string | null; employeeId: string | null }) =>
      r.orgUnitId ?? r.employeeId ?? '';
    const gu = rows.filter((r) => !r.dong);
    const dongs = [...new Set(rows.map((r) => r.dong).filter(Boolean))].sort(
      (a, b) => b.length - a.length,
    );
    const want = (dong ?? '').trim();
    const text = (addrText ?? '').replace(/\s+/g, ' ');
    // 주소 글 속 동 이름 후보('잠실동', '성수동1가', '한강로2가' …)
    const tokens = text.match(/[가-힣]+[0-9]*(?:동[0-9]가|로[0-9]가|가[0-9]*동|동)/g) ?? [];
    const hit =
      dongs.find((d) => d === want) ??
      (want ? matchDong(dongs, want) : null) ??
      dongs.find((d) => text.includes(d)) ??
      tokens.map((tk) => matchDong(dongs, tk)).find((d) => !!d) ??
      null;
    const number = (list: typeof rows) =>
      list.map((r, i) => ({ rank: i + 1, orgUnitId: r.orgUnitId, employeeId: r.employeeId }));
    if (hit) {
      const own = rows.filter((r) => r.dong === hit);
      const has = new Set(own.map(keyOf));
      return {
        ...pair,
        dong: hit,
        level: 'dong',
        items: number([...own, ...gu.filter((r) => !has.has(keyOf(r)))]),
      };
    }
    if (gu.length) return { ...pair, dong: null, level: 'gu', items: number(gu) };
    // 동을 모르는데 동 순위표만 있다 — 순위 평균이 앞서는(같으면 더 많은 동을 맡은) 순으로 합친다
    const tally = new Map<string, { r: (typeof rows)[number]; sum: number; n: number }>();
    for (const r of rows) {
      const t = tally.get(keyOf(r)) ?? { r, sum: 0, n: 0 };
      t.sum += r.rank;
      t.n += 1;
      tally.set(keyOf(r), t);
    }
    const merged = [...tally.values()]
      .sort((a, b) => a.sum / a.n - b.sum / b.n || b.n - a.n)
      .map((t) => t.r);
    return { ...pair, dong: null, level: 'mixed', items: number(merged) };
  }
}

class AreaRankItemDto {
  @IsOptional() @IsUUID('loose') orgUnitId?: string | null;
  @IsOptional() @IsUUID('loose') employeeId?: string | null;
}
class AreaRankGroupDto {
  @IsString() @MaxLength(40) dong!: string;
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => AreaRankItemDto)
  items!: AreaRankItemDto[];
}
class SaveAreaRankDto {
  @IsString() @MaxLength(10) sido!: string;
  @IsString() @MaxLength(40) sigungu!: string;
  @IsArray()
  @ArrayMaxSize(80)
  @ValidateNested({ each: true })
  @Type(() => AreaRankGroupDto)
  groups!: AreaRankGroupDto[];
}

/** 지역별 토스 순위 — 담당 영역 지도의 [토스 순위] 탭. 고치기는 토스 권한(LEAD.TOSS) */
@Controller('area-toss-ranks')
export class AreaRankController {
  constructor(private readonly service: AreaRankService) {}

  @Get()
  @RequirePermissions('LEAD.READ')
  list() {
    return this.service.list();
  }

  @Put('region')
  @RequirePermissions('LEAD.TOSS')
  save(@Body() dto: SaveAreaRankDto) {
    return this.service.saveRegion(dto.sido.trim(), dto.sigungu.trim(), dto.groups);
  }
}
