"""Environment-driven database connector for PostgreSQL (and optional ClickHouse).

All connection details are read strictly from `.env` / environment variables
(`DATABASE_URL` or `PGHOST`/`PGPORT`/`PGUSER`/`PGPASSWORD`/`PGDATABASE` for Postgres,
and `CLICKHOUSE_*` for ClickHouse) with zero hardcoded hostnames, ports, or credentials.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, List, Sequence

import pandas as pd
import psycopg2
from dotenv import load_dotenv
from psycopg2.extras import execute_values

ROOT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(ROOT_DIR / ".env")

DATA_DIR = ROOT_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)


def use_postgres_only() -> bool:
    return os.getenv("USE_POSTGRES_ONLY", "true").strip().lower() == "true"


class PostgresBackend:
    """PostgreSQL client configured strictly from `.env` / environment variables."""

    def __init__(self) -> None:
        self.database_url = os.getenv("DATABASE_URL", "").strip()
        self.host = os.getenv("PGHOST", "").strip()
        self.port_raw = os.getenv("PGPORT", "").strip()
        self.dbname = os.getenv("PGDATABASE", "").strip()
        self.user = os.getenv("PGUSER", "").strip()
        self.password = os.getenv("PGPASSWORD", "").strip()

        has_pg_vars = all([self.host, self.port_raw, self.dbname, self.user, self.password])
        use_url = bool(self.database_url) and "YOUR_PASSWORD" not in self.database_url

        if not use_url and not has_pg_vars:
            raise RuntimeError(
                "Missing PostgreSQL connection configuration in .env. "
                "Set PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE (or a valid DATABASE_URL)."
            )

        if has_pg_vars and not use_url:
            self._pg_conn = psycopg2.connect(
                host=self.host,
                port=int(self.port_raw),
                dbname=self.dbname,
                user=self.user,
                password=self.password,
                connect_timeout=5,
            )
        elif use_url:
            self._pg_conn = psycopg2.connect(self.database_url, connect_timeout=5)
        else:
            self._pg_conn = psycopg2.connect(
                host=self.host,
                port=int(self.port_raw),
                dbname=self.dbname,
                user=self.user,
                password=self.password,
                connect_timeout=5,
            )

        self._pg_conn.autocommit = True
        self.mode = "postgres"

    @staticmethod
    def _adapt_value(v: Any) -> Any:
        if isinstance(v, (list, dict)):
            return json.dumps(v)
        return v

    def execute_ddl(self, pg_sql: str) -> None:
        with self._pg_conn.cursor() as cur:
            cur.execute(pg_sql)

    def insert_row(self, table: str, columns: Sequence[str], row: Sequence[Any]) -> int:
        """Insert a single row live into Postgres."""
        norm_row = [self._adapt_value(v) for v in row]
        col_list = ", ".join(columns)
        placeholders = ", ".join(["%s"] * len(columns))
        sql = f"INSERT INTO {table} ({col_list}) VALUES ({placeholders})"
        with self._pg_conn.cursor() as cur:
            cur.execute(sql, norm_row)
        return 1

    def insert_rows(self, table: str, columns: Sequence[str], rows: List[Sequence[Any]]) -> int:
        if not rows:
            return 0
        norm_rows = [[self._adapt_value(v) for v in r] for r in rows]
        col_list = ", ".join(columns)
        with self._pg_conn.cursor() as cur:
            execute_values(cur, f"INSERT INTO {table} ({col_list}) VALUES %s", norm_rows, page_size=500)
        return len(rows)

    def upsert_rows(
        self,
        table: str,
        columns: Sequence[str],
        rows: List[Sequence[Any]],
        conflict_cols: Sequence[str],
    ) -> int:
        if not rows:
            return 0
        norm_rows = [[self._adapt_value(v) for v in r] for r in rows]
        col_list = ", ".join(columns)
        conflict_list = ", ".join(conflict_cols)
        update_cols = [c for c in columns if c not in conflict_cols]
        update_set = ", ".join(f"{c} = EXCLUDED.{c}" for c in update_cols)
        sql = (
            f"INSERT INTO {table} ({col_list}) VALUES %s "
            f"ON CONFLICT ({conflict_list}) DO UPDATE SET {update_set}"
        )
        with self._pg_conn.cursor() as cur:
            execute_values(cur, sql, norm_rows, page_size=500)
        return len(rows)

    def query_df(self, sql: str) -> pd.DataFrame:
        with self._pg_conn.cursor() as cur:
            cur.execute(sql)
            cols = [desc[0] for desc in cur.description] if cur.description else []
            data = cur.fetchall() if cur.description else []
        return pd.DataFrame(data, columns=cols)

    def execute(self, sql: str) -> None:
        with self._pg_conn.cursor() as cur:
            cur.execute(sql)

    def close(self) -> None:
        if self._pg_conn is not None:
            self._pg_conn.close()


class ClickHouseBackend:
    """Optional ClickHouse HTTP client configured strictly from `.env` (unused in Postgres-only pass)."""

    def __init__(self) -> None:
        if use_postgres_only():
            raise RuntimeError("ClickHouse is disabled because USE_POSTGRES_ONLY=true in .env.")
        host = os.getenv("CLICKHOUSE_HOST", "").strip()
        port_raw = os.getenv("CLICKHOUSE_PORT", "").strip()
        user = os.getenv("CLICKHOUSE_USER", "").strip()
        password = os.getenv("CLICKHOUSE_PASSWORD", "").strip()
        database = os.getenv("CLICKHOUSE_DB", "").strip()
        if not all([host, port_raw, user, database]):
            raise RuntimeError(
                "Missing ClickHouse connection config in .env: "
                "set CLICKHOUSE_HOST, CLICKHOUSE_PORT, CLICKHOUSE_USER, CLICKHOUSE_DB."
            )
        import clickhouse_connect

        self._ch_client = clickhouse_connect.get_client(
            host=host,
            port=int(port_raw),
            username=user,
            password=password,
        )
        self._ch_client.command(f"CREATE DATABASE IF NOT EXISTS {database}")
        self._ch_client = clickhouse_connect.get_client(
            host=host,
            port=int(port_raw),
            username=user,
            password=password,
            database=database,
        )
        self.mode = "clickhouse"

    def execute_ddl(self, ch_sql: str) -> None:
        cleaned = "\n".join(l for l in ch_sql.splitlines() if not l.strip().startswith("--"))
        for stmt in cleaned.split(";"):
            s = stmt.strip()
            if s:
                self._ch_client.command(s)

    def insert_rows(self, table: str, columns: Sequence[str], rows: List[Sequence[Any]]) -> int:
        if not rows:
            return 0
        self._ch_client.insert(table, rows, column_names=list(columns))
        return len(rows)

    def query_df(self, sql: str) -> pd.DataFrame:
        return self._ch_client.query_df(sql)

    def execute(self, sql: str) -> Any:
        return self._ch_client.command(sql)

    def close(self) -> None:
        if self._ch_client is not None:
            self._ch_client.close()
