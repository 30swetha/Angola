"""Continuous real-time per-app usage event generator for all 14 apps + session tables.

Generates EVERY field in every uploaded Excel catalog and newly authored markdown
catalogs (4,893 fields total across 16 tables), writing one table per app to ClickHouse:
- Shopping: app_amazon (848 fields)
- Finance: app_gopay (349), app_linkaja (350)
- Entertainment: app_youtube (562), app_netflix (565), app_spotify (735),
                 app_youtube_sessions (18), app_netflix_sessions (22)
- News: app_bbc (313), app_cnn (313)
- Social Media: app_facebook (165), app_instagram (165)
- Gaming: app_free_fire (126), app_candy_crush (126)
- Healthcare & IoT: app_fittrack_health (118), app_fitwatch_iot (118)
"""

from __future__ import annotations

import argparse
import json
import random
import signal
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List

from catalogs.loader import AppCatalog, FieldSpec, load_all_app_catalogs
from db.connections import DATA_DIR, ClickHouseBackend
from db.init_db import init_all_databases
from generator.angola_ref import seed_reference_tables

# Apps eligible per Segment Layer 1 profile (S1 cash-only button phone uses NONE)
SEGMENT_APP_POOL: Dict[str, List[str]] = {
    "S1": [],
    "S3": ["youtube", "spotify", "facebook", "instagram", "free_fire", "candy_crush", "bbc", "cnn", "gopay"],
    "S5": ["amazon", "gopay", "linkaja", "youtube", "netflix", "bbc", "cnn", "spotify", "facebook", "fittrack_health"],
    "S7": [
        "amazon", "gopay", "linkaja", "youtube", "netflix", "bbc", "cnn",
        "spotify", "facebook", "instagram", "fittrack_health", "fitwatch_iot",
    ],
    "S8": ["gopay", "linkaja", "amazon", "facebook", "instagram", "youtube", "spotify", "bbc", "candy_crush"],
}

ARCHETYPE_CATEGORY_BOOST: Dict[str, Dict[str, float]] = {
    "streaming_social": {"Entertainment": 3.5, "Social": 3.2, "News": 1.2, "Shopping": 0.7, "Finance": 0.6, "Gaming": 0.7, "Healthcare": 0.5},
    "shopper": {"Shopping": 4.0, "Finance": 1.8, "Social": 1.3, "Entertainment": 1.0, "News": 0.8, "Gaming": 0.4, "Healthcare": 0.6},
    "gamer": {"Gaming": 4.5, "Entertainment": 1.8, "Social": 1.4, "Shopping": 0.6, "Finance": 0.7, "News": 0.5, "Healthcare": 0.4},
    "health": {"Healthcare": 4.5, "News": 1.6, "Entertainment": 1.1, "Shopping": 1.0, "Finance": 1.0, "Social": 0.7, "Gaming": 0.3},
    "finance_power": {"Finance": 4.2, "Shopping": 1.8, "News": 1.4, "Social": 1.0, "Entertainment": 0.8, "Healthcare": 0.7, "Gaming": 0.3},
}

APP_SNI = {
    "amazon": "api.amazon.com",
    "gopay": "api.gopay.co.id",
    "linkaja": "api.linkaja.id",
    "youtube": "youtubei.googleapis.com",
    "netflix": "appboot.netflix.com",
    "spotify": "spclient.wg.spotify.com",
    "bbc": "rms.api.bbc.co.uk",
    "cnn": "api.cnn.io",
    "facebook": "graph.facebook.com",
    "instagram": "i.instagram.com",
    "free_fire": "ff.garena.com",
    "candy_crush": "king.com",
    "fittrack_health": "api.fittrack.ao",
    "fitwatch_iot": "iot.fitwatch.ao",
    "youtube_sessions": "googlevideo.com",
    "netflix_sessions": "nflxvideo.net",
}


class AppUsageStreamGenerator:
    """Synthesizes complete rows covering every catalog field per app."""

    def __init__(self, ch: ClickHouseBackend, state: Dict[str, Any], seed: int = 101) -> None:
        self.ch = ch
        self.rng = random.Random(seed)
        self.catalogs = load_all_app_catalogs()
        self.subscribers = [s for s in state["subscribers"] if s["segment"] != "S1"]
        self.cell_by_eci = {c[0]: c for c in state["cells"]}
        self.session_seq = 1000

    def _choose_app_for_subscriber(self, sub: Dict[str, Any]) -> str | None:
        allowed = SEGMENT_APP_POOL.get(sub["segment"], [])
        if not allowed:
            return None
        arch_boost = ARCHETYPE_CATEGORY_BOOST.get(sub.get("l2_archetype", "streaming_social"), {})
        weights = [arch_boost.get(self.catalogs[a].app_category, 1.0) for a in allowed]
        return self.rng.choices(allowed, weights=weights, k=1)[0]

    def _build_sub_context(self, sub: Dict[str, Any], app_key: str, now: datetime) -> Dict[str, Any]:
        cell = self.cell_by_eci[sub["primary_eci"]]
        scen = sub.get("scenario_tag", "normal")
        arch = sub.get("l2_archetype", "streaming_social")
        cat = self.catalogs[app_key].app_category
        is_boosted_cat = ARCHETYPE_CATEGORY_BOOST.get(arch, {}).get(cat, 1.0) >= 2.5

        dur_sec = self.rng.randint(480, 3600) if is_boosted_cat else self.rng.randint(90, 900)
        start_ts = now - timedelta(seconds=dur_sec)
        acct_created = now - timedelta(days=max(30, sub["tenure_months"] * 30))

        bad_net = scen == "dropout" or (self.rng.random() < 0.04)
        tput_kbps = self.rng.randint(350, 1800) if bad_net else (
            self.rng.randint(15000, 65000) if sub["plan_5g"] else self.rng.randint(3500, 22000)
        )
        retrans = round(self.rng.uniform(2.8, 9.5), 2) if bad_net else round(self.rng.uniform(0.05, 1.2), 2)
        ping_ms = self.rng.randint(95, 280) if bad_net else self.rng.randint(18, 55)
        rebuffers = self.rng.randint(2, 7) if bad_net else (0 if self.rng.random() < 0.88 else 1)

        # Spend calibration in Kz
        base_spend = sub["arpu_kz"] * (0.35 if is_boosted_cat else 0.10)
        tx_amount = round(max(250.0, base_spend * self.rng.uniform(0.4, 1.6)), 2)

        # Anomaly flags aligned with subscriber scenario tag
        sim_swap = scen == "sim_swap_fraud"
        imp_travel = scen == "impossible_travel"
        bot_like = (scen == "sim_swap_fraud" and self.rng.random() < 0.35)
        anom_score = round(
            self.rng.uniform(0.72, 0.98) if (sim_swap or imp_travel) else self.rng.uniform(0.01, 0.16),
            3,
        )

        return {
            "sub": sub,
            "cell": cell,
            "app_key": app_key,
            "app_cat": cat,
            "now": now,
            "start_ts": start_ts,
            "end_ts": now,
            "acct_created": acct_created,
            "dur_sec": dur_sec,
            "tput_kbps": tput_kbps,
            "retrans": retrans,
            "ping_ms": ping_ms,
            "rebuffers": rebuffers,
            "tx_amount": tx_amount,
            "sim_swap": sim_swap,
            "imp_travel": imp_travel,
            "bot_like": bot_like,
            "anom_score": anom_score,
            "scen": scen,
            "session_id": f"SESS-{uuid.uuid4().hex[:12].upper()}",
            "user_id": f"U{1000 + sub['idx']:04d}",
            "sni": APP_SNI.get(app_key, "app.unitel.ao"),
            "is_boosted": is_boosted_cat,
        }

    def _synth_value(self, f: FieldSpec, ctx: Dict[str, Any]) -> Any:
        col = f.column_name.lower()
        orig = f.original_name.lower()
        ch_type = f.ch_type
        sub = ctx["sub"]
        cell = ctx["cell"]

        # Envelope / shared identifiers
        if orig in ("imsi_hash",):
            return sub["imsi_hash"]
        if orig in ("msisdn_hash",):
            return sub["msisdn_hash"]
        if orig in ("msisdn", "account_phone", "phone_number"):
            return f"+244923{sub['idx']:06d}"
        if orig in ("imei_tac",):
            return sub["imei_tac"]
        if orig in ("imeisv",):
            return sub["imeisv"]
        if orig in ("user_id", "customer_id", "player_id"):
            return ctx["user_id"]
        if orig in ("session_id",):
            return ctx["session_id"]
        if orig in ("device_id", "phone_device_id", "wearable_device_id"):
            return f"DEV-{sub['imei_tac']}-{sub['idx']:04d}"
        if orig in ("device_make", "phone_make"):
            return sub["device_make"]
        if orig in ("device_model", "phone_model"):
            return sub["device_model"]
        if orig in ("eci", "cell_id"):
            return cell[0] if ch_type in ("Int64", "Int32") else f"CELL-{cell[0]}"
        if orig in ("tracking_area_code", "tac_lac"):
            return cell[3] if ch_type in ("Int64", "Int32") else str(cell[3])
        if orig in ("province", "region", "home_city", "city"):
            return sub["home_city"]
        if orig in ("country_code", "country", "sim_country"):
            return "AO"
        if orig in ("currency", "preferred_currency"):
            return "AOA"
        if orig in ("language", "primary_language", "preferred_language", "audio_language", "subtitle_language"):
            return self.rng.choice(["pt", "en"])
        if orig in ("sni_domain", "dns_query_domain"):
            return ctx["sni"]
        if orig == "access_tech" or orig == "network_type":
            return "5G_NSA" if (sub["plan_5g"] and cell[15]) else "4G_LTE"
        if orig in ("roaming_flag", "is_roaming"):
            return 1 if sub["roaming_flag"] else 0

        # Explicit anomaly & fraud flags (present across uploaded + new catalogs)
        if "concurrent_streams_diff_locations" in orig:
            return 1 if (ctx["imp_travel"] or (ctx["sim_swap"] and self.rng.random() < 0.4)) else 0
        if "impossible_travel" in orig or "impossible_step_velocity" in orig:
            return 1 if ctx["imp_travel"] else 0
        if "geo_ip_vs_sim" in orig:
            return 1 if (ctx["imp_travel"] or (ctx["sim_swap"] and self.rng.random() < 0.5)) else 0
        if "device_change_after_sim_swap" in orig:
            return 1 if ctx["sim_swap"] else 0
        if "vpn_proxy" in orig:
            return 1 if (ctx["imp_travel"] or self.rng.random() < 0.02) else 0
        if "bot_" in orig or "anti_cheat" in orig or "gps_spoofing" in orig:
            return 1 if ctx["bot_like"] else 0
        if "account_sharing" in orig or "account_takeover" in orig or "fraud" in orig:
            return 1 if (ctx["sim_swap"] or ctx["imp_travel"]) and self.rng.random() < 0.6 else 0
        if "anomaly_score" in orig:
            return ctx["anom_score"]

        # Network & QoE metrics
        if "throughput" in orig or "bitrate" in orig or "speed_mbps" in orig:
            if "mbps" in orig:
                return round(ctx["tput_kbps"] / 1000.0, 2)
            return ctx["tput_kbps"]
        if "retrans" in orig or "packet_loss" in orig or "frame_drop" in orig:
            return ctx["retrans"]
        if "ping" in orig or "rtt" in orig or "dns_latency" in orig:
            return ctx["ping_ms"]
        if "ttfb" in orig or "handshake" in orig or "startup_delay" in orig:
            return ctx["ping_ms"] * 3
        if "rebuffer" in orig or "buffering" in orig:
            return ctx["rebuffers"]
        if "rsrp" in orig:
            return round(self.rng.uniform(-108.0, -78.0), 1)
        if "rsrq" in orig:
            return round(self.rng.uniform(-14.0, -6.5), 1)
        if "sinr" in orig:
            return round(self.rng.uniform(4.0, 24.0), 1)
        if "cqi" in orig:
            return round(self.rng.uniform(7.0, 14.5), 1)
        if "mos" in orig or "qoe" in orig:
            return round(max(1.5, min(4.8, 4.4 - ctx["retrans"] * 0.2)), 2)
        if "bytes_down" in orig or "bytes_dl" in orig:
            return int(ctx["tput_kbps"] * 125 * min(ctx["dur_sec"], 300) * 0.3)
        if "bytes_up" in orig or "bytes_ul" in orig:
            return int(ctx["tput_kbps"] * 25 * min(ctx["dur_sec"], 300) * 0.2)
        if "data_used_mb" in orig:
            return round((ctx["tput_kbps"] * 125 * ctx["dur_sec"] * 0.25) / (1024 * 1024), 2)

        # Duration / watch / spend / biometrics
        if "session_duration" in orig or "duration_sec" in orig or "watch_duration_sec" in orig:
            return ctx["dur_sec"]
        if "watch_time_min" in orig or "listen_duration" in orig or "active_minutes" in orig:
            return max(1, ctx["dur_sec"] // 60)
        if any(k in orig for k in ("amount", "spend", "price", "balance", "fee", "revenue", "value", "total")):
            if ch_type in ("Float64", "Int64", "Int32"):
                return ctx["tx_amount"] if ch_type == "Float64" else int(ctx["tx_amount"])
        if "steps" in orig:
            return self.rng.randint(3500, 14500) if ctx["is_boosted"] else self.rng.randint(1500, 6500)
        if "hr_bpm" in orig:
            return self.rng.randint(56, 78) if "resting" in orig else self.rng.randint(72, 158)
        if "sleep_duration_min" in orig:
            return self.rng.randint(340, 490)
        if "battery_pct" in orig:
            return self.rng.randint(25, 98)

        # Generic type-based synthesis
        if ch_type == "DateTime64(3)":
            if "created" in orig or "install" in orig or "start_date" in orig:
                return ctx["acct_created"]
            if "start" in orig:
                return ctx["start_ts"]
            return ctx["end_ts"]
        if ch_type == "Date":
            return ctx["now"].date()
        if ch_type == "UInt8":
            if "verified" in orig or "active" in orig or "enabled" in orig or "completed" in orig:
                return 1 if self.rng.random() < 0.85 else 0
            return 1 if self.rng.random() < 0.25 else 0
        if ch_type in ("Int32", "Int64"):
            if "age" in orig:
                return self.rng.randint(18, 55)
            if "count" in orig or "num" in orig:
                return self.rng.randint(0, 12)
            if "pct" in orig or "rate" in orig:
                return self.rng.randint(10, 95)
            return self.rng.randint(1, 500)
        if ch_type == "Float64":
            if "pct" in orig or "rate" in orig or "score" in orig or "ratio" in orig:
                return round(self.rng.uniform(0.05, 0.95), 3)
            return round(self.rng.uniform(1.0, 250.0), 2)
        if ch_type == "Array(String)":
            return ["music", "news", "finance"]
        if ch_type == "LowCardinality(String)":
            return self.rng.choice(["active", "standard", "mobile", "auto"])
        if "id" in orig:
            return f"{col[:6].upper()}-{uuid.uuid4().hex[:10]}"
        if "email" in orig:
            return f"user{sub['idx']}@unitel.ao"
        return f"{ctx['app_key']}_{orig[:16]}"

    def _generate_youtube_session_row(self, sub: Dict[str, Any], now: datetime) -> List[Any]:
        self.session_seq += 1
        cell = self.cell_by_eci[sub["primary_eci"]]
        ctype = "Postpaid" if sub["charging_type"] == "postpaid" else "Prepaid"
        if sub["segment"] == "S7" and sub["arpu_kz"] > 80000:
            ctype = "VIP"
        content_t = self.rng.choice(["Video", "Shorts", "Live"])
        vid_len = None if content_t == "Shorts" else self.rng.randint(4, 65)
        watch_min = self.rng.randint(1, 25) if content_t == "Shorts" else self.rng.randint(2, vid_len)
        bad = sub["scenario_tag"] == "dropout"
        speed = round(self.rng.uniform(1.2, 3.8), 1) if bad else round(self.rng.uniform(6.0, 42.0), 1)
        data_mb = round(watch_min * speed * 1.4, 1)
        prem = "Yes" if (sub["segment"] == "S7" and self.rng.random() < 0.5) else "No"
        ads = 0 if prem == "Yes" else self.rng.randint(1, 6)
        net_type = "5G NSA" if (sub["plan_5g"] and cell[15]) else "4G"
        return [
            now, sub["imsi_hash"], sub["msisdn_hash"], sub["scenario_tag"],
            f"YT{self.session_seq}", f"U{1000+sub['idx']:04d}", ctype,
            now - timedelta(minutes=watch_min), content_t,
            self.rng.choice(["Sports", "Music", "Tech", "Vlogs", "News", "Gaming"]),
            vid_len or 0, watch_min,
            "360p" if bad else self.rng.choice(["720p", "1080p", "480p"]),
            "Mobile", net_type, speed, data_mb,
            self.rng.randint(2, 6) if bad else (0 if self.rng.random() < 0.85 else 1),
            prem, ads, sub["home_city"], f"CELL-{cell[0]}",
        ]

    def _generate_netflix_session_row(self, sub: Dict[str, Any], now: datetime) -> List[Any]:
        self.session_seq += 1
        cell = self.cell_by_eci[sub["primary_eci"]]
        ctype = "Postpaid" if sub["charging_type"] == "postpaid" else "Prepaid"
        ttype = self.rng.choice(["Movie", "Series episode"])
        tlen = self.rng.randint(85, 145) if ttype == "Movie" else self.rng.randint(35, 62)
        wmin = self.rng.randint(15, tlen)
        bad = sub["scenario_tag"] == "dropout"
        speed = round(self.rng.uniform(2.0, 5.5), 1) if bad else round(self.rng.uniform(8.0, 55.0), 1)
        data_mb = round(wmin * speed * 1.8, 1)
        net_type = "5G NSA" if (sub["plan_5g"] and cell[15]) else self.rng.choice(["4G", "HSBB"])
        return [
            now, sub["imsi_hash"], sub["msisdn_hash"], sub["scenario_tag"],
            f"NF{self.session_seq}", f"U{1000+sub['idx']:04d}", ctype,
            now - timedelta(minutes=wmin), ttype,
            self.rng.choice(["Drama", "Action", "Comedy", "Documentary", "Kids", "Thriller"]),
            "Not applicable" if ttype == "Movie" else f"S{self.rng.randint(1,5)} E{self.rng.randint(1,10)}",
            tlen, wmin,
            "SD" if bad else self.rng.choice(["HD", "4K", "SD"]),
            self.rng.choice(["Basic", "Standard", "Premium"]),
            self.rng.choice(["Adult", "Kids"]),
            self.rng.choice(["Mobile", "Smart TV", "Laptop"]),
            net_type, speed, data_mb,
            self.rng.randint(2, 5) if bad else (0 if self.rng.random() < 0.9 else 1),
            self.rng.choice(["Portuguese", "English"]),
            self.rng.choice(["Portuguese", "English", "Off"]),
            "No", sub["home_city"], f"CELL-{cell[0]}",
        ]

    def generate_tick(self, now: datetime, events_per_tick: int = 180) -> Dict[str, int]:
        batches: Dict[str, List[List[Any]]] = {k: [] for k in self.catalogs}
        for _ in range(events_per_tick):
            sub = self.rng.choice(self.subscribers)
            app_key = self._choose_app_for_subscriber(sub)
            if not app_key:
                continue
            cat = self.catalogs[app_key]
            ctx = self._build_sub_context(sub, app_key, now)

            existing = {f.column_name for f in cat.fields}
            row: List[Any] = []
            if "event_ts" not in existing:
                row.append(now)
            if "imsi_hash" not in existing:
                row.append(sub["imsi_hash"])
            if "msisdn_hash" not in existing:
                row.append(sub["msisdn_hash"])
            if "scenario" not in existing:
                row.append(ctx["scen"])
            for f in cat.fields:
                row.append(self._synth_value(f, ctx))
            batches[app_key].append(row)

            # Also emit exact session-row table records for YouTube / Netflix
            if app_key == "youtube":
                batches["youtube_sessions"].append(self._generate_youtube_session_row(sub, now))
            elif app_key == "netflix":
                batches["netflix_sessions"].append(self._generate_netflix_session_row(sub, now))

        counts: Dict[str, int] = {}
        for app_key, rows in batches.items():
            if not rows:
                continue
            cat = self.catalogs[app_key]
            existing = {f.column_name for f in cat.fields}
            cols: List[str] = []
            if "event_ts" not in existing:
                cols.append("event_ts")
            if "imsi_hash" not in existing:
                cols.append("imsi_hash")
            if "msisdn_hash" not in existing:
                cols.append("msisdn_hash")
            if "scenario" not in existing:
                cols.append("scenario")
            cols.extend(f.column_name for f in cat.fields)
            counts[cat.table_name] = self.ch.insert_rows(cat.table_name, cols, rows)
        return counts


def run_live(max_ticks: int = 0, interval_sec: float = 2.0, backfill_ticks: int = 6, events_per_tick: int = 200) -> None:
    ch, pg = init_all_databases()
    ref_path = DATA_DIR / "angola_ref_state.json"
    if not ref_path.exists():
        state = seed_reference_tables(pg)
    else:
        state = json.loads(ref_path.read_text(encoding="utf-8"))

    gen = AppUsageStreamGenerator(ch, state)
    stop_flag = {"stop": False}

    def _handle_sig(_sig: int, _frame: Any) -> None:
        stop_flag["stop"] = True

    signal.signal(signal.SIGINT, _handle_sig)

    base_now = datetime.now(timezone.utc).replace(tzinfo=None)
    for b in range(backfill_ticks, 0, -1):
        ts = base_now - timedelta(minutes=15 * b)
        counts = gen.generate_tick(ts, events_per_tick=events_per_tick)
        print(f"[AppGen backfill -{b*15}m] total_events={sum(counts.values())} tables={len(counts)}")

    tick = 0
    while not stop_flag["stop"]:
        tick += 1
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        counts = gen.generate_tick(now, events_per_tick=events_per_tick)
        print(f"[AppGen live tick={tick}] total_events={sum(counts.values())} tables={len(counts)}")
        if max_ticks > 0 and tick >= max_ticks:
            break
        time.sleep(interval_sec)

    ch.close()
    pg.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Continuous Per-App Usage Data Generator")
    parser.add_argument("--max-ticks", type=int, default=0, help="0 = run continuously until Ctrl+C")
    parser.add_argument("--interval", type=float, default=2.0, help="Seconds between live ticks")
    parser.add_argument("--backfill", type=int, default=6, help="Initial backfill ticks")
    parser.add_argument("--events-per-tick", type=int, default=200, help="Events per tick")
    args = parser.parse_args()
    run_live(
        max_ticks=args.max_ticks,
        interval_sec=args.interval,
        backfill_ticks=args.backfill,
        events_per_tick=args.events_per_tick,
    )
