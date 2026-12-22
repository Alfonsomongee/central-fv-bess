"""One real year of the plant at energy level (ROADMAP update 2, ADR 0020).

Twelve consecutive months of observed weather (Open-Meteo archive, best match ERA5 / IFS)
and OMIE day-ahead prices, simulated day by day: pvlib for the PV yield of the whole year at
once, then a rolling 48 h MILP window (`[d, d+1]`, ADR 0020 amendment) committing day ``d`` with
continuous BESS energy carryover across days, followed by the BESS electro-thermal model
(``BessModel``, auxiliaries and 1-node RC cell temperature).

Still an *energy* model downstream of the inverters: there is no AC load flow, PPC or reactive
power, so substation/collector losses are not counted and the manifest says so.

References:
    [open-meteo] meteorología
    [hersbach2020] ERA5, base de la meteorología histórica de Open-Meteo
    [omie-marginal] precios del mercado diario
"""

from __future__ import annotations

import json
from dataclasses import dataclass, replace
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from vega import __version__
from vega.bess import (
    BessModel,
    LfpDegradationParams,
    degradation_to_dicts,
    equivalent_full_cycles,
    simulate_degradation_multiyear,
)
from vega.data.live_weather import local_day_bounds_utc
from vega.market import ArbitrageConfig, EmsRuleConfig, optimize_arbitrage, simulate_fixed_rules
from vega.pv import simulate_pv
from vega.registry.check import (
    DEFAULT_ADR_DIR,
    DEFAULT_REGISTRY_DIR,
    REPO_ROOT,
    Registry,
    load_registry,
)
from vega.registry.generated import Kind

DEFAULT_YEAR_START = date(2025, 12, 1)
DEFAULT_YEAR_END = date(2026, 11, 30)
DEFAULT_YEAR_ID = "year"
DEFAULT_RUNS_DIR = REPO_ROOT / "apps" / "web" / "public" / "runs"
DEFAULT_WEATHER_CSV = REPO_ROOT / "data" / "weather" / "open_meteo_merida_year_2025-12_2026-11.csv"
DEFAULT_MARKET_CSV = REPO_ROOT / "data" / "market" / "omie_year_2025-12_2026-11.csv"

#: Registry keys the annual run reads (for its list of illustrative parameters).
_ANNUAL_KEY_PREFIXES = ("pv.", "site.", "bess.", "market.", "poi.", "ppc.charge_from_grid")

#: Daily columns of the published artifact, in order.
DAY_COLUMNS = (
    "pv_ac_available_mwh",
    "pv_curtailed_mwh",
    "poi_export_mwh",
    "bess_charged_mwh",
    "bess_discharged_mwh",
    "bess_aux_mwh",
    "bess_temp_cell_max_c",
    "bess_thermal_alarm_quarters",
    "soc_end_pct",
    "soc_max_pct",
    "revenue_eur",
    "cycle_cost_eur",
    "ems_rules_revenue_eur",
    "pv_only_revenue_eur",
    "pv_only_curtailed_mwh",
    "price_mean_eur_per_mwh",
    "price_min_eur_per_mwh",
    "price_max_eur_per_mwh",
    "negative_price_quarters",
    "pv_recharge_possible_mwh",
)


@dataclass(frozen=True)
class AnnualDetailedSimulation:
    """Daily metrics table alongside quarter-hourly BESS trajectories for multi-year ageing.

    ``quarters`` (UTC index) holds what the ERNI scenario needs (ADR 0029): the export before
    auxiliaries, the BESS charge, the export limit and the PV-only export with and without it.
    """

    days: pd.DataFrame
    soc_pct_series: np.ndarray
    temp_cell_c_series: np.ndarray
    dt_h: float
    quarters: pd.DataFrame


@dataclass(frozen=True)
class AnnualOutput:
    """Daily table, 10-year degradation curve, and publication manifest of one simulated year."""

    year_id: str
    days: pd.DataFrame
    manifest: dict[str, Any]
    degradation_10y: list[dict[str, Any]]


def _num(reg: Registry, key: str) -> float:
    val = reg.parameters[key].value
    if not isinstance(val, int | float) or isinstance(val, bool):
        raise TypeError(f"Registry parameter {key!r} must be numeric")
    return float(val)


def pv_only_export_mw(
    prices_eur_per_mwh: np.ndarray, pv_available_mw: np.ndarray, limit_mw: float | np.ndarray
) -> np.ndarray:
    """PV-only counterfactual: export up to the limit, nothing at zero or negative prices."""
    return np.where(prices_eur_per_mwh > 0.0, np.minimum(pv_available_mw, limit_mw), 0.0)


def simulate_year_detailed(
    *,
    weather_h: pd.DataFrame,
    prices_df: pd.DataFrame,
    start: date,
    end: date,
    reg: Registry,
    export_limit_mw: pd.Series | None = None,
) -> AnnualDetailedSimulation:
    """Simulate every local day of ``[start, end]`` with 48 h rolling lookahead and ``BessModel``.

    Returns both the daily summary DataFrame and quarter-hourly SoC / cell temperature trajectories.

    ``export_limit_mw`` (UTC quarters) lowers the export limit of the hybrid and of the PV-only
    counterfactual (ADR 0029). The fixed-rules EMS does not know it, so its revenue is NaN on the
    days the limit binds below the access capacity.
    """
    if end < start:
        raise ValueError(f"end {end} < start {start}")
    pv_ts = simulate_pv(weather_h, reg).timeseries
    pv_ac = pv_ts["p_pv_ac_mw"]
    temp_air = pv_ts["temp_air_c"]
    price = prices_df["price_es_eur_per_mwh"]

    cfg = ArbitrageConfig.from_registry(reg)
    rule_cfg = EmsRuleConfig.from_registry(reg)
    dt_h = cfg.dt_h
    freq = f"{round(dt_h * 60)}min"
    bess_model = BessModel.from_registry(reg)
    bess_state = bess_model.initial_state(soc_pct=_num(reg, "market.initial_soc_pct"))
    rules_state = bess_state

    rows: list[dict[str, float]] = []
    index: list[date] = []
    soc_chunks: list[np.ndarray] = []
    temp_chunks: list[np.ndarray] = []
    quarter_chunks: list[pd.DataFrame] = []

    day = start
    while day <= end:
        t0, t1 = local_day_bounds_utc(day)
        grid_day = pd.date_range(t0, t1, freq=freq, inclusive="left")
        if day < end:
            _, t2 = local_day_bounds_utc(day + timedelta(days=1))
            grid_horizon = pd.date_range(t0, t2, freq=freq, inclusive="left")
        else:
            grid_horizon = grid_day

        pv_win = pv_ac.reindex(grid_horizon)
        price_win = price.reindex(grid_horizon)
        temp_day = temp_air.reindex(grid_day)
        if pv_win.isna().any() or price_win.isna().any() or temp_day.isna().any():
            raise ValueError(f"{day}: weather or prices do not cover the rolling horizon")

        avail_win = pv_win.to_numpy(dtype=float)
        prices_win = price_win.to_numpy(dtype=float)
        limit_win: np.ndarray | None = None
        if export_limit_mw is not None:
            limit_on_grid = export_limit_mw.reindex(grid_horizon)
            if limit_on_grid.isna().any():
                raise ValueError(f"{day}: export limit does not cover the rolling horizon")
            limit_win = np.minimum(limit_on_grid.to_numpy(dtype=float), cfg.p_access_mw)
        res = optimize_arbitrage(
            prices_eur_per_mwh=prices_win,
            pv_available_ac_mw=avail_win,
            cfg=replace(
                cfg,
                e_init_mwh=bess_state.energy_mwh,
                e_final_min_mwh=cfg.e_min_mwh,
            ),
            export_limit_mw=limit_win,
        )
        if not res.optimal:
            raise RuntimeError(f"{day}: arbitrage MILP not optimal ({res.message})")

        n_day = len(grid_day)
        avail = avail_win[:n_day]
        prices = prices_win[:n_day]
        p_pv_d = res.p_pv_mw[:n_day]
        p_bess_cmd_d = res.p_bess_mw[:n_day]
        temp_d = temp_day.to_numpy(dtype=float)

        p_bess_act = np.zeros(n_day, dtype=float)
        p_aux_d = np.zeros(n_day, dtype=float)
        soc_d = np.zeros(n_day, dtype=float)
        temp_cell_d = np.zeros(n_day, dtype=float)
        alarm_count = 0

        for k in range(n_day):
            step = bess_model.step(
                bess_state,
                p_cmd_mw=float(p_bess_cmd_d[k]),
                dt_h=dt_h,
                temp_air_c=float(temp_d[k]),
            )
            bess_state = step.next_state
            p_bess_act[k] = step.p_bess_mw
            p_aux_d[k] = step.p_aux_mw
            soc_d[k] = bess_state.soc_pct
            temp_cell_d[k] = bess_state.temp_cell_c
            if step.thermal_alarm:
                alarm_count += 1

        soc_chunks.append(soc_d)
        temp_chunks.append(temp_cell_d)

        p_ch_d = np.maximum(0.0, -p_bess_act)
        p_dis_d = np.maximum(0.0, p_bess_act)
        p_net = p_pv_d + p_bess_act - p_aux_d

        # Causal fixed-rules EMS over the same day, carrying SoC across days.
        rules_day = simulate_fixed_rules(
            prices_eur_per_mwh=prices,
            pv_actual_ac_mw=avail,
            arb_cfg=cfg,
            rule_cfg=rule_cfg,
            bess_model=bess_model,
            temp_air_c=temp_d,
            initial_state=rules_state,
            preserve_final_soc=False,
        )
        rules_state = rules_day.final_state

        # PV-only counterfactual, as in the published day: same POI limit, PV curtailed at
        # zero or negative prices, BESS stopped with zero auxiliary load.
        limit_d = np.full(n_day, cfg.p_access_mw) if limit_win is None else limit_win[:n_day]
        p_cf = pv_only_export_mw(prices, avail, limit_d)
        limited = bool(limit_d.min() < cfg.p_access_mw)
        quarter_chunks.append(
            pd.DataFrame(
                {
                    "p_export_mw": p_pv_d + p_bess_act,
                    "p_charge_mw": p_ch_d,
                    "export_limit_mw": limit_d,
                    "p_pv_only_mw": p_cf,
                    "p_pv_only_unlimited_mw": pv_only_export_mw(prices, avail, cfg.p_access_mw),
                },
                index=grid_day,
            )
        )
        rows.append(
            {
                "pv_ac_available_mwh": float(avail.sum() * dt_h),
                "pv_curtailed_mwh": float((avail - p_pv_d).sum() * dt_h),
                "poi_export_mwh": float(p_net.sum() * dt_h),
                "bess_charged_mwh": float(p_ch_d.sum() * dt_h),
                "bess_discharged_mwh": float(p_dis_d.sum() * dt_h),
                "bess_aux_mwh": float(p_aux_d.sum() * dt_h),
                "bess_temp_cell_max_c": float(temp_cell_d.max()),
                "bess_thermal_alarm_quarters": float(alarm_count),
                "soc_end_pct": float(soc_d[-1]),
                "soc_max_pct": float(soc_d.max()),
                "revenue_eur": float((prices * p_net).sum() * dt_h),
                "cycle_cost_eur": float((p_dis_d * cfg.cycle_cost_eur_per_mwh).sum() * dt_h),
                "ems_rules_revenue_eur": np.nan if limited else float(rules_day.revenue_eur),
                "pv_only_revenue_eur": float((prices * p_cf).sum() * dt_h),
                "pv_only_curtailed_mwh": float((avail - p_cf).sum() * dt_h),
                "price_mean_eur_per_mwh": float(prices.mean()),
                "price_min_eur_per_mwh": float(prices.min()),
                "price_max_eur_per_mwh": float(prices.max()),
                "negative_price_quarters": float((prices < 0.0).sum()),
                # Energy the PV alone could put into the BESS that day (charge power limit and
                # charging efficiency), whatever the prices: VALIDATION §2.2, daily recharge.
                "pv_recharge_possible_mwh": float(
                    np.minimum(avail, cfg.p_bess_max_mw).sum() * dt_h * cfg.eta_ch
                ),
            }
        )
        index.append(day)
        day += timedelta(days=1)

    df = pd.DataFrame(rows, index=pd.Index([d.isoformat() for d in index], name="date_local"))
    return AnnualDetailedSimulation(
        days=df[list(DAY_COLUMNS)],
        soc_pct_series=np.concatenate(soc_chunks),
        temp_cell_c_series=np.concatenate(temp_chunks),
        dt_h=dt_h,
        quarters=pd.concat(quarter_chunks),
    )


def simulate_days(
    *,
    weather_h: pd.DataFrame,
    prices_df: pd.DataFrame,
    start: date,
    end: date,
    reg: Registry,
) -> pd.DataFrame:
    """Simulate every local day of ``[start, end]``; one row per day, columns ``DAY_COLUMNS``."""
    return simulate_year_detailed(
        weather_h=weather_h, prices_df=prices_df, start=start, end=end, reg=reg
    ).days


def annual_kpis(days: pd.DataFrame, reg: Registry) -> dict[str, float | int]:
    """Totals of the year from the daily table."""
    cfg = ArbitrageConfig.from_registry(reg)
    usable = cfg.usable_energy_mwh
    soc_min_pct = 100.0 * cfg.e_min_mwh / cfg.e_nom_mwh
    discharged = float(days["bess_discharged_mwh"].sum())
    revenue = float(days["revenue_eur"].sum())
    ems_rules_rev = float(days["ems_rules_revenue_eur"].sum())
    pv_only = float(days["pv_only_revenue_eur"].sum())
    return {
        "days": len(days),
        "pv_ac_available_gwh": round(float(days["pv_ac_available_mwh"].sum()) / 1000.0, 3),
        "poi_export_gwh": round(float(days["poi_export_mwh"].sum()) / 1000.0, 3),
        "pv_curtailed_mwh": round(float(days["pv_curtailed_mwh"].sum()), 1),
        "pv_only_curtailed_mwh": round(float(days["pv_only_curtailed_mwh"].sum()), 1),
        "bess_discharged_gwh": round(discharged / 1000.0, 3),
        "bess_equivalent_cycles": round(equivalent_full_cycles(discharged, usable), 1),
        "bess_aux_gwh": round(float(days["bess_aux_mwh"].sum()) / 1000.0, 3),
        "bess_temp_cell_max_c": round(float(days["bess_temp_cell_max_c"].max()), 2),
        "bess_thermal_alarm_quarters": int(days["bess_thermal_alarm_quarters"].sum()),
        "revenue_eur": round(revenue, 0),
        "cycle_cost_eur": round(float(days["cycle_cost_eur"].sum()), 0),
        "ems_rules_revenue_eur": round(ems_rules_rev, 0),
        "ems_rules_added_revenue_eur": round(ems_rules_rev - pv_only, 0),
        "pv_only_revenue_eur": round(pv_only, 0),
        "bess_added_revenue_eur": round(revenue - pv_only, 0),
        "days_pv_cannot_recharge": int((days["pv_recharge_possible_mwh"] < usable - 1e-6).sum()),
        "days_with_negative_prices": int((days["negative_price_quarters"] > 0).sum()),
        "days_with_overnight_carryover": int(
            (days["soc_end_pct"] > soc_min_pct + 0.5).sum()  # literal-ok: carryover margin
        ),
        "bess_usable_energy_mwh": round(usable, 3),
    }


def run_annual(
    *,
    start: date = DEFAULT_YEAR_START,
    end: date = DEFAULT_YEAR_END,
    weather_csv: Path = DEFAULT_WEATHER_CSV,
    market_csv: Path = DEFAULT_MARKET_CSV,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
) -> AnnualOutput:
    """Simulate the published year from the committed weather and price files."""
    reg = load_registry(registry_dir, adr_dir)
    if not reg.ok:
        raise ValueError(f"Invalid registry: {[str(i) for i in reg.issues]}")
    weather_h = pd.read_csv(weather_csv, index_col="interval_start_utc", parse_dates=True)
    prices_df = pd.read_csv(market_csv, index_col="timestamp_utc", parse_dates=True)
    sim = simulate_year_detailed(
        weather_h=weather_h, prices_df=prices_df, start=start, end=end, reg=reg
    )
    days = sim.days
    kpis = annual_kpis(days, reg)

    deg_years = int(_num(reg, "bess.deg_horizon_years_count"))
    deg_params = LfpDegradationParams.from_registry(reg)
    deg_points = simulate_degradation_multiyear(
        soc_pct_series=sim.soc_pct_series,
        temp_cell_c_series=sim.temp_cell_c_series,
        dt_h=sim.dt_h,
        params=deg_params,
        e_nom_mwh=_num(reg, "bess.energy_mwh"),
        soc_min_pct=_num(reg, "bess.soc_min_pct"),
        soc_max_pct=_num(reg, "bess.soc_max_pct"),
        years=deg_years,
        annual_shifted_mwh_y1=float(days["bess_discharged_mwh"].sum()),
        annual_added_revenue_y1_eur=float(kpis["bess_added_revenue_eur"]),
    )
    deg_dicts = degradation_to_dicts(deg_points)
    kpis["soh_year_10_pct"] = deg_dicts[-1]["soh_pct"]
    kpis["usable_energy_year_10_mwh"] = deg_dicts[-1]["usable_energy_mwh"]
    kpis["cumulative_efc_year_10"] = deg_dicts[-1]["cumulative_efc"]

    illustrative = sorted(
        k for k in reg.keys_of_kind(Kind.illustrative) if k.startswith(_ANNUAL_KEY_PREFIXES)
    )
    manifest: dict[str, Any] = {
        "year_id": DEFAULT_YEAR_ID,
        "period_start_local": start.isoformat(),
        "period_end_local": end.isoformat(),
        "engine_version": __version__,
        "registry_hash": reg.registry_hash,
        "fictional_plant_disclaimer": (
            "Planta ficticia: física, mercado y meteorología reales; la planta no existe."
        ),
        "model_scope": (
            "Energy-level year: pvlib PV yield, 48 h rolling-horizon MILP arbitrage committing "
            "each local day with overnight SoC carryover, and BessModel (PCS auxiliaries and "
            "1-node RC cell temperature), plus 10-year BLAST-Lite LFP degradation projection "
            "(ADR 0023). No AC load flow downstream of the inverters, PPC or reactive power."
        ),
        "sources": {
            "weather": {
                "provider": (
                    "Open-Meteo Historical Weather API (best match: ERA5 / IFS, Copernicus C3S)"
                ),
                "file": weather_csv.relative_to(REPO_ROOT).as_posix(),
                "license": "CC BY 4.0",
            },
            "market": {
                "provider": "OMIE, mercado diario, precio marginal España (15 min)",
                "file": market_csv.relative_to(REPO_ROOT).as_posix(),
                "license": "OMIE aviso legal: uso libre citando la fuente",
            },
        },
        "assumptions": {
            "dispatch": (
                "Rolling 48 h MILP horizon over [d, d+1] with day-ahead OMIE prices and PV, "
                "committing day d with bess.cycle_cost_eur_per_mwh applied."
            ),
            "state_of_energy": "Carried continuously across days via BessModel.",
            "auxiliaries_and_thermal": (
                "Standby and active BESS PCS/cooling auxiliaries deducted from POI export and "
                "revenue; RC cell temperature stepped with hourly ambient temperature."
            ),
            "counterfactual_pv_only": (
                "Same POI limit; PV curtailed when the price is zero or negative."
            ),
            "degradation": (
                "10-year LFP projection (NREL BLAST-Lite Lfp_Gr_250AhPrismatic, ADR 0023) computed "
                "from the simulated SoC and cell-temperature profile; dispatch keeps nominal BOL "
                "without DC augmentation."
            ),
            "recharge": (
                "A day 'cannot recharge' when PV alone, limited by the BESS charge power and "
                "charging efficiency, cannot supply the usable energy (VALIDATION §2.2)."
            ),
        },
        "illustrative_parameters": illustrative,
        "columns": list(DAY_COLUMNS),
        "kpis": kpis,
    }
    return AnnualOutput(
        year_id=DEFAULT_YEAR_ID,
        days=days,
        manifest=manifest,
        degradation_10y=deg_dicts,
    )


def write_annual_artifact(output: AnnualOutput, *, out_dir: Path = DEFAULT_RUNS_DIR) -> Path:
    """Write ``<out_dir>/year.json``: manifest plus columnar daily table (small, for the web)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / f"{output.year_id}.json"
    payload = {
        "manifest": output.manifest,
        "dates": list(output.days.index),
        "days": {c: [round(float(v), 3) for v in output.days[c]] for c in DAY_COLUMNS},
        "degradation_10y": output.degradation_10y,
    }
    path.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    return path


def prepare_annual_inputs(
    *,
    cache_dir: Path,
    start: date = DEFAULT_YEAR_START,
    end: date = DEFAULT_YEAR_END,
    weather_csv: Path = DEFAULT_WEATHER_CSV,
    market_csv: Path = DEFAULT_MARKET_CSV,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
) -> tuple[Path, Path]:
    """Download (or read from the gitignored cache) the year's weather and prices and write the
    committed CSV files in the layouts of ``data/weather/`` and ``data/market/``."""
    from vega.data.omie import fetch_omie_range
    from vega.data.weather import fetch_open_meteo_hourly

    reg = load_registry(registry_dir, adr_dir)
    weather, elevation_m = fetch_open_meteo_hourly(
        latitude_deg=_num(reg, "site.latitude_deg"),
        longitude_deg=_num(reg, "site.longitude_deg"),
        start_date=start,
        end_date=end,
        cache_dir=cache_dir,
    )
    t0, _ = local_day_bounds_utc(start)
    _, t1 = local_day_bounds_utc(end)
    weather = weather[(weather.index >= t0) & (weather.index < t1)].copy()
    weather["elevation_m"] = elevation_m
    weather.index = weather.index.strftime("%Y-%m-%dT%H:%M:%SZ")
    weather.index.name = "interval_start_utc"
    weather_csv.parent.mkdir(parents=True, exist_ok=True)
    weather.to_csv(weather_csv, lineterminator="\n")

    prices = fetch_omie_range(start, end, cache_dir=cache_dir)
    prices.index = prices.index.strftime("%Y-%m-%dT%H:%M:%SZ")
    prices.index.name = "timestamp_utc"
    prices.to_csv(market_csv, lineterminator="\n")
    return weather_csv, market_csv
