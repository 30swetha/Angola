"""Continuous real-time Network (LTE, 5G NSA & HSBB) data generator.

Generates ALL columns matching data/reference/ddl_postgres.sql / ddl_clickhouse.sql for:
- lte_signaling_xdr (46 columns)
- lte_data_xdr (53 columns)
- volte_voice_xdr (30 columns)
- nsa_secondary_rat_report (14 columns)
- radio_cell_kpi (19 columns)
- hsbb_radius_acct (25 columns)
- hsbb_radius_auth (11 columns)
- hsbb_dhcp (13 columns)
- hsbb_flow_xdr (38 columns)
- hsbb_nat_log (8 columns)
- hsbb_line_stats (18 columns)

Writes every single generated network event LIVE, row-by-row:
1. To PostgreSQL (configured strictly via `.env`).
2. To a mirrored Excel workbook (`LIVE_EXCEL_PATH`, default `data/live_network_data.xlsx`),
   one sheet per table, using `openpyxl` in append mode when `MIRROR_TO_EXCEL=true`.
"""

from __future__ import annotations

import argparse
import json
import os
import random
import signal
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Sequence

import openpyxl
from dotenv import load_dotenv

from db.connections import DATA_DIR, ROOT_DIR, PostgresBackend
from db.init_db import init_postgres_schema
from generator.angola_ref import DEVICE_TACS, REF_APPS, seed_reference_tables

load_dotenv(ROOT_DIR / ".env")

MCC_ANGOLA = 631
MNC_UNITEL = 2

APP_DOMAINS = {
    "YouTube": "googlevideo.com",
    "Netflix": "nflxvideo.net",
    "Hotstar": "hotstar.com",
    "Instagram": "instagram.com",
    "Facebook": "facebook.com",
    "WhatsApp": "whatsapp.net",
    "Chrome Web": "google.com",
    "Spotify": "spotify.com",
    "Zoom": "zoom.us",
    "Google Play": "play.googleapis.com",
    "Gmail": "gmail.com",
    "Speedtest": "speedtest.net",
    "Online Gaming": "supercell.net",
    "Amazon": "amazon.com",
    "GoPay": "gopay.co.id",
    "LinkAja": "linkaja.id",
    "BBC": "bbc.com",
    "CNN": "cnn.com",
    "Free Fire": "ff.garena.com",
    "Candy Crush Saga": "king.com",
    "FitTrack Health": "api.fittrack.ao",
    "FitWatch IoT": "iot.fitwatch.ao",
}

SIGNALING_PROCS = [
    "ATTACH",
    "TAU",
    "S1_HANDOVER",
    "X2_HANDOVER",
    "SERVICE_REQUEST",
    "DEDICATED_BEARER_SETUP",
    "ERAB_MODIFICATION_INDICATION",
    "S1_CONTEXT_RELEASE",
]

TABLE_COLUMNS: Dict[str, List[str]] = {
    "lte_signaling_xdr": [
        "event_id", "start_time", "end_time", "duration_ms", "procedure_type",
        "procedure_status", "cause_code", "cause_text", "imsi_hash", "msisdn_hash",
        "imeisv", "imei_tac", "m_tmsi", "mme_ue_s1ap_id", "enb_ue_s1ap_id",
        "mcc", "mnc", "tracking_area_code", "eci", "old_eci", "old_tracking_area_code",
        "enb_ip", "mme_ip", "sgw_ip", "pgw_ip", "apn", "ue_ip", "rat_type", "pdn_type",
        "ebi", "qci", "arp", "ue_ambr_ul", "ue_ambr_dl", "teid_s11_mme", "teid_s11_sgw",
        "teid_s1u_enb", "teid_s1u_sgw", "dcnr_capable", "nr_secondary_rat_barred",
        "sgnb_event", "gnb_ip", "nr_pci", "teid_s1u_gnb", "roaming_flag", "scenario",
    ],
    "lte_data_xdr": [
        "flow_id", "event_id", "start_time", "end_time", "imsi_hash", "msisdn_hash",
        "imeisv", "imei_tac", "ue_ip", "server_ip", "src_port", "dst_port", "ip_proto",
        "app_name", "app_category", "domain_sni", "bytes_ul", "bytes_dl", "pkts_ul", "pkts_dl",
        "retrans_ul_pct", "retrans_dl_pct", "tcp_handshake_ms", "rtt_client_ms", "rtt_server_ms",
        "dns_ms", "ttfb_ms", "throughput_dl_kbps", "close_reason", "startup_delay_ms",
        "rebuffer_count", "apn", "qci", "ebi", "mcc", "mnc", "roaming_flag",
        "tracking_area_code", "eci", "enb_ip", "rat_type", "dcnr_capable", "bearer_type",
        "gnb_ip", "nr_pci", "teid_s1u_enb", "teid_s1u_sgw", "teid_s1u_gnb",
        "nr_bytes_ul", "nr_bytes_dl", "is_partial", "record_seq", "scenario",
    ],
    "volte_voice_xdr": [
        "event_id", "start_time", "end_time", "imsi_hash", "msisdn_hash", "imeisv",
        "imei_tac", "call_type", "calling_hash", "called_hash", "sip_call_id",
        "sip_response", "call_status", "release_cause", "setup_time_ms", "duration_s",
        "codec", "rtp_jitter_ms", "rtp_loss_pct", "rtp_delay_ms", "mos",
        "one_way_audio_flag", "srvcc_flag", "qci", "tracking_area_code", "eci",
        "enb_ip", "user_agent", "roaming_flag", "scenario",
    ],
    "nsa_secondary_rat_report": [
        "event_id", "report_time", "nr_usage_start", "nr_usage_end", "imsi_hash",
        "ue_ip", "eci", "tracking_area_code", "gnb_ip", "nr_pci",
        "nr_bytes_ul", "nr_bytes_dl", "report_trigger", "scenario",
    ],
    "radio_cell_kpi": [
        "bucket_start", "rat", "eci", "tracking_area_code", "rsrp_avg_dbm", "rsrq_avg_db",
        "sinr_avg_db", "cqi_avg", "prb_util_dl_pct", "prb_util_ul_pct", "active_ues",
        "dl_volume_bytes", "rrc_setup_attempts", "rrc_setup_success_pct", "erab_drop_pct",
        "ho_attempts", "ho_success_pct", "availability_pct", "scenario",
    ],
    "hsbb_radius_acct": [
        "event_ts", "acct_status_type", "username_hash", "acct_session_id", "auth_type",
        "framed_ip", "nas_ip", "nas_port_id", "calling_station_id", "acct_input_octets",
        "acct_output_octets", "acct_input_gigawords", "acct_output_gigawords", "total_ul_bytes",
        "total_dl_bytes", "acct_input_packets", "acct_output_packets", "acct_session_time",
        "acct_terminate_cause", "plan_name", "nas_port_type", "s_vlan", "c_vlan", "olt_name", "scenario",
    ],
    "hsbb_radius_auth": [
        "event_ts", "username_hash", "auth_type", "result", "reply_message", "nas_ip",
        "nas_port_id", "calling_station_id", "retry_no", "response_ms", "scenario",
    ],
    "hsbb_dhcp": [
        "event_ts", "dhcp_msg_type", "client_mac", "assigned_ip", "lease_seconds",
        "option82_circuit_id", "option82_remote_id", "s_vlan", "c_vlan", "hostname",
        "vendor_class", "offer_delay_ms", "scenario",
    ],
    "hsbb_flow_xdr": [
        "flow_id", "start_time", "end_time", "username_hash", "acct_session_id", "private_ip",
        "public_ip", "public_port", "server_ip", "src_port", "dst_port", "ip_proto",
        "app_name", "app_category", "domain_sni", "bytes_ul", "bytes_dl", "pkts_ul", "pkts_dl",
        "retrans_dl_pct", "rtt_client_ms", "rtt_server_ms", "dns_ms", "ttfb_ms",
        "throughput_dl_kbps", "tcp_flags", "close_reason", "startup_delay_ms", "rebuffer_count",
        "s_vlan", "c_vlan", "ingress_interface", "nas_port_id", "nas_ip", "plan_name",
        "is_partial", "record_seq", "scenario",
    ],
    "hsbb_nat_log": [
        "event_ts", "event", "private_ip", "public_ip", "public_port_start",
        "public_port_end", "protocol", "scenario",
    ],
    "hsbb_line_stats": [
        "event_ts", "nas_port_id", "onu_serial", "olt_name", "pon_id", "ont_rx_power_dbm",
        "olt_rx_power_dbm", "ont_temp_c", "bip_errors", "fec_errors", "ont_status",
        "ont_uptime_s", "ont_model", "ont_firmware", "wifi_channel", "wifi_clients",
        "wifi_retry_pct", "scenario",
    ],
}


class LiveExcelMirror:
    """Real-time openpyxl append mirror keeping one sheet per network table growing continuously."""

    def __init__(self, excel_path: Path, fresh: bool = False) -> None:
        self.excel_path = excel_path
        self.excel_path.parent.mkdir(parents=True, exist_ok=True)
        self.tmp_path = excel_path.with_name(f".{excel_path.stem}.tmp.xlsx")

        if not fresh and self.excel_path.exists():
            self.wb = openpyxl.load_workbook(self.excel_path)
        else:
            self.wb = openpyxl.Workbook()
            # Remove default empty Sheet
            if self.wb.active is not None:
                self.wb.remove(self.wb.active)

        for tname, cols in TABLE_COLUMNS.items():
            if tname not in self.wb.sheetnames:
                ws = self.wb.create_sheet(title=tname)
                ws.append(cols)
            else:
                ws = self.wb[tname]
                if ws.max_row == 0:
                    ws.append(cols)
        self._flush()

    @staticmethod
    def _excel_cell(val: Any) -> Any:
        if isinstance(val, datetime) and val.tzinfo is not None:
            return val.astimezone(timezone.utc).replace(tzinfo=None)
        return val

    def _flush(self) -> None:
        self.wb.save(self.tmp_path)
        os.replace(self.tmp_path, self.excel_path)

    def append_row(self, table: str, row: Sequence[Any]) -> None:
        ws = self.wb[table]
        ws.append([self._excel_cell(v) for v in row])
        self._flush()

    def close(self) -> None:
        self.wb.close()


class NetworkStreamGenerator:
    """Stateful continuous generator emitting live network xDR/KPI events to Postgres + Excel."""

    def __init__(
        self,
        pg: PostgresBackend,
        state: Dict[str, Any],
        excel_mirror: LiveExcelMirror | None = None,
        seed: int = 42,
    ) -> None:
        self.pg = pg
        self.excel = excel_mirror
        self.rng = random.Random(seed)
        self.cells = state["cells"]
        self.olt_ports = state["olt_ports"]
        self.fixed_customers = state["fixed_customers"]
        self.subscribers = state["subscribers"]
        self.flow_seq = 100000
        self.cell_by_eci = {c[0]: c for c in self.cells}
        self.olt_by_port = {p[0]: p for p in self.olt_ports}
        self.tac_pool = [t[0] for t in DEVICE_TACS]

    def _emit_event(self, table: str, row: Sequence[Any]) -> int:
        """Write a single generated network event live to both Postgres and Excel mirror."""
        cols = TABLE_COLUMNS[table]
        self.pg.insert_row(table, cols, row)
        if self.excel is not None:
            self.excel.append_row(table, row)
        return 1

    def _pick_scenario_for_sub(self, sub: Dict[str, Any], base_fault_rate: float = 0.06) -> str:
        tag = sub.get("scenario_tag", "normal")
        if tag in ("sim_swap_fraud", "dropout") and self.rng.random() < 0.75:
            return tag
        if self.rng.random() < base_fault_rate:
            return self.rng.choice(["cell_outage", "poor_cell", "ho_failure", "tau_move", "nsa_leg", "volte", "dropout"])
        return "normal"

    @staticmethod
    def _enb_ip(enb_id: int) -> str:
        return f"10.1.{(enb_id - 10000) % 250}.1"

    def _build_lte_signaling_row(self, now: datetime, degraded_ecis: set[int], outage_eci: int) -> List[Any]:
        sub = self.rng.choice(self.subscribers)
        cell = self.cell_by_eci[sub["primary_eci"]]
        eci, enb_id, tac = cell[0], cell[1], cell[3]
        has_nr = bool(cell[15]) and bool(sub["supports_dcnr"]) and bool(sub["plan_5g"])

        scen = self._pick_scenario_for_sub(sub)
        if eci == outage_eci:
            scen = "cell_outage"

        proc = self.rng.choice(SIGNALING_PROCS)
        if scen == "ho_failure":
            proc = self.rng.choice(["S1_HANDOVER", "X2_HANDOVER"])
        elif scen == "tau_move":
            proc = "TAU"
        elif scen == "sim_swap_fraud":
            proc = self.rng.choice(["ATTACH", "SERVICE_REQUEST", "TAU"])

        if scen in ("cell_outage", "ho_failure", "dropout"):
            status = self.rng.choices(["FAILURE", "ABNORMAL", "SUCCESS"], weights=[0.55, 0.30, 0.15])[0]
        elif scen == "poor_cell":
            status = self.rng.choices(["SUCCESS", "ABNORMAL", "FAILURE"], weights=[0.65, 0.20, 0.15])[0]
        else:
            status = self.rng.choices(["SUCCESS", "ABNORMAL", "FAILURE"], weights=[0.95, 0.03, 0.02])[0]

        if status == "SUCCESS":
            cause_code, cause_text = 0, "Success"
        elif proc in ("S1_HANDOVER", "X2_HANDOVER"):
            cause_code, cause_text = 4, "Handover failure"
        elif scen == "cell_outage":
            cause_code, cause_text = 21, "Radio connection with UE lost"
        else:
            cause_code, cause_text = self.rng.choice([(17, "Network failure"), (22, "Congestion")])

        start_t = now - timedelta(milliseconds=self.rng.randint(100, 50000))
        dur_ms = self.rng.randint(25, 220) if status == "SUCCESS" else self.rng.randint(250, 2400)
        end_t = start_t + timedelta(milliseconds=dur_ms)

        imei_tac, imeisv = sub["imei_tac"], sub["imeisv"]
        if scen == "sim_swap_fraud" and self.rng.random() < 0.7:
            imei_tac = self.rng.choice([t for t in self.tac_pool if t != sub["imei_tac"]])
            imeisv = f"{imei_tac}{self.rng.randint(100000, 999999):06d}02"

        old_cell = self.rng.choice(self.cells) if proc in ("TAU", "S1_HANDOVER", "X2_HANDOVER") else None
        old_eci = old_cell[0] if old_cell else 0
        old_tac = old_cell[3] if old_cell else 0

        apn = "ims" if scen == "volte" else "internet"
        qci = 1 if apn == "ims" else 9
        sgnb_event, gnb_ip, nr_pci, teid_s1u_gnb = "", "0.0.0.0", 0, 0
        if has_nr and (scen == "nsa_leg" or self.rng.random() < 0.25):
            sgnb_event = self.rng.choice(["SGNB_ADDITION", "SGNB_RELEASE"])
            gnb_ip = cell[16] or "10.1.100.1"
            nr_pci = int(cell[17] or 300)
            teid_s1u_gnb = self.rng.randint(100000, 4000000000)

        return [
            str(uuid.uuid4()), start_t, end_t, dur_ms, proc, status, cause_code, cause_text,
            sub["imsi_hash"], sub["msisdn_hash"], imeisv, imei_tac,
            self.rng.randint(1000000, 4000000000), self.rng.randint(100000, 999999999),
            self.rng.randint(100000, 99999999), MCC_ANGOLA, MNC_UNITEL, tac, eci,
            old_eci, old_tac, self._enb_ip(enb_id),
            f"10.2.0.{self.rng.randint(1, 4)}", f"10.3.0.{self.rng.randint(1, 4)}",
            f"10.4.0.{self.rng.randint(1, 4)}", apn, sub["ue_ip"], "EUTRAN", "IPv4",
            5 if qci == 9 else 6, qci, 8 if qci == 9 else 2,
            100_000_000, 1_000_000_000 if has_nr else 300_000_000,
            self.rng.randint(100000, 4000000000), self.rng.randint(100000, 4000000000),
            self.rng.randint(100000, 4000000000), self.rng.randint(100000, 4000000000),
            bool(sub["supports_dcnr"]), not has_nr,
            sgnb_event, gnb_ip, nr_pci, teid_s1u_gnb,
            bool(sub["roaming_flag"]), scen,
        ]

    def _build_lte_data_row(self, now: datetime, degraded_ecis: set[int], outage_eci: int) -> List[Any]:
        sub = self.rng.choice(self.subscribers)
        cell = self.cell_by_eci[sub["primary_eci"]]
        eci, enb_id, tac = cell[0], cell[1], cell[3]
        scen = self._pick_scenario_for_sub(sub)
        if eci in degraded_ecis and scen == "normal":
            scen = "poor_cell"
        if eci == outage_eci:
            scen = "cell_outage"

        if sub["segment"] == "S1":
            app_name, app_cat, dst_port = self.rng.choice([("WhatsApp", "Messaging", 443), ("Chrome Web", "Web", 443)])
        else:
            app_name, app_cat, dst_port = self.rng.choice(REF_APPS)

        ip_proto = 17 if app_cat == "Gaming" and self.rng.random() < 0.7 else 6
        sni = APP_DOMAINS.get(app_name, "unitel.ao")
        start_t = now - timedelta(seconds=self.rng.randint(5, 60))
        dur_s = self.rng.randint(2, 55)
        end_t = start_t + timedelta(seconds=dur_s)

        has_nr = bool(cell[15]) and bool(sub["supports_dcnr"]) and bool(sub["plan_5g"])
        if has_nr and scen not in ("cell_outage", "poor_cell"):
            bearer_type = self.rng.choices(["SPLIT", "SCG", "MCG", "LTE"], weights=[0.4, 0.25, 0.15, 0.2])[0]
        else:
            bearer_type = "LTE"

        bad_radio = scen in ("poor_cell", "cell_outage", "dropout")
        if bad_radio:
            throughput = self.rng.randint(150, 1400)
            retrans_ul = round(self.rng.uniform(3.5, 14.0), 2)
            retrans_dl = round(self.rng.uniform(3.0, 12.5), 2)
            rtt_c = self.rng.randint(85, 320)
            rtt_s = self.rng.randint(45, 190)
            dns_ms = self.rng.randint(40, 220)
            ttfb = self.rng.randint(280, 1600)
            close_reason = self.rng.choices(["RST", "TIMEOUT", "FIN"], weights=[0.45, 0.35, 0.20])[0]
            rebuffers = self.rng.randint(1, 6) if app_cat == "Video" else 0
            startup_ms = self.rng.randint(1800, 5200) if app_cat == "Video" else 0
        else:
            throughput = self.rng.randint(18000, 95000) if bearer_type in ("SPLIT", "SCG") else self.rng.randint(3500, 28000)
            retrans_ul = round(self.rng.uniform(0.1, 1.4), 2)
            retrans_dl = round(self.rng.uniform(0.05, 1.1), 2)
            rtt_c = self.rng.randint(14, 48)
            rtt_s = self.rng.randint(18, 65)
            dns_ms = self.rng.randint(8, 35)
            ttfb = self.rng.randint(45, 240)
            close_reason = self.rng.choices(["FIN", "ACTIVE_TIMEOUT", "TIMEOUT", "RST"], weights=[0.65, 0.20, 0.10, 0.05])[0]
            rebuffers = 0 if self.rng.random() < 0.9 else 1
            startup_ms = self.rng.randint(280, 1200) if app_cat == "Video" else 0

        bytes_dl = int((throughput * 1000 / 8) * dur_s * self.rng.uniform(0.25, 0.75))
        bytes_ul = int(bytes_dl * self.rng.uniform(0.05, 0.22))
        pkts_dl = max(1, bytes_dl // 1100)
        pkts_ul = max(1, bytes_ul // 320)

        nr_ul = int(bytes_ul * 0.7) if bearer_type in ("SPLIT", "SCG") else 0
        nr_dl = int(bytes_dl * 0.75) if bearer_type in ("SPLIT", "SCG") else 0
        gnb_ip = (cell[16] or "10.1.100.1") if bearer_type in ("SPLIT", "SCG") else "0.0.0.0"
        nr_pci = int(cell[17] or 300) if bearer_type in ("SPLIT", "SCG") else 0
        teid_gnb = self.rng.randint(100000, 4000000000) if bearer_type in ("SPLIT", "SCG") else 0

        self.flow_seq += 1
        return [
            self.flow_seq, str(uuid.uuid4()), start_t, end_t,
            sub["imsi_hash"], sub["msisdn_hash"], sub["imeisv"], sub["imei_tac"],
            sub["ue_ip"], f"172.{self.rng.randint(16, 220)}.{self.rng.randint(1, 250)}.{self.rng.randint(2, 250)}",
            self.rng.randint(32000, 64000), dst_port, ip_proto, app_name, app_cat, sni,
            bytes_ul, bytes_dl, pkts_ul, pkts_dl, retrans_ul, retrans_dl,
            rtt_c + rtt_s, rtt_c, rtt_s, dns_ms, ttfb, throughput, close_reason,
            startup_ms, rebuffers, "internet", 9, 5, MCC_ANGOLA, MNC_UNITEL,
            bool(sub["roaming_flag"]), tac, eci, self._enb_ip(enb_id), "EUTRAN",
            bool(sub["supports_dcnr"]), bearer_type, gnb_ip, nr_pci,
            self.rng.randint(100000, 4000000000), self.rng.randint(100000, 4000000000),
            teid_gnb, nr_ul, nr_dl, close_reason == "ACTIVE_TIMEOUT", 1, scen,
        ]

    def _build_volte_row(self, now: datetime) -> List[Any]:
        sub = self.rng.choice(self.subscribers)
        peer = self.rng.choice(self.subscribers)
        cell = self.cell_by_eci[sub["primary_eci"]]
        scen = self._pick_scenario_for_sub(sub, base_fault_rate=0.08)
        bad = scen in ("poor_cell", "cell_outage", "dropout")
        call_type = self.rng.choice(["MO", "MT"])
        calling = sub["msisdn_hash"] if call_type == "MO" else peer["msisdn_hash"]
        called = peer["msisdn_hash"] if call_type == "MO" else sub["msisdn_hash"]

        if bad:
            call_status = self.rng.choices(["DROPPED", "FAILED", "COMPLETED"], weights=[0.50, 0.25, 0.25])[0]
            sip_resp = 200 if call_status != "FAILED" else self.rng.choice([408, 480, 503])
            rel_cause = "Radio connection lost" if call_status == "DROPPED" else self.rng.choice(["Timeout", "Service unavailable", "Unavailable"])
            jitter = round(self.rng.uniform(22.0, 68.0), 2)
            loss = round(self.rng.uniform(1.8, 9.5), 2)
            delay = self.rng.randint(140, 320)
            mos = round(self.rng.uniform(1.9, 3.3), 2)
            owa = self.rng.random() < 0.25
            srvcc = self.rng.random() < 0.35
            dur_s = self.rng.randint(8, 120) if call_status != "FAILED" else 0
        else:
            call_status, sip_resp, rel_cause = "COMPLETED", 200, "Normal release"
            jitter = round(self.rng.uniform(2.5, 14.0), 2)
            loss = round(self.rng.uniform(0.0, 0.35), 2)
            delay = self.rng.randint(45, 105)
            mos = round(self.rng.uniform(3.9, 4.45), 2)
            owa, srvcc = False, False
            dur_s = self.rng.randint(25, 480)

        start_t = now - timedelta(seconds=self.rng.randint(10, 120))
        end_t = start_t + timedelta(seconds=dur_s)
        return [
            str(uuid.uuid4()), start_t, end_t, sub["imsi_hash"], sub["msisdn_hash"],
            sub["imeisv"], sub["imei_tac"], call_type, calling, called,
            f"{uuid.uuid4().hex[:16]}@ims.unitel.ao", sip_resp, call_status, rel_cause,
            self.rng.randint(1100, 3600), dur_s, self.rng.choice(["AMR-WB", "EVS"]),
            jitter, loss, delay, mos, owa, srvcc, 1, cell[3], cell[0],
            self._enb_ip(cell[1]), self.rng.choice(["Android/13", "Android/12", "iOS/16"]),
            bool(sub["roaming_flag"]), scen,
        ]

    def _build_nsa_row(self, now: datetime, nr_subs: List[Dict[str, Any]]) -> List[Any]:
        sub = self.rng.choice(nr_subs)
        cell = self.cell_by_eci[sub["primary_eci"]]
        u_start = now - timedelta(seconds=self.rng.randint(30, 120))
        u_end = u_start + timedelta(seconds=self.rng.randint(10, 30))
        return [
            str(uuid.uuid4()), now, u_start, u_end, sub["imsi_hash"], sub["ue_ip"],
            cell[0], cell[3], cell[16] or "10.1.100.1", int(cell[17] or 300),
            self.rng.randint(50_000, 4_000_000), self.rng.randint(500_000, 80_000_000),
            "PERIODIC", "nsa_leg" if self.rng.random() < 0.25 else "normal",
        ]

    def _build_radio_kpi_row(self, now: datetime, cell: Sequence[Any], degraded_ecis: set[int], outage_eci: int) -> List[Any]:
        eci, tac = cell[0], cell[3]
        if eci == outage_eci:
            scen = "cell_outage"
            rsrp, rsrq, sinr, cqi = -119.5, -17.5, -2.5, 4.1
            prb_dl, prb_ul = 92.0, 68.0
            rrc_ok, erab_drop, ho_ok, avail = 54.0, 18.5, 62.0, 40.0
        elif eci in degraded_ecis:
            scen = "poor_cell"
            rsrp, rsrq, sinr, cqi = -111.2, -14.2, 4.5, 7.2
            prb_dl, prb_ul = 84.5, 51.0
            rrc_ok, erab_drop, ho_ok, avail = 88.5, 4.2, 85.0, 99.0
        else:
            scen = "normal"
            rsrp = round(self.rng.uniform(-98.0, -78.0), 1)
            rsrq = round(self.rng.uniform(-11.0, -6.5), 1)
            sinr = round(self.rng.uniform(12.0, 24.5), 1)
            cqi = round(self.rng.uniform(10.5, 14.5), 1)
            prb_dl = round(self.rng.uniform(22.0, 68.0), 1)
            prb_ul = round(self.rng.uniform(8.0, 32.0), 1)
            rrc_ok = round(self.rng.uniform(98.2, 100.0), 2)
            erab_drop = round(self.rng.uniform(0.05, 0.75), 2)
            ho_ok = round(self.rng.uniform(97.5, 100.0), 2)
            avail = 100.0

        return [
            now, "LTE", eci, tac, rsrp, rsrq, sinr, cqi, prb_dl, prb_ul,
            self.rng.randint(12, 85), self.rng.randint(500_000_000, 9_000_000_000),
            self.rng.randint(60, 240), rrc_ok, erab_drop,
            self.rng.randint(10, 60), ho_ok, avail, scen,
        ]

    def generate_tick(
        self,
        now: datetime,
        n_sig: int = 8,
        n_data: int = 14,
        n_volte: int = 3,
        n_nsa: int = 3,
        n_kpi_cells: int = 6,
        n_hsbb_flows: int = 4,
        n_hsbb_ctrl: int = 3,
    ) -> Dict[str, int]:
        counts: Dict[str, int] = {t: 0 for t in TABLE_COLUMNS}
        degraded_ecis = {self.rng.choice(self.cells)[0] for _ in range(2)}
        outage_eci = self.rng.choice(self.cells)[0] if self.rng.random() < 0.25 else -1

        for _ in range(n_sig):
            counts["lte_signaling_xdr"] += self._emit_event(
                "lte_signaling_xdr", self._build_lte_signaling_row(now, degraded_ecis, outage_eci)
            )

        for _ in range(n_data):
            counts["lte_data_xdr"] += self._emit_event(
                "lte_data_xdr", self._build_lte_data_row(now, degraded_ecis, outage_eci)
            )

        for _ in range(n_volte):
            counts["volte_voice_xdr"] += self._emit_event(
                "volte_voice_xdr", self._build_volte_row(now)
            )

        nr_subs = [s for s in self.subscribers if s["supports_dcnr"] and s["plan_5g"] and s["has_nr_cell"]]
        if nr_subs:
            for _ in range(n_nsa):
                counts["nsa_secondary_rat_report"] += self._emit_event(
                    "nsa_secondary_rat_report", self._build_nsa_row(now, nr_subs)
                )

        if n_kpi_cells > 0:
            chosen_cells = self.cells if n_kpi_cells >= len(self.cells) else self.rng.sample(self.cells, k=n_kpi_cells)
            for cell in chosen_cells:
                counts["radio_cell_kpi"] += self._emit_event(
                    "radio_cell_kpi", self._build_radio_kpi_row(now, cell, degraded_ecis, outage_eci)
                )

        # HSBB Fixed-line events (written live event-by-event)
        for _ in range(n_hsbb_flows):
            fc = self.rng.choice(self.fixed_customers)
            uname_hash, plan_name, nas_port_id, auth_type, _seg, _ten, _arpu, _city, _ont_model, _onu_serial = fc
            olt = self.olt_by_port[nas_port_id]
            olt_name, bng_ip, s_vlan, c_vlan = olt[1], olt[2], olt[6], olt[7]
            mac = ":".join(f"{self.rng.randint(0, 255):02x}" for _ in range(6))
            priv_ip = f"100.64.{self.rng.randint(0, 15)}.{self.rng.randint(2, 250)}"
            pub_ip = f"203.0.113.{self.rng.randint(10, 40)}"
            sess_id = uuid.uuid4().hex[:8].upper()
            scen = self.rng.choices(
                ["normal", "wifi_bad", "bad_optical", "olt_outage", "router_reboot", "power_cut", "wrong_password", "dhcp_renewal"],
                weights=[0.78, 0.05, 0.04, 0.02, 0.03, 0.03, 0.02, 0.03],
            )[0]

            st_type = self.rng.choices(["Interim", "Start", "Stop"], weights=[0.7, 0.15, 0.15])[0]
            ul_b = self.rng.randint(50_000_000, 6_000_000_000)
            dl_b = self.rng.randint(500_000_000, 80_000_000_000)
            term_cause = "Lost-Carrier" if st_type == "Stop" and scen in ("olt_outage", "power_cut", "router_reboot") else ""
            counts["hsbb_radius_acct"] += self._emit_event(
                "hsbb_radius_acct",
                [
                    now, st_type, uname_hash, sess_id, auth_type, priv_ip, bng_ip, nas_port_id, mac,
                    ul_b % (2**32), dl_b % (2**32), ul_b // (2**32), dl_b // (2**32),
                    ul_b, dl_b, ul_b // 350, dl_b // 1100, self.rng.randint(60, 86400),
                    term_cause, plan_name, "Ethernet", s_vlan, c_vlan, olt_name, scen,
                ],
            )

            app_name, app_cat, dst_port = self.rng.choice(REF_APPS)
            start_t = now - timedelta(seconds=self.rng.randint(5, 120))
            end_t = start_t + timedelta(seconds=self.rng.randint(10, 90))
            tput = self.rng.randint(800, 4500) if scen in ("wifi_bad", "bad_optical", "olt_outage") else self.rng.randint(15000, 180000)
            self.flow_seq += 1
            counts["hsbb_flow_xdr"] += self._emit_event(
                "hsbb_flow_xdr",
                [
                    self.flow_seq, start_t, end_t, uname_hash, sess_id, priv_ip, pub_ip,
                    self.rng.randint(1024, 65000), f"198.51.100.{self.rng.randint(1, 250)}",
                    self.rng.randint(35000, 62000), dst_port, 6, app_name, app_cat,
                    APP_DOMAINS.get(app_name, "unitel.ao"),
                    self.rng.randint(20_000, 2_000_000), self.rng.randint(200_000, 25_000_000),
                    self.rng.randint(100, 8000), self.rng.randint(400, 24000),
                    round(self.rng.uniform(0.1, 4.5 if scen == "wifi_bad" else 0.8), 2),
                    self.rng.randint(1, 15), self.rng.randint(12, 85), self.rng.randint(5, 45),
                    self.rng.randint(25, 220), tput, 27, self.rng.choice(["FIN", "ACTIVE_TIMEOUT", "RST"]),
                    self.rng.randint(100, 1800) if app_cat == "Video" else 0,
                    self.rng.randint(0, 3) if scen in ("wifi_bad", "bad_optical") else 0,
                    s_vlan, c_vlan, self.rng.randint(100, 300), nas_port_id, bng_ip,
                    plan_name, False, 1, scen,
                ],
            )

        for fc in self.rng.sample(self.fixed_customers, k=min(n_hsbb_ctrl, len(self.fixed_customers))):
            uname_hash, _plan, nas_port_id, auth_type, _seg, _ten, _arpu, _city, ont_model, onu_serial = fc
            olt = self.olt_by_port[nas_port_id]
            olt_name, bng_ip, s_vlan, c_vlan = olt[1], olt[2], olt[6], olt[7]
            mac = ":".join(f"{self.rng.randint(0, 255):02x}" for _ in range(6))
            priv_ip = f"100.64.{self.rng.randint(0, 15)}.{self.rng.randint(2, 250)}"
            pub_ip = f"203.0.113.{self.rng.randint(10, 40)}"
            scen = self.rng.choices(
                ["normal", "bad_optical", "wifi_bad", "power_cut", "wrong_password", "dhcp_renewal"],
                weights=[0.7, 0.08, 0.08, 0.04, 0.05, 0.05],
            )[0]

            auth_ok = scen != "wrong_password"
            counts["hsbb_radius_auth"] += self._emit_event(
                "hsbb_radius_auth",
                [
                    now, uname_hash, auth_type, "Access-Accept" if auth_ok else "Access-Reject",
                    "" if auth_ok else "Invalid password", bng_ip, nas_port_id, mac,
                    0 if auth_ok else self.rng.randint(1, 3),
                    self.rng.randint(12, 350 if auth_ok else 2500), scen,
                ],
            )

            counts["hsbb_dhcp"] += self._emit_event(
                "hsbb_dhcp",
                [
                    now, self.rng.choice(["DISCOVER", "OFFER", "REQUEST", "ACK"]), mac, priv_ip,
                    3600, nas_port_id, mac, s_vlan, c_vlan, f"ont-{onu_serial.lower()}", "ONT",
                    self.rng.randint(8, 180), "dhcp_renewal" if scen == "normal" else scen,
                ],
            )

            p_start = self.rng.randint(1024, 60000)
            counts["hsbb_nat_log"] += self._emit_event(
                "hsbb_nat_log",
                [
                    now, self.rng.choice(["CREATE", "DELETE"]), priv_ip, pub_ip,
                    p_start, p_start + 63, "ALL", scen,
                ],
            )

            rx_power = round(self.rng.uniform(-31.5, -27.5), 2) if scen == "bad_optical" else round(self.rng.uniform(-23.0, -15.0), 2)
            ont_status = "DYING_GASP" if scen == "power_cut" else ("LOS" if scen == "bad_optical" and self.rng.random() < 0.4 else "ONLINE")
            counts["hsbb_line_stats"] += self._emit_event(
                "hsbb_line_stats",
                [
                    now, nas_port_id, onu_serial, olt_name, self.rng.randint(1, 32),
                    rx_power, round(rx_power - 1.2, 2), round(self.rng.uniform(36.0, 58.0), 1),
                    self.rng.randint(15, 250) if scen == "bad_optical" else self.rng.randint(0, 3),
                    self.rng.randint(25, 600) if scen == "bad_optical" else self.rng.randint(0, 12),
                    ont_status, self.rng.randint(3600, 900000), ont_model,
                    self.rng.choice(["V8.0.9", "V9.0.10P1", "V9.0.10P4"]),
                    self.rng.choice([1, 6, 11]), self.rng.randint(2, 16),
                    round(self.rng.uniform(18.0, 48.0), 1) if scen == "wifi_bad" else round(self.rng.uniform(0.5, 6.5), 1),
                    scen,
                ],
            )

        return counts


def _mirror_enabled() -> bool:
    return os.getenv("MIRROR_TO_EXCEL", "false").strip().lower() == "true"


def _excel_path() -> Path:
    raw = os.getenv("LIVE_EXCEL_PATH", "").strip()
    if raw:
        p = Path(raw)
        return p if p.is_absolute() else (ROOT_DIR / p)
    return DATA_DIR / "live_network_data.xlsx"


def _tick_interval_seconds() -> float:
    return float(os.getenv("TICK_INTERVAL_SECONDS", "1.0"))


def _events_per_tick_scale() -> float:
    return float(os.getenv("EVENTS_PER_TICK_SCALE", "1.0"))


def _rate_mode() -> str:
    return os.getenv("RATE_MODE", "weighted").strip().lower()


BASE_TICK_COUNTS: Dict[str, int] = {
    "n_sig": 8,
    "n_data": 14,
    "n_volte": 3,
    "n_nsa": 3,
    "n_kpi_cells": 10,
    "n_hsbb_flows": 4,
    "n_hsbb_ctrl": 3,
}

UNIFORM_TICK_COUNTS: Dict[str, int] = {k: 1 for k in BASE_TICK_COUNTS}


class TickRateAccumulator:
    """Fractional error-diffusion accumulator supporting weighted or uniform-per-table rates."""

    def __init__(self, scale: float, mode: str = "weighted") -> None:
        self.scale = scale
        self.base_counts = UNIFORM_TICK_COUNTS if mode == "uniform_per_table" else BASE_TICK_COUNTS
        self.acc = {k: 0.5 for k in self.base_counts}

    def next_counts(self) -> Dict[str, int]:
        if self.scale == 1.0:
            return dict(self.base_counts)
        if self.scale <= 0.0:
            return {k: 0 for k in self.base_counts}
        out: Dict[str, int] = {}
        for k, base_v in self.base_counts.items():
            self.acc[k] += base_v * self.scale
            emit = int(self.acc[k])
            self.acc[k] -= emit
            out[k] = emit
        return out


def run_live(
    max_ticks: int = 0,
    interval_sec: float | None = None,
    backfill_ticks: int = 2,
    fresh: bool = False,
    scale: float | None = None,
    duration_sec: float = 0.0,
    rate_mode: str | None = None,
) -> None:
    if interval_sec is None:
        interval_sec = _tick_interval_seconds()
    if scale is None:
        scale = _events_per_tick_scale()
    if rate_mode is None:
        rate_mode = _rate_mode()
    rate_acc = TickRateAccumulator(scale, mode=rate_mode)

    pg = init_postgres_schema(fresh=fresh)
    ref_path = DATA_DIR / "angola_ref_state.json"
    if fresh or not ref_path.exists():
        state = seed_reference_tables(pg)
    else:
        state = json.loads(ref_path.read_text(encoding="utf-8"))

    excel_mirror = LiveExcelMirror(_excel_path(), fresh=fresh) if _mirror_enabled() else None
    gen = NetworkStreamGenerator(pg, state, excel_mirror=excel_mirror)
    stop_flag = {"stop": False}

    def _handle_sig(_sig: int, _frame: Any) -> None:
        stop_flag["stop"] = True

    signal.signal(signal.SIGINT, _handle_sig)

    base_now = datetime.now(timezone.utc)
    for b in range(backfill_ticks, 0, -1):
        ts = base_now - timedelta(minutes=15 * b)
        counts = gen.generate_tick(ts, **rate_acc.next_counts())
        print(f"[NetworkGen backfill -{b*15}m] total_events={sum(counts.values())} | {counts}", flush=True)

    start_wall = time.monotonic()
    next_deadline = start_wall
    tick = 0
    while not stop_flag["stop"]:
        tick += 1
        now = datetime.now(timezone.utc)
        counts = gen.generate_tick(now, **rate_acc.next_counts())
        print(f"[NetworkGen live tick={tick}] total_events={sum(counts.values())} | {counts}", flush=True)
        if max_ticks > 0 and tick >= max_ticks:
            break
        next_deadline += interval_sec
        elapsed = time.monotonic() - start_wall
        if duration_sec > 0 and elapsed >= duration_sec:
            break
        sleep_for = max(0.0, next_deadline - time.monotonic())
        if duration_sec > 0:
            remaining = duration_sec - elapsed
            if remaining <= 0:
                break
            sleep_for = min(sleep_for, remaining)
        if sleep_for > 0:
            time.sleep(sleep_for)
        if duration_sec > 0 and (time.monotonic() - start_wall) >= duration_sec:
            break

    if excel_mirror is not None:
        excel_mirror.close()
    pg.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Continuous Unitel Angola Network Data Generator (Postgres + live Excel)")
    parser.add_argument("--max-ticks", type=int, default=0, help="0 = run continuously until Ctrl+C")
    parser.add_argument("--interval", type=float, default=None, help="Seconds between live ticks (default: TICK_INTERVAL_SECONDS from .env)")
    parser.add_argument("--scale", type=float, default=None, help="Multiplier for events per tick (default: EVENTS_PER_TICK_SCALE from .env)")
    parser.add_argument("--rate-mode", type=str, default=None, choices=["weighted", "uniform_per_table"], help="Rate distribution mode (default: RATE_MODE from .env)")
    parser.add_argument("--backfill", type=int, default=2, help="Initial backfill buckets")
    parser.add_argument("--duration", type=float, default=0.0, help="Optional max wall-clock runtime in seconds (0 = unlimited)")
    parser.add_argument("--fresh", action="store_true", help="Reset Postgres tables and Excel mirror before streaming")
    args = parser.parse_args()
    run_live(
        max_ticks=args.max_ticks,
        interval_sec=args.interval,
        backfill_ticks=args.backfill,
        fresh=args.fresh,
        scale=args.scale,
        duration_sec=args.duration,
        rate_mode=args.rate_mode,
    )
