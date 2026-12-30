"""End-to-end ML & RL training/scoring pipeline reading from Postgres subscriber_features.

Runs:
1. Dual Segmentation (Layer 1: HDBSCAN+GMM S1/S3/S5/S7/S8; Layer 2: HDBSCAN+GMM 5 usage segments)
2. Unsupervised Anomaly Detection (Isolation Forest + Neural Autoencoder)
3. Self-Supervised Time-Series Forecasting (Neural Sequence Predictor + Early Warning)
4. PPO Credit Limit & Financing RL Agent (State = telecom + network + app + Layer 1 + Layer 2 + anomaly + forecast)

Persists all outputs into Postgres (`subscriber_features`, `model_outputs`, `loan_decisions`).
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any, Dict

import pandas as pd

from db.connections import PostgresBackend
from ml.anomaly import train_and_score_anomaly
from ml.forecasting import train_and_forecast
from ml.rl_agent import train_and_decide_ppo
from ml.segmentation import train_dual_segmentation


def run_full_ml_pipeline(pg: PostgresBackend | None = None) -> Dict[str, Any]:
    own_conn = pg is None
    if pg is None:
        pg = PostgresBackend()

    df_feat = pg.query_df("SELECT * FROM subscriber_features")
    if df_feat.empty:
        raise RuntimeError("subscriber_features is empty. Run features.compute_features first.")
    df_ref = pg.query_df("SELECT imsi_hash, segment FROM ref_subscriber")
    df_ts = pg.query_df("SELECT * FROM subscriber_timeseries")

    # 1. Dual Segmentation
    seg_res = train_dual_segmentation(df_feat, df_ref_subs=df_ref)
    df_enriched = seg_res["df"]
    probs1 = seg_res["probs1"]
    probs2 = seg_res["probs2"]

    # Update subscriber_features with Layer 1 & Layer 2 segment labels & probabilities
    now_iso = datetime.now(timezone.utc).isoformat()
    seg_updates = [
        (r.imsi_hash, r.layer1_segment, r.layer1_probs, r.layer2_segment, r.layer2_probs, now_iso)
        for r in df_enriched.itertuples(index=False)
    ]
    pg.upsert_rows(
        "subscriber_features",
        ["imsi_hash", "layer1_segment", "layer1_probs", "layer2_segment", "layer2_probs", "updated_at"],
        seg_updates,
        ["imsi_hash"],
    )

    # 2. Unsupervised Anomaly Ensemble (IF + AE)
    anom_res = train_and_score_anomaly(df_enriched, probs1, probs2)

    # 3. Self-Supervised Time-Series Forecaster
    fcst_res = train_and_forecast(df_enriched, df_ts, probs1, probs2)

    # 4. PPO RL Agent
    ppo_res = train_and_decide_ppo(df_enriched, probs1, probs2, anom_res, fcst_res, epochs=160)

    # 5. Persist model_outputs & loan_decisions in Postgres
    model_rows = []
    loan_rows = []
    model_version = "v2.0-hdbscan-gmm-if-ae-ssforecast-ppo"
    for i, r in enumerate(df_enriched.itertuples(index=False)):
        imsi = r.imsi_hash
        l1 = r.layer1_segment
        l2 = r.layer2_segment
        a_score = float(anom_res["anomaly_score"][i])
        f_flag = bool(anom_res["fraud_flag"][i])
        if_s = float(anom_res["if_score"][i])
        ae_e = float(anom_res["ae_recon_error"][i])
        a_reasons = str(anom_res["anomaly_reasons"][i])
        f_app = float(fcst_res["forecast_app_engagement_delta"][i])
        f_net = float(fcst_res["forecast_network_quality_delta"][i])
        f_spd = float(fcst_res["forecast_spend_delta"][i])
        ew_s = float(fcst_res["early_warning_score"][i])
        act = int(ppo_res["rl_action"][i])
        act_lbl = str(ppo_res["rl_action_label"][i])
        lim = float(ppo_res["rl_credit_limit_kz"][i])
        term = int(ppo_res["rl_recommended_term_months"][i])
        act_probs = str(ppo_res["rl_action_probs"][i])
        val_est = float(ppo_res["rl_value_estimate"][i])

        model_rows.append((
            imsi, l1, l2, a_score, f_flag, if_s, ae_e, a_reasons,
            f_app, f_net, f_spd, ew_s,
            act, act_lbl, lim, term, act_probs, val_est, model_version, now_iso,
        ))
        loan_rows.append((
            f"DEC-{imsi[:16]}", imsi, l1, l2, a_score, f_flag, ew_s,
            act_lbl, lim, term,
            "DECLINED" if act == 0 else "PRE_APPROVED",
            now_iso,
        ))

    pg.upsert_rows(
        "model_outputs",
        [
            "imsi_hash", "layer1_segment", "layer2_segment", "anomaly_score", "fraud_flag",
            "if_score", "ae_recon_error", "anomaly_reasons", "forecast_app_engagement_delta",
            "forecast_network_quality_delta", "forecast_spend_delta", "early_warning_score",
            "rl_action", "rl_action_label", "rl_credit_limit_kz", "rl_recommended_term_months",
            "rl_action_probs", "rl_value_estimate", "model_version", "scored_at",
        ],
        model_rows,
        ["imsi_hash"],
    )
    pg.upsert_rows(
        "loan_decisions",
        [
            "decision_id", "imsi_hash", "layer1_segment", "layer2_segment",
            "anomaly_score", "fraud_flag", "early_warning_score",
            "rl_action_label", "approved_limit_kz", "recommended_term_months",
            "decision_status", "decided_at",
        ],
        loan_rows,
        ["decision_id"],
    )

    n_scored = int(len(df_enriched))
    pg.upsert_rows(
        "pipeline_runs",
        ["component", "last_run_at", "status", "records_processed", "details"],
        [
            ("layer1_segmentation", now_iso, "healthy", n_scored, json.dumps({"clusters": seg_res["hdb1_clusters"], "distribution": seg_res["layer1_counts"]})),
            ("layer2_segmentation", now_iso, "healthy", n_scored, json.dumps({"clusters": seg_res["hdb2_clusters"], "distribution": seg_res["layer2_counts"]})),
            ("anomaly_model", now_iso, "healthy", n_scored, json.dumps({"flagged_count": anom_res["flagged_count"]})),
            ("forecasting_model", now_iso, "healthy", n_scored, json.dumps({"high_warning_count": fcst_res["high_warning_count"]})),
            ("rl_agent", now_iso, "healthy", n_scored, json.dumps({"action_distribution": ppo_res["action_distribution"]})),
        ],
        ["component"],
    )

    summary = {
        "subscribers_scored": len(df_enriched),
        "layer1_distribution": seg_res["layer1_counts"],
        "layer2_distribution": seg_res["layer2_counts"],
        "hdbscan_layer1_clusters": seg_res["hdb1_clusters"],
        "hdbscan_layer2_clusters": seg_res["hdb2_clusters"],
        "anomaly_flagged_count": anom_res["flagged_count"],
        "high_early_warning_count": fcst_res["high_warning_count"],
        "ppo_action_distribution": ppo_res["action_distribution"],
        "model_version": model_version,
    }
    print("[ML Pipeline] Complete:", json.dumps(summary, indent=2))
    if own_conn:
        pg.close()
    return summary


if __name__ == "__main__":
    run_full_ml_pipeline()
