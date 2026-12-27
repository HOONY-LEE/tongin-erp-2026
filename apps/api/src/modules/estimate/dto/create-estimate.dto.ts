import { IsIn, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator';
import { ACCESS_METHODS, type AccessMethod } from '@tongin/shared';
import { MoveAddressDto } from '../../../common/dto/address-fields.dto';

export class CreateEstimateDto extends MoveAddressDto {
  @IsUUID('loose')
  leadId!: string;

  @IsUUID('loose')
  customerId!: string;

  @IsUUID('loose')
  orgUnitId!: string;

  @IsUUID('loose')
  productId!: string;

  @IsOptional()
  @IsUUID('loose')
  estimatorEmpId?: string;

  // 출발/도착 주소(우편번호·도로명·상세·시도/시군구·좌표)는 MoveAddressDto에서 상속

  @IsOptional()
  @IsInt()
  @Min(0)
  fromPyeong?: number;

  @IsOptional()
  @IsIn(ACCESS_METHODS)
  fromAccess?: AccessMethod;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  fromAccessNote?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  toPyeong?: number;

  @IsOptional()
  @IsIn(ACCESS_METHODS)
  toAccess?: AccessMethod;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  toAccessNote?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  workInstructions?: string;

  @IsOptional()
  baseAmount?: number;

  @IsOptional()
  totalAmount?: number;
}
