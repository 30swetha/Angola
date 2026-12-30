"""Unsupervised Anomaly & Fraud Detection (Isolation Forest + Bottleneck Autoencoder).

Inputs:
- Telecom & wallet features
- Network-quality features
- App-usage & catalog anomaly indicators
- Dual segment layer probability vectors (Layer 1 + Layer 2) as separate input groups

Outputs:
- anomaly_score in [0, 1]
- fraud_flag (unsupervised 2-component GMM tail assignment on anomaly scores — no hardcoded rules)
- if_score, ae_recon_error
"""

from __future__ import annotations

import json
import os
from typing import Any, Dict, List

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest
from sklearn.mixture import GaussianMixture
from sklearn.neural_network import MLPRegressor
from sklearn.preprocessing import StandardScaler

from ml.segmentation import NETWORK_APP_FEATURES, TELECOM_FEATURES

MODELS_DIR = os.path.join(os.path.dirname(__file__), "models")
os.makedirs(MODELS_DIR, exist_ok=True)

CATALOG_ANOMALY_FEATURES = [
    "concurrent_streams_diff_locations_cnt",
    "impossible_travel_flag_cnt",
    "geo_ip_vs_sim_mismatch_cnt",
    "device_change_after_sim_swap_cnt",
    "vpn_proxy_detected_cnt",
    "bot_activity_flag_cnt",
    "app_anomaly_score_mean",
]


FEATURE_LABELS: Dict[str, str] = {
    "sim_age_months": "SIM Tenure (Months)",
    "topup_regularity": "Top-up Regularity",
    "avg_monthly_topup_kz": "Monthly Top-up (Kz)",
    "spend_stability": "Spend Stability",
    "airtime_loans_repaid_ratio": "Airtime Loan Repayment Ratio",
    "wallet_level": "Wallet Tier Level",
    "silence_gap_days": "Silence Gap (Days)",
    "spend_trend_30d": "30-Day Spend Trend",
    "microcredit_stacking_count": "Microcredit Stacking Count",
    "avg_throughput_dl_kbps": "Avg Downlink Throughput (kbps)",
    "avg_retrans_pct": "Packet Retransmission (%)",
    "avg_rtt_ms": "Round-Trip Latency (ms)",
    "avg_volte_mos": "VoLTE Voice MOS",
    "rrc_setup_success_pct": "RRC Setup Success (%)",
    "ho_success_pct": "Handover Success (%)",
    "lte_drop_rate_pct": "LTE Flow Drop Rate (%)",
    "nr_5g_offload_ratio": "5G NSA Offload Ratio",
    "cat_share_shopping": "Shopping Share",
    "cat_share_finance": "Finance Share",
    "cat_share_entertainment": "Entertainment Share",
    "cat_share_news": "News Share",
    "cat_share_social": "Social Share",
    "cat_share_gaming": "Gaming Share",
    "cat_share_healthcare": "Healthcare Share",
    "total_app_time_min": "Total App Time (min)",
    "total_app_spend_kz": "Total App Spend (Kz)",
    "cross_app_engagement_breadth": "Cross-App Engagement Breadth",
    "active_app_count": "Active App Count",
    "concurrent_streams_diff_locations_cnt": "Concurrent Streams (Diff Locations)",
    "impossible_travel_flag_cnt": "Impossible Travel Alerts",
    "geo_ip_vs_sim_mismatch_cnt": "Geo-IP vs SIM Country Mismatch",
    "device_change_after_sim_swap_cnt": "Device Change Post-SIM Swap",
    "vpn_proxy_detected_cnt": "VPN / Proxy Detections",
    "bot_activity_flag_cnt": "Automated / Bot Signals",
    "app_anomaly_score_mean": "Mean App Telemetry Anomaly",
}


def _explain_anomalies(X_base: np.ndarray, X_s: np.ndarray, X_hat: np.ndarray, base_cols: List[str], top_k: int = 4) -> List[str]:
    """Compute top contributing feature attributions per subscriber from Autoencoder reconstruction & z-scores."""
    n_base = len(base_cols)
    per_feat_recon = (X_s[:, :n_base] - X_hat[:, :n_base]) ** 2
    per_feat_z = np.abs(X_s[:, :n_base])
    combined_attrib = 0.6 * per_feat_recon + 0.4 * per_feat_z

    reasons_list: List[str] = []
    for i in range(X_base.shape[0]):
        row_scores = combined_attrib[i]
        total = float(np.sum(row_scores)) + 1e-9
        top_idx = np.argsort(-row_scores)[:top_k]
        items = []
        for idx in top_idx:
            col = base_cols[int(idx)]
            items.append({
                "feature": col,
                "label": FEATURE_LABELS.get(col, col),
                "contribution_pct": round(float(row_scores[idx] / total * 100.0), 1),
                "z_score": round(float(X_s[i, idx]), 2),
                "recon_error": round(float(per_feat_recon[i, idx]), 4),
                "value": round(float(X_base[i, idx]), 4),
            })
        reasons_list.append(json.dumps(items))
    return reasons_list


def _build_feature_matrix(df: pd.DataFrame, probs1: np.ndarray, probs2: np.ndarray) -> tuple[np.ndarray, np.ndarray, List[str]]:
    base_cols = TELECOM_FEATURES + NETWORK_APP_FEATURES + CATALOG_ANOMALY_FEATURES
    X_base = df[base_cols].fillna(0.0).to_numpy(dtype=float)
    return X_base, np.hstack([X_base, probs1, probs2]), base_cols


def train_and_score_anomaly(df: pd.DataFrame, probs1: np.ndarray, probs2: np.ndarray) -> Dict[str, Any]:
    X_base, X, base_cols = _build_feature_matrix(df, probs1, probs2)
    scaler = StandardScaler()
    X_s = scaler.fit_transform(X)

    # 1. Isolation Forest
    iso = IsolationForest(n_estimators=250, contamination="auto", random_state=42)
    iso.fit(X_s)
    # decision_function: higher = more normal, negative = more anomalous
    raw_if = -iso.decision_function(X_s)
    if_min, if_max = float(np.percentile(raw_if, 1)), float(np.percentile(raw_if, 99.5))
    if_norm = np.clip((raw_if - if_min) / max(if_max - if_min, 1e-6), 0.0, 1.0)

    # 2. Neural Bottleneck Autoencoder (reconstructs X_s through 10-dim latent bottleneck)
    ae = MLPRegressor(
        hidden_layer_sizes=(32, 10, 32),
        activation="tanh",
        solver="adam",
        alpha=1e-3,
        max_iter=500,
        early_stopping=True,
        random_state=42,
    )
    ae.fit(X_s, X_s)
    X_hat = ae.predict(X_s)
    recon_mse = np.mean((X_s - X_hat) ** 2, axis=1)
    ae_min, ae_max = float(np.percentile(recon_mse, 1)), float(np.percentile(recon_mse, 99.5))
    ae_norm = np.clip((recon_mse - ae_min) / max(ae_max - ae_min, 1e-6), 0.0, 1.0)

    # Combined unsupervised score
    anomaly_score = np.clip(0.5 * if_norm + 0.5 * ae_norm, 0.0, 1.0)
    anomaly_reasons = _explain_anomalies(X_base, X_s, X_hat, base_cols, top_k=4)

    # Unsupervised 2-component GMM on log/logit anomaly distribution to separate tail anomalies
    score_gmm = GaussianMixture(n_components=2, covariance_type="full", random_state=42)
    score_gmm.fit(anomaly_score.reshape(-1, 1))
    anom_comp = int(np.argmax(score_gmm.means_.flatten()))
    tail_probs = score_gmm.predict_proba(anomaly_score.reshape(-1, 1))[:, anom_comp]
    fraud_flag = (tail_probs > 0.5).astype(bool)

    artifact = {
        "scaler": scaler,
        "iso": iso,
        "ae": ae,
        "if_min": if_min,
        "if_max": if_max,
        "ae_min": ae_min,
        "ae_max": ae_max,
        "score_gmm": score_gmm,
        "anom_comp": anom_comp,
    }
    joblib.dump(artifact, os.path.join(MODELS_DIR, "anomaly_ensemble.joblib"))

    return {
        "anomaly_score": np.round(anomaly_score, 4),
        "fraud_flag": fraud_flag,
        "if_score": np.round(if_norm, 4),
        "ae_recon_error": np.round(recon_mse, 5),
        "anomaly_reasons": anomaly_reasons,
        "flagged_count": int(fraud_flag.sum()),
    }


def score_anomaly(df: pd.DataFrame, probs1: np.ndarray, probs2: np.ndarray) -> Dict[str, Any]:
    art = joblib.load(os.path.join(MODELS_DIR, "anomaly_ensemble.joblib"))
    X_base, X, base_cols = _build_feature_matrix(df, probs1, probs2)
    X_s = art["scaler"].transform(X)
    raw_if = -art["iso"].decision_function(X_s)
    if_norm = np.clip((raw_if - art["if_min"]) / max(art["if_max"] - art["if_min"], 1e-6), 0.0, 1.0)
    X_hat = art["ae"].predict(X_s)
    recon_mse = np.mean((X_s - X_hat) ** 2, axis=1)
    ae_norm = np.clip((recon_mse - art["ae_min"]) / max(art["ae_max"] - art["ae_min"], 1e-6), 0.0, 1.0)
    anomaly_score = np.clip(0.5 * if_norm + 0.5 * ae_norm, 0.0, 1.0)
    tail_probs = art["score_gmm"].predict_proba(anomaly_score.reshape(-1, 1))[:, art["anom_comp"]]
    fraud_flag = (tail_probs > 0.5).astype(bool)
    return {
        "anomaly_score": np.round(anomaly_score, 4),
        "fraud_flag": fraud_flag,
        "if_score": np.round(if_norm, 4),
        "ae_recon_error": np.round(recon_mse, 5),
        "anomaly_reasons": _explain_anomalies(X_base, X_s, X_hat, base_cols, top_k=4),
    }
