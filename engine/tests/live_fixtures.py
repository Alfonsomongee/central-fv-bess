"""Recorded provider responses shared by the real-day tests: no test reaches the network.

``fixtures/live/`` holds verbatim Open-Meteo and OMIE responses downloaded on 2026-12-10
(Europe/Madrid) for yesterday (2026-12-09), today (2026-12-10, satellite published up to 15:00
UTC) and tomorrow (2026-12-11). One satellite response serves yesterday and today: the provider
answers both with the same request window.
"""

from __future__ import annotations

import json
import re
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from vega.contracts import RunQuarter
from vega.data.air import AIR_QUALITY_SIGNALS, WEATHER_SIGNALS
from vega.data.live_weather import (
    FORECAST_URL,
    SATELLITE_ARCHIVE_URL,
    LiveDataUnavailableError,
    local_day_bounds_utc,
)
from vega.data.omie import parse_marginalpdbc
from vega.registry.check import load_registry
from vega.sim.launch_day import LaunchDayOutput
from vega.sim.live_publication import RealDaysReport, run_real_days

FIXTURES = Path(__file__).parent / "fixtures" / "live"
PUBLISHED_TODAY = FIXTURES.parent / "live_runs" / "today.manifest.json"
TODAY = date(2026, 12, 10)
NOW = datetime(2026, 12, 10, 14, 41, 36, tzinfo=UTC)
LAT, LON = 38.92, -6.34


def load_fixture(name: str) -> dict[str, Any]:
    data: dict[str, Any] = json.loads((FIXTURES / name).read_text(encoding="utf-8"))
    return data


def fake_fetch(url: str, params: dict[str, str | float]) -> dict[str, Any]:
    if url == SATELLITE_ARCHIVE_URL:
        return load_fixture("satellite_2026-12-10.json")
    if url == FORECAST_URL:
        if int(params["past_days"]) > 1:
            return load_fixture("forecast_observed_2026-12-09.json")
        if int(params["forecast_days"]) == 2:
            return load_fixture("forecast_today_2026-12-10.json")
        return load_fixture("forecast_scheduled_2026-12-11.json")
    raise AssertionError(f"unexpected URL {url}")


def fake_prices(day: date) -> pd.DataFrame:
    path = FIXTURES / f"marginalpdbc_{day.strftime('%Y%m%d')}.1"
    if not path.is_file():
        raise LiveDataUnavailableError(f"no OMIE file for {day}")
    return parse_marginalpdbc(path.read_text(encoding="latin-1"))


def synthetic_fetch(requests_seen: list[dict[str, Any]]) -> Any:
    """Provider that covers whatever window it is asked for with a plausible flat day."""

    def fetch(url: str, params: dict[str, str | float]) -> dict[str, Any]:
        requests_seen.append({"url": url, **params})
        if url == SATELLITE_ARCHIVE_URL:
            first = pd.Timestamp(str(params["start_date"]), tz="UTC")
            last = pd.Timestamp(str(params["end_date"]), tz="UTC") + pd.Timedelta(hours=23)
        else:
            # Generous window: the function under test selects the local day from it.
            first = pd.Timestamp("2026-01-01", tz="UTC")
            last = pd.Timestamp("2027-01-05T23:00", tz="UTC")
        times = pd.date_range(first, last, freq="1h")
        values = {
            "shortwave_radiation": 100.0,
            "direct_normal_irradiance": 50.0,
            "diffuse_radiation": 60.0,
            "temperature_2m": 12.0,
            "wind_speed_10m": 2.0,
        }
        values = {s.variable: 40.0 for s in (*WEATHER_SIGNALS, *AIR_QUALITY_SIGNALS)} | values
        names = str(params["hourly"]).split(",")
        return {
            "utc_offset_seconds": 0,
            "elevation": 210.0,
            "hourly": {
                "time": [t.strftime("%Y-%m-%dT%H:%M") for t in times],
                **{n: [values[n]] * len(times) for n in names},
            },
        }

    return fetch


def synthetic_auctions(url: str) -> str:
    """File of any intraday auction of any day, at 5 EUR/MWh less than ``synthetic_prices``."""
    found = re.search(r"marginalpibc_(\d{8})(\d{2})\.1$", url)
    assert found is not None, url
    day = datetime.strptime(found[1], "%Y%m%d").date()
    prices = synthetic_prices(day)["price_es_eur_per_mwh"].round(2) - 5.0
    local = pd.DatetimeIndex(prices.index).tz_convert("Europe/Madrid")
    rows = [
        f"{day:%Y;%m;%d};{period};{price:.2f};{price:.2f};"
        for period, (price, hour) in enumerate(zip(prices, local.hour, strict=True), start=1)
        if found[2] != "03" or hour >= 12
    ]
    return "\n".join(["MARGINALPIBC;", *rows, "*"])


def synthetic_prices(day: date) -> pd.DataFrame:
    """Prices of any local day (92, 96 or 100 quarters), the same every day."""
    t0, t1 = local_day_bounds_utc(day)
    idx = pd.date_range(t0, t1, freq="15min", inclusive="left", name="timestamp_utc")
    return pd.DataFrame({"price_es_eur_per_mwh": np.linspace(20.0, 90.0, len(idx))}, index=idx)


def publish_offline(root: Path, now: datetime = NOW, **changes: Any) -> RealDaysReport:
    """``vega run real-days`` into ``root/out`` and ``root/history`` with synthetic providers."""
    return run_real_days(
        **{
            "out_dir": root / "out",
            "cache_dir": root / "cache",
            "history_dir": root / "history",
            "now_utc": now,
            "fetch": synthetic_fetch([]),
            "prices_for": synthetic_prices,
            "fetch_text": synthetic_auctions,
            **changes,
        }
    )


def fast_simulate_day(
    *,
    date_iso: str,
    prices_df: pd.DataFrame,
    sources: dict[str, Any] | None = None,
    run_id: str | None = None,
    pv_forecast_ac_mw: np.ndarray | None = None,
    manifest_overrides: dict[str, Any] | None = None,
    **_kwargs: Any,
) -> LaunchDayOutput:
    """Day with round figures and no power flow, for tests of what happens around the simulation.

    Everything it does not set comes from a manifest that was published, so the result still meets
    the contract that the writer checks.
    """
    reg = load_registry()
    t0, t1 = local_day_bounds_utc(date.fromisoformat(date_iso))
    idx = pd.date_range(t0, t1, freq="15min", inclusive="left", name="timestamp_utc")
    n = len(idx)
    prices = prices_df.reindex(idx)["price_es_eur_per_mwh"].to_numpy(dtype=float)
    flat: dict[str, Any] = {
        name: False if field.annotation is bool else "12:00" if field.annotation is str else 0.0
        for name, field in RunQuarter.model_fields.items()
        if field.is_required() and name != idx.name
    }
    df = pd.DataFrame(
        flat
        | {
            "p_pv_ac_available_mw": np.full(n, 20.0),
            "p_pv_mw": np.full(n, 20.0),
            # 80 MWh in and 70.4 MWh out, four hours each.
            "p_bess_mw": np.where(np.arange(n) < 16, -20.0, 0.0)
            + np.where(np.arange(n) >= n - 16, 17.6, 0.0),
            "bess_temp_cell_c": np.full(n, 28.5),
            "price_es_eur_per_mwh": prices,
            "p_poi_mw": np.full(n, 18.0),
        },
        index=idx,
    )
    has_fc = pv_forecast_ac_mw is not None
    manifest: dict[str, Any] = json.loads(PUBLISHED_TODAY.read_text(encoding="utf-8"))
    for key in ("real_day_kind", "observed_until_utc"):
        del manifest[key]
    manifest |= {
        "run_id": run_id or f"vega-{date_iso}",
        "date": date_iso,
        "steps": n,
        "registry_hash": reg.registry_hash,
    }
    if sources is not None:
        manifest["sources"] = sources
    manifest["kpis"] |= {
        "pv_ac_generated_mwh": 20.0 * n / 4,
        "poi_net_export_mwh": 18.0 * n / 4,
        "bess_charged_mwh": 80.0,
        "bess_discharged_mwh": 70.4,
        "bess_equivalent_cycles": 0.1833,
        "bess_equivalent_cycles_usable": 0.2037,
        "plant_aux_mwh": 8.0,
        "price_min_eur_per_mwh": float(np.min(prices)),
        "price_max_eur_per_mwh": float(np.max(prices)),
        "pv_only_revenue_eur": 12000.0,
        "hybrid_revenue_eur": 15000.0,
        "bess_cycle_cost_eur": 704.0,
    }
    ems = manifest["ems"]
    ems |= {
        "pv_forecast_mwh": float(np.sum(pv_forecast_ac_mw) * 0.25) if has_fc else None,
        "pv_actual_mwh": 500.0,
        "forecast_error_cost_eur": 250.0 if has_fc else None,
        "forecast_error_net_eur": 180.0 if has_fc else None,
        # No grid losses, unlike kpis["pv_only_revenue_eur"]: same boundary as the strategies.
        "pv_only_revenue_eur": 12500.0,
    }
    strategies = ems["strategies"]
    strategies["fixed_rules"]["revenue_eur"] = 13500.0
    strategies["predictive_mpc"]["revenue_eur"] = 14750.0
    strategies["perfect_foresight"]["revenue_eur"] = 15000.0
    if not has_fc:
        strategies["predictive_mpc"] = None
    if manifest_overrides:
        manifest.update(manifest_overrides)
    return LaunchDayOutput(date_iso=date_iso, timeseries=df, manifest=manifest)
