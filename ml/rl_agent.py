"""Proximal Policy Optimization (PPO) Credit Limit & Term RL Agent.

State vector (44 dims):
- Scaled telecom features (9)
- Scaled network-quality features (8)
- Scaled app-usage features (11)
- Layer 1 segment probability vector (5)
- Layer 2 segment probability vector (5)
- Anomaly ensemble outputs: anomaly_score (1), fraud_flag (1)
- Forecaster outputs: app_delta, net_delta, spend_delta, early_warning_score (4)

Action space (5 credit limit & financing tiers):
  0: HOLD_DECLINE   (0 Kz, 0m)
  1: STARTER_EMI    (25,000 Kz, 3m)
  2: STANDARD_EMI   (80,000 Kz, 6m)
  3: ENHANCED_EMI   (250,000 Kz, 9m)
  4: PREMIUM_EMI    (600,000 Kz, 12m)

Implemented as a clipped PPO Actor-Critic network (tanh MLP + Adam optimizer +
GAE advantage estimation + entropy bonus). Zero rule-based policy logic.
"""

from __future__ import annotations

import json
import os
from typing import Any, Dict, List, Tuple

import joblib
import numpy as np
import pandas as pd
from sklearn.preprocessing import StandardScaler

from ml.segmentation import TELECOM_FEATURES

MODELS_DIR = os.path.join(os.path.dirname(__file__), "models")
os.makedirs(MODELS_DIR, exist_ok=True)

NET_STATE_COLS = [
    "avg_throughput_dl_kbps",
    "avg_retrans_pct",
    "avg_rtt_ms",
    "avg_volte_mos",
    "rrc_setup_success_pct",
    "ho_success_pct",
    "lte_drop_rate_pct",
    "nr_5g_offload_ratio",
]

APP_STATE_COLS = [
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

ACTION_SPECS = [
    (0, "HOLD_DECLINE", 0.0, 0),
    (1, "STARTER_EMI", 25_000.0, 3),
    (2, "STANDARD_EMI", 80_000.0, 6),
    (3, "ENHANCED_EMI", 250_000.0, 9),
    (4, "PREMIUM_EMI", 600_000.0, 12),
]


def build_rl_states(
    df: pd.DataFrame,
    probs1: np.ndarray,
    probs2: np.ndarray,
    anom: Dict[str, Any],
    fcst: Dict[str, Any],
    scaler: StandardScaler | None = None,
) -> Tuple[np.ndarray, StandardScaler]:
    raw_num = df[TELECOM_FEATURES + NET_STATE_COLS + APP_STATE_COLS].fillna(0.0).to_numpy(dtype=float)
    if scaler is None:
        scaler = StandardScaler()
        num_s = scaler.fit_transform(raw_num)
    else:
        num_s = scaler.transform(raw_num)

    extra = np.column_stack([
        anom["anomaly_score"],
        anom["fraud_flag"].astype(float),
        fcst["forecast_app_engagement_delta"],
        fcst["forecast_network_quality_delta"],
        fcst["forecast_spend_delta"],
        fcst["early_warning_score"],
    ])
    states = np.hstack([num_s, probs1, probs2, extra])
    return states, scaler


def _softmax(logits: np.ndarray) -> np.ndarray:
    z = logits - np.max(logits, axis=-1, keepdims=True)
    e = np.exp(z)
    return e / np.sum(e, axis=-1, keepdims=True)


class NumpyPPOActorCritic:
    """Two-layer tanh Actor-Critic trained with Clipped PPO & Adam."""

    def __init__(self, state_dim: int, n_actions: int = 5, hidden: int = 48, lr: float = 3e-3, seed: int = 42) -> None:
        rng = np.random.default_rng(seed)
        self.lr = lr
        self.params: Dict[str, np.ndarray] = {
            "W1": rng.normal(0, np.sqrt(2.0 / state_dim), (state_dim, hidden)),
            "b1": np.zeros(hidden),
            "W2": rng.normal(0, np.sqrt(2.0 / hidden), (hidden, hidden)),
            "b2": np.zeros(hidden),
            "Wp": rng.normal(0, 0.05, (hidden, n_actions)),
            "bp": np.zeros(n_actions),
            "Wv": rng.normal(0, 0.05, (hidden, 1)),
            "bv": np.zeros(1),
        }
        self.m = {k: np.zeros_like(v) for k, v in self.params.items()}
        self.v = {k: np.zeros_like(v) for k, v in self.params.items()}
        self.t = 0

    def forward(self, S: np.ndarray) -> Tuple[np.ndarray, np.ndarray, Dict[str, np.ndarray]]:
        z1 = S @ self.params["W1"] + self.params["b1"]
        h1 = np.tanh(z1)
        z2 = h1 @ self.params["W2"] + self.params["b2"]
        h2 = np.tanh(z2)
        logits = h2 @ self.params["Wp"] + self.params["bp"]
        probs = _softmax(logits)
        values = (h2 @ self.params["Wv"] + self.params["bv"]).squeeze(-1)
        cache = {"S": S, "h1": h1, "h2": h2, "probs": probs, "values": values}
        return probs, values, cache

    def _adam_step(self, grads: Dict[str, np.ndarray], max_grad_norm: float = 1.0) -> None:
        total_norm = np.sqrt(sum(np.sum(g * g) for g in grads.values()))
        scale = min(1.0, max_grad_norm / (total_norm + 1e-8))
        self.t += 1
        b1, b2, eps = 0.9, 0.999, 1e-8
        for k, g in grads.items():
            g = g * scale
            self.m[k] = b1 * self.m[k] + (1.0 - b1) * g
            self.v[k] = b2 * self.v[k] + (1.0 - b2) * (g * g)
            mh = self.m[k] / (1.0 - b1**self.t)
            vh = self.v[k] / (1.0 - b2**self.t)
            self.params[k] -= self.lr * mh / (np.sqrt(vh) + eps)

    def update_ppo_batch(
        self,
        S: np.ndarray,
        actions: np.ndarray,
        old_probs: np.ndarray,
        advantages: np.ndarray,
        returns: np.ndarray,
        clip_eps: float = 0.2,
        vf_coef: float = 0.5,
        ent_coef: float = 0.02,
    ) -> float:
        N = S.shape[0]
        probs, values, cache = self.forward(S)
        idx = np.arange(N)
        pi_a = np.clip(probs[idx, actions], 1e-8, 1.0)
        old_pi_a = np.clip(old_probs[idx, actions], 1e-8, 1.0)
        ratio = pi_a / old_pi_a

        # Clipped surrogate gradient wrt logits
        adv_norm = (advantages - advantages.mean()) / (advantages.std() + 1e-8)
        unclipped = ratio * adv_norm
        clipped = np.clip(ratio, 1.0 - clip_eps, 1.0 + clip_eps) * adv_norm
        active = ((ratio >= 1.0 - clip_eps) & (ratio <= 1.0 + clip_eps)) | (
            (adv_norm >= 0) & (ratio < 1.0 - clip_eps)
        ) | ((adv_norm < 0) & (ratio > 1.0 + clip_eps))

        # d(-L_clip)/d(log pi(a)) = -ratio * adv_norm if active else 0
        d_log_pi = np.where(active, -ratio * adv_norm, 0.0) / N
        one_hot = np.zeros_like(probs)
        one_hot[idx, actions] = 1.0
        # d(log pi(a))/d(logits) = one_hot - probs
        d_logits_policy = d_log_pi[:, None] * (one_hot - probs)

        # Entropy bonus: -ent_coef * sum(-p log p) -> grad wrt logits
        log_p = np.log(np.clip(probs, 1e-8, 1.0))
        ent = -np.sum(probs * log_p, axis=1, keepdims=True)
        d_logits_ent = (ent_coef / N) * probs * (log_p + ent)
        d_logits = d_logits_policy + d_logits_ent

        # Value loss: 0.5 * vf_coef * mean((V - R)^2)
        d_values = vf_coef * (values - returns) / N

        h1, h2 = cache["h1"], cache["h2"]
        grads: Dict[str, np.ndarray] = {}
        grads["Wp"] = h2.T @ d_logits
        grads["bp"] = np.sum(d_logits, axis=0)
        grads["Wv"] = h2.T @ d_values[:, None]
        grads["bv"] = np.sum(d_values, axis=0, keepdims=True)

        dh2 = d_logits @ self.params["Wp"].T + d_values[:, None] @ self.params["Wv"].T
        dz2 = dh2 * (1.0 - h2 * h2)
        grads["W2"] = h1.T @ dz2
        grads["b2"] = np.sum(dz2, axis=0)

        dh1 = dz2 @ self.params["W2"].T
        dz1 = dh1 * (1.0 - h1 * h1)
        grads["W1"] = S.T @ dz1
        grads["b1"] = np.sum(dz1, axis=0)

        self._adam_step(grads)
        loss = float(-np.mean(np.minimum(unclipped, clipped)) + 0.5 * vf_coef * np.mean((values - returns) ** 2))
        return loss


def _simulate_environment_rewards(
    df: pd.DataFrame,
    anom: Dict[str, Any],
    fcst: Dict[str, Any],
    actions: np.ndarray,
    rng: np.random.Generator,
) -> np.ndarray:
    """Simulated Angola credit repayment/default environment dynamics for PPO training."""
    repaid_hist = df["airtime_loans_repaid_ratio"].fillna(0.7).to_numpy(dtype=float)
    topup = df["avg_monthly_topup_kz"].fillna(5000.0).to_numpy(dtype=float)
    reg = df["topup_regularity"].fillna(0.5).to_numpy(dtype=float)
    stab = df["spend_stability"].fillna(0.5).to_numpy(dtype=float)
    tenure = df["sim_age_months"].fillna(12.0).to_numpy(dtype=float)
    anom_s = anom["anomaly_score"]
    fraud_f = anom["fraud_flag"].astype(float)
    ew = fcst["early_warning_score"]

    # Latent customer creditworthiness & affordability in environment
    latent = (
        -1.4
        + 2.4 * (repaid_hist - 0.65)
        + 1.6 * reg
        + 1.2 * stab
        + 0.015 * np.minimum(tenure, 60.0)
        + 0.45 * np.log1p(topup / 5000.0)
        - 3.8 * anom_s
        - 3.5 * fraud_f
        - 1.6 * ew
    )
    base_repay_prob = 1.0 / (1.0 + np.exp(-latent))

    rewards = np.zeros(len(df), dtype=float)
    for i, act in enumerate(actions):
        limit_kz = ACTION_SPECS[int(act)][2]
        if act == 0:
            # Declining a safe customer incurs small opportunity cost; declining risky/fraud is positive
            rewards[i] = 0.25 if (fraud_f[i] > 0.5 or base_repay_prob[i] < 0.55) else -0.15
            continue

        # Larger loans relative to monthly topup increase repayment stress
        afford_ratio = limit_kz / max(topup[i] * ACTION_SPECS[int(act)][3] * 0.35, 5000.0)
        p_repay = np.clip(base_repay_prob[i] - 0.18 * max(0.0, afford_ratio - 1.0), 0.02, 0.99)
        repaid = rng.random() < p_repay
        scale = limit_kz / 100_000.0
        if repaid:
            rewards[i] = 0.45 * scale + 0.15
        else:
            rewards[i] = -1.15 * scale - 0.20
    return rewards


def train_and_decide_ppo(
    df: pd.DataFrame,
    probs1: np.ndarray,
    probs2: np.ndarray,
    anom: Dict[str, Any],
    fcst: Dict[str, Any],
    epochs: int = 160,
) -> Dict[str, Any]:
    states, scaler = build_rl_states(df, probs1, probs2, anom, fcst)
    agent = NumpyPPOActorCritic(state_dim=states.shape[1], n_actions=len(ACTION_SPECS), hidden=48, lr=4e-3)
    rng = np.random.default_rng(42)

    N = len(states)
    for ep in range(epochs):
        probs, values, _ = agent.forward(states)
        # Sample actions stochastically during PPO rollouts
        cum_p = np.cumsum(probs, axis=1)
        u = rng.random((N, 1))
        actions = (cum_p < u).sum(axis=1).clip(0, len(ACTION_SPECS) - 1)
        rewards = _simulate_environment_rewards(df, anom, fcst, actions, rng)
        advantages = rewards - values
        returns = rewards

        # Mini-batch PPO epochs
        for _ in range(3):
            perm = rng.permutation(N)
            for start in range(0, N, 256):
                b = perm[start : start + 256]
                agent.update_ppo_batch(states[b], actions[b], probs[b], advantages[b], returns[b])

    # Greedy / learned policy outputs for storage
    final_probs, final_values, _ = agent.forward(states)
    best_actions = np.argmax(final_probs, axis=1)

    labels = [ACTION_SPECS[int(a)][1] for a in best_actions]
    limits = [ACTION_SPECS[int(a)][2] for a in best_actions]
    terms = [ACTION_SPECS[int(a)][3] for a in best_actions]
    prob_jsons = [
        json.dumps({ACTION_SPECS[j][1]: round(float(p[j]), 4) for j in range(len(ACTION_SPECS))})
        for p in final_probs
    ]

    artifact = {
        "scaler": scaler,
        "params": agent.params,
        "state_dim": states.shape[1],
        "action_specs": ACTION_SPECS,
    }
    joblib.dump(artifact, os.path.join(MODELS_DIR, "ppo_agent.joblib"))

    dist = pd.Series(labels).value_counts().to_dict()
    return {
        "rl_action": best_actions.astype(int),
        "rl_action_label": labels,
        "rl_credit_limit_kz": limits,
        "rl_recommended_term_months": terms,
        "rl_action_probs": prob_jsons,
        "rl_value_estimate": np.round(final_values, 4),
        "action_distribution": dist,
    }


def predict_ppo(
    df: pd.DataFrame,
    probs1: np.ndarray,
    probs2: np.ndarray,
    anom: Dict[str, Any],
    fcst: Dict[str, Any],
) -> Dict[str, Any]:
    art = joblib.load(os.path.join(MODELS_DIR, "ppo_agent.joblib"))
    states, _ = build_rl_states(df, probs1, probs2, anom, fcst, scaler=art["scaler"])
    agent = NumpyPPOActorCritic(state_dim=art["state_dim"], n_actions=len(ACTION_SPECS))
    agent.params = art["params"]
    final_probs, final_values, _ = agent.forward(states)
    best_actions = np.argmax(final_probs, axis=1)
    return {
        "rl_action": best_actions.astype(int),
        "rl_action_label": [ACTION_SPECS[int(a)][1] for a in best_actions],
        "rl_credit_limit_kz": [ACTION_SPECS[int(a)][2] for a in best_actions],
        "rl_recommended_term_months": [ACTION_SPECS[int(a)][3] for a in best_actions],
        "rl_action_probs": [
            json.dumps({ACTION_SPECS[j][1]: round(float(p[j]), 4) for j in range(len(ACTION_SPECS))})
            for p in final_probs
        ],
        "rl_value_estimate": np.round(final_values, 4),
    }
