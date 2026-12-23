"""Measure data quality across Vega del Guadiana market, weather, and live-run datasets.

Checks gaps, DST transitions (92/96/100 quarters), solar/meteorological time alignment,
out-of-range values, and satellite vs forecast irradiance/PV differences for ledger days.
"""

from __future__ import annotations

import argparse
import json
import math
from datetime import date, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd
import pvlib
import pyarrow.parquet as pq
import requests
from vega.data.day_selection import compute_hourly_ineichen_ghi
from vega.data.live_weather import _BOUNDS, check_plausible
from vega.data.pvgis import load_pvgis_tmy_hourly
from vega.defaults import REPO_ROOT
from vega.registry.check import load_registry

MADRID_TZ = ZoneInfo("Europe/Madrid")
HIST_FORECAST_URL = "https://historical-forecast-api.open-meteo.com/v1/forecast"
SATELLITE_ARCHIVE_URL = "https://satellite-api.open-meteo.com/v1/archive"
_UA = "vega-del-guadiana-research/0.0.0 (+https://github.com/Alfonsomongee/central-fv-bess)"


def _check_omie(path: Path, expected_rows: int) -> dict[str, Any]:
    df = pd.read_csv(path)
    ts = pd.to_datetime(df["timestamp_utc"], utc=True)
    diffs = ts.sort_values().diff().dropna()
    gaps = int((diffs != pd.Timedelta(minutes=15)).sum())
    dup_utc = int(ts.duplicated().sum())
    nans = int(df.isna().sum().sum())

    local = ts.dt.tz_convert(MADRID_TZ)
    counts_by_day = local.dt.date.value_counts().sort_index()
    dst_days = {str(d): int(c) for d, c in counts_by_day.items() if c != 96}

    # Check if HH:MM formatting collides on 25h autumn DST days
    local_hhmm = local.dt.strftime("%Y-%m-%d %H:%M")
    dup_hhmm = int(local_hhmm.duplicated().sum())

    es = df["price_es_eur_per_mwh"].astype(float)
    pt = df["price_pt_eur_per_mwh"].astype(float)
    diff_es_pt = (es - pt).abs()

    days_neg = (
        df.assign(local_date=local.dt.date)
        .groupby("local_date")["price_es_eur_per_mwh"]
        .min()
    )
    return {
        "file": path.relative_to(REPO_ROOT).as_posix(),
        "rows": len(df),
        "expected_rows": expected_rows,
        "missing_rows": expected_rows - len(df),
        "timestamp_gaps_15m": gaps,
        "duplicate_utc": dup_utc,
        "duplicate_local_hhmm": dup_hhmm,
        "nan_count": nans,
        "dst_non_96_days": dst_days,
        "es_min_eur_mwh": round(float(es.min()), 2),
        "es_max_eur_mwh": round(float(es.max()), 2),
        "es_mean_eur_mwh": round(float(es.mean()), 2),
        "es_quarters_le_zero": int((es <= 0.0).sum()),
        "es_quarters_lt_zero": int((es < 0.0).sum()),
        "days_with_negative_es": int((days_neg < 0.0).sum()),
        "es_pt_divergent_quarters": int((diff_es_pt > 1e-6).sum()),
        "es_pt_max_abs_diff_eur_mwh": round(float(diff_es_pt.max()), 2),
    }


def _solar_time_alignment(
    df: pd.DataFrame, *, lat: float, lon: float, elev: float, only_clear: bool = False
) -> dict[str, Any]:
    ineichen = compute_hourly_ineichen_ghi(
        df.index, latitude_deg=lat, longitude_deg=lon, elevation_m=elev
    )
    local_idx = df.index.tz_convert(MADRID_TZ)
    w = df.copy()
    w["cs"] = ineichen
    w["local_date"] = local_idx.date
    w["hour_utc"] = df.index.hour + df.index.minute / 60.0 + 0.5

    shifts_min: list[float] = []
    csi_values: list[float] = []
    for _, grp in w.groupby("local_date"):
        daylight = grp[grp["cs"] > 0.0]
        if daylight.empty:
            continue
        ghi_sum = float(daylight["ghi_w_per_m2"].sum())
        cs_sum = float(daylight["cs"].sum())
        if ghi_sum <= 0.0 or cs_sum <= 0.0:
            continue
        csi = ghi_sum / cs_sum
        if only_clear and csi < 0.90:
            continue
        csi_values.append(csi)
        c_meas = float((daylight["ghi_w_per_m2"] * daylight["hour_utc"]).sum() / ghi_sum)
        c_cs = float((daylight["cs"] * daylight["hour_utc"]).sum() / cs_sum)
        shifts_min.append((c_meas - c_cs) * 60.0)

    # Check nighttime radiation (> 5 W/m2 when solar elevation < -2 deg at interval midpoint)
    mid_utc = df.index + pd.Timedelta(minutes=30)
    solpos = pvlib.location.Location(lat, lon, tz="UTC", altitude=elev).get_solarposition(mid_utc)
    night_mask = (solpos["elevation"].to_numpy() < -2.0) & (
        df["ghi_w_per_m2"].to_numpy() > 5.0
    )

    return {
        "days_evaluated": len(shifts_min),
        "mean_csi": round(float(np.mean(csi_values)), 4) if csi_values else None,
        "mean_centroid_shift_min": round(float(np.mean(shifts_min)), 2) if shifts_min else None,
        "median_centroid_shift_min": (
            round(float(np.median(shifts_min)), 2) if shifts_min else None
        ),
        "max_abs_centroid_shift_min": (
            round(float(np.max(np.abs(shifts_min))), 2) if shifts_min else None
        ),
        "nighttime_ghi_gt_5_hours": int(night_mask.sum()),
    }


def _check_weather_csv(
    path: Path, expected_rows: int, *, lat: float, lon: float, only_clear_align: bool
) -> dict[str, Any]:
    df = pd.read_csv(path, index_col="interval_start_utc", parse_dates=True)
    if df.index.tz is None:
        df.index = df.index.tz_localize("UTC")
    diffs = df.index.to_series().diff().dropna()
    gaps = int((diffs != pd.Timedelta(hours=1)).sum())
    dup_utc = int(df.index.duplicated().sum())
    nans = int(df.isna().sum().sum())

    local = df.index.tz_convert(MADRID_TZ)
    counts_by_day = pd.Series(local.date).value_counts().sort_index()
    dst_days = {str(d): int(c) for d, c in counts_by_day.items() if c != 24}

    plausible_ok = True
    plausible_error = None
    try:
        check_plausible(df)
    except ValueError as exc:
        plausible_ok = False
        plausible_error = str(exc)

    out_of_bounds = {}
    for col, (lo, hi) in _BOUNDS.items():
        vals = df[col]
        bad = int(((vals < lo) | (vals > hi)).sum())
        out_of_bounds[col] = {
            "bad_count": bad,
            "min": round(float(vals.min()), 2),
            "max": round(float(vals.max()), 2),
        }
    dhi_gt_ghi_exact = int((df["dhi_w_per_m2"] > df["ghi_w_per_m2"]).sum())
    dhi_gt_ghi_tol1 = int((df["dhi_w_per_m2"] > df["ghi_w_per_m2"] + 1.0).sum())

    elev = float(df["elevation_m"].iloc[0]) if "elevation_m" in df.columns else 218.0
    align = _solar_time_alignment(df, lat=lat, lon=lon, elev=elev, only_clear=only_clear_align)

    return {
        "file": path.relative_to(REPO_ROOT).as_posix(),
        "rows": len(df),
        "expected_rows": expected_rows,
        "missing_rows": expected_rows - len(df),
        "timestamp_gaps_1h": gaps,
        "duplicate_utc": dup_utc,
        "nan_count": nans,
        "dst_non_24_days": dst_days,
        "plausible_ok": plausible_ok,
        "plausible_error": plausible_error,
        "dhi_gt_ghi_exact_hours": dhi_gt_ghi_exact,
        "dhi_gt_ghi_tol1_hours": dhi_gt_ghi_tol1,
        "bounds_summary": out_of_bounds,
        "solar_alignment": align,
    }


def _check_pvgis_tmy(path: Path, *, lat: float, lon: float) -> dict[str, Any]:
    raw = json.loads(path.read_text(encoding="utf-8"))
    offset_h = float(raw["inputs"]["location"]["irradiance_time_offset"])
    df, elev = load_pvgis_tmy_hourly(path)
    nans = int(df.isna().sum().sum())
    diffs = df.index.to_series().diff().dropna()
    gaps = int((diffs != pd.Timedelta(hours=1)).sum())
    dhi_gt_ghi = int((df["dhi_w_per_m2"] > df["ghi_w_per_m2"] + 1.0).sum())
    # Align check on nominal 2019 timestamps: note Pvgis TMY months stitch different years
    align = _solar_time_alignment(df, lat=lat, lon=lon, elev=elev, only_clear=True)
    return {
        "file": path.relative_to(REPO_ROOT).as_posix(),
        "rows": len(df),
        "expected_rows": 8760,
        "nan_count": nans,
        "timestamp_gaps_1h": gaps,
        "irradiance_time_offset_h": offset_h,
        "elevation_m": elev,
        "dhi_gt_ghi_tol1_hours": dhi_gt_ghi,
        "solar_alignment": align,
    }


def _check_erni_csv(path: Path) -> dict[str, Any]:
    df = pd.read_csv(path)
    counts = df["status"].value_counts().to_dict()
    empty_doc_date = int(df["document_date"].isna().sum())
    return {
        "file": path.relative_to(REPO_ROOT).as_posix(),
        "rows": len(df),
        "status_counts": {str(k): int(v) for k, v in counts.items()},
        "empty_document_date_rows": empty_doc_date,
    }


def _check_live_runs(
    live_dir: Path, *, fetch_sat_vs_fc: bool, lat: float, lon: float
) -> dict[str, Any]:
    ledger_path = live_dir / "history" / "daily-ledger.json"
    result: dict[str, Any] = {"present": ledger_path.is_file()}
    if not ledger_path.is_file():
        return result

    ledger = json.loads(ledger_path.read_text(encoding="utf-8"))
    rows = ledger.get("rows", [])
    dates = [r["date_local"] for r in rows]

    # Check parquet days and forecasts
    days_dir = live_dir / "history" / "days"
    fc_dir = live_dir / "history" / "forecasts"
    parquet_stats = []
    # Days of the current month live in history/days; complete months are compacted into
    # history/months/YYYY-MM.parquet (ADR 0037) and split back by Madrid local date here.
    day_frames: list[tuple[str, Any]] = []
    months_dir = live_dir / "history" / "months"
    for p in sorted(months_dir.glob("*.parquet")) if months_dir.is_dir() else []:
        month_df = pq.read_table(p).to_pandas()
        local = month_df.index.tz_convert("Europe/Madrid").date
        for day, part in month_df.groupby(local):
            day_frames.append((day.isoformat(), part))
    for p in sorted(days_dir.glob("*.parquet")):
        day_frames.append((p.stem, pq.read_table(p).to_pandas()))
    for day_iso, pdf in sorted(day_frames, key=lambda item: item[0]):
        parquet_stats.append(
            {
                "date": day_iso,
                "rows": len(pdf),
                "cols": len(pdf.columns),
                "nan_cells": int(pdf.isna().sum().sum()),
                "ghi_kwh_m2": round(float(pdf["ghi_w_per_m2"].sum() * 0.25 / 1000.0), 3),
                "pv_avail_mwh": round(float(pdf["p_pv_ac_available_mw"].sum() * 0.25), 3),
            }
        )

    fc_files = sorted(fc_dir.glob("*.json")) if fc_dir.is_dir() else []
    ledger_comparisons = []
    for r in rows:
        fc_mwh = r.get("pv_forecast_mwh")
        obs_mwh = r.get("pv_observed_mwh")
        err_mwh = None if fc_mwh is None else round(float(fc_mwh) - float(obs_mwh), 3)
        err_pct = (
            None
            if fc_mwh is None or obs_mwh == 0
            else round(100.0 * (float(fc_mwh) - float(obs_mwh)) / float(obs_mwh), 2)
        )
        ledger_comparisons.append(
            {
                "date_local": r["date_local"],
                "day_kind": r["day_kind"],
                "pv_forecast_mwh": fc_mwh,
                "pv_observed_mwh": obs_mwh,
                "forecast_minus_observed_mwh": err_mwh,
                "forecast_error_pct": err_pct,
                "revenue_rules_eur": r["revenue_rules_eur"],
                "revenue_mpc_eur": r["revenue_mpc_eur"],
                "revenue_perfect_eur": r["revenue_perfect_eur"],
                "forecast_error_eur": r["forecast_error_eur"],
            }
        )

    # Forecast JSON vs parquet actual on overlapping dates
    overlap_metrics = []
    for fc_path in fc_files:
        d_str = fc_path.stem
        pq_path = days_dir / f"{d_str}.parquet"
        if not pq_path.is_file():
            continue
        fc_doc = json.loads(fc_path.read_text(encoding="utf-8"))
        pdf = pd.read_parquet(pq_path)
        fc_s = pd.Series(
            fc_doc["p_pv_ac_available_mw"],
            index=pd.to_datetime(fc_doc["timestamps_utc"], utc=True),
        )
        act_s = pdf["p_pv_ac_available_mw"].copy()
        if "timestamp_utc" in pdf.columns:
            act_s.index = pd.to_datetime(pdf["timestamp_utc"], utc=True)
        else:
            act_s.index = pd.to_datetime(pdf.index, utc=True)
        joined = pd.DataFrame({"fc": fc_s, "act": act_s}).dropna()
        daylight = joined[(joined["fc"] > 0.1) | (joined["act"] > 0.1)]
        d_diff = daylight["fc"] - daylight["act"]
        overlap_metrics.append(
            {
                "date": d_str,
                "quarters": len(joined),
                "daylight_quarters": len(daylight),
                "fc_energy_mwh": round(float(joined["fc"].sum() * 0.25), 3),
                "act_energy_mwh": round(float(joined["act"].sum() * 0.25), 3),
                "daylight_mbe_mw": round(float(d_diff.mean()), 3),
                "daylight_mae_mw": round(float(d_diff.abs().mean()), 3),
                "daylight_rmse_mw": round(float(math.sqrt((d_diff**2).mean())), 3),
            }
        )

    sat_vs_fc_ghi = []
    if fetch_sat_vs_fc and dates:
        d_min = min(dates)
        d_max = max(dates)
        # Exclude today if incomplete; evaluate full observed days in ledger
        obs_dates = [r["date_local"] for r in rows if r["day_kind"] == "observed"]
        if obs_dates:
            s_d = (date.fromisoformat(min(obs_dates)) - timedelta(days=1)).isoformat()
            e_d = (date.fromisoformat(max(obs_dates)) + timedelta(days=1)).isoformat()
            r_sat = requests.get(
                SATELLITE_ARCHIVE_URL,
                params={
                    "latitude": lat,
                    "longitude": lon,
                    "start_date": s_d,
                    "end_date": e_d,
                    "hourly": "shortwave_radiation,direct_normal_irradiance,diffuse_radiation",
                    "models": "satellite_radiation_seamless",
                    "timezone": "UTC",
                },
                headers={"User-Agent": _UA},
                timeout=30,
            )
            r_sat.raise_for_status()
            r_fc = requests.get(
                HIST_FORECAST_URL,
                params={
                    "latitude": lat,
                    "longitude": lon,
                    "start_date": s_d,
                    "end_date": e_d,
                    "hourly": "shortwave_radiation,direct_normal_irradiance,diffuse_radiation",
                    "timezone": "UTC",
                },
                headers={"User-Agent": _UA},
                timeout=30,
            )
            r_fc.raise_for_status()
            sat_j = r_sat.json()["hourly"]
            fc_j = r_fc.json()["hourly"]
            idx_sat = pd.to_datetime(sat_j["time"], utc=True) - pd.Timedelta(hours=1)
            idx_fc = pd.to_datetime(fc_j["time"], utc=True) - pd.Timedelta(hours=1)
            df_sat = pd.DataFrame(
                {"ghi_sat": sat_j["shortwave_radiation"]}, index=idx_sat
            ).astype(float)
            df_fc = pd.DataFrame(
                {"ghi_fc": fc_j["shortwave_radiation"]}, index=idx_fc
            ).astype(float)
            merged = df_sat.join(df_fc, how="inner").dropna()
            merged["local_date"] = merged.index.tz_convert(MADRID_TZ).date.astype(str)
            for d_obs in sorted(obs_dates):
                sub = merged[merged["local_date"] == d_obs]
                dl = sub[(sub["ghi_sat"] > 0) | (sub["ghi_fc"] > 0)]
                diff_ghi = dl["ghi_fc"] - dl["ghi_sat"]
                sat_vs_fc_ghi.append(
                    {
                        "date": d_obs,
                        "daylight_hours": len(dl),
                        "sat_ghi_kwh_m2": round(float(sub["ghi_sat"].sum() / 1000.0), 3),
                        "fc_ghi_kwh_m2": round(float(sub["ghi_fc"].sum() / 1000.0), 3),
                        "mbe_fc_minus_sat_w_m2": round(float(diff_ghi.mean()), 2),
                        "mae_w_m2": round(float(diff_ghi.abs().mean()), 2),
                        "rmse_w_m2": round(float(math.sqrt((diff_ghi**2).mean())), 2),
                    }
                )
            sub_all = merged[merged["local_date"].isin(obs_dates)]
            dl_all = sub_all[(sub_all["ghi_sat"] > 0) | (sub_all["ghi_fc"] > 0)]
            d_all = dl_all["ghi_fc"] - dl_all["ghi_sat"]
            result["sat_vs_fc_ghi_summary"] = {
                "observed_days": len(obs_dates),
                "range": f"{d_min}..{d_max}",
                "daylight_hours": len(dl_all),
                "mbe_fc_minus_sat_w_m2": round(float(d_all.mean()), 2),
                "mae_w_m2": round(float(d_all.abs().mean()), 2),
                "rmse_w_m2": round(float(math.sqrt((d_all**2).mean())), 2),
            }

    result.update(
        {
            "ledger_rows": len(rows),
            "ledger_dates": dates,
            "parquet_days": parquet_stats,
            "forecast_snapshots": [f.stem for f in fc_files],
            "ledger_comparisons": ledger_comparisons,
            "forecast_vs_parquet_overlap": overlap_metrics,
            "sat_vs_fc_ghi_by_day": sat_vs_fc_ghi,
        }
    )
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description="Check data quality across repo datasets.")
    parser.add_argument("--live-runs-dir", type=Path, default=None)
    parser.add_argument("--fetch-sat-vs-fc", action="store_true")
    parser.add_argument("--json-out", type=Path, default=None)
    args = parser.parse_args()

    reg = load_registry()
    lat = float(reg.parameters["site.latitude_deg"].value)
    lon = float(reg.parameters["site.longitude_deg"].value)

    report: dict[str, Any] = {
        "omie_launch_day": _check_omie(REPO_ROOT / "data" / "market" / "omie_2026-05-26.csv", 96),
        "omie_year": _check_omie(
            REPO_ROOT / "data" / "market" / "omie_year_2025-12_2026-11.csv", 35040
        ),
        "weather_launch_day": _check_weather_csv(
            REPO_ROOT / "data" / "weather" / "open_meteo_merida_2026-05-26.csv",
            24,
            lat=lat,
            lon=lon,
            only_clear_align=False,
        ),
        "weather_year": _check_weather_csv(
            REPO_ROOT / "data" / "weather" / "open_meteo_merida_year_2025-12_2026-11.csv",
            8760,
            lat=lat,
            lon=lon,
            only_clear_align=True,
        ),
        "pvgis_tmy": _check_pvgis_tmy(
            REPO_ROOT / "data" / "weather" / "pvgis" / "pvgis_tmy_merida.json", lat=lat, lon=lon
        ),
        "erni_csv": _check_erni_csv(
            REPO_ROOT / "data" / "market" / "esios_erni_merida220_2025-12_2026-11.csv"
        ),
    }

    if args.live_runs_dir is not None:
        report["live_runs"] = _check_live_runs(
            args.live_runs_dir,
            fetch_sat_vs_fc=args.fetch_sat_vs_fc,
            lat=lat,
            lon=lon,
        )

    if args.json_out is not None:
        args.json_out.parent.mkdir(parents=True, exist_ok=True)
        args.json_out.write_text(json.dumps(report, indent=2), encoding="utf-8")

    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
