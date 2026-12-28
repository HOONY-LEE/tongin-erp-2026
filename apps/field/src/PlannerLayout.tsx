import { useTranslation } from 'react-i18next';
import { useLocation, useSearchParams } from 'react-router-dom';
import { Building2, CalendarDays, ClipboardList, ClipboardPlus, Home } from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import { HomeFilled, LeadsFilled, IntakeFilled, CalendarFilled, CorpFilled } from './navIcons';
import { AppShell } from './AppShell';
import { PlannerDataProvider } from './PlannerData';

/**
 * 플래너(견적사원) 화면.
 * 메뉴: 홈 · 견적관리 · 현장접수(접수 권한 있을 때) · 캘린더 · 기업이전(옛 앱과 같은 순서). 태블릿은 사이드바, 폰은 아래 메뉴바. 견적 내용은 CS works와 같은 데이터라 여기서 고친 것이 곧 CS works에 보인다.
 */
export default function PlannerLayout() {
  const { t } = useTranslation();
  const { pathname, state } = useLocation();
  const [params] = useSearchParams();
  const { can } = useAuth();
  // 기업이전 목록에서 연 상세·기업이전 접수는 '기업이전' 메뉴에 머문다
  const fromCorp = (state as { from?: string } | null)?.from === '/corp';
  const corpIntake = pathname === '/leads/new' && params.get('line') === 'B2B_MOVING';
  const current =
    pathname === '/'
      ? 'home'
      : pathname === '/approvals'
        ? 'approvals'
        : pathname.startsWith('/promo')
          ? 'promo'
          : pathname.startsWith('/calendar')
            ? 'calendar'
            : pathname === '/corp' || fromCorp || corpIntake
              ? 'corp'
              : pathname === '/leads/new'
                ? 'intake'
                : 'leads';
  // 견적·기업이전 상세와 현장접수 — 적는 화면이라 폰 아래 메뉴바 없이 뒤로 단추만
  const inner = /^\/leads\/.+/.test(pathname);
  // 홍보 자료·대표 승인은 메뉴바에 없는 화면 — 목록은 홈으로, 자료·영상은 목록으로 돌아간다
  const homeBack =
    current === 'approvals'
      ? '/'
      : current === 'promo'
        ? pathname === '/promo'
          ? '/'
          : '/promo'
        : undefined;
  return (
    <PlannerDataProvider>
      <AppShell
        back={inner ? (current === 'corp' ? '/corp' : '/leads') : homeBack}
        hideTabbar={inner}
        current={current}
        tabs={[
          { key: 'home', path: '/', icon: Home, filled: HomeFilled, label: t('plan.nav.home') },
          {
            key: 'leads',
            path: '/leads',
            icon: ClipboardList,
            filled: LeadsFilled,
            label: t('plan.nav.leads'),
          },
          ...(can('LEAD.CREATE')
            ? [
                {
                  key: 'intake',
                  path: '/leads/new',
                  icon: ClipboardPlus,
                  filled: IntakeFilled,
                  label: t('plan.site.add'),
                },
              ]
            : []),
          {
            key: 'calendar',
            path: '/calendar',
            icon: CalendarDays,
            filled: CalendarFilled,
            label: t('plan.nav.calendar'),
          },
          {
            key: 'corp',
            path: '/corp',
            icon: Building2,
            filled: CorpFilled,
            label: t('plan.nav.corp'),
          },
        ]}
      />
    </PlannerDataProvider>
  );
}
