import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { HeroWorkflowScene } from '../components/Illustrations';
import { UnitelLogo } from '../components/UnitelLogo';
import {
  Calendar,
  ShieldCheck,
  Smartphone,
  CreditCard,
  Building2,
  TrendingUp,
  Phone,
  Mail,
  Plus,
  X,
  Sparkles,
  CheckCircle2,
  Clock,
  LogIn,
  Lock,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ArrowRight,
} from 'lucide-react';

export interface ApplicantLandingProps {
  embeddedInPortal?: boolean;
}

export const ApplicantLanding: React.FC<ApplicantLandingProps> = ({ embeddedInPortal = false }) => {
  const navigate = useNavigate();

  // Lead Capture Card State
  const [phoneInput, setPhoneInput] = useState('923 000 101');
  const [termsAgreed, setTermsAgreed] = useState(true);
  const [simConfirmed, setSimConfirmed] = useState(true);
  const [captchaCode, setCaptchaCode] = useState('U7SE1');
  const [captchaInput, setCaptchaInput] = useState('U7SE1');

  const refreshCaptcha = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    setCaptchaCode(code);
    setCaptchaInput(code);
  };

  // Interactive Equipment Loan & EMI Calculator State
  const [calcAmount, setCalcAmount] = useState<number>(60000);
  const [calcInterest, setCalcInterest] = useState<number>(0);
  const [calcTenure, setCalcTenure] = useState<number>(12);
  const [showCalculatorBenefits, setShowCalculatorBenefits] = useState<boolean>(true);

  const totalInterest = Math.round(calcAmount * (calcInterest / 100) * (calcTenure / 12));
  const totalRepayment = calcAmount + totalInterest;
  const monthlyEmi = Math.round(totalRepayment / calcTenure);

  const principalShare = totalRepayment > 0 ? calcAmount / totalRepayment : 1;
  const circumference = 251.2;
  const principalDash = circumference * principalShare;
  const interestDash = circumference * (1 - principalShare);

  const amountPct = Math.min(100, Math.max(0, ((calcAmount - 18000) / (250000 - 18000)) * 100));
  const interestPct = Math.min(100, Math.max(0, ((calcInterest - 0) / (8 - 0)) * 100));
  const tenurePct = Math.min(100, Math.max(0, ((calcTenure - 6) / (12 - 6)) * 100));

  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const toggleFaq = (index: number) => {
    setOpenFaq(openFaq === index ? null : index);
  };

  const handleEnterPortal = () => {
    navigate('/applicant/dashboard');
  };

  const eligibilityCriteria = [
    {
      icon: Calendar,
      title: 'Repayment Period',
      text: 'Flexible terms of 6 or 12 months with fixed monthly installments',
      badge: '6 - 12 Months',
    },
    {
      icon: ShieldCheck,
      title: 'Age Eligibility',
      text: 'Must be between 18 and 65 years old with valid Bilhete de Identidade (BI)',
      badge: 'Age 18 - 65',
    },
    {
      icon: Smartphone,
      title: 'Active Unitel Subscriber',
      text: 'Active Unitel SIM card with at least 3 months tenure and regular recharges',
      badge: 'Unitel SIM',
    },
    {
      icon: CreditCard,
      title: 'Affordable Equipment Plans',
      text: 'Smartphone & solar equipment financing available from 18,000 Kz (EMI from 3,000 Kz/mo)',
      badge: 'From 18,000 Kz',
    },
    {
      icon: Building2,
      title: 'Unitel Money or Bank Account',
      text: 'Active Unitel Money (*449#) wallet or verified salary direct deposit in Multicaixa',
      badge: 'USSD / Bank',
    },
    {
      icon: TrendingUp,
      title: 'ML Policy Qualification',
      text: 'Evaluated via anomaly detection and dual segmentation across telecom & network telemetry',
      badge: 'Low Anomaly Risk',
    },
  ];

  const faqs = [
    {
      q: 'Which equipment can I finance through Unitel?',
      a: 'We finance official 4G smartphones (Samsung Galaxy, Xiaomi Redmi, Unitel Smart), pocket Wi-Fi routers, tablets, and home solar kits starting from 18,000 Kz with flexible 6 or 12-month installments.',
    },
    {
      q: 'How does the ML underwriting system evaluate my application?',
      a: 'The platform evaluates live telecom tenure, airtime recharge stability, Unitel Money activity, network quality, and identity verification without penalizing thin-file or unbanked subscribers.',
    },
    {
      q: 'How fast is the equipment financing decision?',
      a: 'Decisions are generated in seconds. Once you enter your subscriber identifier, the ML pipeline computes your risk profile, verifies limits, and surfaces an instant financing tier.',
    },
    {
      q: 'Where do I collect the equipment after approval?',
      a: 'Once approved, you can pick up your brand-new equipment at any official Unitel Store across Luanda and all 18 Angolan provinces by presenting your Bilhete de Identidade (BI).',
    },
    {
      q: 'Are there any hidden charges or upfront interest fees?',
      a: 'No. Unitel starter equipment loans carry 0% introductory financing with transparent monthly EMI capped at 30% of your stated or estimated income.',
    },
  ];

  return (
    <div className="min-h-screen w-full bg-[#FFF8F3] text-[#111827] flex flex-col justify-between overflow-x-hidden font-sans">
      {/* Top Navigation Bar (Standalone only) */}
      {!embeddedInPortal && (
        <header className="sticky top-0 z-20 h-18 bg-[#FFFFFF]/95 backdrop-blur-md border-b border-orange-border px-4 sm:px-8 flex items-center justify-between">
          <UnitelLogo size="lg" subtitle="Angola Equipment Financing" />

          <button
            type="button"
            onClick={handleEnterPortal}
            className="btn-orange px-5 py-2.5 text-xs sm:text-sm font-heading"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Enter Applicant Portal</span>
          </button>
        </header>
      )}

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-14 w-full min-w-0 animate-page-enter">
        {/* Section 1: Calm Editorial Hero + Pre-Approved Check Card */}
        <section className="card-warm p-6 sm:p-10 bg-[#FFFFFF] space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="badge-warm px-3.5 py-1.5 text-xs">
                <Sparkles className="w-3.5 h-3.5 text-orange-btn" />
                <span>Angola Telecom Equipment Financing</span>
              </div>

              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-heading tracking-tight text-[#111827] leading-tight">
                Get your next smartphone with{' '}
                <span className="text-orange">instant credit.</span>
              </h1>

              <p className="text-sm sm:text-base text-[#374151] font-medium leading-relaxed max-w-xl">
                Experience a calm, transparent device financing journey with 0% starter interest, instant ML policy decisions, and minimal paperwork across Angola.
              </p>

              <div className="grid grid-cols-3 gap-3 pt-2 max-w-lg">
                <div className="p-4 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5]">
                  <div className="text-lg sm:text-xl font-bold text-orange-btn font-heading">10s</div>
                  <div className="text-xs text-[#374151] font-semibold mt-0.5">Instant decision</div>
                </div>
                <div className="p-4 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5]">
                  <div className="text-lg sm:text-xl font-bold text-orange-btn font-heading">18,000 Kz</div>
                  <div className="text-xs text-[#374151] font-semibold mt-0.5">Loans start from</div>
                </div>
                <div className="p-4 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5]">
                  <div className="text-lg sm:text-xl font-bold text-orange-btn font-heading">18 Provinces</div>
                  <div className="text-xs text-[#374151] font-semibold mt-0.5">Nationwide pickup</div>
                </div>
              </div>
            </div>

            {/* Right: Lead Capture Card */}
            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <div className="bg-[#FFF8F3] text-[#111827] rounded-3xl p-6 sm:p-7 border border-[#FFD7B5] w-full max-w-md space-y-5 shadow-warm">
                <div className="space-y-1">
                  <span className="text-xs font-bold text-orange-800 uppercase tracking-wider font-heading">
                    Smartphone Loans up to 1,000,000 Kz
                  </span>
                  <h3 className="text-xl font-bold text-[#111827] font-heading leading-tight">
                    Check Pre-Approved Limits
                  </h3>
                  <p className="text-xs text-[#374151] leading-relaxed">
                    Enter your mobile number to start an applicant intake check.
                  </p>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-[#111827] mb-1">
                      Mobile Number <span className="text-orange-btn">*</span>
                    </label>
                    <div className="flex rounded-xl border border-[#FFD7B5] bg-[#FFFFFF] overflow-hidden focus-within:border-orange focus-within:ring-2 focus-within:ring-orange/20 transition-all">
                      <span className="inline-flex items-center px-3.5 text-xs font-bold text-[#111827] bg-[#FFE7D1] border-r border-[#FFD7B5]">
                        +244
                      </span>
                      <input
                        type="tel"
                        value={phoneInput}
                        onChange={(e) => setPhoneInput(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm font-semibold text-[#111827] bg-transparent outline-none font-sans"
                        placeholder="923 000 000"
                      />
                      <div className="flex items-center pr-3 text-[#4B5563]">
                        <Phone className="w-4 h-4" />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 pt-1 text-xs text-[#374151]">
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={termsAgreed}
                        onChange={(e) => setTermsAgreed(e.target.checked)}
                        className="mt-0.5 rounded text-orange focus:ring-orange border-[#FFD7B5]"
                      />
                      <span>
                        I agree to the <strong className="text-orange-800 underline font-semibold">Terms and Conditions</strong>
                      </span>
                    </label>

                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={simConfirmed}
                        onChange={(e) => setSimConfirmed(e.target.checked)}
                        className="mt-0.5 rounded text-orange focus:ring-orange border-[#FFD7B5]"
                      />
                      <span>
                        I confirm I am an <strong className="text-[#111827] font-semibold">active Unitel subscriber</strong> with tenure ≥ 3 months
                      </span>
                    </label>
                  </div>

                  <div className="pt-1 space-y-1.5">
                    <label className="block text-[11px] font-bold text-[#111827]">
                      Security Verification <span className="text-orange-btn">*</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="px-3.5 py-1.5 rounded-xl bg-[#FFFFFF] border border-[#FFD7B5] font-heading text-sm font-bold tracking-widest text-[#111827] select-none line-through decoration-[#8F2A03]">
                        {captchaCode}
                      </div>
                      <button
                        type="button"
                        onClick={refreshCaptcha}
                        className="p-2 rounded-xl border border-[#FFD7B5] bg-[#FFFFFF] hover:bg-orange-soft text-[#111827] transition-colors cursor-pointer"
                        title="Refresh verification code"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="text"
                        value={captchaInput}
                        onChange={(e) => setCaptchaInput(e.target.value)}
                        placeholder="Enter code"
                        className="flex-1 px-3 py-1.5 text-xs font-semibold rounded-xl border border-[#FFD7B5] bg-[#FFFFFF] text-[#111827] focus:border-orange focus:outline-none"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => navigate('/applicant/new')}
                    className="btn-orange w-full py-2.5 text-xs mt-1"
                  >
                    <span>Start New Application</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="pt-2 border-t border-[#FFD7B5] flex items-center justify-between text-[11px] font-bold text-[#374151]">
                  <div className="flex items-center gap-1 text-green">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>BNA REGULATED</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5 text-orange-btn" />
                    <span>SAFE &amp; SECURE</span>
                  </div>
                  <div className="flex items-center gap-1 text-orange-800">
                    <Clock className="w-3.5 h-3.5" />
                    <span>10s DECISION</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#F2E6DA]">
            <HeroWorkflowScene variant="applicant" />
          </div>
        </section>

        {/* Section 2: Interactive Equipment Loan & EMI Calculator */}
        <section className="max-w-5xl mx-auto card-warm p-6 sm:p-8 space-y-6 font-sans">
          <div className="max-w-xl space-y-1">
            <span className="text-[11px] font-bold text-orange-800 uppercase tracking-wider font-heading">
              Planning &amp; Affordability
            </span>
            <h2 className="text-xl sm:text-2xl font-bold text-[#111827] font-heading">
              Equipment Loan &amp; Monthly EMI Calculator
            </h2>
            <p className="text-xs sm:text-sm text-[#374151] leading-relaxed">
              Estimate your monthly installment based on smartphone financing amount, tenure, and introductory 0% starter rate.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              {/* Slider 1 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#111827]">
                    Financing Amount <span className="text-orange-btn">*</span>
                  </span>
                  <div className="px-3 py-1 rounded-xl bg-orange-soft border border-orange-border text-xs font-bold font-heading text-orange-900">
                    {calcAmount.toLocaleString()} Kz
                  </div>
                </div>
                <input
                  type="range"
                  min={18000}
                  max={250000}
                  step={2000}
                  value={calcAmount}
                  onChange={(e) => setCalcAmount(Number(e.target.value))}
                  style={{
                    background: `linear-gradient(to right, #F97316 0%, #F97316 ${amountPct}%, #FFE7D1 ${amountPct}%, #FFE7D1 100%)`,
                  }}
                  className="slider-orange"
                />
                <div className="flex justify-between text-[11px] font-semibold text-[#4B5563]">
                  <span>18,000 Kz (Starter)</span>
                  <span>250,000 Kz (Premium)</span>
                </div>
              </div>

              {/* Slider 2 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#111827]">
                    Interest Rate <span className="text-orange-btn">*</span>
                  </span>
                  <div className="px-3 py-1 rounded-xl bg-[#FFF8F3] border border-[#FFD7B5] text-xs font-bold font-heading text-[#111827]">
                    {calcInterest}% APR
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={8}
                  step={1}
                  value={calcInterest}
                  onChange={(e) => setCalcInterest(Number(e.target.value))}
                  style={{
                    background: `linear-gradient(to right, #F97316 0%, #F97316 ${interestPct}%, #FFE7D1 ${interestPct}%, #FFE7D1 100%)`,
                  }}
                  className="slider-orange"
                />
                <div className="flex justify-between text-[11px] font-semibold text-[#4B5563]">
                  <span className="text-green font-bold">0% (Starter Special)</span>
                  <span>8% Max</span>
                </div>
              </div>

              {/* Slider 3 */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#111827]">
                    Repayment Tenure <span className="text-orange-btn">*</span>
                  </span>
                  <div className="px-3 py-1 rounded-xl bg-[#FFF8F3] border border-[#FFD7B5] text-xs font-bold font-heading text-[#111827]">
                    {calcTenure} Months
                  </div>
                </div>
                <input
                  type="range"
                  min={6}
                  max={12}
                  step={6}
                  value={calcTenure}
                  onChange={(e) => setCalcTenure(Number(e.target.value))}
                  style={{
                    background: `linear-gradient(to right, #F97316 0%, #F97316 ${tenurePct}%, #FFE7D1 ${tenurePct}%, #FFE7D1 100%)`,
                  }}
                  className="slider-orange"
                />
                <div className="flex justify-between text-[11px] font-semibold text-[#4B5563]">
                  <span>6 Months</span>
                  <span>12 Months</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="p-3 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5]">
                  <div className="text-[10px] font-bold text-[#4B5563] uppercase">Annual Percentage Rate (APR)</div>
                  <div className="text-base font-bold text-[#111827] font-heading mt-0.5">0% – 8%</div>
                  <div className="text-[11px] text-green font-semibold">0% introductory promotion</div>
                </div>
                <div className="p-3 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5]">
                  <div className="text-[10px] font-bold text-[#4B5563] uppercase">Equipment Loan Tenure</div>
                  <div className="text-base font-bold text-[#111827] font-heading mt-0.5">6 or 12 Mo</div>
                  <div className="text-[11px] text-[#4B5563] font-semibold">Fixed monthly direct debit</div>
                </div>
              </div>
            </div>

            {/* Donut Card */}
            <div className="lg:col-span-5 flex justify-center">
              <div className="w-full max-w-xs rounded-3xl p-5 bg-[#FFF8F3] border border-[#FFD7B5] space-y-4 text-center">
                <div>
                  <div className="text-[10px] font-bold text-[#4B5563] uppercase tracking-wider">
                    Your Monthly EMI
                  </div>
                  <div className="text-3xl font-bold text-orange-btn font-heading mt-0.5">
                    {monthlyEmi.toLocaleString()} Kz
                  </div>
                  <div className="text-xs text-[#374151] mt-0.5 font-medium">
                    {calcInterest}% Interest per annum
                  </div>
                </div>

                <div className="relative w-28 h-28 mx-auto">
                  <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="40" fill="transparent" stroke="#FFE7D1" strokeWidth="14" />
                    <circle
                      cx="50"
                      cy="50"
                      r="40"
                      fill="transparent"
                      stroke="#F97316"
                      strokeWidth="14"
                      strokeDasharray={`${principalDash} ${circumference}`}
                    />
                    {calcInterest > 0 && (
                      <circle
                        cx="50"
                        cy="50"
                        r="40"
                        fill="transparent"
                        stroke="#18202B"
                        strokeWidth="14"
                        strokeDasharray={`${interestDash} ${circumference}`}
                        strokeDashoffset={-principalDash}
                      />
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="text-[9px] font-bold text-[#4B5563] uppercase">Tenure</span>
                    <span className="text-xs font-bold text-[#111827] font-heading">{calcTenure} Mo</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-left pt-2 border-t border-[#FFD7B5] text-xs">
                  <div>
                    <div className="flex items-center gap-1.5 text-[#374151]">
                      <span className="w-2.5 h-2.5 rounded-full bg-orange" />
                      <span>Principal:</span>
                    </div>
                    <div className="font-bold text-[#111827] font-heading mt-0.5">
                      {calcAmount.toLocaleString()} Kz
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 text-[#374151]">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#18202B]" />
                      <span>Interest:</span>
                    </div>
                    <div className="font-bold text-[#111827] font-heading mt-0.5">
                      {totalInterest.toLocaleString()} Kz
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#FFD7B5] flex items-center justify-between text-xs">
                  <span className="font-bold text-[#374151]">Total Repayment:</span>
                  <span className="font-bold text-[#111827] font-heading">
                    {totalRepayment.toLocaleString()} Kz
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-[#F2E6DA] pt-4">
            <button
              type="button"
              onClick={() => setShowCalculatorBenefits(!showCalculatorBenefits)}
              className="flex items-center justify-between w-full text-left font-bold text-xs text-orange-800 hover:text-orange-btn transition-colors cursor-pointer"
            >
              <span>Benefits of using Unitel EMI Calculator</span>
              {showCalculatorBenefits ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showCalculatorBenefits && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3 text-xs text-[#374151] animate-page-enter">
                <div className="p-3 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-orange shrink-0 mt-0.5" />
                  <span>Transparent device loan planning with clear monthly breakdowns</span>
                </div>
                <div className="p-3 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-orange shrink-0 mt-0.5" />
                  <span>Instant EMI checks calibrated to the 30% net income safety threshold</span>
                </div>
                <div className="p-3 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-orange shrink-0 mt-0.5" />
                  <span>Nationwide Unitel availability across all 18 Angolan provinces</span>
                </div>
                <div className="p-3 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-orange shrink-0 mt-0.5" />
                  <span>Flexible 6 or 12 month installments with 0% starter financing</span>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Section 3: Subscriber Requirements */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-5 space-y-5">
            <div className="space-y-2.5">
              <span className="text-xs font-bold text-orange-800 uppercase tracking-wider font-heading">
                Subscriber Requirements
              </span>
              <h2 className="text-3xl sm:text-4xl font-bold text-[#111827] font-heading leading-tight">
                Are you <span className="text-orange">eligible</span> for equipment financing?
              </h2>
              <p className="text-sm text-[#374151] leading-relaxed">
                To qualify for Unitel equipment financing, subscribers meet straightforward telecom, identity, and affordability criteria.
              </p>
            </div>

            <div className="space-y-3 pt-1 text-xs font-semibold text-[#111827]">
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-full bg-green-soft text-green flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <span>100% Zero-Penalty Policy for thin-file subscribers</span>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-full bg-green-soft text-green flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <span>30% Net Income EMI Cap Safety Guarantee</span>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="w-6 h-6 rounded-full bg-green-soft text-green flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <span>18 Provinces nationwide pickup across Unitel Stores</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-3">
            {eligibilityCriteria.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={idx}
                  className="card-warm p-4 flex items-center justify-between gap-3 group"
                >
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

        {/* Section 4: FAQs + Help */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start font-sans">
          <div className="lg:col-span-7">
            <div className="card-warm p-6 sm:p-8 space-y-4">
              <div className="space-y-1 pb-2 border-b border-[#F2E6DA]">
                <span className="text-xs font-bold text-orange-800 uppercase tracking-wider font-heading">
                  Frequently Asked Questions
                </span>
                <h3 className="text-2xl font-bold text-[#111827] font-heading">
                  Subscriber Financing Guidance
                </h3>
              </div>

              <div className="divide-y divide-[#F2E6DA]">
                {faqs.map((faq, idx) => {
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
                Subscriber Assistance
              </span>
              <h3 className="text-3xl font-bold text-[#111827] font-heading">
                Need <span className="text-orange">help?</span>
              </h3>
              <p className="text-xs sm:text-sm text-[#374151] leading-relaxed">
                Have questions about your device eligibility or application status? Our frontline support team is ready to assist you.
              </p>
            </div>

            <div className="space-y-3 pt-1">
              <div className="card-warm flex items-center gap-3.5 p-4">
                <div className="w-10 h-10 rounded-2xl bg-orange-soft border border-orange-border flex items-center justify-center text-orange-btn shrink-0">
                  <Phone className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[#4B5563] uppercase tracking-wider">
                    Unitel Support Hotline
                  </div>
                  <div className="text-sm font-bold text-[#111827] font-heading">+244 923 192 192</div>
                </div>
              </div>

              <a href="mailto:credito@unitel.ao" className="card-warm flex items-center gap-3.5 p-4 group">
                <div className="w-10 h-10 rounded-2xl bg-orange-soft border border-orange-border flex items-center justify-center text-orange-btn group-hover:scale-105 transition-transform shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[#4B5563] uppercase tracking-wider">
                    Financing Inquiries
                  </div>
                  <div className="text-sm font-bold text-[#111827] font-heading truncate">
                    credito@unitel.ao
                  </div>
                </div>
              </a>
            </div>

            <div className="card-warm p-3.5 text-xs text-[#374151] flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-orange-btn shrink-0" />
              <span>Stores open Mon–Sat 08:00 – 19:00 across Angola</span>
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
            <span>Angola Telecom Equipment Financing</span>
          </div>
          <div>&copy; 2026 Unitel S.A. All rights reserved. Luanda, Angola.</div>
        </div>
      </footer>
    </div>
  );
};
