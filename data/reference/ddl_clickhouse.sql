-- ClickHouse DDL: high-volume record tables (generated)

CREATE TABLE IF NOT EXISTS lte_signaling_xdr (
  event_id UUID,
  start_time DateTime64(3),
  end_time DateTime64(3),
  duration_ms UInt32,
  procedure_type LowCardinality(String),
  procedure_status LowCardinality(String),
  cause_code UInt16,
  cause_text LowCardinality(String),
  imsi_hash FixedString(64),
  msisdn_hash FixedString(64),
  imeisv FixedString(16),
  imei_tac LowCardinality(String),
  m_tmsi UInt32,
  mme_ue_s1ap_id UInt32,
  enb_ue_s1ap_id UInt32,
  mcc UInt16,
  mnc UInt16,
  tracking_area_code UInt16,
  eci UInt32,
  old_eci UInt32,
  old_tracking_area_code UInt16,
  enb_ip IPv4,
  mme_ip IPv4,
  sgw_ip IPv4,
  pgw_ip IPv4,
  apn LowCardinality(String),
  ue_ip IPv4,
  rat_type LowCardinality(String),
  pdn_type LowCardinality(String),
  ebi UInt8,
  qci UInt8,
  arp UInt8,
  ue_ambr_ul UInt64,
  ue_ambr_dl UInt64,
  teid_s11_mme UInt32,
  teid_s11_sgw UInt32,
  teid_s1u_enb UInt32,
  teid_s1u_sgw UInt32,
  dcnr_capable UInt8,
  nr_secondary_rat_barred UInt8,
  sgnb_event LowCardinality(String),
  gnb_ip IPv4,
  nr_pci UInt16,
  teid_s1u_gnb UInt32,
  roaming_flag UInt8,
  scenario LowCardinality(String)
) ENGINE = MergeTree
PARTITION BY toYYYYMMDD(start_time)
ORDER BY (eci, toStartOfMinute(start_time), procedure_type)
TTL toDateTime(start_time) + INTERVAL 30 DAY;

CREATE TABLE IF NOT EXISTS lte_data_xdr (
  flow_id UInt64,
  event_id UUID,
  start_time DateTime64(3),
  end_time DateTime64(3),
  imsi_hash FixedString(64),
  msisdn_hash FixedString(64),
  imeisv FixedString(16),
  imei_tac LowCardinality(String),
  ue_ip IPv4,
  server_ip IPv4,
  src_port UInt16,
  dst_port UInt16,
  ip_proto UInt8,
  app_name LowCardinality(String),
  app_category LowCardinality(String),
  domain_sni String,
  bytes_ul UInt64,
  bytes_dl UInt64,
  pkts_ul UInt64,
  pkts_dl UInt64,
  retrans_ul_pct Float32,
  retrans_dl_pct Float32,
  tcp_handshake_ms UInt32,
  rtt_client_ms UInt32,
  rtt_server_ms UInt32,
  dns_ms UInt32,
  ttfb_ms UInt32,
  throughput_dl_kbps UInt32,
  close_reason LowCardinality(String),
  startup_delay_ms UInt32,
  rebuffer_count UInt16,
  apn LowCardinality(String),
  qci UInt8,
  ebi UInt8,
  mcc UInt16,
  mnc UInt16,
  roaming_flag UInt8,
  tracking_area_code UInt16,
  eci UInt32,
  enb_ip IPv4,
  rat_type LowCardinality(String),
  dcnr_capable UInt8,
  bearer_type LowCardinality(String),
  gnb_ip IPv4,
  nr_pci UInt16,
  teid_s1u_enb UInt32,
  teid_s1u_sgw UInt32,
  teid_s1u_gnb UInt32,
  nr_bytes_ul UInt64,
  nr_bytes_dl UInt64,
  is_partial UInt8,
  record_seq UInt16,
  scenario LowCardinality(String)
) ENGINE = MergeTree
PARTITION BY toYYYYMMDD(start_time)
ORDER BY (eci, toStartOfMinute(start_time), imsi_hash)
TTL toDateTime(start_time) + INTERVAL 30 DAY;

CREATE TABLE IF NOT EXISTS volte_voice_xdr (
  event_id UUID,
  start_time DateTime64(3),
  end_time DateTime64(3),
  imsi_hash FixedString(64),
  msisdn_hash FixedString(64),
  imeisv FixedString(16),
  imei_tac LowCardinality(String),
  call_type LowCardinality(String),
  calling_hash FixedString(64),
  called_hash FixedString(64),
  sip_call_id String,
  sip_response UInt16,
  call_status LowCardinality(String),
  release_cause LowCardinality(String),
  setup_time_ms UInt32,
  duration_s UInt32,
  codec LowCardinality(String),
  rtp_jitter_ms Float32,
  rtp_loss_pct Float32,
  rtp_delay_ms UInt32,
  mos Float32,
  one_way_audio_flag UInt8,
  srvcc_flag UInt8,
  qci UInt8,
  tracking_area_code UInt16,
  eci UInt32,
  enb_ip IPv4,
  user_agent LowCardinality(String),
  roaming_flag UInt8,
  scenario LowCardinality(String)
) ENGINE = MergeTree
PARTITION BY toYYYYMMDD(start_time)
ORDER BY (eci, toStartOfMinute(start_time), imsi_hash)
TTL toDateTime(start_time) + INTERVAL 30 DAY;

CREATE TABLE IF NOT EXISTS nsa_secondary_rat_report (
  event_id UUID,
  report_time DateTime64(3),
  nr_usage_start DateTime64(3),
  nr_usage_end DateTime64(3),
  imsi_hash FixedString(64),
  ue_ip IPv4,
  eci UInt32,
  tracking_area_code UInt16,
  gnb_ip IPv4,
  nr_pci UInt16,
  nr_bytes_ul UInt64,
  nr_bytes_dl UInt64,
  report_trigger LowCardinality(String),
  scenario LowCardinality(String)
) ENGINE = MergeTree
PARTITION BY toYYYYMMDD(report_time)
ORDER BY (imsi_hash, nr_usage_start)
TTL toDateTime(report_time) + INTERVAL 30 DAY;

CREATE TABLE IF NOT EXISTS radio_cell_kpi (
  bucket_start DateTime64(3),
  rat LowCardinality(String),
  eci UInt32,
  tracking_area_code UInt16,
  rsrp_avg_dbm Float32,
  rsrq_avg_db Float32,
  sinr_avg_db Float32,
  cqi_avg Float32,
  prb_util_dl_pct Float32,
  prb_util_ul_pct Float32,
  active_ues UInt32,
  dl_volume_bytes UInt64,
  rrc_setup_attempts UInt32,
  rrc_setup_success_pct Float32,
  erab_drop_pct Float32,
  ho_attempts UInt32,
  ho_success_pct Float32,
  availability_pct Float32,
  scenario LowCardinality(String)
) ENGINE = MergeTree
PARTITION BY toYYYYMMDD(bucket_start)
ORDER BY (eci, bucket_start)
TTL toDateTime(bucket_start) + INTERVAL 30 DAY;

CREATE TABLE IF NOT EXISTS hsbb_radius_acct (
  event_ts DateTime64(3),
  acct_status_type LowCardinality(String),
  username_hash FixedString(64),
  acct_session_id String,
  auth_type LowCardinality(String),
  framed_ip IPv4,
  nas_ip IPv4,
  nas_port_id String,
  calling_station_id String,
  acct_input_octets UInt32,
  acct_output_octets UInt32,
  acct_input_gigawords UInt32,
  acct_output_gigawords UInt32,
  total_ul_bytes UInt64,
  total_dl_bytes UInt64,
  acct_input_packets UInt64,
  acct_output_packets UInt64,
  acct_session_time UInt32,
  acct_terminate_cause LowCardinality(String),
  plan_name LowCardinality(String),
  nas_port_type LowCardinality(String),
  s_vlan UInt16,
  c_vlan UInt16,
  olt_name LowCardinality(String),
  scenario LowCardinality(String)
) ENGINE = MergeTree
PARTITION BY toYYYYMMDD(event_ts)
ORDER BY (nas_port_id, event_ts)
TTL toDateTime(event_ts) + INTERVAL 30 DAY;

CREATE TABLE IF NOT EXISTS hsbb_radius_auth (
  event_ts DateTime64(3),
  username_hash FixedString(64),
  auth_type LowCardinality(String),
  result LowCardinality(String),
  reply_message LowCardinality(String),
  nas_ip IPv4,
  nas_port_id String,
  calling_station_id String,
  retry_no UInt8,
  response_ms UInt32,
  scenario LowCardinality(String)
) ENGINE = MergeTree
PARTITION BY toYYYYMMDD(event_ts)
ORDER BY (event_ts, username_hash)
TTL toDateTime(event_ts) + INTERVAL 30 DAY;

CREATE TABLE IF NOT EXISTS hsbb_dhcp (
  event_ts DateTime64(3),
  dhcp_msg_type LowCardinality(String),
  client_mac String,
  assigned_ip IPv4,
  lease_seconds UInt32,
  option82_circuit_id String,
  option82_remote_id String,
  s_vlan UInt16,
  c_vlan UInt16,
  hostname String,
  vendor_class LowCardinality(String),
  offer_delay_ms UInt32,
  scenario LowCardinality(String)
) ENGINE = MergeTree
PARTITION BY toYYYYMMDD(event_ts)
ORDER BY (event_ts, client_mac)
TTL toDateTime(event_ts) + INTERVAL 30 DAY;

CREATE TABLE IF NOT EXISTS hsbb_flow_xdr (
  flow_id UInt64,
  start_time DateTime64(3),
  end_time DateTime64(3),
  username_hash FixedString(64),
  acct_session_id String,
  private_ip IPv4,
  public_ip IPv4,
  public_port UInt16,
  server_ip IPv4,
  src_port UInt16,
  dst_port UInt16,
  ip_proto UInt8,
  app_name LowCardinality(String),
  app_category LowCardinality(String),
  domain_sni String,
  bytes_ul UInt64,
  bytes_dl UInt64,
  pkts_ul UInt64,
  pkts_dl UInt64,
  retrans_dl_pct Float32,
  rtt_client_ms UInt32,
  rtt_server_ms UInt32,
  dns_ms UInt32,
  ttfb_ms UInt32,
  throughput_dl_kbps UInt32,
  tcp_flags UInt16,
  close_reason LowCardinality(String),
  startup_delay_ms UInt32,
  rebuffer_count UInt16,
  s_vlan UInt16,
  c_vlan UInt16,
  ingress_interface UInt32,
  nas_port_id String,
  nas_ip IPv4,
  plan_name LowCardinality(String),
  is_partial UInt8,
  record_seq UInt16,
  scenario LowCardinality(String)
) ENGINE = MergeTree
PARTITION BY toYYYYMMDD(start_time)
ORDER BY (nas_port_id, toStartOfMinute(start_time), username_hash)
TTL toDateTime(start_time) + INTERVAL 30 DAY;

CREATE TABLE IF NOT EXISTS hsbb_nat_log (
  event_ts DateTime64(3),
  event LowCardinality(String),
  private_ip IPv4,
  public_ip IPv4,
  public_port_start UInt16,
  public_port_end UInt16,
  protocol LowCardinality(String),
  scenario LowCardinality(String)
) ENGINE = MergeTree
PARTITION BY toYYYYMMDD(event_ts)
ORDER BY (event_ts, private_ip)
TTL toDateTime(event_ts) + INTERVAL 30 DAY;

CREATE TABLE IF NOT EXISTS hsbb_line_stats (
  event_ts DateTime64(3),
  nas_port_id String,
  onu_serial String,
  olt_name LowCardinality(String),
  pon_id UInt16,
  ont_rx_power_dbm Float32,
  olt_rx_power_dbm Float32,
  ont_temp_c Float32,
  bip_errors UInt32,
  fec_errors UInt32,
  ont_status LowCardinality(String),
  ont_uptime_s UInt32,
  ont_model LowCardinality(String),
  ont_firmware LowCardinality(String),
  wifi_channel UInt8,
  wifi_clients UInt8,
  wifi_retry_pct Float32,
  scenario LowCardinality(String)
) ENGINE = MergeTree
PARTITION BY toYYYYMMDD(event_ts)
ORDER BY (nas_port_id, event_ts)
TTL toDateTime(event_ts) + INTERVAL 30 DAY;
