-- Extended PostgreSQL DDL for computed subscriber features, dual segmentation,
-- time-series snapshots, ML/RL model outputs, and loan state.

CREATE TABLE IF NOT EXISTS subscriber_features (
  imsi_hash char(64) PRIMARY KEY,
  msisdn_hash char(64),
  -- Existing telecom / wallet behavioral features
  sim_age_months integer,
  topup_regularity double precision,
  avg_monthly_topup_kz double precision,
  spend_stability double precision,
  airtime_loans_repaid_ratio double precision,
  wallet_level integer,
  silence_gap_days double precision,
  spend_trend_30d double precision,
  microcredit_stacking_count integer,
  -- New network-quality features
  avg_throughput_dl_kbps double precision,
  avg_retrans_pct double precision,
  avg_rtt_ms double precision,
  avg_volte_mos double precision,
  rrc_setup_success_pct double precision,
  ho_success_pct double precision,
  lte_drop_rate_pct double precision,
  nr_5g_offload_ratio double precision,
  network_sessions_count integer,
  -- New app-usage & catalog anomaly features
  cat_share_shopping double precision,
  cat_share_finance double precision,
  cat_share_entertainment double precision,
  cat_share_news double precision,
  cat_share_social double precision,
  cat_share_gaming double precision,
  cat_share_healthcare double precision,
  total_app_time_min double precision,
  total_app_spend_kz double precision,
  dominant_app_category text,
  cross_app_engagement_breadth double precision,
  active_app_count integer,
  concurrent_streams_diff_locations_cnt integer,
  impossible_travel_flag_cnt integer,
  geo_ip_vs_sim_mismatch_cnt integer,
  device_change_after_sim_swap_cnt integer,
  vpn_proxy_detected_cnt integer,
  bot_activity_flag_cnt integer,
  app_anomaly_score_mean double precision,
  -- Dual segmentation outputs (Layer 1 & Layer 2)
  layer1_segment text,
  layer1_probs jsonb,
  layer2_segment text,
  layer2_probs jsonb,
  updated_at timestamptz
);

CREATE TABLE IF NOT EXISTS subscriber_timeseries (
  imsi_hash char(64),
  step_idx integer,
  window_ts timestamptz,
  topup_kz double precision,
  network_quality_idx double precision,
  app_engagement_min double precision,
  app_spend_kz double precision,
  retrans_pct double precision,
  PRIMARY KEY (imsi_hash, step_idx)
);

CREATE TABLE IF NOT EXISTS model_outputs (
  imsi_hash char(64) PRIMARY KEY,
  layer1_segment text,
  layer2_segment text,
  anomaly_score double precision,
  fraud_flag boolean,
  if_score double precision,
  ae_recon_error double precision,
  anomaly_reasons jsonb,
  forecast_app_engagement_delta double precision,
  forecast_network_quality_delta double precision,
  forecast_spend_delta double precision,
  early_warning_score double precision,
  rl_action integer,
  rl_action_label text,
  rl_credit_limit_kz double precision,
  rl_recommended_term_months integer,
  rl_action_probs jsonb,
  rl_value_estimate double precision,
  model_version text,
  scored_at timestamptz
);

CREATE TABLE IF NOT EXISTS pipeline_runs (
  component text PRIMARY KEY,
  last_run_at timestamptz,
  status text,
  records_processed integer,
  details jsonb
);

CREATE TABLE IF NOT EXISTS loan_decisions (
  decision_id text PRIMARY KEY,
  imsi_hash char(64),
  layer1_segment text,
  layer2_segment text,
  anomaly_score double precision,
  fraud_flag boolean,
  early_warning_score double precision,
  rl_action_label text,
  approved_limit_kz double precision,
  recommended_term_months integer,
  decision_status text,
  decided_at timestamptz
);

CREATE TABLE IF NOT EXISTS users (
  user_id text PRIMARY KEY,
  username text UNIQUE NOT NULL,
  full_name text NOT NULL,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('front_desk', 'approver', 'admin')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);

CREATE TABLE IF NOT EXISTS loan_applications (
  id text PRIMARY KEY,
  application_no integer UNIQUE,
  evaluation_id text,
  equipment_id text,
  price_kz double precision,
  term_months integer,
  rate_pct double precision,
  monthly_emi_kz double precision,
  emi_share_pct double precision,
  status text NOT NULL DEFAULT 'submitted',
  submitted_by text,
  submitted_by_user_id text,
  submitted_by_username text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  purchased_at timestamptz,
  deleted_at timestamptz,
  evaluation jsonb,
  equipment jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_loan_apps_submitted_by_user ON loan_applications (submitted_by_user_id);
CREATE INDEX IF NOT EXISTS idx_loan_apps_status ON loan_applications (status);

CREATE TABLE IF NOT EXISTS evaluations (
  id text PRIMARY KEY,
  customer_id text,
  analyst_id text,
  analyst_username text,
  segment_code text,
  segment_overridden boolean DEFAULT false,
  override_reason text,
  config_version_id text,
  wallet_available boolean DEFAULT false,
  wallet_used boolean,
  income_band_code integer,
  income_source text,
  status text DEFAULT 'scored',
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  customer jsonb,
  results jsonb,
  social_consent jsonb
);
CREATE INDEX IF NOT EXISTS idx_evaluations_analyst_id ON evaluations (analyst_id);

CREATE TABLE IF NOT EXISTS approvals (
  id text PRIMARY KEY,
  application_id text,
  approver_id text,
  decision text NOT NULL,
  reason text,
  decided_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_approvals_app_id ON approvals (application_id);

CREATE TABLE IF NOT EXISTS notifications (
  id text PRIMARY KEY,
  application_id text,
  created_by_user_id text,
  to_email text,
  kind text,
  subject text,
  body text,
  html_body text,
  status text NOT NULL DEFAULT 'logged',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_created_by ON notifications (created_by_user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_app_id ON notifications (application_id);

CREATE TABLE IF NOT EXISTS audit_log (
  id text PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  actor text,
  actor_name text,
  action text NOT NULL,
  entity text,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_audit_log_at ON audit_log (at DESC);

CREATE TABLE IF NOT EXISTS scoring_config (
  config_key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS equipment_catalog (
  id text PRIMARY KEY,
  name text NOT NULL,
  brand text,
  category text,
  price_kz double precision NOT NULL,
  min_score integer DEFAULT 0,
  image text,
  in_stock boolean NOT NULL DEFAULT true,
  specs text,
  extra jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
