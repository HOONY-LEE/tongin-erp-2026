import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { EMPLOYMENT_TYPES, type EmploymentType } from '@tongin/shared';
import { PhoneDigits } from '../../../common/phone';

export class CreateEmployeeDto {
  @IsUUID('loose')
  orgUnitId!: string;

  @IsString()
  @MaxLength(100)
  name!: string;

  /** 사번 — 비우면 입사연도+일련번호로 자동(20260001) */
  @IsOptional()
  @IsString()
  @MaxLength(50)
  empNo?: string;

  /** 입사일(YYYY-MM-DD) — 비우려면 null */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsDateString()
  hireDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  @PhoneDigits()
  phone?: string;

  /** 직책·직급(권한과 별개) — 비우려면 null */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID('loose')
  positionId?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  // ── 인사기록(모두 선택, 비우려면 null) ──

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsDateString()
  birthDate?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsEmail({}, { message: '이메일 형식이 아닙니다' })
  email?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  zipcode?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  addr?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  addrDetail?: string | null;

  @IsOptional()
  @IsIn(EMPLOYMENT_TYPES)
  employmentType?: EmploymentType;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  emergencyName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  @PhoneDigits()
  emergencyPhone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  emergencyRelation?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  memo?: string | null;
}

/** 겸직(추가 소속) 더하기 */
export class AddConcurrentOrgDto {
  @IsUUID('loose')
  orgUnitId!: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsUUID('loose')
  positionId?: string | null;
}

export class ResignEmployeeDto {
  @IsDateString()
  resignDate!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class ChecklistToggleDto {
  @IsBoolean()
  done!: boolean;
}

export class ChecklistTemplateDto {
  @IsIn(['ONBOARD', 'OFFBOARD'])
  kind!: 'ONBOARD' | 'OFFBOARD';

  @IsString()
  @MaxLength(100)
  title!: string;

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

/** 프로필 사진 — 잘라 만든 JPEG(base64). 2MB 이하 */
export class EmployeePhotoDto {
  @IsString()
  @MaxLength(3_000_000)
  data!: string;
}

/** 내 프로필 — 본인이 고칠 수 있는 칸(연락처·이메일·주소) */
export class MyProfileDto {
  @IsOptional()
  @PhoneDigits()
  phone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  email?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  zipcode?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  addr?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  addrDetail?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsDateString()
  birthDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  emergencyName?: string | null;

  @IsOptional()
  @PhoneDigits()
  emergencyPhone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  emergencyRelation?: string | null;
}
