import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { HeroWorkflowScene } from '../components/Illustrations';
import { UnitelLogo } from '../components/UnitelLogo';
import { fetchDashboardData, DashboardData } from '../lib/dataSources';
import {
  ShieldAlert,
  Percent,
  Lock,
  Layers,
  Database,
  FileCheck2,
  Phone,
  Mail,
  Plus,
  X,
  ShieldCheck,
  CheckCircle2,
  TrendingUp,
  Clock,
  LogIn,
  Sliders,
} from 'lucide-react';

export interface ApproverLandingProps {
  embeddedInPortal?: boolean;
}

export const ApproverLanding: React.FC<ApproverLandingProps> = ({ embeddedInPortal = false }) => {
  const navigate = useNavigate();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [liveStats, setLiveStats] = useState<DashboardData | null>(null);

  useEffect(() => {
    fetchDashboardData().then(setLiveStats).catch(() => setLiveStats(null));
  }, []);

  const toggleFaq = (index: number) => {
    setOpenFaq(openFaq === index ? null : index);
  };

  const handleEnterPortal = () => {
    navigate('/approver/dashboard');
  };

  const underwritingGuidelines = [
    {
      icon: Percent,
      title: '30% Net Income EMI Cap',
      text: 'Monthly installment must not exceed 30% of stated or verified monthly income',
      badge: 'Max 30% EMI',
    },
    {
      icon: Lock,
      title: 'Starter Financing Cap',
      text: 'S1 cash-only and thin-file subscribers receive safe starter limits calibrated by PPO RL',
      badge: '50,000 Kz Starter',
    },
    {
      icon: ShieldAlert,
      title: 'Autoencoder + IF Anomaly Detection',
      text: 'Unsupervised reconstruction error & isolation trees flag anomalous sessions with reason codes',
      badge: 'Explainable ML',
    },
    {
      icon: Layers,
      title: 'Dual-Layer HDBSCAN + GMM',
      text: 'Separates telecom behavior (S1–S8) from network + app usage patterns cleanly',
      badge: 'Dual Segments',
    },
    {
      icon: Database,
      title: 'PostgreSQL Real-Time Pipeline',
      text: 'Live streaming xDRs, subscriber features, timeseries forecasting & RL loan decisions',
      badge: 'Live Postgres',
    },
    {
      icon: FileCheck2,
      title: 'Immutable Audit Logging',
      text: 'Every model run, analyst submission, and committee approval is permanently recorded',
      badge: 'Audit Trail',
    },
  ];

  const committeeFaqs = [
    {
      q: 'What is the decision protocol for pending loan applications?',
      a: 'Inspect the subscriber ML anomaly risk gauge, Autoencoder contributing reason codes, forecast early-warning deltas, and PPO RL action tier in Customer Portfolio before recording a committee decision.',
    },
    {
      q: 'How does the Zero-Penalty Principle protect thin-file subscribers?',
      a: 'Subscribers with sparse telemetry are clearly marked with a thin-file confidence badge without punitive assumptions, allowing safe STARTER_EMI paths.',
    },
    {
      q: 'How does dual segmentation improve underwriting precision?',
      a: 'Layer 1 groups core Unitel telecom/wallet stability (S1/S3/S5/S7/S8), while Layer 2 captures real-time network experience and digital usage patterns.',
    },
    {
      q: 'How are email notices delivered to subscribers and committee members?',
      a: 'Transactional HTML emails are dispatched via Brevo REST API and Gmail SMTP endpoints and traced inside the Notifications ledger.',
    },
  ];

  const fastTrackCount = liveStats
    ? (liveStats.loan_decision_breakdown['ENHANCED_EMI'] || 0) +
      (liveStats.loan_decision_breakdown['PREMIUM_EMI'] || 0)
    : null;
  const starterStdCount = liveStats
    ? (liveStats.loan_decision_breakdown['STARTER_EMI'] || 0) +
      (liveStats.loan_decision_breakdown['STANDARD_EMI'] || 0)
    : null;
  const fraudHoldCount = liveStats ? liveStats.anomaly_flag_count : null;

  return (
    <div className="min-h-screen w-full bg-[#FFF8F3] text-[#111827] flex flex-col justify-between overflow-x-hidden font-sans">
      {/* Standalone Top Nav */}
      {!embeddedInPortal && (
        <header className="sticky top-0 z-20 h-18 bg-[#FFFFFF]/95 backdrop-blur-md border-b border-orange-border px-4 sm:px-8 flex items-center justify-between">
          <UnitelLogo size="lg" subtitle="Credit Management & Underwriting" />

          <button
            type="button"
            onClick={handleEnterPortal}
            className="btn-orange px-5 py-2.5 text-xs sm:text-sm font-heading"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Enter Approver Portal</span>
          </button>
        </header>
      )}

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-14 w-full min-w-0 animate-page-enter">
        {/* Section 1: Calm Editorial Hero + Live PostgreSQL Triage Summary */}
        <section className="card-warm p-6 sm:p-10 bg-[#FFFFFF] space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-teal-soft border border-teal/30 text-teal text-xs font-bold uppercase tracking-wider font-heading">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Credit Committee &amp; Portfolio Governance</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-heading tracking-tight text-[#111827] leading-tight">
                Institutional risk intelligence and{' '}
                <span className="text-orange">ML underwriting.</span>
              </h1>

              <p className="text-sm sm:text-base text-[#374151] font-medium leading-relaxed max-w-xl">
                Review live subscriber portfolios backed by PostgreSQL, inspect explainable Autoencoder anomalies, and monitor PPO loan tier policies in real time.
              </p>

              <div className="grid grid-cols-3 gap-3 pt-2 max-w-lg">
                <div className="p-4 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5]">
                  <div className="text-base sm:text-lg font-bold text-orange-btn font-heading">PostgreSQL</div>
                  <div className="text-xs text-[#374151] font-semibold mt-0.5">Live telemetry store</div>
                </div>
                <div className="p-4 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5]">
                  <div className="text-base sm:text-lg font-bold text-orange-btn font-heading">5 Models</div>
                  <div className="text-xs text-[#374151] font-semibold mt-0.5">Dual seg, anomaly, RL</div>
                </div>
                <div className="p-4 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5]">
                  <div className="text-base sm:text-lg font-bold text-orange-btn font-heading">Zero-Penalty</div>
                  <div className="text-xs text-[#374151] font-semibold mt-0.5">Thin-file protection</div>
                </div>
              </div>
            </div>

            {/* Right: Live PostgreSQL Triage Workspace */}
            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <div className="bg-[#FFF8F3] text-[#111827] rounded-3xl p-6 sm:p-7 border border-[#FFD7B5] w-full max-w-md space-y-5 shadow-warm">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-orange-800 uppercase tracking-wider font-heading">
                      Committee Workspace
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-green bg-green-soft px-2.5 py-0.5 rounded-full border border-green/30 font-heading">
                      <span className="w-1.5 h-1.5 rounded-full bg-green animate-pulse" />
                      {liveStats ? 'POSTGRES LIVE' : 'CONNECTING'}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-[#111827] font-heading leading-tight">
                    Credit Risk Underwriting
                  </h3>
                  <p className="text-xs text-[#374151] leading-relaxed">
                    Authorized Credit Committee &amp; Admins. Live counts below come directly from PostgreSQL `loan_decisions` &amp; `model_outputs`.
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-[#FFFFFF] border border-[#FFD7B5] space-y-3">
                  <div className="text-[11px] font-bold text-[#374151] uppercase tracking-wider font-heading">
                    Live PostgreSQL Underwriting Breakdown
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2.5 rounded-xl bg-[#FFF8F3] border border-[#FFD7B5]">
                      <div className="text-base font-bold text-green font-heading">
                        {fastTrackCount !== null ? fastTrackCount.toLocaleString() : '—'}
                      </div>
                      <div className="text-[10px] text-[#374151] font-semibold mt-0.5">Enhanced/Prem</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#FFF8F3] border border-[#FFD7B5]">
                      <div className="text-base font-bold text-orange-btn font-heading">
                        {starterStdCount !== null ? starterStdCount.toLocaleString() : '—'}
                      </div>
                      <div className="text-[10px] text-[#374151] font-semibold mt-0.5">Starter/Std</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#FFF8F3] border border-[#FFD7B5]">
                      <div className="text-base font-bold text-red font-heading">
                        {fraudHoldCount !== null ? fraudHoldCount.toLocaleString() : '—'}
                      </div>
                      <div className="text-[10px] text-[#374151] font-semibold mt-0.5">Anomaly Flags</div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleEnterPortal}
                  className="btn-orange w-full py-2.5 text-xs"
                >
                  Open Live Dashboard
                </button>

                <div className="pt-2 border-t border-[#FFD7B5] flex items-center justify-between text-[11px] font-bold text-[#374151]">
                  <div className="flex items-center gap-1 text-green">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>BNA REGULATED</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5 text-orange-btn" />
                    <span>IMMUTABLE AUDIT</span>
                  </div>
                  <div className="flex items-center gap-1 text-orange-800">
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>ZERO-PENALTY</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#F2E6DA]">
            <HeroWorkflowScene variant="approver" />
          </div>
        </section>

        {/* Section 2: ML Anomaly & PPO RL Credit Tier Spectrum */}
        <section className="card-warm p-6 sm:p-10 space-y-8 font-sans">
          <div className="max-w-3xl space-y-2">
            <span className="text-xs font-bold text-orange-800 uppercase tracking-wider font-heading">
              Unsupervised Risk &amp; PPO Decision Tiers
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#111827] font-heading">
              How Does the ML Pipeline Evaluate{' '}
              <span className="text-orange">Unitel Equipment Financing?</span>
            </h2>
            <p className="text-sm text-[#374151] leading-relaxed">
              Unitel Credit Intelligence evaluates live PostgreSQL subscriber features across dual segmentation layers (HDBSCAN + GMM), Autoencoder + Isolation Forest anomaly detection (0.000–1.000), self-supervised forecasting, and a PPO Reinforcement Learning agent assigning financing tiers without hardcoded score tables.
            </p>
          </div>

          <div className="p-6 sm:p-8 rounded-3xl bg-[#FFF8F3] border border-[#FFD7B5] space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
              <div className="space-y-1">
                <span className="inline-block text-[11px] font-bold text-red bg-red-soft border border-red/20 px-2.5 py-0.5 rounded-full font-heading">
                  HOLD_DECLINE
                </span>
                <div className="text-sm sm:text-base font-bold text-[#111827] font-heading">0.60 – 1.00</div>
                <div className="text-[11px] text-[#374151] font-medium">Anomaly Risk</div>
              </div>

              <div className="space-y-1">
                <span className="inline-block text-[11px] font-bold text-orange-900 bg-orange-soft border border-orange-border px-2.5 py-0.5 rounded-full font-heading">
                  STARTER_EMI
                </span>
                <div className="text-sm sm:text-base font-bold text-[#111827] font-heading">0.35 – 0.60</div>
                <div className="text-[11px] text-[#374151] font-medium">Guarded / Thin-File</div>
              </div>

              <div className="space-y-1">
                <span className="inline-block text-[11px] font-bold text-[#8F5C14] bg-yellow-soft border border-yellow/40 px-2.5 py-0.5 rounded-full font-heading">
                  STANDARD_EMI
                </span>
                <div className="text-sm sm:text-base font-bold text-[#111827] font-heading">0.20 – 0.35</div>
                <div className="text-[11px] text-[#374151] font-medium">Moderate Risk</div>
              </div>

              <div className="space-y-1">
                <span className="inline-block text-[11px] font-bold text-teal bg-teal-soft border border-teal/30 px-2.5 py-0.5 rounded-full font-heading">
                  ENHANCED_EMI
                </span>
                <div className="text-sm sm:text-base font-bold text-[#111827] font-heading">0.10 – 0.20</div>
                <div className="text-[11px] text-[#374151] font-medium">Low Anomaly</div>
              </div>

              <div className="space-y-1">
                <span className="inline-block text-[11px] font-bold text-green bg-green-soft border border-green/30 px-2.5 py-0.5 rounded-full font-heading">
                  PREMIUM_EMI
                </span>
                <div className="text-sm sm:text-base font-bold text-[#111827] font-heading">0.00 – 0.10</div>
                <div className="text-[11px] text-[#374151] font-medium">Prime Stability</div>
              </div>
            </div>

            <div className="h-3 w-full rounded-full overflow-hidden flex shadow-inner">
              <div className="h-full w-1/5 bg-red" />
              <div className="h-full w-1/5 bg-orange" />
              <div className="h-full w-1/5 bg-yellow" />
              <div className="h-full w-1/5 bg-teal" />
              <div className="h-full w-1/5 bg-green" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 text-xs">
              <div className="p-4 rounded-2xl bg-[#FFFFFF] border border-[#FFD7B5] space-y-1">
                <div className="font-bold text-[#111827] flex items-center gap-1.5 font-heading">
                  <CheckCircle2 className="w-4 h-4 text-green" />
                  <span>RL Automated Tiers</span>
                </div>
                <p className="text-[#374151] text-xs leading-relaxed">
                  Low-anomaly subscribers with steady telecom &amp; network behavior qualify for Enhanced (400,000 Kz) and Premium (1,000,000 Kz) device limits.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-[#FFFFFF] border border-[#FFD7B5] space-y-1">
                <div className="font-bold text-[#111827] flex items-center gap-1.5 font-heading">
                  <Sliders className="w-4 h-4 text-orange-btn" />
                  <span>Explainable Anomaly Reasons</span>
                </div>
                <p className="text-[#374151] text-xs leading-relaxed">
                  Autoencoder feature attributions surface exact telemetry drivers behind any elevated anomaly flag or early-warning shift.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-[#FFFFFF] border border-[#FFD7B5] space-y-1">
                <div className="font-bold text-[#111827] flex items-center gap-1.5 font-heading">
                  <ShieldCheck className="w-4 h-4 text-teal" />
                  <span>Zero-Penalty Thin-File Flagging</span>
                </div>
                <p className="text-[#374151] text-xs leading-relaxed">
                  Thin-file subscribers receive starter EMI limits (50,000 Kz) evaluated on available telemetry with explicit confidence flags.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Risk Governance Matrix */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-5 space-y-5">
            <div className="space-y-2.5">
              <span className="text-xs font-bold text-orange-800 uppercase tracking-wider font-heading">
                Risk Governance Matrix
              </span>
              <h2 className="text-3xl sm:text-4xl font-bold text-[#111827] font-heading leading-tight">
                Structured <span className="text-orange">underwriting</span> controls
              </h2>
              <p className="text-sm text-[#374151] leading-relaxed">
                Every model output is backed by PostgreSQL auditability, income affordability checks, and unsupervised risk guardrails.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3">
            {underwritingGuidelines.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div key={idx} className="card-warm p-4 flex items-center justify-between gap-3 group">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-orange-soft border border-orange-border flex items-center justify-center shrink-0 text-orange-btn group-hover:scale-105 transition-transform">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-[#111827] truncate">{item.title}</h4>
                      <p className="text-xs text-[#374151] line-clamp-1 mt-0.5">{item.text}</p>
                    </div>
                  </div>
                  <span className="shrink-0 badge-warm text-[11px] whitespace-nowrap">{item.badge}</span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 4: Committee FAQs + Desk */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start font-sans">
          <div className="lg:col-span-7">
            <div className="card-warm p-6 sm:p-8 space-y-4">
              <div className="space-y-1 pb-2 border-b border-[#F2E6DA]">
                <span className="text-xs font-bold text-orange-800 uppercase tracking-wider font-heading">
                  Committee Guidance
                </span>
                <h3 className="text-2xl font-bold text-[#111827] font-heading">
                  Underwriting Protocol &amp; FAQs
                </h3>
              </div>

              <div className="divide-y divide-[#F2E6DA]">
                {committeeFaqs.map((faq, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={idx} className="py-3.5 first:pt-1 last:pb-1">
                      <button
                        type="button"
                        onClick={() => toggleFaq(idx)}
                        className="w-full flex items-center justify-between text-left gap-4 font-bold text-sm sm:text-base text-[#111827] hover:text-orange-btn transition-colors cursor-pointer group"
                      >
                        <span className="leading-snug">{faq.q}</span>
                        <span className="w-7 h-7 rounded-full bg-[#FFF8F3] border border-[#FFD7B5] group-hover:bg-orange group-hover:text-white flex items-center justify-center shrink-0 transition-colors text-[#111827]">
                          {isOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                        </span>
                      </button>

                      {isOpen && (
                        <p className="text-xs sm:text-sm text-[#374151] mt-2.5 leading-relaxed animate-page-enter pl-1">
                          {faq.a}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-5">
            <div className="space-y-2">
              <span className="text-xs font-bold text-orange-800 uppercase tracking-wider font-heading">
                Support &amp; Verification
              </span>
              <h3 className="text-3xl font-bold text-[#111827] font-heading">
                Underwriter <span className="text-orange">desk?</span>
              </h3>
              <p className="text-xs sm:text-sm text-[#374151] leading-relaxed">
                Credit committee operational desk. Consult Credit Risk Operations for underwriting exceptions or ML pipeline health.
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <div className="card-warm flex items-center gap-3.5 p-4">
                <div className="w-10 h-10 rounded-2xl bg-orange-soft border border-orange-border flex items-center justify-center text-orange-btn shrink-0">
                  <Phone className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[#4B5563] uppercase tracking-wider font-heading">
                    Internal Operations Desk
                  </div>
                  <div className="text-sm font-bold text-[#111827] font-heading">+244 222 000 401</div>
                </div>
              </div>

              <a href="mailto:comite.credito@unitel.ao" className="card-warm flex items-center gap-3.5 p-4 group">
                <div className="w-10 h-10 rounded-2xl bg-orange-soft border border-orange-border flex items-center justify-center text-orange-btn group-hover:scale-105 transition-transform shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[#4B5563] uppercase tracking-wider font-heading">
                    Credit Committee Inbox
                  </div>
                  <div className="text-sm font-bold text-[#111827] font-heading truncate">
                    comite.credito@unitel.ao
                  </div>
                </div>
              </a>
            </div>

            <div className="card-warm p-3.5 text-xs text-[#374151] flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-orange-btn shrink-0" />
              <span>Committee quorum active Mon–Fri 08:30 – 17:30 WAT</span>
            </div>
          </div>
        </section>
      </main>

      <footer className="mt-10 border-t border-[#FFD7B5] bg-[#FFFFFF] py-6 text-center text-xs text-[#374151]">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <UnitelLogo size="sm" showText={false} />
            <span className="font-bold text-[#111827] tracking-wide">UNITEL</span>
            <span>&bull;</span>
            <span>Credit Management &amp; Portfolio Governance</span>
          </div>
          <div>&copy; 2026 Unitel Credit Operations. BNA Regulatory Aligned. Luanda, Angola.</div>
        </div>
      </footer>
    </div>
  );
};
