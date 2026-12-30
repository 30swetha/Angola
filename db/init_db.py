"""Initialize PostgreSQL schemas from authoritative ddl_postgres.sql (+ extended tables).

In Postgres-only mode (USE_POSTGRES_ONLY=true), creates all reference, network xDR/KPI,
feature, model, and loan tables directly in the configured PostgreSQL instance.
"""

from __future__ import annotations

import argparse
from pathlib import Path

from db.connections import PostgresBackend, use_postgres_only

ROOT_DIR = Path(__file__).resolve().parent.parent
REF_DIR = ROOT_DIR / "data" / "reference"
DB_DIR = Path(__file__).resolve().parent

NETWORK_AND_REF_TABLES = [
    # Network xDR / KPI tables
    "lte_signaling_xdr",
    "lte_data_xdr",
    "volte_voice_xdr",
    "nsa_secondary_rat_report",
    "radio_cell_kpi",
    "hsbb_radius_acct",
    "hsbb_radius_auth",
    "hsbb_dhcp",
    "hsbb_flow_xdr",
    "hsbb_nat_log",
    "hsbb_line_stats",
    # Extended ML / feature tables
    "pipeline_runs",
    "loan_decisions",
    "model_outputs",
    "subscriber_timeseries",
    "subscriber_features",
    # Reference tables
    "ref_cell",
    "ref_plan_fixed",
    "ref_subscriber",
    "ref_fixed_customer",
    "ref_olt_port",
    "ref_device_tac",
    "ref_cause_code",
    "ref_app",
    "users",
    "loan_applications",
    "evaluations",
    "approvals",
    "notifications",
    "audit_log",
    "scoring_config",
    "equipment_catalog",
]


def init_postgres_schema(pg: PostgresBackend | None = None, fresh: bool = False) -> PostgresBackend:
    if pg is None:
        pg = PostgresBackend()

    if fresh:
        drop_sql = "\n".join(f"DROP TABLE IF EXISTS {t} CASCADE;" for t in NETWORK_AND_REF_TABLES)
        pg.execute_ddl(drop_sql)

    pg_ddl = (REF_DIR / "ddl_postgres.sql").read_text(encoding="utf-8")
    pg.execute_ddl(pg_ddl)

    pg_ext_ddl = (DB_DIR / "schema_postgres_extended.sql").read_text(encoding="utf-8")
    pg.execute_ddl(pg_ext_ddl)

    from ml.auth import ensure_users_table_and_seed
    ensure_users_table_and_seed(pg)

    print(f"[DB Init] Initialized PostgreSQL schema ({'fresh' if fresh else 'if-not-exists'}) via .env config.")
    return pg


def init_all_databases(fresh: bool = False) -> tuple[None, PostgresBackend]:
    if not use_postgres_only():
        raise RuntimeError("This pass is configured for Postgres-only mode (set USE_POSTGRES_ONLY=true).")
    pg = init_postgres_schema(fresh=fresh)
    return None, pg


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Initialize local/VM PostgreSQL schemas")
    parser.add_argument("--fresh", action="store_true", help="Drop and recreate all network/ref/ML tables fresh")
    args = parser.parse_args()
    pg = init_postgres_schema(fresh=args.fresh)
    pg.close()
