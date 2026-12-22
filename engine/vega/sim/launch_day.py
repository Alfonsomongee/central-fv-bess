"""End-to-end launch-day simulation (PV -> MILP -> PPC + BESS + pandapower -> Parquet) (T12).

Publishes a reproducible static run under ``apps/web/public/runs/`` (ROADMAP week 1,
VALIDATION §4) with full provenance (engine version, registry_hash, topology_hash,
data sources, illustrative parameter list, KPIs and chapter anchor timestamps).

References:
    [open-meteo] meteorología
    [hersbach2020] ERA5, base de la meteorología histórica de Open-Meteo
    [omie-marginal] precios del mercado diario
"""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from datetime import date
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd

from vega import __version__
from vega.bess import BessModel, equivalent_full_cycles
from vega.grid import build_plant_network
from vega.market import ArbitrageConfig, EmsRuleConfig, compare_ems_strategies, optimize_arbitrage
from vega.ppc import HybridPPC, solve_voltage_droop
from vega.pv import simulate_pv
from vega.registry.check import DEFAULT_ADR_DIR, DEFAULT_REGISTRY_DIR, REPO_ROOT, load_registry
from vega.registry.generated import Kind
from vega.topology import DEFAULT_TOPOLOGY_PATH, load_topology

MADRID_TZ = ZoneInfo("Europe/Madrid")
DEFAULT_LAUNCH_DAY = date(2026, 5, 26)
DEFAULT_RUNS_DIR = REPO_ROOT / "apps" / "web" / "public" / "runs"


@dataclass(frozen=True)
class LaunchDayOutput:
    """In-memory launch-day timeseries and publication manifest."""

    date_iso: str
    timeseries: pd.DataFrame
    manifest: dict[str, Any]


def run_launch_day(
    *,
    launch_day: date = DEFAULT_LAUNCH_DAY,
    weather_csv: Path | None = None,
    market_csv: Path | None = None,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
    topology_path: Path = DEFAULT_TOPOLOGY_PATH,
) -> LaunchDayOutput:
    """Execute the full deterministic Week-1 pipeline for the selected launch day."""
    date_iso = launch_day.isoformat()
    w_path = weather_csv or (REPO_ROOT / "data" / "weather" / f"open_meteo_merida_{date_iso}.csv")
    m_path = market_csv or (REPO_ROOT / "data" / "market" / f"omie_{date_iso}.csv")
    weather_h = pd.read_csv(w_path, index_col="interval_start_utc", parse_dates=True)
    prices_df = pd.read_csv(m_path, index_col="timestamp_utc", parse_dates=True)
    sources: dict[str, Any] = {
        "weather": {
            "file": w_path.relative_to(REPO_ROOT).as_posix(),
            "provider": "Open-Meteo Historical Weather API (ERA5 / Copernicus C3S)",
            "license": (
                "Data CC BY 4.0 with attribution; free API tier for non-commercial use "
                "(docs/LICENSING.md)"
            ),
        },
        "market": {
            "file": m_path.relative_to(REPO_ROOT).as_posix(),
            "provider": "OMIE (OMI-Polo Español, S.A.), marginalpdbc Spain 15-min",
            "license": "Public data, free use with attribution (omie.es/es/aviso-legal)",
        },
    }
    return simulate_day(
        date_iso=date_iso,
        weather_h=weather_h,
        prices_df=prices_df,
        sources=sources,
        registry_dir=registry_dir,
        adr_dir=adr_dir,
        topology_path=topology_path,
    )


def simulate_day(
    *,
    date_iso: str,
    weather_h: pd.DataFrame,
    prices_df: pd.DataFrame,
    sources: dict[str, Any],
    run_id: str | None = None,
    pv_forecast_ac_mw: np.ndarray | None = None,
    manifest_overrides: dict[str, Any] | None = None,
    assumption_overrides: dict[str, str] | None = None,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
    topology_path: Path = DEFAULT_TOPOLOGY_PATH,
) -> LaunchDayOutput:
    """Simulate one local day from hourly weather and 15-min OMIE prices already in memory.

    ``weather_h`` follows the CSV layout of ``data/weather/`` (hourly, indexed by
    ``interval_start_utc``); ``prices_df`` that of ``data/market/``. ``sources`` goes verbatim
    into the manifest; the overrides let real-day runs (ADR 0014) restate the provenance and
    the assumptions that only hold for the selected launch day.
    """
    reg = load_registry(registry_dir, adr_dir)
    if not reg.ok:
        raise ValueError(f"Invalid registry: {[str(i) for i in reg.issues]}")
    topo_res = load_topology(topology_path, registry=reg)
    if not topo_res.ok or topo_res.topology is None:
        raise ValueError(f"Invalid topology: {[str(i) for i in topo_res.issues]}")

    # 1. Physical PV simulation (pvlib, 15-min UTC).
    pv_res = simulate_pv(weather_h, reg)
    pv_ts = pv_res.timeseries
    prices_aligned = prices_df.reindex(pv_ts.index)
    if prices_aligned["price_es_eur_per_mwh"].isna().any():
        raise ValueError("OMIE price timestamps do not match PV simulation index")

    prices = prices_aligned["price_es_eur_per_mwh"].to_numpy(dtype=float)
    pv_ac_avail = pv_ts["p_pv_ac_mw"].to_numpy(dtype=float)
    temp_air = pv_ts["temp_air_c"].to_numpy(dtype=float)

    # 2. Optimal day-ahead arbitrage MILP (HiGHS via scipy.optimize.milp).
    arb_cfg = ArbitrageConfig.from_registry(reg)
    milp_res = optimize_arbitrage(
        prices_eur_per_mwh=prices,
        pv_available_ac_mw=pv_ac_avail,
        cfg=arb_cfg,
    )
    if not milp_res.optimal:
        raise RuntimeError(f"Arbitrage MILP failed: {milp_res.message}")

    # 3. Full quasi-static physical step-by-step execution (BESS + PPC + pandapower AC grid).
    ppc = HybridPPC.from_registry(topo_res.topology, reg, grid_strength="normal")
    bess_model = BessModel.from_registry(reg)
    init_soc_pct = float(reg.parameters["market.initial_soc_pct"].value)
    state = bess_model.initial_state(soc_pct=init_soc_pct)
    dt_h = arb_cfg.dt_h

    records: list[dict[str, Any]] = []
    rev_cum_eur = 0.0
    max_balance_err_pu = 0.0
    s_base_mva = float(reg.parameters["substation.transformer_rating_mva"].value)
    p_access_mw = float(reg.parameters["poi.access_capacity_mw"].value)

    for idx, ts_utc in enumerate(pv_ts.index):
        # Voluntary negative-price market curtailment from the MILP schedule.
        p_pv_scheduled = float(milp_res.p_pv_mw[idx])
        p_pv_curt_market = max(0.0, float(pv_ac_avail[idx]) - p_pv_scheduled)

        step = ppc.step(
            bess_state=state,
            p_pv_available_ac_mw=p_pv_scheduled,
            p_bess_setpoint_mw=float(milp_res.p_bess_mw[idx]),
            dt_h=dt_h,
            temp_air_c=float(temp_air[idx]),
        )
        if not step.converged:
            raise RuntimeError(f"Power flow failed to converge at {ts_utc}")

        bal_err_pu = (
            abs((step.p_pv_mw + step.p_bess_mw - step.p_losses_mw - step.p_aux_mw) - step.p_poi_mw)
            / s_base_mva
        )
        max_balance_err_pu = max(max_balance_err_pu, bal_err_pu)
        if bal_err_pu > 1e-6:
            raise AssertionError(f"Power balance violated at {ts_utc}: {bal_err_pu:.3e} pu")
        if step.p_poi_mw > p_access_mw + 1e-6:
            raise AssertionError(f"POI limit violated at {ts_utc}: {step.p_poi_mw:.4f} MW")

        price_t = float(prices[idx])
        rev_step = price_t * step.p_poi_mw * dt_h
        rev_cum_eur += rev_step

        records.append(
            {
                "timestamp_utc": ts_utc,
                "local_time": ts_utc.tz_convert(MADRID_TZ).strftime("%H:%M"),
                "ghi_w_per_m2": float(pv_ts["ghi_w_per_m2"].iloc[idx]),
                "ghi_clear_w_per_m2": float(pv_ts["ghi_clear_w_per_m2"].iloc[idx]),
                "poa_effective_w_per_m2": float(pv_ts["poa_effective_w_per_m2"].iloc[idx]),
                "solar_elevation_deg": float(pv_ts["solar_elevation_deg"].iloc[idx]),
                "solar_azimuth_deg": float(pv_ts["solar_azimuth_deg"].iloc[idx]),
                "tracker_angle_deg": float(pv_ts["tracker_angle_deg"].iloc[idx]),
                "temp_air_c": float(temp_air[idx]),
                "pv_temp_cell_c": float(pv_ts["temp_cell_c"].iloc[idx]),
                "p_pv_available_mw": float(pv_ts["p_pv_available_mw"].iloc[idx]),
                "p_pv_ac_available_mw": float(pv_ac_avail[idx]),
                "p_pv_mw": step.p_pv_mw,
                "p_pv_clipped_mw": float(pv_ts["p_pv_clipped_mw"].iloc[idx]),
                "p_pv_curtailed_market_mw": p_pv_curt_market,
                "p_pv_curtailed_ppc_mw": step.p_pv_curtailed_ppc_mw,
                "p_bess_mw": step.p_bess_mw,
                "soc_pct": step.next_bess_state.soc_pct,
                "bess_energy_mwh": step.next_bess_state.energy_mwh,
                "bess_temp_cell_c": step.next_bess_state.temp_cell_c,
                "bess_thermal_alarm": step.bess_thermal_alarm,
                "p_aux_mw": step.p_aux_mw,
                "p_losses_mw": step.p_losses_mw,
                "p_poi_mw": step.p_poi_mw,
                "q_pv_mvar": step.q_pv_mvar,
                "q_bess_mvar": step.q_bess_mvar,
                "q_poi_mvar": step.q_poi_mvar,
                "v_poi_pu": step.v_poi_pu,
                "v_gis_30_pu": step.v_gis_30_pu,
                "max_trafo_loading_pct": step.max_trafo_loading_pct,
                "max_line_loading_pct": step.max_line_loading_pct,
                "poi_limit_active": step.poi_limit_active,
                "price_es_eur_per_mwh": price_t,
                "revenue_step_eur": rev_step,
                "revenue_cum_eur": rev_cum_eur,
            }
        )
        state = step.next_bess_state

    df = pd.DataFrame(records).set_index("timestamp_utc")

    # 4. Counterfactual PV-only (BESS stopped with no auxiliary load, its transformers still
    #    energised; optimal <= 0 EUR/MWh curtailment).
    pv_only_rev_eur = 0.0
    pv_only_export_mwh = 0.0
    pv_only_curt_mwh = 0.0
    pv_only_net = build_plant_network(topo_res.topology, reg, grid_strength="normal")
    # Per-step series of the counterfactual, published next to the hybrid ones (audit 2.3) so the
    # web can compare both days on the same axes; the KPIs below are their daily sums.
    cf_p_pv = np.zeros(len(df))
    cf_p_curt = np.zeros(len(df))
    cf_p_poi = np.zeros(len(df))
    cf_rev_cum = np.zeros(len(df))
    for idx in range(len(df)):
        price_t = float(prices[idx])
        # Apples-to-apples with the MILP: curtail zero/negative-price quarters (<= 0 EUR/MWh).
        p_pv_cf = float(pv_ac_avail[idx]) if price_t > 0.0 else 0.0
        pv_only_curt_mwh += (float(pv_ac_avail[idx]) - p_pv_cf) * dt_h
        # Same POI Q/V droop as the hybrid run (ADR 0007); the stopped BESS provides no P or Q.
        pf_cf = solve_voltage_droop(
            pv_only_net,
            ppc.droop,
            p_pv_mw=p_pv_cf,
            pv_s_nom_mva=ppc.pv_s_nom_mva,
            p_bess_terminal_mw=0.0,
            p_bess_net_mw=0.0,
            bess_s_nom_mva=0.0,
        ).power_flow
        if pf_cf.p_poi_mw > p_access_mw + 1e-6:
            raise AssertionError(
                f"Counterfactual POI limit violated at {df.index[idx]}: {pf_cf.p_poi_mw:.4f} MW"
            )
        pv_only_export_mwh += pf_cf.p_poi_mw * dt_h
        pv_only_rev_eur += price_t * pf_cf.p_poi_mw * dt_h
        cf_p_pv[idx] = p_pv_cf
        cf_p_curt[idx] = float(pv_ac_avail[idx]) - p_pv_cf
        cf_p_poi[idx] = pf_cf.p_poi_mw
        cf_rev_cum[idx] = pv_only_rev_eur

    df["pv_only_p_pv_mw"] = cf_p_pv
    df["pv_only_p_pv_curtailed_mw"] = cf_p_curt
    df["pv_only_p_poi_mw"] = cf_p_poi
    df["pv_only_revenue_cum_eur"] = cf_rev_cum

    # 4b. Shadow EMS comparison (Fixed Rules vs Predictive D-1 MPC vs Optimal MILP, ADR 0024).
    rule_cfg = EmsRuleConfig.from_registry(reg)
    ems_cmp = compare_ems_strategies(
        prices_eur_per_mwh=prices,
        pv_actual_ac_mw=pv_ac_avail,
        temp_air_c=temp_air,
        arb_cfg=arb_cfg,
        rule_cfg=rule_cfg,
        bess_model=bess_model,
        optimal_p_bess_mw=milp_res.p_bess_mw,
        pv_forecast_ac_mw=pv_forecast_ac_mw,
    )
    df["ems_rules_p_bess_mw"] = ems_cmp.fixed_rules.p_bess_mw
    df["ems_rules_soc_pct"] = ems_cmp.fixed_rules.soc_pct
    df["ems_rules_p_poi_mw"] = ems_cmp.fixed_rules.p_poi_mw
    df["ems_rules_revenue_cum_eur"] = ems_cmp.fixed_rules.revenue_cum_eur
    if ems_cmp.predictive_mpc is not None:
        df["ems_mpc_p_bess_mw"] = ems_cmp.predictive_mpc.p_bess_mw
        df["ems_mpc_soc_pct"] = ems_cmp.predictive_mpc.soc_pct
        df["ems_mpc_p_poi_mw"] = ems_cmp.predictive_mpc.p_poi_mw
        df["ems_mpc_revenue_cum_eur"] = ems_cmp.predictive_mpc.revenue_cum_eur

    # 5. Summary KPIs and chapter anchors (PRODUCT §6).
    p_bess_arr = df["p_bess_mw"].to_numpy(dtype=float)
    p_ch_arr = np.maximum(0.0, -p_bess_arr)
    p_dis_arr = np.maximum(0.0, p_bess_arr)
    e_ch_mwh = float(np.sum(p_ch_arr) * dt_h)
    e_dis_mwh = float(np.sum(p_dis_arr) * dt_h)
    avg_chg_price = float(np.sum(p_ch_arr * prices) / np.sum(p_ch_arr)) if e_ch_mwh > 0.0 else 0.0
    avg_dis_price = (
        float(np.sum(p_dis_arr * prices) / np.sum(p_dis_arr)) if e_dis_mwh > 0.0 else 0.0
    )

    # Locate narrative chapter timestamps (local HH:MM).
    local_hours = df.index.tz_convert(MADRID_TZ).hour
    daylight_rows = df[df["solar_elevation_deg"] > 0.0]
    sunrise_ts = daylight_rows.index[0]
    ch2_ts = sunrise_ts + pd.Timedelta(hours=2)

    midday_df = df[(local_hours >= 11) & (local_hours < 17)]
    if len(midday_df) > 0:
        ch3_ts = midday_df.sort_values(
            by=["p_bess_mw", "price_es_eur_per_mwh"], ascending=[True, True]
        ).index[0]
    else:
        ch3_ts = df["p_bess_mw"].idxmin()

    evening_df = df[local_hours >= 18]
    if len(evening_df) > 0:
        ch4_ts = evening_df.sort_values(
            by=["p_bess_mw", "price_es_eur_per_mwh"], ascending=[False, False]
        ).index[0]
    else:
        ch4_ts = df["p_bess_mw"].idxmax()

    manifest: dict[str, Any] = {
        "run_id": run_id or f"vega-launch-{date_iso}",
        "date": date_iso,
        "timezone_display": "Europe/Madrid",
        "timezone_storage": "UTC",
        "timestep_min": round(dt_h * 60.0),
        "steps": len(df),
        "fictional_plant_disclaimer": (
            "Planta híbrida ficticia Vega del Guadiana (Mérida); "
            "meteorología y precios OMIE reales."
        ),
        "engine_version": __version__,
        "registry_hash": reg.registry_hash,
        "topology_hash": topo_res.topology_hash,
        # Layout (ADR 0010), 3D asset (ADR 0003) and RMS event dynamics (ADR 0011) values do not
        # enter the quasi-static daily run.
        "illustrative_parameters": [
            k
            for k in reg.keys_of_kind(Kind.illustrative)
            if not k.startswith(("layout.", "asset.", "dynamics."))
        ],
        "sources": sources,
        "assumptions": {
            "dispatch": (
                "Perfect foresight: the day-ahead MILP knows the full day of OMIE prices and PV "
                "production in advance. Revenues are an upper bound for this day, not an "
                "expected operating result."
            ),
            "bess_cycle_cost_eur_per_mwh": arb_cfg.cycle_cost_eur_per_mwh,
            "bess_equivalent_cycles_basis": (
                "kpis.bess_equivalent_cycles_usable divides the discharged energy by the usable "
                "energy (SoC window), as the EMS, the annual run and the ledger do. "
                "kpis.bess_equivalent_cycles divides it by the nominal energy and is kept only "
                "for files already published."
            ),
            "degradation": "Not modelled in this run (capacity at beginning of life).",
            "day_selection": (
                "Day chosen by docs/DAY_SELECTION.md as the largest evening-midday spread among "
                "clear days with all 16 midday quarters <= 0 EUR/MWh between 2026-03-21 and "
                "2026-06-21: an extreme, favourable day, not a typical one."
            ),
            "grid_model": (
                "Quasi-static AC power flow (pandapower) with an illustrative Thevenin "
                "equivalent of the transmission grid (SCR, X/R) and steady-state POI voltage "
                "droop Q/V control (ADR 0007); RMS dynamics and EMT phenomena are not "
                "represented."
            ),
            "markets": "OMIE day-ahead only; no intraday, balancing or capacity revenues.",
        },
        "counterfactual_pv_only": {
            "label": "Counterfactual scenario (not simulated plant operation)",
            "definition": (
                "Same plant and grid model with the BESS stopped: zero active and reactive "
                "power and no auxiliary consumption, while its MV/LV transformers and feeders "
                "stay energised (their no-load losses remain in the POI balance). PV exports "
                "all available AC power in quarters with price > 0 EUR/MWh and is fully "
                "curtailed when price <= 0 EUR/MWh (including quarters at exactly 0). Revenue "
                "is gross OMIE day-ahead revenue, as in the hybrid run."
            ),
            "columns": [
                "pv_only_p_pv_mw",
                "pv_only_p_pv_curtailed_mw",
                "pv_only_p_poi_mw",
                "pv_only_revenue_cum_eur",
            ],
            "kpi_keys": [
                "pv_only_revenue_eur",
                "pv_only_poi_net_export_mwh",
                "pv_only_curtailed_mwh",
                "bess_added_revenue_eur",
                "bess_added_revenue_pct",
                "curtailment_avoided_by_bess_mwh",
            ],
        },
        "ems": ems_cmp.to_manifest(),
        "layout": asdict(pv_res.layout),
        "validation_checks": {
            "max_power_balance_error_pu": max_balance_err_pu,
            "max_p_poi_mw": float(df["p_poi_mw"].max()),
            "min_soc_pct": float(df["soc_pct"].min()),
            "max_soc_pct": float(df["soc_pct"].max()),
            "final_soc_pct": float(df["soc_pct"].iloc[-1]),
            "all_power_flows_converged": True,
        },
        "kpis": {
            "pv_available_mwh": round(float(df["p_pv_available_mw"].sum() * dt_h), 3),
            "pv_ac_generated_mwh": round(float(df["p_pv_mw"].sum() * dt_h), 3),
            "pv_clipped_inverter_mwh": round(float(df["p_pv_clipped_mw"].sum() * dt_h), 3),
            "pv_curtailed_market_mwh": round(float(df["p_pv_curtailed_market_mw"].sum() * dt_h), 3),
            "pv_curtailed_ppc_mwh": round(float(df["p_pv_curtailed_ppc_mw"].sum() * dt_h), 3),
            "bess_charged_mwh": round(e_ch_mwh, 3),
            "bess_discharged_mwh": round(e_dis_mwh, 3),
            "bess_equivalent_cycles": round(e_dis_mwh / bess_model.e_nom_mwh, 4),
            "bess_equivalent_cycles_usable": round(
                equivalent_full_cycles(e_dis_mwh, bess_model.usable_energy_mwh), 4
            ),
            "bess_avg_charge_price_eur_per_mwh": round(avg_chg_price, 2),
            "bess_avg_discharge_price_eur_per_mwh": round(avg_dis_price, 2),
            "bess_captured_spread_eur_per_mwh": round(avg_dis_price - avg_chg_price, 2),
            "plant_aux_mwh": round(float(df["p_aux_mw"].sum() * dt_h), 3),
            "grid_losses_mwh": round(float(df["p_losses_mw"].sum() * dt_h), 3),
            "poi_net_export_mwh": round(float(df["p_poi_mw"].sum() * dt_h), 3),
            "hybrid_revenue_eur": round(rev_cum_eur, 2),
            "bess_cycle_cost_eur": round(e_dis_mwh * arb_cfg.cycle_cost_eur_per_mwh, 2),
            "hybrid_net_after_cycle_cost_eur": round(
                rev_cum_eur - e_dis_mwh * arb_cfg.cycle_cost_eur_per_mwh, 2
            ),
            "pv_only_revenue_eur": round(pv_only_rev_eur, 2),
            "bess_added_revenue_eur": round(rev_cum_eur - pv_only_rev_eur, 2),
            "bess_added_revenue_pct": round(
                ((rev_cum_eur - pv_only_rev_eur) / pv_only_rev_eur * 100.0)
                if pv_only_rev_eur > 0.0
                else 0.0,
                2,
            ),
            "pv_only_curtailed_mwh": round(pv_only_curt_mwh, 3),
            "pv_only_poi_net_export_mwh": round(pv_only_export_mwh, 3),
            "curtailment_avoided_by_bess_mwh": round(
                pv_only_curt_mwh - float(df["p_pv_curtailed_market_mw"].sum() * dt_h), 3
            ),
            "price_min_eur_per_mwh": round(float(np.min(prices)), 2),
            "price_max_eur_per_mwh": round(float(np.max(prices)), 2),
        },
        "chapters": {
            "1_pre_dawn_local": "04:00",
            "2_sunrise_plus_2h_local": ch2_ts.tz_convert(MADRID_TZ).strftime("%H:%M"),
            "3_midday_charge_local": ch3_ts.tz_convert(MADRID_TZ).strftime("%H:%M"),
            "4_evening_discharge_local": ch4_ts.tz_convert(MADRID_TZ).strftime("%H:%M"),
            "5_daily_balance_local": "23:45",
        },
    }

    if assumption_overrides:
        manifest["assumptions"].update(assumption_overrides)
    if manifest_overrides:
        manifest.update(manifest_overrides)
    return LaunchDayOutput(date_iso=date_iso, timeseries=df, manifest=manifest)


def write_launch_day_artifacts(
    output: LaunchDayOutput,
    *,
    out_dir: Path = DEFAULT_RUNS_DIR,
) -> tuple[Path, Path]:
    """Write zstd-compressed Parquet timeseries and JSON manifest to ``out_dir``."""
    out_dir.mkdir(parents=True, exist_ok=True)
    parquet_path = out_dir / f"{output.date_iso}.parquet"
    manifest_path = out_dir / f"{output.date_iso}.manifest.json"

    output.timeseries.to_parquet(parquet_path, engine="pyarrow", compression="zstd")
    manifest_path.write_text(
        json.dumps(output.manifest, indent=2, ensure_ascii=False, sort_keys=True) + "\n",
        encoding="utf-8",
        newline="\n",
    )
    return parquet_path, manifest_path
