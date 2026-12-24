"""Cumulative daily ledger of the live runs (ADR 0025): one row per local day.

Columns are only ever added. ``upgrade_row`` completes the rows published before a column existed
with what the archive can prove, and leaves the rest empty.
"""

from __future__ import annotations

from collections.abc import Sequence
from datetime import date
from pathlib import Path
from typing import Any

from vega.artifacts import write_csv_rows, write_json
from vega.bess import BessModel, equivalent_full_cycles
from vega.contracts import DailyLedger
from vega.data.live_weather import SatelliteResolution
from vega.registry.check import Registry
from vega.sim.history import (
    HistoryCorruptError,
    read_history_day,
    read_history_manifest,
    read_json_object,
)
from vega.sim.launch_day import LaunchDayOutput

LEDGER_SCHEMA_VERSION = 1
LEDGER_JSON = "daily-ledger.json"
LEDGER_CSV = "daily-ledger.csv"

#: Columns of the first published ledger (``supabase/migrations/0001_daily_ledger.sql``).
BASE_COLUMNS: tuple[str, ...] = (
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

#: Added later, always at the end (``supabase/migrations/0002_daily_ledger_additive.sql``).
ADDED_COLUMNS: tuple[str, ...] = (
    "cycle_basis",
    "pv_available_mwh",
    "plant_aux_mwh",
    "forecast_error_net_eur",
    "forecast_origin",
    "forecast_issued_utc",
    "forecast_first_issued_utc",
    "forecast_run_kind",
    "forecast_run_utc",
)

LEDGER_COLUMNS: tuple[str, ...] = BASE_COLUMNS + ADDED_COLUMNS

#: What one run says about the D-1 forecast. These columns are replaced together or not at all:
#: an MPC revenue next to the forecast of another run would compare two different days.
FORECAST_COLUMNS: tuple[str, ...] = (
    "pv_forecast_mwh",
    "revenue_mpc_eur",
    "forecast_error_eur",
    "forecast_error_net_eur",
    "forecast_origin",
    "forecast_issued_utc",
    "forecast_first_issued_utc",
    "forecast_run_kind",
    "forecast_run_utc",
)

CYCLE_BASIS = "usable"
_PRIORITY: dict[str, int] = {"today": 1, "observed": 2}


def satellite_resolution_for(history_dir: Path, day: date) -> SatelliteResolution:
    """How to ask for the satellite radiation of an observed ``day`` (ADR 0047).

    A day that was closed with hourly radiation is repeated with it, so what is published does not
    change. Its archived manifest does not say a resolution, or there is no manifest at all.
    """
    iso = day.isoformat()
    closed = any(
        r["date_local"] == iso and r.get("day_kind") == "observed"
        for r in load_daily_ledger_rows(history_dir)
    )
    if not closed:
        return "native"
    manifest = read_history_manifest(history_dir, day) or {}
    weather = manifest.get("sources", {}).get("weather", {})
    return "native" if "satellite_resolution_min" in weather else "hourly"


class CoarserRadiationError(RuntimeError):
    """A closed day was repeated with radiation of a longer step than the one it has."""


def refuse_coarser(history_dir: Path, day: date, manifest: dict[str, Any]) -> None:
    """Stop before a closed ``day`` is replaced by a worse one (ADR 0047).

    Its radiation of 10 minutes can fail to arrive when the day is repeated. What is published
    then stays as it is, instead of moving to the hourly figures.
    """
    archived = read_history_manifest(history_dir, day) or {}
    had = _radiation_step_min(archived)
    has = _radiation_step_min(manifest)
    if had is not None and has is not None and has > had:
        raise CoarserRadiationError(
            f"{day.isoformat()} is closed with radiation every {had} min and only {has} min "
            "arrived: it stays as it was"
        )


def _radiation_step_min(manifest: dict[str, Any]) -> int | None:
    step = manifest.get("sources", {}).get("weather", {}).get("satellite_resolution_min")
    return None if step is None else int(step)


def build_ledger_row(output: LaunchDayOutput, *, day_kind: str, updated_utc: str) -> dict[str, Any]:
    """Build one idempotent daily summary row from a simulated ``observed`` or ``today`` run."""
    mf = output.manifest
    kpis = mf["kpis"]
    ts = output.timeseries
    ems = mf["ems"]
    strategies = ems["strategies"]
    mpc = strategies["predictive_mpc"]
    forecast = mf.get("pv_forecast") or {}

    row: dict[str, Any] = {
        "date_local": output.date_iso,
        "day_kind": day_kind,
        "pv_observed_mwh": round(float(kpis["pv_ac_generated_mwh"]), 3),
        "poi_export_mwh": round(float(kpis["poi_net_export_mwh"]), 3),
        "bess_charged_mwh": round(float(kpis["bess_charged_mwh"]), 3),
        "bess_discharged_mwh": round(float(kpis["bess_discharged_mwh"]), 3),
        "bess_equivalent_cycles": round(float(kpis["bess_equivalent_cycles_usable"]), 4),
        # The first ledger called the auxiliary load of the whole plant `bess_aux_mwh`.
        "bess_aux_mwh": round(float(kpis["plant_aux_mwh"]), 3),
        "bess_temp_cell_max_c": round(float(ts["bess_temp_cell_c"].max()), 2),
        "price_min_eur_per_mwh": round(float(kpis["price_min_eur_per_mwh"]), 2),
        "price_mean_eur_per_mwh": round(float(ts["price_es_eur_per_mwh"].mean()), 2),
        "price_max_eur_per_mwh": round(float(kpis["price_max_eur_per_mwh"]), 2),
        # Same boundary as the three strategy columns (EMS, no grid losses): the power-flow KPI
        # would hand the strategies the plant's own losses as a gain.
        "pv_only_revenue_eur": round(float(ems["pv_only_revenue_eur"]), 2),
        "revenue_rules_eur": round(float(strategies["fixed_rules"]["revenue_eur"]), 2),
        "revenue_perfect_eur": round(float(strategies["perfect_foresight"]["revenue_eur"]), 2),
        "cycle_cost_eur": round(float(kpis["bess_cycle_cost_eur"]), 2),
        "registry_hash": mf["registry_hash"],
        "engine_version": mf["engine_version"],
        "weather_source": str(mf["sources"].get("weather", {}).get("provider", "Open-Meteo")),
        "updated_utc": updated_utc,
        "cycle_basis": CYCLE_BASIS,
        "pv_available_mwh": round(float(ems["pv_actual_mwh"]), 3),
        "plant_aux_mwh": round(float(kpis["plant_aux_mwh"]), 3),
    }
    if mpc is not None:
        row |= {
            "pv_forecast_mwh": ems["pv_forecast_mwh"],
            "revenue_mpc_eur": round(float(mpc["revenue_eur"]), 2),
            "forecast_error_eur": ems["forecast_error_cost_eur"],
            "forecast_error_net_eur": ems["forecast_error_net_eur"],
            "forecast_origin": forecast.get("origin"),
            "forecast_issued_utc": forecast.get("issued_utc"),
            "forecast_first_issued_utc": forecast.get("first_issued_utc"),
            "forecast_run_kind": day_kind,
            "forecast_run_utc": updated_utc,
        }
    return {c: row.get(c) for c in LEDGER_COLUMNS}


def upgrade_row(row: dict[str, Any], reg: Registry, history_dir: Path) -> dict[str, Any]:
    """Bring a published row to the current columns. Applying it twice changes nothing."""
    out = {c: row.get(c) for c in LEDGER_COLUMNS}
    if out["cycle_basis"] != CYCLE_BASIS and out["bess_discharged_mwh"] is not None:
        # The first ledger counted cycles on the nominal energy.
        usable_mwh = BessModel.from_registry(reg).usable_energy_mwh
        out["bess_equivalent_cycles"] = round(
            equivalent_full_cycles(float(out["bess_discharged_mwh"]), usable_mwh), 4
        )
        out["cycle_basis"] = CYCLE_BASIS
    if out["plant_aux_mwh"] is None:
        out["plant_aux_mwh"] = out["bess_aux_mwh"]
    if out["revenue_mpc_eur"] is not None and out["forecast_run_utc"] is None:
        # Rows used to be written whole by one run, so the forecast came from that same run.
        # Observed runs only used the archived D-1 forecast; `today` runs did not say which.
        out["forecast_run_kind"] = out["day_kind"]
        out["forecast_run_utc"] = out["updated_utc"]
        out["forecast_origin"] = "d_minus_1" if out["day_kind"] == "observed" else None

    lacks_net_cost = (
        out["forecast_error_eur"] is not None
        and out["forecast_error_net_eur"] is None
        # The archived quarters are those of the observed run, not of an earlier one.
        and out["forecast_run_kind"] == "observed"
    )
    if out["pv_available_mwh"] is None or lacks_net_cost:
        quarters = read_history_day(history_dir, date.fromisoformat(str(out["date_local"])))
        if quarters is not None:
            dt_h = reg.number("market.timestep_min") / 60.0
            out["pv_available_mwh"] = round(float(quarters["p_pv_ac_available_mw"].sum() * dt_h), 3)
            if lacks_net_cost and "ems_mpc_p_bess_mw" in quarters:
                discharged_mwh = float(quarters["ems_mpc_p_bess_mw"].clip(lower=0.0).sum() * dt_h)
                out["forecast_error_net_eur"] = _net_forecast_cost(row, discharged_mwh, reg)
    return out


def _net_forecast_cost(row: dict[str, Any], mpc_discharged_mwh: float, reg: Registry) -> float:
    """Net cost of a published gross one: each strategy pays the cycling it did."""
    mpc_cycle_cost = mpc_discharged_mwh * reg.number("market.bess_cycle_cost_eur_per_mwh")
    gross, optimum_cycle_cost = float(row["forecast_error_eur"]), float(row["cycle_cost_eur"])
    return round(gross - optimum_cycle_cost + mpc_cycle_cost, 2)


def merge_rows(current: dict[str, Any], incoming: dict[str, Any]) -> dict[str, Any]:
    """Combine two rows of the same day without losing a value that was already known.

    A closed (``observed``) day outranks one in progress; between equals the new run wins. The
    forecast columns come whole from one run: the winner's, unless it has none or only a same-day
    forecast while the other row keeps the one made the day before.
    """
    rank_current = _PRIORITY.get(str(current.get("day_kind")), 0)
    rank_incoming = _PRIORITY.get(str(incoming.get("day_kind")), 0)
    winner, loser = (incoming, current) if rank_incoming >= rank_current else (current, incoming)
    merged = {
        c: winner.get(c) if winner.get(c) is not None else loser.get(c) for c in LEDGER_COLUMNS
    }
    keep_loser = loser.get("revenue_mpc_eur") is not None and (
        winner.get("revenue_mpc_eur") is None
        or (
            winner.get("forecast_origin") == "same_day"
            and loser.get("forecast_origin") == "d_minus_1"
        )
    )
    source = loser if keep_loser else winner
    return merged | {c: source.get(c) for c in FORECAST_COLUMNS}


def load_daily_ledger_rows(history_dir: Path) -> list[dict[str, Any]]:
    """Rows sorted by ``date_local``; empty only when there is no ledger yet.

    An unreadable or malformed ledger raises :class:`HistoryCorruptError`.
    """
    data = read_json_object(history_dir / LEDGER_JSON)
    if data is None:
        return []
    rows = data.get("rows")
    if not isinstance(rows, list):
        raise HistoryCorruptError(f"{LEDGER_JSON} has no list of rows")
    seen: set[str] = set()
    for i, row in enumerate(rows):
        day = row.get("date_local") if isinstance(row, dict) else None
        try:
            date.fromisoformat(str(day))
        except ValueError:
            raise HistoryCorruptError(f"{LEDGER_JSON}: row {i} has no valid date_local") from None
        if str(day) in seen:
            raise HistoryCorruptError(f"{LEDGER_JSON}: {day} appears more than once")
        seen.add(str(day))
    return sorted(rows, key=lambda r: str(r["date_local"]))


def update_daily_ledger(
    history_dir: Path,
    new_rows: Sequence[dict[str, Any]],
    *,
    reg: Registry,
    updated_utc: str,
) -> tuple[Path, Path]:
    """Merge ``new_rows`` into ``daily-ledger.json`` and ``daily-ledger.csv``."""
    by_day = {
        str(row["date_local"]): upgrade_row(row, reg, history_dir)
        for row in load_daily_ledger_rows(history_dir)
    }
    for row in new_rows:
        day = str(row["date_local"])
        by_day[day] = merge_rows(by_day[day], row) if day in by_day else dict(row)

    rows = [by_day[day] for day in sorted(by_day)]
    json_path = write_json(
        history_dir / LEDGER_JSON,
        {
            "schema_version": LEDGER_SCHEMA_VERSION,
            "updated_utc": updated_utc,
            "columns": list(LEDGER_COLUMNS),
            "rows": rows,
        },
        contract=DailyLedger,
    )
    return json_path, write_csv_rows(history_dir / LEDGER_CSV, LEDGER_COLUMNS, rows)
