import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { CalendarDays, Home, Truck } from 'lucide-react';
import { HomeFilled, WorksFilled, CalendarFilled } from '../navIcons';
import { AppShell } from '../AppShell';
import { CrewDataProvider } from './CrewData';

/**
 * 현장 작업팀·전속업체 화면 — 플래너 화면과 같은 틀(태블릿 위 메뉴, 폰 아래 탭, 큰 글씨·설정).
 */
export default function CrewLayout() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const current =
    pathname === '/' ? 'home' : pathname.startsWith('/calendar') ? 'calendar' : 'works';
  return (
    <CrewDataProvider>
      <AppShell
        back={/^\/works\/.+/.test(pathname) ? '/works' : undefined}
        current={current}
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
