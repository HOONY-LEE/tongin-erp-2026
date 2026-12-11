import { lazy, Suspense, type ReactNode } from 'react';
import { ToastProvider } from '@sunghoon_lee/akron-ui';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PageSkeleton } from '@web/components/ui';
import { ThemeProvider } from '@web/theme/ThemeProvider';
import { AuthProvider, isFieldUser, useAuth } from '@web/auth/AuthContext';
import { ErrorBoundary } from '@web/components/ErrorBoundary';
import Login from '@web/pages/Login';

const PlannerLayout = lazy(() => import('./PlannerLayout'));
const PlannerHome = lazy(() => import('./PlannerHome'));
const PlannerLeads = lazy(() => import('./PlannerLeads'));
const PlannerLeadDetail = lazy(() => import('./PlannerLeadDetail'));
const PlannerCalendar = lazy(() => import('./PlannerCalendar'));
const FieldLayout = lazy(() => import('@web/field/FieldLayout'));
const FieldWorkOrders = lazy(() => import('@web/field/FieldWorkOrders'));
const FieldWorkOrderDetail = lazy(() => import('@web/field/FieldWorkOrderDetail'));

const page = (el: ReactNode) => <Suspense fallback={<PageSkeleton />}>{el}</Suspense>;

/**
 * 로그인한 사람에 따라 화면이 갈린다.
 *  - 현장 작업팀·전속업체 계정 → 작업 화면(/field)
 *  - 그 밖의 직원(플래너 등) → 플래너 화면
 * 통인 FIELD — 플래너·현장 작업팀·제휴팀이 쓰는 앱. 계정과 서버는 CS works 것 그대로.
 */
function Shell() {
  const { t } = useTranslation();
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', padding: 24, boxSizing: 'border-box' }}>
        <PageSkeleton cards={3} />
      </div>
    );
  }
  if (!user)
    return (
      <Login
        productName={t('plan.appName')}
        lead1={t('plan.loginLead1')}
        lead2={t('plan.loginLead2')}
      />
    );

  if (isFieldUser(user)) {
    return (
      <Routes>
        <Route path="/field" element={page(<FieldLayout />)}>
          <Route index element={page(<FieldWorkOrders />)} />
          <Route path="work-orders/:id" element={page(<FieldWorkOrderDetail />)} />
        </Route>
        <Route path="*" element={<Navigate to="/field" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/" element={page(<PlannerLayout />)}>
        <Route index element={page(<PlannerHome />)} />
        <Route path="leads" element={page(<PlannerLeads />)} />
        <Route path="leads/:id" element={page(<PlannerLeadDetail />)} />
        <Route path="calendar" element={page(<PlannerCalendar />)} />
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
            <AuthProvider>
              <Shell />
            </AuthProvider>
          </ErrorBoundary>
        </BrowserRouter>
      </ToastProvider>
    </ThemeProvider>
  );
}
