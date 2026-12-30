"""Angola static reference data generator & Postgres seeder.

Populates:
- ref_cell (90 LTE/5G-NSA sectors across 30 sites in Angola provinces)
- ref_device_tac (handset TACs including feature phones, 4G, and 5G-DCNR devices)
- ref_app (network + app-catalog applications)
- ref_cause_code (EMM, S1AP, SIP, RADIUS_TERM cause codes from Field_Dictionary)
- ref_plan_fixed (6 HSBB plans matching Excel ref_plan_fixed)
- ref_olt_port (300 FTTH OLT ports across Angola cities)
- ref_fixed_customer (300 HSBB subscribers)
- ref_subscriber (1,000 Angola mobile subscribers across S1, S3, S5, S7, S8)
"""

from __future__ import annotations

import hashlib
import json
import random
from pathlib import Path
from typing import Any, Dict, List

from db.connections import DATA_DIR, PostgresBackend

SALT = "unitel_angola_2026"

ANGOLA_CITIES = [
    {"city": "Luanda", "region": "Luanda", "code": "LUA", "lat": -8.8383, "lon": 13.2344, "sites": 10, "has_nr": True},
    {"city": "Benguela", "region": "Benguela", "code": "BNG", "lat": -12.5763, "lon": 13.4055, "sites": 4, "has_nr": True},
    {"city": "Huambo", "region": "Huambo", "code": "HMB", "lat": -12.7761, "lon": 15.7392, "sites": 4, "has_nr": True},
    {"city": "Lobito", "region": "Benguela", "code": "LBT", "lat": -12.3644, "lon": 13.5360, "sites": 3, "has_nr": True},
    {"city": "Lubango", "region": "Huila", "code": "LBG", "lat": -14.9172, "lon": 13.4925, "sites": 3, "has_nr": True},
    {"city": "Cabinda", "region": "Cabinda", "code": "CAB", "lat": -5.5500, "lon": 12.2000, "sites": 2, "has_nr": True},
    {"city": "Malanje", "region": "Malanje", "code": "MLJ", "lat": -9.5402, "lon": 16.3410, "sites": 1, "has_nr": False},
    {"city": "Namibe", "region": "Namibe", "code": "NMB", "lat": -15.1961, "lon": 12.1522, "sites": 1, "has_nr": False},
    {"city": "Soyo", "region": "Zaire", "code": "SYO", "lat": -6.1349, "lon": 12.3689, "sites": 1, "has_nr": False},
    {"city": "Uige", "region": "Uige", "code": "UGE", "lat": -7.6087, "lon": 15.0613, "sites": 1, "has_nr": False},
]

DEVICE_TACS = [
    # imei_tac, make, model, supports_dcnr, release_year, tier
    ("35412311", "Apple", "iPhone 14", True, 2022, "high"),
    ("35412322", "Apple", "iPhone 11", False, 2019, "mid"),
    ("86712301", "Samsung", "Galaxy S23", True, 2023, "high"),
    ("86712302", "Samsung", "Galaxy A14 4G", False, 2023, "mid"),
    ("86712309", "Samsung", "Galaxy A15 4G", False, 2024, "mid"),
    ("35891201", "Xiaomi", "Redmi Note 12 5G", True, 2023, "mid"),
    ("35891202", "Xiaomi", "Redmi 9", False, 2020, "budget"),
    ("86645501", "OnePlus", "Nord CE 3", True, 2023, "high"),
    ("35007701", "Realme", "Narzo 50", False, 2021, "budget"),
    ("35771101", "Tecno", "Spark 10", False, 2023, "budget"),
    ("35771102", "Itel", "it2160 Feature", False, 2021, "button"),
    ("35771103", "Nokia", "105 4G Feature", False, 2022, "button"),
]

REF_APPS = [
    ("YouTube", "Video", 443),
    ("Netflix", "Video", 443),
    ("Hotstar", "Video", 443),
    ("Instagram", "Social", 443),
    ("Facebook", "Social", 443),
    ("WhatsApp", "Messaging", 443),
    ("Chrome Web", "Web", 443),
    ("Spotify", "Audio", 443),
    ("Zoom", "Conferencing", 443),
    ("Google Play", "Download", 443),
    ("Gmail", "Email", 443),
    ("Speedtest", "Speedtest", 8080),
    ("Online Gaming", "Gaming", 30000),
    ("Amazon", "Shopping", 443),
    ("GoPay", "Finance", 443),
    ("LinkAja", "Finance", 443),
    ("BBC", "News", 443),
    ("CNN", "News", 443),
    ("Free Fire", "Gaming", 30000),
    ("Candy Crush Saga", "Gaming", 443),
    ("FitTrack Health", "Healthcare", 443),
    ("FitWatch IoT", "Healthcare", 8883),
]

CAUSE_CODES = [
    ("EMM", 0, "Success"),
    ("EMM", 3, "Illegal UE"),
    ("EMM", 7, "EPS services not allowed"),
    ("EMM", 11, "PLMN not allowed"),
    ("EMM", 17, "Network failure"),
    ("EMM", 19, "ESM failure"),
    ("EMM", 22, "Congestion"),
    ("S1AP", 4, "Handover failure (illustrative code)"),
    ("S1AP", 21, "Radio connection with UE lost (illustrative code)"),
    ("SIP", 200, "OK"),
    ("SIP", 408, "Request timeout"),
    ("SIP", 480, "Temporarily unavailable"),
    ("SIP", 486, "Busy here"),
    ("SIP", 503, "Service unavailable"),
    ("RADIUS_TERM", 1, "User-Request"),
    ("RADIUS_TERM", 2, "Lost-Carrier"),
    ("RADIUS_TERM", 4, "Idle-Timeout"),
    ("RADIUS_TERM", 6, "Admin-Reset"),
    ("RADIUS_TERM", 10, "NAS-Reboot"),
]

PLANS_FIXED = [
    ("30M_BASIC", 30, None, 14900),
    ("50M_HOME", 50, 500, 22900),
    ("100M_HOME", 100, 1000, 34900),
    ("300M_PLUS", 300, None, 54900),
    ("500M_PREMIUM", 500, None, 79900),
    ("1G_ULTRA", 1000, None, 119900),
]


def _sha256(val: str) -> str:
    return hashlib.sha256(f"{SALT}:{val}".encode("utf-8")).hexdigest()


def seed_reference_tables(pg: PostgresBackend, n_subscribers: int = 1000, seed: int = 42) -> Dict[str, Any]:
    rng = random.Random(seed)

    # 1. ref_cell (30 sites x 3 sectors = 90 cells across Angola)
    cells = []
    site_idx = 0
    bands = [("B3", 1300), ("B7", 2850), ("B20", 6300), ("B40", 39150)]
    vendors = ["Huawei", "Ericsson", "Nokia", "ZTE"]
    for c_idx, city_cfg in enumerate(ANGOLA_CITIES):
        for s in range(city_cfg["sites"]):
            enb_id = 10000 + site_idx
            tac = 4000 + (c_idx % 8)
            site_id = f"SITE-{city_cfg['code']}-{site_idx:03d}"
            lat = round(city_cfg["lat"] + rng.uniform(-0.045, 0.045), 5)
            lon = round(city_cfg["lon"] + rng.uniform(-0.045, 0.045), 5)
            vendor = vendors[site_idx % len(vendors)]
            has_nr = city_cfg["has_nr"] and (site_idx % 3 != 2)
            gnb_ip = f"10.1.{100 + site_idx}.1" if has_nr else None
            for sec in (1, 2, 3):
                eci = enb_id * 256 + sec
                band, earfcn = bands[(site_idx + sec) % len(bands)]
                pci = (site_idx * 3 + (sec - 1)) % 504
                nr_pci = (300 + site_idx * 3 + (sec - 1)) % 504 if has_nr else None
                nr_band = "n78" if has_nr else None
                cells.append((
                    eci, enb_id, sec, tac,
                    f"{city_cfg['code']}-{site_idx:02d}-{sec}",
                    site_id, lat, lon, (sec - 1) * 120,
                    band, earfcn, pci,
                    city_cfg["city"], city_cfg["region"], vendor,
                    has_nr, gnb_ip, nr_pci, nr_band,
                ))
            site_idx += 1

    pg.upsert_rows(
        "ref_cell",
        [
            "eci", "enb_id", "cell_id", "tracking_area_code", "cell_name", "site_id",
            "lat", "lon", "azimuth", "band", "earfcn", "pci", "city", "region",
            "ran_vendor", "has_nr", "gnb_ip", "nr_pci", "nr_band",
        ],
        cells,
        ["eci"],
    )

    # 2. ref_device_tac
    pg.upsert_rows(
        "ref_device_tac",
        ["imei_tac", "make", "model", "supports_dcnr", "release_year"],
        [(t[0], t[1], t[2], t[3], t[4]) for t in DEVICE_TACS],
        ["imei_tac"],
    )

    # 3. ref_app
    pg.upsert_rows("ref_app", ["app_name", "app_category", "typical_port"], REF_APPS, ["app_name"])

    # 4. ref_cause_code
    pg.upsert_rows("ref_cause_code", ["domain", "code", "description"], CAUSE_CODES, ["domain", "code"])

    # 5. ref_plan_fixed
    pg.upsert_rows(
        "ref_plan_fixed",
        ["plan_name", "speed_mbps", "quota_gb", "monthly_price_inr"],
        PLANS_FIXED,
        ["plan_name"],
    )

    # 6. ref_olt_port & ref_fixed_customer (300 fixed lines across Angola cities)
    olt_cities = [c["city"] for c in ANGOLA_CITIES[:6]]
    olt_names = {
        "Luanda": ["OLT-LUA-01", "OLT-LUA-02", "OLT-LUA-03"],
        "Benguela": ["OLT-BNG-01"],
        "Huambo": ["OLT-HMB-01"],
        "Lobito": ["OLT-LBT-01"],
        "Lubango": ["OLT-LBG-01"],
        "Cabinda": ["OLT-CAB-01"],
    }
    ont_models = ["Huawei HG8145V5", "Nokia G-140W-C", "ZTE F670L"]
    olt_ports = []
    fixed_customers = []
    # 4 OLTs x 2 slots x 4 PON ports x 32 ONUs = 1024 unique ports matching Excel OLT{n}/{slot}/{pon}/{onu}
    for i in range(300):
        city = olt_cities[i % len(olt_cities)]
        olt_num = (i % 4) + 1
        olt_name = rng.choice(olt_names[city])
        slot = ((i // 4) % 2) + 1
        pon_port = ((i // 8) % 4) + 1
        onu_id = ((i // 32) % 32) + 1
        nas_port_id = f"OLT{olt_num}/{slot}/{pon_port}/{onu_id}"
        bng_ip = f"10.0.0.{5 + (olt_num % 2)}"
        s_vlan = 100 + olt_num
        c_vlan = 1000 + i
        splitter_id = f"SPL-{olt_num}-{slot}-{pon_port}"
        cabinet_id = f"CAB{olt_num}{slot}{pon_port}"
        olt_ports.append((
            nas_port_id, olt_name, bng_ip, slot, pon_port, onu_id,
            s_vlan, c_vlan, splitter_id, cabinet_id, city,
        ))
        uname_hash = _sha256(f"hsbb_user_{i:04d}")
        plan = rng.choice(PLANS_FIXED)
        auth_type = rng.choice(["PPPoE", "IPoE"])
        seg = rng.choices(["home", "sme"], weights=[0.78, 0.22])[0]
        ont_model = rng.choice(ont_models)
        onu_serial = f"ZTEG{rng.randint(10000000, 99999999):08X}"[:12]
        fixed_customers.append((
            uname_hash, plan[0], nas_port_id, auth_type, seg,
            rng.randint(3, 84), plan[3], city, ont_model, onu_serial,
        ))

    pg.upsert_rows(
        "ref_olt_port",
        [
            "nas_port_id", "olt_name", "bng_ip", "slot", "pon_port",
            "onu_id", "s_vlan", "c_vlan", "splitter_id", "cabinet_id", "city",
        ],
        olt_ports,
        ["nas_port_id"],
    )
    pg.upsert_rows(
        "ref_fixed_customer",
        [
            "username_hash", "plan_name", "nas_port_id", "auth_type", "segment",
            "tenure_months", "arpu_inr", "city", "ont_model", "onu_serial",
        ],
        fixed_customers,
        ["username_hash"],
    )

    # 7. ref_subscriber (1,000 Angola subscribers across S1, S3, S5, S7, S8)
    segment_weights = [("S1", 0.28), ("S3", 0.24), ("S5", 0.20), ("S7", 0.16), ("S8", 0.12)]
    seg_choices = [s for s, _ in segment_weights]
    seg_probs = [w for _, w in segment_weights]

    # Group cells by city for realistic subscriber home placement
    cells_by_city: Dict[str, List[tuple]] = {}
    for c in cells:
        cells_by_city.setdefault(c[12], []).append(c)

    subscribers_db = []
    subscriber_profiles = []
    city_names = [c["city"] for c in ANGOLA_CITIES]
    city_weights = [c["sites"] for c in ANGOLA_CITIES]

    # Usage-pattern sub-archetype for rich realistic Layer 2 diversity among smartphone segments
    l2_archetypes = ["streaming_social", "shopper", "gamer", "health", "finance_power"]

    for i in range(n_subscribers):
        imsi_raw = f"63102000{i:07d}"
        msisdn_raw = f"244923{i:06d}"
        imsi_hash = _sha256(imsi_raw)
        msisdn_hash = _sha256(msisdn_raw)
        seg = rng.choices(seg_choices, weights=seg_probs, k=1)[0]
        home_city = rng.choices(city_names, weights=city_weights, k=1)[0]
        home_cell = rng.choice(cells_by_city[home_city])

        if seg == "S1":
            charging = "prepaid"
            plan_5g = False
            arpu = rng.randint(1500, 6000)
            tenure = rng.randint(3, 36)
            tac_row = rng.choice([t for t in DEVICE_TACS if t[5] in ("button", "budget")])
            l2_pref = "none"
        elif seg == "S3":
            charging = "prepaid"
            plan_5g = rng.random() < 0.25
            arpu = rng.randint(8000, 26000)
            tenure = rng.randint(6, 48)
            tac_row = rng.choice([t for t in DEVICE_TACS if t[5] in ("budget", "mid")])
            l2_pref = rng.choices(["streaming_social", "gamer", "shopper", "finance_power", "health"], weights=[0.40, 0.30, 0.15, 0.10, 0.05])[0]
        elif seg == "S5":
            charging = rng.choices(["prepaid", "postpaid"], weights=[0.7, 0.3])[0]
            plan_5g = rng.random() < 0.45
            arpu = rng.randint(25000, 60000)
            tenure = rng.randint(12, 72)
            tac_row = rng.choice([t for t in DEVICE_TACS if t[5] in ("mid", "high")])
            l2_pref = rng.choices(["shopper", "finance_power", "streaming_social", "health", "gamer"], weights=[0.30, 0.30, 0.20, 0.15, 0.05])[0]
        elif seg == "S7":
            charging = "postpaid"
            plan_5g = rng.random() < 0.70
            arpu = rng.randint(45000, 110000)
            tenure = rng.randint(24, 108)
            tac_row = rng.choice([t for t in DEVICE_TACS if t[5] in ("mid", "high")])
            l2_pref = rng.choices(["health", "shopper", "finance_power", "streaming_social", "gamer"], weights=[0.28, 0.28, 0.24, 0.15, 0.05])[0]
        else:  # S8 trader / self-employed
            charging = "prepaid"
            plan_5g = rng.random() < 0.35
            arpu = rng.randint(35000, 95000)
            tenure = rng.randint(14, 72)
            tac_row = rng.choice([t for t in DEVICE_TACS if t[5] in ("budget", "mid", "high")])
            l2_pref = rng.choices(["finance_power", "shopper", "streaming_social", "gamer", "health"], weights=[0.42, 0.25, 0.20, 0.08, 0.05])[0]

        roaming_flag = rng.random() < 0.03
        # Inject synthetic risk/scenario profiles for ~10% of subscribers
        r_scen = rng.random()
        if r_scen < 0.035:
            scenario_tag = "sim_swap_fraud"
        elif r_scen < 0.07:
            scenario_tag = "dropout"
        elif r_scen < 0.10:
            scenario_tag = "impossible_travel"
        else:
            scenario_tag = "normal"

        imeisv = f"{tac_row[0]}{rng.randint(100000, 999999):06d}01"

        subscribers_db.append((
            imsi_hash, msisdn_hash, seg, charging, plan_5g,
            arpu, tenure, tac_row[1], tac_row[2], home_city, roaming_flag,
        ))
        subscriber_profiles.append({
            "idx": i,
            "imsi_hash": imsi_hash,
            "msisdn_hash": msisdn_hash,
            "segment": seg,
            "charging_type": charging,
            "plan_5g": plan_5g,
            "arpu_kz": arpu,
            "tenure_months": tenure,
            "imei_tac": tac_row[0],
            "imeisv": imeisv,
            "device_make": tac_row[1],
            "device_model": tac_row[2],
            "supports_dcnr": tac_row[3],
            "home_city": home_city,
            "primary_eci": home_cell[0],
            "tracking_area_code": home_cell[3],
            "has_nr_cell": home_cell[15],
            "gnb_ip": home_cell[16],
            "nr_pci": home_cell[17],
            "roaming_flag": roaming_flag,
            "l2_archetype": l2_pref,
            "scenario_tag": scenario_tag,
            "ue_ip": f"10.{(i // 250) + 20}.{i % 250}.{(i % 200) + 2}",
        })

    pg.upsert_rows(
        "ref_subscriber",
        [
            "imsi_hash", "msisdn_hash", "segment", "charging_type", "plan_5g",
            "arpu_inr", "tenure_months", "device_make", "device_model", "home_city", "roaming_flag",
        ],
        subscribers_db,
        ["imsi_hash"],
    )

    state = {
        "cells": cells,
        "olt_ports": olt_ports,
        "fixed_customers": fixed_customers,
        "subscribers": subscriber_profiles,
    }
    (DATA_DIR / "angola_ref_state.json").write_text(json.dumps(state, default=str), encoding="utf-8")
    print(
        f"[Ref Seed] Seeded Angola reference data: cells={len(cells)}, "
        f"subscribers={len(subscribers_db)}, fixed={len(fixed_customers)}, olt_ports={len(olt_ports)}"
    )
    return state


if __name__ == "__main__":
    pg = PostgresBackend()
    seed_reference_tables(pg)
    pg.close()
