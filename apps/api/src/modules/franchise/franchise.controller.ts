import { Body, Controller, Get, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsUUID,
  ValidateNested,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  BRANCH_KINDS,
  FRANCHISE_STATUSES,
  type AuthPrincipal,
  type BranchKind,
  type FranchiseStatus,
} from '@tongin/shared';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import { PhoneDigits } from '../../common/phone';
import { FranchiseService } from './franchise.service';

const nullable = () => ValidateIf((_, v) => v !== null && v !== '');

class FranchiseInfoDto {
  @IsOptional()
  @IsIn(BRANCH_KINDS)
  branchKind?: BranchKind;

  @IsOptional()
  @IsIn(FRANCHISE_STATUSES)
  status?: FranchiseStatus;

  @IsOptional()
  @nullable()
  @IsString()
  @MaxLength(50)
  ownerName?: string | null;

  @IsOptional()
  @PhoneDigits()
  @nullable()
  @IsString()
  @MaxLength(20)
  ownerPhone?: string | null;

  @IsOptional()
  @nullable()
  @IsString()
  @MaxLength(20)
  bizNo?: string | null;

  @IsOptional()
  @nullable()
  @IsISO8601()
  contractStart?: string | null;

  @IsOptional()
  @nullable()
  @IsISO8601()
  contractEnd?: string | null;

  @IsOptional()
  @nullable()
  @IsNumber()
  @Min(0)
  franchiseFee?: number | null;

  @IsOptional()
  @nullable()
  @IsISO8601()
  feePaidAt?: string | null;

  @IsOptional()
  @nullable()
  @IsNumber()
  @Min(0)
  deposit?: number | null;

  @IsOptional()
  @nullable()
  @IsISO8601()
  depositPaidAt?: string | null;

  @IsOptional()
  @nullable()
  @IsNumber()
  @Min(0)
  royalty?: number | null;

  @IsOptional()
  @nullable()
  @IsUUID('loose')
  royaltyPlanId?: string | null;

  @IsOptional()
  @nullable()
  @IsString()
  @MaxLength(2000)
  memo?: string | null;
}

class RoyaltyPlanDto {
  @IsOptional() @IsUUID('loose') id?: string;
  @IsString() @MaxLength(40) name!: string;
  @IsNumber() @Min(0) amount!: number;
}
class RoyaltyPlansDto {
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => RoyaltyPlanDto)
  items!: RoyaltyPlanDto[];
}

class RoyaltyAssignItem {
  @IsUUID('loose') orgUnitId!: string;
  @IsOptional() @IsUUID('loose') royaltyPlanId?: string | null;
}
class RoyaltyAssignDto {
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => RoyaltyAssignItem)
  items!: RoyaltyAssignItem[];
}

/** 가맹 — 가맹점 현황 · 가맹 영업 CRM */
@Controller('franchise')
export class FranchiseController {
  constructor(private readonly svc: FranchiseService) {}

  @Get('branches')
  @RequirePermissions('FRANCHISE.READ')
  branches() {
    return this.svc.branches();
  }

  /** 가맹상호이용료 옵션 */
  @Get('royalty-plans')
  @RequirePermissions('FRANCHISE.READ')
  royaltyPlans() {
    return this.svc.royaltyPlans();
  }

  @Put('royalty-plans')
  @RequirePermissions('FRANCHISE.UPDATE')
  saveRoyaltyPlans(@Body() dto: RoyaltyPlansDto) {
    return this.svc.saveRoyaltyPlans(dto.items);
  }

  /** 지점별 상호이용료 옵션 한꺼번에 지정(null = 옵션 빼기) */
  @Put('royalty-assign')
  @RequirePermissions('FRANCHISE.UPDATE')
  assignRoyalty(@CurrentUser() u: AuthPrincipal, @Body() dto: RoyaltyAssignDto) {
    return this.svc.assignRoyalty(u, dto.items);
  }

  @Put('branches/:orgUnitId')
  @RequirePermissions('FRANCHISE.UPDATE')
  saveInfo(
    @CurrentUser() u: AuthPrincipal,
    @Param('orgUnitId', ParseUUIDPipe) id: string,
    @Body() dto: FranchiseInfoDto,
  ) {
    return this.svc.saveInfo(u, id, dto);
  }
}
