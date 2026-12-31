import { lazy, Suspense, useEffect, useRef, type ReactNode } from 'react';
import { ToastProvider } from '@sunghoon_lee/akron-ui';
import { PageLoader, PageSkeleton } from './components/ui';
import { ToHubTab } from './pages/ToHubTab';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ThemeProvider } from './theme/ThemeProvider';
import { AuthProvider, isFieldUser, useAuth } from './auth/AuthContext';
import AppLayout from './layout/AppLayout';
import Login from './pages/Login';
import DesktopLogin from './pages/DesktopLogin';
import { isDesktop, setWindowMode } from './lib/desktop';
import { ErrorBoundary } from './components/ErrorBoundary';

// 화면별로 따로 받는다(라우트 코드 분할) — 첫 화면은 로그인·레이아웃만 받고,
// 무거운 화면(에이전트 빌더·지도·캠페인 편집기 등)은 열 때 받는다.
const Dashboard = lazy(() => import('./pages/Dashboard'));
const DashboardEdit = lazy(() => import('./pages/DashboardEdit'));
const DashboardAdmin = lazy(() => import('./pages/DashboardAdmin'));
const MenuMgmt = lazy(() => import('./pages/MenuMgmt'));
const AiAdmin = lazy(() => import('./pages/AiAdmin'));
const DevTools = lazy(() => import('./pages/DevTools'));
const BranchTerritory = lazy(() => import('./pages/BranchTerritory'));
const TossCenter = lazy(() => import('./pages/TossCenter'));
const ClosureCalendar = lazy(() => import('./pages/ClosureCalendar'));
const Chatbot = lazy(() => import('./pages/Chatbot'));
const WidgetStudio = lazy(() => import('./pages/WidgetStudio'));
const SystemLogs = lazy(() => import('./pages/SystemLogs'));
const AccessLogs = lazy(() => import('./pages/AccessLogs'));
const Spaces = lazy(() => import('./pages/Spaces'));
const Drive = lazy(() => import('./pages/Drive'));
const DashboardTemplateEdit = lazy(() => import('./pages/DashboardTemplateEdit'));
const DashboardTemplateSettings = lazy(() => import('./pages/DashboardTemplateSettings'));
const Leads = lazy(() => import('./pages/Leads'));
const LeadWorkspace = lazy(() => import('./pages/LeadWorkspace'));
const PublicSign = lazy(() => import('./pages/PublicSign'));
const PublicTerms = lazy(() => import('./pages/PublicTerms'));
const PublicLeadEdit = lazy(() => import('./pages/PublicLeadEdit'));
const Estimates = lazy(() => import('./pages/Estimates'));
const EstimateDetail = lazy(() => import('./pages/EstimateDetail'));
const Contracts = lazy(() => import('./pages/Contracts'));
const ContractDetail = lazy(() => import('./pages/ContractDetail'));
const WorkOrders = lazy(() => import('./pages/WorkOrders'));
const WorkOrderDetail = lazy(() => import('./pages/WorkOrderDetail'));
const Customers = lazy(() => import('./pages/Customers'));
const Products = lazy(() => import('./pages/Products'));
const CbmItems = lazy(() => import('./pages/CbmItems'));
const Campaigns = lazy(() => import('./pages/Campaigns'));
const HrPolicies = lazy(() => import('./pages/HrPolicies'));
const MaterialsHub = lazy(() => import('./pages/MaterialsHub'));
const CustomerSettlement = lazy(() => import('./pages/CustomerSettlement'));
const Billing = lazy(() => import('./pages/Billing'));
const Support = lazy(() => import('./pages/Support'));
const AiAssistant = lazy(() => import('./pages/AiAssistant'));
const AgentBlueprints = lazy(() => import('./pages/AgentBlueprints'));
const AgentBuilder = lazy(() => import('./pages/AgentBuilder'));
const AgentCreate = lazy(() => import('./pages/AgentCreate'));
const CampaignEditor = lazy(() => import('./pages/CampaignEditor'));
const OrgUnits = lazy(() => import('./pages/OrgUnits'));
const ProductMgmt = lazy(() => import('./pages/ProductMgmt'));
const OrgMgmt = lazy(() => import('./pages/OrgMgmt'));
const Profile = lazy(() => import('./pages/Profile'));
const Duties = lazy(() => import('./pages/Duties'));
const B2bMove = lazy(() => import('./pages/B2bMove'));
const Knowledge = lazy(() => import('./pages/Knowledge'));
const BusinessFlow = lazy(() => import('./pages/BusinessFlow'));
const CeoApprovals = lazy(() => import('./pages/CeoApprovals'));
const Performance = lazy(() => import('./pages/Performance'));
const PublicStatement = lazy(() => import('./pages/PublicStatement'));
const FranchiseMgmt = lazy(() => import('./pages/FranchiseMgmt'));
const BranchSettlement = lazy(() => import('./pages/BranchSettlement'));
const Approvals = lazy(() => import('./pages/Approvals'));
const Leave = lazy(() => import('./pages/Leave'));
const Attendance = lazy(() => import('./pages/Attendance'));
const Accounts = lazy(() => import('./pages/Accounts'));
const ProductDetail = lazy(() => import('./pages/ProductDetail'));
const CsSettings = lazy(() => import('./pages/CsSettings'));
const AssignRules = lazy(() => import('./pages/AssignRules'));
const Alliances = lazy(() => import('./pages/Alliances'));
const CallCenter = lazy(() => import('./pages/CallCenter'));
const SmsHistory = lazy(() => import('./pages/SmsHistory'));
const Extensions = lazy(() => import('./pages/Extensions'));
const CalendarPage = lazy(() => import('./pages/Calendar'));
const Notices = lazy(() => import('./pages/Notices'));
const Tasks = lazy(() => import('./pages/Tasks'));
const Assets = lazy(() => import('./pages/Assets'));
const FieldLayout = lazy(() => import('./field/FieldLayout'));
const FieldWorkOrders = lazy(() => import('./field/FieldWorkOrders'));
const FieldWorkOrderDetail = lazy(() => import('./field/FieldWorkOrderDetail'));

/** 화면 코드를 받는 동안 뼈대를 보여 준다. 화면(탭)마다 따로 감싸서, 탭 하나를 받는 동안 다른 탭은 그대로 둔다. */
const page = (el: ReactNode) => <Suspense fallback={<PageSkeleton />}>{el}</Suspense>;

/** 예전 입금확인 주소 — 상세(?detail=)까지 고객 정산으로 넘긴다 */
function OldPaymentsConfirm() {
  const { search } = useLocation();
  return <Navigate to={`/customer-settlement${search}`} replace />;
}

function Shell() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  // 로그아웃·만료로 사람이 빠지면 주소를 처음(/)으로 — 다음에 로그인한 사람이 앞사람이 보던 화면에서 시작하지 않게
  const had = useRef(false);
  useEffect(() => {
    if (user) had.current = true;
    else if (had.current) {
      had.current = false;
      navigate('/', { replace: true });
    }
  }, [user, navigate]);
  // 데스크톱 앱 — 로그인 전엔 작은 창, 로그인하면 큰 창
  useEffect(() => {
    if (!loading) setWindowMode(user ? 'app' : 'login');
  }, [user, loading]);
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', padding: 24, boxSizing: 'border-box' }}>
        <PageLoader />
        <PageSkeleton cards={3} />
      </div>
    );
  }
  if (!user) return isDesktop ? <DesktopLogin /> : <Login />;

  // 전속업체·현장 작업팀은 관리자 ERP를 쓸 일이 없다 — 라우트 트리 자체를 분리한다.
  // (같은 트리에 두고 catch-all 리다이렉트를 넣으면, 라우터가 "/" 같은 구체적 경로를
  //  와일드카드보다 우선해서 관리자 대시보드로 들어가 버린다.)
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
      {/* 현장 화면(/field)은 현장 작업팀·전속업체 계정 전용 — 관리자 쪽에선 당분간 감춘다.
          예전에 바탕화면 앱(start_url=/field)으로 설치해 둔 관리자도 여기로 열리면
          아래 catch-all이 대시보드로 보낸다. */}
      <Route element={<AppLayout />}>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={page(<Dashboard />)} />
        <Route path="/dashboard/edit" element={page(<DashboardEdit />)} />
        <Route path="/dashboard-admin" element={page(<DashboardAdmin />)} />
        <Route path="/menu-mgmt" element={page(<MenuMgmt />)} />
        <Route path="/ai-admin" element={page(<AiAdmin />)} />
        <Route path="/dev-tools" element={page(<DevTools />)} />
        <Route path="/system-logs" element={page(<SystemLogs />)} />
        <Route path="/access-logs" element={page(<AccessLogs />)} />
        <Route path="/spaces" element={page(<Spaces />)} />
        <Route path="/drive" element={page(<Drive />)} />
        <Route path="/dashboard-admin/widgets" element={page(<WidgetStudio />)} />
        <Route path="/dashboard-admin/widgets/:wid" element={page(<WidgetStudio />)} />
        <Route path="/dashboard-admin/:id" element={page(<DashboardTemplateEdit />)} />
        <Route path="/dashboard-admin/:id/settings" element={page(<DashboardTemplateSettings />)} />
        <Route path="/ai" element={page(<AiAssistant />)} />
        <Route path="/leads" element={page(<Leads />)} />
        <Route path="/leads/:id" element={page(<LeadWorkspace />)} />
        <Route path="/calendar" element={page(<CalendarPage />)} />
        {/* 마감 캘린더 — 캘린더를 이사일 마감만 보이게 */}
        <Route path="/closures" element={page(<ClosureCalendar />)} />
        <Route path="/chatbot" element={page(<Chatbot />)} />
        <Route path="/estimates" element={page(<Estimates />)} />
        <Route path="/estimates/:id" element={page(<EstimateDetail />)} />
        <Route path="/contracts" element={page(<Contracts />)} />
        <Route path="/contracts/:id" element={page(<ContractDetail />)} />
        <Route path="/work-orders" element={page(<WorkOrders />)} />
        <Route path="/work-orders/:id" element={page(<WorkOrderDetail />)} />
        <Route path="/customers" element={page(<Customers />)} />
        <Route path="/products" element={page(<Products />)} />
        <Route path="/products/:id" element={page(<ProductDetail />)} />
        <Route path="/cbm-items" element={page(<CbmItems />)} />
        <Route path="/materials" element={page(<MaterialsHub />)} />
        <Route path="/customer-settlement" element={page(<CustomerSettlement />)} />
        {/* 예전 정산·미수금 주소 */}
        <Route
          path="/settlements"
          element={<Navigate to="/customer-settlement?section=receivables" replace />}
        />
        <Route path="/billing" element={page(<Billing />)} />
        <Route
          path="/material-orders"
          element={<ToHubTab path="/branches" param="section" value="orders" />}
        />
        {/* 리빙·케어 메뉴는 없앴다 — 리빙·케어도 접수 화면에서(상품: 리빙·케어) */}
        <Route path="/service-orders" element={<Navigate to="/leads" replace />} />
        <Route path="/support" element={page(<Support />)} />
        <Route path="/campaigns" element={page(<Campaigns />)} />
        <Route path="/campaigns/:id" element={page(<CampaignEditor />)} />
        <Route path="/hr" element={page(<HrPolicies />)} />
        <Route path="/performance" element={page(<Performance />)} />
        <Route path="/duties" element={page(<Duties />)} />
        <Route
          path="/franchise"
          element={<ToHubTab path="/branches" param="section" value="contract" />}
        />
        <Route
          path="/franchise-leads"
          element={<ToHubTab path="/branches" param="section" value="recruit" />}
        />
        <Route path="/knowledge" element={page(<Knowledge />)} />
        <Route path="/business-flow" element={page(<BusinessFlow />)} />
        <Route path="/ceo-approvals" element={page(<CeoApprovals />)} />
        <Route path="/b2b-crm" element={page(<B2bMove />)} />
        <Route path="/org-units" element={page(<OrgUnits />)} />
        {/* 새 메뉴 구조 (CASE: 메뉴 재편) */}
        <Route path="/product-mgmt" element={page(<ProductMgmt />)} />
        <Route path="/partner-mgmt" element={<Navigate to="/b2b-crm" replace />} />
        <Route path="/alliances" element={page(<Alliances key="AFFILIATE" kind="AFFILIATE" />)} />
        <Route path="/exclusives" element={page(<Alliances key="EXCLUSIVE" kind="EXCLUSIVE" />)} />
        <Route path="/callcenter" element={page(<CallCenter />)} />
        <Route path="/cs-settings" element={page(<CsSettings />)} />
        <Route path="/assign-rules" element={page(<AssignRules />)} />
        <Route path="/callcenter/:callId" element={page(<CallCenter />)} />
        <Route path="/sms-history" element={page(<SmsHistory />)} />
        <Route path="/extensions" element={page(<Extensions />)} />
        <Route path="/move-closures" element={<Navigate to="/calendar?only=closure" replace />} />
        <Route path="/org-mgmt" element={page(<OrgMgmt />)} />
        {/* 프로필 — 내 프로필(/profile)과 다른 직원(/profile/:id), 로그인한 직원이면 누구나 */}
        <Route path="/profile" element={page(<Profile />)} />
        <Route path="/profile/:id" element={page(<Profile />)} />
        <Route path="/payments-confirm" element={<OldPaymentsConfirm />} />
        <Route path="/branches" element={page(<FranchiseMgmt />)} />
        <Route path="/branch-territory" element={page(<BranchTerritory />)} />
        <Route path="/toss" element={page(<TossCenter key="CONSULT" kind="CONSULT" />)} />
        <Route path="/work-toss" element={page(<TossCenter key="ESTIMATE" kind="ESTIMATE" />)} />
        <Route path="/branch-settlement" element={page(<BranchSettlement />)} />
        <Route path="/approvals" element={page(<Approvals />)} />
        <Route path="/leave" element={page(<Leave />)} />
        <Route path="/attendance" element={page(<Attendance />)} />
        <Route path="/accounts" element={page(<Accounts />)} />
        {/* 공통 업무 — 공지사항·작업관리·계약/자산·지점 관리 기록 */}
        <Route path="/notices" element={page(<Notices />)} />
        <Route path="/tasks" element={page(<Tasks />)} />
        <Route path="/assets" element={page(<Assets />)} />
        <Route
          path="/branch-cases"
          element={<ToHubTab path="/branches" param="section" value="cases" />}
        />
        <Route path="/agent-builder" element={page(<AgentBlueprints />)} />
        <Route path="/agent-builder/new" element={page(<AgentCreate />)} />
        <Route path="/agent-builder/:id" element={page(<AgentBuilder />)} />
        {/* 예전 주소(AI 에이전트 관리) */}
        <Route path="/ai-agents/*" element={<Navigate to="/agent-builder" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            {/* 고객이 문자로 받은 견적서·서명 링크 — 로그인 없이 연다 */}
            <Route
              path="/s/:token"
              element={<ErrorBoundary fullPage>{page(<PublicSign />)}</ErrorBoundary>}
            />
            {/* 가맹점이 문자로 받은 정산서 링크 */}
            <Route
              path="/st/:token"
              element={<ErrorBoundary fullPage>{page(<PublicStatement />)}</ErrorBoundary>}
            />
            {/* 이사화물 표준약관 — 고객 문자에 넣는 링크 */}
            <Route
              path="/terms"
              element={<ErrorBoundary fullPage>{page(<PublicTerms />)}</ErrorBoundary>}
            />
            {/* 고객이 문자로 받은 접수결과 링크 — 이사일·주소를 직접 고친다 */}
            <Route
              path="/r/:token"
              element={<ErrorBoundary fullPage>{page(<PublicLeadEdit />)}</ErrorBoundary>}
            />
            <Route
              path="*"
              element={
                <ErrorBoundary fullPage>
                  <AuthProvider>
                    <Shell />
                  </AuthProvider>
                </ErrorBoundary>
              }
            />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </ThemeProvider>
  );
}
