"""Compute quantitative evidence for Line A (items A1-A7) on repository data."""

from __future__ import annotations

import argparse
import json
import math
import pathlib
import tempfile
import time
from dataclasses import replace
from datetime import date, timedelta
from typing import Any

import numpy as np
import pandas as pd
import requests
from vega.bess import BessModel, LfpDegradationParams, simulate_degradation_multiyear
from vega.data.live_weather import local_day_bounds_utc
from vega.defaults import DEFAULT_MARKET_CSV, DEFAULT_WEATHER_CSV, REPO_ROOT
from vega.market import ArbitrageConfig, optimize_arbitrage, simulate_predictive_mpc
from vega.pv import simulate_pv
from vega.registry.check import load_registry
from vega.sim.annual import pv_only_export_mw
from vega.sim.launch_day import run_launch_day


def run_annual_variant(
    *,
    pv_ac: pd.Series,
    temp_air: pd.Series,
    price: pd.Series,
    day_grids: list[tuple[date, pd.DatetimeIndex, pd.DatetimeIndex]],
    p_bess_mw: float,
    e_nom_mwh: float,
    cycle_cost_eur_per_mwh: float,
    reg: Any,
    with_degradation: bool = False,
    pv_only_rev: float = 0.0,
) -> dict[str, Any]:
    """Simulate 365 days with 48 h rolling MILP + BessModel using precomputed PV yield."""
    t0 = time.perf_counter()
    p_access = float(reg.parameters["poi.access_capacity_mw"].value)
    soc_min = float(reg.parameters["bess.soc_min_pct"].value)
    soc_max = float(reg.parameters["bess.soc_max_pct"].value)
    init_soc = float(reg.parameters["market.initial_soc_pct"].value)
    final_soc = float(reg.parameters["market.final_soc_min_pct"].value)
    rte_pct = float(reg.parameters["bess.rte_ac_pct"].value)
    eta = math.sqrt(rte_pct / 100.0)

    cfg = ArbitrageConfig(
        dt_h=0.25,
        p_access_mw=p_access,
        p_bess_max_mw=p_bess_mw,
        e_nom_mwh=e_nom_mwh,
        e_min_mwh=e_nom_mwh * soc_min / 100.0,
        e_max_mwh=e_nom_mwh * soc_max / 100.0,
        e_init_mwh=e_nom_mwh * init_soc / 100.0,
        e_final_min_mwh=e_nom_mwh * final_soc / 100.0,
        eta_ch=eta,
        eta_dis=eta,
        charge_from_grid_allowed=bool(
            reg.parameters["ppc.charge_from_grid_default_flag"].value
        ),
        cycle_cost_eur_per_mwh=cycle_cost_eur_per_mwh,
    )
    bess_model = BessModel(
        p_nom_mw=p_bess_mw,
        e_nom_mwh=e_nom_mwh,
        soc_min_pct=soc_min,
        soc_max_pct=soc_max,
        rte_ac_pct=rte_pct,
        aux_standby_pct=float(reg.parameters["bess.aux_standby_pct"].value),
        aux_active_pct=float(reg.parameters["bess.aux_active_pct"].value),
        temp_nom_c=float(reg.parameters["bess.cell_temp_nominal_c"].value),
        temp_alarm_c=float(reg.parameters["bess.cell_temp_alarm_c"].value),
        s_nom_mva=p_bess_mw * 1.1,
        thermal_tau_h=float(reg.parameters["bess.thermal_time_constant_h"].value),
        thermal_rise_full_load_c=float(
            reg.parameters["bess.thermal_rise_full_load_c"].value
        ),
        thermal_load_exponent=float(
            reg.parameters["bess.thermal_load_exponent_ratio"].value
        ),
        thermal_ambient_coupling=float(
            reg.parameters["bess.thermal_ambient_coupling_ratio"].value
        ),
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
    poi_series_chunks: list[
        tuple[pd.DatetimeIndex, np.ndarray, np.ndarray, np.ndarray]
    ] = []

    for _, g_day, g_hor in day_grids:
        avail_win = pv_ac.reindex(g_hor).to_numpy(dtype=float)
        prices_win = price.reindex(g_hor).to_numpy(dtype=float)
        temp_d = temp_air.reindex(g_day).to_numpy(dtype=float)
        res = optimize_arbitrage(
            prices_eur_per_mwh=prices_win,
            pv_available_ac_mw=avail_win,
            cfg=replace(
                cfg, e_init_mwh=state.energy_mwh, e_final_min_mwh=cfg.e_min_mwh
            ),
        )
        n = len(g_day)
        avail = avail_win[:n]
        pr = prices_win[:n]
        p_pv_d = res.p_pv_mw[:n]
        p_cmd = res.p_bess_mw[:n]
        p_bess_act = np.zeros(n)
        p_aux_d = np.zeros(n)
        soc_d = np.zeros(n)
        tc_d = np.zeros(n)
        for k in range(n):
            st = bess_model.step(
                state, p_cmd_mw=float(p_cmd[k]), dt_h=0.25, temp_air_c=float(temp_d[k])
            )
            state = st.next_state
            p_bess_act[k] = st.p_bess_mw
            p_aux_d[k] = st.p_aux_mw
            soc_d[k] = state.soc_pct
            tc_d[k] = state.temp_cell_c
        p_dis = np.maximum(0.0, p_bess_act)
        p_net = p_pv_d + p_bess_act - p_aux_d
        tot_rev += float((pr * p_net).sum() * 0.25)
        tot_cycle_cost += float((p_dis * cycle_cost_eur_per_mwh).sum() * 0.25)
        tot_dis_mwh += float(p_dis.sum() * 0.25)
        tot_curt_mwh += float((avail - p_pv_d).sum() * 0.25)
        tot_export_mwh += float(p_net.sum() * 0.25)
        tot_aux_mwh += float(p_aux_d.sum() * 0.25)
        if with_degradation:
            soc_chunks.append(soc_d)
            temp_chunks.append(tc_d)
        poi_series_chunks.append((g_day, avail, p_net, pr))

    usable = cfg.e_max_mwh - cfg.e_min_mwh
    efc = tot_dis_mwh / usable if usable > 0 else 0.0
    elapsed = time.perf_counter() - t0
    out: dict[str, Any] = {
        "p_bess_mw": p_bess_mw,
        "e_nom_mwh": e_nom_mwh,
        "cycle_cost_eur_per_mwh": cycle_cost_eur_per_mwh,
        "elapsed_s": round(elapsed, 2),
        "revenue_eur": round(tot_rev, 2),
        "cycle_cost_eur": round(tot_cycle_cost, 2),
        "net_after_cycle_eur": round(tot_rev - tot_cycle_cost, 2),
        "bess_discharged_gwh": round(tot_dis_mwh / 1000.0, 3),
        "bess_equivalent_cycles": round(efc, 1),
        "pv_curtailed_gwh": round(tot_curt_mwh / 1000.0, 3),
        "poi_export_gwh": round(tot_export_mwh / 1000.0, 3),
        "bess_aux_gwh": round(tot_aux_mwh / 1000.0, 3),
    }
    if with_degradation:
        deg_params = LfpDegradationParams.from_registry(reg)
        added_y1 = tot_rev - pv_only_rev
        pts = simulate_degradation_multiyear(
            soc_pct_series=np.concatenate(soc_chunks),
            temp_cell_c_series=np.concatenate(temp_chunks),
            dt_h=0.25,
            params=deg_params,
            e_nom_mwh=e_nom_mwh,
            soc_min_pct=soc_min,
            soc_max_pct=soc_max,
            years=10,
            annual_shifted_mwh_y1=tot_dis_mwh,
            annual_added_revenue_y1_eur=added_y1,
        )
        out["soh_year_10_pct"] = round(pts[-1].soh_pct, 2)
        out["calendar_loss_year_10_pct"] = round(pts[-1].calendar_loss_pct, 2)
        out["cycling_loss_year_10_pct"] = round(pts[-1].cycling_loss_pct, 2)
        out["usable_energy_year_10_mwh"] = round(pts[-1].usable_energy_mwh, 2)
        out["cumulative_efc_year_10"] = round(pts[-1].cumulative_efc, 1)
        out["projected_added_revenue_10yr_eur"] = round(
            sum(pt.projected_added_revenue_eur for pt in pts[1:]), 2
        )
        out["projected_shifted_10yr_gwh"] = round(
            sum(pt.projected_shifted_mwh for pt in pts[1:]) / 1000.0, 3
        )
    out["_poi_chunks"] = poi_series_chunks
    return out


def compute_capture_prices(
    poi_chunks: list[tuple[pd.DatetimeIndex, np.ndarray, np.ndarray, np.ndarray]],
    p_access: float,
) -> dict[str, Any]:
    rows = []
    for g_day, avail, p_net, pr in poi_chunks:
        p_cf = pv_only_export_mw(pr, avail, p_access)
        for k, ts in enumerate(g_day):
            rows.append(
                {
                    "month": ts.tz_convert("Europe/Madrid").strftime("%Y-%m"),
                    "price": float(pr[k]),
                    "pv_avail_mw": float(avail[k]),
                    "pv_cf_mw": float(p_cf[k]),
                    "hybrid_net_mw": float(p_net[k]),
                }
            )
    df = pd.DataFrame(rows)

    def summarize(g: pd.DataFrame) -> dict[str, float]:
        baseload = float(g["price"].mean())
        pv_avail_mwh = float(g["pv_avail_mw"].sum() * 0.25)
        pv_cf_mwh = float(g["pv_cf_mw"].sum() * 0.25)
        hyb_net_mwh = float(g["hybrid_net_mw"].sum() * 0.25)
        pv_avail_rev = float(
            (g["price"] * np.minimum(g["pv_avail_mw"], p_access)).sum() * 0.25
        )
        pv_cf_rev = float((g["price"] * g["pv_cf_mw"]).sum() * 0.25)
        hyb_rev = float((g["price"] * g["hybrid_net_mw"]).sum() * 0.25)
        cap_pv_unclamped = pv_avail_rev / pv_avail_mwh if pv_avail_mwh > 0 else 0.0
        cap_pv_cf = pv_cf_rev / pv_cf_mwh if pv_cf_mwh > 0 else 0.0
        cap_hyb = hyb_rev / hyb_net_mwh if hyb_net_mwh > 0 else 0.0
        return {
            "baseload_eur_mwh": round(baseload, 2),
            "pv_no_curtail_captured_eur_mwh": round(cap_pv_unclamped, 2),
            "pv_only_exported_captured_eur_mwh": round(cap_pv_cf, 2),
            "hybrid_net_captured_eur_mwh": round(cap_hyb, 2),
            "pv_capture_ratio_pct": round(100.0 * cap_pv_unclamped / baseload, 1)
            if baseload
            else 0.0,
            "hybrid_capture_ratio_pct": round(100.0 * cap_hyb / baseload, 1)
            if baseload
            else 0.0,
            "capture_gain_eur_mwh": round(cap_hyb - cap_pv_cf, 2),
        }

    monthly = {str(m): summarize(grp) for m, grp in df.groupby("month")}
    annual = summarize(df)
    return {"annual": annual, "monthly": monthly}


def analyze_a2_day_archetypes() -> dict[str, Any]:
    yr = json.loads(
        (REPO_ROOT / "apps" / "web" / "public" / "runs" / "year.json").read_text(
            encoding="utf-8"
        )
    )
    df = pd.DataFrame(yr["days"], index=yr["dates"])
    df["added_eur"] = df["revenue_eur"] - df["pv_only_revenue_eur"]
    min_id = str(df["added_eur"].idxmin())
    max_id = str(df["added_eur"].idxmax())
    jan_row = df[
        (df.index.str.startswith("2026-01")) & (df["pv_ac_available_mwh"] < 150)
    ].iloc[0]
    jul_row = df[
        (df.index.str.startswith("2026-07")) & (df["negative_price_quarters"] == 0)
    ].iloc[0]
    examples = {
        "launch_day_ref": {
            k: float(v)
            for k, v in df.loc["2026-05-26"].items()
            if isinstance(v, int | float)
        },
        "lowest_added_rev_day": {
            "date": min_id,
            **{
                k: float(v)
                for k, v in df.loc[min_id].items()
                if isinstance(v, int | float)
            },
        },
        "cloudy_winter_no_neg": {
            "date": str(jan_row.name),
            **{k: float(v) for k, v in jan_row.items() if isinstance(v, int | float)},
        },
        "sunny_summer_no_neg": {
            "date": str(jul_row.name),
            **{k: float(v) for k, v in jul_row.items() if isinstance(v, int | float)},
        },
        "max_added_rev_day": {
            "date": max_id,
            **{
                k: float(v)
                for k, v in df.loc[max_id].items()
                if isinstance(v, int | float)
            },
        },
    }
    t0 = time.perf_counter()
    _ = run_launch_day()
    sim_day_s = time.perf_counter() - t0
    return {
        "days_total": len(df),
        "days_added_rev_gt_0": int((df["added_eur"] > 0).sum()),
        "days_added_rev_le_0": int((df["added_eur"] <= 0).sum()),
        "added_eur_percentiles": {
            "p10": round(float(df["added_eur"].quantile(0.10)), 2),
            "p50": round(float(df["added_eur"].quantile(0.50)), 2),
            "p90": round(float(df["added_eur"].quantile(0.90)), 2),
            "mean": round(float(df["added_eur"].mean()), 2),
        },
        "examples": examples,
        "single_full_day_sim_s": round(sim_day_s, 2),
        "est_5_archetypes_kb": round(5 * (44.8 + 6.1), 1),
        "est_365_days_full_mb": round(365 * (44.8 + 6.1) / 1024.0, 2),
    }


def analyze_a4_a5_hist_forecast(
    pv_ts_obs: pd.DataFrame,
    weather_obs_h: pd.DataFrame,
    price: pd.Series,
    reg: Any,
    quality_json: pathlib.Path | None = None,
) -> dict[str, Any]:
    r = requests.get(
        "https://historical-forecast-api.open-meteo.com/v1/forecast",
        params={
            "latitude": float(reg.parameters["site.latitude_deg"].value),
            "longitude": float(reg.parameters["site.longitude_deg"].value),
            "start_date": "2026-04-30",
            "end_date": "2026-06-01",
            "hourly": "shortwave_radiation,direct_normal_irradiance,diffuse_radiation,temperature_2m,wind_speed_10m",
            "wind_speed_unit": "ms",
            "timezone": "UTC",
        },
        timeout=30,
    )
    r.raise_for_status()
    j = r.json()["hourly"]
    idx = pd.to_datetime(j["time"], utc=True) - pd.Timedelta(hours=1)
    fc_w = pd.DataFrame(
        {
            "ghi_w_per_m2": j["shortwave_radiation"],
            "dni_w_per_m2": j["direct_normal_irradiance"],
            "dhi_w_per_m2": j["diffuse_radiation"],
            "temp_air_c": j["temperature_2m"],
            "wind_speed_m_per_s": j["wind_speed_10m"],
        },
        index=idx,
    ).astype(float)
    fc_pv = simulate_pv(fc_w, reg).timeseries["p_pv_ac_mw"]

    joined_ghi = weather_obs_h[["ghi_w_per_m2"]].join(
        fc_w[["ghi_w_per_m2"]], lsuffix="_obs", rsuffix="_fc", how="inner"
    )
    joined_ghi = joined_ghi[
        (joined_ghi.index >= pd.Timestamp("2026-04-30T22:00Z"))
        & (joined_ghi.index < pd.Timestamp("2026-05-31T22:00Z"))
    ]
    dl_ghi = joined_ghi[
        (joined_ghi["ghi_w_per_m2_obs"] > 0) | (joined_ghi["ghi_w_per_m2_fc"] > 0)
    ]
    g_diff = dl_ghi["ghi_w_per_m2_fc"] - dl_ghi["ghi_w_per_m2_obs"]

    cfg_base = ArbitrageConfig.from_registry(reg)
    cfg_day = replace(cfg_base, e_final_min_mwh=cfg_base.e_min_mwh)
    bess_model = BessModel.from_registry(reg)
    day = date(2026, 5, 1)
    end = date(2026, 5, 31)
    mpc_rev = 0.0
    perf_rev = 0.0
    pv_fc_sum = 0.0
    pv_act_sum = 0.0
    daily_err_eur: list[float] = []
    while day <= end:
        t0, t1 = local_day_bounds_utc(day)
        g = pd.date_range(t0, t1, freq="15min", inclusive="left")
        act_d = pv_ts_obs["p_pv_ac_mw"].reindex(g).to_numpy(dtype=float)
        fc_d = fc_pv.reindex(g).to_numpy(dtype=float)
        pr_d = price.reindex(g).to_numpy(dtype=float)
        ta_d = pv_ts_obs["temp_air_c"].reindex(g).to_numpy(dtype=float)
        mpc_res = simulate_predictive_mpc(
            prices_eur_per_mwh=pr_d,
            pv_forecast_ac_mw=fc_d,
            pv_actual_ac_mw=act_d,
            arb_cfg=cfg_day,
            bess_model=bess_model,
            temp_air_c=ta_d,
        )
        perf = optimize_arbitrage(
            prices_eur_per_mwh=pr_d,
            pv_available_ac_mw=act_d,
            cfg=cfg_day,
        )
        st = bess_model.initial_state(
            soc_pct=(cfg_day.e_init_mwh / cfg_day.e_nom_mwh) * 100.0
        )
        p_net_perf = np.zeros(len(g))
        for k in range(len(g)):
            step = bess_model.step(
                st,
                p_cmd_mw=float(perf.p_bess_mw[k]),
                dt_h=0.25,
                temp_air_c=float(ta_d[k]),
            )
            st = step.next_state
            p_net_perf[k] = perf.p_pv_mw[k] + step.p_bess_mw - step.p_aux_mw
        day_perf = float((pr_d * p_net_perf).sum() * 0.25)
        day_mpc = float(mpc_res.revenue_eur)
        perf_rev += day_perf
        mpc_rev += day_mpc
        daily_err_eur.append(day_perf - day_mpc)
        pv_fc_sum += float(fc_d.sum() * 0.25)
        pv_act_sum += float(act_d.sum() * 0.25)
        day += timedelta(days=1)

    err_arr = np.asarray(daily_err_eur, dtype=float)
    live_ledger_summary: dict[str, Any] | None = None
    if quality_json is not None and quality_json.is_file():
        qj = json.loads(quality_json.read_text(encoding="utf-8"))
        live_ledger_summary = qj.get("sat_vs_fc") or qj.get("live_runs")

    return {
        "month": "2026-05",
        "ghi_daylight_hours": len(dl_ghi),
        "ghi_mbe_fc_minus_obs_w_m2": round(float(g_diff.mean()), 2),
        "ghi_mae_w_m2": round(float(g_diff.abs().mean()), 2),
        "ghi_rmse_w_m2": round(float(math.sqrt((g_diff**2).mean())), 2),
        "pv_actual_era5_mwh": round(pv_act_sum, 1),
        "pv_hist_forecast_mwh": round(pv_fc_sum, 1),
        "pv_bias_pct": round(100.0 * (pv_fc_sum - pv_act_sum) / pv_act_sum, 2),
        "perfect_foresight_rev_eur": round(perf_rev, 2),
        "predictive_mpc_rev_eur": round(mpc_rev, 2),
        "forecast_error_cost_eur": round(perf_rev - mpc_rev, 2),
        "forecast_error_cost_pct": round(100.0 * (perf_rev - mpc_rev) / perf_rev, 2),
        "daily_error_min_eur": round(float(np.min(err_arr)), 2),
        "daily_error_p50_eur": round(float(np.median(err_arr)), 2),
        "daily_error_max_eur": round(float(np.max(err_arr)), 2),
        "days_mpc_gt_zero_err": int(np.sum(err_arr > 0.01)),
        "live_runs_sat_vs_fc": live_ledger_summary,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--part", choices=("a1", "rest", "all"), default="all")
    ap.add_argument(
        "--out-dir",
        type=pathlib.Path,
        default=pathlib.Path(tempfile.gettempdir()) / "vega-line-a",
        help="Directory where line_a_results.json will be written",
    )
    ap.add_argument(
        "--quality-json",
        type=pathlib.Path,
        default=None,
        help="Optional quality.json produced by check_data_quality.py",
    )
    args = ap.parse_args()
    args.out_dir.mkdir(parents=True, exist_ok=True)

    t_start = time.perf_counter()
    reg = load_registry()
    weather_h = pd.read_csv(
        DEFAULT_WEATHER_CSV, index_col="interval_start_utc", parse_dates=True
    )
    if weather_h.index.tz is None:
        weather_h.index = weather_h.index.tz_localize("UTC")
    prices_df = pd.read_csv(
        DEFAULT_MARKET_CSV, index_col="timestamp_utc", parse_dates=True
    )
    if prices_df.index.tz is None:
        prices_df.index = prices_df.index.tz_localize("UTC")

    pv_ts = simulate_pv(weather_h, reg).timeseries
    pv_ac = pv_ts["p_pv_ac_mw"]
    temp_air = pv_ts["temp_air_c"]
    price = prices_df["price_es_eur_per_mwh"]

    start_d = date(2025, 12, 1)
    end_d = date(2026, 11, 30)
    day_grids: list[tuple[date, pd.DatetimeIndex, pd.DatetimeIndex]] = []
    cur = start_d
    while cur <= end_d:
        t0, t1 = local_day_bounds_utc(cur)
        g_day = pd.date_range(t0, t1, freq="15min", inclusive="left")
        if cur < end_d:
            _, t2 = local_day_bounds_utc(cur + timedelta(days=1))
            g_hor = pd.date_range(t0, t2, freq="15min", inclusive="left")
        else:
            g_hor = g_day
        day_grids.append((cur, g_day, g_hor))
        cur += timedelta(days=1)

    p_access = float(reg.parameters["poi.access_capacity_mw"].value)
    pv_only_rev = 0.0
    for _, g_day, _ in day_grids:
        av = pv_ac.reindex(g_day).to_numpy(dtype=float)
        pr = price.reindex(g_day).to_numpy(dtype=float)
        p_cf = pv_only_export_mw(pr, av, p_access)
        pv_only_rev += float((pr * p_cf).sum() * 0.25)

    res_path = args.out_dir / "line_a_results.json"
    payload: dict[str, Any] = (
        json.loads(res_path.read_text(encoding="utf-8")) if res_path.is_file() else {}
    )
    payload["pv_only_revenue_eur"] = round(pv_only_rev, 2)

    if args.part in ("a1", "all"):
        powers = [30.0, 60.0, 96.0, 120.0]
        durations = [1, 2, 4, 6]
        a1_rows = []
        for p_mw in powers:
            for dur_h in durations:
                e_mwh = p_mw * dur_h
                res = run_annual_variant(
                    pv_ac=pv_ac,
                    temp_air=temp_air,
                    price=price,
                    day_grids=day_grids,
                    p_bess_mw=p_mw,
                    e_nom_mwh=e_mwh,
                    cycle_cost_eur_per_mwh=10.0,
                    reg=reg,
                    with_degradation=False,
                )
                res.pop("_poi_chunks", None)
                res["ratio_to_access"] = round(p_mw / p_access, 2)
                res["duration_h"] = dur_h
                res["added_revenue_eur"] = round(res["revenue_eur"] - pv_only_rev, 2)
                res["added_rev_per_mw_eur_yr"] = round(
                    res["added_revenue_eur"] / p_mw, 0
                )
                res["added_rev_per_mwh_eur_yr"] = round(
                    res["added_revenue_eur"] / e_mwh, 0
                )
                a1_rows.append(res)
                print(
                    f"A1 P={p_mw}MW D={dur_h}h ({e_mwh}MWh): "
                    f"added={res['added_revenue_eur']:.0f}EUR t={res['elapsed_s']}s"
                )
        payload["a1_sensitivity_matrix"] = a1_rows
        payload["a1_elapsed_s"] = round(time.perf_counter() - t_start, 2)
        res_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    if args.part in ("rest", "all"):
        a6_rows = []
        base_poi_chunks: list[
            tuple[pd.DatetimeIndex, np.ndarray, np.ndarray, np.ndarray]
        ] = []
        for cc in (0.0, 5.0, 10.0, 15.0, 20.0, 30.0, 50.0):
            r6 = run_annual_variant(
                pv_ac=pv_ac,
                temp_air=temp_air,
                price=price,
                day_grids=day_grids,
                p_bess_mw=96.0,
                e_nom_mwh=384.0,
                cycle_cost_eur_per_mwh=cc,
                reg=reg,
                with_degradation=True,
                pv_only_rev=pv_only_rev,
            )
            if cc == 10.0:
                base_poi_chunks = r6.pop("_poi_chunks")
            else:
                r6.pop("_poi_chunks", None)
            r6["added_revenue_eur"] = round(r6["revenue_eur"] - pv_only_rev, 2)
            a6_rows.append(r6)
            print(
                f"A6 cc={cc}: added={r6['added_revenue_eur']:.0f}EUR "
                f"efc={r6['bess_equivalent_cycles']} soh10={r6['soh_year_10_pct']}%"
            )

        payload["a3_capture_prices"] = compute_capture_prices(base_poi_chunks, p_access)
        payload["a2_day_archetypes"] = analyze_a2_day_archetypes()
        payload["a4_a5_may_2026_mpc"] = analyze_a4_a5_hist_forecast(
            pv_ts, weather_h, price, reg, quality_json=args.quality_json
        )
        payload["a6_degradation_vs_cycle_cost"] = a6_rows
        zenodo_files = [
            "apps/web/public/runs/2026-05-26.parquet",
            "apps/web/public/runs/2026-05-26.manifest.json",
            "apps/web/public/runs/year.json",
            "docs/devlog/erni-merida220/year_erni.json",
            "apps/web/public/runs/voltage_control.json",
            "apps/web/public/runs/event-gfm-vs-gfl.parquet",
            "apps/web/public/runs/event-weak-grid.parquet",
            "apps/web/public/runs/event-dip.parquet",
            "apps/web/public/runs/event-dip-weak-grid.parquet",
            "apps/web/public/runs/trace.json",
            "data/market/omie_2026-05-26.csv",
            "data/market/omie_year_2025-12_2026-11.csv",
            "data/weather/open_meteo_merida_2026-05-26.csv",
            "data/weather/open_meteo_merida_year_2025-12_2026-11.csv",
        ]
        payload["a7_zenodo_dataset_bytes"] = {
            "files_count": len(zenodo_files),
            "total_bytes": sum((REPO_ROOT / f).stat().st_size for f in zenodo_files),
            "excluded_by_license": [
                "REData demanda (uso informativo no comercial, sin redistribución)",
                "ESIOS ERNI PDFs",
            ],
            "note": "OMIE (citar fuente sin alterar precios) + Open-Meteo (CC BY 4.0) + artefactos propios (CC BY 4.0).",
        }
        payload["rest_elapsed_s"] = round(time.perf_counter() - t_start, 2)
        res_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    print(
        f"LINE_A_{args.part.upper()}_DONE total_s={round(time.perf_counter() - t_start, 2)}"
    )


if __name__ == "__main__":
    main()
