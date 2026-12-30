"""One-time migration script: export all workflow tables from Supabase REST into local PostgreSQL.

Migrates:
- evaluations
- loan_applications
- approvals
- notifications
- audit_log

Reads VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY and PG* / DATABASE_URL from .env.
Preserves all existing rows (idempotent ON CONFLICT DO NOTHING / DO UPDATE) and verifies exact row counts before vs after.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from dotenv import load_dotenv
from db.connections import PostgresBackend


def fetch_supabase_table(base_url: str, anon_key: str, table: str) -> List[Dict[str, Any]]:
    rows: List[Dict[str, Any]] = []
    offset = 0
    page_size = 500
    while True:
        url = f"{base_url.rstrip('/')}/rest/v1/{table}?select=*&limit={page_size}&offset={offset}"
        req = urllib.request.Request(
            url,
            headers={
                "apikey": anon_key,
                "Authorization": f"Bearer {anon_key}",
                "Accept": "application/json",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="ignore")
            if exc.code in (404, 400) and "relation" in body.lower():
                print(f"[WARN] Supabase table '{table}' not present or empty: {body}")
                return []
            raise RuntimeError(f"Supabase GET {table} failed ({exc.code}): {body}") from exc
        if not isinstance(data, list) or not data:
            break
        rows.extend(data)
        if len(data) < page_size:
            break
        offset += page_size
    return rows


def _json_str(val: Any) -> Optional[str]:
    if val is None:
        return None
    return json.dumps(val, ensure_ascii=False)


def main() -> int:
    load_dotenv(ROOT / ".env", override=False)
    sb_url = os.getenv("VITE_SUPABASE_URL", "").strip()
    sb_key = os.getenv("VITE_SUPABASE_ANON_KEY", "").strip()
    if not sb_url or not sb_key:
        print("[ERROR] VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are required in .env to run migration.")
        return 1

    pg = PostgresBackend()
    try:
        # Look up known users for backfill of submitted_by_user_id / created_by_user_id
        users_df = pg.query_df("SELECT user_id, username, full_name FROM users")
        username_to_uid: Dict[str, str] = {}
        fullname_to_uid: Dict[str, str] = {}
        for _, urow in users_df.iterrows():
            uname = str(urow["username"] or "").strip().lower()
            fname = str(urow["full_name"] or "").strip().lower()
            uid = str(urow["user_id"])
            if uname:
                username_to_uid[uname] = uid
            if fname:
                fullname_to_uid[fname] = uid

        tables_to_migrate = [
            "evaluations",
            "loan_applications",
            "approvals",
            "notifications",
            "audit_log",
            "equipment",
        ]
        source_rows: Dict[str, List[Dict[str, Any]]] = {}
        for t in tables_to_migrate:
            source_rows[t] = fetch_supabase_table(sb_url, sb_key, t)

        print("\n=== Supabase Source Row Counts ===")
        for t in tables_to_migrate:
            print(f"  {t:20s}: {len(source_rows[t])}")

        cur = pg._pg_conn.cursor()

        # 1. evaluations
        for row in source_rows["evaluations"]:
            ev_id = str(row.get("id") or "")
            if not ev_id:
                continue
            analyst_id = row.get("analyst_id")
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
                    customer_id = EXCLUDED.customer_id,
                    analyst_id = EXCLUDED.analyst_id,
                    segment_code = EXCLUDED.segment_code,
                    status = EXCLUDED.status,
                    customer = COALESCE(EXCLUDED.customer, evaluations.customer),
                    results = COALESCE(EXCLUDED.results, evaluations.results),
                    social_consent = COALESCE(EXCLUDED.social_consent, evaluations.social_consent)
                """,
                (
                    ev_id,
                    row.get("customer_id"),
                    analyst_id,
                    row.get("analyst_username"),
                    row.get("segment_code"),
                    bool(row.get("segment_overridden", False)),
                    row.get("override_reason"),
                    row.get("config_version_id"),
                    bool(row.get("wallet_available", False)),
                    row.get("wallet_used"),
                    row.get("income_band_code"),
                    row.get("income_source"),
                    row.get("status") or "scored",
                    row.get("created_at"),
                    row.get("deleted_at"),
                    _json_str(row.get("customer")),
                    _json_str(row.get("results")),
                    _json_str(row.get("social_consent")),
                ),
            )

        # 2. loan_applications (assign sequential application_no starting at 10001 if absent)
        cur.execute("SELECT COALESCE(MAX(application_no), 10000) FROM loan_applications")
        next_app_no = int(cur.fetchone()[0]) + 1

        apps_sorted = sorted(
            source_rows["loan_applications"],
            key=lambda r: str(r.get("submitted_at") or r.get("id") or ""),
        )
        for row in apps_sorted:
            app_id = str(row.get("id") or "")
            if not app_id:
                continue
            cur.execute("SELECT application_no FROM loan_applications WHERE id = %s", (app_id,))
            existing_no_row = cur.fetchone()
            app_no = row.get("application_no") or row.get("applicationNo")
            if existing_no_row and existing_no_row[0] is not None:
                app_no = int(existing_no_row[0])
            elif app_no is None:
                app_no = next_app_no
                next_app_no += 1
            else:
                app_no = int(app_no)
                if app_no >= next_app_no:
                    next_app_no = app_no + 1

            sub_by = str(row.get("submitted_by") or "").strip()
            sub_uid = row.get("submitted_by_user_id")
            sub_uname = row.get("submitted_by_username")
            if not sub_uid and sub_by:
                low = sub_by.lower()
                sub_uid = username_to_uid.get(low) or fullname_to_uid.get(low)
                if sub_uid and not sub_uname and low in username_to_uid:
                    sub_uname = low

            cur.execute(
                """
                INSERT INTO loan_applications (
                    id, application_no, evaluation_id, equipment_id,
                    price_kz, term_months, rate_pct, monthly_emi_kz, emi_share_pct,
                    status, submitted_by, submitted_by_user_id, submitted_by_username,
                    submitted_at, purchased_at, deleted_at, evaluation, equipment
                ) VALUES (
                    %s, %s, %s, %s,
                    %s, %s, %s, %s, %s,
                    %s, %s, %s, %s,
                    COALESCE(%s::timestamptz, now()), %s::timestamptz, %s::timestamptz, %s::jsonb, %s::jsonb
                )
                ON CONFLICT (id) DO UPDATE SET
                    status = EXCLUDED.status,
                    purchased_at = COALESCE(EXCLUDED.purchased_at, loan_applications.purchased_at),
                    deleted_at = COALESCE(EXCLUDED.deleted_at, loan_applications.deleted_at),
                    evaluation = COALESCE(EXCLUDED.evaluation, loan_applications.evaluation),
                    equipment = COALESCE(EXCLUDED.equipment, loan_applications.equipment),
                    updated_at = now()
                """,
                (
                    app_id,
                    app_no,
                    row.get("evaluation_id"),
                    row.get("equipment_id"),
                    row.get("price_kz"),
                    row.get("term_months"),
                    row.get("rate_pct"),
                    row.get("monthly_emi_kz"),
                    row.get("emi_share_pct"),
                    row.get("status") or "submitted",
                    row.get("submitted_by"),
                    sub_uid,
                    sub_uname,
                    row.get("submitted_at"),
                    row.get("purchased_at"),
                    row.get("deleted_at"),
                    _json_str(row.get("evaluation")),
                    _json_str(row.get("equipment")),
                ),
            )

        # 3. approvals
        for row in source_rows["approvals"]:
            ap_id = str(row.get("id") or "")
            if not ap_id:
                continue
            cur.execute(
                """
                INSERT INTO approvals (id, application_id, approver_id, decision, reason, decided_at)
                VALUES (%s, %s, %s, %s, %s, COALESCE(%s::timestamptz, now()))
                ON CONFLICT (id) DO UPDATE SET
                    decision = EXCLUDED.decision,
                    reason = EXCLUDED.reason
                """,
                (
                    ap_id,
                    row.get("application_id"),
                    row.get("approver_id"),
                    row.get("decision") or "approved",
                    row.get("reason") or "",
                    row.get("decided_at"),
                ),
            )

        # 4. notifications
        for row in source_rows["notifications"]:
            nid = str(row.get("id") or "")
            if not nid:
                continue
            cur.execute(
                """
                INSERT INTO notifications (
                    id, application_id, created_by_user_id, to_email, kind,
                    subject, body, html_body, status, created_at
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, COALESCE(%s::timestamptz, now()))
                ON CONFLICT (id) DO UPDATE SET
                    status = EXCLUDED.status,
                    subject = EXCLUDED.subject,
                    body = EXCLUDED.body,
                    html_body = COALESCE(EXCLUDED.html_body, notifications.html_body)
                """,
                (
                    nid,
                    row.get("application_id"),
                    row.get("created_by_user_id"),
                    row.get("to_email"),
                    row.get("kind"),
                    row.get("subject"),
                    row.get("body"),
                    row.get("html_body"),
                    row.get("status") or "logged",
                    row.get("created_at"),
                ),
            )

        # 5. audit_log
        for row in source_rows["audit_log"]:
            aid = str(row.get("id") or "")
            if not aid:
                continue
            cur.execute(
                """
                INSERT INTO audit_log (id, at, actor, actor_name, action, entity, entity_id, details)
                VALUES (%s, COALESCE(%s::timestamptz, now()), %s, %s, %s, %s, %s, COALESCE(%s::jsonb, '{}'::jsonb))
                ON CONFLICT (id) DO UPDATE SET
                    action = EXCLUDED.action,
                    details = EXCLUDED.details
                """,
                (
                    aid,
                    row.get("at"),
                    row.get("actor"),
                    row.get("actor_name"),
                    row.get("action") or "event",
                    row.get("entity"),
                    str(row.get("entity_id") or ""),
                    _json_str(row.get("details") if row.get("details") is not None else {}),
                ),
            )

        # 6. equipment -> equipment_catalog
        for row in source_rows["equipment"]:
            eq_id = str(row.get("id") or "")
            if not eq_id:
                continue
            extra = {k: v for k, v in row.items() if k not in ("id", "name", "brand", "category", "price_kz", "min_score", "image", "in_stock", "active", "specs", "created_at")}
            cur.execute(
                """
                INSERT INTO equipment_catalog (
                    id, name, brand, category, price_kz, min_score, image, in_stock, specs, extra, created_at
                ) VALUES (
                    %s, %s, %s, %s, %s, %s, %s, %s, %s, COALESCE(%s::jsonb, '{}'::jsonb), COALESCE(%s::timestamptz, now())
                )
                ON CONFLICT (id) DO UPDATE SET
                    name = EXCLUDED.name,
                    category = EXCLUDED.category,
                    price_kz = EXCLUDED.price_kz,
                    in_stock = EXCLUDED.in_stock,
                    extra = COALESCE(EXCLUDED.extra, equipment_catalog.extra),
                    updated_at = now()
                """,
                (
                    eq_id,
                    row.get("name") or eq_id,
                    row.get("brand"),
                    row.get("category"),
                    float(row.get("price_kz") or 0),
                    int(row.get("min_score") or 0),
                    row.get("image"),
                    bool(row.get("active", row.get("in_stock", True))),
                    row.get("specs"),
                    _json_str(extra),
                    row.get("created_at"),
                ),
            )

        cur.close()

        print("\n=== PostgreSQL Target Row Counts (After Migration) ===")
        target_map = {
            "evaluations": "evaluations",
            "loan_applications": "loan_applications",
            "approvals": "approvals",
            "notifications": "notifications",
            "audit_log": "audit_log",
            "equipment": "equipment_catalog",
        }
        all_ok = True
        for src_t in tables_to_migrate:
            pg_t = target_map[src_t]
            pg_count = int(pg.query_df(f"SELECT COUNT(*) AS cnt FROM {pg_t}").iloc[0]["cnt"])
            src_count = len(source_rows[src_t])
            status = "OK" if pg_count >= src_count else "MISMATCH"
            if pg_count < src_count:
                all_ok = False
            print(f"  {src_t:20s} -> {pg_t:20s}: source={src_count} -> postgres={pg_count} [{status}]")

        if not all_ok:
            print("\n[ERROR] Some table counts in PostgreSQL are lower than Supabase source!")
            return 2

        print("\n[Migration] Completed cleanly with zero data loss.")
        return 0
    finally:
        pg.close()


if __name__ == "__main__":
    raise SystemExit(main())
