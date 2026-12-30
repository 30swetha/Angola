import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FlowStatusResponse,
  fetchFlowStatus,
  triggerPipelineRun,
  startNetworkGenerator,
  stopNetworkGenerator,
} from '../lib/dataSources';
import { PageHeader } from '../components/PageHeader';
import { useAuth } from '../context/AuthContext';
import {
  PipelineFlowScene,
  StageIconStream,
  StageIconDatabase,
  StageIconFeatures,
  StageIconCohorts,
  StageIconUsage,
  StageIconAnomaly,
  StageIconForecast,
  StageIconPolicy,
} from '../components/Illustrations';
import {
  Activity,
  RefreshCw,
  CheckCircle2,
  Clock,
  Play,
  Pause,
  AlertTriangle,
} from 'lucide-react';

function fmtTime(iso: string | null | undefined): string {
  if (!iso) return 'Not run yet';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return String(iso);
  }
}

function fmtIdleDuration(secs: number | null | undefined): string {
  if (secs === null || secs === undefined) return 'over 30 minutes (no live events recorded)';
  if (secs < 60) return `${Math.round(secs)} seconds`;
  const mins = Math.round(secs / 60);
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'}`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${hrs}h ${rem}m`;
}

export const HowItWorks: React.FC = () => {
  const navigate = useNavigate();
  const { role } = useAuth();
  const [flow, setFlow] = useState<FlowStatusResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [runningPipeline, setRunningPipeline] = useState<boolean>(false);
  const [togglingGenerator, setTogglingGenerator] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadFlow = useCallback(async () => {
    try {
      const res = await fetchFlowStatus();
      setFlow(res);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Unable to fetch ML pipeline flow status');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFlow();
    const t = setInterval(loadFlow, 2500);
    return () => clearInterval(t);
  }, [loadFlow]);

  const handleToggleGenerator = async () => {
    if (togglingGenerator) return;
    setTogglingGenerator(true);
    setError(null);
    try {
      const currentlyActive = Boolean(flow?.generator.is_running || flow?.generator.process_running);
      if (currentlyActive) {
        await stopNetworkGenerator();
      } else {
        await startNetworkGenerator();
      }
      await loadFlow();
    } catch (err: any) {
      setError(err?.message || 'Failed to update network generator state');
    } finally {
      setTogglingGenerator(false);
    }
  };

  const handleRunPipeline = async () => {
    setRunningPipeline(true);
    try {
      await triggerPipelineRun();
      await loadFlow();
    } catch (err: any) {
      setError(err?.message || 'Failed to trigger ML pipeline');
    } finally {
      setRunningPipeline(false);
    }
  };

  const modelCards = flow
    ? [
        {
          key: 'layer1',
          title: 'Customer Cohorts',
          subtitle: 'Layer 1 segmentation • HDBSCAN + GMM over S1–S8 telecom & wallet habits',
          Emblem: StageIconCohorts,
          stage: flow.stages.layer1_segmentation,
        },
        {
          key: 'layer2',
          title: 'Digital Usage Profiles',
          subtitle: 'Layer 2 segmentation • HDBSCAN + GMM across network & app behavior',
          Emblem: StageIconUsage,
          stage: flow.stages.layer2_segmentation,
        },
        {
          key: 'anomaly',
          title: 'Risk & Fraud Detector',
          subtitle: 'Anomaly ensemble • Isolation Forest + bottleneck Autoencoder',
          Emblem: StageIconAnomaly,
          stage: flow.stages.anomaly_model,
        },
        {
          key: 'forecast',
          title: 'Trajectory Forecaster',
          subtitle: 'Early-warning predictor • Self-supervised trend + GMM delta scoring',
          Emblem: StageIconForecast,
          stage: flow.stages.forecasting_model,
        },
        {
          key: 'rl',
          title: 'Credit Limit Policy',
          subtitle: 'Decision agent • Clipped PPO actor-critic across 5 financing tiers',
          Emblem: StageIconPolicy,
          stage: flow.stages.rl_agent,
        },
      ]
    : [];

  return (
    <div className="space-y-6 w-full min-w-0 max-w-full pb-12 relative overflow-hidden">
      <PageHeader
        title="ML Pipeline Flow"
        helperText="Live status of streaming telemetry, PostgreSQL tables, feature aggregation, and trained models."
        icon={Activity}
        badgeText="Live Telemetry"
      />

      {/* Visual Architecture & Quick Controls */}
      <div className="card-warm p-5 bg-[#FFFFFF] flex flex-col lg:flex-row items-center justify-between gap-5">
        <PipelineFlowScene className="flex-1" />

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Live / Idle Indicator + Start/Pause Generator Control */}
          {flow && (
            <div className="flex items-center gap-2">
              <span
                className={`px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-2 border ${
                  flow.generator.is_running || flow.generator.process_running
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                <span className="relative flex h-2.5 w-2.5">
                  {(flow.generator.is_running || flow.generator.process_running) && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  )}
                  <span
                    className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                      flow.generator.is_running || flow.generator.process_running
                        ? 'bg-emerald-500'
                        : 'bg-slate-400'
                    }`}
                  />
                </span>
                <span>
                  {flow.generator.is_running || flow.generator.process_running ? 'Streaming Live' : 'Idle'}
                </span>
              </span>

              <button
                type="button"
                onClick={handleToggleGenerator}
                disabled={togglingGenerator}
                className={`text-xs py-2 px-3.5 rounded-xl font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 ${
                  flow.generator.is_running || flow.generator.process_running
                    ? 'bg-[#FFF8F3] border border-[#FFD7B5] text-[#111827] hover:bg-cream'
                    : 'bg-orange-btn hover:bg-orange-hover text-white shadow-xs'
                }`}
              >
                {flow.generator.is_running || flow.generator.process_running ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>{togglingGenerator ? 'Pausing...' : 'Pause Generator'}</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>{togglingGenerator ? 'Starting...' : 'Start Generator'}</span>
                  </>
                )}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={loadFlow}
            className="btn-outline text-xs py-2 px-3.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Telemetry</span>
          </button>
          {role === 'admin' && (
            <button
              type="button"
              onClick={handleRunPipeline}
              disabled={runningPipeline}
              className="btn-primary text-xs py-2 px-4 disabled:opacity-50"
            >
              <Play className={`w-3.5 h-3.5 ${runningPipeline ? 'animate-spin' : ''}`} />
              <span>{runningPipeline ? 'Running Pipeline...' : 'Re-run Features & Models'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('/approver/dashboard')}
            className="btn-outline text-xs py-2 px-3.5"
          >
            Dashboard
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-soft border border-red/25 text-red text-xs flex items-center gap-2.5">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !flow && (
        <div className="card-warm p-10 bg-[#FFFFFF] text-center text-xs text-[#374151]">
          Querying live pipeline status from PostgreSQL...
        </div>
      )}

      {flow && (flow.generator.is_stale || (!(flow.generator.is_running || flow.generator.process_running) && (flow.generator.seconds_since_last_event === null || flow.generator.seconds_since_last_event > 1800))) && (
        <div className="p-4 rounded-2xl bg-[#FFF6EB] border-2 border-[#E9A964] text-[#5C340A] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-orange-btn shrink-0 mt-0.5" />
            <div className="text-xs leading-relaxed">
              <strong className="font-bold text-[#111827]">
                Stale Data Warning — Generator Idle ({fmtIdleDuration(flow.generator.seconds_since_last_event)})
              </strong>
              <p className="mt-0.5 text-[#4B5563]">
                The network event generator has been idle for more than 30 minutes. Displayed table counts, pipeline metrics, and scores may be outdated until streaming resumes.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleToggleGenerator}
            disabled={togglingGenerator}
            className="px-4 py-2 rounded-xl bg-orange-btn hover:bg-orange-hover text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{togglingGenerator ? 'Starting...' : 'Start Streaming Now'}</span>
          </button>
        </div>
      )}

      {flow && (
        <div className="space-y-6">
          {/* Stage 1 & Stage 3 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Stage 1: Network Generator */}
            <div className="card-warm p-6 bg-[#FFFFFF] relative overflow-hidden space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <StageIconStream />
                  <div>
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-btn">
                      Stage 1
                    </span>
                    <h2 className="text-base sm:text-lg font-bold text-[#111827] leading-tight">
                      Network Generator
                    </h2>
                    <p className="text-xs text-[#374151] font-mono mt-0.5">
                      network_gen.py &bull; Continuous live event stream
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 border ${
                      flow.generator.is_running || flow.generator.process_running
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    <span className="relative flex h-2 w-2">
                      {(flow.generator.is_running || flow.generator.process_running) && (
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      )}
                      <span
                        className={`relative inline-flex rounded-full h-2 w-2 ${
                          flow.generator.is_running || flow.generator.process_running
                            ? 'bg-emerald-500'
                            : 'bg-slate-400'
                        }`}
                      />
                    </span>
                    {flow.generator.is_running || flow.generator.process_running ? 'Streaming' : 'Idle'}
                  </span>

                  <button
                    type="button"
                    onClick={handleToggleGenerator}
                    disabled={togglingGenerator}
                    className={`px-3 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer border ${
                      flow.generator.is_running || flow.generator.process_running
                        ? 'bg-[#FFF8F3] border-[#FFD7B5] text-[#111827] hover:bg-cream'
                        : 'bg-orange-btn border-orange-btn text-white hover:bg-orange-hover'
                    }`}
                  >
                    {flow.generator.is_running || flow.generator.process_running ? (
                      <>
                        <Pause className="w-3 h-3" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3" />
                        <span>Start</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-3 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5]">
                  <span className="text-[10px] text-[#374151] font-semibold block">Rate Mode</span>
                  <strong className="font-mono text-[#111827]">{flow.generator.rate_mode}</strong>
                </div>
                <div className="p-3 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5]">
                  <span className="text-[10px] text-[#374151] font-semibold block">Tick Interval</span>
                  <strong className="font-mono text-[#111827]">{flow.generator.tick_interval_seconds}s</strong>
                </div>
                <div className="p-3 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5]">
                  <span className="text-[10px] text-[#374151] font-semibold block">Tick Scale</span>
                  <strong className="font-mono text-[#111827]">{flow.generator.events_per_tick_scale}x</strong>
                </div>
                <div className="p-3 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5]">
                  <span className="text-[10px] text-[#374151] font-semibold block">Excel Mirror</span>
                  <strong className="font-mono text-[#111827]">{flow.generator.mirror_to_excel ? 'ON' : 'OFF'}</strong>
                </div>
              </div>

              <div className="text-xs text-[#374151] flex items-center gap-1.5 pt-1">
                <Clock className="w-3.5 h-3.5 text-orange-btn" />
                <span>
                  Last event: <strong className="font-mono text-[#111827]">{fmtTime(flow.generator.last_event_at)}</strong>
                  {flow.generator.last_event_table && ` (${flow.generator.last_event_table})`}
                </span>
              </div>
            </div>

            {/* Stage 3: Feature Computation */}
            <div className="card-warm p-6 bg-[#FFFFFF] relative overflow-hidden space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <StageIconFeatures />
                  <div>
                    <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-teal">
                      Stage 3
                    </span>
                    <h2 className="text-base sm:text-lg font-bold text-[#111827] leading-tight">
                      Feature Computation
                    </h2>
                    <p className="text-xs text-[#374151] font-mono mt-0.5">
                      compute_features.py &bull; Subscriber rollups &amp; timeseries
                    </p>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-[11px] font-bold shrink-0 border ${
                    flow.stages.compute_features
                      ? 'bg-green-soft text-green border-green/25'
                      : 'bg-[#FFF8F3] text-[#374151] border-[#FFD7B5]'
                  }`}
                >
                  {flow.stages.compute_features ? flow.stages.compute_features.status : 'Pending'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5]">
                  <span className="text-[10px] text-[#374151] font-semibold block">Subscribers Aggregated</span>
                  <strong className="text-xl font-bold font-heading text-[#111827]">
                    {(flow.stages.compute_features?.records_processed ?? flow.database.ml_tables.subscriber_features ?? 0).toLocaleString()}
                  </strong>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5]">
                  <span className="text-[10px] text-[#374151] font-semibold block">Timeseries Rows</span>
                  <strong className="text-xl font-bold font-heading text-[#111827]">
                    {(flow.database.ml_tables.subscriber_timeseries ?? 0).toLocaleString()}
                  </strong>
                </div>
              </div>

              <div className="text-xs text-[#374151] flex items-center gap-1.5 pt-1">
                <Clock className="w-3.5 h-3.5 text-teal" />
                <span>
                  Last run: <strong className="font-mono text-[#111827]">{fmtTime(flow.stages.compute_features?.last_run_at)}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Stage 2: PostgreSQL Live Store */}
          <div className="card-warm p-6 bg-[#FFFFFF] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <StageIconDatabase />
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-orange-btn">
                    Stage 2
                  </span>
                  <h2 className="text-base sm:text-lg font-bold text-[#111827] leading-tight">
                    PostgreSQL Live Store
                  </h2>
                  <p className="text-xs text-[#374151] font-mono mt-0.5">
                    11 network xDR/KPI tables &bull; reference &amp; ML schemas
                  </p>
                </div>
              </div>
              <span className="badge-warm text-xs font-mono px-3.5 py-1">
                {flow.database.total_network_events.toLocaleString()} network xDR/KPI rows
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
              {Object.entries(flow.database.network_tables).map(([tbl, cnt]) => (
                <div key={tbl} className="p-3 rounded-2xl bg-[#FFF8F3] border border-[#FFD7B5]">
                  <div className="text-[10px] font-mono text-[#374151] truncate font-semibold" title={tbl}>
                    {tbl}
                  </div>
                  <div className="text-base font-bold font-heading text-[#111827] mt-0.5">{cnt.toLocaleString()}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 pt-2 border-t border-[#FFE7D1]">
              {Object.entries(flow.database.reference_tables).map(([tbl, cnt]) => (
                <div key={tbl} className="p-2.5 rounded-xl bg-[#FFF8F3] border border-[#FFD7B5] flex items-center justify-between text-[11px]">
                  <span className="font-mono text-[#374151] truncate">{tbl}</span>
                  <strong className="font-mono text-[#111827] ml-1">{cnt}</strong>
                </div>
              ))}
              {Object.entries(flow.database.ml_tables).map(([tbl, cnt]) => (
                <div key={tbl} className="p-2.5 rounded-xl bg-teal-soft border border-teal/25 flex items-center justify-between text-[11px]">
                  <span className="font-mono text-teal truncate font-semibold">{tbl}</span>
                  <strong className="font-mono text-[#111827] ml-1">{cnt}</strong>
                </div>
              ))}
            </div>
          </div>

          {/* Stage 4: Plain-English Trained Model Cards */}
          <div className="space-y-3">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#111827]">Stage 4 — Scoring &amp; Decision Models</h2>
              <p className="text-xs text-[#374151]">Live health, scoring volume, and model architecture telemetry.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
              {modelCards.map((mc) => {
                const Emblem = mc.Emblem;
                const st = mc.stage;
                const l2Degraded =
                  mc.key === 'layer2' &&
                  flow.layer2_status &&
                  (!flow.layer2_status.app_usage_ready || flow.layer2_status.is_collapsed);

                return (
                  <div key={mc.key} className="card-warm p-5 bg-[#FFFFFF] flex flex-col justify-between space-y-3.5 relative overflow-hidden">
                    <Emblem />
                    <div>
                      <h3 className="text-sm font-bold text-[#111827] leading-snug">{mc.title}</h3>
                      <p className="text-[11px] text-[#374151] mt-1 leading-relaxed">{mc.subtitle}</p>
                      {l2Degraded && flow.layer2_status && (
                        <p className="text-[10px] text-[#8F5C14] bg-yellow-soft border border-yellow/40 rounded-xl p-2 mt-2 leading-snug font-medium">
                          {flow.layer2_status.reason}
                        </p>
                      )}
                    </div>
                    <div className="pt-2.5 border-t border-[#FFE7D1] space-y-1.5 text-[11px]">
                      <div className="flex items-center justify-between">
                        <span className="text-[#374151] font-semibold">Status</span>
                        {l2Degraded ? (
                          <span className="font-bold flex items-center gap-1 text-[#8F5C14]">
                            <AlertTriangle className="w-3 h-3" />
                            Pending App Data
                          </span>
                        ) : (
                          <span className={`font-bold flex items-center gap-1 ${st ? 'text-green' : 'text-[#4B5563]'}`}>
                            {st && <CheckCircle2 className="w-3 h-3" />}
                            {st ? st.status : 'Not trained'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#374151] font-semibold">Scored</span>
                        <strong className="font-mono text-[#111827]">{st?.records_processed ?? 0}</strong>
                      </div>
                      <div className="text-[10px] font-mono text-[#374151] truncate" title={st?.last_run_at || ''}>
                        {fmtTime(st?.last_run_at)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
