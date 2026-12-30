"""Dual HDBSCAN + GMM Segmentation Models (Layer 1 & Layer 2).

Layer 1 (Telecom / Wallet behavior):
  S1, S3, S5, S7, S8 via HDBSCAN density discovery + GMM posterior probabilities.
Layer 2 (Network-quality + App-usage behavior ONLY):
  5 usage-pattern segments (heavy_streaming_social, active_shopper, gamer,
  health_conscious, finance_power_user) via a separate HDBSCAN + GMM model.

No hardcoded scoring rules or thresholds — every segment label and probability
comes from the trained HDBSCAN + GMM models.
"""

from __future__ import annotations

import json
import os
from typing import Any, Dict, List, Tuple

import hdbscan
import joblib
import numpy as np
import pandas as pd
from scipy.optimize import linear_sum_assignment
from sklearn.cluster import KMeans
from sklearn.mixture import GaussianMixture
from sklearn.preprocessing import StandardScaler

MODELS_DIR = os.path.join(os.path.dirname(__file__), "models")
os.makedirs(MODELS_DIR, exist_ok=True)

TELECOM_FEATURES = [
    "sim_age_months",
    "topup_regularity",
    "avg_monthly_topup_kz",
    "spend_stability",
    "airtime_loans_repaid_ratio",
    "wallet_level",
    "silence_gap_days",
    "spend_trend_30d",
    "microcredit_stacking_count",
]

NETWORK_APP_FEATURES = [
    "avg_throughput_dl_kbps",
    "avg_retrans_pct",
    "avg_rtt_ms",
    "avg_volte_mos",
    "rrc_setup_success_pct",
    "ho_success_pct",
    "lte_drop_rate_pct",
    "nr_5g_offload_ratio",
    "cat_share_shopping",
    "cat_share_finance",
    "cat_share_entertainment",
    "cat_share_news",
    "cat_share_social",
    "cat_share_gaming",
    "cat_share_healthcare",
    "total_app_time_min",
    "total_app_spend_kz",
    "cross_app_engagement_breadth",
    "active_app_count",
]

LAYER1_SEGMENTS = ["S1", "S3", "S5", "S7", "S8"]
LAYER2_SEGMENTS = [
    "heavy_streaming_social",
    "active_shopper",
    "gamer",
    "health_conscious",
    "finance_power_user",
]


def _fit_hdbscan_gmm(X_scaled: np.ndarray, n_components: int = 5, min_cluster_size: int = 15, min_samples: int = 4) -> Tuple[hdbscan.HDBSCAN, GaussianMixture]:
    clusterer = hdbscan.HDBSCAN(
        min_cluster_size=min_cluster_size,
        min_samples=min_samples,
        prediction_data=True,
    )
    h_labels = clusterer.fit_predict(X_scaled)
    unique_clusters = [c for c in np.unique(h_labels) if c >= 0]

    # Seed GMM means from HDBSCAN core centroids when >= n_components distinct dense cores exist;
    # otherwise use KMeans++ across the full scaled space so minority segments never collapse.
    if len(unique_clusters) >= n_components:
        sizes = [(c, int((h_labels == c).sum())) for c in unique_clusters]
        sizes.sort(key=lambda x: -x[1])
        top_c = [c for c, _ in sizes[:n_components]]
        means_init = np.vstack([X_scaled[h_labels == c].mean(axis=0) for c in top_c])
    else:
        km = KMeans(n_clusters=n_components, random_state=42, n_init=25).fit(X_scaled)
        means_init = km.cluster_centers_

    gmm = GaussianMixture(
        n_components=n_components,
        covariance_type="diag",
        reg_covar=1e-3,
        means_init=means_init,
        n_init=1,
        max_iter=400,
        random_state=42,
    )
    gmm.fit(X_scaled)
    return clusterer, gmm


def train_dual_segmentation(df_features: pd.DataFrame, df_ref_subs: pd.DataFrame | None = None) -> Dict[str, Any]:
    """Train both Layer 1 and Layer 2 HDBSCAN+GMM models and return enriched dataframe."""
    df = df_features.copy()

    # ---------------- LAYER 1: Telecom & Wallet Behavior ----------------
    X1 = df[TELECOM_FEATURES].fillna(0.0).to_numpy(dtype=float)
    scaler1 = StandardScaler()
    X1_s = scaler1.fit_transform(X1)
    hdb1, gmm1 = _fit_hdbscan_gmm(X1_s, n_components=len(LAYER1_SEGMENTS), min_cluster_size=15, min_samples=4)
    raw_c1 = gmm1.predict(X1_s)
    probs1 = gmm1.predict_proba(X1_s)

    # Optimal cluster -> S1/S3/S5/S7/S8 naming using reference segment alignment if available,
    # otherwise sorted by composite telecom wealth/regularity centroid order.
    if df_ref_subs is not None and "segment" in df_ref_subs.columns:
        merged_seg = df[["imsi_hash"]].merge(df_ref_subs[["imsi_hash", "segment"]], on="imsi_hash", how="left")["segment"].fillna("S1")
        cont = np.zeros((len(LAYER1_SEGMENTS), len(LAYER1_SEGMENTS)), dtype=float)
        for c_id, seg_lbl in zip(raw_c1, merged_seg):
            if seg_lbl in LAYER1_SEGMENTS:
                cont[c_id, LAYER1_SEGMENTS.index(seg_lbl)] += 1.0
        r_ind, c_ind = linear_sum_assignment(-cont)
        c1_to_seg = {int(c): LAYER1_SEGMENTS[s] for c, s in zip(r_ind, c_ind)}
    else:
        # Unsupervised ordering by mean standardized topup + wallet_level
        scores = X1_s[:, [1, 2, 3, 5]].mean(axis=1)
        order = np.argsort([scores[raw_c1 == c].mean() for c in range(len(LAYER1_SEGMENTS))])
        c1_to_seg = {int(c): LAYER1_SEGMENTS[i] for i, c in enumerate(order)}

    # Reorder probability columns into canonical LAYER1_SEGMENTS order
    inv_map1 = [next(c for c, s in c1_to_seg.items() if s == seg) for seg in LAYER1_SEGMENTS]
    probs1_ordered = probs1[:, inv_map1]
    df["layer1_segment"] = [c1_to_seg[int(c)] for c in raw_c1]
    df["layer1_probs"] = [
        json.dumps({seg: round(float(p[i]), 4) for i, seg in enumerate(LAYER1_SEGMENTS)})
        for p in probs1_ordered
    ]

    # ---------------- LAYER 2: Network Quality + App Usage ONLY ----------------
    X2 = df[NETWORK_APP_FEATURES].fillna(0.0).to_numpy(dtype=float)
    scaler2 = StandardScaler()
    X2_s = scaler2.fit_transform(X2)
    hdb2, gmm2 = _fit_hdbscan_gmm(X2_s, n_components=len(LAYER2_SEGMENTS), min_cluster_size=20, min_samples=6)
    raw_c2 = gmm2.predict(X2_s)
    probs2 = gmm2.predict_proba(X2_s)

    # Data-driven semantic naming of the 5 discovered Layer 2 GMM clusters via centroid affinity matrix
    idx_ent = NETWORK_APP_FEATURES.index("cat_share_entertainment")
    idx_soc = NETWORK_APP_FEATURES.index("cat_share_social")
    idx_shp = NETWORK_APP_FEATURES.index("cat_share_shopping")
    idx_gam = NETWORK_APP_FEATURES.index("cat_share_gaming")
    idx_hlt = NETWORK_APP_FEATURES.index("cat_share_healthcare")
    idx_fin = NETWORK_APP_FEATURES.index("cat_share_finance")

    affinity = np.zeros((len(LAYER2_SEGMENTS), len(LAYER2_SEGMENTS)), dtype=float)
    for c_id in range(len(LAYER2_SEGMENTS)):
        centroid = gmm2.means_[c_id]
        affinity[c_id, 0] = (centroid[idx_ent] + centroid[idx_soc]) / 2.0  # heavy_streaming_social
        affinity[c_id, 1] = centroid[idx_shp]                              # active_shopper
        affinity[c_id, 2] = centroid[idx_gam]                              # gamer
        affinity[c_id, 3] = centroid[idx_hlt]                              # health_conscious
        affinity[c_id, 4] = centroid[idx_fin]                              # finance_power_user

    r2, c2 = linear_sum_assignment(-affinity)
    c2_to_seg = {int(c): LAYER2_SEGMENTS[s] for c, s in zip(r2, c2)}
    inv_map2 = [next(c for c, s in c2_to_seg.items() if s == seg) for seg in LAYER2_SEGMENTS]
    probs2_ordered = probs2[:, inv_map2]

    df["layer2_segment"] = [c2_to_seg[int(c)] for c in raw_c2]
    df["layer2_probs"] = [
        json.dumps({seg: round(float(p[i]), 4) for i, seg in enumerate(LAYER2_SEGMENTS)})
        for p in probs2_ordered
    ]

    artifact = {
        "scaler1": scaler1,
        "hdbscan1": hdb1,
        "gmm1": gmm1,
        "c1_to_seg": c1_to_seg,
        "inv_map1": inv_map1,
        "scaler2": scaler2,
        "hdbscan2": hdb2,
        "gmm2": gmm2,
        "c2_to_seg": c2_to_seg,
        "inv_map2": inv_map2,
        "telecom_features": TELECOM_FEATURES,
        "network_app_features": NETWORK_APP_FEATURES,
    }
    joblib.dump(artifact, os.path.join(MODELS_DIR, "dual_segmentation.joblib"))

    return {
        "df": df,
        "probs1": probs1_ordered,
        "probs2": probs2_ordered,
        "layer1_counts": df["layer1_segment"].value_counts().to_dict(),
        "layer2_counts": df["layer2_segment"].value_counts().to_dict(),
        "hdb1_clusters": int(len([c for c in np.unique(hdb1.labels_) if c >= 0])),
        "hdb2_clusters": int(len([c for c in np.unique(hdb2.labels_) if c >= 0])),
    }


def predict_dual_segmentation(df_features: pd.DataFrame) -> Dict[str, Any]:
    artifact = joblib.load(os.path.join(MODELS_DIR, "dual_segmentation.joblib"))
    X1 = df_features[TELECOM_FEATURES].fillna(0.0).to_numpy(dtype=float)
    X1_s = artifact["scaler1"].transform(X1)
    probs1 = artifact["gmm1"].predict_proba(X1_s)[:, artifact["inv_map1"]]
    seg1 = [LAYER1_SEGMENTS[int(i)] for i in np.argmax(probs1, axis=1)]

    X2 = df_features[NETWORK_APP_FEATURES].fillna(0.0).to_numpy(dtype=float)
    X2_s = artifact["scaler2"].transform(X2)
    probs2 = artifact["gmm2"].predict_proba(X2_s)[:, artifact["inv_map2"]]
    seg2 = [LAYER2_SEGMENTS[int(i)] for i in np.argmax(probs2, axis=1)]
    return {"layer1_segment": seg1, "probs1": probs1, "layer2_segment": seg2, "probs2": probs2}
