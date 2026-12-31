import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  MENU_CATALOG,
  PERMISSION_WILDCARD,
  fixedLayout,
  layoutKeys,
  normalizeLayout,
  type AuthPrincipal,
  type MenuLayout,
  type MenuTargetKind,
} from '@tongin/shared';
import { PrismaService } from '../../prisma/prisma.service';

export interface MenuTargetInput {
  kind: MenuTargetKind;
  targetId: string;
}
export interface MenuProfileInput {
  name?: string;
  description?: string | null;
  layout?: MenuLayout;
  priority?: number;
  isDefault?: boolean;
  isActive?: boolean;
  targets?: MenuTargetInput[];
}

/**
 * 사람에게 따로 준 권한으로 정해지는 메뉴 — 메뉴 구성에 없어도 붙인다(사이드바는 권한 없는 메뉴를 안 보여 준다).
 * 챗봇·마감·담당 영역처럼 본사 직원 모두가 권한을 가진 메뉴는 넣지 않는다 — 팀 구성에 넣은 팀만 본다.
 */
const PERM_MENUS = ['toss', 'work-toss', 'assign-rules', 'ceo-approvals'];

const asLayout = (v: Prisma.JsonValue): MenuLayout => normalizeLayout(v as unknown as MenuLayout);
/** 저장은 고른 메뉴를 고정 묶음·순서로 */
const tidy = (l?: MenuLayout) => fixedLayout(layoutKeys(normalizeLayout(l)));

@Injectable()
export class MenuService {
  constructor(private readonly prisma: PrismaService) {}

  // ── 내 메뉴 ──

  /** 이 사용자에게 걸리는 구성들(우선순위 순) */
  private async matchedProfiles(userId: string) {
    const user = await this.prisma.appUser.findUnique({
      where: { id: userId },
      select: {
        userRoles: { select: { roleId: true } },
        employee: {
          select: {
            orgUnitId: true,
            positionId: true,
            concurrentOrgs: { select: { orgUnitId: true } },
          },
        },
      },
    });
    if (!user) return [];
    // 겸직(추가 소속) 조직의 구성도 함께 걸린다 — 여러 구성은 합쳐서 보인다
    const orgIds = user.employee
      ? [
          ...new Set(
            (
              await Promise.all(
                [
                  user.employee.orgUnitId,
                  ...user.employee.concurrentOrgs.map((c) => c.orgUnitId),
                ].map((id) => this.orgChain(id)),
              )
            ).flat(),
          ),
        ]
      : [];
    const or: Prisma.MenuProfileTargetWhereInput[] = [{ kind: 'USER', targetId: userId }];
    const roleIds = user.userRoles.map((r) => r.roleId);
    if (roleIds.length) or.push({ kind: 'ROLE', targetId: { in: roleIds } });
    if (user.employee?.positionId)
      or.push({ kind: 'POSITION', targetId: user.employee.positionId });
    if (orgIds.length) or.push({ kind: 'ORG', targetId: { in: orgIds } });
    return this.prisma.menuProfile.findMany({
      where: { isActive: true, targets: { some: { OR: or } } },
      orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
    });
  }

  /** 소속 조직과 그 상위 조직들 — '경영관리' 구성을 걸면 그 아래 팀에도 걸린다 */
  private async orgChain(orgUnitId: string): Promise<string[]> {
    const all = await this.prisma.orgUnit.findMany({ select: { id: true, parentId: true } });
    const parent = new Map(all.map((o) => [o.id, o.parentId]));
    const chain: string[] = [];
    let cur: string | null | undefined = orgUnitId;
    while (cur && !chain.includes(cur)) {
      chain.push(cur);
      cur = parent.get(cur);
    }
    return chain;
  }

  /**
   * 이 사람의 사이드바 — 걸린 구성(팀·권한 그룹·직책)에서 고른 메뉴를 모아 고정 묶음·순서로 놓는다.
   * 구성이 없으면 슈퍼관리자는 전체, 그 밖은 기본 구성. 권한 거르기는 화면에서(권한은 /auth/me에 있다).
   * 예전 개인 메뉴 설정(user_menu_pref)은 남겨 두되 쓰지 않는다.
   */
  async layoutFor(principal: Pick<AuthPrincipal, 'userId' | 'permissions'>) {
    let matched = await this.matchedProfiles(principal.userId);
    const all = !matched.length && principal.permissions.includes(PERMISSION_WILDCARD);
    if (!matched.length && !all)
      matched = await this.prisma.menuProfile.findMany({
        where: { isDefault: true, isActive: true },
        take: 1,
      });
    const keys = matched.length
      ? [...matched.flatMap((p) => layoutKeys(asLayout(p.layout))), ...PERM_MENUS]
      : MENU_CATALOG.map((m) => m.key);
    return {
      layout: fixedLayout(keys),
      profiles: matched.map((p) => ({ id: p.id, name: p.name })),
    };
  }

  // ── 관리자: 메뉴 구성 ──

  async list() {
    const rows = await this.prisma.menuProfile.findMany({
      include: { targets: true },
      orderBy: [{ isDefault: 'desc' }, { priority: 'asc' }, { name: 'asc' }],
    });
    const names = await this.targetNames(rows.flatMap((r) => r.targets));
    return rows.map((r) => this.view(r, names));
  }

  async get(id: string) {
    const row = await this.prisma.menuProfile.findUnique({
      where: { id },
      include: { targets: true },
    });
    if (!row) throw new NotFoundException('메뉴 구성을 찾을 수 없습니다');
    const names = await this.targetNames(row.targets);
    return { ...this.view(row, names), userCount: await this.countUsers(row.id) };
  }

  async create(input: MenuProfileInput) {
    if (!input.name?.trim()) throw new BadRequestException('구성 이름을 입력해 주세요');
    const row = await this.prisma.$transaction(async (tx) => {
      if (input.isDefault) await tx.menuProfile.updateMany({ data: { isDefault: false } });
      return tx.menuProfile.create({
        data: {
          name: input.name!.trim(),
          description: input.description?.trim() || null,
          layout: tidy(input.layout) as unknown as Prisma.InputJsonValue,
          priority: input.priority ?? 100,
          isDefault: !!input.isDefault,
          isActive: input.isActive ?? true,
          targets: { create: this.cleanTargets(input.targets) },
        },
      });
    });
    return this.get(row.id);
  }

  async update(id: string, input: MenuProfileInput) {
    await this.get(id);
    await this.prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.menuProfile.updateMany({ where: { id: { not: id } }, data: { isDefault: false } });
      }
      await tx.menuProfile.update({
        where: { id },
        data: {
          ...(input.name !== undefined ? { name: input.name.trim() || '이름 없음' } : {}),
          ...(input.description !== undefined
            ? { description: input.description?.trim() || null }
            : {}),
          ...(input.layout
            ? { layout: tidy(input.layout) as unknown as Prisma.InputJsonValue }
            : {}),
          ...(input.priority !== undefined ? { priority: input.priority } : {}),
          ...(input.isDefault !== undefined ? { isDefault: input.isDefault } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
      if (input.targets) {
        await tx.menuProfileTarget.deleteMany({ where: { profileId: id } });
        await tx.menuProfileTarget.createMany({
          data: this.cleanTargets(input.targets).map((t) => ({ ...t, profileId: id })),
        });
      }
    });
    return this.get(id);
  }

  async remove(id: string) {
    const row = await this.get(id);
    if (row.isDefault) {
      throw new BadRequestException(
        '기본 구성은 지울 수 없습니다 — 다른 구성을 기본으로 지정한 뒤 지워 주세요',
      );
    }
    await this.prisma.menuProfile.delete({ where: { id } });
    return { ok: true };
  }

  /** 관리자 미리보기 — 이 사람에게 보일 메뉴 */
  async previewFor(userId: string) {
    const user = await this.prisma.appUser.findUnique({
      where: { id: userId },
      select: {
        id: true,
        loginId: true,
        userRoles: {
          select: {
            role: { select: { rolePerms: { select: { permission: { select: { code: true } } } } } },
          },
        },
      },
    });
    if (!user) throw new NotFoundException('계정을 찾을 수 없습니다');
    const permissions = [
      ...new Set(user.userRoles.flatMap((r) => r.role.rolePerms.map((p) => p.permission.code))),
    ];
    return {
      loginId: user.loginId,
      permissions,
      ...(await this.layoutFor({ userId: user.id, permissions })),
    };
  }

  private cleanTargets(targets?: MenuTargetInput[]) {
    const seen = new Set<string>();
    return (targets ?? []).filter((t) => {
      const k = `${t.kind}:${t.targetId}`;
      return ['ORG', 'ROLE', 'POSITION', 'USER'].includes(t.kind) && !seen.has(k) && !!seen.add(k);
    });
  }

  /** 이 구성이 걸리는 계정 수(활성) — 소속은 하위 조직까지 */
  private async countUsers(profileId: string) {
    const targets = await this.prisma.menuProfileTarget.findMany({ where: { profileId } });
    if (!targets.length) return 0;
    const ids = (k: string) => targets.filter((t) => t.kind === k).map((t) => t.targetId);
    const orgs = await this.withDescendants(ids('ORG'));
    const or: Prisma.AppUserWhereInput[] = [];
    if (ids('USER').length) or.push({ id: { in: ids('USER') } });
    if (ids('ROLE').length) or.push({ userRoles: { some: { roleId: { in: ids('ROLE') } } } });
    if (ids('POSITION').length) or.push({ employee: { positionId: { in: ids('POSITION') } } });
    if (orgs.length) {
      or.push({ employee: { orgUnitId: { in: orgs } } });
      or.push({ employee: { concurrentOrgs: { some: { orgUnitId: { in: orgs } } } } });
    }
    return this.prisma.appUser.count({ where: { isActive: true, OR: or } });
  }

  private async withDescendants(roots: string[]) {
    if (!roots.length) return [];
    const all = await this.prisma.orgUnit.findMany({ select: { id: true, parentId: true } });
    const out = new Set(roots);
    let grew = true;
    while (grew) {
      grew = false;
      for (const o of all) {
        if (o.parentId && out.has(o.parentId) && !out.has(o.id)) {
          out.add(o.id);
          grew = true;
        }
      }
    }
    return [...out];
  }

  private async targetNames(targets: { kind: string; targetId: string }[]) {
    const ids = (k: string) => [
      ...new Set(targets.filter((t) => t.kind === k).map((t) => t.targetId)),
    ];
    const [orgs, roles, positions, users] = await Promise.all([
      this.prisma.orgUnit.findMany({
        where: { id: { in: ids('ORG') } },
        select: { id: true, name: true },
      }),
      this.prisma.role.findMany({
        where: { id: { in: ids('ROLE') } },
        select: { id: true, name: true },
      }),
      this.prisma.position.findMany({
        where: { id: { in: ids('POSITION') } },
        select: { id: true, name: true },
      }),
      this.prisma.appUser.findMany({
        where: { id: { in: ids('USER') } },
        select: { id: true, loginId: true, employee: { select: { name: true } } },
      }),
    ]);
    const m = new Map<string, string>();
    orgs.forEach((o) => m.set(`ORG:${o.id}`, o.name));
    roles.forEach((o) => m.set(`ROLE:${o.id}`, o.name));
    positions.forEach((o) => m.set(`POSITION:${o.id}`, o.name));
    users.forEach((o) => m.set(`USER:${o.id}`, o.employee?.name ?? o.loginId));
    return m;
  }

  private view(
    r: Prisma.MenuProfileGetPayload<{ include: { targets: true } }>,
    names: Map<string, string>,
  ) {
    const layout = asLayout(r.layout);
    return {
      id: r.id,
      name: r.name,
      description: r.description,
      layout,
      menuCount: layoutKeys(layout).length,
      priority: r.priority,
      isDefault: r.isDefault,
      isActive: r.isActive,
      updatedAt: r.updatedAt,
      targets: r.targets.map((t) => ({
        kind: t.kind as MenuTargetKind,
        targetId: t.targetId,
        name: names.get(`${t.kind}:${t.targetId}`) ?? '(삭제됨)',
      })),
    };
  }
}
