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

import math
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
from pydantic import BaseModel, ConfigDict, Field, model_validator

from vega import __version__
from vega.artifacts import write_json
from vega.bess import BessModel
from vega.defaults import (
    DEFAULT_ADR_DIR,
    DEFAULT_MARKET_CSV,
    DEFAULT_REGISTRY_DIR,
    DEFAULT_WEATHER_CSV,
)
from vega.market import ArbitrageConfig, pv_only_export_mw
from vega.registry.check import load_registry
from vega.sim.annual import period_windows
from vega.sim.rolling import dispatch_rolling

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

    cfg = ArbitrageConfig.from_registry(reg)
    bess_model = BessModel.from_registry(reg)
    windows = period_windows(
        weather_csv=weather_csv, market_csv=market_csv, start=start, end=end, cfg=cfg, reg=reg
    )
    days = list(
        dispatch_rolling(
            windows,
            cfg=cfg,
            bess_model=bess_model,
            initial_state=bess_model.initial_state(soc_pct=reg.number("market.initial_soc_pct")),
        )
    )

    annual, monthly = compute_capture_metrics(
        timestamps_utc=days[0].quarters.append([d.quarters for d in days[1:]]),
        prices_eur_per_mwh=np.concatenate([d.prices_eur_per_mwh for d in days]),
        pv_available_ac_mw=np.concatenate([d.pv_available_mw for d in days]),
        hybrid_poi_net_mw=np.concatenate([d.p_net_mw for d in days]),
        p_access_mw=cfg.p_access_mw,
        dt_h=cfg.dt_h,
    )
    manifest = CaptureManifest(
        period_start_local=windows[0].day.isoformat(),
        period_end_local=windows[-1].day.isoformat(),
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
    """Serialize artifact to ``out_dir / 'capture_prices.json'`` (ADR 0038).

    Since ADR 0038 was accepted the artifact is published next to ``year.json`` in
    ``apps/web/public/runs/``; any other directory is allowed for local inspection.
    """
    return write_json(
        out_dir.resolve() / "capture_prices.json",
        artifact.model_dump(mode="json"),
        contract=CapturePricesArtifact,
    )
