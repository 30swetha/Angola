-- PostgreSQL DDL: reference tables + same fact tables (demo scale only)
SET timezone = 'UTC';

CREATE TABLE IF NOT EXISTS ref_cell (
  eci bigint,
  enb_id bigint,
  cell_id smallint,
  tracking_area_code integer,
  cell_name text,
  site_id text,
  lat double precision,
  lon double precision,
  azimuth integer,
  band text,
  earfcn bigint,
  pci integer,
  city text,
  region text,
  ran_vendor text,
  has_nr boolean,
  gnb_ip inet,
  nr_pci integer,
  nr_band text,
  PRIMARY KEY (eci)
);

CREATE TABLE IF NOT EXISTS ref_plan_fixed (
  plan_name text,
  speed_mbps bigint,
  quota_gb bigint,
  monthly_price_inr bigint,
  PRIMARY KEY (plan_name)
);

CREATE TABLE IF NOT EXISTS ref_subscriber (
  imsi_hash char(64),
  msisdn_hash char(64),
  segment text,
  charging_type text,
  plan_5g boolean,
  arpu_inr bigint,
  tenure_months integer,
  device_make text,
  device_model text,
  home_city text,
  roaming_flag boolean,
  PRIMARY KEY (imsi_hash)
);

CREATE TABLE IF NOT EXISTS ref_fixed_customer (
  username_hash char(64),
  plan_name text,
  nas_port_id text,
  auth_type text,
  segment text,
  tenure_months integer,
  arpu_inr bigint,
  city text,
  ont_model text,
  onu_serial text,
  PRIMARY KEY (username_hash)
);

CREATE TABLE IF NOT EXISTS ref_olt_port (
  nas_port_id text,
  olt_name text,
  bng_ip inet,
  slot smallint,
  pon_port smallint,
  onu_id smallint,
  s_vlan integer,
  c_vlan integer,
  splitter_id text,
  cabinet_id text,
  city text,
  PRIMARY KEY (nas_port_id)
);

CREATE TABLE IF NOT EXISTS ref_device_tac (
  imei_tac text,
  make text,
  model text,
  supports_dcnr boolean,
  release_year integer,
  PRIMARY KEY (imei_tac)
);

CREATE TABLE IF NOT EXISTS ref_cause_code (
  domain text,
  code integer,
  description text,
  PRIMARY KEY (domain, code)
);

CREATE TABLE IF NOT EXISTS ref_app (
  app_name text,
  app_category text,
  typical_port integer,
  PRIMARY KEY (app_name)
);

CREATE TABLE IF NOT EXISTS lte_signaling_xdr (
  event_id uuid,
  start_time timestamptz,
  end_time timestamptz,
  duration_ms bigint,
  procedure_type text,
  procedure_status text,
  cause_code integer,
  cause_text text,
  imsi_hash char(64),
  msisdn_hash char(64),
  imeisv char(16),
  imei_tac text,
  m_tmsi bigint,
  mme_ue_s1ap_id bigint,
  enb_ue_s1ap_id bigint,
  mcc integer,
  mnc integer,
  tracking_area_code integer,
  eci bigint,
  old_eci bigint,
  old_tracking_area_code integer,
  enb_ip inet,
  mme_ip inet,
  sgw_ip inet,
  pgw_ip inet,
  apn text,
  ue_ip inet,
  rat_type text,
  pdn_type text,
  ebi smallint,
  qci smallint,
  arp smallint,
  ue_ambr_ul bigint,
  ue_ambr_dl bigint,
  teid_s11_mme bigint,
  teid_s11_sgw bigint,
  teid_s1u_enb bigint,
  teid_s1u_sgw bigint,
  dcnr_capable boolean,
  nr_secondary_rat_barred boolean,
  sgnb_event text,
  gnb_ip inet,
  nr_pci integer,
  teid_s1u_gnb bigint,
  roaming_flag boolean,
  scenario text
);
CREATE INDEX IF NOT EXISTS lte_signaling_xdr_t_idx ON lte_signaling_xdr (start_time);

CREATE TABLE IF NOT EXISTS lte_data_xdr (
  flow_id bigint,
  event_id uuid,
  start_time timestamptz,
  end_time timestamptz,
  imsi_hash char(64),
  msisdn_hash char(64),
  imeisv char(16),
  imei_tac text,
  ue_ip inet,
  server_ip inet,
  src_port integer,
  dst_port integer,
  ip_proto smallint,
  app_name text,
  app_category text,
  domain_sni text,
  bytes_ul bigint,
  bytes_dl bigint,
  pkts_ul bigint,
  pkts_dl bigint,
  retrans_ul_pct real,
  retrans_dl_pct real,
  tcp_handshake_ms bigint,
  rtt_client_ms bigint,
  rtt_server_ms bigint,
  dns_ms bigint,
  ttfb_ms bigint,
  throughput_dl_kbps bigint,
  close_reason text,
  startup_delay_ms bigint,
  rebuffer_count integer,
  apn text,
  qci smallint,
  ebi smallint,
  mcc integer,
  mnc integer,
  roaming_flag boolean,
  tracking_area_code integer,
  eci bigint,
  enb_ip inet,
  rat_type text,
  dcnr_capable boolean,
  bearer_type text,
  gnb_ip inet,
  nr_pci integer,
  teid_s1u_enb bigint,
  teid_s1u_sgw bigint,
  teid_s1u_gnb bigint,
  nr_bytes_ul bigint,
  nr_bytes_dl bigint,
  is_partial boolean,
  record_seq integer,
  scenario text
);
CREATE INDEX IF NOT EXISTS lte_data_xdr_t_idx ON lte_data_xdr (start_time);

CREATE TABLE IF NOT EXISTS volte_voice_xdr (
  event_id uuid,
  start_time timestamptz,
  end_time timestamptz,
  imsi_hash char(64),
  msisdn_hash char(64),
  imeisv char(16),
  imei_tac text,
  call_type text,
  calling_hash char(64),
  called_hash char(64),
  sip_call_id text,
  sip_response integer,
  call_status text,
  release_cause text,
  setup_time_ms bigint,
  duration_s bigint,
  codec text,
  rtp_jitter_ms real,
  rtp_loss_pct real,
  rtp_delay_ms bigint,
  mos real,
  one_way_audio_flag boolean,
  srvcc_flag boolean,
  qci smallint,
  tracking_area_code integer,
  eci bigint,
  enb_ip inet,
  user_agent text,
  roaming_flag boolean,
  scenario text
);
CREATE INDEX IF NOT EXISTS volte_voice_xdr_t_idx ON volte_voice_xdr (start_time);

CREATE TABLE IF NOT EXISTS nsa_secondary_rat_report (
  event_id uuid,
  report_time timestamptz,
  nr_usage_start timestamptz,
  nr_usage_end timestamptz,
  imsi_hash char(64),
  ue_ip inet,
  eci bigint,
  tracking_area_code integer,
  gnb_ip inet,
  nr_pci integer,
  nr_bytes_ul bigint,
  nr_bytes_dl bigint,
  report_trigger text,
  scenario text
);
CREATE INDEX IF NOT EXISTS nsa_secondary_rat_report_t_idx ON nsa_secondary_rat_report (report_time);

CREATE TABLE IF NOT EXISTS radio_cell_kpi (
  bucket_start timestamptz,
  rat text,
  eci bigint,
  tracking_area_code integer,
  rsrp_avg_dbm real,
  rsrq_avg_db real,
  sinr_avg_db real,
  cqi_avg real,
  prb_util_dl_pct real,
  prb_util_ul_pct real,
  active_ues bigint,
  dl_volume_bytes bigint,
  rrc_setup_attempts bigint,
  rrc_setup_success_pct real,
  erab_drop_pct real,
  ho_attempts bigint,
  ho_success_pct real,
  availability_pct real,
  scenario text
);
CREATE INDEX IF NOT EXISTS radio_cell_kpi_t_idx ON radio_cell_kpi (bucket_start);

CREATE TABLE IF NOT EXISTS hsbb_radius_acct (
  event_ts timestamptz,
  acct_status_type text,
  username_hash char(64),
  acct_session_id text,
  auth_type text,
  framed_ip inet,
  nas_ip inet,
  nas_port_id text,
  calling_station_id text,
  acct_input_octets bigint,
  acct_output_octets bigint,
  acct_input_gigawords bigint,
  acct_output_gigawords bigint,
  total_ul_bytes bigint,
  total_dl_bytes bigint,
  acct_input_packets bigint,
  acct_output_packets bigint,
  acct_session_time bigint,
  acct_terminate_cause text,
  plan_name text,
  nas_port_type text,
  s_vlan integer,
  c_vlan integer,
  olt_name text,
  scenario text
);
CREATE INDEX IF NOT EXISTS hsbb_radius_acct_t_idx ON hsbb_radius_acct (event_ts);

CREATE TABLE IF NOT EXISTS hsbb_radius_auth (
  event_ts timestamptz,
  username_hash char(64),
  auth_type text,
  result text,
  reply_message text,
  nas_ip inet,
  nas_port_id text,
  calling_station_id text,
  retry_no smallint,
  response_ms bigint,
  scenario text
);
CREATE INDEX IF NOT EXISTS hsbb_radius_auth_t_idx ON hsbb_radius_auth (event_ts);

CREATE TABLE IF NOT EXISTS hsbb_dhcp (
  event_ts timestamptz,
  dhcp_msg_type text,
  client_mac macaddr,
  assigned_ip inet,
  lease_seconds bigint,
  option82_circuit_id text,
  option82_remote_id text,
  s_vlan integer,
  c_vlan integer,
  hostname text,
  vendor_class text,
  offer_delay_ms bigint,
  scenario text
);
CREATE INDEX IF NOT EXISTS hsbb_dhcp_t_idx ON hsbb_dhcp (event_ts);

CREATE TABLE IF NOT EXISTS hsbb_flow_xdr (
  flow_id bigint,
  start_time timestamptz,
  end_time timestamptz,
  username_hash char(64),
  acct_session_id text,
  private_ip inet,
  public_ip inet,
  public_port integer,
  server_ip inet,
  src_port integer,
  dst_port integer,
  ip_proto smallint,
  app_name text,
  app_category text,
  domain_sni text,
  bytes_ul bigint,
  bytes_dl bigint,
  pkts_ul bigint,
  pkts_dl bigint,
  retrans_dl_pct real,
  rtt_client_ms bigint,
  rtt_server_ms bigint,
  dns_ms bigint,
  ttfb_ms bigint,
  throughput_dl_kbps bigint,
  tcp_flags integer,
  close_reason text,
  startup_delay_ms bigint,
  rebuffer_count integer,
  s_vlan integer,
  c_vlan integer,
  ingress_interface bigint,
  nas_port_id text,
  nas_ip inet,
  plan_name text,
  is_partial boolean,
  record_seq integer,
  scenario text
);
CREATE INDEX IF NOT EXISTS hsbb_flow_xdr_t_idx ON hsbb_flow_xdr (start_time);

CREATE TABLE IF NOT EXISTS hsbb_nat_log (
  event_ts timestamptz,
  event text,
  private_ip inet,
  public_ip inet,
  public_port_start integer,
  public_port_end integer,
  protocol text,
  scenario text
);
CREATE INDEX IF NOT EXISTS hsbb_nat_log_t_idx ON hsbb_nat_log (event_ts);

CREATE TABLE IF NOT EXISTS hsbb_line_stats (
  event_ts timestamptz,
  nas_port_id text,
  onu_serial text,
  olt_name text,
  pon_id integer,
  ont_rx_power_dbm real,
  olt_rx_power_dbm real,
  ont_temp_c real,
  bip_errors bigint,
  fec_errors bigint,
  ont_status text,
  ont_uptime_s bigint,
  ont_model text,
  ont_firmware text,
  wifi_channel smallint,
  wifi_clients smallint,
  wifi_retry_pct real,
  scenario text
);
CREATE INDEX IF NOT EXISTS hsbb_line_stats_t_idx ON hsbb_line_stats (event_ts);
