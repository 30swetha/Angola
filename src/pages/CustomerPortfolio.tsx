import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  fetchSubscribers,
  fetchSubscriberDetail,
  SubscriberListItem,
  SubscriberDetailResponse,
} from '../lib/dataSources';
import { formatKz } from '../lib/money';
import { PageHeader } from '../components/PageHeader';
import { ScoreGauge } from '../components/ScoreGauge';
import { SpotEmptyState } from '../components/Illustrations';
import {
  Users,
  Search,
  AlertTriangle,
  ShieldAlert,
  Layers,
  Activity,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Info,
  X,
  ShoppingBag,
  Wallet,
  Film,
  Newspaper,
  Share2,
  Gamepad2,
  HeartPulse,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';

type DetailTab = 'overview' | 'network' | 'apps' | 'decisions';

const DETAIL_TABS: Array<{ id: DetailTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'network', label: 'Network Features' },
  { id: 'apps', label: 'App Usage' },
  { id: 'decisions', label: 'Decision History' },
];

export const CustomerPortfolio: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialImsi = searchParams.get('imsi') || '';

  const [items, setItems] = useState<SubscriberListItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState<string>('');
  const [layer1, setLayer1] = useState<string>('all');
  const [layer2, setLayer2] = useState<string>('all');
  const [decision, setDecision] = useState<string>('all');
  const [minAnomaly, setMinAnomaly] = useState<number>(0.0);
  const [maxAnomaly, setMaxAnomaly] = useState<number>(1.0);
  const [thinFileOnly, setThinFileOnly] = useState<boolean>(false);
  const [page, setPage] = useState<number>(0);
  const pageSize = 15;

  // Detail state
  const [selectedImsi, setSelectedImsi] = useState<string>(initialImsi);
  const [detail, setDetail] = useState<SubscriberDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [activeDetailTab, setActiveDetailTab] = useState<DetailTab>('overview');

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchSubscribers({
        search,
        layer1,
        layer2,
        decision,
        min_anomaly: minAnomaly,
        max_anomaly: maxAnomaly,
        thin_file_only: thinFileOnly,
        limit: pageSize,
        offset: page * pageSize,
      });
      setItems(res.items || []);
      setTotal(res.total || 0);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Failed to load subscribers from PostgreSQL');
    } finally {
      setLoading(false);
    }
  }, [search, layer1, layer2, decision, minAnomaly, maxAnomaly, thinFileOnly, page]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (!selectedImsi) {
      setDetail(null);
      return;
    }
    let active = true;
    setDetailLoading(true);
    fetchSubscriberDetail(selectedImsi)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch(() => {
        if (active) setDetail(null);
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedImsi]);

  const handleSelectSubscriber = (imsi: string) => {
    setSelectedImsi(imsi);
    setActiveDetailTab('overview');
    setSearchParams({ imsi });
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  // Page summary metrics from real Postgres list items
  const flaggedOnPage = items.filter((s) => Boolean(s.fraud_flag)).length;
  const thinOnPage = items.filter((s) => Boolean(s.thin_file_flag)).length;
  const scoredOnPage = items.filter((s) => s.anomaly_score !== null && s.anomaly_score !== undefined);
  const meanPageAnomaly =
    scoredOnPage.length > 0
      ? scoredOnPage.reduce((sum, s) => sum + Number(s.anomaly_score ?? 0), 0) / scoredOnPage.length
      : 0;

  // App category breakdown from detail.features
  const appCategories = detail?.features
    ? [
        {
          key: 'shopping',
          name: 'Shopping',
          share: Number(detail.features.cat_share_shopping ?? 0),
          icon: ShoppingBag,
          color: '#F97316',
          bg: 'bg-orange-soft text-orange-btn border-orange-border',
        },
        {
          key: 'finance',
          name: 'Finance',
          share: Number(detail.features.cat_share_finance ?? 0),
          icon: Wallet,
          color: '#0369A1',
          bg: 'bg-teal-soft text-teal border-teal/25',
        },
        {
          key: 'entertainment',
          name: 'Entertainment',
          share: Number(detail.features.cat_share_entertainment ?? 0),
          icon: Film,
          color: '#6D28D9',
          bg: 'bg-[#F3EEF8] text-[#6D28D9] border-[#DECFE9]',
        },
        {
          key: 'news',
          name: 'News',
          share: Number(detail.features.cat_share_news ?? 0),
          icon: Newspaper,
          color: '#0369A1',
          bg: 'bg-[#EEF3F8] text-[#0369A1] border-[#C9D6E6]',
        },
        {
          key: 'social',
          name: 'Social',
          share: Number(detail.features.cat_share_social ?? 0),
          icon: Share2,
          color: '#CA8A04',
          bg: 'bg-yellow-soft text-[#8F5C14] border-yellow/35',
        },
        {
          key: 'gaming',
          name: 'Gaming',
          share: Number(detail.features.cat_share_gaming ?? 0),
          icon: Gamepad2,
          color: '#DC2626',
          bg: 'bg-red-soft text-red border-red/25',
        },
        {
          key: 'healthcare',
          name: 'Healthcare',
          share: Number(detail.features.cat_share_healthcare ?? 0),
          icon: HeartPulse,
          color: '#15803D',
          bg: 'bg-green-soft text-green border-green/25',
        },
      ].map((cat) => ({
        ...cat,
        pct: Math.round(cat.share * 1000) / 10,
      }))
    : [];

  return (
    <div className="space-y-5 w-full min-w-0 max-w-full pb-10">
      <PageHeader
        title="Customer Portfolio"
        helperText="Live subscriber intelligence: dual segments, anomaly reasons, forecast & PPO RL."
        icon={Users}
        badgeText={`${total.toLocaleString()} Subscribers`}
      />

      {/* Pattern 3: Summary Stat Row with Colored Left Accent Bars */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-warm p-4 sm:p-5 bg-[#FFFFFF] border-l-4 border-l-teal">
          <div className="text-2xl font-bold font-heading text-[#111827]">{total.toLocaleString()}</div>
          <div className="text-xs font-bold text-[#111827] mt-1">Matching Subscribers</div>
          <div className="text-[11px] text-[#374151] mt-0.5">Live PostgreSQL query count</div>
        </div>

        <div className="card-warm p-4 sm:p-5 bg-[#FFFFFF] border-l-4 border-l-orange">
          <div className="text-2xl font-bold font-heading text-[#111827]">{meanPageAnomaly.toFixed(3)}</div>
          <div className="text-xs font-bold text-[#111827] mt-1">Page Mean Anomaly</div>
          <div className="text-[11px] text-[#374151] mt-0.5">{flaggedOnPage} flagged on current page</div>
        </div>

        <div className="card-warm p-4 sm:p-5 bg-[#FFFFFF] border-l-4 border-l-[#0369A1]">
          <div className="text-2xl font-bold font-heading text-[#111827]">{thinOnPage}</div>
          <div className="text-xs font-bold text-[#111827] mt-1">Thin-File (Page)</div>
          <div className="text-[11px] text-[#374151] mt-0.5">Sparse network/app rows</div>
        </div>

        <div className="card-warm p-4 sm:p-5 bg-[#FFFFFF] border-l-4 border-l-green">
          <div className="text-2xl font-bold font-heading text-[#111827]">
            {items.filter((i) => i.rl_action_label && i.rl_action_label !== 'HOLD_DECLINE').length}
          </div>
          <div className="text-xs font-bold text-[#111827] mt-1">EMI Eligible (Page)</div>
          <div className="text-[11px] text-[#374151] mt-0.5">Out of {items.length} loaded rows</div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="card-warm p-4 sm:p-5 bg-[#FFFFFF] space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-[#374151] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setPage(0);
                setSearch(e.target.value);
              }}
              placeholder="Search MSISDN hash, IMSI hash, city, or device..."
              className="input-base pl-9 text-xs"
            />
          </div>

          <div className="md:col-span-2">
            <select
              value={layer1}
              onChange={(e) => {
                setPage(0);
                setLayer1(e.target.value);
              }}
              className="input-base text-xs"
            >
              <option value="all">Layer 1: All</option>
              <option value="S1">S1</option>
              <option value="S3">S3</option>
              <option value="S5">S5</option>
              <option value="S7">S7</option>
              <option value="S8">S8</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={layer2}
              onChange={(e) => {
                setPage(0);
                setLayer2(e.target.value);
              }}
              className="input-base text-xs"
            >
              <option value="all">Layer 2: All</option>
              <option value="finance_power_user">Finance Power User</option>
              <option value="health_conscious">Health Conscious</option>
              <option value="heavy_streaming_social">Streaming &amp; Social</option>
              <option value="active_shopper">Active Shopper</option>
              <option value="gamer">Gamer</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={decision}
              onChange={(e) => {
                setPage(0);
                setDecision(e.target.value);
              }}
              className="input-base text-xs"
            >
              <option value="all">Decision: All</option>
              <option value="HOLD_DECLINE">HOLD_DECLINE</option>
              <option value="STARTER_EMI">STARTER_EMI</option>
              <option value="STANDARD_EMI">STANDARD_EMI</option>
              <option value="ENHANCED_EMI">ENHANCED_EMI</option>
              <option value="PREMIUM_EMI">PREMIUM_EMI</option>
            </select>
          </div>

          <div className="md:col-span-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={loadList}
              className="btn-outline w-full justify-center text-xs py-2"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#FFE7D1] text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 font-semibold text-[#111827]">
              <span>Anomaly Min:</span>
              <input
                type="number"
                step="0.05"
                min="0"
                max="1"
                value={minAnomaly}
                onChange={(e) => {
                  setPage(0);
                  setMinAnomaly(Number(e.target.value));
                }}
                className="w-16 px-2 py-1 rounded-lg border border-[#FFD7B5] font-mono text-xs bg-[#FFFFFF]"
              />
            </label>
            <label className="flex items-center gap-2 font-semibold text-[#111827]">
              <span>Max:</span>
              <input
                type="number"
                step="0.05"
                min="0"
                max="1"
                value={maxAnomaly}
                onChange={(e) => {
                  setPage(0);
                  setMaxAnomaly(Number(e.target.value));
                }}
                className="w-16 px-2 py-1 rounded-lg border border-[#FFD7B5] font-mono text-xs bg-[#FFFFFF]"
              />
            </label>
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-[#111827]">
              <input
                type="checkbox"
                checked={thinFileOnly}
                onChange={(e) => {
                  setPage(0);
                  setThinFileOnly(e.target.checked);
                }}
                className="rounded text-orange"
              />
              <span>Thin-File / Low-Confidence Only</span>
            </label>
          </div>
          <span className="font-mono text-[11px] font-bold text-[#374151]">
            Showing {items.length} of {total.toLocaleString()} subscribers
          </span>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-soft border border-red/25 text-red text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Split View: Subscriber List + Pattern 5 Tabbed Detail Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className={`${selectedImsi ? 'xl:col-span-5' : 'xl:col-span-12'} card-warm bg-[#FFFFFF] overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#FFE7D1] text-xs">
              <thead className="bg-[#FFF8F3] text-[#111827] font-bold">
                <tr>
                  <th className="py-3 px-3 text-left">IMSI / MSISDN Hash</th>
                  <th className="py-3 px-3 text-left">City &amp; Handset</th>
                  <th className="py-3 px-2 text-center">L1</th>
                  <th className="py-3 px-2 text-left">L2 Usage</th>
                  <th className="py-3 px-2 text-right">Anomaly</th>
                  <th className="py-3 px-3 text-left">RL Decision</th>
                  <th className="py-3 px-3 text-right">Limit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3E9DF]">
                {loading && items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#374151]">
                      Loading PostgreSQL subscribers...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#374151]">
                      <SpotEmptyState className="mb-2" />
                      <div className="font-bold text-sm text-[#111827]">No matching subscribers found</div>
                      <div className="text-xs text-[#374151] mt-0.5">Adjust filters to inspect PostgreSQL subscriber profiles.</div>
                    </td>
                  </tr>
                ) : (
                  items.map((sub) => {
                    const isSel = selectedImsi === sub.imsi_hash;
                    return (
                      <tr
                        key={sub.imsi_hash}
                        onClick={() => handleSelectSubscriber(sub.imsi_hash)}
                        className={`cursor-pointer transition-colors ${
                          isSel ? 'bg-orange-soft/75' : 'hover:bg-[#FFF8F3]'
                        }`}
                      >
                        <td className="py-2.5 px-3">
                          <div className="font-mono font-bold text-[#111827]">{sub.imsi_hash.slice(0, 12)}…</div>
                          <div className="font-mono text-[10px] text-[#374151]">
                            MSISDN: {sub.msisdn_hash.slice(0, 10)}…
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-[#111827]">{sub.home_city}</div>
                          <div className="text-[10px] text-[#374151]">
                            {sub.device_make} {sub.device_model} ({sub.tenure_months}m)
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          <span className="px-2 py-0.5 rounded-full bg-orange-soft text-orange-900 border border-orange-border font-mono font-bold">
                            {sub.layer1_segment || '—'}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-[11px] text-[#111827]">
                          {sub.layer2_segment ? sub.layer2_segment.replace(/_/g, ' ') : '—'}
                          {sub.thin_file_flag && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-yellow-soft text-[#8F5C14] border border-yellow/40">
                              Thin-file
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono">
                          {sub.anomaly_score !== null && sub.anomaly_score !== undefined ? (
                            <span
                              className={
                                Number(sub.anomaly_score) > 0.8
                                  ? 'font-bold text-red'
                                  : 'font-medium text-[#111827]'
                              }
                            >
                              {Number(sub.anomaly_score).toFixed(3)}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-[11px] text-[#111827]">
                          {sub.rl_action_label || 'UNSCORED'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-[#111827]">
                          {sub.rl_credit_limit_kz !== null && sub.rl_credit_limit_kz !== undefined
                            ? formatKz(sub.rl_credit_limit_kz)
                            : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="p-3.5 border-t border-[#FFE7D1] flex items-center justify-between text-xs">
            <span className="text-[#374151] font-mono font-semibold">
              Page {page + 1} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="px-3 py-1 rounded-xl border border-[#FFD7B5] disabled:opacity-40 flex items-center gap-1 cursor-pointer text-[#111827] hover:bg-[#FFF8F3]"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-3 py-1 rounded-xl border border-[#FFD7B5] disabled:opacity-40 flex items-center gap-1 cursor-pointer text-[#111827] hover:bg-[#FFF8F3]"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Pattern 5: Tabbed Per-Subscriber Detail Panel */}
        {selectedImsi && (
          <div className="xl:col-span-7 card-warm bg-[#FFFFFF] p-5 sm:p-6 space-y-5 animate-page-enter">
            {/* 1. Profile Header Row with Left Terracotta Accent + Top-Right Status Badge */}
            <div className="p-4 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] border-l-4 border-l-orange flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm sm:text-base font-bold font-mono text-[#111827] truncate">
                    {(detail?.subscriber?.msisdn_hash || selectedImsi).slice(0, 18)} &bull; {selectedImsi.slice(0, 12)}…
                  </h2>
                </div>
                {detail && (
                  <p className="text-xs text-[#374151] font-medium mt-1">
                    {detail.subscriber.home_city} &bull; {detail.subscriber.device_make} {detail.subscriber.device_model} &bull;{' '}
                    {detail.subscriber.charging_type} &bull; {detail.subscriber.tenure_months}m tenure
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {detail?.model_output && (
                  <div className="text-right">
                    <span
                      className={`inline-block px-3 py-1 rounded-full text-[11px] font-bold border ${
                        detail.model_output.rl_action_label === 'HOLD_DECLINE'
                          ? 'bg-red-soft text-red border-red/25'
                          : 'bg-yellow-soft text-[#8F5C14] border-yellow/40'
                      }`}
                    >
                      Policy: {detail.model_output.rl_action_label}
                    </span>
                    <div className="text-[10px] font-mono text-[#374151] mt-1">
                      Scored {new Date(detail.model_output.scored_at).toLocaleDateString()}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setSelectedImsi('');
                    setSearchParams({});
                  }}
                  className="p-1.5 rounded-xl bg-[#FFFFFF] border border-[#FFD7B5] hover:bg-orange-soft text-[#111827] cursor-pointer"
                  aria-label="Close detail"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* 2. Sub-Section Tabs + Right Access Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#FFE7D1] pb-3">
              <div className="flex flex-wrap items-center gap-1">
                {DETAIL_TABS.map((t) => {
                  const active = activeDetailTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveDetailTab(t.id)}
                      className={`px-3.5 py-2 text-xs font-bold font-heading transition-all relative cursor-pointer rounded-xl ${
                        active
                          ? 'text-orange-btn bg-orange-soft border border-orange-border'
                          : 'text-[#374151] hover:text-[#111827] hover:bg-[#FFF8F3] border border-transparent'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {detail && (
                <div className="flex items-center gap-1.5 text-[11px] font-bold">
                  <span
                    className={`px-2.5 py-1 rounded-lg border ${
                      detail.subscriber.plan_5g
                        ? 'bg-orange text-white border-orange-btn'
                        : 'bg-[#FFF8F3] text-[#111827] border-[#FFD7B5]'
                    }`}
                  >
                    {detail.subscriber.plan_5g ? '5G NSA' : '4G LTE'}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-[#FFF8F3] text-[#111827] border border-[#FFD7B5]">
                    {detail.subscriber.roaming_flag ? 'Roaming' : 'Home Net'}
                  </span>
                </div>
              )}
            </div>

            {detailLoading && (
              <div className="py-14 text-center text-xs text-[#374151]">
                Loading subscriber features, anomaly explainability &amp; timeseries...
              </div>
            )}

            {detail && !detailLoading && (
              <div className="space-y-5 animate-page-enter">
                {/* Thin-file / Low-Confidence Alert */}
                {detail.thin_file_flag && (
                  <div className="p-3.5 rounded-2xl bg-yellow-soft border border-yellow/40 text-[#111827] text-xs flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-[#8F5C14] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold">Thin-File / Low-Confidence Telemetry</div>
                      <ul className="list-disc pl-4 mt-1 space-y-0.5 text-[11px] text-[#374151]">
                        {detail.thin_file_reasons.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {/* TAB 1: OVERVIEW */}
                {activeDetailTab === 'overview' && (
                  <div className="space-y-5">
                    {/* Compact KPI Metric Tiles Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div className="p-3.5 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] border-l-4 border-l-orange">
                        <span className="text-[10px] font-bold uppercase text-[#374151] block">Layer 1 Segment</span>
                        <span className="text-lg font-bold font-mono text-[#111827]">
                          {detail.features?.layer1_segment || '—'}
                        </span>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] border-l-4 border-l-teal">
                        <span className="text-[10px] font-bold uppercase text-[#374151] block">Layer 2 Usage</span>
                        <span className="text-sm font-bold text-[#111827] capitalize block truncate mt-0.5">
                          {(detail.features?.layer2_segment || '—').replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] border-l-4 border-l-green">
                        <span className="text-[10px] font-bold uppercase text-[#374151] block">RL Limit</span>
                        <span className="text-lg font-bold font-mono text-[#111827]">
                          {formatKz(detail.model_output?.rl_credit_limit_kz ?? 0)}
                        </span>
                      </div>
                    </div>

                    {/* Dual Segment Posterior Probabilities */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-4 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5 text-orange" />
                            Layer 1 Confidence
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-orange text-white font-mono font-bold text-[11px]">
                            {detail.features?.layer1_segment || '—'}
                          </span>
                        </div>
                        {detail.features?.layer1_probs && (
                          <div className="space-y-1.5">
                            {Object.entries(detail.features.layer1_probs as Record<string, number>)
                              .sort((a, b) => b[1] - a[1])
                              .map(([seg, prob]) => (
                                <div key={seg} className="flex items-center gap-2 text-[11px] font-mono text-[#111827]">
                                  <span className="w-8 font-bold">{seg}</span>
                                  <div className="flex-1 h-2 bg-[#FFE7D1] rounded-full overflow-hidden">
                                    <div className="h-full bg-orange rounded-full" style={{ width: `${Math.round(prob * 100)}%` }} />
                                  </div>
                                  <span className="w-11 text-right font-bold">{(prob * 100).toFixed(1)}%</span>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>

                      <div className="p-4 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5 text-teal" />
                            Layer 2 Confidence
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-teal text-white font-bold text-[10px]">
                            {(detail.features?.layer2_segment || '—').replace(/_/g, ' ')}
                          </span>
                        </div>
                        {detail.features?.layer2_probs && (
                          <div className="space-y-1.5">
                            {Object.entries(detail.features.layer2_probs as Record<string, number>)
                              .sort((a, b) => b[1] - a[1])
                              .map(([seg, prob]) => (
                                <div key={seg} className="flex items-center gap-2 text-[11px] font-mono text-[#111827]">
                                  <span className="w-24 truncate font-bold" title={seg}>
                                    {seg.replace(/_/g, ' ')}
                                  </span>
                                  <div className="flex-1 h-2 bg-[#FFE7D1] rounded-full overflow-hidden">
                                    <div className="h-full bg-teal rounded-full" style={{ width: `${Math.round(prob * 100)}%` }} />
                                  </div>
                                  <span className="w-11 text-right font-bold">{(prob * 100).toFixed(1)}%</span>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Anomaly Gauge + Autoencoder Reason Codes */}
                    {detail.model_output && (
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center p-4 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5]">
                        <div className="sm:col-span-5 flex flex-col items-center">
                          <ScoreGauge
                            score={detail.model_output.anomaly_score}
                            fraudFlag={detail.model_output.fraud_flag}
                            size={170}
                          />
                          <div className="text-[11px] font-mono text-[#374151] mt-1 font-semibold">
                            IF: {detail.model_output.if_score?.toFixed(3)} &bull; AE MSE: {detail.model_output.ae_recon_error?.toFixed(4)}
                          </div>
                        </div>

                        <div className="sm:col-span-7 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
                              <ShieldAlert className="w-3.5 h-3.5 text-orange-btn" />
                              Top Anomaly Reason Codes
                            </span>
                            {detail.model_output.fraud_flag && (
                              <span className="px-2.5 py-0.5 rounded-full bg-red-soft text-red border border-red/25 text-[10px] font-bold">
                                ANOMALY FLAG
                              </span>
                            )}
                          </div>
                          <div className="space-y-2">
                            {(detail.model_output.anomaly_reasons || []).map((r, i) => (
                              <div key={i} className="p-2.5 rounded-xl bg-[#FFFFFF] border border-[#FFD7B5] text-xs flex items-center justify-between gap-2">
                                <div>
                                  <div className="font-bold text-[#111827]">{r.label}</div>
                                  <div className="text-[10px] font-mono text-[#374151]">
                                    value={r.value} &bull; z={r.z_score}
                                  </div>
                                </div>
                                <span className="font-mono font-bold text-orange-btn">
                                  {r.contribution_pct}%
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: NETWORK FEATURES */}
                {activeDetailTab === 'network' && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                      {[
                        { label: 'DL THROUGHPUT', val: `${Number(detail.features?.avg_throughput_dl_kbps ?? 0).toFixed(0)} kbps`, tone: 'text-teal' },
                        { label: 'RETRANS RATE', val: `${Number(detail.features?.avg_retrans_pct ?? 0).toFixed(2)}%`, tone: 'text-orange-btn' },
                        { label: 'VOLTE MOS', val: Number(detail.features?.avg_volte_mos ?? 0).toFixed(2), tone: 'text-green' },
                        { label: 'RTT LATENCY', val: `${Number(detail.features?.avg_rtt_ms ?? 0).toFixed(0)} ms`, tone: 'text-[#111827]' },
                        { label: 'RRC SETUP', val: `${Number(detail.features?.rrc_setup_success_pct ?? 0).toFixed(1)}%`, tone: 'text-green' },
                        { label: 'HO SUCCESS', val: `${Number(detail.features?.ho_success_pct ?? 0).toFixed(1)}%`, tone: 'text-teal' },
                        { label: 'LTE DROP RATE', val: `${Number(detail.features?.lte_drop_rate_pct ?? 0).toFixed(2)}%`, tone: 'text-orange-btn' },
                        { label: '5G OFFLOAD', val: `${(Number(detail.features?.nr_5g_offload_ratio ?? 0) * 100).toFixed(1)}%`, tone: 'text-[#0369A1]' },
                        { label: 'NET SESSIONS', val: String(detail.features?.network_sessions_count ?? 0), tone: 'text-[#111827]' },
                        { label: 'SIM AGE', val: `${Number(detail.features?.sim_age_months ?? 0).toFixed(0)}m`, tone: 'text-[#111827]' },
                      ].map((m, i) => (
                        <div key={i} className="p-3 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5]">
                          <span className="text-[10px] font-bold uppercase text-[#374151] block truncate">{m.label}</span>
                          <span className={`text-base sm:text-lg font-bold font-heading mt-1 block ${m.tone}`}>
                            {m.val}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Subscriber Timeseries Chart */}
                    <div className="p-4 rounded-2xl bg-[#FFFFFF] border border-[#FFD7B5] space-y-2">
                      <div className="text-xs font-bold text-[#111827]">Recent Telemetry Timeline (`subscriber_timeseries`)</div>
                      {detail.timeseries.length === 0 ? (
                        <div className="py-8 text-center text-xs text-[#374151]">
                          No timeseries snapshots recorded yet.
                        </div>
                      ) : (
                        <div className="h-52 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={detail.timeseries} margin={{ top: 8, right: 12, left: -14, bottom: 2 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#FFE7D1" vertical={false} />
                              <XAxis dataKey="step_idx" tickFormatter={(v) => `T-${5 - Number(v)}`} tick={{ fontSize: 10.5, fill: '#111827', fontWeight: 600 }} axisLine={{ stroke: '#FFD7B5' }} tickLine={false} />
                              <YAxis tick={{ fontSize: 10.5, fill: '#111827', fontWeight: 600 }} axisLine={false} tickLine={false} />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: '#FFFFFF',
                                  border: '1px solid #FFD7B5',
                                  borderRadius: '14px',
                                  color: '#111827',
                                  fontSize: '12px',
                                }}
                              />
                              <Legend wrapperStyle={{ fontSize: '11px', color: '#111827' }} />
                              <Line type="monotone" dataKey="network_quality_idx" name="Net Quality" stroke="#0369A1" strokeWidth={2.5} dot={{ r: 3 }} />
                              <Line type="monotone" dataKey="app_engagement_min" name="App Min" stroke="#F97316" strokeWidth={2.5} dot={{ r: 3 }} />
                              <Line type="monotone" dataKey="retrans_pct" name="Retrans %" stroke="#DC2626" strokeWidth={2.5} dot={{ r: 3 }} />
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 3: APP USAGE (Pattern 5 Bar Chart + App Category Icon Row) */}
                {activeDetailTab === 'apps' && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="p-3.5 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] border-l-4 border-l-orange">
                        <span className="text-[10px] font-bold uppercase text-[#374151] block">App Time (min)</span>
                        <span className="text-lg font-bold font-heading text-[#111827]">
                          {Number(detail.features?.total_app_time_min ?? 0).toFixed(1)} min
                        </span>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] border-l-4 border-l-teal">
                        <span className="text-[10px] font-bold uppercase text-[#374151] block">Data Spend Est.</span>
                        <span className="text-lg font-bold font-heading text-[#111827]">
                          {formatKz(Number(detail.features?.total_app_spend_kz ?? 0))}
                        </span>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] border-l-4 border-l-green">
                        <span className="text-[10px] font-bold uppercase text-[#374151] block">Active Apps</span>
                        <span className="text-lg font-bold font-heading text-[#111827]">
                          {detail.features?.active_app_count ?? 0}
                        </span>
                      </div>
                      <div className="p-3.5 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] border-l-4 border-l-[#0369A1]">
                        <span className="text-[10px] font-bold uppercase text-[#374151] block">Dominant Category</span>
                        <span className="text-sm font-bold text-[#111827] capitalize mt-1 block truncate">
                          {detail.features?.dominant_app_category || 'none'}
                        </span>
                      </div>
                    </div>

                    {Number(detail.features?.total_app_time_min ?? 0) === 0 && (
                      <div className="p-3 rounded-2xl bg-yellow-soft border border-yellow/40 text-xs text-[#111827] flex items-center gap-2">
                        <Info className="w-4 h-4 text-[#8F5C14] shrink-0" />
                        <span>
                          Zero app-session minutes recorded for this subscriber yet (pending `app_usage_gen.py` run).
                        </span>
                      </div>
                    )}

                    {/* Category Bar Chart + Category Icon Row */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                      <div className="lg:col-span-7 p-4 rounded-2xl bg-[#FFFFFF] border border-[#FFD7B5] space-y-2">
                        <div className="text-xs font-bold text-[#111827]">Category Share (%)</div>
                        <div className="h-52 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={appCategories} layout="vertical" margin={{ top: 4, right: 18, left: 26, bottom: 4 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#FFE7D1" horizontal={false} />
                              <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10.5, fill: '#111827', fontWeight: 600 }} axisLine={{ stroke: '#FFD7B5' }} tickLine={false} />
                              <YAxis type="category" dataKey="name" width={92} tick={{ fontSize: 11, fill: '#111827', fontWeight: 600 }} axisLine={false} tickLine={false} />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: '#FFFFFF',
                                  border: '1px solid #FFD7B5',
                                  borderRadius: '14px',
                                  color: '#111827',
                                  fontSize: '12px',
                                }}
                              />
                              <Bar dataKey="pct" radius={[0, 8, 8, 0]}>
                                {appCategories.map((c, idx) => (
                                  <Cell key={idx} fill={c.color} />
                                ))}
                              </Bar>
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>

                      <div className="lg:col-span-5 p-4 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] space-y-3">
                        <div className="text-xs font-bold text-[#111827]">Category Breakdown Icons</div>
                        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-3 gap-2.5 text-center">
                          {appCategories.map((cat) => {
                            const Icon = cat.icon;
                            return (
                              <div key={cat.key} className="p-2.5 rounded-2xl bg-[#FFFFFF] border border-[#FFD7B5] flex flex-col items-center gap-1.5">
                                <span className={`w-9 h-9 rounded-xl border flex items-center justify-center ${cat.bg}`}>
                                  <Icon className="w-4 h-4" />
                                </span>
                                <span className="text-[10px] font-bold text-[#111827] truncate w-full">{cat.name}</span>
                                <span className="text-[11px] font-mono font-bold text-[#374151]">{cat.pct}%</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 4: DECISION HISTORY */}
                {activeDetailTab === 'decisions' && (
                  <div className="space-y-4">
                    {detail.model_output && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="p-4 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] space-y-2.5">
                          <div className="text-xs font-bold text-[#111827] flex items-center gap-1.5">
                            <Activity className="w-3.5 h-3.5 text-teal" />
                            <span>Self-Supervised Forecast</span>
                          </div>
                          <div className="flex items-baseline justify-between">
                            <span className="text-xs text-[#374151]">Early-Warning Score</span>
                            <span className="text-xl font-bold font-mono text-teal">
                              {detail.model_output.early_warning_score.toFixed(3)}
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-[11px] font-mono">
                            <div className="p-2 rounded-xl bg-[#FFFFFF] border border-[#FFD7B5] text-center">
                              <div className="text-[#374151]">Net Δ</div>
                              <div className="font-bold text-[#111827]">
                                {(detail.model_output.forecast_network_quality_delta * 100).toFixed(1)}%
                              </div>
                            </div>
                            <div className="p-2 rounded-xl bg-[#FFFFFF] border border-[#FFD7B5] text-center">
                              <div className="text-[#374151]">App Δ</div>
                              <div className="font-bold text-[#111827]">
                                {(detail.model_output.forecast_app_engagement_delta * 100).toFixed(1)}%
                              </div>
                            </div>
                            <div className="p-2 rounded-xl bg-[#FFFFFF] border border-[#FFD7B5] text-center">
                              <div className="text-[#374151]">Spend Δ</div>
                              <div className="font-bold text-[#111827]">
                                {(detail.model_output.forecast_spend_delta * 100).toFixed(1)}%
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="p-4 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] space-y-2">
                          <div className="flex items-center justify-between text-xs font-bold text-[#111827]">
                            <span>PPO RL Action Probabilities</span>
                            <span className="font-mono text-green">
                              {formatKz(detail.model_output.rl_credit_limit_kz)} &bull; {detail.model_output.rl_recommended_term_months}m
                            </span>
                          </div>
                          {detail.model_output.rl_action_probs && (
                            <div className="space-y-1.5 pt-1">
                              {Object.entries(detail.model_output.rl_action_probs).map(([act, p]) => (
                                <div key={act} className="flex items-center gap-2 text-[10px] font-mono text-[#111827]">
                                  <span className="w-24 truncate font-bold">{act}</span>
                                  <div className="flex-1 h-2 bg-[#FFE7D1] rounded-full overflow-hidden">
                                    <div className="h-full bg-orange rounded-full" style={{ width: `${Math.round(p * 100)}%` }} />
                                  </div>
                                  <span className="w-9 text-right font-bold">{(p * 100).toFixed(0)}%</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="p-4 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] space-y-2.5">
                      <div className="text-xs font-bold text-[#111827]">PostgreSQL `loan_decisions` History</div>
                      {detail.loan_decisions.length === 0 ? (
                        <div className="py-4 text-xs text-[#374151]">No loan decision records logged yet.</div>
                      ) : (
                        <div className="space-y-2">
                          {detail.loan_decisions.map((ld, idx) => (
                            <div key={idx} className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#FFFFFF] p-3 rounded-xl border border-[#FFD7B5]">
                              <span className="font-mono font-bold text-[#111827]">{ld.decision_id}</span>
                              <span className="font-semibold text-[#374151]">
                                {ld.rl_action_label} ({ld.decision_status})
                              </span>
                              <span className="font-mono font-bold text-[#111827]">{formatKz(ld.approved_limit_kz || 0)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
