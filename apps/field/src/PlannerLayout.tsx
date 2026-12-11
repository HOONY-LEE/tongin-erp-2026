import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { CalendarDays, ClipboardList, Home } from 'lucide-react';
import { AppShell } from './AppShell';
import { PlannerDataProvider } from './PlannerData';

/**
 * 플래너(견적사원) 화면.
 * 옛 플래너 앱의 큰 틀을 따른다 — 태블릿은 위 머리줄에 글자 메뉴(홈·견적관리·캘린더),
 * 폰은 앱처럼 아래 탭. 견적 내용은 CS works와 같은 데이터라 여기서 고친 것이 곧 CS works에 보인다.
 */
export default function PlannerLayout() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const current =
    pathname === '/' ? 'home' : pathname.startsWith('/calendar') ? 'calendar' : 'leads';
  return (
    <PlannerDataProvider>
      <AppShell
        current={current}
        back={/^\/leads\/.+/.test(pathname) ? '/leads' : undefined}
        tabs={[
          { key: 'home', path: '/', icon: Home, label: t('plan.nav.home') },
          { key: 'leads', path: '/leads', icon: ClipboardList, label: t('plan.nav.leads') },
          { key: 'calendar', path: '/calendar', icon: CalendarDays, label: t('plan.nav.calendar') },
        ]}
      />
    </PlannerDataProvider>
  );
}
