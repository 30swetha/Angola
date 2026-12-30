"""Self-Supervised Time-Series Forecasting Model.

Pretext self-supervised task:
- Uses multi-step rolling subscriber telemetry windows (`subscriber_timeseries`):
  [topup_kz, network_quality_idx, app_engagement_min, app_spend_kz, retrans_pct]
- Trains a neural sequence predictor (with segment Layer 1 & Layer 2 probabilities)
  to predict step `t` from preceding window `[t-2, t-1]` across all transitions.
- Forecasts next-step trajectories for:
  * app_engagement_delta
  * network_quality_delta
  * spend_delta
- Learns an unsupervised early_warning_score via 2-component GMM on negative
  trajectory + prediction residual features (zero hardcoded rules).
"""

from __future__ import annotations

import os
from typing import Any, Dict, List

import joblib
import numpy as np
import pandas as pd
from sklearn.mixture import GaussianMixture
from sklearn.neural_network import MLPRegressor
from sklearn.preprocessing import StandardScaler

MODELS_DIR = os.path.join(os.path.dirname(__file__), "models")
os.makedirs(MODELS_DIR, exist_ok=True)

TS_COLS = ["topup_kz", "network_quality_idx", "app_engagement_min", "app_spend_kz", "retrans_pct"]


def _build_transitions(
    df_ts: pd.DataFrame,
    imsi_order: List[str],
    probs1: np.ndarray,
    probs2: np.ndarray,
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Build self-supervised (window_t_2, window_t_1, seg_probs -> target_t) pairs."""
    grouped = {k: g.sort_values("step_idx") for k, g in df_ts.groupby("imsi_hash")}
    p1_map = {imsi: probs1[i] for i, imsi in enumerate(imsi_order)}
    p2_map = {imsi: probs2[i] for i, imsi in enumerate(imsi_order)}

    X_train, Y_train = [], []
    X_latest, latest_curr = [], []

    for imsi in imsi_order:
        p1 = p1_map[imsi]
        p2 = p2_map[imsi]
        g = grouped.get(imsi)
        if g is None or len(g) < 3:
            mat = np.zeros((6, len(TS_COLS)), dtype=float)
        else:
            mat = g[TS_COLS].to_numpy(dtype=float)
            if len(mat) < 6:
                pad = np.repeat(mat[-1:], 6 - len(mat), axis=0)
                mat = np.vstack([mat, pad])
            else:
                mat = mat[-6:]

        for t in range(2, len(mat)):
            feat = np.concatenate([mat[t - 2], mat[t - 1], p1, p2])
            X_train.append(feat)
            Y_train.append(mat[t])

        # Latest window [t-2, t-1] -> forecast future t+1 relative to mat[-1]
        X_latest.append(np.concatenate([mat[-2], mat[-1], p1, p2]))
        latest_curr.append(mat[-1])

    return np.array(X_train), np.array(Y_train), np.array(X_latest), np.array(latest_curr)


def train_and_forecast(
    df_sub: pd.DataFrame,
    df_ts: pd.DataFrame,
    probs1: np.ndarray,
    probs2: np.ndarray,
) -> Dict[str, Any]:
    imsi_order = df_sub["imsi_hash"].tolist()
    X_tr, Y_tr, X_cur, curr_state = _build_transitions(df_ts, imsi_order, probs1, probs2)

    x_scaler = StandardScaler()
    y_scaler = StandardScaler()
    X_tr_s = x_scaler.fit_transform(X_tr)
    Y_tr_s = y_scaler.fit_transform(Y_tr)

    forecaster = MLPRegressor(
        hidden_layer_sizes=(64, 32),
        activation="tanh",
        solver="adam",
        alpha=1e-3,
        max_iter=500,
        early_stopping=True,
        random_state=42,
    )
    forecaster.fit(X_tr_s, Y_tr_s)

    # Next-step forecast
    pred_next = y_scaler.inverse_transform(forecaster.predict(x_scaler.transform(X_cur)))

    # Relative deltas for spend, network quality, app engagement
    spend_delta = (pred_next[:, 0] - curr_state[:, 0]) / (np.abs(curr_state[:, 0]) + 100.0)
    net_delta = (pred_next[:, 1] - curr_state[:, 1]) / (np.abs(curr_state[:, 1]) + 1.0)
    app_delta = (pred_next[:, 2] - curr_state[:, 2]) / (np.abs(curr_state[:, 2]) + 1.0)
    retrans_delta = (pred_next[:, 4] - curr_state[:, 4]) / (np.abs(curr_state[:, 4]) + 0.5)

    # Unsupervised early-warning density over downward trajectories + rising retransmissions
    ew_features = np.column_stack([-spend_delta, -net_delta, -app_delta, retrans_delta])
    ew_scaler = StandardScaler()
    ew_s = ew_scaler.fit_transform(ew_features)
    ew_gmm = GaussianMixture(n_components=2, covariance_type="full", random_state=42)
    ew_gmm.fit(ew_s)
    # Identify warning component as the one with higher composite deterioration mean
    warn_comp = int(np.argmax(ew_gmm.means_.mean(axis=1)))
    early_warning = ew_gmm.predict_proba(ew_s)[:, warn_comp]

    artifact = {
        "x_scaler": x_scaler,
        "y_scaler": y_scaler,
        "forecaster": forecaster,
        "ew_scaler": ew_scaler,
        "ew_gmm": ew_gmm,
        "warn_comp": warn_comp,
    }
    joblib.dump(artifact, os.path.join(MODELS_DIR, "self_supervised_forecaster.joblib"))

    return {
        "forecast_app_engagement_delta": np.round(app_delta, 4),
        "forecast_network_quality_delta": np.round(net_delta, 4),
        "forecast_spend_delta": np.round(spend_delta, 4),
        "early_warning_score": np.round(early_warning, 4),
        "high_warning_count": int((early_warning > 0.5).sum()),
    }
