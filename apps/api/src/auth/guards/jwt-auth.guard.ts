import { ForbiddenException, Injectable, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

/** 전역 JWT 인증 가드. @Public() 라우트는 통과. */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    return super.canActivate(context);
  }

  /**
   * 임시 비밀번호로 들어온 사람은 비밀번호를 바꾸기 전까지 로그인 관련 API(/auth/*)만 쓴다.
   * 화면이 막는 것만으로는 API를 직접 부르는 길이 남아 서버에서 막는다.
   */
  handleRequest<T>(err: unknown, user: T, info: unknown, context: ExecutionContext): T {
    const u = super.handleRequest(err, user, info, context) as T;
    if ((u as { mustChangePassword?: boolean } | null)?.mustChangePassword) {
      const req = context.switchToHttp().getRequest<{ path?: string; url?: string }>();
      const path = req.path ?? req.url ?? '';
      if (!/^\/(api\/)?auth\//.test(path)) {
        throw new ForbiddenException('비밀번호를 먼저 바꿔 주세요.');
      }
    }
    return u;
  }
}
