import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { DashboardData, fetchDashboardData } from '../lib/dataSources';
import { formatKz } from '../lib/money';
import { PageHeader } from '../components/PageHeader';
import { SpotEmptyState } from '../components/Illustrations';
import {
  Users,
  Layers,
  RefreshCw,
  ArrowRight,
  Radio,
  AlertTriangle,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LabelList,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';

const L1_COLORS: Record<string, string> = {
  S1: '#B93A06',
  S3: '#6D28D9',
  S5: '#0369A1',
  S7: '#15803D',
  S8: '#F97316',
};

const L2_COLORS: Record<string, string> = {
  finance_power_user: '#0369A1',
  health_conscious: '#15803D',
  heavy_streaming_social: '#6D28D9',
  active_shopper: '#F97316',
  gamer: '#CA8A04',
};

const RL_COLORS: Record<string, string> = {
  HOLD_DECLINE: '#DC2626',
  STARTER_EMI: '#F97316',
  STANDARD_EMI: '#CA8A04',
  ENHANCED_EMI: '#0369A1',
  PREMIUM_EMI: '#15803D',
};

const CHART_TOOLTIP_STYLE = {
  backgroundColor: '#FFFFFF',
  border: '1px solid #FFD7B5',
  borderRadius: '14px',
  color: '#111827',
  fontSize: '12px',
  boxShadow: '0 8px 24px -8px rgba(20, 22, 25, 0.12)',
};

function formatSecondsAgo(secs: number | null): string {
  if (secs === null || secs === undefined) return 'No network events yet';
  if (secs < 2) return 'Just now (<2s ago)';
  if (secs < 60) return `${Math.round(secs)}s ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ${Math.round(secs % 60)}s ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m ago`;
}

export const Dashboard: React.FC = () => {
  const { role } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetchDashboardData();
      setData(res);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Unable to reach FastAPI ML service');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    const timer = setInterval(loadDashboard, 5000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  const l1Chart = data
    ? Object.entries(data.layer1_distribution).map(([code, count]) => ({
        name: code,
        value: count,
        color: L1_COLORS[code] || '#14808A',
      }))
    : [];

  const l2Chart = data
    ? Object.entries(data.layer2_distribution).map(([name, count]) => ({
        name: name.replace(/_/g, ' '),
        raw: name,
        count,
        color: L2_COLORS[name] || '#F97316',
      }))
    : [];

  const rlOrder = ['HOLD_DECLINE', 'STARTER_EMI', 'STANDARD_EMI', 'ENHANCED_EMI', 'PREMIUM_EMI'];
  const rlChart = data
    ? rlOrder
        .filter((k) => (data.loan_decision_breakdown[k] ?? 0) > 0 || Object.keys(data.loan_decision_breakdown).length > 0)
        .map((k) => ({
          name: k.replace(/_/g, ' '),
          raw: k,
          count: data.loan_decision_breakdown[k] || 0,
          color: RL_COLORS[k] || '#64748B',
        }))
    : [];

  const isEmpty = !loading && !error && data && data.total_subscribers === 0 && data.streaming.total_network_events === 0;

  return (
    <div className="space-y-5 w-full min-w-0 max-w-full pb-8">
      <PageHeader
        title="ML Pipeline Dashboard"
        helperText="Live PostgreSQL telemetry, dual segmentation, anomaly & PPO decisions."
        icon={TrendingUp}
        badgeText={role === 'approver' ? 'Credit Approver' : 'Platform Admin'}
      />

      {/* Live Streaming Indicator & Refresh Bar */}
      <div className="card-warm p-3.5 bg-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border ${
              data?.streaming.is_streaming_active
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            <span className="relative flex h-2.5 w-2.5">
              {data?.streaming.is_streaming_active && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              )}
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  data?.streaming.is_streaming_active ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
            </span>
            <Radio className="w-3.5 h-3.5" />
            <span>
              {data?.streaming.is_streaming_active ? 'Live Generator Active' : 'Generator Idle'}
            </span>
          </span>

          <div className="text-xs text-slate-600 font-medium">
            Last event:{' '}
            <strong className="font-mono text-ink">
              {data ? formatSecondsAgo(data.streaming.seconds_since_last_event) : 'Loading...'}
            </strong>
            {data?.streaming.last_event_table && (
              <span className="ml-2 text-[11px] font-mono text-[#4B5563]">
                ({data.streaming.last_event_table} • {data.streaming.total_network_events.toLocaleString()} total events)
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/approver/portfolio"
            className="px-3 py-1.5 rounded-xl bg-orange-soft text-orange-btn border border-orange/30 text-xs font-bold hover:bg-peach transition-colors flex items-center gap-1.5"
          >
            <Users className="w-3.5 h-3.5" />
            <span>Open Customer Portfolio</span>
          </Link>
          <button
            type="button"
            onClick={loadDashboard}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Stale Data Warning Banner when generator idle > 30 minutes */}
      {!error && data && (data.streaming.is_stale || (!data.streaming.is_streaming_active && (data.streaming.seconds_since_last_event === null || data.streaming.seconds_since_last_event > 1800))) && (
        <div className="p-4 rounded-2xl bg-[#FFF6EB] border-2 border-[#E9A964] text-[#5C340A] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-orange-btn shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <strong className="font-bold text-[#111827]">
                Stale Data Warning — Generator Idle ({formatSecondsAgo(data.streaming.seconds_since_last_event)})
              </strong>
              <p className="mt-0.5 text-[#4B5563]">
                No live telemetry has arrived for over 30 minutes. Displayed dashboard figures, segment counts, and decisions may be outdated.
              </p>
            </div>
          </div>
          <Link
            to="/approver/how-it-works"
            className="px-4 py-2 rounded-xl bg-orange-btn hover:bg-orange-hover text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <span>Open ML Flow &amp; Start Stream</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Honest Error State */}
      {error && (
        <div className="p-5 rounded-2xl bg-red-50 border-2 border-red-200 text-red-900 flex items-center gap-3">
          <AlertTriangle className="w-6 h-6 text-red-600 shrink-0" />
          <div className="text-xs">
            <div className="font-bold">PostgreSQL / FastAPI ML Service Unavailable</div>
            <div className="text-red-700 mt-0.5">{error}</div>
          </div>
        </div>
      )}

      {/* Honest Loading / Empty State */}
      {loading && !data && (
        <div className="card-warm p-12 bg-white text-center text-[#374151] text-sm">
          Connecting to PostgreSQL via FastAPI ML service...
        </div>
      )}

      {isEmpty && (
        <div className="card-warm p-12 bg-[#FFFFFF] text-center space-y-2">
          <SpotEmptyState />
          <h3 className="text-base font-bold text-[#111827]">No PostgreSQL Subscriber Data Yet</h3>
          <p className="text-xs text-[#374151] max-w-md mx-auto">
            PostgreSQL currently has 0 subscribers and 0 network events. Run the seeder, network generator, and ML pipeline to populate live metrics.
          </p>
        </div>
      )}

      {data && !isEmpty && (
        <>
          {/* Pattern 3: Summary Stat Row with Colored Left Accent Bars */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Link
              to="/approver/portfolio"
              className="card-warm p-5 bg-[#FFFFFF] border-l-4 border-l-teal block group"
            >
              <div className="flex items-baseline justify-between gap-2">
                <div className="text-2xl sm:text-3xl font-bold font-heading text-[#111827]">
                  {data.total_subscribers.toLocaleString()}
                </div>
                <ArrowRight className="w-4 h-4 text-[#374151] group-hover:translate-x-0.5 transition-transform" />
              </div>
              <div className="text-xs font-bold text-[#111827] mt-1">
                Total Subscribers
              </div>
              <div className="text-[11px] text-[#374151] font-medium mt-0.5">
                {data.scored_subscribers.toLocaleString()} scored &bull; {data.thin_file_subscribers.toLocaleString()} thin-file
              </div>
            </Link>

            <div className="card-warm p-5 bg-[#FFFFFF] border-l-4 border-l-orange">
              <div className="text-2xl sm:text-3xl font-bold font-heading text-[#111827]">
                {data.anomaly_flag_count.toLocaleString()}
              </div>
              <div className="text-xs font-bold text-[#111827] mt-1">
                Anomaly Flags (IF + AE)
              </div>
              <div className="text-[11px] text-[#374151] font-medium mt-0.5">
                Mean {data.avg_anomaly_score.toFixed(3)} &bull; High (&ge;0.5): {data.high_anomaly_count}
              </div>
            </div>

            <div className="card-warm p-5 bg-[#FFFFFF] border-l-4 border-l-green">
              <div className="text-2xl sm:text-3xl font-bold font-heading text-[#111827]">
                {formatKz(data.total_approved_limit_kz)}
              </div>
              <div className="text-xs font-bold text-[#111827] mt-1">
                RL Pre-Approved Capital
              </div>
              <div className="text-[11px] text-[#374151] font-medium mt-0.5">
                Approved: {data.decision_status_counts.PRE_APPROVED || 0} &bull; Declined: {data.decision_status_counts.DECLINED || 0}
              </div>
            </div>

            <div className="card-warm p-5 bg-[#FFFFFF] border-l-4 border-l-[#0369A1]">
              <div className="text-2xl sm:text-3xl font-bold font-heading text-[#111827]">
                {data.avg_early_warning_score.toFixed(3)}
              </div>
              <div className="text-xs font-bold text-[#111827] mt-1">
                Early Warning Mean
              </div>
              <div className="text-[11px] text-[#374151] font-medium mt-0.5">
                Self-supervised trajectory index
              </div>
            </div>
          </div>

          {/* Row 2: Loan Decision Breakdown & Anomaly Histogram */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="card-warm p-6 bg-[#FFFFFF] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#111827]">RL Agent Loan Decision Breakdown</h3>
                  <p className="text-xs text-[#374151]">Live counts from Postgres `loan_decisions`</p>
                </div>
                <span className="badge-warm text-[11px]">PPO Policy</span>
              </div>
              {rlChart.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-[#374151]">
                  No loan decisions scored yet.
                </div>
              ) : (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={rlChart} margin={{ top: 24, right: 14, left: -10, bottom: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#FFE7D1" vertical={false} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#111827', fontWeight: 600 }} interval={0} axisLine={{ stroke: '#FFD7B5' }} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#111827', fontWeight: 600 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={CHART_TOOLTIP_STYLE} cursor={{ fill: '#FFE7D1', opacity: 0.45 }} />
                      <Bar dataKey="count" radius={[10, 10, 0, 0]}>
                        <LabelList dataKey="count" position="top" style={{ fill: '#111827', fontSize: 11, fontWeight: 700 }} />
                        {rlChart.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="card-warm p-6 bg-[#FFFFFF] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#111827]">ML Anomaly Score Distribution</h3>
                  <p className="text-xs text-[#374151]">Isolation Forest + Autoencoder ensemble (`0.00–1.00`)</p>
                </div>
                <span className="text-[11px] font-bold px-3 py-0.5 rounded-full bg-red-soft text-red border border-red/20">
                  Unsupervised
                </span>
              </div>
              {data.anomaly_histogram.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-[#374151]">
                  No anomaly scores computed yet.
                </div>
              ) : (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.anomaly_histogram} margin={{ top: 24, right: 14, left: -10, bottom: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#FFE7D1" vertical={false} />
                      <XAxis dataKey="band" tick={{ fontSize: 10.5, fill: '#111827', fontWeight: 600 }} interval={0} axisLine={{ stroke: '#FFD7B5' }} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#111827', fontWeight: 600 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={CHART_TOOLTIP_STYLE} cursor={{ fill: '#FFE7D1', opacity: 0.45 }} />
                      <Bar dataKey="count" radius={[10, 10, 0, 0]}>
                        <LabelList dataKey="count" position="top" style={{ fill: '#111827', fontSize: 11, fontWeight: 700 }} />
                        {data.anomaly_histogram.map((_, idx) => (
                          <Cell
                            key={idx}
                            fill={['#15803D', '#0369A1', '#CA8A04', '#F97316', '#DC2626'][idx] || '#F97316'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Row 3: Dual Segmentation Horizontal Bar Comparison Sections */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Layer 1 */}
            <div className="card-warm p-6 bg-[#FFFFFF] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#111827] flex items-center gap-2">
                    <Layers className="w-4 h-4 text-orange" />
                    <span>Layer 1 Segments (Telecom &amp; Wallet)</span>
                  </h3>
                  <p className="text-xs text-[#374151]">HDBSCAN + GMM over S1 / S3 / S5 / S7 / S8</p>
                </div>
                <span className="badge-warm text-[11px]">5 Cohorts</span>
              </div>

              {l1Chart.length === 0 ? (
                <div className="h-44 flex items-center justify-center text-xs text-[#374151]">
                  No Layer 1 segments computed yet.
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-12 text-[10px] font-bold uppercase tracking-wider text-[#374151] pb-1 border-b border-[#FFE7D1]">
                    <span className="col-span-4">Segment</span>
                    <span className="col-span-6">Subscriber Share</span>
                    <span className="col-span-2 text-right">Count</span>
                  </div>
                  {(() => {
                    const maxL1 = Math.max(1, ...l1Chart.map((c) => c.value));
                    const totL1 = Math.max(1, l1Chart.reduce((acc, c) => acc + c.value, 0));
                    return l1Chart.map((item) => {
                      const pct = Math.round((item.value / maxL1) * 100);
                      const sharePct = ((item.value / totL1) * 100).toFixed(1);
                      return (
                        <div key={item.name} className="grid grid-cols-12 items-center gap-3 text-xs">
                          <div className="col-span-4 flex items-center gap-2 font-bold text-[#111827] truncate">
                            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                            <span className="font-mono">{item.name}</span>
                            <span className="text-[11px] font-medium text-[#374151]">({sharePct}%)</span>
                          </div>
                          <div className="col-span-6 h-2.5 rounded-full bg-[#FFE7D1] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{ width: `${pct}%`, backgroundColor: item.color }}
                            />
                          </div>
                          <div className="col-span-2 text-right font-mono font-bold text-[#111827]">
                            {item.value.toLocaleString()}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </div>

            {/* Layer 2 */}
            <div className="card-warm p-6 bg-[#FFFFFF] space-y-4">
              <div className="pb-3 border-b border-[#FFE7D1] space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-[#111827] flex items-center gap-2">
                      <Layers className="w-4 h-4 text-teal" />
                      <span>Layer 2 Segments (Usage Pattern)</span>
                    </h3>
                    <p className="text-xs text-[#374151]">HDBSCAN + GMM on network + app usage features</p>
                  </div>
                  {data.layer2_status && !data.layer2_status.app_usage_ready && (
                    <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-yellow-soft text-[#8F5C14] border border-yellow/40">
                      <AlertTriangle className="w-3 h-3 text-[#8F5C14]" />
                      Pending App Data
                    </span>
                  )}
                </div>

                {data.layer2_status && (data.layer2_status.is_collapsed || !data.layer2_status.app_usage_ready) && (
                  <p className="text-[11px] text-[#6B4610] bg-yellow-soft/60 px-3 py-2 rounded-xl border border-yellow/30 leading-relaxed">
                    <strong className="font-bold text-[#111827]">Clustering degraded — waiting for app usage data:</strong>{' '}
                    {data.layer2_status.reason}
                  </p>
                )}
              </div>

              {l2Chart.length === 0 ? (
                <div className="h-44 flex items-center justify-center text-xs text-[#374151]">
                  No Layer 2 segments computed yet.
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-12 text-[10px] font-bold uppercase tracking-wider text-[#374151] pb-1 border-b border-[#FFE7D1]">
                    <span className="col-span-5">Usage Pattern</span>
                    <span className="col-span-5">Relative Volume</span>
                    <span className="col-span-2 text-right">Count</span>
                  </div>
                  {(() => {
                    const maxL2 = Math.max(1, ...l2Chart.map((c) => c.count));
                    return l2Chart.map((item) => {
                      const pct = Math.max(2, Math.round((item.count / maxL2) * 100));
                      return (
                        <div key={item.name} className="grid grid-cols-12 items-center gap-3 text-xs">
                          <div className="col-span-5 flex items-center gap-2 font-bold text-[#111827] truncate capitalize">
                            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                            <span className="truncate">{item.name}</span>
                          </div>
                          <div className="col-span-5 h-2.5 rounded-full bg-[#FFE7D1] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500"
                              style={{ width: `${pct}%`, backgroundColor: item.color }}
                            />
                          </div>
                          <div className="col-span-2 text-right font-mono font-bold text-[#111827]">
                            {item.count.toLocaleString()}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </div>
          </div>

          {/* Row 4: Recent RL Loan Decisions from Postgres */}
          <div className="card-warm bg-white overflow-hidden">
            <div className="p-4 border-b border-orange-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-ink">Recent PostgreSQL Loan Decisions</h3>
                <p className="text-[11px] text-[#374151]">Click any subscriber to inspect full ML intelligence in Customer Portfolio</p>
              </div>
              <Link to="/approver/portfolio" className="text-xs font-bold text-orange hover:underline flex items-center gap-1">
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-[#FFF8F3] text-slate-700 font-bold">
                  <tr>
                    <th className="py-2.5 px-4 text-left">Subscriber (IMSI Hash)</th>
                    <th className="py-2.5 px-3 text-left">City / Device</th>
                    <th className="py-2.5 px-3 text-left">Layer 1</th>
                    <th className="py-2.5 px-3 text-left">Layer 2</th>
                    <th className="py-2.5 px-3 text-right">Anomaly</th>
                    <th className="py-2.5 px-3 text-left">RL Action</th>
                    <th className="py-2.5 px-4 text-right">Approved Limit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recent_decisions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#4B5563]">
                        No scored loan decisions in PostgreSQL yet.
                      </td>
                    </tr>
                  ) : (
                    data.recent_decisions.map((dec) => (
                      <tr
                        key={dec.decision_id}
                        onClick={() => navigate(`/approver/portfolio?imsi=${encodeURIComponent(dec.imsi_hash)}`)}
                        className="hover:bg-orange-soft/30 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-4 font-mono font-bold text-ink">
                          {dec.imsi_hash.slice(0, 14)}…
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {dec.home_city || '—'} • {dec.device_make} {dec.device_model}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold">{dec.layer1_segment}</td>
                        <td className="py-2.5 px-3 text-slate-700">{(dec.layer2_segment || '').replace(/_/g, ' ')}</td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold">
                          <span className={dec.fraud_flag ? 'text-red-600' : 'text-emerald-700'}>
                            {Number(dec.anomaly_score || 0).toFixed(3)}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className="px-2 py-0.5 rounded text-[10px] font-bold text-white"
                            style={{ backgroundColor: RL_COLORS[dec.rl_action_label] || '#64748B' }}
                          >
                            {dec.rl_action_label}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-ink">
                          {formatKz(dec.approved_limit_kz || 0)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
