import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  PERMISSION_WILDCARD,
  branchApiAllowed,
  isBranchAccount,
  permissionLabel,
  type AuthPrincipal,
} from '@tongin/shared';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { REQUIRE_PERMISSIONS_KEY } from '../decorators/require-permissions.decorator';

/**
 * @RequirePermissions(...) 권한을 검사 (모두 충족, AND). '*' 보유 시 전부 허용.
 * 가맹점 계정은 그 전에 정해 둔 기능(branchApiAllowed)인지부터 본다 — 권한 표시가 없는 기능도 막힌다.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context
      .switchToHttp()
      .getRequest<{ user?: AuthPrincipal; method: string; path: string }>();
    if (isBranchAccount(request.user) && !branchApiAllowed(request.method, request.path)) {
      throw new ForbiddenException('가맹점 계정에서는 쓰지 않는 기능입니다.');
    }

    const required =
      this.reflector.getAllAndOverride<string[]>(REQUIRE_PERMISSIONS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];
    if (required.length === 0) return true;

    const user = request.user;
    if (!user) throw new ForbiddenException('인증 정보가 없습니다.');
    if (user.permissions.includes(PERMISSION_WILDCARD)) return true;

    const missing = required.filter((p) => !user.permissions.includes(p));
    if (missing.length > 0) {
      throw new ForbiddenException(
        `권한이 없습니다: ${missing.map(permissionLabel).join(', ')} — 관리자에게 권한 그룹을 요청하세요.`,
      );
    }
    return true;
  }
}
