import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { CalendarDays, Home, Truck } from 'lucide-react';
import { useAuth } from '@web/auth/AuthContext';
import { ClockButton } from '@web/components/attendance/ClockButton';
import { HomeFilled, WorksFilled, CalendarFilled } from '../navIcons';
import { AppShell } from '../AppShell';
import { CrewDataProvider } from './CrewData';

/**
 * 현장 작업팀·전속업체 화면 — 플래너 화면과 같은 틀(태블릿 위 메뉴, 폰 아래 탭, 큰 글씨·설정).
 * 직원 계정이면 머리줄에서 바로 출퇴근.
 */
export default function CrewLayout() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const current =
    pathname === '/' ? 'home' : pathname.startsWith('/calendar') ? 'calendar' : 'works';
  return (
    <CrewDataProvider>
      <AppShell
        back={/^\/works\/.+/.test(pathname) ? '/works' : undefined}
        current={current}
        headerExtra={user?.employeeId ? <ClockButton compact /> : undefined}
        tabs={[
          { key: 'home', path: '/', icon: Home, filled: HomeFilled, label: t('plan.nav.home') },
          {
            key: 'works',
            path: '/works',
            icon: Truck,
            filled: WorksFilled,
            label: t('plan.crew.nav.works'),
          },
          {
            key: 'calendar',
            path: '/calendar',
            icon: CalendarDays,
            filled: CalendarFilled,
            label: t('plan.nav.calendar'),
          },
        ]}
      />
    </CrewDataProvider>
  );
}
