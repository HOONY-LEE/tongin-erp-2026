import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import {
  PERM_DATA_APPROVE,
  PERMISSION_WILDCARD,
  type AuthPrincipal,
  type DataScope,
  type LoginResponse,
  type PrincipalType,
} from '@tongin/shared';
import { PrismaService } from '../prisma/prisma.service';
import { PUBLIC_DEFAULT_PASSWORDS, isDemoMode } from '../common/util/demo-mode';
import { LoginDto } from './dto/login.dto';
import { LoginVerifyService, type ClientInfo } from './login-verify.service';
import { PrincipalCache } from './principal-cache.service';

export interface JwtPayload {
  sub: string; // app_user.id
  loginId: string;
  sid?: string; // auth_session.id — 없으면 예약 실행이 쓰는 짧은 토큰(또는 예전 토큰)
}

export const TOKEN_TTL_SECONDS = 24 * 60 * 60; // 시간을 정하지 않은 토큰의 기본값 — 사람 로그인은 LoginVerifyService가 정한다

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: PrincipalCache,
    private readonly verify: LoginVerifyService,
  ) {}

  /**
   * 내 비밀번호 바꾸기 — 지금 비밀번호를 확인한다. 틀려도 401이 아니라 400(401은 화면이 로그아웃으로 받는다)
   */
  /** 지금 비밀번호 확인(바꾸기 1단계) */
  async verifyPassword(userId: string, password: string) {
    const user = await this.prisma.appUser.findUnique({ where: { id: userId } });
    if (!user?.passwordHash)
      throw new BadRequestException('이 계정은 비밀번호로 로그인하지 않습니다.');
    if (!(await bcrypt.compare(password, user.passwordHash)))
      throw new BadRequestException('지금 비밀번호가 맞지 않습니다.');
    return { ok: true };
  }

  /** 임시 비밀번호로 막 들어온 사람(mustChangePassword)은 지금 비밀번호를 다시 묻지 않는다 */
  async changePassword(
    userId: string,
    current: string | undefined,
    next: string,
    sessionId?: string,
  ) {
    const user = await this.prisma.appUser.findUnique({ where: { id: userId } });
    if (!user?.passwordHash)
      throw new BadRequestException('이 계정은 비밀번호로 로그인하지 않습니다.');
    if (current === undefined) {
      if (!user.mustChangePassword) throw new BadRequestException('지금 비밀번호를 넣어 주세요.');
    } else if (!(await bcrypt.compare(current, user.passwordHash))) {
      throw new BadRequestException('지금 비밀번호가 맞지 않습니다.');
    }
    if (await bcrypt.compare(next, user.passwordHash))
      throw new BadRequestException('새 비밀번호가 지금과 같습니다.');
    if (PUBLIC_DEFAULT_PASSWORDS.includes(next)) {
      throw new BadRequestException(
        '누구나 아는 기본 비밀번호는 쓸 수 없습니다. 다른 비밀번호로 해 주세요.',
      );
    }
    await this.prisma.appUser.update({
      where: { id: userId },
      data: { passwordHash: await bcrypt.hash(next, 10), mustChangePassword: false },
    });
    // 비밀번호를 바꾸면 다른 곳의 로그인은 끊는다(지금 쓰는 곳은 그대로)
    await this.verify.revokeAll(userId, { except: sessionId });
    this.cache.invalidateUser(userId);
    return { ok: true };
  }

  async login(dto: LoginDto, info: ClientInfo): Promise<LoginResponse> {
    const user = await this.prisma.appUser.findUnique({ where: { loginId: dto.loginId } });
    if (!user || !user.isActive || !user.passwordHash) {
      throw new UnauthorizedException('아이디 또는 비밀번호가 올바르지 않습니다.');
    }
    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('아이디 또는 비밀번호가 올바르지 않습니다.');
    // 실운영(시연 모드 꺼짐)에서는 누구나 아는 기본 비밀번호로 못 들어온다 — 관리자가 임시 비밀번호를 내줘야 한다
    if (!isDemoMode() && PUBLIC_DEFAULT_PASSWORDS.includes(dto.password)) {
      throw new UnauthorizedException(
        '기본 비밀번호로는 로그인할 수 없습니다. 관리자에게 임시 비밀번호를 받아 주세요.',
      );
    }

    return this.verify.afterPassword(user, info, { id: dto.deviceId, secret: dto.deviceSecret });
  }

  /**
   * 요청 인증용 주체 — 60초 캐시(PrincipalCache). 권한·계정이 바뀌면 해당 서비스가 캐시를 비운다.
   * DB가 멀어 요청마다 buildPrincipal(쿼리 5~7회)을 다시 돌리면 그것만으로 1초 넘게 든다.
   */
  principal(userId: string): Promise<AuthPrincipal | null> {
    return this.cache.get(userId, () => this.buildPrincipal(userId));
  }

  /** 주체의 권한·스코프를 집계해 AuthPrincipal 생성 (JwtStrategy·/auth/me 공용). 캐시 없이 DB에서 읽는다. */
  async buildPrincipal(userId: string): Promise<AuthPrincipal | null> {
    const user = await this.prisma.appUser.findUnique({
      where: { id: userId },
      include: {
        // 담당자 기본값을 이름으로 보여주려면 직원명이 필요하다(직원 목록 조회 권한이
        // 없는 역할도 자기 이름은 봐야 하므로 여기서 함께 실어 보낸다).
        employee: {
          select: {
            name: true,
            orgUnitId: true,
            profileConfirmedAt: true,
            position: { select: { name: true } },
            concurrentOrgs: { select: { orgUnitId: true } },
          },
        },
        userRoles: {
          include: { role: { include: { rolePerms: { include: { permission: true } } } } },
        },
      },
    });
    if (!user || !user.isActive) return null;

    const permSet = new Set<string>();
    const scopes = user.userRoles.map((ur) => {
      ur.role.rolePerms.forEach((rp) => permSet.add(rp.permission.code));
      return {
        roleCode: ur.role.code,
        dataScope: ur.dataScope as DataScope,
        orgScopeId: ur.orgScopeId,
        fieldApp: ur.role.fieldApp,
      };
    });

    // AI 관리에서 사람별로 정한 'AI 비서 사용'·'에이전트 빌더' — 허용(그룹에 없어도 줌)·막음(그룹에 있어도 뺌)
    const ai = await this.prisma.aiUserPolicy.findUnique({
      where: { userId },
      select: { access: true, builderAccess: true },
    });
    if (ai?.access === 'ALLOW') permSet.add('AI.USE');
    if (ai?.access === 'BLOCK') permSet.delete('AI.USE');
    // 에이전트 빌더(AI.MANAGE)도 같은 방식
    if (ai?.builderAccess === 'ALLOW') permSet.add('AI.MANAGE');
    if (ai?.builderAccess === 'BLOCK') permSet.delete('AI.MANAGE');

    // 대표 승인은 '전체 권한'에 묻히면 안 된다 — 최고 관리자 역할을 같이 가진 대표도 승인할 수 있게 남긴다
    const permissions = permSet.has(PERMISSION_WILDCARD)
      ? [PERMISSION_WILDCARD, ...(permSet.has(PERM_DATA_APPROVE) ? [PERM_DATA_APPROVE] : [])]
      : [...permSet];
    return {
      userId: user.id,
      loginId: user.loginId,
      principalType: user.principalType as PrincipalType,
      employeeId: user.employeeId,
      employeeName: user.employee?.name ?? null,
      employeeOrgUnitId: user.employee?.orgUnitId ?? null,
      concurrentOrgUnitIds: user.employee?.concurrentOrgs.map((c) => c.orgUnitId) ?? [],
      partnerId: user.partnerId,
      positionName: user.employee?.position?.name ?? null,
      mustChangePassword: user.mustChangePassword || undefined,
      needsProfile: (user.employee && !user.employee.profileConfirmedAt) || undefined,
      permissions,
      scopes,
    };
  }
}
