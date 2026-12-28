import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AuthPrincipal } from '@tongin/shared';
import { AuthService, type JwtPayload } from './auth.service';
import { JWT_SECRET } from './jwt.constants';
import { LoginVerifyService } from './login-verify.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly authService: AuthService,
    private readonly verify: LoginVerifyService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: JWT_SECRET,
    });
  }

  async validate(payload: JwtPayload): Promise<AuthPrincipal> {
    const principal = await this.authService.principal(payload.sub);
    if (!principal) throw new UnauthorizedException('유효하지 않은 토큰 주체입니다.');
    if (!payload.sid) return principal;
    const s = await this.verify.session(payload.sid, payload.sub, payload.loginId);
    if (!s) throw new UnauthorizedException('로그인이 끝났습니다. 다시 로그인해 주세요.');
    return {
      ...principal,
      sessionId: payload.sid,
      loginCode: (s.client === 'APP' && s.verified) || undefined,
    };
  }
}
