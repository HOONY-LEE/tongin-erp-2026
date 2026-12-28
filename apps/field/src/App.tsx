import { lazy, Suspense, type ReactNode } from 'react';
import { ToastProvider } from '@sunghoon_lee/akron-ui';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { EstimateSkeleton } from '@web/components/estimate/EstimateSkeleton';
import { ListSkeleton, PageLoader, PageSkeleton } from './ui';
import { ThemeProvider } from '@web/theme/ThemeProvider';
import { AuthProvider, isFieldUser, useAuth } from '@web/auth/AuthContext';
import { ErrorBoundary } from '@web/components/ErrorBoundary';
import Login from '@web/pages/Login';

const PlannerLayout = lazy(() => import('./PlannerLayout'));
const PlannerHome = lazy(() => import('./PlannerHome'));
const PlannerApprovals = lazy(() => import('./PlannerApprovals'));
const PlannerLeads = lazy(() => import('./PlannerLeads'));
const PlannerLeadDetail = lazy(() => import('./PlannerLeadDetail'));
const PlannerCalendar = lazy(() => import('./PlannerCalendar'));
const PlannerSiteIntake = lazy(() => import('./PlannerSiteIntake'));
const PlannerPromo = lazy(() => import('./PlannerPromo'));
const PromoDoc = lazy(() => import('./PlannerPromo').then((m) => ({ default: m.PromoDoc })));
const PromoVideo = lazy(() => import('./PlannerPromo').then((m) => ({ default: m.PromoVideo })));
const CrewLayout = lazy(() => import('./crew/CrewLayout'));
const CrewHome = lazy(() => import('./crew/CrewHome'));
const CrewWorks = lazy(() => import('./crew/CrewWorks'));
const CrewWorkDetail = lazy(() => import('./crew/CrewWorkDetail'));
const CrewCalendar = lazy(() => import('./crew/CrewCalendar'));

/** 화면 파일을 받는 동안 — 곧 뜰 화면과 같은 모양의 자리(기본은 목록) */
const page = (el: ReactNode, waiting: ReactNode = <ListSkeleton />) => (
  <Suspense fallback={waiting}>{el}</Suspense>
);

/**
 * 로그인한 사람에 따라 화면이 갈린다.
 *  - 현장 작업팀·전속업체 계정 → 작업팀 화면(내 작업·작업지시서·사진·시작/완료)
 *  - 그 밖의 직원(플래너 등) → 플래너 화면
 * 통인현장앱 — 플래너·현장 작업팀·제휴팀이 쓰는 앱. 계정과 서버는 CS works 것 그대로.
 */
function Shell() {
  const { t } = useTranslation();
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', padding: 24, boxSizing: 'border-box' }}>
        <PageLoader />
        <PageSkeleton cards={3} />
      </div>
    );
  }
  if (!user)
    return (
      <Login
        fit
        productName={t('plan.appName')}
        lead1={t('plan.loginLead1')}
        lead2={t('plan.loginLead2')}
      />
    );

  if (isFieldUser(user)) {
    return (
      <Routes>
        <Route path="/" element={page(<CrewLayout />)}>
          <Route index element={page(<CrewHome />)} />
          <Route path="works" element={page(<CrewWorks />)} />
          <Route path="works/:id" element={page(<CrewWorkDetail />, <PageSkeleton />)} />
          <Route path="calendar" element={page(<CrewCalendar />)} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/" element={page(<PlannerLayout />)}>
        <Route index element={page(<PlannerHome />)} />
        <Route path="leads" element={page(<PlannerLeads />)} />
        <Route path="corp" element={page(<PlannerLeads line="B2B_MOVING" />)} />
        <Route path="leads/new" element={page(<PlannerSiteIntake />, <PageSkeleton />)} />
        <Route path="leads/:id" element={page(<PlannerLeadDetail />, <EstimateSkeleton />)} />
        <Route path="calendar" element={page(<PlannerCalendar />)} />
        <Route path="approvals" element={page(<PlannerApprovals />)} />
        <Route path="promo" element={page(<PlannerPromo />)} />
        <Route path="promo/docs/:key" element={page(<PromoDoc />, <PageSkeleton />)} />
        <Route path="promo/videos/:key" element={page(<PromoVideo />, <PageSkeleton />)} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <BrowserRouter>
          <ErrorBoundary fullPage>
            <AuthProvider client="APP">
              <Shell />
            </AuthProvider>
          </ErrorBoundary>
        </BrowserRouter>
      </ToastProvider>
    </ThemeProvider>
  );
}
