import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ShieldAlert, ArrowRight } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { AppRole } from './types';

// Auth & Landing Pages
import { Login, getDefaultHomeForRole } from './pages/Login';
import { ApplicantLanding } from './pages/ApplicantLanding';
import { ApproverLanding } from './pages/ApproverLanding';

// Portal Pages
import { Dashboard } from './pages/Dashboard';
import { ApplicantDashboard } from './pages/ApplicantDashboard';
import { Segments } from './pages/Segments';
import { NewEvaluation } from './pages/NewEvaluation';
import { Evaluations } from './pages/Evaluations';
import { Applications } from './pages/Applications';
import { Approvals } from './pages/Approvals';
import { Notifications } from './pages/Notifications';
import { AuditLog } from './pages/AuditLog';
import { Admin } from './pages/Admin';
import { InstantCreditCheck } from './pages/InstantCreditCheck';
import { HowItWorks } from './pages/HowItWorks';
import { CustomerPortfolio } from './pages/CustomerPortfolio';
import { FloatingChatbot } from './components/FloatingChatbot';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60 * 5,
    },
  },
});

const LoginRoute: React.FC = () => {
  const { isAuthenticated, isLoading, role } = useAuth();
  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#FFF8F3] flex items-center justify-center text-sm font-semibold text-[#4B5563]">
        Verifying session...
      </div>
    );
  }
  if (isAuthenticated && role) {
    return <Navigate to={getDefaultHomeForRole(role)} replace />;
  }
  return <Login />;
};

const RequireAuth: React.FC = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#FFF8F3] flex items-center justify-center text-sm font-semibold text-[#4B5563]">
        Loading UNITEL Credit Portal...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <Outlet />;
};

const AccessRestricted: React.FC<{ allowed: AppRole[]; userRole: AppRole }> = ({
  allowed,
  userRole,
}) => {
  const navigate = useNavigate();
  const home = getDefaultHomeForRole(userRole);
  return (
    <div className="max-w-lg mx-auto my-12 bg-white rounded-3xl border border-[#FFD7B5] p-8 text-center shadow-xs space-y-4">
      <div className="w-12 h-12 rounded-2xl bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center mx-auto border border-[#FCA5A5]">
        <ShieldAlert className="w-6 h-6" />
      </div>
      <div className="space-y-1.5">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#DC2626]">
          Access Restricted (403)
        </span>
        <h2 className="text-xl font-bold text-[#111827] font-heading">
          Permission required for this workspace
        </h2>
        <p className="text-xs text-[#4B5563] leading-relaxed">
          Your signed-in role (<span className="font-mono font-bold">{userRole}</span>) does not
          have access to this route. Permitted role: <span className="font-mono">{allowed.join(' or ')}</span>.
        </p>
      </div>
      <button
        type="button"
        onClick={() => navigate(home, { replace: true })}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-btn hover:bg-orange-hover text-white text-xs font-bold transition-all cursor-pointer"
      >
        <span>Return to my workspace</span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

const RequireRole: React.FC<{ allowed: AppRole[] }> = ({ allowed }) => {
  const { role } = useAuth();
  if (!role) {
    return <Navigate to="/login" replace />;
  }
  if (!allowed.includes(role)) {
    return <AccessRestricted allowed={allowed} userRole={role} />;
  }
  return <Outlet />;
};

const RoleHomeRedirect: React.FC = () => {
  const { isAuthenticated, isLoading, role } = useAuth();
  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#FFF8F3] flex items-center justify-center text-sm font-semibold text-[#4B5563]">
        Loading session...
      </div>
    );
  }
  if (!isAuthenticated || !role) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={getDefaultHomeForRole(role)} replace />;
};

const AuthenticatedChatbot: React.FC = () => {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <FloatingChatbot /> : null;
};

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Auth Entry */}
            <Route path="/login" element={<LoginRoute />} />
            <Route path="/" element={<RoleHomeRedirect />} />

            {/* Authenticated Single Portal Shell */}
            <Route element={<RequireAuth />}>
              <Route element={<Layout />}>
                {/* Front Desk + Approver + Admin Shared Routes */}
                <Route element={<RequireRole allowed={['front_desk', 'approver', 'admin']} />}>
                  <Route path="/front-desk" element={<Navigate to="/front-desk/apply" replace />} />
                  <Route path="/front-desk/about" element={<ApplicantLanding embeddedInPortal={true} />} />
                  <Route path="/front-desk/dashboard" element={<ApplicantDashboard />} />
                  <Route path="/front-desk/apply" element={<NewEvaluation />} />
                  <Route path="/front-desk/applications" element={<Applications />} />
                  <Route path="/front-desk/notifications" element={<Notifications />} />

                  <Route path="/applicant" element={<Navigate to="/front-desk/apply" replace />} />
                  <Route path="/applicant/about" element={<ApplicantLanding embeddedInPortal={true} />} />
                  <Route path="/applicant/dashboard" element={<ApplicantDashboard />} />
                  <Route path="/applicant/new" element={<NewEvaluation />} />
                  <Route path="/applicant/applications" element={<Applications />} />
                  <Route path="/applicant/notifications" element={<Notifications />} />
                  <Route path="/new-evaluation" element={<NewEvaluation />} />

                  <Route path="/instant-check" element={<InstantCreditCheck />} />
                  <Route path="/approver/instant-check" element={<InstantCreditCheck />} />
                  <Route path="/front-desk/instant-check" element={<InstantCreditCheck />} />
                  <Route path="/notifications" element={<Notifications />} />
                </Route>

                {/* Approver + Admin Exclusive Analytics, Queue, Portfolio, Flow & Audit Routes */}
                <Route element={<RequireRole allowed={['approver', 'admin']} />}>
                  <Route path="/approver" element={<Navigate to="/approver/dashboard" replace />} />
                  <Route path="/approver/about" element={<ApproverLanding embeddedInPortal={true} />} />
                  <Route path="/approver/how-it-works" element={<HowItWorks />} />
                  <Route path="/approver/flow" element={<HowItWorks />} />
                  <Route path="/approver/dashboard" element={<Dashboard />} />
                  <Route path="/approver/portfolio" element={<CustomerPortfolio />} />
                  <Route path="/approver/queue" element={<Approvals />} />
                  <Route path="/approver/applications" element={<Applications />} />
                  <Route path="/approver/evaluations" element={<Evaluations />} />
                  <Route path="/approver/notifications" element={<Notifications />} />
                  <Route path="/approver/audit-log" element={<AuditLog />} />

                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/portfolio" element={<CustomerPortfolio />} />
                  <Route path="/queue" element={<Approvals />} />
                  <Route path="/approvals" element={<Approvals />} />
                  <Route path="/evaluations" element={<Evaluations />} />
                  <Route path="/flow" element={<HowItWorks />} />
                  <Route path="/how-it-works" element={<HowItWorks />} />
                  <Route path="/applicant/how-it-works" element={<HowItWorks />} />
                  <Route path="/audit-log" element={<AuditLog />} />
                </Route>

                {/* Admin Exclusive Routes (User Accounts + Model/Config Admin) */}
                <Route element={<RequireRole allowed={['admin']} />}>
                  <Route path="/admin" element={<Navigate to="/admin/users" replace />} />
                  <Route path="/admin/users" element={<Admin />} />
                  <Route path="/admin/points-panel" element={<Admin />} />
                  <Route path="/admin/segments" element={<Segments />} />
                  <Route path="/admin/data-sources" element={<Admin />} />
                  <Route path="/admin/settings" element={<Admin />} />

                  <Route path="/approver/users" element={<Admin />} />
                  <Route path="/approver/points-panel" element={<Admin />} />
                  <Route path="/approver/segments" element={<Segments />} />
                  <Route path="/approver/data-sources" element={<Admin />} />
                  <Route path="/approver/settings" element={<Admin />} />
                  <Route path="/segments" element={<Segments />} />
                  <Route path="/settings" element={<Admin />} />
                </Route>
              </Route>
            </Route>

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <AuthenticatedChatbot />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
