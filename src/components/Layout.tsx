import React from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Topbar } from './Topbar';
import { WaveBackdrop } from './WaveBackdrop';
import { ArrowLeft } from 'lucide-react';
import { getDefaultHomeForRole } from '../pages/Login';

export const Layout: React.FC = () => {
  const { role } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;

  const homeTarget = role ? getDefaultHomeForRole(role) : '/login';

  const handleBack = () => {
    if (window.history.length > 2) {
      navigate(-1);
    } else {
      navigate(homeTarget);
    }
  };

  const isAboutPage =
    pathname === '/applicant/about' ||
    pathname === '/front-desk/about' ||
    pathname === '/approver/about';

  const isDashboard =
    pathname === '/approver/dashboard' ||
    pathname === '/applicant/dashboard' ||
    pathname === '/front-desk/dashboard' ||
    pathname === '/front-desk/apply' ||
    pathname === '/applicant/new' ||
    isAboutPage;

  return (
    <div className="relative flex flex-col min-h-screen bg-transparent text-[#111827] w-full overflow-x-hidden">
      {/* Shared Faint Flowing Wave Backdrop across every page */}
      <WaveBackdrop />

      {/* Unified Wave Orange-Gradient Navigation Bar */}
      <Topbar />

      {/* Main Content Container */}
      <main
        className={`relative z-10 flex-1 w-full min-w-0 max-w-full overflow-x-hidden ${
          isAboutPage ? 'p-0' : 'p-4 sm:p-6 lg:p-8 pt-5 sm:pt-7 max-w-[1440px] mx-auto'
        }`}
      >
        {!isDashboard && (
          <div className="mb-3">
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#FFF8F3]/95 hover:bg-white text-[#B93A06] border border-[#FFD7B5] shadow-sm backdrop-blur-sm transition-all hover:-translate-y-0.5 cursor-pointer group"
              title="Return to previous page"
            >
              <ArrowLeft className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5" />
              <span>Back</span>
            </button>
          </div>
        )}

        <div key={pathname} className="animate-page-enter">
          <Outlet />
        </div>
      </main>
    </div>
  );
};
