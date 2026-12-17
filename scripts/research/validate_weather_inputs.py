"""Cross-check the input weather of the annual run against independent sources (ADR 0040).

- GHI of ``data/weather/open_meteo_merida_year_*.csv`` (ERA5 via Open-Meteo) against CAMS solar
  radiation time-series (satellite, Copernicus ADS), hourly.
- Daily mean air temperature against the nearest AEMET climatological station.
- Spanish imbalance prices (ENTSO-E 17.1.G) for the same period, only summarised: they are context
  for the balancing study, not an input of the model.

Raw downloads stay in ``data/cache/validation/`` (git-ignored). Only the metrics are written, to
``data/validation/input_crosscheck.json``. Keys are read from the environment or ``.env``
(``AEMET_API_KEY``, ``CAMS_ADS_KEY``/``CAMS_ADS_URL``, ``ENTSOE_API_KEY``) and never printed.

Usage (from the repository root)::

    engine\\.venv\\Scripts\\python.exe scripts/research/validate_weather_inputs.py [--skip cams]
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd
import yaml

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "engine"))

from vega.data import aemet, cams_radiation, entsoe
from vega.data.secrets import load_dotenv

CACHE = ROOT / "data" / "cache" / "validation"
OUT = ROOT / "data" / "validation" / "input_crosscheck.json"
MADRID = ZoneInfo("Europe/Madrid")
KEYS = ("AEMET_API_KEY", "CAMS_ADS_KEY", "CAMS_ADS_URL", "ENTSOE_API_KEY")


def _site() -> tuple[float, float]:
    reg = yaml.safe_load((ROOT / "data" / "registry" / "site.yaml").read_text("utf-8"))
    return float(reg["site.latitude_deg"]["value"]), float(
        reg["site.longitude_deg"]["value"]
    )


def _weather() -> tuple[Path, pd.DataFrame]:
    path = max((ROOT / "data" / "weather").glob("open_meteo_merida_year_*.csv"))
    df = pd.read_csv(path)
    df["interval_start_utc"] = pd.to_datetime(df["interval_start_utc"], utc=True)
    return path, df


def _metrics(model: pd.Series, ref: pd.Series) -> dict[str, float | int]:
    pair = pd.concat([model, ref], axis=1, keys=["m", "r"]).dropna()
    diff = pair["m"] - pair["r"]
    return {
        "n": len(pair),
        "bias": round(float(diff.mean()), 3),
        "rmse": round(float(math.sqrt((diff**2).mean())), 3),
        "mean_reference": round(float(pair["r"].mean()), 3),
        "r": round(float(np.corrcoef(pair["m"], pair["r"])[0, 1]), 4),
    }


def check_cams(
    wx: pd.DataFrame, lat: float, lon: float, start: date, end: date
) -> dict[str, Any]:
    target = CACHE / f"cams_{start}_{end}.csv"
    if target.is_file():
        cams = cams_radiation.parse_csv(target.read_text("utf-8"))
    else:
        cams = cams_radiation.fetch(lat, lon, start, end, target)
    hourly = (
        cams.set_index("interval_start_utc")["ghi_w_per_m2"]
        .resample("1h")
        .mean()
        .rename("cams")
    )
    ours = wx.set_index("interval_start_utc")["ghi_w_per_m2"].rename("ours")
    day = ours.index.intersection(hourly.index)
    sunlit = day[(ours.loc[day] > 0) | (hourly.loc[day] > 0)]
    out = _metrics(ours.loc[sunlit], hourly.loc[sunlit])
    ours_kwh = float(ours.loc[day].sum()) / 1000  # literal-ok: W·h -> kW·h
    cams_kwh = float(hourly.loc[day].sum()) / 1000  # literal-ok: W·h -> kW·h
    out.update(
        {
            "unit": "W/m2 (hourly mean, hours with sun in either series)",
            "annual_kwh_per_m2_ours": round(ours_kwh, 1),
            "annual_kwh_per_m2_cams": round(cams_kwh, 1),
            "annual_ratio_ours_over_cams": round(ours_kwh / cams_kwh, 4),
        }
    )
    return out


def check_aemet(
    wx: pd.DataFrame, lat: float, lon: float, start: date, end: date
) -> dict[str, Any]:
    station = aemet.nearest_station(aemet.fetch_inventory(), lat, lon)
    idema = str(station["indicativo"])
    daily, meta = aemet.fetch_daily(idema, start, end, cache_dir=CACHE)
    missing = sorted(aemet.missing_fields(meta))
    local_day = wx["interval_start_utc"].dt.tz_convert(MADRID).dt.date
    ours = wx.groupby(local_day)["temp_air_c"].mean().rename("ours")
    ref = daily.set_index("date")["temp_mean_c"].rename("aemet")
    out: dict[str, Any] = _metrics(ours, ref)
    out.update(
        {
            "unit": "degC (daily mean)",
            "station": {
                "indicativo": idema,
                "nombre": station.get("nombre"),
                "latitud": station.get("latitud"),
                "longitud": station.get("longitud"),
                "altitud": station.get("altitud"),
            },
            "fields_missing_from_metadatos": missing,
        }
    )
    return out


def check_entsoe(start: date, end: date) -> dict[str, Any]:
    t0 = datetime(start.year, start.month, start.day, tzinfo=MADRID).astimezone(UTC)
    t1 = datetime(end.year, end.month, end.day, tzinfo=MADRID).astimezone(
        UTC
    ) + timedelta(days=1)
    prices = entsoe.fetch_imbalance_prices(t0, t1)
    CACHE.mkdir(parents=True, exist_ok=True)
    prices.to_parquet(
        CACHE / f"entsoe_es_imbalance_prices_{start}_{end}.parquet", index=False
    )
    by_cat = prices.groupby("category")["price_eur_per_mwh"]
    return {
        "control_area": entsoe.SPAIN_CONTROL_AREA,
        "rows": len(prices),
        "resolutions_min": sorted(int(r) for r in prices["resolution_min"].unique()),
        "by_category": {
            str(cat): {
                "n": int(s.size),
                "mean": round(float(s.mean()), 2),
                "p05": round(float(s.quantile(0.05)), 2),  # literal-ok: percentile
                "p95": round(float(s.quantile(0.95)), 2),  # literal-ok: percentile
                "share_negative": round(float((s < 0).mean()), 4),
            }
            for cat, s in by_cat
        },
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--skip", action="append", default=[], choices=["cams", "aemet", "entsoe"]
    )
    args = ap.parse_args()
    load_dotenv(ROOT / ".env", KEYS)
    lat, lon = _site()
    path, wx = _weather()
    local = wx["interval_start_utc"].dt.tz_convert(MADRID).dt.date
    start, end = local.min(), local.max()
    report: dict[str, Any] = {
        "generated_utc": datetime.now(UTC).isoformat(timespec="seconds"),
        "input_weather": path.relative_to(ROOT).as_posix(),
        "period_local": [start.isoformat(), end.isoformat()],
        "site": {"latitude_deg": lat, "longitude_deg": lon},
        "sources": {
            "cams": "CAMS solar radiation time-series, DOI 10.24381/5cab0912 (CC BY)",
            "aemet": "AEMET OpenData, valores climatologicos diarios (© AEMET)",
            "entsoe": "ENTSO-E Transparency Platform, 17.1.G Imbalance prices (CC BY 4.0)",
        },
    }
    checks = {"cams": check_cams, "aemet": check_aemet}
    for name, fn in checks.items():
        if name not in args.skip:
            report[f"ghi_vs_{name}" if name == "cams" else f"temp_vs_{name}"] = fn(
                wx, lat, lon, start, end
            )
    if "entsoe" not in args.skip:
        report["imbalance_prices_es"] = check_entsoe(start, end)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", "utf-8")
    print(f"wrote {OUT.relative_to(ROOT).as_posix()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
