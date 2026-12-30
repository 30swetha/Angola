import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { ScoreGauge } from '../components/ScoreGauge';
import { FetchProgressSequence, FetchStepItem } from '../components/FetchProgressSequence';
import { formatKz } from '../lib/money';
import { useAuth } from '../context/AuthContext';
import {
  lookupSubscribersInPostgres,
  fetchSubscriberDetail,
  SubscriberDetailResponse,
} from '../lib/dataSources';
import {
  Search,
  Sparkles,
  Database,
  ArrowRight,
  AlertTriangle,
  ShieldAlert,
  Layers,
  Activity,
} from 'lucide-react';

type SearchByMode = 'all' | 'msisdn' | 'imsi' | 'city' | 'device';

const SEARCH_MODES: Array<{ id: SearchByMode; label: string; placeholder: string }> = [
  { id: 'all', label: 'Any Field', placeholder: 'Enter MSISDN hash, IMSI hash, city (e.g. Luanda), or device...' },
  { id: 'msisdn', label: 'MSISDN Hash', placeholder: 'Enter subscriber MSISDN hash...' },
  { id: 'imsi', label: 'IMSI Hash', placeholder: 'Enter subscriber IMSI hash...' },
  { id: 'city', label: 'City / Province', placeholder: 'e.g. Luanda, Benguela, Huambo...' },
  { id: 'device', label: 'Device Model', placeholder: 'e.g. Samsung, Xiaomi, Apple...' },
];

export const InstantCreditCheck: React.FC = () => {
  const navigate = useNavigate();
  const { role } = useAuth();
  const [searchBy, setSearchBy] = useState<SearchByMode>('all');
  const [searchInput, setSearchInput] = useState<string>('');
  const [isQuerying, setIsQuerying] = useState<boolean>(true);
  const [fetchStepIdx, setFetchStepIdx] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [matches, setMatches] = useState<any[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<any | null>(null);
  const [detail, setDetail] = useState<SubscriberDetailResponse | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadMatches = useCallback(async (query: string) => {
    if (tickRef.current) clearInterval(tickRef.current);
    setIsQuerying(true);
    setFetchStepIdx(1);
    setError(null);

    let step = 1;
    tickRef.current = setInterval(() => {
      step = Math.min(5, step + 1);
      setFetchStepIdx(step);
    }, 110);

    try {
      const items = await lookupSubscribersInPostgres(query);
      setMatches(items);
      if (items.length > 0) {
        const top = items[0];
        setSelectedRecord(top);
        const full = await fetchSubscriberDetail(top.imsi_hash).catch(() => null);
        setDetail(full);
      } else {
        setSelectedRecord(null);
        setDetail(null);
      }
      setFetchStepIdx(6);
    } catch (e: any) {
      setError(e?.message || 'Unable to query PostgreSQL ML registry');
      setMatches([]);
      setSelectedRecord(null);
      setDetail(null);
    } finally {
      if (tickRef.current) {
        clearInterval(tickRef.current);
        tickRef.current = null;
      }
      setIsQuerying(false);
    }
  }, []);

  useEffect(() => {
    loadMatches('');
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
    };
  }, [loadMatches]);

  const handleSelectCandidate = async (item: any) => {
    setIsQuerying(true);
    setFetchStepIdx(2);
    setSelectedRecord(item);
    setSearchInput(
      searchBy === 'imsi'
        ? item.imsi_hash
        : searchBy === 'city'
        ? item.home_city || ''
        : searchBy === 'device'
        ? item.device_model || ''
        : item.msisdn_hash || item.imsi_hash
    );
    try {
      const full = await fetchSubscriberDetail(item.imsi_hash);
      setDetail(full);
    } catch {
      setDetail(null);
    } finally {
      setFetchStepIdx(6);
      setIsQuerying(false);
    }
  };

  const activeModeMeta = SEARCH_MODES.find((m) => m.id === searchBy) || SEARCH_MODES[0];

  const baseSteps: Array<{ label: string; found: boolean; detail: string }> = selectedRecord
    ? [
        {
          label: 'Subscriber profile (ref_subscriber)',
          found: Boolean(selectedRecord.imsi_hash),
          detail: selectedRecord.home_city ? `${selectedRecord.home_city} • ${selectedRecord.tenure_months ?? 0}m tenure` : 'Matched',
        },
        {
          label: 'Telecom & network KPIs (subscriber_features)',
          found: selectedRecord.network_sessions_count !== null && selectedRecord.network_sessions_count !== undefined,
          detail:
            selectedRecord.network_sessions_count !== null && selectedRecord.network_sessions_count !== undefined
              ? `${selectedRecord.network_sessions_count} sessions • ${Number(selectedRecord.avg_throughput_dl_kbps ?? 0).toFixed(0)} kbps`
              : 'Not computed yet',
        },
        {
          label: 'Dual-layer HDBSCAN + GMM segmentation',
          found: Boolean(selectedRecord.layer1_segment),
          detail: selectedRecord.layer1_segment
            ? `L1: ${selectedRecord.layer1_segment} • L2: ${selectedRecord.layer2_segment || '—'}`
            : 'Pending model',
        },
        {
          label: 'Anomaly detection (Autoencoder + Isolation Forest)',
          found: selectedRecord.anomaly_score !== null && selectedRecord.anomaly_score !== undefined,
          detail:
            selectedRecord.anomaly_score !== null && selectedRecord.anomaly_score !== undefined
              ? `Anomaly risk ${Number(selectedRecord.anomaly_score).toFixed(3)}`
              : 'Pending score',
        },
        {
          label: 'Trajectory forecast (early-warning deltas)',
          found: selectedRecord.early_warning_score !== null && selectedRecord.early_warning_score !== undefined,
          detail:
            selectedRecord.early_warning_score !== null && selectedRecord.early_warning_score !== undefined
              ? `Early warning ${Number(selectedRecord.early_warning_score).toFixed(3)}`
              : 'Pending score',
        },
        {
          label: 'PPO reinforcement learning decision (loan_decisions)',
          found: Boolean(selectedRecord.rl_action_label),
          detail: `${selectedRecord.rl_action_label || 'Pending RL'} • ${formatKz(Number(selectedRecord.rl_credit_limit_kz ?? 0))}`,
        },
      ]
    : [
        { label: 'Subscriber profile (ref_subscriber)', found: false, detail: 'Waiting for match' },
        { label: 'Telecom & network KPIs (subscriber_features)', found: false, detail: 'Waiting for match' },
        { label: 'Dual-layer HDBSCAN + GMM segmentation', found: false, detail: 'Waiting for match' },
        { label: 'Anomaly detection (Autoencoder + Isolation Forest)', found: false, detail: 'Waiting for match' },
        { label: 'Trajectory forecast (early-warning deltas)', found: false, detail: 'Waiting for match' },
        { label: 'PPO reinforcement learning decision (loan_decisions)', found: false, detail: 'Waiting for match' },
      ];

  const fetchSteps: FetchStepItem[] = baseSteps.map((st, idx) => {
    if (isQuerying) {
      if (idx < fetchStepIdx) return { label: st.label, status: 'done', detail: st.detail };
      if (idx === fetchStepIdx) return { label: st.label, status: 'loading' };
      return { label: st.label, status: 'pending' };
    }
    return {
      label: st.label,
      status: st.found ? 'done' : 'missing',
      detail: st.detail,
    };
  });

  const progressPct = isQuerying ? Math.min(92, Math.round(((fetchStepIdx + 1) / 6) * 100)) : selectedRecord ? 100 : 0;

  const modelOut = detail?.model_output;
  const anomalyScore =
    modelOut?.anomaly_score ??
    (selectedRecord?.anomaly_score !== null && selectedRecord?.anomaly_score !== undefined
      ? Number(selectedRecord.anomaly_score)
      : 0);
  const fraudFlag = Boolean(modelOut?.fraud_flag ?? selectedRecord?.fraud_flag);
  const rlLabel = modelOut?.rl_action_label ?? selectedRecord?.rl_action_label ?? 'PENDING';
  const rlLimit = Number(modelOut?.rl_credit_limit_kz ?? selectedRecord?.rl_credit_limit_kz ?? 0);
  const rlTerm = Number(modelOut?.rl_recommended_term_months ?? selectedRecord?.rl_recommended_term_months ?? 0);
  const ewScore = Number(modelOut?.early_warning_score ?? selectedRecord?.early_warning_score ?? 0);
  const anomalyReasons = modelOut?.anomaly_reasons || selectedRecord?.anomaly_reasons || [];

  return (
    <div className="space-y-5 w-full min-w-0 max-w-full pb-10">
      <PageHeader
        title="Instant ML Lookup"
        helperText="Live PostgreSQL subscriber lookup across features, dual segments, anomaly & RL outputs."
        icon={Sparkles}
        badgeText="PostgreSQL + FastAPI ML"
      />

      {/* Pattern 1: Segmented Search Tabs + Prominent Search Bar + One-Line Result Message */}
      <div className="card-warm p-6 sm:p-7 bg-[#FFFFFF] space-y-4">
        <div className="space-y-2.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#374151] block">
            Search By
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {SEARCH_MODES.map((m) => {
              const active = searchBy === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSearchBy(m.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold font-heading transition-all cursor-pointer ${
                    active
                      ? 'bg-orange text-white shadow-xs border border-orange-btn'
                      : 'bg-[#FFFFFF] text-[#111827] border border-[#FFD7B5] hover:bg-orange-soft hover:border-orange-border'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadMatches(searchInput);
          }}
          className="flex flex-col sm:flex-row sm:items-center gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#374151] absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={activeModeMeta.placeholder}
              className="w-full h-12 pl-11 pr-4 bg-[#FFFFFF] border border-[#FFD7B5] rounded-2xl text-sm font-mono font-semibold text-[#111827] focus:outline-none focus:border-orange focus:ring-2 focus:ring-orange/20 transition-all"
            />
          </div>

          <button
            type="submit"
            disabled={isQuerying}
            className="btn-orange h-12 px-8 rounded-2xl text-sm font-heading shrink-0 disabled:opacity-60"
          >
            {isQuerying ? 'Searching...' : 'Search'}
          </button>
        </form>

        {/* One-line match / status message below input */}
        <div className="text-xs sm:text-sm font-medium text-[#374151] pt-0.5">
          {isQuerying
            ? 'Querying PostgreSQL subscriber registry, dual segmentation, anomaly & PPO outputs...'
            : selectedRecord
            ? `Match found — displaying PostgreSQL ML intelligence for ${(selectedRecord.msisdn_hash || selectedRecord.imsi_hash).slice(0, 14)} (${selectedRecord.home_city || 'Angola'} • ${selectedRecord.device_make} ${selectedRecord.device_model}).`
            : 'No matching subscriber found — try clearing or switching the Search By field.'}
        </div>

        {/* Quick Picks from Real Postgres Results */}
        {matches.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#FFE7D1]">
            <span className="text-[11px] font-bold text-[#374151] uppercase tracking-wider">
              Quick Picks ({matches.length}):
            </span>
            {matches.slice(0, 6).map((sub) => {
              const active = selectedRecord?.imsi_hash === sub.imsi_hash;
              return (
                <button
                  key={sub.imsi_hash}
                  type="button"
                  onClick={() => handleSelectCandidate(sub)}
                  className={`px-3 py-1 rounded-xl text-xs font-mono transition-all border cursor-pointer ${
                    active
                      ? 'bg-orange-soft text-orange-900 border-orange font-bold'
                      : 'bg-[#FFF8F3] hover:bg-orange-soft/70 text-[#111827] border-[#FFD7B5]'
                  }`}
                >
                  {(sub.msisdn_hash || sub.imsi_hash).slice(0, 10)} &bull; {sub.layer1_segment || '—'} &bull;{' '}
                  {sub.home_city || 'Angola'}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Error / Empty States */}
      {error && (
        <div className="bg-red-soft border border-red/25 text-red rounded-2xl p-4 text-sm flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!isQuerying && !error && !selectedRecord && (
        <div className="card-warm bg-[#FFFFFF] p-10 text-center space-y-2">
          <Database className="w-8 h-8 text-orange mx-auto opacity-75" />
          <p className="text-sm font-bold text-[#111827]">No matching subscribers found in PostgreSQL</p>
          <p className="text-xs text-[#374151]">
            Ensure `ref_subscriber` is seeded and try clearing the search filter.
          </p>
        </div>
      )}

      {/* Pattern 2: Vertical Fetch/Lookup Progress Sequence */}
      {(isQuerying || selectedRecord) && (
        <FetchProgressSequence
          title={isQuerying ? 'Fetching subscriber details...' : 'PostgreSQL & ML Pipeline Verified'}
          subtitle={
            selectedRecord
              ? `Retrieving subscriber registry, network KPIs, dual segments & RL policy for ${(selectedRecord.msisdn_hash || selectedRecord.imsi_hash).slice(0, 16)}`
              : 'Querying Unitel Angola subscriber tables and trained ML artifacts...'
          }
          progressPct={progressPct}
          isRunning={isQuerying}
          steps={fetchSteps}
        />
      )}

      {/* Results Section */}
      {selectedRecord && !isQuerying && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-start animate-page-enter">
          {/* Card 1: ML Anomaly Score & Identity */}
          <div className="card-warm p-6 bg-[#FFFFFF] border-l-4 border-l-orange flex flex-col items-center text-center space-y-4">
            <div className="w-full text-left border-b border-[#FFE7D1] pb-3">
              <span className="text-[10px] font-bold text-orange-btn uppercase tracking-wider block">
                PostgreSQL Subscriber Record
              </span>
              <h3 className="text-sm font-bold font-mono text-[#111827] truncate mt-0.5">
                {selectedRecord.msisdn_hash || selectedRecord.imsi_hash}
              </h3>
              <div className="flex items-center justify-between text-xs text-[#374151] mt-1">
                <span>
                  {selectedRecord.home_city || 'Angola'} &bull; {selectedRecord.device_make} {selectedRecord.device_model}
                </span>
                <span className="font-bold text-orange-900 bg-orange-soft px-2.5 py-0.5 rounded-full font-mono">
                  {selectedRecord.layer1_segment || 'Unsegmented'}
                </span>
              </div>
            </div>

            <ScoreGauge score={anomalyScore} fraudFlag={fraudFlag} size={200} />

            {detail?.thin_file_flag && (
              <div className="w-full p-3 rounded-2xl bg-yellow-soft border border-yellow/40 text-[#111827] text-xs text-left flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-[#8F5C14] shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold block">Thin-File / Low-Confidence</span>
                  <span className="text-[11px] text-[#374151]">{detail.thin_file_reasons.join('; ')}</span>
                </div>
              </div>
            )}

            <div className="w-full pt-3 border-t border-[#FFE7D1] flex items-center justify-between text-xs">
              <span className="text-[#374151] flex items-center gap-1.5 font-semibold">
                <Layers className="w-3.5 h-3.5 text-orange-btn" /> Layer 2 Pattern:
              </span>
              <span className="font-bold text-[#111827] bg-orange-soft px-2.5 py-0.5 rounded-full border border-orange-border font-mono">
                {selectedRecord.layer2_segment || 'pending'}
              </span>
            </div>
          </div>

          {/* Card 2: PPO RL Decision & Network Telemetry */}
          <div className="card-warm p-6 bg-[#FFFFFF] border-l-4 border-l-teal space-y-4">
            <div className="p-4 bg-[#FFF8F3] rounded-2xl border border-[#FFD7B5]">
              <span className="text-[10px] uppercase font-bold text-orange-800 tracking-wider block">
                RL Agent Recommendation ({rlLabel})
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl font-bold font-mono text-[#111827]">{formatKz(rlLimit)}</span>
                {rlTerm > 0 && (
                  <span className="text-xs font-semibold text-[#374151]">{rlTerm}m EMI</span>
                )}
              </div>
              <span className="text-xs text-[#374151] block mt-1">
                Status: {selectedRecord.decision_status || 'PENDING'} &bull; Early Warning: {ewScore.toFixed(3)}
              </span>
            </div>

            <div className="space-y-2.5 text-xs">
              <span className="text-xs font-bold text-[#111827] uppercase tracking-wider flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-teal" /> Live Network &amp; Telecom Features
              </span>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] border-l-4 border-l-teal">
                  <span className="text-[10px] text-[#374151] font-semibold block">DL Throughput</span>
                  <span className="font-mono font-bold text-sm text-[#111827]">
                    {Number(selectedRecord.avg_throughput_dl_kbps ?? 0).toFixed(0)} kbps
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] border-l-4 border-l-orange">
                  <span className="text-[10px] text-[#374151] font-semibold block">Retransmission</span>
                  <span className="font-mono font-bold text-sm text-[#111827]">
                    {Number(selectedRecord.avg_retrans_pct ?? 0).toFixed(2)}%
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] border-l-4 border-l-green">
                  <span className="text-[10px] text-[#374151] font-semibold block">VoLTE MOS</span>
                  <span className="font-mono font-bold text-sm text-[#111827]">
                    {Number(selectedRecord.avg_volte_mos ?? 0).toFixed(2)}
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] border-l-4 border-l-[#0369A1]">
                  <span className="text-[10px] text-[#374151] font-semibold block">Topup Regularity</span>
                  <span className="font-mono font-bold text-sm text-[#111827]">
                    {(Number(selectedRecord.topup_regularity ?? 0) * 100).toFixed(0)}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Card 3: Autoencoder Explainability & Portfolio Link */}
          <div className="card-warm p-6 bg-[#FFFFFF] border-l-4 border-l-[#0369A1] space-y-4">
            <div>
              <span className="text-xs font-bold text-[#111827] uppercase tracking-wider flex items-center gap-1.5 mb-2.5">
                <ShieldAlert className="w-3.5 h-3.5 text-orange-btn" /> Top Anomaly Contributors
              </span>
              {Array.isArray(anomalyReasons) && anomalyReasons.length > 0 ? (
                <div className="space-y-2">
                  {anomalyReasons.slice(0, 4).map((r: any, idx: number) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2.5 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5] text-xs"
                    >
                      <div className="min-w-0 pr-2">
                        <span className="font-bold text-[#111827] block truncate">{r.label || r.feature}</span>
                        <span className="text-[10px] font-mono text-[#374151]">
                          val={typeof r.value === 'number' ? r.value.toFixed(2) : r.value} ({r.direction})
                        </span>
                      </div>
                      <span className="font-mono font-bold text-orange-btn shrink-0">
                        {Number(r.contribution_pct ?? 0).toFixed(0)}%
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#374151] bg-[#FFF8F3] p-3.5 rounded-2xl border border-[#FFD7B5]">
                  No anomaly attribution vector computed yet for this subscriber.
                </p>
              )}
            </div>

            {role === 'front_desk' ? (
              <button
                onClick={() => navigate('/front-desk/apply')}
                className="btn-orange w-full py-3 text-xs font-heading"
              >
                <span>Start Equipment Application</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={() => navigate(`/approver/portfolio?imsi=${encodeURIComponent(selectedRecord.imsi_hash)}`)}
                className="btn-orange w-full py-3 text-xs font-heading"
              >
                <span>Open in Customer Portfolio</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
