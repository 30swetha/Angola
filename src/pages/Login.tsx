import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Lock, User, ArrowRight, ShieldCheck, AlertCircle, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { HeroWorkflowScene } from '../components/Illustrations';
import { UnitelLogo } from '../components/UnitelLogo';
import { WaveBackdrop } from '../components/WaveBackdrop';
import { AppRole } from '../types';

export function getDefaultHomeForRole(role: AppRole): string {
  if (role === 'front_desk') return '/front-desk/apply';
  if (role === 'approver') return '/approver/dashboard';
  return '/approver/dashboard';
}

export const Login: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fromPath = (location.state as { from?: string } | null)?.from;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Enter both username and password.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const profile = await login(username, password);
      const fallback = getDefaultHomeForRole(profile.role);
      const target = fromPath && fromPath !== '/login' ? fromPath : fallback;
      navigate(target, { replace: true });
    } catch (err: any) {
      setError(err?.message || 'Sign-in failed. Please verify your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillPreset = (u: string, p: string) => {
    setUsername(u);
    setPassword(p);
    setError(null);
  };

  return (
    <div
      className="relative min-h-screen p-3 sm:p-6 flex items-center justify-center overflow-hidden"
      style={{ background: 'var(--theme-gradient-hero)' }}
    >
      <WaveBackdrop />
      <div className="relative z-10 max-w-5xl w-full bg-[#FFF8F3] rounded-[20px] border border-[#FFD7B5] shadow-[0_28px_70px_-20px_rgba(143,42,3,0.34)] overflow-hidden grid grid-cols-1 lg:grid-cols-12 animate-page-enter">
        {/* Left Editorial Column */}
        <div
          className="lg:col-span-6 border-b lg:border-b-0 lg:border-r border-[#FFD7B5] p-7 sm:p-10 flex flex-col justify-between space-y-6"
          style={{
            background:
              'linear-gradient(165deg, #9E2F04 0%, #B93A06 24%, #EA580C 52%, #FDBA74 82%, #FFE7D1 100%)',
          }}
        >
          <div className="space-y-4">
            <UnitelLogo size="lg" onDark subtitle="Unified Equipment Financing Portal" />

            <div className="pt-2 space-y-2.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/95 text-[#B93A06] text-[11px] font-bold border border-white/60 shadow-sm">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Role-Based PostgreSQL Access Control</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white font-heading tracking-tight leading-snug drop-shadow-[0_1px_2px_rgba(143,42,3,0.3)]">
                One portal with <span className="text-[#FFE7D1]">role-enforced access</span>
              </h2>
              <p className="text-xs sm:text-sm text-white/95 leading-relaxed">
                Sign in with your assigned UNITEL account. Permitted navigation tabs, API endpoints, and subscriber records strictly match your role.
              </p>
            </div>
          </div>

          <div className="bg-white/90 rounded-2xl border border-[#FFD7B5] p-4">
            <HeroWorkflowScene variant="landing" />
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-[11px]">
            <div className="bg-white rounded-xl border border-[#FFD7B5] p-2.5">
              <div className="font-bold text-[#111827]">Front Desk</div>
              <div className="text-[#4B5563] mt-0.5 leading-snug">Apply, Instant Check &amp; own submissions</div>
            </div>
            <div className="bg-white rounded-xl border border-[#FFD7B5] p-2.5">
              <div className="font-bold text-[#111827]">Approver</div>
              <div className="text-[#4B5563] mt-0.5 leading-snug">Portfolio, Queue, Flow &amp; Audit Log</div>
            </div>
            <div className="bg-white rounded-xl border border-[#FFD7B5] p-2.5">
              <div className="font-bold text-[#111827]">Admin</div>
              <div className="text-[#4B5563] mt-0.5 leading-snug">Full Portal, Users &amp; Settings</div>
            </div>
          </div>
        </div>

        {/* Right Sign-In Column */}
        <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center space-y-6">
          <div className="space-y-1.5">
            <h3 className="text-xl sm:text-2xl font-bold text-[#111827] font-heading">
              Sign in to continue
            </h3>
            <p className="text-xs sm:text-sm text-[#4B5563]">
              Authenticated via PostgreSQL <span className="font-mono text-[11px]">users</span> table (bcrypt + JWT)
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] text-xs text-[#DC2626]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span className="font-medium leading-relaxed">{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="login-username" className="block text-xs font-bold text-[#111827]">
                Username <span className="text-orange-btn">*</span>
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. frontdesk, approver, or admin"
                  className="input-base h-11 pl-10 pr-3.5 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="login-password" className="block text-xs font-bold text-[#111827]">
                Password <span className="text-orange-btn">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="input-base h-11 pl-10 pr-10 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#111827] p-1"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-11 btn-primary text-sm font-bold disabled:opacity-60"
            >
              <span>{submitting ? 'Verifying credentials...' : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Seeded Role Accounts */}
          <div className="p-4 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] space-y-2.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#4B5563] block">
              Seeded Role Accounts (Click to autofill)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => fillPreset('frontdesk', 'FrontDesk@2026')}
                className="p-2.5 rounded-xl bg-white hover:bg-cream border border-[#FFD7B5] hover:border-orange/50 text-left transition-all cursor-pointer"
              >
                <div className="text-xs font-bold text-[#111827]">frontdesk</div>
                <div className="text-[10px] text-[#4B5563] font-medium">Role: Front Desk</div>
              </button>
              <button
                type="button"
                onClick={() => fillPreset('approver', 'Approver@2026')}
                className="p-2.5 rounded-xl bg-white hover:bg-cream border border-[#FFD7B5] hover:border-orange/50 text-left transition-all cursor-pointer"
              >
                <div className="text-xs font-bold text-[#111827]">approver</div>
                <div className="text-[10px] text-[#4B5563] font-medium">Role: Approver</div>
              </button>
              <button
                type="button"
                onClick={() => fillPreset('admin', 'Admin@2026')}
                className="p-2.5 rounded-xl bg-white hover:bg-cream border border-[#FFD7B5] hover:border-orange/50 text-left transition-all cursor-pointer"
              >
                <div className="text-xs font-bold text-[#111827]">admin</div>
                <div className="text-[10px] text-[#4B5563] font-medium">Role: Admin</div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
