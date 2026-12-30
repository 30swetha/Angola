"""Verification script scoped to Network data + real PostgreSQL + live Excel mirror."""

from __future__ import annotations

import os
import re
from pathlib import Path

import openpyxl
from dotenv import load_dotenv

from db.connections import DATA_DIR, ROOT_DIR, PostgresBackend
from generator.network_gen import TABLE_COLUMNS

load_dotenv(ROOT_DIR / ".env")


def parse_postgres_ddl_tables(sql_path: Path) -> dict[str, list[str]]:
    text = sql_path.read_text(encoding="utf-8")
    tables: dict[str, list[str]] = {}
    for m in re.finditer(
        r"CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+(\w+)\s*\((.*?)\);",
        text,
        re.DOTALL | re.IGNORECASE,
    ):
        tname = m.group(1)
        body = m.group(2)
        cols = []
        for line in body.splitlines():
            s = line.strip().rstrip(",")
            if not s or s.startswith("--") or s.upper().startswith("PRIMARY KEY"):
                continue
            cols.append(s.split()[0])
        tables[tname] = cols
    return tables


def main() -> None:
    pg = PostgresBackend()
    assert pg.mode == "postgres", f"Expected real PostgreSQL mode, got {pg.mode}"
    print(f"=== Connected to PostgreSQL (mode={pg.mode}) ===")

    ddl_tables = parse_postgres_ddl_tables(ROOT_DIR / "data" / "reference" / "ddl_postgres.sql")

    # 1. Verify all 8 reference tables in Postgres
    ref_tables = [
        "ref_cell", "ref_device_tac", "ref_app", "ref_cause_code",
        "ref_plan_fixed", "ref_olt_port", "ref_fixed_customer", "ref_subscriber",
    ]
    print("\n=== Postgres Reference Tables ===")
    for t in ref_tables:
        cnt = int(pg.query_df(f"SELECT COUNT(*) AS c FROM {t}")["c"].iloc[0])
        assert cnt > 0, f"Reference table {t} is empty!"
        print(f"  OK {t:24s} | rows={cnt}")

    # 2. Verify all 11 network tables in Postgres against ddl_postgres.sql
    net_tables = list(TABLE_COLUMNS.keys())
    assert len(net_tables) == 11
    print("\n=== Postgres Network Tables ===")
    pg_counts: dict[str, int] = {}
    for t in net_tables:
        expected_cols = ddl_tables[t]
        actual_cols = list(pg.query_df(f"SELECT * FROM {t} LIMIT 0").columns)
        assert actual_cols == expected_cols, f"{t} column mismatch: {actual_cols} vs {expected_cols}"
        cnt = int(pg.query_df(f"SELECT COUNT(*) AS c FROM {t}")["c"].iloc[0])
        assert cnt > 0, f"Network table {t} is empty in Postgres!"
        pg_counts[t] = cnt
        print(f"  OK {t:26s} | cols={len(actual_cols):2d} | pg_rows={cnt}")

    # 3. Verify mirrored Excel workbook exists & matches Postgres row counts per table
    raw_excel = os.getenv("LIVE_EXCEL_PATH", "").strip()
    excel_path = Path(raw_excel) if raw_excel else (DATA_DIR / "live_network_data.xlsx")
    if not excel_path.is_absolute():
        excel_path = ROOT_DIR / excel_path
    assert excel_path.exists(), f"Mirrored Excel file not found: {excel_path}"

    wb = openpyxl.load_workbook(excel_path, read_only=True, data_only=True)
    print(f"\n=== Live Excel Mirror Verification ({excel_path}) ===")
    for t in net_tables:
        assert t in wb.sheetnames, f"Missing sheet {t} in {excel_path}"
        ws = wb[t]
        rows = list(ws.iter_rows(values_only=True))
        assert len(rows) >= 2, f"Sheet {t} has no data rows"
        header = list(rows[0])
        assert header == ddl_tables[t], f"Excel header mismatch in {t}: {header} vs {ddl_tables[t]}"
        excel_data_rows = len(rows) - 1
        assert excel_data_rows == pg_counts[t], (
            f"Row count mismatch for {t}: Excel={excel_data_rows} vs Postgres={pg_counts[t]}"
        )
        print(f"  OK {t:26s} | excel_rows={excel_data_rows} == pg_rows={pg_counts[t]}")
    wb.close()

    pg.close()
    print("\nALL POSTGRES + LIVE EXCEL NETWORK VERIFICATIONS PASSED!")


if __name__ == "__main__":
    main()
