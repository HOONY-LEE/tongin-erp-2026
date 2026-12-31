import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  MENU_CATALOG,
  fixedLayout,
  layoutKeys,
  normalizeLayout,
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

const asLayout = (v: Prisma.JsonValue): MenuLayout => normalizeLayout(v as unknown as MenuLayout);
/** 저장은 고른 메뉴를 고정 묶음·순서로 */
const tidy = (l?: MenuLayout) => fixedLayout(layoutKeys(normalizeLayout(l)));

@Injectable()
export class MenuService {
  constructor(private readonly prisma: PrismaService) {}

  // ── 내 메뉴 ──

  /**
   * 사이드바 — 모두에게 전체 메뉴를 고정 묶음·순서로 준다. 권한 있는 메뉴만 화면에서 남긴다(권한은 /auth/me에 있다).
   * 팀별 메뉴 구성(menu_profile)·예전 개인 메뉴(user_menu_pref)는 남겨 두되 보이는 메뉴를 줄이는 데 쓰지 않는다
   * (2026-12-31 결정: 권한이 있는 메뉴는 누구에게나 모두 보인다).
   */
  layoutFor() {
    return { layout: fixedLayout(MENU_CATALOG.map((m) => m.key)) };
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
      ...this.layoutFor(),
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
