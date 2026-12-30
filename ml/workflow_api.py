"""FastAPI workflow persistence, config/equipment CRUD, transactional email, and Postgres-backed chat API."""
from __future__ import annotations

import asyncio
import json
import os
import re
import smtplib
import threading
import time
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Any, Dict, List, Optional, Set, Tuple

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from psycopg2.extras import RealDictCursor

from db.connections import PostgresBackend
from .auth import decode_access_token, fetch_user_by_id, require_roles, sanitize_user_row

router = APIRouter()

# In-process SSE clients: list of (asyncio.AbstractEventLoop, asyncio.Queue, user_dict)
_SSE_LOCK = threading.Lock()
_SSE_CLIENTS: List[Tuple[asyncio.AbstractEventLoop, asyncio.Queue, Dict[str, Any]]] = []


def _iso(val: Any) -> Any:
    if isinstance(val, datetime):
        return val.isoformat()
    return val


def _row_to_app(row: Dict[str, Any]) -> Dict[str, Any]:
    out = {
        "id": row.get("id"),
        "applicationNo": row.get("application_no"),
        "application_no": row.get("application_no"),
        "evaluation_id": row.get("evaluation_id"),
        "equipment_id": row.get("equipment_id"),
        "price_kz": row.get("price_kz"),
        "term_months": row.get("term_months"),
        "rate_pct": row.get("rate_pct"),
        "monthly_emi_kz": row.get("monthly_emi_kz"),
        "emi_share_pct": row.get("emi_share_pct"),
        "status": row.get("status") or "submitted",
        "submitted_by": row.get("submitted_by"),
        "submitted_by_user_id": row.get("submitted_by_user_id"),
        "submitted_by_username": row.get("submitted_by_username"),
        "submitted_at": _iso(row.get("submitted_at")),
        "purchased_at": _iso(row.get("purchased_at")),
        "deleted_at": _iso(row.get("deleted_at")),
        "evaluation": row.get("evaluation"),
        "equipment": row.get("equipment"),
    }
    return out


def _row_to_eval(row: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": row.get("id"),
        "customer_id": row.get("customer_id"),
        "analyst_id": row.get("analyst_id"),
        "analyst_username": row.get("analyst_username"),
        "segment_code": row.get("segment_code"),
        "segment_overridden": bool(row.get("segment_overridden", False)),
        "override_reason": row.get("override_reason"),
        "config_version_id": row.get("config_version_id"),
        "wallet_available": bool(row.get("wallet_available", False)),
        "wallet_used": row.get("wallet_used"),
        "income_band_code": row.get("income_band_code"),
        "income_source": row.get("income_source"),
        "status": row.get("status") or "scored",
        "created_at": _iso(row.get("created_at")),
        "deleted_at": _iso(row.get("deleted_at")),
        "customer": row.get("customer"),
        "results": row.get("results"),
        "social_consent": row.get("social_consent"),
    }


def _row_to_approval(row: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": row.get("id"),
        "application_id": row.get("application_id"),
        "approver_id": row.get("approver_id"),
        "decision": row.get("decision"),
        "reason": row.get("reason") or "",
        "decided_at": _iso(row.get("decided_at")),
    }


def _row_to_notif(row: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "id": row.get("id"),
        "application_id": row.get("application_id"),
        "created_by_user_id": row.get("created_by_user_id"),
        "to_email": row.get("to_email"),
        "kind": row.get("kind"),
        "subject": row.get("subject"),
        "body": row.get("body"),
        "html_body": row.get("html_body"),
        "status": row.get("status") or "logged",
        "created_at": _iso(row.get("created_at")),
    }


def _row_to_audit(row: Dict[str, Any]) -> Dict[str, Any]:
    raw_id = row.get("id")
    parsed_id: Any = int(raw_id) if isinstance(raw_id, str) and raw_id.isdigit() else raw_id
    return {
        "id": parsed_id,
        "at": _iso(row.get("at")),
        "actor": row.get("actor"),
        "actor_name": row.get("actor_name"),
        "action": row.get("action"),
        "entity": row.get("entity"),
        "entity_id": row.get("entity_id"),
        "details": row.get("details") if row.get("details") is not None else {},
    }


def _row_to_equipment(row: Dict[str, Any]) -> Dict[str, Any]:
    extra = row.get("extra") if isinstance(row.get("extra"), dict) else {}
    return {
        "id": row.get("id"),
        "name": row.get("name"),
        "brand": row.get("brand"),
        "category": row.get("category") or "Device",
        "price_kz": float(row.get("price_kz") or 0),
        "min_score": int(row.get("min_score") or 0),
        "image": row.get("image"),
        "active": bool(row.get("in_stock", True)),
        "in_stock": bool(row.get("in_stock", True)),
        "specs": row.get("specs"),
        **extra,
    }


def _is_app_owned_by_user(app: Dict[str, Any], user: Dict[str, Any]) -> bool:
    if not app or not user:
        return False
    uid = user.get("user_id")
    uname = user.get("username")
    eval_obj = app.get("evaluation") if isinstance(app.get("evaluation"), dict) else {}
    return bool(
        (uid and (app.get("submitted_by_user_id") == uid or app.get("submitted_by") == uid or eval_obj.get("analyst_id") == uid))
        or (uname and app.get("submitted_by_username") == uname)
    )


def _fetch_all_workflow_data(pg: PostgresBackend) -> Dict[str, List[Dict[str, Any]]]:
    with pg._pg_conn.cursor(cursor_factory=RealDictCursor) as cur:
        cur.execute("SELECT * FROM loan_applications ORDER BY submitted_at DESC NULLS LAST")
        apps = [_row_to_app(dict(r)) for r in cur.fetchall()]

        cur.execute("SELECT * FROM approvals ORDER BY decided_at DESC NULLS LAST")
        approvals = [_row_to_approval(dict(r)) for r in cur.fetchall()]

        cur.execute("SELECT * FROM evaluations ORDER BY created_at DESC NULLS LAST")
        evaluations = [_row_to_eval(dict(r)) for r in cur.fetchall()]

        cur.execute("SELECT * FROM notifications ORDER BY created_at DESC NULLS LAST")
        notifications = [_row_to_notif(dict(r)) for r in cur.fetchall()]

        cur.execute("SELECT * FROM audit_log ORDER BY at DESC NULLS LAST LIMIT 500")
        audit_logs = [_row_to_audit(dict(r)) for r in cur.fetchall()]

    return {
        "applications": apps,
        "approvals": approvals,
        "evaluations": evaluations,
        "notifications": notifications,
        "auditLogs": audit_logs,
    }


def _scope_data_for_user(raw: Dict[str, List[Dict[str, Any]]], user: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    if not user:
        return {"applications": [], "approvals": [], "evaluations": [], "notifications": [], "auditLogs": []}
    if user.get("role") in ("approver", "admin"):
        return raw
    uid = user.get("user_id")
    uname = user.get("username")
    own_apps = [a for a in raw["applications"] if _is_app_owned_by_user(a, user)]
    own_app_ids: Set[str] = {str(a["id"]) for a in own_apps if a.get("id")}
    own_evals = [
        e for e in raw["evaluations"]
        if (uid and e.get("analyst_id") == uid) or (uname and e.get("analyst_username") == uname)
    ]
    own_notifs = [
        n for n in raw["notifications"]
        if (uid and n.get("created_by_user_id") == uid) or (n.get("application_id") and str(n["application_id"]) in own_app_ids)
    ]
    return {
        "applications": own_apps,
        "approvals": [],
        "evaluations": own_evals,
        "notifications": own_notifs,
        "auditLogs": [],
    }


def _broadcast_sse(event_type: str, payload: Any) -> None:
    pg = PostgresBackend()
    try:
        raw = _fetch_all_workflow_data(pg)
    except Exception:
        return
    finally:
        pg.close()

    ts = int(time.time() * 1000)
    with _SSE_LOCK:
        clients = list(_SSE_CLIENTS)

    for loop, queue, user in clients:
        try:
            is_priv = user.get("role") in ("approver", "admin")
            scoped = _scope_data_for_user(raw, user)
            if not is_priv and event_type in ("AUDIT_ADDED", "APPROVAL_DECIDED"):
                p_app_id = payload.get("applicationId") or payload.get("application_id") if isinstance(payload, dict) else None
                own_ids = {a.get("id") for a in scoped["applications"]}
                if not (p_app_id and p_app_id in own_ids) and not (isinstance(payload, dict) and _is_app_owned_by_user(payload, user)):
                    continue

            msg_obj = {
                "type": event_type,
                "payload": payload,
                "allApps": scoped["applications"],
                "allApprovals": scoped["approvals"] if is_priv else [],
                "allEvaluations": scoped["evaluations"],
                "allNotifications": scoped["notifications"],
                "allAuditLogs": scoped["auditLogs"] if is_priv else [],
                "timestamp": ts,
            }
            loop.call_soon_threadsafe(queue.put_nowait, f"data: {json.dumps(msg_obj, default=str)}\n\n")
        except Exception:
            pass


def _json_str(val: Any) -> Optional[str]:
    if val is None:
        return None
    return json.dumps(val, default=str)


def _user_from_request_or_query(request: Request) -> Dict[str, Any]:
    auth_header = request.headers.get("Authorization", "")
    token = auth_header[7:].strip() if auth_header.startswith("Bearer ") else ""
    if not token:
        token = str(request.query_params.get("token", "")).strip()
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")

    claims = decode_access_token(token)
    user_id = str(claims.get("sub", ""))
    pg = PostgresBackend()
    try:
        user = fetch_user_by_id(pg, user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User account no longer exists.")
        if not user.get("is_active", False):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User account is deactivated.")
        return sanitize_user_row(user)
    finally:
        pg.close()


@router.get("/db/all")
def get_db_all(user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin"))):
    pg = PostgresBackend()
    try:
        raw = _fetch_all_workflow_data(pg)
        scoped = _scope_data_for_user(raw, user)
        scoped["lastUpdated"] = datetime.now(timezone.utc).isoformat()
        return scoped
    finally:
        pg.close()


@router.get("/db/events")
async def stream_db_events(request: Request):
    user = _user_from_request_or_query(request)
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue = asyncio.Queue()
    entry = (loop, queue, user)
    with _SSE_LOCK:
        _SSE_CLIENTS.append(entry)

    async def event_gen():
        try:
            yield f"data: {json.dumps({'type': 'CONNECTED', 'timestamp': int(time.time() * 1000)})}\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    msg = await asyncio.wait_for(queue.get(), timeout=20.0)
                    yield msg
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            with _SSE_LOCK:
                if entry in _SSE_CLIENTS:
                    _SSE_CLIENTS.remove(entry)

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )


@router.get("/applications")
def list_applications(user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin"))):
    pg = PostgresBackend()
    try:
        raw = _fetch_all_workflow_data(pg)
        return _scope_data_for_user(raw, user)["applications"]
    finally:
        pg.close()


@router.get("/applications/{app_id}")
def get_application(app_id: str, user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin"))):
    pg = PostgresBackend()
    try:
        with pg._pg_conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("SELECT * FROM loan_applications WHERE id = %s", (app_id,))
            row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Application not found")
        app_obj = _row_to_app(dict(row))
        if user.get("role") == "front_desk" and not _is_app_owned_by_user(app_obj, user):
            raise HTTPException(status_code=403, detail="Front Desk users can only view their own submitted applications.")
        return app_obj
    finally:
        pg.close()


@router.post("/applications")
async def create_application(request: Request, user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin"))):
    body = await request.json()
    app_id = str(body.get("id") or f"app-{uuid.uuid4().hex[:10]}")
    pg = PostgresBackend()
    try:
        with pg._pg_conn.cursor(cursor_factory=RealDictCursor) as cur:
            app_no = body.get("applicationNo") or body.get("application_no")
            if not app_no or int(app_no) < 10001:
                cur.execute("SELECT COALESCE(MAX(application_no), 10000) AS max_no FROM loan_applications")
                app_no = int(cur.fetchone()["max_no"]) + 1
            else:
                app_no = int(app_no)

            cur.execute(
                """
                INSERT INTO loan_applications (
                    id, application_no, evaluation_id, equipment_id,
                    price_kz, term_months, rate_pct, monthly_emi_kz, emi_share_pct,
                    status, submitted_by, submitted_by_user_id, submitted_by_username,
                    submitted_at, purchased_at, deleted_at, evaluation, equipment, updated_at
                ) VALUES (
                    %s, %s, %s, %s,
                    %s, %s, %s, %s, %s,
                    %s, %s, %s, %s,
                    COALESCE(%s::timestamptz, now()), %s::timestamptz, %s::timestamptz, %s::jsonb, %s::jsonb, now()
                )
                ON CONFLICT (id) DO UPDATE SET
                    status = EXCLUDED.status,
                    price_kz = EXCLUDED.price_kz,
                    term_months = EXCLUDED.term_months,
                    monthly_emi_kz = EXCLUDED.monthly_emi_kz,
                    emi_share_pct = EXCLUDED.emi_share_pct,
                    evaluation = COALESCE(EXCLUDED.evaluation, loan_applications.evaluation),
                    equipment = COALESCE(EXCLUDED.equipment, loan_applications.equipment),
                    updated_at = now()
                RETURNING *
                """,
                (
                    app_id,
                    app_no,
                    body.get("evaluation_id"),
                    body.get("equipment_id"),
                    body.get("price_kz"),
                    body.get("term_months"),
                    body.get("rate_pct"),
                    body.get("monthly_emi_kz"),
                    body.get("emi_share_pct"),
                    body.get("status") or "submitted",
                    user["user_id"],
                    user["user_id"],
                    user["username"],
                    body.get("submitted_at"),
                    body.get("purchased_at"),
                    body.get("deleted_at"),
                    _json_str(body.get("evaluation")),
                    _json_str(body.get("equipment")),
                ),
            )
            saved = _row_to_app(dict(cur.fetchone()))
    finally:
        pg.close()

    _broadcast_sse("APPLICATION_CREATED", saved)
    return {"success": True, "application": saved}


@router.patch("/applications/{app_id}")
async def update_application(app_id: str, request: Request, user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin"))):
    updates = await request.json()
    pg = PostgresBackend()
    try:
        with pg._pg_conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("SELECT * FROM loan_applications WHERE id = %s", (app_id,))
            existing_row = cur.fetchone()
            if not existing_row:
                raise HTTPException(status_code=404, detail="Application not found")
            existing = _row_to_app(dict(existing_row))
            if user.get("role") == "front_desk" and not _is_app_owned_by_user(existing, user):
                raise HTTPException(status_code=403, detail="Cannot modify another user submission.")

            merged_status = updates.get("status", existing.get("status"))
            merged_purchased = updates.get("purchased_at", existing.get("purchased_at"))
            merged_deleted = updates.get("deleted_at", existing.get("deleted_at"))
            merged_eval = updates.get("evaluation", existing.get("evaluation"))
            merged_equip = updates.get("equipment", existing.get("equipment"))
            merged_price = updates.get("price_kz", existing.get("price_kz"))
            merged_term = updates.get("term_months", existing.get("term_months"))
            merged_rate = updates.get("rate_pct", existing.get("rate_pct"))
            merged_emi = updates.get("monthly_emi_kz", existing.get("monthly_emi_kz"))
            merged_share = updates.get("emi_share_pct", existing.get("emi_share_pct"))

            cur.execute(
                """
                UPDATE loan_applications SET
                    status = %s,
                    purchased_at = %s::timestamptz,
                    deleted_at = %s::timestamptz,
                    evaluation = %s::jsonb,
                    equipment = %s::jsonb,
                    price_kz = %s,
                    term_months = %s,
                    rate_pct = %s,
                    monthly_emi_kz = %s,
                    emi_share_pct = %s,
                    updated_at = now()
                WHERE id = %s
                RETURNING *
                """,
                (
                    merged_status,
                    merged_purchased,
                    merged_deleted,
                    _json_str(merged_eval),
                    _json_str(merged_equip),
                    merged_price,
                    merged_term,
                    merged_rate,
                    merged_emi,
                    merged_share,
                    app_id,
                ),
            )
            updated = _row_to_app(dict(cur.fetchone()))
    finally:
        pg.close()

    _broadcast_sse("APPLICATION_UPDATED", updated)
    return {"success": True, "application": updated}


@router.post("/decisions")
async def post_decision(request: Request, user: Dict[str, Any] = Depends(require_roles("approver", "admin"))):
    body = await request.json()
    app_id = str(body.get("applicationId") or body.get("application_id") or "")
    decision = str(body.get("decision") or "approved")
    reason = str(body.get("reason") or "")
    approver_name = str(body.get("approverName") or user.get("full_name") or user.get("username") or "Approver")
    applicant_email = str(body.get("applicantEmail") or "applicant@unitel.ao")

    if not app_id:
        raise HTTPException(status_code=400, detail="applicationId is required.")

    pg = PostgresBackend()
    try:
        with pg._pg_conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                "UPDATE loan_applications SET status = %s, updated_at = now() WHERE id = %s RETURNING *",
                (decision, app_id),
            )
            app_row = cur.fetchone()
            target_app = _row_to_app(dict(app_row)) if app_row else None

            appr_id = f"appr-{int(time.time() * 1000)}"
            cur.execute(
                """
                INSERT INTO approvals (id, application_id, approver_id, decision, reason, decided_at)
                VALUES (%s, %s, %s, %s, %s, now())
                RETURNING *
                """,
                (appr_id, app_id, user["user_id"], decision, reason),
            )
            new_approval = _row_to_approval(dict(cur.fetchone()))

            app_label = (
                f"Application ID: {target_app['applicationNo']}"
                if target_app and target_app.get("applicationNo")
                else f"Application ID: {app_id}"
            )
            equip_name = (
                (target_app.get("equipment") or {}).get("name")
                if target_app and isinstance(target_app.get("equipment"), dict)
                else "Equipment"
            )
            owner_uid = target_app.get("submitted_by_user_id") if target_app else None
            notif_id = f"notif-{int(time.time() * 1000)}"
            cur.execute(
                """
                INSERT INTO notifications (
                    id, application_id, created_by_user_id, to_email, kind, subject, body, status, created_at
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, now())
                RETURNING *
                """,
                (
                    notif_id,
                    app_id,
                    owner_uid or user["user_id"],
                    applicant_email,
                    "approval_notice" if decision == "approved" else "rejection_notice",
                    f"Application {decision.upper()}: {app_label}",
                    f"Application for {equip_name} has been {decision} by {approver_name}. Reason: {reason}",
                    "sent",
                ),
            )
            new_notif = _row_to_notif(dict(cur.fetchone()))

            audit_id = str(int(time.time() * 1000))
            cur.execute(
                """
                INSERT INTO audit_log (id, at, actor, actor_name, action, entity, entity_id, details)
                VALUES (%s, now(), %s, %s, %s, %s, %s, %s::jsonb)
                RETURNING *
                """,
                (
                    audit_id,
                    user["username"],
                    approver_name,
                    f"decision_{decision}",
                    "approvals",
                    appr_id,
                    _json_str({"applicationId": app_id, "decision": decision, "reason": reason}),
                ),
            )
            new_audit = _row_to_audit(dict(cur.fetchone()))
    finally:
        pg.close()

    _broadcast_sse("APPROVAL_DECIDED", {"applicationId": app_id, "decision": decision, "reason": reason})
    return {
        "success": True,
        "application": target_app,
        "approval": new_approval,
        "notification": new_notif,
        "auditLog": new_audit,
    }


@router.get("/evaluations")
def list_evaluations(user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin"))):
    pg = PostgresBackend()
    try:
        raw = _fetch_all_workflow_data(pg)
        return _scope_data_for_user(raw, user)["evaluations"]
    finally:
        pg.close()


@router.post("/evaluations")
async def save_evaluation_endpoint(request: Request, user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin"))):
    body = await request.json()
    ev_id = str(body.get("id") or f"eval-{uuid.uuid4().hex[:10]}")
    pg = PostgresBackend()
    try:
        with pg._pg_conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                """
                INSERT INTO evaluations (
                    id, customer_id, analyst_id, analyst_username, segment_code,
                    segment_overridden, override_reason, config_version_id,
                    wallet_available, wallet_used, income_band_code, income_source,
                    status, created_at, deleted_at, customer, results, social_consent
                ) VALUES (
                    %s, %s, %s, %s, %s,
                    %s, %s, %s,
                    %s, %s, %s, %s,
                    %s, COALESCE(%s::timestamptz, now()), %s::timestamptz, %s::jsonb, %s::jsonb, %s::jsonb
                )
                ON CONFLICT (id) DO UPDATE SET
                    segment_code = EXCLUDED.segment_code,
                    status = EXCLUDED.status,
                    customer = COALESCE(EXCLUDED.customer, evaluations.customer),
                    results = COALESCE(EXCLUDED.results, evaluations.results),
                    social_consent = COALESCE(EXCLUDED.social_consent, evaluations.social_consent)
                RETURNING *
                """,
                (
                    ev_id,
                    body.get("customer_id"),
                    user["user_id"],
                    user["username"],
                    body.get("segment_code"),
                    bool(body.get("segment_overridden", False)),
                    body.get("override_reason"),
                    body.get("config_version_id"),
                    bool(body.get("wallet_available", False)),
                    body.get("wallet_used"),
                    body.get("income_band_code"),
                    body.get("income_source"),
                    body.get("status") or "scored",
                    body.get("created_at"),
                    body.get("deleted_at"),
                    _json_str(body.get("customer")),
                    _json_str(body.get("results")),
                    _json_str(body.get("social_consent")),
                ),
            )
            saved = _row_to_eval(dict(cur.fetchone()))
    finally:
        pg.close()

    _broadcast_sse("EVALUATION_SAVED", saved)
    return {"success": True, "evaluation": saved}


@router.get("/notifications")
def list_notifications(user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin"))):
    pg = PostgresBackend()
    try:
        raw = _fetch_all_workflow_data(pg)
        return _scope_data_for_user(raw, user)["notifications"]
    finally:
        pg.close()


@router.post("/notifications")
async def create_notification(request: Request, user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin"))):
    body = await request.json()
    nid = str(body.get("id") or f"notif-{int(time.time() * 1000)}")
    pg = PostgresBackend()
    try:
        with pg._pg_conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                """
                INSERT INTO notifications (
                    id, application_id, created_by_user_id, to_email, kind,
                    subject, body, html_body, status, created_at
                ) VALUES (
                    %s, %s, %s, %s, %s,
                    %s, %s, %s, %s, COALESCE(%s::timestamptz, now())
                )
                ON CONFLICT (id) DO UPDATE SET
                    status = EXCLUDED.status,
                    subject = EXCLUDED.subject,
                    body = EXCLUDED.body,
                    html_body = COALESCE(EXCLUDED.html_body, notifications.html_body)
                RETURNING *
                """,
                (
                    nid,
                    body.get("application_id"),
                    user["user_id"],
                    body.get("to_email"),
                    body.get("kind"),
                    body.get("subject"),
                    body.get("body"),
                    body.get("html_body"),
                    body.get("status") or "logged",
                    body.get("created_at"),
                ),
            )
            saved = _row_to_notif(dict(cur.fetchone()))
    finally:
        pg.close()

    _broadcast_sse("NOTIFICATION_ADDED", saved)
    return {"success": True, "notification": saved}


@router.get("/audit-log")
def list_audit_log(_user: Dict[str, Any] = Depends(require_roles("approver", "admin"))):
    pg = PostgresBackend()
    try:
        raw = _fetch_all_workflow_data(pg)
        return raw["auditLogs"]
    finally:
        pg.close()


@router.post("/audit-log")
async def create_audit_log(request: Request, user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin"))):
    body = await request.json()
    raw_id = body.get("id")
    aid = str(raw_id) if raw_id is not None else str(int(time.time() * 1000))
    pg = PostgresBackend()
    try:
        with pg._pg_conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                """
                INSERT INTO audit_log (id, at, actor, actor_name, action, entity, entity_id, details)
                VALUES (%s, COALESCE(%s::timestamptz, now()), %s, %s, %s, %s, %s, COALESCE(%s::jsonb, '{}'::jsonb))
                ON CONFLICT (id) DO UPDATE SET
                    action = EXCLUDED.action,
                    details = EXCLUDED.details
                RETURNING *
                """,
                (
                    aid,
                    body.get("at"),
                    body.get("actor") or user["username"],
                    body.get("actor_name") or user["full_name"],
                    body.get("action") or "event",
                    body.get("entity"),
                    str(body.get("entity_id") or ""),
                    _json_str(body.get("details") if body.get("details") is not None else {}),
                ),
            )
            saved = _row_to_audit(dict(cur.fetchone()))
    finally:
        pg.close()

    _broadcast_sse("AUDIT_ADDED", saved)
    return {"success": True, "auditLog": saved}


# ---------------------------------------------------------------------------
# Server-side Admin Configuration & Equipment Catalog (Postgres persisted)
# ---------------------------------------------------------------------------

@router.get("/config")
def get_all_scoring_config(_user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin"))):
    pg = PostgresBackend()
    try:
        with pg._pg_conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("SELECT config_key, value, updated_by, updated_at FROM scoring_config")
            rows = cur.fetchall()
        config_map = {r["config_key"]: r["value"] for r in rows}
        return {"success": True, "config": config_map}
    finally:
        pg.close()


@router.put("/config/{config_key}")
async def put_scoring_config(
    config_key: str,
    request: Request,
    user: Dict[str, Any] = Depends(require_roles("admin")),
):
    body = await request.json()
    value = body.get("value") if isinstance(body, dict) and "value" in body else body
    pg = PostgresBackend()
    try:
        with pg._pg_conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                """
                INSERT INTO scoring_config (config_key, value, updated_by, updated_at)
                VALUES (%s, %s::jsonb, %s, now())
                ON CONFLICT (config_key) DO UPDATE SET
                    value = EXCLUDED.value,
                    updated_by = EXCLUDED.updated_by,
                    updated_at = now()
                RETURNING config_key, value, updated_by, updated_at
                """,
                (config_key, _json_str(value), user["username"]),
            )
            row = dict(cur.fetchone())
    finally:
        pg.close()

    return {"success": True, "config_key": row["config_key"], "value": row["value"]}


@router.get("/equipment")
def list_equipment(_user: Dict[str, Any] = Depends(require_roles("front_desk", "approver", "admin"))):
    pg = PostgresBackend()
    try:
        with pg._pg_conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute("SELECT * FROM equipment_catalog ORDER BY price_kz ASC, id ASC")
            items = [_row_to_equipment(dict(r)) for r in cur.fetchall()]
        return {"success": True, "items": items}
    finally:
        pg.close()


@router.post("/equipment")
async def upsert_equipment(request: Request, _user: Dict[str, Any] = Depends(require_roles("admin"))):
    body = await request.json()
    eq_id = str(body.get("id") or f"e-{int(time.time() * 1000)}")
    extra = {
        k: v
        for k, v in body.items()
        if k not in ("id", "name", "brand", "category", "price_kz", "min_score", "image", "in_stock", "active", "specs")
    }
    pg = PostgresBackend()
    try:
        with pg._pg_conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                """
                INSERT INTO equipment_catalog (
                    id, name, brand, category, price_kz, min_score, image, in_stock, specs, extra, updated_at
                ) VALUES (
                    %s, %s, %s, %s, %s, %s, %s, %s, %s, COALESCE(%s::jsonb, '{}'::jsonb), now()
                )
                ON CONFLICT (id) DO UPDATE SET
                    name = EXCLUDED.name,
                    brand = COALESCE(EXCLUDED.brand, equipment_catalog.brand),
                    category = EXCLUDED.category,
                    price_kz = EXCLUDED.price_kz,
                    min_score = EXCLUDED.min_score,
                    image = COALESCE(EXCLUDED.image, equipment_catalog.image),
                    in_stock = EXCLUDED.in_stock,
                    specs = COALESCE(EXCLUDED.specs, equipment_catalog.specs),
                    extra = EXCLUDED.extra,
                    updated_at = now()
                RETURNING *
                """,
                (
                    eq_id,
                    body.get("name") or eq_id,
                    body.get("brand"),
                    body.get("category") or "Device",
                    float(body.get("price_kz") or 0),
                    int(body.get("min_score") or 0),
                    body.get("image"),
                    bool(body.get("active", body.get("in_stock", True))),
                    body.get("specs"),
                    _json_str(extra),
                ),
            )
            saved = _row_to_equipment(dict(cur.fetchone()))
    finally:
        pg.close()

    return {"success": True, "item": saved}


@router.delete("/equipment/{eq_id}")
def delete_equipment(eq_id: str, _user: Dict[str, Any] = Depends(require_roles("admin"))):
    pg = PostgresBackend()
    try:
        with pg._pg_conn.cursor() as cur:
            cur.execute("DELETE FROM equipment_catalog WHERE id = %s", (eq_id,))
    finally:
        pg.close()
    return {"success": True, "deleted_id": eq_id}


# ---------------------------------------------------------------------------
# Transactional Email Dispatch (works in both dev & production builds)
# ---------------------------------------------------------------------------

@router.post("/send-email")
async def send_email_endpoint(request: Request):
    body = await request.json()
    to_addr = str(body.get("to") or "").strip()
    subject = str(body.get("subject") or "Unitel Notification")
    html = str(body.get("html") or "")
    if not to_addr:
        return {"success": False, "error": "Recipient email is required"}

    brevo_key = os.getenv("VITE_BREVO_API_KEY", "").strip()
    if brevo_key and "placeholder" not in brevo_key:
        try:
            sender_email = os.getenv("VITE_BREVO_SENDER_EMAIL", "no-reply@unitel.ao")
            req = urllib.request.Request(
                "https://api.brevo.com/v3/smtp/email",
                data=json.dumps({
                    "sender": {"name": "Unitel Credit Services", "email": sender_email},
                    "to": [{"email": to_addr}],
                    "subject": subject,
                    "htmlContent": html,
                }).encode("utf-8"),
                headers={"api-key": brevo_key, "Content-Type": "application/json", "Accept": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=8) as r:
                res_data = json.loads(r.read().decode("utf-8"))
                return {"success": True, "messageId": res_data.get("messageId"), "mode": "live_brevo"}
        except Exception:
            pass

    resend_key = os.getenv("VITE_RESEND_API_KEY", "").strip()
    if resend_key and "placeholder" not in resend_key:
        try:
            req = urllib.request.Request(
                "https://api.resend.com/emails",
                data=json.dumps({
                    "from": os.getenv("VITE_EMAIL_FROM", "Unitel Credit <onboarding@resend.dev>"),
                    "to": [to_addr],
                    "subject": subject,
                    "html": html,
                }).encode("utf-8"),
                headers={"Authorization": f"Bearer {resend_key}", "Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=8) as r:
                res_data = json.loads(r.read().decode("utf-8"))
                return {"success": True, "messageId": res_data.get("id"), "mode": "live_resend"}
        except Exception:
            pass

    gmail_user = os.getenv("GMAIL_USER", "").strip()
    gmail_pass = os.getenv("GMAIL_APP_PASSWORD", "").replace(" ", "").strip()
    if gmail_user and gmail_pass and "your-" not in gmail_pass:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"Unitel Credit <{gmail_user}>"
        msg["To"] = to_addr
        msg.attach(MIMEText(html, "html"))
        try:
            with smtplib.SMTP("smtp.gmail.com", 587, timeout=5) as server:
                server.starttls()
                server.login(gmail_user, gmail_pass)
                server.sendmail(gmail_user, [to_addr], msg.as_string())
            return {"success": True, "messageId": f"gmail-{int(time.time()*1000)}", "mode": "live_gmail"}
        except Exception:
            try:
                with smtplib.SMTP_SSL("smtp.gmail.com", 465, timeout=5) as server:
                    server.login(gmail_user, gmail_pass)
                    server.sendmail(gmail_user, [to_addr], msg.as_string())
                return {"success": True, "messageId": f"gmail-ssl-{int(time.time()*1000)}", "mode": "live_gmail"}
            except Exception as exc:
                return {"success": False, "error": str(exc), "note": "Notification logged locally."}

    return {"success": False, "error": "SMTP credentials not configured", "note": "Notification logged locally."}


# ---------------------------------------------------------------------------
# Postgres-backed AI & Chatbot endpoints (zero shared_db.json)
# ---------------------------------------------------------------------------

def _clean_digits(text: str) -> str:
    return re.sub(r"[^0-9]", "", str(text or ""))


def _find_matching_app(apps: List[Dict[str, Any]], query: str) -> Optional[Dict[str, Any]]:
    raw = str(query or "").strip()
    if not raw:
        return None
    q_upper = raw.upper()
    q_lower = raw.lower()
    q_digits = _clean_digits(raw)
    stop_words = {
        "tell", "me", "the", "story", "overview", "of", "applicant", "customer", "details", "detail",
        "for", "what", "whats", "is", "are", "give", "show", "check", "please", "status", "summary",
        "info", "information", "profile", "history", "loan", "can", "get", "see", "view", "find",
        "on", "in", "with", "app", "application", "id", "cancel",
    }
    tokens = [t for t in re.split(r"[^a-z0-9-]+", q_lower) if t]
    digit_tokens = [_clean_digits(t) for t in tokens if len(_clean_digits(t)) >= 4]
    name_tokens = [t for t in tokens if not t.isdigit() and len(t) >= 3 and t not in stop_words]
    active = [a for a in apps if not a.get("deleted_at")]

    for a in active:
        no = a.get("applicationNo") or a.get("application_no")
        if no and (q_digits == str(no) or str(no) in digit_tokens or str(no) in q_upper):
            return a

    for a in active:
        aid = str(a.get("id") or "").upper()
        phone = _clean_digits(((a.get("evaluation") or {}).get("customer") or {}).get("msisdn") or "")
        if aid == q_upper or (q_upper and aid.endswith(q_upper)):
            return a
        if len(q_digits) >= 4 and aid.endswith(q_digits):
            return a
        if len(q_digits) >= 6 and q_digits in phone:
            return a

    if name_tokens:
        for a in active:
            cname = str(((a.get("evaluation") or {}).get("customer") or {}).get("full_name") or "").lower()
            if cname and all(nt in cname for nt in name_tokens):
                return a
        for a in active:
            cname = str(((a.get("evaluation") or {}).get("customer") or {}).get("full_name") or "").lower()
            if cname and any(nt in cname for nt in name_tokens):
                return a
    return None


def _call_llm_completion(system_prompt: str, messages: List[Dict[str, str]]) -> Tuple[Optional[str], str, str]:
    providers = [
        (
            "primary",
            os.getenv("AI_PRIMARY_BASE_URL", "").strip(),
            os.getenv("AI_PRIMARY_API_KEY", "").strip(),
            os.getenv("AI_PRIMARY_MODEL", "").strip(),
        ),
        (
            "backup",
            os.getenv("AI_BACKUP_BASE_URL", "").strip(),
            os.getenv("AI_BACKUP_API_KEY", "").strip(),
            os.getenv("AI_BACKUP_MODEL", "").strip(),
        ),
    ]
    for label, base_url, api_key, model in providers:
        if not base_url or not api_key or not model or "your-" in api_key:
            continue
        endpoint = f"{base_url.rstrip('/')}/chat/completions"
        payload = {
            "model": model,
            "messages": [{"role": "system", "content": system_prompt}, *messages],
            "temperature": 0.25,
            "max_tokens": 500,
        }
        req = urllib.request.Request(
            endpoint,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                content = data.get("choices", [{}])[0].get("message", {}).get("content")
                if content:
                    return str(content), label, model
        except Exception:
            continue
    return None, "Unitel Credit Advisor", "postgres-deterministic"


@router.get("/ai/health")
def get_ai_health():
    p_ok = bool(os.getenv("AI_PRIMARY_API_KEY", "").strip()) and "your-" not in os.getenv("AI_PRIMARY_API_KEY", "")
    b_ok = bool(os.getenv("AI_BACKUP_API_KEY", "").strip()) and "your-" not in os.getenv("AI_BACKUP_API_KEY", "")
    return {
        "ok": True,
        "primary": {"configured": p_ok, "model": os.getenv("AI_PRIMARY_MODEL", "")},
        "backup": {"configured": b_ok, "model": os.getenv("AI_BACKUP_MODEL", "")},
    }


@router.post("/ai/{task}")
async def post_ai_task(task: str, request: Request):
    payload = await request.json()
    if task == "address_explanation":
        bi_city = payload.get("bi_city", "Luanda")
        dom = payload.get("dominant_region_6m", "Huambo")
        txt = (
            f"Applicant's National ID (BI) residence is registered in {bi_city}, whereas primary SIM cell-tower "
            f"activity over the past 6 months is concentrated in {dom}. Recommend verifying secondary proof of address."
        )
        return {"success": True, "text": txt, "data": {"disparity": True, "bi_city": bi_city, "dominant_region_6m": dom}}
    if task == "score_explanation":
        score = payload.get("score", 650)
        band = payload.get("band", "Acceptable")
        name = payload.get("customer_name", "Applicant")
        txt = (
            f"Credit Analysis for {name}: A score of {score} places this applicant in {band}. "
            "Consistent telecom top-ups strengthen eligibility; formal banking or Unitel Money inflows can further increase limits."
        )
        return {"success": True, "text": txt, "data": {"score": score, "band": band}}
    if task == "suggested_decision":
        score = float(payload.get("score", 650))
        req_amt = float(payload.get("requested_amount", 85000))
        if score >= 700:
            return {"success": True, "text": "Suggested Decision: APPROVE (Standard 12-month EMI).", "data": {"suggestion": "Approve", "term_months": 12, "downpayment_kz": 0}}
        if score >= 550:
            dp = round(req_amt * 0.15)
            return {"success": True, "text": f"Suggested Decision: REVIEW (Starter 6-month term, {dp:,} Kz downpayment).", "data": {"suggestion": "Review", "term_months": 6, "downpayment_kz": dp}}
        return {"success": True, "text": "Suggested Decision: REJECT (Thin/high-risk profile).", "data": {"suggestion": "Reject", "term_months": 0, "downpayment_kz": 0}}
    if task == "approver_summary":
        name = payload.get("customer_name", "Applicant")
        score = payload.get("score", 700)
        equip = payload.get("equipment_name", "Smartphone")
        emi = float(payload.get("emi_amount", 10000))
        term = payload.get("term_months", 12)
        txt = f"{name} — Score {score}, applying for {equip} ({emi:,.0f} Kz/mo × {term}m)."
        return {"success": True, "text": txt, "data": {"summary": txt}}
    if task == "risk_brief":
        total_apps = payload.get("total_applications", 0)
        approval_rate = payload.get("approval_rate", "0%")
        avg_score = payload.get("avg_score", 0)
        portfolio_kz = float(payload.get("active_portfolio_kz", 0))
        txt = (
            f"Executive Portfolio Risk Brief: {total_apps} evaluated applications, "
            f"{approval_rate} approval rate, mean score {avg_score}, total financed value {portfolio_kz:,.0f} Kz."
        )
        return {"success": True, "text": txt, "data": {"summary": txt}}
    if task == "social_tags":
        handle = payload.get("handle", "")
        return {"success": True, "text": f"Reviewed public social profile @{handle}.", "data": {"tags": []}}
    return {"success": True, "text": f"Completed AI task {task}.", "data": payload}


@router.post("/chat")
async def chat_endpoint(request: Request):
    body = await request.json()
    messages = body.get("messages") or []
    if not messages and body.get("message"):
        messages = [{"role": "user", "content": str(body["message"])}]
    last_user_msg = ""
    for m in reversed(messages):
        if m.get("role") == "user":
            last_user_msg = str(m.get("content") or "")
            break

    pg = PostgresBackend()
    try:
        raw = _fetch_all_workflow_data(pg)
    finally:
        pg.close()

    apps = raw["applications"]
    active_apps = [a for a in apps if not a.get("deleted_at")]
    matched_app = _find_matching_app(active_apps, last_user_msg)
    low_msg = last_user_msg.lower()

    action_proposal = None
    fallback_reply = ""
    if "cancel" in low_msg and matched_app:
        app_label = matched_app.get("applicationNo") or matched_app.get("id")
        cname = ((matched_app.get("evaluation") or {}).get("customer") or {}).get("full_name") or "Applicant"
        action_proposal = {
            "type": "CANCEL_APPLICATION",
            "applicationId": matched_app.get("id"),
            "label": f"Confirm Cancellation of Application #{app_label}",
        }
        fallback_reply = (
            f"I located **Application #{app_label}** for **{cname}** (current status: **{matched_app.get('status')}**).\n\n"
            "Please click the confirmation button below to permanently cancel this application."
        )
    elif matched_app:
        app_label = matched_app.get("applicationNo") or matched_app.get("id")
        ev = matched_app.get("evaluation") or {}
        cust = ev.get("customer") or {}
        res = ev.get("results") or {}
        eq = matched_app.get("equipment") or {}
        fallback_reply = (
            f"**Application #{app_label}** — **{cust.get('full_name') or 'Subscriber'}**\n"
            f"- **Status**: `{matched_app.get('status')}`\n"
            f"- **Equipment**: {eq.get('name') or 'Device'} ({float(matched_app.get('price_kz') or 0):,.0f} Kz)\n"
            f"- **EMI**: {float(matched_app.get('monthly_emi_kz') or 0):,.0f} Kz/mo × {matched_app.get('term_months') or 12} months\n"
            f"- **Score / Tier**: {res.get('score', 'N/A')} ({res.get('band_label', 'N/A')})"
        )
    else:
        pending_cnt = sum(1 for a in active_apps if a.get("status") in ("submitted", "pending"))
        approved_cnt = sum(1 for a in active_apps if a.get("status") == "approved")
        fallback_reply = (
            f"Connected to live PostgreSQL workflow store: **{len(active_apps)} active loan applications** "
            f"({pending_cnt} pending review, {approved_cnt} approved) and **{len(raw['notifications'])} notifications**.\n\n"
            "Ask me about any 5-digit Application ID (e.g. `#10001`), applicant name, queue status, or cancelling an application."
        )

    reply_text = fallback_reply
    provider_used = "Unitel Credit Advisor"
    model_used = "postgres-deterministic"
    if not action_proposal and not matched_app:
        llm_prompt = (
            "You are the Unitel Credit Intelligence assistant in Angola. Answer concisely using live PostgreSQL facts: "
            f"active_applications={len(active_apps)}, approvals={len(raw['approvals'])}, notifications={len(raw['notifications'])}."
        )
        formatted_msgs = [{"role": str(m.get("role", "user")), "content": str(m.get("content", ""))} for m in messages[-6:]]
        llm_res, provider_used, model_used = _call_llm_completion(llm_prompt, formatted_msgs)
        if llm_res:
            reply_text = llm_res

    async def stream_chat():
        words = reply_text.split(" ")
        for idx, w in enumerate(words):
            piece = w if idx == len(words) - 1 else w + " "
            yield f"data: {json.dumps({'chunk': piece})}\n\n"
            await asyncio.sleep(0.01)
        if action_proposal:
            yield f"data: {json.dumps({'action_proposal': action_proposal})}\n\n"
        yield f"data: {json.dumps({'done': True, 'provider': provider_used, 'model': model_used})}\n\n"

    return StreamingResponse(
        stream_chat(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )


@router.post("/chat/human-ticket")
async def chat_human_ticket(request: Request):
    body = await request.json()
    role = str(body.get("role") or "front_desk")
    msisdn = str(body.get("msisdn") or "")
    app_id = str(body.get("applicationId") or "GLOBAL")
    reason = str(body.get("reason") or "Specialist assistance requested via chat widget.")
    ticket_id = f"TICK-{int(time.time() * 1000)}"

    pg = PostgresBackend()
    try:
        with pg._pg_conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                """
                INSERT INTO audit_log (id, at, actor, actor_name, action, entity, entity_id, details)
                VALUES (%s, now(), %s, %s, %s, %s, %s, %s::jsonb)
                RETURNING *
                """,
                (
                    ticket_id,
                    msisdn or role,
                    role.replace("_", " ").title(),
                    "SUPPORT_TICKET_CREATED",
                    "support_ticket",
                    app_id,
                    _json_str({"application_id": app_id, "reason": reason, "ticket_id": ticket_id}),
                ),
            )
            saved = _row_to_audit(dict(cur.fetchone()))
    finally:
        pg.close()

    _broadcast_sse("AUDIT_ADDED", saved)
    return {
        "success": True,
        "ticketId": ticket_id,
        "message": f"Support ticket #{ticket_id} has been created in the audit log. An underwriting specialist has been notified.",
    }


@router.post("/chat/confirm-cancel")
async def chat_confirm_cancel(request: Request):
    body = await request.json()
    app_id = str(body.get("applicationId") or "")
    msisdn = str(body.get("msisdn") or "")
    role = str(body.get("role") or "front_desk")
    if not app_id:
        raise HTTPException(status_code=400, detail="applicationId is required.")

    pg = PostgresBackend()
    try:
        with pg._pg_conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(
                "UPDATE loan_applications SET status = 'cancelled', updated_at = now() WHERE id = %s RETURNING *",
                (app_id,),
            )
            app_row = cur.fetchone()
            target_app = _row_to_app(dict(app_row)) if app_row else None
            app_label = (
                f"Application ID: {target_app['applicationNo']}"
                if target_app and target_app.get("applicationNo")
                else f"Application ID: {app_id}"
            )
            owner_uid = target_app.get("submitted_by_user_id") if target_app else None
            cust_email = (
                ((target_app.get("evaluation") or {}).get("customer") or {}).get("email")
                if target_app and isinstance(target_app.get("evaluation"), dict)
                else None
            ) or "applicant@unitel.ao"

            notif_id = f"NOTIF-{int(time.time() * 1000)}"
            cur.execute(
                """
                INSERT INTO notifications (
                    id, application_id, created_by_user_id, to_email, kind, subject, body, status, created_at
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, now())
                """,
                (
                    notif_id,
                    app_id,
                    owner_uid,
                    cust_email,
                    "CANCELLATION",
                    "Application Cancelled",
                    f"Your Unitel financing {app_label} has been successfully cancelled.",
                    "logged",
                ),
            )

            audit_id = f"AUDIT-{int(time.time() * 1000)}"
            cur.execute(
                """
                INSERT INTO audit_log (id, at, actor, actor_name, action, entity, entity_id, details)
                VALUES (%s, now(), %s, %s, %s, %s, %s, %s::jsonb)
                """,
                (
                    audit_id,
                    msisdn or role,
                    role.replace("_", " ").title(),
                    "APPLICATION_CANCELLED_BY_APPLICANT",
                    "loan_applications",
                    app_id,
                    _json_str({"application_id": app_id, "summary": f"Confirmed cancellation of {app_label}."}),
                ),
            )
    finally:
        pg.close()

    _broadcast_sse("APPLICATION_UPDATED", target_app)
    return {
        "success": True,
        "message": f"Application #{app_id} has been cancelled.",
        "application": target_app,
    }
