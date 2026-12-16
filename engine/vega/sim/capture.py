"""Capture price and solar cannibalization metrics over a simulated year (ADR 0038).

Computes energy-weighted captured prices and capture ratios per calendar month and over the full
period in ``Europe/Madrid`` local time, comparing:

- arithmetic market baseload price (``baseload_eur_per_mwh``);
- deliverable PV capture price up to POI access without economic curtailment
  (``pv_deliverable_captured_eur_per_mwh``);
- PV-only exported capture price (economic curtailment at ``price <= 0``,
  ``pv_only_exported_captured_eur_per_mwh``);
- net hybrid POI capture price after BESS charging, discharging and auxiliaries
  (``hybrid_net_captured_eur_per_mwh``).

References:
    [omie-marginal] precios marginales del mercado diario (OMIE)
    [open-meteo] meteorología observada (archivo ERA5 / IFS)
    [hersbach2020] ERA5, base de la meteorología histórica de Open-Meteo
    [pvlib-0.16.1] simulación fotovoltaica
    [scipy-1.16] optimizador MILP HiGHS
    [huangfu2018] algoritmo simplex dual HiGHS
"""

from __future__ import annotations

import json
import math
from dataclasses import replace
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
from pydantic import BaseModel, ConfigDict, Field, model_validator

from vega import __version__
from vega.bess import BessModel
from vega.data.live_weather import local_day_bounds_utc
from vega.market import ArbitrageConfig, optimize_arbitrage
from vega.pv import simulate_pv
from vega.registry.check import (
    DEFAULT_ADR_DIR,
    DEFAULT_REGISTRY_DIR,
    REPO_ROOT,
    Registry,
    load_registry,
)
from vega.sim.annual import (
    DEFAULT_MARKET_CSV,
    DEFAULT_WEATHER_CSV,
    DEFAULT_YEAR_END,
    DEFAULT_YEAR_START,
    pv_only_export_mw,
)

FICTIONAL_PLANT_DISCLAIMER = (
    "Planta ficticia: física, mercado y meteorología reales; la planta no existe."
)


class CapturePeriodMetrics(BaseModel):
    """Capture-price and cannibalization KPIs for one month (``YYYY-MM``) or ``annual``."""

    model_config = ConfigDict(extra="forbid")

    period: str
    quarters: int = Field(ge=1)
    quarters_le_zero: int = Field(ge=0)
    quarters_lt_zero: int = Field(ge=0)
    baseload_eur_per_mwh: float
    pv_ac_available_mwh: float = Field(ge=0.0)
    pv_deliverable_mwh: float = Field(ge=0.0)
    pv_poi_clipped_mwh: float = Field(ge=0.0)
    pv_only_exported_mwh: float = Field(ge=0.0)
    hybrid_poi_net_mwh: float
    pv_deliverable_captured_eur_per_mwh: float
    pv_only_exported_captured_eur_per_mwh: float
    hybrid_net_captured_eur_per_mwh: float
    pv_capture_ratio_pct: float | None = None
    pv_only_capture_ratio_pct: float | None = None
    hybrid_capture_ratio_pct: float | None = None
    cannibalization_discount_eur_per_mwh: float
    capture_gain_vs_pv_only_eur_per_mwh: float
    capture_gain_vs_pv_deliverable_eur_per_mwh: float
    pv_only_revenue_eur: float
    hybrid_revenue_eur: float
    bess_added_revenue_eur: float

    @model_validator(mode="after")
    def _validate_consistency(self) -> CapturePeriodMetrics:
        if self.quarters_lt_zero > self.quarters_le_zero:
            raise ValueError("quarters_lt_zero cannot exceed quarters_le_zero")
        if self.quarters_le_zero > self.quarters:
            raise ValueError("quarters_le_zero cannot exceed total quarters")
        for field_name in type(self).model_fields:
            val = getattr(self, field_name)
            if isinstance(val, float) and not math.isfinite(val):
                raise ValueError(f"{field_name} must be finite, got {val!r}")
        return self


class CaptureManifest(BaseModel):
    """Metadata, scope and licensed sources of the capture-prices artifact."""

    model_config = ConfigDict(extra="forbid")

    schema_version: str = "1.0.0"
    artifact_id: str = "capture-prices"
    period_start_local: str
    period_end_local: str
    timezone: str = "Europe/Madrid"
    engine_version: str
    registry_hash: str
    fictional_plant_disclaimer: str
    model_scope: str
    sources: dict[str, dict[str, str]]


class CapturePricesArtifact(BaseModel):
    """Complete capture-price and cannibalization output artifact."""

    model_config = ConfigDict(extra="forbid")

    manifest: CaptureManifest
    annual: CapturePeriodMetrics
    monthly: list[CapturePeriodMetrics]


def _num(reg: Registry, key: str) -> float:
    val = reg.parameters[key].value
    if not isinstance(val, int | float) or isinstance(val, bool):
        raise TypeError(f"Registry parameter {key!r} must be numeric")
    return float(val)


def _summarize_period(
    *,
    period: str,
    prices: np.ndarray,
    pv_avail_mw: np.ndarray,
    pv_cf_mw: np.ndarray,
    hybrid_net_mw: np.ndarray,
    p_access_mw: float,
    dt_h: float,
) -> CapturePeriodMetrics:
    pv_deliv_mw = np.minimum(np.maximum(0.0, pv_avail_mw), p_access_mw)
    baseload = float(np.mean(prices))
    pv_avail_mwh = float(np.sum(pv_avail_mw) * dt_h)
    pv_deliv_mwh = float(np.sum(pv_deliv_mw) * dt_h)
    pv_clipped_mwh = max(0.0, pv_avail_mwh - pv_deliv_mwh)
    pv_cf_mwh = float(np.sum(pv_cf_mw) * dt_h)
    hyb_net_mwh = float(np.sum(hybrid_net_mw) * dt_h)

    pv_deliv_rev = float(np.sum(prices * pv_deliv_mw) * dt_h)
    pv_cf_rev = float(np.sum(prices * pv_cf_mw) * dt_h)
    hyb_rev = float(np.sum(prices * hybrid_net_mw) * dt_h)

    cap_pv_deliv = pv_deliv_rev / pv_deliv_mwh if pv_deliv_mwh > 0.0 else 0.0
    cap_pv_cf = pv_cf_rev / pv_cf_mwh if pv_cf_mwh > 0.0 else 0.0
    cap_hyb = hyb_rev / hyb_net_mwh if hyb_net_mwh > 0.0 else 0.0

    ratio_pv = round(100.0 * cap_pv_deliv / baseload, 2) if abs(baseload) > 1e-9 else None
    ratio_pv_only = round(100.0 * cap_pv_cf / baseload, 2) if abs(baseload) > 1e-9 else None
    ratio_hyb = round(100.0 * cap_hyb / baseload, 2) if abs(baseload) > 1e-9 else None

    return CapturePeriodMetrics(
        period=period,
        quarters=len(prices),
        quarters_le_zero=int(np.sum(prices <= 0.0)),
        quarters_lt_zero=int(np.sum(prices < 0.0)),
        baseload_eur_per_mwh=round(baseload, 2),
        pv_ac_available_mwh=round(pv_avail_mwh, 3),
        pv_deliverable_mwh=round(pv_deliv_mwh, 3),
        pv_poi_clipped_mwh=round(pv_clipped_mwh, 3),
        pv_only_exported_mwh=round(pv_cf_mwh, 3),
        hybrid_poi_net_mwh=round(hyb_net_mwh, 3),
        pv_deliverable_captured_eur_per_mwh=round(cap_pv_deliv, 2),
        pv_only_exported_captured_eur_per_mwh=round(cap_pv_cf, 2),
        hybrid_net_captured_eur_per_mwh=round(cap_hyb, 2),
        pv_capture_ratio_pct=ratio_pv,
        pv_only_capture_ratio_pct=ratio_pv_only,
        hybrid_capture_ratio_pct=ratio_hyb,
        cannibalization_discount_eur_per_mwh=round(baseload - cap_pv_deliv, 2),
        capture_gain_vs_pv_only_eur_per_mwh=round(cap_hyb - cap_pv_cf, 2),
        capture_gain_vs_pv_deliverable_eur_per_mwh=round(cap_hyb - cap_pv_deliv, 2),
        pv_only_revenue_eur=round(pv_cf_rev, 2),
        hybrid_revenue_eur=round(hyb_rev, 2),
        bess_added_revenue_eur=round(hyb_rev - pv_cf_rev, 2),
    )


def compute_capture_metrics(
    *,
    timestamps_utc: pd.DatetimeIndex,
    prices_eur_per_mwh: np.ndarray,
    pv_available_ac_mw: np.ndarray,
    hybrid_poi_net_mw: np.ndarray,
    p_access_mw: float,
    dt_h: float,
    tz: str = "Europe/Madrid",
) -> tuple[CapturePeriodMetrics, list[CapturePeriodMetrics]]:
    """Compute annual and calendar-month capture-price metrics from quarter-hourly arrays."""
    prices = np.asarray(prices_eur_per_mwh, dtype=float)
    pv_avail = np.asarray(pv_available_ac_mw, dtype=float)
    hyb_net = np.asarray(hybrid_poi_net_mw, dtype=float)
    if not (len(timestamps_utc) == len(prices) == len(pv_avail) == len(hyb_net)):
        raise ValueError("All time series inputs must have equal length")
    if len(prices) == 0:
        raise ValueError("Cannot compute capture metrics on empty series")
    if p_access_mw <= 0.0:
        raise ValueError(f"p_access_mw must be positive, got {p_access_mw}")

    pv_cf = pv_only_export_mw(prices, pv_avail, p_access_mw)
    months = timestamps_utc.tz_convert(tz).strftime("%Y-%m")
    annual = _summarize_period(
        period="annual",
        prices=prices,
        pv_avail_mw=pv_avail,
        pv_cf_mw=pv_cf,
        hybrid_net_mw=hyb_net,
        p_access_mw=p_access_mw,
        dt_h=dt_h,
    )
    monthly: list[CapturePeriodMetrics] = []
    for month in sorted(set(months)):
        mask = np.asarray(months == month, dtype=bool)
        monthly.append(
            _summarize_period(
                period=str(month),
                prices=prices[mask],
                pv_avail_mw=pv_avail[mask],
                pv_cf_mw=pv_cf[mask],
                hybrid_net_mw=hyb_net[mask],
                p_access_mw=p_access_mw,
                dt_h=dt_h,
            )
        )
    return annual, monthly


def _infer_date_bounds(
    pv_index: pd.DatetimeIndex, price_index: pd.DatetimeIndex
) -> tuple[date, date]:
    common = pv_index.intersection(price_index)
    if common.empty:
        raise ValueError("Weather PV grid and OMIE price index have no overlapping timestamps")
    local_days = sorted(set(common.tz_convert("Europe/Madrid").date))
    for d in local_days:
        t0, t1 = local_day_bounds_utc(d)
        grid = pd.date_range(t0, t1, freq="15min", inclusive="left")
        if grid.isin(common).all():
            start = d
            break
    else:
        raise ValueError("No complete local day found in overlapping timestamps")
    for d in reversed(local_days):
        t0, t1 = local_day_bounds_utc(d)
        grid = pd.date_range(t0, t1, freq="15min", inclusive="left")
        if grid.isin(common).all():
            end = d
            break
    else:
        end = start
    return start, end


def run_capture_analysis(
    *,
    weather_csv: Path = DEFAULT_WEATHER_CSV,
    market_csv: Path = DEFAULT_MARKET_CSV,
    start: date | None = None,
    end: date | None = None,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
) -> CapturePricesArtifact:
    """Run the 48 h rolling-horizon dispatch and compute annual/monthly capture metrics."""
    reg = load_registry(registry_dir, adr_dir)
    if not reg.ok:
        raise RuntimeError("Parameter registry invalid; run `vega registry check`")

    weather_h = pd.read_csv(weather_csv, index_col="interval_start_utc", parse_dates=True)
    if weather_h.index.tz is None:
        weather_h.index = weather_h.index.tz_localize("UTC")
    prices_df = pd.read_csv(market_csv, index_col="timestamp_utc", parse_dates=True)
    if prices_df.index.tz is None:
        prices_df.index = prices_df.index.tz_localize("UTC")

    pv_ts = simulate_pv(weather_h, reg).timeseries
    pv_ac = pv_ts["p_pv_ac_mw"]
    temp_air = pv_ts["temp_air_c"]
    price = prices_df["price_es_eur_per_mwh"]

    if start is None or end is None:
        if weather_csv == DEFAULT_WEATHER_CSV and market_csv == DEFAULT_MARKET_CSV:
            resolved_start = DEFAULT_YEAR_START if start is None else start
            resolved_end = DEFAULT_YEAR_END if end is None else end
        else:
            inferred_start, inferred_end = _infer_date_bounds(pv_ac.index, price.index)
            resolved_start = inferred_start if start is None else start
            resolved_end = inferred_end if end is None else end
    else:
        resolved_start, resolved_end = start, end

    if resolved_end < resolved_start:
        raise ValueError(f"end {resolved_end} < start {resolved_start}")

    cfg = ArbitrageConfig.from_registry(reg)
    bess_model = BessModel.from_registry(reg)
    bess_state = bess_model.initial_state(soc_pct=_num(reg, "market.initial_soc_pct"))
    dt_h = cfg.dt_h
    freq = f"{round(dt_h * 60)}min"

    ts_chunks: list[pd.DatetimeIndex] = []
    price_chunks: list[np.ndarray] = []
    avail_chunks: list[np.ndarray] = []
    net_chunks: list[np.ndarray] = []

    day = resolved_start
    while day <= resolved_end:
        t0, t1 = local_day_bounds_utc(day)
        grid_day = pd.date_range(t0, t1, freq=freq, inclusive="left")
        if day < resolved_end:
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
        res = optimize_arbitrage(
            prices_eur_per_mwh=prices_win,
            pv_available_ac_mw=avail_win,
            cfg=replace(cfg, e_init_mwh=bess_state.energy_mwh, e_final_min_mwh=cfg.e_min_mwh),
        )
        if not res.optimal:
            raise RuntimeError(f"{day}: arbitrage MILP not optimal ({res.message})")

        n_day = len(grid_day)
        avail = avail_win[:n_day]
        prices_d = prices_win[:n_day]
        p_pv_d = res.p_pv_mw[:n_day]
        p_cmd_d = res.p_bess_mw[:n_day]
        temp_d = temp_day.to_numpy(dtype=float)

        p_bess_act = np.zeros(n_day, dtype=float)
        p_aux_d = np.zeros(n_day, dtype=float)
        for k in range(n_day):
            step = bess_model.step(
                bess_state,
                p_cmd_mw=float(p_cmd_d[k]),
                dt_h=dt_h,
                temp_air_c=float(temp_d[k]),
            )
            bess_state = step.next_state
            p_bess_act[k] = step.p_bess_mw
            p_aux_d[k] = step.p_aux_mw

        p_net = p_pv_d + p_bess_act - p_aux_d
        ts_chunks.append(grid_day)
        price_chunks.append(prices_d)
        avail_chunks.append(avail)
        net_chunks.append(p_net)
        day += timedelta(days=1)

    all_ts = ts_chunks[0].append(ts_chunks[1:]) if len(ts_chunks) > 1 else ts_chunks[0]
    annual, monthly = compute_capture_metrics(
        timestamps_utc=all_ts,
        prices_eur_per_mwh=np.concatenate(price_chunks),
        pv_available_ac_mw=np.concatenate(avail_chunks),
        hybrid_poi_net_mw=np.concatenate(net_chunks),
        p_access_mw=cfg.p_access_mw,
        dt_h=dt_h,
    )
    manifest = CaptureManifest(
        period_start_local=resolved_start.isoformat(),
        period_end_local=resolved_end.isoformat(),
        engine_version=__version__,
        registry_hash=reg.registry_hash,
        fictional_plant_disclaimer=FICTIONAL_PLANT_DISCLAIMER,
        model_scope=(
            "Energy-level capture prices over pvlib PV yield and 48 h rolling-horizon MILP + "
            "BessModel (auxiliaries and thermal RC), matching ADR 0020 and ADR 0038."
        ),
        sources={
            "weather": {
                "provider": "Open-Meteo Historical Weather API (ERA5 / IFS, Copernicus C3S)",
                "attribution": "Weather data by Open-Meteo.com (https://open-meteo.com/)",
                "license": "CC BY 4.0",
            },
            "market": {
                "provider": "OMIE, mercado diario, precio marginal España (15 min)",
                "attribution": "Fuente: OMIE (https://www.omie.es/)",
                "license": "OMIE aviso legal: uso libre citando la fuente",
            },
        },
    )
    return CapturePricesArtifact(manifest=manifest, annual=annual, monthly=monthly)


def write_capture_artifact(artifact: CapturePricesArtifact, *, out_dir: Path) -> Path:
    """Serialize artifact to ``out_dir / 'capture_prices.json'`` outside web public."""
    web_public = (REPO_ROOT / "apps" / "web" / "public").resolve()
    resolved_out = out_dir.resolve()
    if resolved_out == web_public or web_public in resolved_out.parents:
        raise ValueError("Prototype artifacts must not be written inside apps/web/public/")

    resolved_out.mkdir(parents=True, exist_ok=True)
    out_path = resolved_out / "capture_prices.json"
    out_path.write_text(
        json.dumps(artifact.model_dump(mode="json"), ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    # Round-trip contract check.
    CapturePricesArtifact.model_validate_json(out_path.read_text(encoding="utf-8"))
    return out_path
