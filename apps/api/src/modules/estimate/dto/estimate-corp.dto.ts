import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { B2B_COST_SECTIONS } from '@tongin/shared';
import { MAX_AMOUNT } from './estimate-child.dto';

/**
 * 기업이전 견적 — 옛 전자계약시스템 '기업이전 견적서'와 같은 3단계.
 * 탭마다 한 번에 저장한다(물품정보·산출내역서는 전체 교체).
 */

class CorpAddressDto {
  @IsOptional() @IsString() @MaxLength(10) zipcode?: string;
  @IsOptional() @IsString() @MaxLength(200) addr?: string;
  @IsOptional() @IsString() @MaxLength(200) addrDetail?: string;
}

class CorpAddressPairDto {
  @ValidateNested() @Type(() => CorpAddressDto) from!: CorpAddressDto;
  @ValidateNested() @Type(() => CorpAddressDto) to!: CorpAddressDto;
}

/** 1. 기본정보 */
export class SaveCorpBasicDto {
  @IsOptional() @IsString() @MaxLength(100) clientCompany?: string;
  @IsOptional() @IsString() @MaxLength(60) clientContact?: string;
  @IsOptional() @IsString() @MaxLength(30) clientPhone?: string;
  @IsOptional() @IsString() @MaxLength(120) clientEmail?: string;
  @IsOptional() @IsString() @MaxLength(100) hqCompany?: string;
  @IsOptional() @IsString() @MaxLength(60) hqContact?: string;
  @IsOptional() @IsString() @MaxLength(30) hqPhone?: string;
  @IsOptional() @IsString() @MaxLength(120) hqEmail?: string;
  @IsOptional() @IsString() @MaxLength(200) title?: string;
  @IsOptional() @IsInt() @Min(0) @Max(1_000_000) employeeCount?: number | null;
  @IsOptional() @IsDateString() workDate1?: string | null;
  @IsOptional() @IsDateString() workDate2?: string | null;
  @IsOptional() @IsDateString() quoteDate?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) conditions?: string;
  @IsOptional() @IsString() @MaxLength(2000) workDetail1?: string;
  @IsOptional() @IsString() @MaxLength(2000) workDetail2?: string;

  @IsArray()
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => CorpAddressPairDto)
  addresses!: CorpAddressPairDto[];
}

class CorpItemDto {
  @IsOptional() @IsUUID('loose') b2bItemId?: string | null;
  @IsString() @MaxLength(40) category!: string;
  @IsString() @MaxLength(100) name!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1000) unitCbm!: number;
  @IsInt() @Min(0) @Max(100_000) qty!: number;
  @IsString() @MaxLength(20) handling!: string;
}

class CorpSpaceDto {
  @IsInt() @Min(1) @Max(50) sheetNo!: number;
  @IsOptional() @IsString() @MaxLength(20) spaceCode?: string | null;
  @IsString() @MaxLength(60) name!: string;

  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => CorpItemDto)
  items!: CorpItemDto[];
}

/** 2. 물품정보 — 장 → 공간 → 물품 전체 교체 */
export class SaveCorpItemsDto {
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => CorpSpaceDto)
  spaces!: CorpSpaceDto[];
}

class CorpCostRowDto {
  @IsIn(B2B_COST_SECTIONS) section!: string;
  @IsOptional() @IsString() @MaxLength(100) name?: string;
  @IsOptional() @IsString() @MaxLength(100) spec?: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1_000_000) qty!: number;
  @IsOptional() @IsString() @MaxLength(20) unit?: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(MAX_AMOUNT) unitPrice!: number;
  @IsOptional() @IsString() @MaxLength(200) note?: string;
}

class CorpCostSheetDto {
  @IsOptional() @IsString() @MaxLength(200) itemName?: string;
  @IsOptional() @IsString() @MaxLength(100) workType?: string;
  @IsOptional() @IsString() @MaxLength(500) workContent?: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
  @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) @Max(1) overheadRate!: number;
  @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) @Max(1) adminRate!: number;
  @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) @Max(1) profitRate!: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(MAX_AMOUNT) quotedOverride?:
    | number
    | null;

  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CorpCostRowDto)
  rows!: CorpCostRowDto[];
}

/** 3. 산출내역서 — 장 전체 교체(순서 = 장 번호) */
export class SaveCorpCostDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CorpCostSheetDto)
  sheets!: CorpCostSheetDto[];
}
