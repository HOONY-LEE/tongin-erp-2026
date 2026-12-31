import { useCallback, useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Award,
  BadgeCheck,
  Banknote,
  Bot,
  Building2,
  Calculator,
  CalendarClock,
  CalendarDays,
  CalendarX2,
  ClipboardList,
  MapPinned,
  Code2,
  DoorOpen,
  Briefcase,
  Building,
  Hexagon,
  FileSignature,
  Gauge,
  Handshake,
  HardDrive,
  Headphones,
  MessageSquareText,
  PhoneForwarded,
  Inbox,
  Landmark,
  LayoutDashboard,
  LayoutTemplate,
  LifeBuoy,
  ListTodo,
  Megaphone,
  Network,
  Package,
  PanelsTopLeft,
  Plane,
  Receipt,
  ScrollText,
  Send,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Store,
  Tag,
  UserRound,
  Workflow,
  SlidersHorizontal,
  Route,
  Truck,
  ReceiptText,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  DEFAULT_MENU_LAYOUT,
  isBranchAccount,
  menuDef,
  type MenuDef,
  type MenuLayout,
} from '@tongin/shared';
import { api } from './api';
import { useAuth } from '../auth/AuthContext';

/** 카탈로그의 아이콘 이름 → 컴포넌트(카탈로그에 새 아이콘을 쓰면 여기 한 줄 추가) */
const ICONS: Record<string, LucideIcon> = {
  Code2,
  Award,
  BadgeCheck,
  Banknote,
  Bot,
  Building2,
  Calculator,
  CalendarClock,
  CalendarDays,
  CalendarX2,
  ClipboardList,
  DoorOpen,
  Briefcase,
  Building,
  Hexagon,
  FileSignature,
  Gauge,
  Handshake,
  HardDrive,
  Headphones,
  MessageSquareText,
  PhoneForwarded,
  Inbox,
  Landmark,
  LayoutDashboard,
  LayoutTemplate,
  LifeBuoy,
  ListTodo,
  Megaphone,
  Network,
  Package,
  PanelsTopLeft,
  Plane,
  Receipt,
  ScrollText,
  Send,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Store,
  Tag,
  UserRound,
  Workflow,
  SlidersHorizontal,
  Route,
  Truck,
  ReceiptText,
  MapPinned,
};
export const menuIcon = (m?: MenuDef): LucideIcon => (m && ICONS[m.icon]) || LayoutDashboard;

/** 가맹점 계정에서만 달리 부르는 메뉴 이름 */
const BRANCH_LABEL: Record<string, 'nav.branchLeads' | 'nav.branchStatements'> = {
  leads: 'nav.branchLeads',
  'branch-settlement': 'nav.branchStatements',
};

/** 메뉴 이름 — i18n에 있으면 그 언어로, 없으면 카탈로그 기본 이름 */
export function useMenuLabel() {
  const { t } = useTranslation();
  const branch = isBranchAccount(useAuth().user);
  return useCallback(
    (key: string) => {
      const m = menuDef(key);
      if (!m) return key;
      if (branch && BRANCH_LABEL[key]) return t(BRANCH_LABEL[key]);
      return m.i18n ? t(`nav.${m.i18n}`, { defaultValue: m.label }) : m.label;
    },
    [t, branch],
  );
}

export interface MyMenu {
  /** 팀에 보일 메뉴 — 묶음·순서는 모두 같다 */
  layout: MenuLayout;
}

const CACHE_KEY = 'tongin_menu';
const EVENT = 'tongin:menu-changed';

function readCache(userId?: string): MyMenu | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { userId?: string; menu: MyMenu };
    return v.userId === userId ? v.menu : null;
  } catch {
    return null;
  }
}
function writeCache(userId: string | undefined, menu: MyMenu) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ userId, menu }));
  } catch {
    /* 저장 못 해도 다음에 다시 받는다 */
  }
}

const FALLBACK: MyMenu = { layout: DEFAULT_MENU_LAYOUT };

/**
 * 내 사이드바 메뉴. 지난번 받은 것을 먼저 그리고(깜빡임 없이) 서버 값으로 바꾼다.
 * 받기 전·실패 시엔 전체 기본 메뉴(권한으로 걸러짐).
 */
export function useMyMenu(userId?: string) {
  const [menu, setMenu] = useState<MyMenu>(() => readCache(userId) ?? FALLBACK);
  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const m = await api<MyMenu>('/menus/me');
      setMenu(m);
      writeCache(userId, m);
    } catch {
      /* 서버가 아직 메뉴 API를 모르면 기본 메뉴 그대로 */
    }
  }, [userId]);
  useEffect(() => {
    setMenu(readCache(userId) ?? FALLBACK);
    void load();
    const on = () => void load();
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, [userId, load]);
  return menu;
}

/** 메뉴 구성이 바뀌었다고 사이드바에 알린다(관리자가 메뉴 구성을 저장한 뒤) */
export const notifyMenuChanged = () => window.dispatchEvent(new Event(EVENT));
