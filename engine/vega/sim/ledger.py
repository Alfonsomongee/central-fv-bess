"""Cumulative daily ledger & D-1 forecast archive for live runs (ADR 0025)."""

from __future__ import annotations

import csv
import hashlib
import json
import os
from collections.abc import Sequence
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pandas as pd
import requests

from vega.registry.check import Registry
from vega.sim.launch_day import LaunchDayOutput

LEDGER_SCHEMA_VERSION = 1

LEDGER_COLUMNS: tuple[str, ...] = (
    "date_local",
    "day_kind",
    "pv_forecast_mwh",
    "pv_observed_mwh",
    "poi_export_mwh",
    "bess_charged_mwh",
    "bess_discharged_mwh",
    "bess_equivalent_cycles",
    "bess_aux_mwh",
    "bess_temp_cell_max_c",
    "price_min_eur_per_mwh",
    "price_mean_eur_per_mwh",
    "price_max_eur_per_mwh",
    "pv_only_revenue_eur",
    "revenue_rules_eur",
    "revenue_mpc_eur",
    "revenue_perfect_eur",
    "cycle_cost_eur",
    "forecast_error_eur",
    "registry_hash",
    "engine_version",
    "weather_source",
    "updated_utc",
)

_PRIORITY: dict[str, int] = {"today": 1, "observed": 2}

#: Registry prefixes that shape the PV forecast (``simulate_pv``: plant, site and field layout).
PV_MODEL_PREFIXES: tuple[str, ...] = ("pv.", "site.", "layout.")


def pv_model_hash(reg: Registry) -> str:
    """Hash of the values and units of the parameters the PV forecast depends on.

    ``registry_hash`` hashes the registry files, so editing a source, a note or an unrelated
    parameter changes it. A D-1 forecast stays valid as long as this narrower hash is unchanged.
    """
    items = sorted(
        (key, str(param.value), param.unit)
        for key, param in reg.parameters.items()
        if key.startswith(PV_MODEL_PREFIXES)
    )
    return hashlib.sha256(json.dumps(items).encode("utf-8")).hexdigest()


def build_ledger_row(
    output: LaunchDayOutput,
    *,
    day_kind: str,
    updated_utc: str | None = None,
) -> dict[str, Any]:
    """Build one idempotent daily summary row from a simulated ``observed`` or ``today`` run."""
    mf = output.manifest
    kpis = mf["kpis"]
    ts = output.timeseries
    ems = mf.get("ems") or {}
    strategies = ems.get("strategies") or {}
    rules = strategies.get("fixed_rules") or {}
    mpc = strategies.get("predictive_mpc")
    perfect = strategies.get("perfect_foresight") or {}
    weather_src = (mf.get("sources") or {}).get("weather") or {}

    return {
        "date_local": output.date_iso,
        "day_kind": day_kind,
        "pv_forecast_mwh": ems.get("pv_forecast_mwh"),
        "pv_observed_mwh": round(float(kpis["pv_ac_generated_mwh"]), 3),
        "poi_export_mwh": round(float(kpis["poi_net_export_mwh"]), 3),
        "bess_charged_mwh": round(float(kpis["bess_charged_mwh"]), 3),
        "bess_discharged_mwh": round(float(kpis["bess_discharged_mwh"]), 3),
        "bess_equivalent_cycles": round(float(kpis["bess_equivalent_cycles"]), 4),
        "bess_aux_mwh": round(float(kpis["plant_aux_mwh"]), 3),
        "bess_temp_cell_max_c": round(float(ts["bess_temp_cell_c"].max()), 2),
        "price_min_eur_per_mwh": round(float(kpis["price_min_eur_per_mwh"]), 2),
        "price_mean_eur_per_mwh": round(float(ts["price_es_eur_per_mwh"].mean()), 2),
        "price_max_eur_per_mwh": round(float(kpis["price_max_eur_per_mwh"]), 2),
        # Same boundary as the three strategy columns (EMS, no grid losses): the power-flow KPI
        # would hand the strategies the plant's own losses as a gain.
        "pv_only_revenue_eur": round(
            float(ems.get("pv_only_revenue_eur", kpis["pv_only_revenue_eur"])), 2
        ),
        "revenue_rules_eur": round(float(rules.get("revenue_eur", kpis["pv_only_revenue_eur"])), 2),
        "revenue_mpc_eur": None if mpc is None else round(float(mpc["revenue_eur"]), 2),
        "revenue_perfect_eur": round(
            float(perfect.get("revenue_eur", kpis["hybrid_revenue_eur"])), 2
        ),
        "cycle_cost_eur": round(float(kpis.get("bess_cycle_cost_eur", 0.0)), 2),
        "forecast_error_eur": ems.get("forecast_error_cost_eur"),
        "registry_hash": mf["registry_hash"],
        "engine_version": mf["engine_version"],
        "weather_source": str(weather_src.get("provider", "Open-Meteo")),
        "updated_utc": updated_utc or datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }


def save_forecast_snapshot(
    output: LaunchDayOutput, history_dir: Path, *, pv_model_hash: str | None = None
) -> Path:
    """Persist D-1 predicted ``p_pv_ac_available_mw`` for ``scheduled`` runs (ADR 0025)."""
    forecasts_dir = history_dir / "forecasts"
    forecasts_dir.mkdir(parents=True, exist_ok=True)
    path = forecasts_dir / f"{output.date_iso}.json"
    ts = output.timeseries
    payload = {
        "date_local": output.date_iso,
        "registry_hash": output.manifest["registry_hash"],
        **({"pv_model_hash": pv_model_hash} if pv_model_hash is not None else {}),
        "timestamps_utc": [idx.strftime("%Y-%m-%dT%H:%M:%SZ") for idx in ts.index],
        "p_pv_ac_available_mw": [round(float(v), 4) for v in ts["p_pv_ac_available_mw"]],
    }
    path.write_text(json.dumps(payload, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    return path


def load_forecast_snapshot(
    day_iso: str,
    history_dir: Path,
    *,
    registry_hash: str | None = None,
    pv_model_hash: str | None = None,
) -> pd.Series | None:
    """Load an archived D-1 PV forecast series if it was made with the same PV model.

    Snapshots that carry ``pv_model_hash`` are compared on it only, so a registry edit that does
    not touch the PV model keeps the forecast. Older snapshots fall back to ``registry_hash``.
    """
    path = history_dir / "forecasts" / f"{day_iso}.json"
    if not path.is_file():
        return None
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
        saved_pv_hash = payload.get("pv_model_hash")
        if saved_pv_hash is not None and pv_model_hash is not None:
            if saved_pv_hash != pv_model_hash:
                return None
        elif registry_hash is not None and payload.get("registry_hash") != registry_hash:
            return None
        idx = pd.to_datetime(payload["timestamps_utc"], utc=True)
        return pd.Series(payload["p_pv_ac_available_mw"], index=idx, dtype=float)
    except (KeyError, ValueError, TypeError, json.JSONDecodeError):
        return None


def load_daily_ledger_rows(history_dir: Path) -> list[dict[str, Any]]:
    """Read cumulative ledger rows sorted by ``date_local`` (empty list if missing or invalid)."""
    json_path = history_dir / "daily-ledger.json"
    if not json_path.is_file():
        return []
    try:
        data = json.loads(json_path.read_text(encoding="utf-8"))
        raw_rows = data.get("rows", [])
    except (ValueError, TypeError, json.JSONDecodeError):
        return []
    rows = [
        row for row in raw_rows if isinstance(row, dict) and isinstance(row.get("date_local"), str)
    ]
    rows.sort(key=lambda r: str(r["date_local"]))
    return rows


def update_daily_ledger(
    history_dir: Path,
    new_rows: Sequence[dict[str, Any]],
    *,
    observed_output: LaunchDayOutput | None = None,
) -> tuple[Path, Path]:
    """Merge new ledger rows idempotently into ``daily-ledger.json`` and ``daily-ledger.csv``."""
    history_dir.mkdir(parents=True, exist_ok=True)
    json_path = history_dir / "daily-ledger.json"
    csv_path = history_dir / "daily-ledger.csv"

    existing: dict[str, dict[str, Any]] = {
        str(row["date_local"]): row for row in load_daily_ledger_rows(history_dir)
    }

    for row in new_rows:
        date_key = str(row["date_local"])
        cur = existing.get(date_key)
        if cur is not None:
            cur_prio = _PRIORITY.get(str(cur.get("day_kind", "")), 0)
            new_prio = _PRIORITY.get(str(row.get("day_kind", "")), 0)
            if cur_prio > new_prio:
                continue
        existing[date_key] = {col: row.get(col) for col in LEDGER_COLUMNS}

    if observed_output is not None:
        days_dir = history_dir / "days"
        days_dir.mkdir(parents=True, exist_ok=True)
        observed_output.timeseries.to_parquet(
            days_dir / f"{observed_output.date_iso}.parquet",
            engine="pyarrow",
            compression="zstd",
        )

    ordered = [existing[k] for k in sorted(existing)]
    updated_utc = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    payload = {
        "schema_version": LEDGER_SCHEMA_VERSION,
        "updated_utc": updated_utc,
        "columns": list(LEDGER_COLUMNS),
        "rows": ordered,
    }
    json_path.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
        newline="\n",
    )

    with csv_path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(LEDGER_COLUMNS), extrasaction="ignore")
        writer.writeheader()
        for r in ordered:
            writer.writerow({k: ("" if r.get(k) is None else r.get(k)) for k in LEDGER_COLUMNS})

    return json_path, csv_path


def upsert_ledger_supabase(
    rows: Sequence[dict[str, Any]],
    *,
    supabase_url: str | None = None,
    service_role_key: str | None = None,
) -> bool:
    """Idempotently upsert ``rows`` into Supabase ``public.daily_ledger`` via PostgREST.

    Returns ``True`` when synced, ``False`` cleanly when credentials are not configured.
    """
    url = (supabase_url or os.environ.get("SUPABASE_URL", "")).strip().rstrip("/")
    key = (service_role_key or os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")).strip()
    if not url or not key or not rows:
        return False

    endpoint = f"{url}/rest/v1/daily_ledger?on_conflict=date_local"
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates",
    }
    timeout_s = 30.0  # literal-ok: HTTP request timeout
    resp = requests.post(endpoint, headers=headers, json=list(rows), timeout=timeout_s)
    resp.raise_for_status()
    return True
