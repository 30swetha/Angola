/**
 * Real PostgreSQL + FastAPI ML Service data layer.
 * Replaces all previously hardcoded demo customers with live queries to
 * /api/ml/* (proxied to FastAPI ml/main.py reading Postgres tables).
 */

import { AppRole } from '../types';
import { getAuthHeaders, notifyUnauthorized } from './authClient';

export interface AuthUser {
  user_id: string;
  username: string;
  full_name: string;
  role: AppRole;
  is_active: boolean;
  created_at?: string | null;
  updated_at?: string | null;
  last_login_at?: string | null;
}

export interface LoginResponse {
  success: boolean;
  access_token: string;
  token_type: string;
  user: AuthUser;
}

export interface AnomalyReason {
  feature: string;
  label: string;
  contribution_pct: number;
  z_score: number;
  recon_error: number;
  value: number;
}

export interface Layer2Status {
  app_usage_ready: boolean;
  app_tables_count: number;
  subscribers_with_app_signals: number;
  total_subscribers: number;
  is_collapsed: boolean;
  dominant_segment: string | null;
  dominant_share_pct: number;
  reason: string;
}

export interface StreamingStatus {
  last_event_at: string | null;
  last_event_table: string | null;
  seconds_since_last_event: number | null;
  idle_minutes?: number | null;
  is_stale?: boolean;
  is_streaming_active: boolean;
  process_running?: boolean;
  process_pid?: number | null;
  total_network_events: number;
  network_table_counts: Record<string, number>;
}

export interface DashboardData {
  success: boolean;
  total_subscribers: number;
  scored_subscribers: number;
  thin_file_subscribers: number;
  loan_decision_breakdown: Record<string, number>;
  decision_status_breakdown?: Record<string, number>;
  decision_status_counts: Record<string, number>;
  total_approved_limit_kz: number;
  anomaly_flag_count: number;
  high_anomaly_count: number;
  avg_anomaly_score: number;
  avg_early_warning_score: number;
  anomaly_histogram: { band: string; count: number }[];
  layer1_distribution: Record<string, number>;
  layer2_distribution: Record<string, number>;
  layer2_status?: Layer2Status;
  streaming: StreamingStatus;
  recent_decisions: Array<{
    decision_id: string;
    imsi_hash: string;
    msisdn_hash?: string;
    home_city?: string;
    device_make?: string;
    device_model?: string;
    layer1_segment: string;
    layer2_segment: string;
    anomaly_score: number;
    fraud_flag: boolean;
    early_warning_score: number;
    rl_action_label: string;
    approved_limit_kz: number;
    recommended_term_months: number;
    decision_status: string;
    decided_at: string;
  }>;
}

export interface SubscriberListItem {
  imsi_hash: string;
  msisdn_hash: string;
  true_segment?: string;
  charging_type: string;
  plan_5g: boolean;
  arpu_inr: number;
  tenure_months: number;
  device_make: string;
  device_model: string;
  home_city: string;
  roaming_flag: boolean;
  layer1_segment: string | null;
  layer1_probs: Record<string, number> | null;
  layer2_segment: string | null;
  layer2_probs: Record<string, number> | null;
  network_sessions_count: number | null;
  total_app_time_min: number | null;
  avg_throughput_dl_kbps: number | null;
  avg_volte_mos: number | null;
  topup_regularity: number | null;
  avg_monthly_topup_kz: number | null;
  anomaly_score: number | null;
  fraud_flag: boolean | null;
  early_warning_score: number | null;
  rl_action_label: string | null;
  rl_credit_limit_kz: number | null;
  rl_recommended_term_months: number | null;
  decision_status: string | null;
  thin_file_flag: boolean;
  scored_at: string | null;
}

export interface TimeseriesPoint {
  imsi_hash: string;
  step_idx: number;
  window_ts: string;
  topup_kz: number;
  network_quality_idx: number;
  app_engagement_min: number;
  app_spend_kz: number;
  retrans_pct: number;
}

export interface SubscriberDetailResponse {
  success: boolean;
  subscriber: Record<string, any>;
  features: Record<string, any> | null;
  model_output: {
    imsi_hash: string;
    layer1_segment: string;
    layer2_segment: string;
    anomaly_score: number;
    fraud_flag: boolean;
    if_score: number;
    ae_recon_error: number;
    anomaly_reasons: AnomalyReason[] | null;
    forecast_app_engagement_delta: number;
    forecast_network_quality_delta: number;
    forecast_spend_delta: number;
    early_warning_score: number;
    rl_action: number;
    rl_action_label: string;
    rl_credit_limit_kz: number;
    rl_recommended_term_months: number;
    rl_action_probs: Record<string, number> | null;
    rl_value_estimate: number;
    model_version: string;
    scored_at: string;
  } | null;
  loan_decisions: Array<Record<string, any>>;
  timeseries: TimeseriesPoint[];
  thin_file_flag: boolean;
  thin_file_reasons: string[];
}

export interface PipelineStageStatus {
  component: string;
  last_run_at: string | null;
  status: string;
  records_processed: number;
  details: Record<string, any> | null;
}

export interface FlowStatusResponse {
  success: boolean;
  generator: {
    is_running: boolean;
    process_running?: boolean;
    process_pid?: number | null;
    last_event_at: string | null;
    last_event_table: string | null;
    seconds_since_last_event: number | null;
    idle_minutes?: number | null;
    is_stale?: boolean;
    rate_mode: string;
    tick_interval_seconds: number;
    events_per_tick_scale: number;
    mirror_to_excel: boolean;
  };
  database: {
    engine: string;
    total_network_events: number;
    network_tables: Record<string, number>;
    reference_tables: Record<string, number>;
    ml_tables: Record<string, number>;
  };
  layer2_status?: Layer2Status;
  stages: {
    compute_features: PipelineStageStatus | null;
    layer1_segmentation: PipelineStageStatus | null;
    layer2_segmentation: PipelineStageStatus | null;
    anomaly_model: PipelineStageStatus | null;
    forecasting_model: PipelineStageStatus | null;
    rl_agent: PipelineStageStatus | null;
  };
}

export function normalizePhoneNumber(phone: string): string {
  return phone.replace(/\D/g, '');
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    ...getAuthHeaders(),
    ...((init?.headers as Record<string, string>) || {}),
  };
  const res = await fetch(url, { ...init, headers });
  if (!res.ok) {
    if (res.status === 401 && !url.includes('/auth/login')) {
      notifyUnauthorized();
    }
    const text = await res.text().catch(() => '');
    let parsedDetail = text;
    try {
      const jsonErr = JSON.parse(text);
      parsedDetail = jsonErr.detail || jsonErr.error || jsonErr.message || text;
    } catch {
      // keep raw text
    }
    throw new Error(parsedDetail || `Request ${url} failed (${res.status})`);
  }
  return res.json();
}

export async function loginWithCredentials(username: string, password: string): Promise<LoginResponse> {
  return fetchJson<LoginResponse>('/api/ml/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  const res = await fetchJson<{ success: boolean; user: AuthUser }>('/api/ml/auth/me');
  return res.user;
}

export async function fetchUsersList(): Promise<AuthUser[]> {
  const res = await fetchJson<{ success: boolean; items: AuthUser[] }>('/api/ml/users');
  return res.items || [];
}

export async function createUserAccount(payload: {
  username: string;
  full_name: string;
  password: string;
  role: AppRole;
}): Promise<AuthUser> {
  const res = await fetchJson<{ success: boolean; user: AuthUser }>('/api/ml/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.user;
}

export async function updateUserAccount(
  userId: string,
  payload: {
    full_name?: string;
    role?: AppRole;
    is_active?: boolean;
    password?: string;
  }
): Promise<AuthUser> {
  const res = await fetchJson<{ success: boolean; user: AuthUser }>(
    `/api/ml/users/${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return res.user;
}

export async function fetchDashboardData(): Promise<DashboardData> {
  return fetchJson<DashboardData>('/api/ml/dashboard');
}

export async function fetchSubscribers(params: {
  search?: string;
  layer1?: string;
  layer2?: string;
  decision?: string;
  decision_status?: string;
  min_anomaly?: number;
  max_anomaly?: number;
  thin_file_only?: boolean;
  limit?: number;
  offset?: number;
}): Promise<{ success: boolean; total: number; items: SubscriberListItem[] }> {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.layer1 && params.layer1 !== 'all') qs.set('layer1', params.layer1);
  if (params.layer2 && params.layer2 !== 'all') qs.set('layer2', params.layer2);
  if (params.decision && params.decision !== 'all') qs.set('decision', params.decision);
  if (params.decision_status && params.decision_status !== 'all') qs.set('decision_status', params.decision_status);
  if (params.min_anomaly !== undefined) qs.set('min_anomaly', String(params.min_anomaly));
  if (params.max_anomaly !== undefined) qs.set('max_anomaly', String(params.max_anomaly));
  if (params.thin_file_only) qs.set('thin_file_only', 'true');
  if (params.limit !== undefined) qs.set('limit', String(params.limit));
  if (params.offset !== undefined) qs.set('offset', String(params.offset));
  return fetchJson(`/api/ml/subscribers?${qs.toString()}`);
}

export async function fetchSubscriberDetail(imsiHash: string): Promise<SubscriberDetailResponse> {
  return fetchJson<SubscriberDetailResponse>(`/api/ml/subscribers/${encodeURIComponent(imsiHash)}/detail`);
}

export async function fetchFlowStatus(): Promise<FlowStatusResponse> {
  return fetchJson<FlowStatusResponse>('/api/ml/flow/status');
}

export async function lookupSubscribersInPostgres(query: string): Promise<any[]> {
  const qs = new URLSearchParams();
  if (query.trim()) qs.set('query', query.trim());
  const res = await fetchJson<{ success: boolean; items: any[] }>(`/api/ml/registries/lookup?${qs.toString()}`);
  return res.items || [];
}

export async function triggerPipelineRun(): Promise<any> {
  return fetchJson('/api/ml/pipeline/run', { method: 'POST' });
}

export async function startNetworkGenerator(): Promise<{
  success: boolean;
  running: boolean;
  already_running?: boolean;
  pid?: number | null;
}> {
  return fetchJson('/api/ml/generator/start', { method: 'POST' });
}

export async function stopNetworkGenerator(): Promise<{
  success: boolean;
  running: boolean;
  stopped?: boolean;
  pid?: number | null;
}> {
  return fetchJson('/api/ml/generator/stop', { method: 'POST' });
}

export async function fetchLoanDecisions(status: string = 'all', limit: number = 100): Promise<any[]> {
  const res = await fetchJson<{ success: boolean; items: any[] }>(
    `/api/ml/loan-decisions?status=${encodeURIComponent(status)}&limit=${limit}`
  );
  return res.items || [];
}
