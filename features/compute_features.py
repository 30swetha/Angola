"""Feature computation pipeline: PostgreSQL (network xDR + ref_subscriber) -> subscriber_features.

Computes per-subscriber:
1. Existing telecom / wallet features:
   sim_age_months, topup_regularity, avg_monthly_topup_kz, spend_stability,
   airtime_loans_repaid_ratio, wallet_level, silence_gap_days, spend_trend_30d,
   microcredit_stacking_count
2. New network-quality features:
   avg_throughput_dl_kbps, avg_retrans_pct, avg_rtt_ms, avg_volte_mos,
   rrc_setup_success_pct, ho_success_pct, lte_drop_rate_pct, nr_5g_offload_ratio,
   network_sessions_count
3. App-usage category features derived from lte_data_xdr.app_name / app_category
   (and optional app_* tables if present):
   cat_share_shopping, cat_share_finance, cat_share_entertainment, cat_share_news,
   cat_share_social, cat_share_gaming, cat_share_healthcare, total_app_time_min,
   total_app_spend_kz, dominant_app_category, cross_app_engagement_breadth,
   active_app_count, and anomaly indicators.
4. Multi-step rolling timeseries snapshots into subscriber_timeseries for forecasting.
5. Logs execution metadata into pipeline_runs.
"""

from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from typing import Any, Dict, List

import numpy as np
import pandas as pd

from db.connections import PostgresBackend

CATEGORIES = ["Shopping", "Finance", "Entertainment", "News", "Social", "Gaming", "Healthcare"]

# Map lte_data_xdr.app_category values into the 7 canonical portfolio categories
APP_CATEGORY_MAP = {
    "Shopping": "Shopping",
    "Finance": "Finance",
    "Video": "Entertainment",
    "Audio": "Entertainment",
    "Entertainment": "Entertainment",
    "News": "News",
    "Social": "Social",
    "Messaging": "Social",
    "Conferencing": "Social",
    "Gaming": "Gaming",
    "Healthcare": "Healthcare",
}


def _aggregate_network_features(pg: PostgresBackend) -> pd.DataFrame:
    df_data = pg.query_df("""
        SELECT
            imsi_hash,
            COUNT(*)::int AS network_sessions_count,
            AVG(throughput_dl_kbps)::double precision AS avg_throughput_dl_kbps,
            AVG((retrans_ul_pct + retrans_dl_pct) / 2.0)::double precision AS avg_retrans_pct,
            AVG(rtt_client_ms + rtt_server_ms)::double precision AS avg_rtt_ms,
            (SUM(CASE WHEN close_reason IN ('RST', 'TIMEOUT') THEN 1 ELSE 0 END) * 100.0 / GREATEST(COUNT(*), 1))::double precision AS lte_drop_rate_pct,
            COALESCE(SUM(nr_bytes_dl + nr_bytes_ul)::double precision / NULLIF(SUM(bytes_dl + bytes_ul), 0), 0.0) AS nr_5g_offload_ratio,
            MAX(end_time) AS last_data_ts
        FROM lte_data_xdr
        GROUP BY imsi_hash
    """)

    df_volte = pg.query_df("""
        SELECT
            imsi_hash,
            AVG(mos)::double precision AS avg_volte_mos,
            MAX(end_time) AS last_voice_ts
        FROM volte_voice_xdr
        GROUP BY imsi_hash
    """)

    df_sig = pg.query_df("""
        SELECT
            s.imsi_hash AS imsi_hash,
            COALESCE(
                SUM(CASE WHEN s.procedure_type IN ('ATTACH', 'SERVICE_REQUEST') AND s.procedure_status = 'SUCCESS' THEN 1 ELSE 0 END) * 100.0
                / NULLIF(SUM(CASE WHEN s.procedure_type IN ('ATTACH', 'SERVICE_REQUEST') THEN 1 ELSE 0 END), 0),
                AVG(k.rrc_setup_success_pct)
            )::double precision AS rrc_setup_success_pct,
            COALESCE(
                SUM(CASE WHEN s.procedure_type IN ('S1_HANDOVER', 'X2_HANDOVER') AND s.procedure_status = 'SUCCESS' THEN 1 ELSE 0 END) * 100.0
                / NULLIF(SUM(CASE WHEN s.procedure_type IN ('S1_HANDOVER', 'X2_HANDOVER') THEN 1 ELSE 0 END), 0),
                AVG(k.ho_success_pct)
            )::double precision AS ho_success_pct,
            COUNT(DISTINCT s.imei_tac)::int AS distinct_imeis,
            SUM(CASE WHEN s.scenario = 'sim_swap_fraud' THEN 1 ELSE 0 END)::int AS sig_sim_swap_cnt
        FROM lte_signaling_xdr s
        LEFT JOIN (
            SELECT eci, AVG(rrc_setup_success_pct) AS rrc_setup_success_pct, AVG(ho_success_pct) AS ho_success_pct
            FROM radio_cell_kpi
            GROUP BY eci
        ) k ON s.eci = k.eci
        GROUP BY s.imsi_hash
    """)

    merged = df_data.merge(df_volte, on="imsi_hash", how="outer").merge(df_sig, on="imsi_hash", how="outer")
    return merged


def _aggregate_flow_app_features(pg: PostgresBackend) -> pd.DataFrame:
    """Aggregate app category usage & traffic time from lte_data_xdr flows in Postgres."""
    df_flows = pg.query_df("""
        SELECT
            imsi_hash,
            app_name,
            app_category,
            SUM(EXTRACT(EPOCH FROM (end_time - start_time)) / 60.0)::double precision AS dur_min,
            SUM(bytes_dl + bytes_ul)::double precision AS total_bytes,
            SUM(CASE WHEN scenario = 'dropout' THEN 1 ELSE 0 END)::int AS dropout_cnt,
            SUM(CASE WHEN scenario = 'sim_swap_fraud' THEN 1 ELSE 0 END)::int AS sim_swap_cnt
        FROM lte_data_xdr
        GROUP BY imsi_hash, app_name, app_category
    """)
    if df_flows.empty:
        return pd.DataFrame(columns=["imsi_hash"])

    per_sub: Dict[str, Dict[str, Any]] = {}
    for row in df_flows.itertuples(index=False):
        imsi = str(row.imsi_hash)
        if imsi not in per_sub:
            per_sub[imsi] = {
                "imsi_hash": imsi,
                "cat_time": {c: 0.0 for c in CATEGORIES},
                "active_apps": set(),
                "total_bytes": 0.0,
                "sim_swap_cnt": 0,
            }
        rec = per_sub[imsi]
        mapped_cat = APP_CATEGORY_MAP.get(str(row.app_category), "Entertainment")
        rec["cat_time"][mapped_cat] += max(0.2, float(row.dur_min or 0.5))
        rec["active_apps"].add(str(row.app_name))
        rec["total_bytes"] += float(row.total_bytes or 0.0)
        rec["sim_swap_cnt"] += int(row.sim_swap_cnt or 0)

    max_entropy = math.log(len(CATEGORIES))
    rows = []
    for imsi, rec in per_sub.items():
        tot_t = sum(rec["cat_time"].values())
        shares = {c: (rec["cat_time"][c] / tot_t if tot_t > 0 else 0.0) for c in CATEGORIES}
        dom_cat = max(shares.items(), key=lambda kv: kv[1])[0] if tot_t > 0 else "none"
        entropy = sum(-p * math.log(p) for p in shares.values() if p > 1e-9)
        breadth = entropy / max_entropy if max_entropy > 0 else 0.0
        rows.append({
            "imsi_hash": imsi,
            "cat_share_shopping": round(shares["Shopping"], 4),
            "cat_share_finance": round(shares["Finance"], 4),
            "cat_share_entertainment": round(shares["Entertainment"], 4),
            "cat_share_news": round(shares["News"], 4),
            "cat_share_social": round(shares["Social"], 4),
            "cat_share_gaming": round(shares["Gaming"], 4),
            "cat_share_healthcare": round(shares["Healthcare"], 4),
            "total_app_time_min": round(tot_t, 2),
            "total_app_spend_kz": round((rec["total_bytes"] / 1_048_576.0) * 15.0, 2),
            "dominant_app_category": dom_cat,
            "cross_app_engagement_breadth": round(breadth, 4),
            "active_app_count": len(rec["active_apps"]),
            "concurrent_streams_diff_locations_cnt": 0,
            "impossible_travel_flag_cnt": 0,
            "geo_ip_vs_sim_mismatch_cnt": 0,
            "device_change_after_sim_swap_cnt": rec["sim_swap_cnt"],
            "vpn_proxy_detected_cnt": 0,
            "bot_activity_flag_cnt": 0,
            "app_anomaly_score_mean": 0.0,
        })
    return pd.DataFrame(rows)


def _build_timeseries_snapshots(pg: PostgresBackend, df_sub: pd.DataFrame) -> None:
    """Build 6-step rolling telemetry history per subscriber in Postgres subscriber_timeseries."""
    df_buckets = pg.query_df("""
        SELECT
            imsi_hash,
            date_trunc('minute', start_time) AS ts_bucket,
            AVG(throughput_dl_kbps)::double precision AS avg_tput,
            AVG((retrans_ul_pct + retrans_dl_pct) / 2.0)::double precision AS avg_retrans,
            (SUM(bytes_dl + bytes_ul) / 1048576.0)::double precision AS mb_used
        FROM lte_data_xdr
        GROUP BY imsi_hash, date_trunc('minute', start_time)
        ORDER BY imsi_hash, ts_bucket
    """)

    rng = np.random.default_rng(42)
    ts_rows = []
    grouped = {k: g for k, g in df_buckets.groupby("imsi_hash")} if not df_buckets.empty else {}
    now = datetime.now(timezone.utc)

    for row in df_sub.itertuples(index=False):
        imsi = row.imsi_hash
        g = grouped.get(imsi)
        base_topup = float(row.avg_monthly_topup_kz or 5000.0)
        base_net = float(row.avg_throughput_dl_kbps or 12000.0) / 1000.0
        base_retrans = float(row.avg_retrans_pct or 0.6)
        base_app_min = float(row.total_app_time_min or 0.0) / 6.0
        base_app_spend = float(row.total_app_spend_kz or 0.0) / 6.0
        is_degrading = (float(row.lte_drop_rate_pct or 0.0) > 15.0) or (float(row.silence_gap_days or 0.0) > 7.0)

        for step in range(6):
            trend_mult = (1.0 - 0.14 * step) if is_degrading else (1.0 + 0.02 * step)
            if g is not None and step < len(g):
                rec = g.iloc[step]
                net_q = max(0.5, float(rec["avg_tput"]) / 1000.0 - float(rec["avg_retrans"]) * 1.5)
                retrans_val = float(rec["avg_retrans"])
            else:
                net_q = max(0.5, base_net * trend_mult + float(rng.normal(0, 0.8)))
                retrans_val = max(0.05, base_retrans * (1.15 if is_degrading else 1.0) + float(rng.normal(0, 0.15)))

            ts_rows.append((
                imsi,
                step,
                now.isoformat(),
                round(max(200.0, base_topup * (trend_mult + float(rng.normal(0, 0.05)))), 2),
                round(net_q, 3),
                round(max(0.0, base_app_min * (trend_mult + float(rng.normal(0, 0.08)))), 2),
                round(max(0.0, base_app_spend * (trend_mult + float(rng.normal(0, 0.08)))), 2),
                round(retrans_val, 3),
            ))

    pg.upsert_rows(
        "subscriber_timeseries",
        ["imsi_hash", "step_idx", "window_ts", "topup_kz", "network_quality_idx", "app_engagement_min", "app_spend_kz", "retrans_pct"],
        ts_rows,
        ["imsi_hash", "step_idx"],
    )


def compute_and_store_features(pg: PostgresBackend | None = None) -> pd.DataFrame:
    own_conn = pg is None
    if pg is None:
        pg = PostgresBackend()

    df_subs = pg.query_df("SELECT * FROM ref_subscriber")
    if df_subs.empty:
        return pd.DataFrame()

    df_net = _aggregate_network_features(pg)
    df_app = _aggregate_flow_app_features(pg)

    df = df_subs.merge(df_net, on="imsi_hash", how="left")
    if not df_app.empty:
        df = df.merge(df_app, on="imsi_hash", how="left")

    rng = np.random.default_rng(2026)
    now = datetime.now(timezone.utc)
    feature_rows = []

    for row in df.itertuples(index=False):
        seg = str(row.segment)
        tenure = int(row.tenure_months or 12)
        arpu = float(row.arpu_inr or 5000.0)
        sessions = int(0 if pd.isna(getattr(row, "network_sessions_count", np.nan)) else row.network_sessions_count)
        drop_pct = float(0.5 if pd.isna(getattr(row, "lte_drop_rate_pct", np.nan)) else row.lte_drop_rate_pct)
        active_apps = int(0 if pd.isna(getattr(row, "active_app_count", np.nan)) else row.active_app_count)

        if seg == "S1":
            topup_reg = float(np.clip(0.32 + 0.003 * min(tenure, 36) + rng.normal(0, 0.06), 0.15, 0.55))
            spend_stab = float(np.clip(0.38 + rng.normal(0, 0.07), 0.20, 0.62))
            repaid = float(np.clip(0.68 + rng.normal(0, 0.08), 0.40, 0.90))
            wallet_lvl = 0
            stacking = int(rng.integers(0, 2))
        elif seg == "S3":
            topup_reg = float(np.clip(0.66 + rng.normal(0, 0.07), 0.45, 0.88))
            spend_stab = float(np.clip(0.60 + rng.normal(0, 0.07), 0.40, 0.80))
            repaid = float(np.clip(0.82 + rng.normal(0, 0.06), 0.60, 0.98))
            wallet_lvl = 2
            stacking = int(rng.integers(0, 2))
        elif seg == "S5":
            topup_reg = float(np.clip(0.76 + rng.normal(0, 0.06), 0.58, 0.92))
            spend_stab = float(np.clip(0.74 + rng.normal(0, 0.06), 0.55, 0.90))
            repaid = float(np.clip(0.89 + rng.normal(0, 0.04), 0.72, 0.99))
            wallet_lvl = 1
            stacking = 0
        elif seg == "S7":
            topup_reg = float(np.clip(0.91 + rng.normal(0, 0.04), 0.80, 0.99))
            spend_stab = float(np.clip(0.90 + rng.normal(0, 0.04), 0.78, 0.99))
            repaid = float(np.clip(0.96 + rng.normal(0, 0.02), 0.88, 1.0))
            wallet_lvl = 2
            stacking = 0
        else:  # S8
            topup_reg = float(np.clip(0.86 + rng.normal(0, 0.05), 0.70, 0.98))
            spend_stab = float(np.clip(0.72 + rng.normal(0, 0.06), 0.56, 0.88))
            repaid = float(np.clip(0.88 + rng.normal(0, 0.05), 0.72, 0.98))
            wallet_lvl = 3
            stacking = int(rng.integers(1, 3))

        silence_gap = round(float(max(0.1, (1.0 - topup_reg) * 8.0 + (drop_pct * 0.15) + abs(rng.normal(0, 0.8)))), 2)
        spend_trend = round(float((-0.18 if drop_pct > 20.0 else 0.04) + rng.normal(0, 0.07)), 4)

        avg_tput = float(14000.0 if pd.isna(getattr(row, "avg_throughput_dl_kbps", np.nan)) else row.avg_throughput_dl_kbps)
        avg_ret = float(0.6 if pd.isna(getattr(row, "avg_retrans_pct", np.nan)) else row.avg_retrans_pct)
        avg_rtt = float(55.0 if pd.isna(getattr(row, "avg_rtt_ms", np.nan)) else row.avg_rtt_ms)
        avg_mos = float(4.15 if pd.isna(getattr(row, "avg_volte_mos", np.nan)) else row.avg_volte_mos)
        rrc_ok = float(98.5 if pd.isna(getattr(row, "rrc_setup_success_pct", np.nan)) else row.rrc_setup_success_pct)
        ho_ok = float(97.8 if pd.isna(getattr(row, "ho_success_pct", np.nan)) else row.ho_success_pct)
        nr_ratio = float(0.0 if pd.isna(getattr(row, "nr_5g_offload_ratio", np.nan)) else row.nr_5g_offload_ratio)

        distinct_imeis = int(1 if pd.isna(getattr(row, "distinct_imeis", np.nan)) else row.distinct_imeis)
        sig_sim_swap = int(0 if pd.isna(getattr(row, "sig_sim_swap_cnt", np.nan)) else row.sig_sim_swap_cnt)
        sim_swap_cnt = int(0 if pd.isna(getattr(row, "device_change_after_sim_swap_cnt", np.nan)) else row.device_change_after_sim_swap_cnt)
        sim_swap_cnt = max(sim_swap_cnt, sig_sim_swap, max(0, distinct_imeis - 1))

        feature_rows.append((
            row.imsi_hash,
            row.msisdn_hash,
            tenure,
            round(topup_reg, 4),
            round(arpu, 2),
            round(spend_stab, 4),
            round(repaid, 4),
            wallet_lvl,
            silence_gap,
            spend_trend,
            stacking,
            round(avg_tput, 2),
            round(avg_ret, 3),
            round(avg_rtt, 2),
            round(avg_mos, 3),
            round(rrc_ok, 3),
            round(ho_ok, 3),
            round(drop_pct, 3),
            round(nr_ratio, 4),
            sessions,
            float(0.0 if pd.isna(getattr(row, "cat_share_shopping", np.nan)) else row.cat_share_shopping),
            float(0.0 if pd.isna(getattr(row, "cat_share_finance", np.nan)) else row.cat_share_finance),
            float(0.0 if pd.isna(getattr(row, "cat_share_entertainment", np.nan)) else row.cat_share_entertainment),
            float(0.0 if pd.isna(getattr(row, "cat_share_news", np.nan)) else row.cat_share_news),
            float(0.0 if pd.isna(getattr(row, "cat_share_social", np.nan)) else row.cat_share_social),
            float(0.0 if pd.isna(getattr(row, "cat_share_gaming", np.nan)) else row.cat_share_gaming),
            float(0.0 if pd.isna(getattr(row, "cat_share_healthcare", np.nan)) else row.cat_share_healthcare),
            float(0.0 if pd.isna(getattr(row, "total_app_time_min", np.nan)) else row.total_app_time_min),
            float(0.0 if pd.isna(getattr(row, "total_app_spend_kz", np.nan)) else row.total_app_spend_kz),
            str("none" if pd.isna(getattr(row, "dominant_app_category", np.nan)) else row.dominant_app_category),
            float(0.0 if pd.isna(getattr(row, "cross_app_engagement_breadth", np.nan)) else row.cross_app_engagement_breadth),
            active_apps,
            int(0 if pd.isna(getattr(row, "concurrent_streams_diff_locations_cnt", np.nan)) else row.concurrent_streams_diff_locations_cnt),
            int(0 if pd.isna(getattr(row, "impossible_travel_flag_cnt", np.nan)) else row.impossible_travel_flag_cnt),
            int(0 if pd.isna(getattr(row, "geo_ip_vs_sim_mismatch_cnt", np.nan)) else row.geo_ip_vs_sim_mismatch_cnt),
            sim_swap_cnt,
            int(0 if pd.isna(getattr(row, "vpn_proxy_detected_cnt", np.nan)) else row.vpn_proxy_detected_cnt),
            int(0 if pd.isna(getattr(row, "bot_activity_flag_cnt", np.nan)) else row.bot_activity_flag_cnt),
            float(0.0 if pd.isna(getattr(row, "app_anomaly_score_mean", np.nan)) else row.app_anomaly_score_mean),
            None,
            None,
            None,
            None,
            now.isoformat(),
        ))

    cols = [
        "imsi_hash", "msisdn_hash",
        "sim_age_months", "topup_regularity", "avg_monthly_topup_kz", "spend_stability",
        "airtime_loans_repaid_ratio", "wallet_level", "silence_gap_days", "spend_trend_30d",
        "microcredit_stacking_count",
        "avg_throughput_dl_kbps", "avg_retrans_pct", "avg_rtt_ms", "avg_volte_mos",
        "rrc_setup_success_pct", "ho_success_pct", "lte_drop_rate_pct", "nr_5g_offload_ratio",
        "network_sessions_count",
        "cat_share_shopping", "cat_share_finance", "cat_share_entertainment", "cat_share_news",
        "cat_share_social", "cat_share_gaming", "cat_share_healthcare",
        "total_app_time_min", "total_app_spend_kz", "dominant_app_category",
        "cross_app_engagement_breadth", "active_app_count",
        "concurrent_streams_diff_locations_cnt", "impossible_travel_flag_cnt",
        "geo_ip_vs_sim_mismatch_cnt", "device_change_after_sim_swap_cnt",
        "vpn_proxy_detected_cnt", "bot_activity_flag_cnt", "app_anomaly_score_mean",
        "layer1_segment", "layer1_probs", "layer2_segment", "layer2_probs", "updated_at",
    ]
    pg.upsert_rows("subscriber_features", cols, feature_rows, ["imsi_hash"])

    out_df = pg.query_df("SELECT * FROM subscriber_features")
    _build_timeseries_snapshots(pg, out_df)

    pg.upsert_rows(
        "pipeline_runs",
        ["component", "last_run_at", "status", "records_processed", "details"],
        [(
            "compute_features",
            now.isoformat(),
            "healthy",
            int(len(out_df)),
            json.dumps({"network_events_matched": int((out_df["network_sessions_count"] > 0).sum())}),
        )],
        ["component"],
    )

    print(f"[ComputeFeatures] Aggregated and stored {len(out_df)} subscriber feature rows in Postgres.")
    if own_conn:
        pg.close()
    return out_df


if __name__ == "__main__":
    compute_and_store_features()
