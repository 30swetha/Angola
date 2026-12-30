import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { HeroWorkflowScene } from '../components/Illustrations';
import { UnitelLogo } from '../components/UnitelLogo';
import {
  Smartphone,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';

export const Landing: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated, role } = useAuth();

  const handleEnterApplicant = () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    navigate(role === 'approver' ? '/approver/dashboard' : '/front-desk/apply');
  };

  const handleEnterApprover = () => {
    if (!isAuthenticated) {
      navigate('/login');
      return;
    }
    navigate(role === 'front_desk' ? '/front-desk/apply' : '/approver/dashboard');
  };

  return (
    <div className="min-h-screen bg-[#F97316]/15 p-3 sm:p-6 flex flex-col justify-center">
      {/* Main calm alabaster editorial frame inspired by warm reference composition */}
      <div className="max-w-6xl w-full mx-auto bg-[#FFFFFF] rounded-[28px] border border-[#FFD7B5] shadow-[0_24px_60px_-20px_rgba(24,20,16,0.12)] px-5 sm:px-10 py-6 sm:py-8 space-y-8 animate-page-enter">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#F2E6DA]">
          <UnitelLogo size="lg" subtitle="Angola Equipment Financing" />

          <div className="flex items-center gap-2.5">
            <span className="badge-warm text-xs px-3 py-1">v2.0 Live ML Pipeline</span>
            <button
              type="button"
              onClick={handleEnterApplicant}
              className="btn-outline text-xs py-2 px-4 hidden sm:inline-flex"
            >
              Applicant
            </button>
            <button
              type="button"
              onClick={handleEnterApprover}
              className="btn-primary text-xs py-2 px-4"
            >
              Approver
            </button>
          </div>
        </header>

        {/* Centered Editorial Headline + Friendly Illustration */}
        <section className="text-center space-y-4 pt-2">
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-[#111827] font-heading tracking-tight leading-tight max-w-3xl mx-auto">
            Smart Equipment Financing,{' '}
            <span className="text-orange">we are here</span> to simplify credit
          </h2>
          <p className="text-sm sm:text-base text-[#374151] max-w-2xl mx-auto leading-relaxed">
            Real-time telecom intelligence, dual ML segmentation, and transparent RL underwriting across Angola. Choose your portal below to continue.
          </p>

          <HeroWorkflowScene variant="landing" className="pt-2" />
        </section>

        {/* Dual Portal Entry Cards */}
        <main className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto pt-2">
          {/* Card 1: Applicant Portal */}
          <div className="card-warm p-6 sm:p-7 flex flex-col justify-between space-y-6 bg-[#FFF8F3]/60">
            <div className="space-y-4">
              <div className="w-11 h-11 rounded-2xl bg-orange-soft border border-orange-border flex items-center justify-center text-orange-btn">
                <Smartphone className="w-5 h-5 stroke-[2.2]" />
              </div>

              <div>
                <span className="text-[11px] font-bold text-orange-800 uppercase tracking-wider font-heading">
                  Frontline Originator
                </span>
                <h3 className="text-xl font-bold text-[#111827] font-heading mt-0.5">
                  Applicant portal
                </h3>
                <p className="text-xs sm:text-sm text-[#374151] mt-1 leading-relaxed">
                  Apply for equipment financing and track subscriber applications in real time.
                </p>
              </div>

              <ul className="text-xs sm:text-sm text-[#111827] space-y-2.5 pt-2 border-t border-[#FFD7B5]">
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-green shrink-0" />
                  <span className="font-medium">Streamlined 6-step financing intake</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-green shrink-0" />
                  <span className="font-medium">Live PostgreSQL subscriber lookup</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-green shrink-0" />
                  <span className="font-medium">Zero-penalty thin-file evaluation</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={handleEnterApplicant}
              className="btn-orange w-full py-3 text-sm"
            >
              <span>Enter Applicant Portal</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Card 2: Approver & Admin Portal */}
          <div className="card-warm p-6 sm:p-7 flex flex-col justify-between space-y-6 bg-[#FFF8F3]/60">
            <div className="space-y-4">
              <div className="w-11 h-11 rounded-2xl bg-teal-soft border border-teal/30 flex items-center justify-center text-teal">
                <ShieldCheck className="w-5 h-5 stroke-[2.2]" />
              </div>

              <div>
                <span className="text-[11px] font-bold text-teal uppercase tracking-wider font-heading">
                  Credit Committee &amp; Admin
                </span>
                <h3 className="text-xl font-bold text-[#111827] font-heading mt-0.5">
                  Approver portal
                </h3>
                <p className="text-xs sm:text-sm text-[#374151] mt-1 leading-relaxed">
                  Explore portfolio analytics, Customer Portfolio, ML Flow, and approval queues.
                </p>
              </div>

              <ul className="text-xs sm:text-sm text-[#111827] space-y-2.5 pt-2 border-t border-[#FFD7B5]">
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-green shrink-0" />
                  <span className="font-medium">Live ML dashboard &amp; customer portfolio</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-green shrink-0" />
                  <span className="font-medium">Autoencoder anomaly reason codes &amp; PPO tiers</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-green shrink-0" />
                  <span className="font-medium">Real-time pipeline telemetry &amp; audit logs</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={handleEnterApprover}
              className="btn-orange w-full py-3 text-sm"
            >
              <span>Enter Approver Portal</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </main>

        {/* Footer */}
        <footer className="pt-4 border-t border-[#F2E6DA] text-center text-xs text-[#4B5563] font-medium">
          Unitel Angola &bull; Credit &amp; Equipment Financing Platform &bull; Enterprise Portal
        </footer>
      </div>
    </div>
  );
};
