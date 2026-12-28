import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthController } from './auth.controller';
import { AuthService, TOKEN_TTL_SECONDS } from './auth.service';
import { JWT_SECRET } from './jwt.constants';
import { JwtStrategy } from './jwt.strategy';
import { PushService } from './push.service';
import { LoginVerifyService } from './login-verify.service';
import { StubNotificationProvider } from '../notifications/notification.provider';
import {
  LOGIN_ACCOUNT_THROTTLE,
  LOGIN_THROTTLE,
  LOGIN_THROTTLE_MESSAGE,
} from './login-throttler.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { PermissionsGuard } from './guards/permissions.guard';
import { AuthSeederService } from './seeder.service';

@Module({
  imports: [
    PassportModule,
    JwtModule.register({
      secret: JWT_SECRET,
      signOptions: { expiresIn: TOKEN_TTL_SECONDS },
    }),
    // 로그인 시도 제한 저장소(메모리). 가드는 로그인 라우트에만 붙인다(LoginThrottlerGuard)
    ThrottlerModule.forRoot({
      throttlers: [LOGIN_THROTTLE, LOGIN_ACCOUNT_THROTTLE],
      errorMessage: LOGIN_THROTTLE_MESSAGE,
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    LoginVerifyService,
    PushService,
    StubNotificationProvider,
    JwtStrategy,
    AuthSeederService,
    // 전역 가드: 인증(JWT) → 권한(RBAC) 순서. @Public()·@RequirePermissions()로 라우트별 제어.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
  // 에이전트 예약 실행이 만든 사람 권한으로 돌 때 주체·토큰을 만든다
  exports: [AuthService, LoginVerifyService, PushService, JwtModule],
})
export class AuthModule {}
