import atexit
import ctypes
import json
import math
import os
import signal
import subprocess
import sys
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import joblib
import numpy as np
import pandas as pd
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv(Path(__file__).resolve().parent.parent / ".env", override=False)

from db.connections import PostgresBackend
from .auth import (
    VALID_ROLES,
    create_access_token,
    ensure_users_table_and_seed,
    fetch_user_by_id,
    fetch_user_by_username,
    hash_password,
    new_user_id,
    require_roles,
    sanitize_user_row,
    verify_password,
)
from .train import FEATURE_NAMES, MODELS_DIR, train_and_save
from .workflow_api import router as workflow_router

app = FastAPI(
    title="Unitel Credit Intelligence ML Service",
    description="FastAPI service backing live PostgreSQL telemetry, Dual Segmentation, Anomaly, Forecasting & PPO RL",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(workflow_router)

state = {
    "scaler": None,
    "kmeans": None,
    "knn": None,
    "cluster_to_segment": None,
    "synthetic_customers": None,
    "metrics": None,
    "generator_proc": None,
    "generator_log_handle": None,
    "generator_explicitly_paused": False,
}

ROOT_DIR = Path(__file__).resolve().parent.parent
RUNTIME_DIR = ROOT_DIR / ".runtime"
GEN_PID_FILE = RUNTIME_DIR / "network_gen.pid"
GEN_LOG_FILE = RUNTIME_DIR / "network_gen.log"
_GEN_LOCK = threading.Lock()


def _pid_is_alive(pid: int) -> bool:
    if pid <= 0:
        return False
    if os.name == "nt":
        PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
        handle = ctypes.windll.kernel32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, pid)
        if not handle:
            return False
        exit_code = ctypes.c_ulong(0)
        ok = ctypes.windll.kernel32.GetExitCodeProcess(handle, ctypes.byref(exit_code))
        ctypes.windll.kernel32.CloseHandle(handle)
        return bool(ok and exit_code.value == 259)  # STILL_ACTIVE = 259
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def _get_managed_generator_pid() -> Optional[int]:
    proc = state.get("generator_proc")
    if proc is not None and proc.poll() is None:
        return int(proc.pid)
    if GEN_PID_FILE.exists():
        try:
            pid = int(GEN_PID_FILE.read_text(encoding="utf-8").strip())
            if _pid_is_alive(pid):
                return pid
        except Exception:
            pass
        GEN_PID_FILE.unlink(missing_ok=True)
    return None


def start_generator_process() -> Dict[str, Any]:
    with _GEN_LOCK:
        existing_pid = _get_managed_generator_pid()
        if existing_pid is not None:
            state["generator_explicitly_paused"] = False
            return {"running": True, "already_running": True, "pid": existing_pid}

        RUNTIME_DIR.mkdir(parents=True, exist_ok=True)
        log_f = open(GEN_LOG_FILE, "a", encoding="utf-8")
        creation_flags = subprocess.CREATE_NEW_PROCESS_GROUP if os.name == "nt" else 0
        proc = subprocess.Popen(
            [sys.executable, "-m", "generator.network_gen", "--backfill", "0"],
            cwd=str(ROOT_DIR),
            stdout=log_f,
            stderr=subprocess.STDOUT,
            creationflags=creation_flags,
        )
        state["generator_proc"] = proc
        state["generator_log_handle"] = log_f
        state["generator_explicitly_paused"] = False
        GEN_PID_FILE.write_text(str(proc.pid), encoding="utf-8")
        return {"running": True, "already_running": False, "pid": int(proc.pid)}


def stop_generator_process() -> Dict[str, Any]:
    with _GEN_LOCK:
        stopped_pid: Optional[int] = None
        proc = state.get("generator_proc")
        if proc is not None and proc.poll() is None:
            stopped_pid = int(proc.pid)
            proc.terminate()
            try:
                proc.wait(timeout=3.0)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=2.0)
        state["generator_proc"] = None

        log_h = state.get("generator_log_handle")
        if log_h is not None:
            try:
                log_h.close()
            except Exception:
                pass
            state["generator_log_handle"] = None

        if GEN_PID_FILE.exists():
            try:
                file_pid = int(GEN_PID_FILE.read_text(encoding="utf-8").strip())
                if file_pid != stopped_pid and _pid_is_alive(file_pid):
                    if os.name == "nt":
                        subprocess.run(["taskkill", "/PID", str(file_pid), "/F", "/T"], capture_output=True)
                    else:
                        os.kill(file_pid, signal.SIGTERM)
                    stopped_pid = stopped_pid or file_pid
            except Exception:
                pass
            GEN_PID_FILE.unlink(missing_ok=True)

        state["generator_explicitly_paused"] = True
        return {"running": False, "stopped": True, "pid": stopped_pid}


atexit.register(stop_generator_process)

NETWORK_TIMESTAMP_COLS = [
    ("lte_signaling_xdr", "end_time"),
    ("lte_data_xdr", "end_time"),
    ("volte_voice_xdr", "end_time"),
    ("nsa_secondary_rat_report", "report_time"),
    ("radio_cell_kpi", "bucket_start"),
    ("hsbb_radius_acct", "event_ts"),
    ("hsbb_radius_auth", "event_ts"),
    ("hsbb_dhcp", "event_ts"),
    ("hsbb_flow_xdr", "end_time"),
    ("hsbb_nat_log", "event_ts"),
    ("hsbb_line_stats", "event_ts"),
]

REF_TABLES = [
    "ref_cell",
    "ref_subscriber",
    "ref_device_tac",
    "ref_app",
    "ref_cause_code",
    "ref_plan_fixed",
    "ref_fixed_customer",
    "ref_olt_port",
]

ML_TABLES = [
    "subscriber_features",
    "subscriber_timeseries",
    "model_outputs",
    "loan_decisions",
]


def _clean_val(v: Any) -> Any:
    if v is None:
        return None
    if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
        return None
    if isinstance(v, datetime):
        return v.isoformat()
    if hasattr(v, "item"):
        return v.item()
    return v


def _clean_dict(d: Dict[str, Any]) -> Dict[str, Any]:
    out = {}
    for k, v in d.items():
        if k in ("layer1_probs", "layer2_probs", "rl_action_probs", "anomaly_reasons", "details") and isinstance(v, str):
            try:
                out[k] = json.loads(v)
                continue
            except Exception:
                pass
        out[k] = _clean_val(v)
    return out


def _parse_iso(ts: Any) -> Optional[datetime]:
    if ts is None:
        return None
    if isinstance(ts, datetime):
        return ts if ts.tzinfo is not None else ts.replace(tzinfo=timezone.utc)
    try:
        dt = datetime.fromisoformat(str(ts))
        return dt if dt.tzinfo is not None else dt.replace(tzinfo=timezone.utc)
    except Exception:
        return None


def _get_streaming_telemetry(pg: PostgresBackend) -> Dict[str, Any]:
    latest_dt: Optional[datetime] = None
    latest_table: Optional[str] = None
    table_counts: Dict[str, int] = {}
    total_events = 0

    for tbl, ts_col in NETWORK_TIMESTAMP_COLS:
        try:
            df = pg.query_df(f"SELECT COUNT(*)::bigint AS cnt, MAX({ts_col}) AS max_ts FROM {tbl}")
            cnt = int(df["cnt"].iloc[0] or 0)
            max_ts = _parse_iso(df["max_ts"].iloc[0]) if cnt > 0 else None
        except Exception:
            cnt = 0
            max_ts = None
        table_counts[tbl] = cnt
        total_events += cnt
        if max_ts is not None and (latest_dt is None or max_ts > latest_dt):
            latest_dt = max_ts
            latest_table = tbl

    now = datetime.now(timezone.utc)
    tick_interval = float(os.getenv("TICK_INTERVAL_SECONDS", "6.0"))
    managed_pid = _get_managed_generator_pid()
    process_running = managed_pid is not None
    if latest_dt is not None:
        secs_ago = max(0.0, (now - latest_dt).total_seconds())
        idle_minutes = round(secs_ago / 60.0, 1)
        is_active = process_running or (
            not state.get("generator_explicitly_paused", False)
            and secs_ago <= max(20.0, tick_interval * 3.0)
        )
        is_stale = (not is_active) and secs_ago > 1800.0
    else:
        secs_ago = None
        idle_minutes = None
        is_active = process_running
        is_stale = not process_running

    return {
        "last_event_at": latest_dt.isoformat() if latest_dt else None,
        "last_event_table": latest_table,
        "seconds_since_last_event": round(secs_ago, 1) if secs_ago is not None else None,
        "idle_minutes": idle_minutes,
        "is_stale": is_stale,
        "is_streaming_active": is_active,
        "process_running": process_running,
        "process_pid": managed_pid,
        "total_network_events": total_events,
        "network_table_counts": table_counts,
    }


def load_models_into_memory():
    scaler_path = os.path.join(MODELS_DIR, "scaler.joblib")
    kmeans_path = os.path.join(MODELS_DIR, "kmeans.joblib")
    knn_path = os.path.join(MODELS_DIR, "knn.joblib")
    c2s_path = os.path.join(MODELS_DIR, "cluster_to_segment.joblib")
    cust_path = os.path.join(MODELS_DIR, "synthetic_customers.joblib")
    metrics_path = os.path.join(MODELS_DIR, "metrics.joblib")

    if not (os.path.exists(scaler_path) and os.path.exists(kmeans_path) and os.path.exists(metrics_path)):
        train_and_save()

    state["scaler"] = joblib.load(scaler_path)
    state["kmeans"] = joblib.load(kmeans_path)
    state["knn"] = joblib.load(knn_path)
    state["cluster_to_segment"] = joblib.load(c2s_path)
    state["synthetic_customers"] = joblib.load(cust_path)
    state["metrics"] = joblib.load(metrics_path)


load_models_into_memory()


@app.on_event("startup")
def _startup_init_auth():
    try:
        ensure_users_table_and_seed()
    except Exception as exc:
        print(f"[Auth] Warning during users table init/seed: {exc}")


@app.on_event("shutdown")
def _shutdown_cleanup():
    stop_generator_process()


@app.post("/generator/start")
def api_start_generator(_user: Dict[str, Any] = Depends(require_roles("approver", "admin"))):
    res = start_generator_process()
    return {"success": True, **res}


@app.post("/generator/stop")
def api_stop_generator(_user: Dict[str, Any] = Depends(require_roles("approver", "admin"))):
    res = stop_generator_process()
    return {"success": True, **res}


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=1, max_length=128)


class CreateUserRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=64)
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    role: str = Field(..., pattern="^(front_desk|approver|admin)$")


class UpdateUserRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    role: Optional[str] = Field(default=None, pattern="^(front_desk|approver|admin)$")
    is_active: Optional[bool] = None
    password: Optional[str] = Field(default=None, min_length=6, max_length=128)


@app.post("/auth/login")
def auth_login(payload: LoginRequest):
    pg = PostgresBackend()
    try:
        ensure_users_table_and_seed(pg)
        user = fetch_user_by_username(pg, payload.username)
        if not user or not verify_password(payload.password, str(user.get("password_hash", ""))):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid username or password.",
            )
        if not user.get("is_active", False):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This user account is deactivated. Contact an administrator.",
            )
        now_iso = datetime.now(timezone.utc).isoformat()
        with pg._pg_conn.cursor() as cur:
            cur.execute(
                "UPDATE users SET last_login_at = %s WHERE user_id = %s",
                (now_iso, user["user_id"]),
            )
        user["last_login_at"] = now_iso
        token = create_access_token(user)
        return {
            "success": True,
            "access_token": token,
            "token_type": "bearer",
            "user": sanitize_user_row(user),
        }
    finally:
        pg.close()


@app.get("/auth/me")
def auth_me(current_user: Dict[str, Any] = Depends(require_roles(*VALID_ROLES))):
    return {"success": True, "user": current_user}


@app.get("/users")
def list_users(_admin: Dict[str, Any] = Depends(require_roles("admin"))):
    pg = PostgresBackend()
    try:
        df = pg.query_df(
            "SELECT user_id, username, full_name, role, is_active, created_at, updated_at, last_login_at "
            "FROM users ORDER BY created_at ASC, username ASC"
        )
        items = [sanitize_user_row(r) for r in df.to_dict(orient="records")] if not df.empty else []
        return {"success": True, "items": items}
    finally:
        pg.close()


@app.post("/users", status_code=status.HTTP_201_CREATED)
def create_user(
    payload: CreateUserRequest,
    _admin: Dict[str, Any] = Depends(require_roles("admin")),
):
    uname = payload.username.strip()
    if payload.role not in VALID_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role '{payload.role}'.")
    pg = PostgresBackend()
    try:
        existing = fetch_user_by_username(pg, uname)
        if existing:
            raise HTTPException(status_code=409, detail=f"Username '{uname}' already exists.")
        uid = new_user_id()
        now_iso = datetime.now(timezone.utc).isoformat()
        pwd_hash = hash_password(payload.password)
        pg.upsert_rows(
            "users",
            ["user_id", "username", "full_name", "password_hash", "role", "is_active", "created_at", "updated_at"],
            [(uid, uname, payload.full_name.strip(), pwd_hash, payload.role, True, now_iso, now_iso)],
            ["user_id"],
        )
        created = fetch_user_by_id(pg, uid)
        return {"success": True, "user": sanitize_user_row(created)}
    finally:
        pg.close()


@app.patch("/users/{user_id}")
def update_user(
    user_id: str,
    payload: UpdateUserRequest,
    admin_user: Dict[str, Any] = Depends(require_roles("admin")),
):
    pg = PostgresBackend()
    try:
        target = fetch_user_by_id(pg, user_id)
        if not target:
            raise HTTPException(status_code=404, detail="User not found.")

        if user_id == admin_user["user_id"]:
            if payload.is_active is False:
                raise HTTPException(status_code=400, detail="You cannot deactivate your own admin account.")
            if payload.role is not None and payload.role != "admin":
                raise HTTPException(status_code=400, detail="You cannot remove your own admin role.")

        updates: List[str] = []
        params: List[Any] = []
        if payload.full_name is not None:
            updates.append("full_name = %s")
            params.append(payload.full_name.strip())
        if payload.role is not None:
            updates.append("role = %s")
            params.append(payload.role)
        if payload.is_active is not None:
            updates.append("is_active = %s")
            params.append(bool(payload.is_active))
        if payload.password is not None:
            updates.append("password_hash = %s")
            params.append(hash_password(payload.password))

        if updates:
            updates.append("updated_at = %s")
            params.append(datetime.now(timezone.utc).isoformat())
            params.append(user_id)
            with pg._pg_conn.cursor() as cur:
                cur.execute(
                    f"UPDATE users SET {', '.join(updates)} WHERE user_id = %s",
                    tuple(params),
                )

        updated = fetch_user_by_id(pg, user_id)
        return {"success": True, "user": sanitize_user_row(updated)}
    finally:
        pg.close()


class CustomerFeatures(BaseModel):
    sim_age_months: float = Field(..., ge=0)
    topup_regularity: float = Field(..., ge=0, le=1.0)
    avg_monthly_topup_kz: float = Field(..., ge=0)
    spend_stability: float = Field(..., ge=0, le=1.0)
    airtime_loans_repaid_ratio: float = Field(..., ge=0, le=1.0)
    wallet_level: float = Field(..., ge=0, le=3.0)


def vectorize_features(c: CustomerFeatures) -> np.ndarray:
    return np.array(
        [[
            c.sim_age_months,
            c.topup_regularity,
            c.avg_monthly_topup_kz,
            c.spend_stability,
            c.airtime_loans_repaid_ratio,
            c.wallet_level,
        ]],
        dtype=float,
    )


@app.get("/health")
def health_check():
    metrics = state["metrics"] or {}
    return {
        "status": "ok",
        "service": "unitel-credit-ml",
        "version": "2.0.0",
        "models_loaded": state["kmeans"] is not None,
        "agreement_pct": metrics.get("agreement_pct", 0.0),
    }


@app.get("/validation")
def get_validation_metrics(_user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin"))):
    if not state["metrics"]:
        raise HTTPException(status_code=500, detail="Metrics not loaded")
    return state["metrics"]


@app.post("/segment")
def predict_segment(
    features: CustomerFeatures,
    _user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin")),
):
    vec = vectorize_features(features)
    scaled_vec = state["scaler"].transform(vec)
    cluster_id = int(state["kmeans"].predict(scaled_vec)[0])
    distances = state["kmeans"].transform(scaled_vec)[0]
    min_dist = distances[cluster_id]
    inv_dists = 1.0 / (distances + 1e-4)
    confidence = float(inv_dists[cluster_id] / np.sum(inv_dists))
    segment_code = state["cluster_to_segment"].get(cluster_id, f"S{cluster_id + 1}")
    return {
        "success": True,
        "segment_code": segment_code,
        "cluster_id": cluster_id,
        "confidence": round(confidence, 3),
        "cluster_distance": round(float(min_dist), 3),
        "model": "HDBSCAN + GMM / K-Means",
    }


@app.post("/similar")
def find_similar_customers(
    features: CustomerFeatures,
    n_neighbors: int = 5,
    _user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin")),
):
    """Find nearest real subscribers from Postgres subscriber_features & loan_decisions."""
    pg = PostgresBackend()
    try:
        df = pg.query_df("""
            SELECT
                sf.imsi_hash, sf.msisdn_hash, sf.sim_age_months, sf.topup_regularity,
                sf.avg_monthly_topup_kz, sf.spend_stability, sf.airtime_loans_repaid_ratio,
                sf.wallet_level, sf.layer1_segment, ld.decision_status, ld.rl_action_label
            FROM subscriber_features sf
            LEFT JOIN loan_decisions ld ON sf.imsi_hash = ld.imsi_hash
            LIMIT 1000
        """)
        if df.empty:
            return {
                "success": True,
                "similar_customers": [],
                "repaid_on_time_count": 0,
                "paid_late_count": 0,
                "repayment_chance_pct": 0,
                "summary_line": "No scored subscribers in PostgreSQL yet.",
                "disclaimer": "Live PostgreSQL subscriber_features",
            }
        X = df[[
            "sim_age_months", "topup_regularity", "avg_monthly_topup_kz",
            "spend_stability", "airtime_loans_repaid_ratio", "wallet_level",
        ]].fillna(0.0).to_numpy(dtype=float)
        q = vectorize_features(features)
        mu = X.mean(axis=0)
        sd = np.where(X.std(axis=0) < 1e-6, 1.0, X.std(axis=0))
        dists = np.linalg.norm((X - mu) / sd - (q - mu) / sd, axis=1)
        top_idx = np.argsort(dists)[:n_neighbors]
        similar = []
        approved_cnt = 0
        for idx in top_idx:
            r = df.iloc[int(idx)]
            ok = str(r["decision_status"] or "") == "PRE_APPROVED"
            if ok:
                approved_cnt += 1
            similar.append({
                "id": str(r["imsi_hash"])[:12],
                "sim_age_months": int(r["sim_age_months"] or 0),
                "topup_regularity": round(float(r["topup_regularity"] or 0), 2),
                "avg_monthly_topup_kz": int(r["avg_monthly_topup_kz"] or 0),
                "spend_stability": round(float(r["spend_stability"] or 0), 2),
                "airtime_loans_repaid_ratio": round(float(r["airtime_loans_repaid_ratio"] or 0), 2),
                "wallet_level": int(r["wallet_level"] or 0),
                "outcome": str(r["rl_action_label"] or "UNSCORED"),
                "segment": str(r["layer1_segment"] or "-"),
                "distance": round(float(dists[int(idx)]), 3),
            })
        pct = int(round((approved_cnt / max(len(similar), 1)) * 100))
        return {
            "success": True,
            "similar_customers": similar,
            "repaid_on_time_count": approved_cnt,
            "paid_late_count": len(similar) - approved_cnt,
            "repayment_chance_pct": pct,
            "summary_line": f"{len(similar)} nearest PostgreSQL subscribers: {approved_cnt} pre-approved by RL policy ({pct}%).",
            "disclaimer": "Live PostgreSQL subscriber telemetry",
        }
    finally:
        pg.close()


@app.post("/retrain")
def retrain_models(_admin: Dict[str, Any] = Depends(require_roles("admin"))):
    from features.compute_features import compute_and_store_features
    from .pipeline import run_full_ml_pipeline

    compute_and_store_features()
    summary = run_full_ml_pipeline()
    return {"success": True, "message": "Pipeline retrained on live PostgreSQL data", "summary": summary}


@app.post("/pipeline/run")
def run_expanded_pipeline(_admin: Dict[str, Any] = Depends(require_roles("admin"))):
    from features.compute_features import compute_and_store_features
    from .pipeline import run_full_ml_pipeline

    compute_and_store_features()
    return {"success": True, "summary": run_full_ml_pipeline()}


@app.get("/dashboard")
def get_dashboard_data(_user: Dict[str, Any] = Depends(require_roles("approver", "admin"))):
    """Live dashboard metrics read strictly from PostgreSQL."""
    pg = PostgresBackend()
    try:
        total_subs = int(pg.query_df("SELECT COUNT(*)::bigint AS c FROM ref_subscriber")["c"].iloc[0] or 0)
        df_out = pg.query_df("SELECT * FROM model_outputs")
        df_feat = pg.query_df("SELECT imsi_hash, layer1_segment, layer2_segment, network_sessions_count, total_app_time_min FROM subscriber_features")
        df_dec = pg.query_df("""
            SELECT
                ld.*,
                rs.home_city, rs.device_make, rs.device_model, rs.arpu_inr, rs.tenure_months, rs.msisdn_hash
            FROM loan_decisions ld
            LEFT JOIN ref_subscriber rs ON ld.imsi_hash = rs.imsi_hash
            ORDER BY ld.decided_at DESC
        """)

        streaming = _get_streaming_telemetry(pg)

        l1_dist = (
            df_feat["layer1_segment"].dropna().value_counts().to_dict()
            if not df_feat.empty
            else {}
        )
        l2_dist = (
            df_feat["layer2_segment"].dropna().value_counts().to_dict()
            if not df_feat.empty
            else {}
        )
        decision_breakdown = (
            df_dec["rl_action_label"].dropna().value_counts().to_dict()
            if not df_dec.empty
            else {}
        )
        decision_status_counts = (
            df_dec["decision_status"].dropna().value_counts().to_dict()
            if not df_dec.empty
            else {}
        )

        if not df_out.empty:
            anom_vals = df_out["anomaly_score"].astype(float)
            fraud_flagged = int(df_out["fraud_flag"].astype(bool).sum())
            high_anom = int((anom_vals >= 0.5).sum())
            avg_anom = round(float(anom_vals.mean()), 4)
            avg_ew = round(float(df_out["early_warning_score"].astype(float).mean()), 4)
            total_approved_limit = float(
                df_out.loc[df_out["rl_action"] > 0, "rl_credit_limit_kz"].astype(float).sum()
            )
            # Histogram buckets over anomaly_score [0..1]
            bins = [
                ("0.00-0.20 (Low)", 0.0, 0.2),
                ("0.20-0.40 (Guarded)", 0.2, 0.4),
                ("0.40-0.60 (Elevated)", 0.4, 0.6),
                ("0.60-0.80 (High)", 0.6, 0.8),
                ("0.80-1.00 (Critical)", 0.8, 1.01),
            ]
            anom_hist = [
                {
                    "band": label,
                    "count": int(((anom_vals >= lo) & (anom_vals < hi)).sum()),
                }
                for label, lo, hi in bins
            ]
        else:
            fraud_flagged = 0
            high_anom = 0
            avg_anom = 0.0
            avg_ew = 0.0
            total_approved_limit = 0.0
            anom_hist = []

        thin_file_count = (
            int(((df_feat["network_sessions_count"].fillna(0) == 0)).sum())
            if not df_feat.empty
            else 0
        )

        recent = [_clean_dict(r) for r in df_dec.head(10).to_dict(orient="records")] if not df_dec.empty else []
        layer2_status = _compute_layer2_status(pg, df_feat, l2_dist, total_subs)

        return {
            "success": True,
            "total_subscribers": total_subs,
            "scored_subscribers": int(len(df_out)),
            "thin_file_subscribers": thin_file_count,
            "loan_decision_breakdown": decision_breakdown,
            "decision_status_counts": decision_status_counts,
            "total_approved_limit_kz": round(total_approved_limit, 2),
            "anomaly_flag_count": fraud_flagged,
            "high_anomaly_count": high_anom,
            "avg_anomaly_score": avg_anom,
            "avg_early_warning_score": avg_ew,
            "anomaly_histogram": anom_hist,
            "layer1_distribution": l1_dist,
            "layer2_distribution": l2_dist,
            "layer2_status": layer2_status,
            "streaming": streaming,
            "recent_decisions": recent,
        }
    finally:
        pg.close()


@app.get("/subscribers")
def list_subscribers(
    search: str = Query(default=""),
    layer1: str = Query(default="all"),
    layer2: str = Query(default="all"),
    decision: str = Query(default="all"),
    decision_status: str = Query(default="all"),
    min_anomaly: float = Query(default=0.0, ge=0.0, le=1.0),
    max_anomaly: float = Query(default=1.0, ge=0.0, le=1.0),
    thin_file_only: bool = Query(default=False),
    limit: int = Query(default=25, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    _user: Dict[str, Any] = Depends(require_roles("approver", "admin")),
):
    """Searchable & filterable subscriber portfolio backed by live PostgreSQL."""
    pg = PostgresBackend()
    try:
        df = pg.query_df("""
            SELECT
                rs.imsi_hash,
                rs.msisdn_hash,
                rs.segment AS true_segment,
                rs.charging_type,
                rs.plan_5g,
                rs.arpu_inr,
                rs.tenure_months,
                rs.device_make,
                rs.device_model,
                rs.home_city,
                rs.roaming_flag,
                sf.layer1_segment,
                sf.layer1_probs,
                sf.layer2_segment,
                sf.layer2_probs,
                sf.network_sessions_count,
                sf.total_app_time_min,
                sf.avg_throughput_dl_kbps,
                sf.avg_volte_mos,
                sf.topup_regularity,
                sf.avg_monthly_topup_kz,
                mo.anomaly_score,
                mo.fraud_flag,
                mo.early_warning_score,
                mo.rl_action_label,
                mo.rl_credit_limit_kz,
                mo.rl_recommended_term_months,
                mo.scored_at,
                ld.decision_status
            FROM ref_subscriber rs
            LEFT JOIN subscriber_features sf ON rs.imsi_hash = sf.imsi_hash
            LEFT JOIN model_outputs mo ON rs.imsi_hash = mo.imsi_hash
            LEFT JOIN loan_decisions ld ON rs.imsi_hash = ld.imsi_hash
            ORDER BY COALESCE(mo.anomaly_score, -1) DESC, rs.imsi_hash ASC
        """)
        if df.empty:
            return {"success": True, "total": 0, "items": []}

        # Thin-file indicator: no observed network xDR flows yet or tenure < 6 months
        df["thin_file_flag"] = (df["network_sessions_count"].fillna(0) == 0) | (df["tenure_months"].fillna(0) < 6)

        q = search.strip().lower()
        if q:
            mask = (
                df["imsi_hash"].fillna("").str.lower().str.contains(q, regex=False)
                | df["msisdn_hash"].fillna("").str.lower().str.contains(q, regex=False)
                | df["home_city"].fillna("").str.lower().str.contains(q, regex=False)
                | df["device_model"].fillna("").str.lower().str.contains(q, regex=False)
            )
            df = df[mask]

        if layer1 != "all":
            df = df[df["layer1_segment"] == layer1]
        if layer2 != "all":
            df = df[df["layer2_segment"] == layer2]
        if decision != "all":
            df = df[df["rl_action_label"] == decision]
        if decision_status != "all":
            df = df[df["decision_status"] == decision_status]
        if thin_file_only:
            df = df[df["thin_file_flag"]]

        if "anomaly_score" in df.columns and (min_anomaly > 0.0 or max_anomaly < 1.0):
            scores = df["anomaly_score"].fillna(0.0).astype(float)
            df = df[(scores >= min_anomaly) & (scores <= max_anomaly)]

        total = int(len(df))
        page_df = df.iloc[offset : offset + limit]
        items = [_clean_dict(r) for r in page_df.to_dict(orient="records")]
        return {"success": True, "total": total, "limit": limit, "offset": offset, "items": items}
    finally:
        pg.close()


@app.get("/subscribers/{imsi_hash}/detail")
def get_subscriber_detail(
    imsi_hash: str,
    _user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin")),
):
    """Detailed view for Customer Portfolio: segments, anomaly explainability, forecast, RL, timeseries."""
    pg = PostgresBackend()
    try:
        safe_id = imsi_hash.replace("'", "")
        df_sub = pg.query_df(f"SELECT * FROM ref_subscriber WHERE imsi_hash = '{safe_id}'")
        if df_sub.empty:
            raise HTTPException(status_code=404, detail="Subscriber not found")

        df_feat = pg.query_df(f"SELECT * FROM subscriber_features WHERE imsi_hash = '{safe_id}'")
        df_out = pg.query_df(f"SELECT * FROM model_outputs WHERE imsi_hash = '{safe_id}'")
        df_dec = pg.query_df(f"SELECT * FROM loan_decisions WHERE imsi_hash = '{safe_id}' ORDER BY decided_at DESC")
        df_ts = pg.query_df(f"SELECT * FROM subscriber_timeseries WHERE imsi_hash = '{safe_id}' ORDER BY step_idx ASC")

        sub = _clean_dict(df_sub.iloc[0].to_dict())
        feat = _clean_dict(df_feat.iloc[0].to_dict()) if not df_feat.empty else None
        out = _clean_dict(df_out.iloc[0].to_dict()) if not df_out.empty else None
        decisions = [_clean_dict(r) for r in df_dec.to_dict(orient="records")] if not df_dec.empty else []
        timeseries = [_clean_dict(r) for r in df_ts.to_dict(orient="records")] if not df_ts.empty else []

        thin_reasons = []
        if feat is None:
            thin_reasons.append("Feature aggregation not run yet for this subscriber.")
        else:
            if int(feat.get("network_sessions_count") or 0) == 0:
                thin_reasons.append("No live network xDR sessions observed yet (0 LTE data flows).")
            if float(feat.get("total_app_time_min") or 0.0) == 0.0:
                thin_reasons.append("Zero smartphone app telemetry recorded.")
        if int(sub.get("tenure_months") or 0) < 6:
            thin_reasons.append(f"Short SIM tenure ({sub.get('tenure_months')} months < 6m).")

        return {
            "success": True,
            "subscriber": sub,
            "features": feat,
            "model_output": out,
            "loan_decisions": decisions,
            "timeseries": timeseries,
            "thin_file_flag": len(thin_reasons) > 0,
            "thin_file_reasons": thin_reasons,
        }
    finally:
        pg.close()


def _compute_layer2_status(
    pg: PostgresBackend,
    df_feat: pd.DataFrame,
    l2_dist: Dict[str, int],
    total_subs: int,
) -> Dict[str, Any]:
    """Inspect whether Layer 2 has meaningful app-usage + network variance or collapsed due to missing app_usage_gen.py data."""
    try:
        app_tables_df = pg.query_df(
            "SELECT tablename FROM pg_tables WHERE schemaname = current_schema() AND tablename LIKE 'app_%'"
        )
        app_tables_count = int(len(app_tables_df))
    except Exception:
        app_tables_count = 0

    subs_with_app_signals = (
        int((df_feat["total_app_time_min"].fillna(0) > 0).sum())
        if not df_feat.empty and "total_app_time_min" in df_feat.columns
        else 0
    )

    total_l2 = sum(l2_dist.values()) if l2_dist else 0
    dominant_seg = None
    dominant_count = 0
    dominant_share_pct = 0.0
    if l2_dist and total_l2 > 0:
        dominant_seg, dominant_count = max(l2_dist.items(), key=lambda kv: kv[1])
        dominant_share_pct = round((dominant_count / total_l2) * 100.0, 1)

    is_collapsed = dominant_share_pct >= 80.0 and total_l2 > 0
    app_usage_ready = app_tables_count > 0 and subs_with_app_signals >= max(1, int(0.2 * max(total_subs, 1)))

    if not app_usage_ready and is_collapsed:
        reason = (
            f"Pending app-usage data (app_usage_gen.py not run yet; 0 app_* tables). "
            f"Only {subs_with_app_signals}/{total_subs} subscribers have non-zero app-session telemetry, "
            f"so {dominant_count}/{total_l2} ({dominant_share_pct}%) collapsed into '{dominant_seg}'."
        )
    elif not app_usage_ready:
        reason = (
            f"App-usage generator (app_usage_gen.py) has not been run yet (0 app_* tables; "
            f"{subs_with_app_signals}/{total_subs} subscribers have session rows)."
        )
    elif is_collapsed:
        reason = (
            f"Layer 2 clustering is dominated by '{dominant_seg}' ({dominant_count}/{total_l2}, {dominant_share_pct}%)."
        )
    else:
        reason = f"Active across {app_tables_count} app tables and {subs_with_app_signals}/{total_subs} subscribers."

    return {
        "app_usage_ready": app_usage_ready,
        "app_tables_count": app_tables_count,
        "subscribers_with_app_signals": subs_with_app_signals,
        "total_subscribers": total_subs,
        "is_collapsed": is_collapsed,
        "dominant_segment": dominant_seg,
        "dominant_share_pct": dominant_share_pct,
        "reason": reason,
    }


@app.get("/flow/status")
def get_flow_status(_user: Dict[str, Any] = Depends(require_roles("approver", "admin"))):
    """Live telemetry for the ML Pipeline Flow page."""
    pg = PostgresBackend()
    try:
        streaming = _get_streaming_telemetry(pg)
        df_feat = pg.query_df("SELECT imsi_hash, layer2_segment, total_app_time_min FROM subscriber_features")
        total_subs = int(pg.query_df("SELECT COUNT(*)::bigint AS c FROM ref_subscriber")["c"].iloc[0] or 0)
        l2_dist = (
            df_feat["layer2_segment"].dropna().value_counts().to_dict()
            if not df_feat.empty
            else {}
        )
        layer2_status = _compute_layer2_status(pg, df_feat, l2_dist, total_subs)

        ref_counts: Dict[str, int] = {}
        for t in REF_TABLES:
            try:
                ref_counts[t] = int(pg.query_df(f"SELECT COUNT(*)::bigint AS c FROM {t}")["c"].iloc[0] or 0)
            except Exception:
                ref_counts[t] = 0

        ml_counts: Dict[str, int] = {}
        for t in ML_TABLES:
            try:
                ml_counts[t] = int(pg.query_df(f"SELECT COUNT(*)::bigint AS c FROM {t}")["c"].iloc[0] or 0)
            except Exception:
                ml_counts[t] = 0

        try:
            df_runs = pg.query_df("SELECT * FROM pipeline_runs")
            runs_map = {
                str(r["component"]): _clean_dict(r)
                for r in df_runs.to_dict(orient="records")
            }
        except Exception:
            runs_map = {}

        return {
            "success": True,
            "generator": {
                "is_running": streaming["is_streaming_active"],
                "process_running": streaming["process_running"],
                "process_pid": streaming["process_pid"],
                "last_event_at": streaming["last_event_at"],
                "last_event_table": streaming["last_event_table"],
                "seconds_since_last_event": streaming["seconds_since_last_event"],
                "idle_minutes": streaming["idle_minutes"],
                "is_stale": streaming["is_stale"],
                "rate_mode": os.getenv("RATE_MODE", "weighted"),
                "tick_interval_seconds": float(os.getenv("TICK_INTERVAL_SECONDS", "6.0")),
                "events_per_tick_scale": float(os.getenv("EVENTS_PER_TICK_SCALE", "1.0")),
                "mirror_to_excel": os.getenv("MIRROR_TO_EXCEL", "false").lower() == "true",
            },
            "database": {
                "engine": "PostgreSQL",
                "total_network_events": streaming["total_network_events"],
                "network_tables": streaming["network_table_counts"],
                "reference_tables": ref_counts,
                "ml_tables": ml_counts,
            },
            "layer2_status": layer2_status,
            "stages": {
                "compute_features": runs_map.get("compute_features"),
                "layer1_segmentation": runs_map.get("layer1_segmentation"),
                "layer2_segmentation": runs_map.get("layer2_segmentation"),
                "anomaly_model": runs_map.get("anomaly_model"),
                "forecasting_model": runs_map.get("forecasting_model"),
                "rl_agent": runs_map.get("rl_agent"),
            },
        }
    finally:
        pg.close()


@app.get("/registries/lookup")
def lookup_subscriber(
    query: str = Query(default=""),
    _user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin")),
):
    """Real PostgreSQL lookup for Instant Credit Check / Evaluation forms."""
    pg = PostgresBackend()
    try:
        q = query.strip().replace("'", "").lower()
        where = ""
        if q:
            where = (
                f"WHERE LOWER(rs.imsi_hash) LIKE '%{q}%' "
                f"OR LOWER(rs.msisdn_hash) LIKE '%{q}%' "
                f"OR LOWER(rs.home_city) LIKE '%{q}%' "
                f"OR LOWER(rs.device_model) LIKE '%{q}%'"
            )
        df = pg.query_df(f"""
            SELECT
                rs.*,
                sf.sim_age_months, sf.topup_regularity, sf.avg_monthly_topup_kz,
                sf.spend_stability, sf.airtime_loans_repaid_ratio, sf.wallet_level,
                sf.avg_throughput_dl_kbps, sf.avg_retrans_pct, sf.avg_volte_mos,
                sf.network_sessions_count, sf.total_app_time_min, sf.layer1_segment,
                sf.layer1_probs, sf.layer2_segment, sf.layer2_probs,
                mo.anomaly_score, mo.fraud_flag, mo.anomaly_reasons,
                mo.early_warning_score, mo.rl_action_label, mo.rl_credit_limit_kz,
                mo.rl_recommended_term_months, mo.rl_action_probs, mo.rl_value_estimate,
                ld.decision_status
            FROM ref_subscriber rs
            LEFT JOIN subscriber_features sf ON rs.imsi_hash = sf.imsi_hash
            LEFT JOIN model_outputs mo ON rs.imsi_hash = mo.imsi_hash
            LEFT JOIN loan_decisions ld ON rs.imsi_hash = ld.imsi_hash
            {where}
            ORDER BY COALESCE(sf.network_sessions_count, 0) DESC, rs.imsi_hash ASC
            LIMIT 10
        """)
        return {
            "success": True,
            "items": [_clean_dict(r) for r in df.to_dict(orient="records")],
        }
    finally:
        pg.close()


@app.get("/loan-decisions")
def list_loan_decisions(
    status: str = Query(default="all"),
    limit: int = Query(default=50, ge=1, le=200),
    _user: Dict[str, Any] = Depends(require_roles("approver", "admin")),
):
    pg = PostgresBackend()
    try:
        where = "" if status == "all" else f"WHERE ld.decision_status = '{status.replace(chr(39), '')}'"
        df = pg.query_df(f"""
            SELECT
                ld.*,
                rs.home_city, rs.device_make, rs.device_model, rs.tenure_months, rs.arpu_inr, rs.msisdn_hash
            FROM loan_decisions ld
            LEFT JOIN ref_subscriber rs ON ld.imsi_hash = rs.imsi_hash
            {where}
            ORDER BY ld.anomaly_score DESC
            LIMIT {limit}
        """)
        return {"success": True, "items": [_clean_dict(r) for r in df.to_dict(orient="records")]}
    finally:
        pg.close()


@app.get("/summary/portfolio")
def get_portfolio_intelligence(_user: Dict[str, Any] = Depends(require_roles("approver", "admin"))):
    pg = PostgresBackend()
    try:
        df_out = pg.query_df("SELECT * FROM model_outputs")
        if df_out.empty:
            return {"success": True, "count": 0, "message": "No scored subscribers yet."}
        return {
            "success": True,
            "count": int(len(df_out)),
            "layer1_distribution": df_out["layer1_segment"].value_counts().to_dict(),
            "layer2_distribution": df_out["layer2_segment"].value_counts().to_dict(),
            "fraud_flagged_count": int(df_out["fraud_flag"].astype(bool).sum()),
            "avg_anomaly_score": round(float(df_out["anomaly_score"].mean()), 4),
            "avg_early_warning_score": round(float(df_out["early_warning_score"].mean()), 4),
            "ppo_action_distribution": df_out["rl_action_label"].value_counts().to_dict(),
        }
    finally:
        pg.close()


@app.get("/subscribers/{imsi_hash}/intelligence")
def get_subscriber_intelligence(
    imsi_hash: str,
    _user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin")),
):
    pg = PostgresBackend()
    try:
        safe_id = imsi_hash.replace("'", "")
        df_feat = pg.query_df(f"SELECT * FROM subscriber_features WHERE imsi_hash = '{safe_id}'")
        df_out = pg.query_df(f"SELECT * FROM model_outputs WHERE imsi_hash = '{safe_id}'")
        if df_feat.empty:
            raise HTTPException(status_code=404, detail="Subscriber not found")
        return {
            "success": True,
            "features": _clean_dict(df_feat.iloc[0].to_dict()),
            "model_output": _clean_dict(df_out.iloc[0].to_dict()) if not df_out.empty else None,
        }
    finally:
        pg.close()
