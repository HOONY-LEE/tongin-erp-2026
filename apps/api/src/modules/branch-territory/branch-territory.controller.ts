import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common';
import type { AuthPrincipal } from '@tongin/shared';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { ScopeService } from '../../scope/scope.service';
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
import { BranchTerritoryService } from './branch-territory.service';

class TerritoryItemDto {
  @IsString() @MaxLength(10) sido!: string;
  @IsString() @MaxLength(40) sigungu!: string;
  @IsOptional() @IsUUID('loose') orgUnitId?: string | null;
}
class SaveTerritoryDto {
  @IsArray()
  @ArrayMaxSize(400)
  @ValidateNested({ each: true })
  @Type(() => TerritoryItemDto)
  items!: TerritoryItemDto[];
}
class ResolveQuery {
  @IsOptional() @IsString() @MaxLength(10) sido?: string;
  @IsOptional() @IsString() @MaxLength(40) sigungu?: string;
}

/** 지점 담당 영역 — 지점 관리 > 담당 영역(지도) */
@Controller('branch-territories')
export class BranchTerritoryController {
  constructor(
    private readonly service: BranchTerritoryService,
    private readonly scope: ScopeService,
  ) {}

  @Get()
  @RequirePermissions('ORG_UNIT.READ')
  list() {
    return this.service.list();
  }

  @Put()
  @RequirePermissions('ORG_UNIT.UPDATE')
  save(@Body() dto: SaveTerritoryDto) {
    return this.service.save(
      dto.items.map((x) => ({ sido: x.sido, sigungu: x.sigungu, orgUnitId: x.orgUnitId ?? null })),
    );
  }

  /** 출발지 주소 → 담당 지점(상담 콘솔 마감 달력이 자동으로 고른다) */
  @Get('resolve')
  @RequirePermissions('LEAD.READ')
  async resolve(@Query() q: ResolveQuery) {
    // 못 찾으면 빈 값(본문 없는 응답 대신)
    return (await this.service.resolve(q.sido, q.sigungu)) ?? { orgUnitId: null, orgName: null };
  }

  /** 전화한 고객의 최근 출발지(없으면 고객 주소) → 담당 지점(상담 콘솔 마감 달력) */
  @Get('for-customer/:customerId')
  @RequirePermissions('LEAD.READ')
  async forCustomer(
    @CurrentUser() user: AuthPrincipal,
    @Param('customerId', ParseUUIDPipe) customerId: string,
  ) {
    return this.service.forCustomer(customerId, await this.scope.orgScopeIds(user));
  }
}
