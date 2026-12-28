import { IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { LOGIN_CLIENTS, type LoginClient, type LoginRequest } from '@tongin/shared';

export class LoginDto implements LoginRequest {
  @IsString()
  @MaxLength(100)
  loginId!: string;

  @IsString()
  @MinLength(4)
  @MaxLength(200)
  password!: string;

  @IsOptional()
  @IsIn([...LOGIN_CLIENTS])
  client?: LoginClient;

  @IsOptional()
  @IsUUID()
  deviceId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  deviceSecret?: string;
}

/** 인증번호 넣기 */
export class LoginCodeDto {
  @IsUUID()
  challengeId!: string;

  @Matches(/^\d{6}$/, { message: '인증번호 6자리를 넣어 주세요.' })
  code!: string;
}

export class LoginResendDto {
  @IsUUID()
  challengeId!: string;
}

/** 휴대폰 앱 알림 켜기(브라우저가 준 구독 정보) */
export class PushSubscribeDto {
  @IsString()
  @MaxLength(1000)
  endpoint!: string;

  @IsString()
  @MaxLength(200)
  p256dh!: string;

  @IsString()
  @MaxLength(100)
  auth!: string;
}

/** 내 비밀번호 바꾸기 — 새 비밀번호 규칙은 계정 만들 때와 같다(6~100자) */
export class ChangePasswordDto {
  /** 지금 비밀번호 — 임시 비밀번호로 들어온 사람이 처음 바꿀 때만 비워도 된다(서버가 확인) */
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  currentPassword?: string;

  /** 8자 이상, 영문·숫자를 모두 넣는다(화면의 '가능' 기준과 같다) */
  @IsString()
  @MinLength(8, { message: '새 비밀번호는 8자 이상이어야 합니다.' })
  @MaxLength(100)
  @Matches(/[A-Za-z]/, { message: '새 비밀번호에 영문을 넣어 주세요.' })
  @Matches(/[0-9]/, { message: '새 비밀번호에 숫자를 넣어 주세요.' })
  newPassword!: string;
}

export class VerifyPasswordDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  password!: string;
}
