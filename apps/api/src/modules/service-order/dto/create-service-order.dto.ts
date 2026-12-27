import {
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';

/** CAT-01: 리빙·케어 서비스 주문 생성. */
export class CreateServiceOrderDto {
  @IsIn(['LIVING', 'CARE'])
  serviceLine!: 'LIVING' | 'CARE';

  @IsUUID('loose')
  orgUnitId!: string;

  @IsOptional()
  @IsUUID('loose')
  productId?: string;

  @IsOptional()
  @IsUUID('loose')
  customerId?: string;

  @IsOptional()
  @IsDateString()
  scheduledDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  amount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsOptional()
  @IsUUID('loose')
  assignedEmpId?: string;
}
