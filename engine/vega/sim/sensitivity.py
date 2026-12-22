"""Precomputed BESS sizing sensitivity matrix over the simulated year (ADR 0039).

Computes gross added market revenue, equivalent full cycles, avoided curtailment, and optional
10-year BLAST-Lite LFP degradation across a grid of BESS power ratings and durations at fixed PV
capacity, POI access limit, and OMIE day-ahead prices.

References:
    [omie-marginal] precios marginales del mercado diario (OMIE)
    [open-meteo] meteorología observada (archivo ERA5 / IFS)
    [hersbach2020] ERA5, base de la meteorología histórica de Open-Meteo
    [pvlib-0.16.1] simulación fotovoltaica
    [scipy-1.16] optimizador MILP HiGHS
    [huangfu2018] algoritmo simplex dual HiGHS
    [blast-lite] modelo Lfp_Gr_250AhPrismatic
    [gasper2023] datos de envejecimiento LFP
    [safari2011] potencial del ánodo Ua(SoC)
"""

from __future__ import annotations

import json
import math
from collections.abc import Sequence
from dataclasses import replace
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pandas as pd
from pydantic import BaseModel, ConfigDict, Field, model_validator

from vega import __version__
from vega.bess import (
    BessModel,
    LfpDegradationParams,
    equivalent_full_cycles,
    simulate_degradation_multiyear,
)
from vega.data.live_weather import local_day_bounds_utc
from vega.market import ArbitrageConfig, optimize_arbitrage
from vega.pv import simulate_pv
from vega.registry.check import (
    DEFAULT_ADR_DIR,
    DEFAULT_REGISTRY_DIR,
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
DEFAULT_POWER_RATIOS: tuple[float, ...] = (0.25, 0.5, 0.8, 1.0)  # literal-ok: ADR 0039 P/POI grid
DEFAULT_DURATIONS_H: tuple[float, ...] = (1.0, 2.0, 4.0, 6.0)  # literal-ok: ADR 0039 duration grid
#: Cycling-cost sweep (A6) as multiples of ``market.bess_cycle_cost_eur_per_mwh``.
CYCLE_COST_MULTS = (0.0, 0.5, 1.0, 1.5, 2.0, 3.0, 5.0)  # literal-ok: A6 sweep multipliers
DEFAULT_CYCLE_COST_MULTIPLIERS: tuple[float, ...] = CYCLE_COST_MULTS


class PvOnlyBaseline(BaseModel):
    """Counterfactual PV-only totals over the same horizon and POI limit."""

    model_config = ConfigDict(extra="forbid")

    revenue_eur: float
    curtailed_gwh: float = Field(ge=0.0)
    exported_gwh: float = Field(ge=0.0)
    available_gwh: float = Field(ge=0.0)


class SensitivityCell(BaseModel):
    """Annual simulation metrics for one ``(p_bess_mw, duration_h)`` BESS configuration."""

    model_config = ConfigDict(extra="forbid")

    p_bess_mw: float = Field(gt=0.0)
    duration_h: float = Field(gt=0.0)
    e_nom_mwh: float = Field(gt=0.0)
    usable_energy_mwh: float = Field(gt=0.0)
    ratio_to_access: float = Field(gt=0.0)
    is_reference: bool
    revenue_eur: float
    added_revenue_eur: float
    cycle_cost_eur: float = Field(ge=0.0)
    net_after_cycle_eur: float
    added_revenue_per_mw_eur_yr: float
    added_revenue_per_mwh_eur_yr: float
    bess_discharged_gwh: float = Field(ge=0.0)
    bess_equivalent_cycles: float = Field(ge=0.0)
    pv_curtailed_gwh: float = Field(ge=0.0)
    curtailment_avoided_gwh: float
    poi_export_gwh: float
    bess_aux_gwh: float = Field(ge=0.0)
    soh_year_10_pct: float | None = None
    cumulative_efc_year_10: float | None = None
    projected_added_revenue_10yr_eur: float | None = None

    @model_validator(mode="after")
    def _validate_consistency(self) -> SensitivityCell:
        for field_name in type(self).model_fields:
            val = getattr(self, field_name)
            if isinstance(val, float) and not math.isfinite(val):
                raise ValueError(f"{field_name} must be finite, got {val!r}")
        if abs(self.e_nom_mwh - self.p_bess_mw * self.duration_h) > 1e-6:
            raise ValueError("e_nom_mwh must equal p_bess_mw * duration_h")
        if self.soh_year_10_pct is not None and not (0.0 < self.soh_year_10_pct <= 100.0):
            raise ValueError(f"soh_year_10_pct out of (0, 100]: {self.soh_year_10_pct}")
        return self


class SensitivityManifest(BaseModel):
    """Metadata, fixed boundary scope and licensed sources of the sensitivity matrix."""

    model_config = ConfigDict(extra="forbid")

    schema_version: str = "1.0.0"
    artifact_id: str = "bess-sensitivity"
    period_start_local: str
    period_end_local: str
    timezone: str = "Europe/Madrid"
    engine_version: str
    registry_hash: str
    fictional_plant_disclaimer: str
    model_scope: str
    fixed_parameters: dict[str, float]
    sources: dict[str, dict[str, str]]


class CycleCostPoint(BaseModel):
    """Reference battery dispatched with another cycling cost in the MILP objective (A6)."""

    model_config = ConfigDict(extra="forbid")

    cycle_cost_eur_per_mwh: float = Field(ge=0.0)
    is_reference: bool
    added_revenue_eur: float
    bess_equivalent_cycles: float = Field(ge=0.0)
    soh_year_10_pct: float | None = None
    projected_added_revenue_10yr_eur: float | None = None


class SensitivityArtifact(BaseModel):
    """Complete precomputed BESS sizing sensitivity artifact."""

    model_config = ConfigDict(extra="forbid")

    manifest: SensitivityManifest
    pv_only_baseline: PvOnlyBaseline
    powers_mw: list[float]
    durations_h: list[float]
    cells: list[SensitivityCell]
    cycle_cost_sweep: list[CycleCostPoint] = Field(default_factory=list)


def _num(reg: Registry, key: str) -> float:
    val = reg.parameters[key].value
    if not isinstance(val, int | float) or isinstance(val, bool):
        raise TypeError(f"Registry parameter {key!r} must be numeric")
    return float(val)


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


def _simulate_cell(
    *,
    day_grids: list[tuple[pd.DatetimeIndex, pd.DatetimeIndex]],
    pv_ac: pd.Series,
    temp_air: pd.Series,
    price: pd.Series,
    p_bess_mw: float,
    duration_h: float,
    s_nom_ratio: float,
    base_cfg: ArbitrageConfig,
    reg: Registry,
    pv_only_rev: float,
    pv_only_curt_mwh: float,
    with_degradation: bool,
) -> SensitivityCell:
    e_nom_mwh = p_bess_mw * duration_h
    soc_min = _num(reg, "bess.soc_min_pct")
    soc_max = _num(reg, "bess.soc_max_pct")
    init_soc = _num(reg, "market.initial_soc_pct")
    rte_pct = _num(reg, "bess.rte_ac_pct")
    dt_h = base_cfg.dt_h

    cfg = replace(
        base_cfg,
        p_bess_max_mw=p_bess_mw,
        e_nom_mwh=e_nom_mwh,
        e_min_mwh=e_nom_mwh * soc_min / 100.0,
        e_max_mwh=e_nom_mwh * soc_max / 100.0,
        e_init_mwh=e_nom_mwh * init_soc / 100.0,
    )
    bess_model = BessModel(
        p_nom_mw=p_bess_mw,
        e_nom_mwh=e_nom_mwh,
        soc_min_pct=soc_min,
        soc_max_pct=soc_max,
        rte_ac_pct=rte_pct,
        aux_standby_pct=_num(reg, "bess.aux_standby_pct"),
        aux_active_pct=_num(reg, "bess.aux_active_pct"),
        temp_nom_c=_num(reg, "bess.cell_temp_nominal_c"),
        temp_alarm_c=_num(reg, "bess.cell_temp_alarm_c"),
        s_nom_mva=p_bess_mw * s_nom_ratio,
        thermal_tau_h=_num(reg, "bess.thermal_time_constant_h"),
        thermal_rise_full_load_c=_num(reg, "bess.thermal_rise_full_load_c"),
        thermal_load_exponent=_num(reg, "bess.thermal_load_exponent_ratio"),
        thermal_ambient_coupling=_num(reg, "bess.thermal_ambient_coupling_ratio"),
    )
    state = bess_model.initial_state(soc_pct=init_soc)

    tot_rev = 0.0
    tot_cycle_cost = 0.0
    tot_dis_mwh = 0.0
    tot_curt_mwh = 0.0
    tot_export_mwh = 0.0
    tot_aux_mwh = 0.0
    soc_chunks: list[np.ndarray] = []
    temp_chunks: list[np.ndarray] = []

    for g_day, g_hor in day_grids:
        avail_win = pv_ac.reindex(g_hor).to_numpy(dtype=float)
        prices_win = price.reindex(g_hor).to_numpy(dtype=float)
        temp_d = temp_air.reindex(g_day).to_numpy(dtype=float)
        res = optimize_arbitrage(
            prices_eur_per_mwh=prices_win,
            pv_available_ac_mw=avail_win,
            cfg=replace(cfg, e_init_mwh=state.energy_mwh, e_final_min_mwh=cfg.e_min_mwh),
        )
        if not res.optimal:
            raise RuntimeError(f"MILP failed for P={p_bess_mw} MW, D={duration_h} h: {res.message}")

        n = len(g_day)
        avail = avail_win[:n]
        pr = prices_win[:n]
        p_pv_d = res.p_pv_mw[:n]
        p_cmd = res.p_bess_mw[:n]
        p_bess_act = np.zeros(n, dtype=float)
        p_aux_d = np.zeros(n, dtype=float)
        soc_d = np.zeros(n, dtype=float)
        tc_d = np.zeros(n, dtype=float)
        for k in range(n):
            st = bess_model.step(
                state,
                p_cmd_mw=float(p_cmd[k]),
                dt_h=dt_h,
                temp_air_c=float(temp_d[k]),
            )
            state = st.next_state
            p_bess_act[k] = st.p_bess_mw
            p_aux_d[k] = st.p_aux_mw
            soc_d[k] = state.soc_pct
            tc_d[k] = state.temp_cell_c

        p_dis = np.maximum(0.0, p_bess_act)
        p_net = p_pv_d + p_bess_act - p_aux_d
        tot_rev += float(np.sum(pr * p_net) * dt_h)
        tot_cycle_cost += float(np.sum(p_dis * cfg.cycle_cost_eur_per_mwh) * dt_h)
        tot_dis_mwh += float(np.sum(p_dis) * dt_h)
        tot_curt_mwh += float(np.sum(avail - p_pv_d) * dt_h)
        tot_export_mwh += float(np.sum(p_net) * dt_h)
        tot_aux_mwh += float(np.sum(p_aux_d) * dt_h)
        if with_degradation:
            soc_chunks.append(soc_d)
            temp_chunks.append(tc_d)

    usable_mwh = cfg.usable_energy_mwh
    efc = equivalent_full_cycles(tot_dis_mwh, usable_mwh)
    added_rev = tot_rev - pv_only_rev

    soh_y10: float | None = None
    cum_efc_y10: float | None = None
    added_10y: float | None = None
    if with_degradation:
        deg_params = LfpDegradationParams.from_registry(reg)
        pts = simulate_degradation_multiyear(
            soc_pct_series=np.concatenate(soc_chunks),
            temp_cell_c_series=np.concatenate(temp_chunks),
            dt_h=dt_h,
            params=deg_params,
            e_nom_mwh=e_nom_mwh,
            soc_min_pct=soc_min,
            soc_max_pct=soc_max,
            annual_shifted_mwh_y1=tot_dis_mwh,
            annual_added_revenue_y1_eur=added_rev,
        )
        soh_y10 = round(pts[-1].soh_pct, 2)
        cum_efc_y10 = round(pts[-1].cumulative_efc, 1)
        added_10y = round(sum(pt.projected_added_revenue_eur for pt in pts[1:]), 2)

    ref_p = _num(reg, "bess.power_mw")
    ref_e = _num(reg, "bess.energy_mwh")
    is_ref = abs(p_bess_mw - ref_p) < 1e-6 and abs(e_nom_mwh - ref_e) < 1e-6

    return SensitivityCell(
        p_bess_mw=round(p_bess_mw, 3),
        duration_h=round(duration_h, 3),
        e_nom_mwh=round(e_nom_mwh, 3),
        usable_energy_mwh=round(usable_mwh, 3),
        ratio_to_access=round(p_bess_mw / base_cfg.p_access_mw, 4),
        is_reference=is_ref,
        revenue_eur=round(tot_rev, 2),
        added_revenue_eur=round(added_rev, 2),
        cycle_cost_eur=round(tot_cycle_cost, 2),
        net_after_cycle_eur=round(tot_rev - tot_cycle_cost, 2),
        added_revenue_per_mw_eur_yr=round(added_rev / p_bess_mw, 2),
        added_revenue_per_mwh_eur_yr=round(added_rev / e_nom_mwh, 2),
        bess_discharged_gwh=round(tot_dis_mwh / 1000.0, 3),
        bess_equivalent_cycles=round(efc, 1),
        pv_curtailed_gwh=round(tot_curt_mwh / 1000.0, 3),
        curtailment_avoided_gwh=round((pv_only_curt_mwh - tot_curt_mwh) / 1000.0, 3),
        poi_export_gwh=round(tot_export_mwh / 1000.0, 3),
        bess_aux_gwh=round(tot_aux_mwh / 1000.0, 3),
        soh_year_10_pct=soh_y10,
        cumulative_efc_year_10=cum_efc_y10,
        projected_added_revenue_10yr_eur=added_10y,
    )


def run_bess_sensitivity(
    *,
    powers_mw: Sequence[float] | None = None,
    durations_h: Sequence[float] = DEFAULT_DURATIONS_H,
    with_degradation: bool = True,
    cycle_cost_multipliers: Sequence[float] = (),
    weather_csv: Path = DEFAULT_WEATHER_CSV,
    market_csv: Path = DEFAULT_MARKET_CSV,
    start: date | None = None,
    end: date | None = None,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
) -> SensitivityArtifact:
    """Evaluate a precomputed matrix of BESS power and duration ratings over real year data."""
    reg = load_registry(registry_dir, adr_dir)
    if not reg.ok:
        raise RuntimeError("Parameter registry invalid; run `vega registry check`")

    base_cfg = ArbitrageConfig.from_registry(reg)
    resolved_powers = (
        [round(r * base_cfg.p_access_mw, 3) for r in DEFAULT_POWER_RATIOS]
        if powers_mw is None
        else [float(p) for p in powers_mw]
    )
    resolved_durations = [float(d) for d in durations_h]
    if not resolved_powers or any(p <= 0.0 for p in resolved_powers):
        raise ValueError("All BESS power levels must be positive")
    if not resolved_durations or any(d <= 0.0 for d in resolved_durations):
        raise ValueError("All BESS durations must be positive")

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

    freq = f"{round(base_cfg.dt_h * 60)}min"
    day_grids: list[tuple[pd.DatetimeIndex, pd.DatetimeIndex]] = []
    cur = resolved_start
    while cur <= resolved_end:
        t0, t1 = local_day_bounds_utc(cur)
        g_day = pd.date_range(t0, t1, freq=freq, inclusive="left")
        if cur < resolved_end:
            _, t2 = local_day_bounds_utc(cur + timedelta(days=1))
            g_hor = pd.date_range(t0, t2, freq=freq, inclusive="left")
        else:
            g_hor = g_day
        if pv_ac.reindex(g_hor).isna().any() or price.reindex(g_hor).isna().any():
            raise ValueError(f"{cur}: weather or prices do not cover the rolling horizon")
        if temp_air.reindex(g_day).isna().any():
            raise ValueError(f"{cur}: ambient temperature missing for local day")
        day_grids.append((g_day, g_hor))
        cur += timedelta(days=1)

    pv_only_rev = 0.0
    pv_only_curt_mwh = 0.0
    pv_only_exp_mwh = 0.0
    pv_avail_total_mwh = 0.0
    for g_day, _ in day_grids:
        av = pv_ac.reindex(g_day).to_numpy(dtype=float)
        pr = price.reindex(g_day).to_numpy(dtype=float)
        p_cf = pv_only_export_mw(pr, av, base_cfg.p_access_mw)
        pv_only_rev += float(np.sum(pr * p_cf) * base_cfg.dt_h)
        pv_avail_total_mwh += float(np.sum(av) * base_cfg.dt_h)
        pv_only_exp_mwh += float(np.sum(p_cf) * base_cfg.dt_h)
        pv_only_curt_mwh += float(np.sum(av - p_cf) * base_cfg.dt_h)

    s_nom_total_mva = _num(reg, "bess.block_count") * _num(reg, "bess.block_skid_rating_mva")
    s_nom_ratio = s_nom_total_mva / _num(reg, "bess.power_mw")

    cells = [
        _simulate_cell(
            day_grids=day_grids,
            pv_ac=pv_ac,
            temp_air=temp_air,
            price=price,
            p_bess_mw=p_mw,
            duration_h=dur_h,
            s_nom_ratio=s_nom_ratio,
            base_cfg=base_cfg,
            reg=reg,
            pv_only_rev=pv_only_rev,
            pv_only_curt_mwh=pv_only_curt_mwh,
            with_degradation=with_degradation,
        )
        for p_mw in resolved_powers
        for dur_h in resolved_durations
    ]

    # A6: the reference battery with other cycling costs. The cost only shapes the dispatch; the
    # revenue reported is gross, as in the matrix, so the curves show how wear trades for income.
    ref_p = _num(reg, "bess.power_mw")
    ref_d = _num(reg, "bess.energy_mwh") / ref_p
    sweep: list[CycleCostPoint] = []
    for mult in cycle_cost_multipliers:
        cost = round(base_cfg.cycle_cost_eur_per_mwh * float(mult), 3)
        cell = _simulate_cell(
            day_grids=day_grids,
            pv_ac=pv_ac,
            temp_air=temp_air,
            price=price,
            p_bess_mw=ref_p,
            duration_h=ref_d,
            s_nom_ratio=s_nom_ratio,
            base_cfg=replace(base_cfg, cycle_cost_eur_per_mwh=cost),
            reg=reg,
            pv_only_rev=pv_only_rev,
            pv_only_curt_mwh=pv_only_curt_mwh,
            with_degradation=with_degradation,
        )
        sweep.append(
            CycleCostPoint(
                cycle_cost_eur_per_mwh=cost,
                is_reference=abs(cost - base_cfg.cycle_cost_eur_per_mwh) < 1e-9,
                added_revenue_eur=cell.added_revenue_eur,
                bess_equivalent_cycles=cell.bess_equivalent_cycles,
                soh_year_10_pct=cell.soh_year_10_pct,
                projected_added_revenue_10yr_eur=cell.projected_added_revenue_10yr_eur,
            )
        )

    manifest = SensitivityManifest(
        period_start_local=resolved_start.isoformat(),
        period_end_local=resolved_end.isoformat(),
        engine_version=__version__,
        registry_hash=reg.registry_hash,
        fictional_plant_disclaimer=FICTIONAL_PLANT_DISCLAIMER,
        model_scope=(
            "Precomputed BESS power x duration sensitivity over pvlib PV yield, 48 h rolling MILP "
            "arbitrage, BessModel and 10-year BLAST-Lite LFP degradation (ADR 0039). Gross "
            "operational added revenue excludes CAPEX, O&M and AC collector losses."
        ),
        fixed_parameters={
            "pv_dc_power_mwp": round(_num(reg, "pv.dc_power_mwp"), 3),
            "pv_ac_power_mw": round(_num(reg, "pv.ac_power_mw"), 3),
            "poi_access_mw": round(base_cfg.p_access_mw, 3),
            "cycle_cost_eur_per_mwh": round(base_cfg.cycle_cost_eur_per_mwh, 3),
            "rte_ac_pct": round(_num(reg, "bess.rte_ac_pct"), 2),
            "soc_min_pct": round(_num(reg, "bess.soc_min_pct"), 2),
            "soc_max_pct": round(_num(reg, "bess.soc_max_pct"), 2),
        },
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
    baseline = PvOnlyBaseline(
        revenue_eur=round(pv_only_rev, 2),
        curtailed_gwh=round(pv_only_curt_mwh / 1000.0, 3),
        exported_gwh=round(pv_only_exp_mwh / 1000.0, 3),
        available_gwh=round(pv_avail_total_mwh / 1000.0, 3),
    )
    return SensitivityArtifact(
        manifest=manifest,
        pv_only_baseline=baseline,
        powers_mw=resolved_powers,
        durations_h=resolved_durations,
        cells=cells,
        cycle_cost_sweep=sweep,
    )


def write_sensitivity_artifact(artifact: SensitivityArtifact, *, out_dir: Path) -> Path:
    """Serialize artifact to ``out_dir / 'bess_sensitivity.json'`` (ADR 0039).

    Since ADR 0039 was accepted it is published next to ``year.json`` in ``apps/web/public/runs``.
    """
    resolved_out = out_dir.resolve()

    resolved_out.mkdir(parents=True, exist_ok=True)
    out_path = resolved_out / "bess_sensitivity.json"
    out_path.write_text(
        json.dumps(artifact.model_dump(mode="json"), ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    SensitivityArtifact.model_validate_json(out_path.read_text(encoding="utf-8"))
    return out_path
