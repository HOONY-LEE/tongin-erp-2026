import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { CalendarDays, ClipboardList, ClipboardPlus, Home } from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import { AppShell } from './AppShell';
import { PlannerDataProvider } from './PlannerData';

/**
 * 플래너(견적사원) 화면.
 * 메뉴: 홈 · 견적관리 · 현장접수(접수 권한 있을 때) · 캘린더. 태블릿은 사이드바, 폰은 아래 메뉴바. 견적 내용은 CS works와 같은 데이터라 여기서 고친 것이 곧 CS works에 보인다.
 */
export default function PlannerLayout() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { can } = useAuth();
  const current =
    pathname === '/'
      ? 'home'
      : pathname.startsWith('/calendar')
        ? 'calendar'
        : pathname === '/leads/new'
          ? 'intake'
          : 'leads';
  return (
    <PlannerDataProvider>
      <AppShell
        back={/^\/leads\/.+/.test(pathname) && current !== 'intake' ? '/leads' : undefined}
        current={current}
        tabs={[
          { key: 'home', path: '/', icon: Home, label: t('plan.nav.home') },
          { key: 'leads', path: '/leads', icon: ClipboardList, label: t('plan.nav.leads') },
          ...(can('LEAD.CREATE')
            ? [
                {
                  key: 'intake',
                  path: '/leads/new',
                  icon: ClipboardPlus,
                  label: t('plan.site.add'),
                },
              ]
            : []),
          { key: 'calendar', path: '/calendar', icon: CalendarDays, label: t('plan.nav.calendar') },
        ]}
      />
    </PlannerDataProvider>
  );
}
