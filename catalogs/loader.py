"""Authoritative field catalog loader for all 14 apps and session tables.

Reads:
- Amazon_User_Data_Fields.xlsx
- Spotify_User_Data_Fields.xlsx
- Entertainment_Platforms_YouTube_Netflix.xlsx (All Fields + YouTube Sessions + Netflix Sessions)
- Combined_Payments_and_News.xlsx (GoPay, LinkAja, BBC, CNN)
- catalogs/social_media_fields.md (Facebook, Instagram)
- catalogs/gaming_fields.md (Free Fire, Candy Crush Saga)
- catalogs/healthcare_fields.md (FitTrack Health, FitWatch IoT)

Disambiguates colliding field names within the same app by prefixing subsequent
occurrences with the category slug (`<cat_slug>_<field_name>`), preserving 100% of
fields across every sheet with zero omissions.
"""

from __future__ import annotations

import os
import re
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional

import openpyxl

ROOT_DIR = Path(__file__).resolve().parent.parent
REF_DIR = ROOT_DIR / "data" / "reference"
CATALOGS_DIR = Path(__file__).resolve().parent


@dataclass
class FieldSpec:
    app_name: str
    category: str
    original_name: str
    column_name: str
    raw_type: str
    ch_type: str
    duck_type: str
    description: str
    probe_visibility: str


@dataclass
class AppCatalog:
    app_key: str          # e.g. 'amazon'
    display_name: str     # e.g. 'Amazon'
    table_name: str       # e.g. 'app_amazon'
    app_category: str     # e.g. 'Shopping', 'Finance', 'Entertainment', 'News', 'Social', 'Gaming', 'Healthcare'
    fields: List[FieldSpec] = field(default_factory=list)


def _slug(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "_", text.strip().lower()).strip("_")
    return s or "col"


def map_types(raw_type: str) -> tuple[str, str]:
    """Map catalog raw data type to (ClickHouse type, DuckDB type)."""
    t = (raw_type or "VARCHAR").strip().upper()
    if t.startswith("ARRAY<"):
        return "Array(String)", "VARCHAR"
    if t in ("BOOLEAN", "BOOL"):
        return "UInt8", "UTINYINT"
    if t in ("BIGINT", "INT64"):
        return "Int64", "BIGINT"
    if t in ("INTEGER", "INT", "SMALLINT", "TINYINT"):
        return "Int32", "INTEGER"
    if t in ("FLOAT", "DOUBLE", "REAL", "NUMBER", "NUMERIC") or t.startswith("DECIMAL"):
        return "Float64", "DOUBLE"
    if t in ("TIMESTAMP", "TIMESTAMPTZ", "DATETIME", "DATETIME64(3)"):
        return "DateTime64(3)", "TIMESTAMP"
    if t == "DATE":
        return "Date", "DATE"
    if t == "ENUM":
        return "LowCardinality(String)", "VARCHAR"
    if t in ("JSON", "TEXT"):
        return "String", "VARCHAR"
    return "String", "VARCHAR"


def _assign_unique_columns(app_key: str, raw_items: List[dict]) -> List[FieldSpec]:
    """Keep first occurrence of each field_name; prefix collisions with category slug."""
    seen: Counter[str] = Counter()
    used_cols: set[str] = set()
    # Reserve envelope columns that we ensure exist on every app event table
    envelope_reserved = {"event_ts", "imsi_hash", "msisdn_hash", "scenario"}
    specs: List[FieldSpec] = []

    for item in raw_items:
        orig = _slug(item["field_name"])
        cat_slug = _slug(item["category"])
        seen[orig] += 1
        col = orig
        if col in used_cols or (seen[orig] > 1):
            col = f"{cat_slug}_{orig}"
        # Ensure still unique if same category had duplicate
        base_col = col
        idx = 2
        while col in used_cols:
            col = f"{base_col}_{idx}"
            idx += 1
        used_cols.add(col)

        ch_type, duck_type = map_types(item["raw_type"])
        specs.append(
            FieldSpec(
                app_name=app_key,
                category=item["category"],
                original_name=item["field_name"],
                column_name=col,
                raw_type=item["raw_type"],
                ch_type=ch_type,
                duck_type=duck_type,
                description=item.get("description", ""),
                probe_visibility=item.get("probe_visibility", "App-side only"),
            )
        )
    return specs


def _load_amazon_or_spotify(filename: str, app_key: str, display_name: str, app_category: str) -> AppCatalog:
    wb = openpyxl.load_workbook(REF_DIR / filename, read_only=True, data_only=True)
    ws = wb["All Fields"]
    raw_items = []
    for r in list(ws.iter_rows(values_only=True))[1:]:
        if not r or not r[2]:
            continue
        raw_items.append(
            {
                "category": str(r[1]).strip(),
                "field_name": str(r[2]).strip(),
                "raw_type": str(r[3]).strip() if r[3] else "VARCHAR",
                "description": str(r[4]).strip() if r[4] else "",
                "probe_visibility": str(r[5]).strip() if len(r) > 5 and r[5] else "App-side only",
            }
        )
    wb.close()
    return AppCatalog(
        app_key=app_key,
        display_name=display_name,
        table_name=f"app_{app_key}",
        app_category=app_category,
        fields=_assign_unique_columns(app_key, raw_items),
    )


def _load_entertainment() -> Dict[str, AppCatalog]:
    wb = openpyxl.load_workbook(
        REF_DIR / "Entertainment_Platforms_YouTube_Netflix.xlsx",
        read_only=True,
        data_only=True,
    )
    ws = wb["All Fields"]
    by_plat: Dict[str, List[dict]] = {"YouTube": [], "Netflix": []}
    for r in list(ws.iter_rows(values_only=True))[1:]:
        if not r or not r[2]:
            continue
        plat = str(r[1]).strip()
        if plat in by_plat:
            by_plat[plat].append(
                {
                    "category": str(r[0]).strip(),
                    "field_name": str(r[2]).strip(),
                    "raw_type": str(r[3]).strip() if r[3] else "VARCHAR",
                    "description": str(r[4]).strip() if r[4] else "",
                    "probe_visibility": str(r[5]).strip() if len(r) > 5 and r[5] else "Platform app / backend",
                }
            )

    # Also load YouTube Sessions & Netflix Sessions exact sheet schemas
    session_catalogs: Dict[str, AppCatalog] = {}
    for sheet_name, key, disp in [
        ("YouTube Sessions", "youtube_sessions", "YouTube Sessions"),
        ("Netflix Sessions", "netflix_sessions", "Netflix Sessions"),
    ]:
        s_ws = wb[sheet_name]
        rows = list(s_ws.iter_rows(values_only=True))
        hdr = [str(c).strip() for c in rows[0] if c is not None]
        sample_row = rows[1] if len(rows) > 1 else []
        s_items = []
        for idx, col_name in enumerate(hdr):
            val = sample_row[idx] if idx < len(sample_row) else None
            if col_name in ("video_length_min", "watch_time_min", "title_length_min", "buffering_events", "ads_shown"):
                rt = "INTEGER"
            elif col_name in ("avg_speed_mbps", "data_used_mb"):
                rt = "FLOAT"
            elif col_name == "start_time":
                rt = "TIMESTAMP"
            else:
                rt = "VARCHAR"
            s_items.append(
                {
                    "category": "Session Row",
                    "field_name": col_name,
                    "raw_type": rt,
                    "description": f"{disp} field {col_name}",
                    "probe_visibility": "Inferred",
                }
            )
        session_catalogs[key] = AppCatalog(
            app_key=key,
            display_name=disp,
            table_name=f"app_{key}",
            app_category="Entertainment",
            fields=_assign_unique_columns(key, s_items),
        )

    wb.close()

    out = {
        "youtube": AppCatalog(
            app_key="youtube",
            display_name="YouTube",
            table_name="app_youtube",
            app_category="Entertainment",
            fields=_assign_unique_columns("youtube", by_plat["YouTube"]),
        ),
        "netflix": AppCatalog(
            app_key="netflix",
            display_name="Netflix",
            table_name="app_netflix",
            app_category="Entertainment",
            fields=_assign_unique_columns("netflix", by_plat["Netflix"]),
        ),
    }
    out.update(session_catalogs)
    return out


def _load_combined_payments_and_news() -> Dict[str, AppCatalog]:
    wb = openpyxl.load_workbook(
        REF_DIR / "Combined_Payments_and_News.xlsx",
        read_only=True,
        data_only=True,
    )
    app_meta = {
        "GoPay": ("gopay", "Finance"),
        "LinkAja": ("linkaja", "Finance"),
        "BBC": ("bbc", "News"),
        "CNN": ("cnn", "News"),
    }
    grouped: Dict[str, List[dict]] = {k: [] for k in app_meta}

    for sname in wb.sheetnames:
        if "Index" in sname:
            continue
        prefix = sname.split(" ")[0]
        if prefix not in grouped:
            continue
        category = sname[len(prefix) :].strip()
        rows = list(wb[sname].iter_rows(values_only=True))
        for r in rows[1:]:
            if not r or r[0] is None:
                break
            grouped[prefix].append(
                {
                    "category": category,
                    "field_name": str(r[0]).strip(),
                    "raw_type": str(r[1]).strip() if len(r) > 1 and r[1] else "VARCHAR",
                    "description": f"{prefix} {category} — {r[0]}",
                    "probe_visibility": str(r[2]).strip() if len(r) > 2 and r[2] else "App-side only",
                }
            )
    wb.close()

    out: Dict[str, AppCatalog] = {}
    for disp, (key, cat) in app_meta.items():
        out[key] = AppCatalog(
            app_key=key,
            display_name=disp,
            table_name=f"app_{key}",
            app_category=cat,
            fields=_assign_unique_columns(key, grouped[disp]),
        )
    return out


def _parse_markdown_catalog(md_path: Path) -> List[dict]:
    items = []
    lines = md_path.read_text(encoding="utf-8").splitlines()
    for line in lines:
        line = line.strip()
        if not line.startswith("|"):
            continue
        parts = [p.strip() for p in line.strip("|").split("|")]
        if len(parts) < 5:
            continue
        if parts[0].lower() in ("category", "---") or parts[0].startswith("---"):
            continue
        items.append(
            {
                "category": parts[0],
                "field_name": parts[1],
                "raw_type": parts[2],
                "description": parts[3],
                "probe_visibility": parts[4],
            }
        )
    return items


def load_all_app_catalogs() -> Dict[str, AppCatalog]:
    """Return dict of app_key -> AppCatalog for all 14 apps + 2 session tables."""
    catalogs: Dict[str, AppCatalog] = {}
    catalogs["amazon"] = _load_amazon_or_spotify(
        "Amazon_User_Data_Fields.xlsx", "amazon", "Amazon", "Shopping"
    )
    catalogs["spotify"] = _load_amazon_or_spotify(
        "Spotify_User_Data_Fields.xlsx", "spotify", "Spotify", "Entertainment"
    )
    catalogs.update(_load_entertainment())
    catalogs.update(_load_combined_payments_and_news())

    # Markdown catalogs (2 apps each)
    md_specs = [
        ("social_media_fields.md", "Social", [("facebook", "Facebook"), ("instagram", "Instagram")]),
        ("gaming_fields.md", "Gaming", [("free_fire", "Free Fire"), ("candy_crush", "Candy Crush Saga")]),
        ("healthcare_fields.md", "Healthcare", [("fittrack_health", "FitTrack Health"), ("fitwatch_iot", "FitWatch IoT")]),
    ]
    for fname, app_cat, apps in md_specs:
        raw_items = _parse_markdown_catalog(CATALOGS_DIR / fname)
        for key, disp in apps:
            catalogs[key] = AppCatalog(
                app_key=key,
                display_name=disp,
                table_name=f"app_{key}",
                app_category=app_cat,
                fields=_assign_unique_columns(key, raw_items),
            )

    return catalogs


if __name__ == "__main__":
    cats = load_all_app_catalogs()
    total = 0
    for k, c in cats.items():
        total += len(c.fields)
        print(f"{k:20s} | {c.app_category:14s} | table={c.table_name:24s} | fields={len(c.fields)}")
    print(f"TOTAL FIELDS ACROSS ALL CATALOGS: {total}")
