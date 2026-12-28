import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  PERM_DATA_APPROVE,
  type AuthPrincipal,
  type LoginClient,
  type LoginResponse,
  type LoginVerifyStep,
} from '@tongin/shared';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import {
  ChangePasswordDto,
  LoginCodeDto,
  LoginDto,
  LoginResendDto,
  PushSubscribeDto,
  VerifyPasswordDto,
} from './dto/login.dto';
import { LoginThrottlerGuard } from './login-throttler.guard';
import { PushService } from './push.service';
import { LoginVerifyService, deviceLabel, type ClientInfo } from './login-verify.service';

interface Req {
  headers: Record<string, string | string[] | undefined>;
  ip?: string;
}
const clientInfo = (req: Req, client: LoginClient = 'WEB'): ClientInfo => ({
  client,
  label: deviceLabel(String(req.headers['user-agent'] ?? '')),
  ip:
    (String(req.headers['x-forwarded-for'] ?? '')
      .split(',')[0]
      .trim() ||
      req.ip) ??
    null,
});

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly verify: LoginVerifyService,
    private readonly push: PushService,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  // 같은 IP·아이디로 1분에 10번 넘게 시도하면 429
  @UseGuards(LoginThrottlerGuard)
  login(@Body() dto: LoginDto, @Req() req: Req): Promise<LoginResponse> {
    return this.authService.login(dto, clientInfo(req, dto.client));
  }

  /** 인증번호 넣기 — 다섯 번 틀리면 처음부터(횟수는 요청마다 DB에 센다) */
  @Public()
  @Post('login/verify')
  @HttpCode(200)
  verifyLogin(@Body() dto: LoginCodeDto, @Req() req: Req): Promise<LoginResponse> {
    return this.verify.verify(dto.challengeId, dto.code, clientInfo(req));
  }

  /** 인증 문자 다시 받기 */
  @Public()
  @Post('login/resend')
  @HttpCode(200)
  resend(@Body() dto: LoginResendDto): Promise<LoginVerifyStep> {
    return this.verify.resend(dto.challengeId);
  }

  @Post('logout')
  @HttpCode(200)
  logout(@CurrentUser() user: AuthPrincipal) {
    return this.verify.logout(user.sessionId);
  }

  /** 휴대폰 앱 — 웹·데스크톱 로그인에 넣을 번호 */
  @Post('app-code')
  @HttpCode(200)
  appCode(@CurrentUser() user: AuthPrincipal) {
    return this.verify.appCode(user);
  }

  /** 휴대폰 앱 — 지금 번호를 기다리는 내 로그인이 있는지 */
  @Get('app-code/pending')
  pendingLogin(@CurrentUser() user: AuthPrincipal) {
    return this.verify.pending(user);
  }

  /** 휴대폰 앱 — 띄운 번호로 로그인이 됐는지(됐으면 창을 닫는다) */
  @Get('app-code/:id')
  appCodeState(@CurrentUser() user: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.verify.appCodeState(user, id);
  }

  /** 휴대폰 앱 알림 — 켤 때 쓰는 공개 열쇠(null이면 서버에서 꺼짐) */
  @Get('push')
  pushKey() {
    return { key: this.push.publicKey };
  }

  @Post('push')
  @HttpCode(200)
  pushOn(@CurrentUser() user: AuthPrincipal, @Body() dto: PushSubscribeDto) {
    // 확인된 휴대폰, 또는 승인 요청을 받아야 하는 대표
    if (!user.sessionId || !(user.loginCode || user.permissions.includes(PERM_DATA_APPROVE)))
      throw new BadRequestException('확인된 휴대폰에서만 알림을 켤 수 있습니다.');
    const { endpoint, p256dh, auth } = dto;
    return this.push.subscribe(user.sessionId, { endpoint, p256dh, auth });
  }

  @Delete('push')
  pushOff(@CurrentUser() user: AuthPrincipal) {
    return user.sessionId ? this.push.unsubscribe(user.sessionId) : { ok: true };
  }

  /** 현재 인증된 주체(권한·스코프 포함). 가드가 이미 검증했으므로 그대로 반환. */
  @Get('me')
  me(@CurrentUser() user: AuthPrincipal): AuthPrincipal {
    return user;
  }

  /** 비밀번호 바꾸기 1단계 — 지금 비밀번호가 맞는지만 확인한다(맞아야 새 비밀번호 단계로) */
  @Post('password/verify')
  @HttpCode(200)
  @UseGuards(LoginThrottlerGuard)
  verifyPassword(@CurrentUser() user: AuthPrincipal, @Body() dto: VerifyPasswordDto) {
    return this.authService.verifyPassword(user.userId, dto.password);
  }

  /** 내 비밀번호 바꾸기(프로필) */
  @Post('password')
  @HttpCode(200)
  @UseGuards(LoginThrottlerGuard)
  changePassword(@CurrentUser() user: AuthPrincipal, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(
      user.userId,
      dto.currentPassword,
      dto.newPassword,
      user.sessionId,
    );
  }
}
