"""Launch-day selection following the published criterion (docs/DAY_SELECTION.md).

Exact criterion (docs/HANDOFF.md §2 & docs/DAY_SELECTION.md):
- Period: 2026-03-21 to 2026-06-21 (inclusive).
- Price: OMIE day-ahead, Spain zone, 15 min; all 16 quarters in 12:00-16:00 (local Europe/Madrid)
  <= 0 EUR/MWh.
- Clear sky: daily index sum(GHI_measured) / sum(GHI_Ineichen) from sunrise to sunset >= 0.90,
  and no hourly value between 10:00 and 17:00 (local Europe/Madrid) below 0.80.
- Spread: max price in 19:00-23:00 minus mean price in 12:00-16:00 (local time); highest wins,
  earliest date breaks ties.
- Relaxation: if no day meets all conditions, relax ONLY the price rule to >= 12 of 16 quarters
  <= 0 EUR/MWh and report that relaxation explicitly.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd
import pvlib

from vega.data.omie import MADRID_TZ, fetch_omie_range
from vega.data.weather import fetch_open_meteo_hourly
from vega.registry.check import DEFAULT_ADR_DIR, DEFAULT_REGISTRY_DIR, REPO_ROOT, load_registry

DEFAULT_START_DATE = date(2026, 3, 21)
DEFAULT_END_DATE = date(2026, 6, 21)
DEFAULT_CACHE_DIR = REPO_ROOT / "data" / "cache"

# Published selection criterion thresholds (docs/DAY_SELECTION.md).
MIDDAY_START_HOUR = 12
MIDDAY_END_HOUR = 16
EVENING_START_HOUR = 19
EVENING_END_HOUR = 23
CLEAR_SKY_CHECK_START_HOUR = 10
CLEAR_SKY_CHECK_END_HOUR = 17
STRICT_NONPOSITIVE_QUARTERS = 16
RELAXED_NONPOSITIVE_QUARTERS = 12
MIN_DAILY_CLEAR_SKY_INDEX = 0.90  # literal-ok: DAY_SELECTION.md criterion
MIN_HOURLY_CLEAR_SKY_INDEX = 0.80  # literal-ok: DAY_SELECTION.md criterion


@dataclass(frozen=True)
class DayCandidate:
    day: date
    spread_eur_per_mwh: float
    evening_max_eur_per_mwh: float
    midday_mean_eur_per_mwh: float
    midday_min_eur_per_mwh: float
    midday_nonpositive_quarters: int
    daily_clear_sky_index: float
    min_hourly_csi_10_17: float
    ghi_measured_kwh_per_m2: float
    ghi_ineichen_kwh_per_m2: float
    passes_strict_price: bool
    passes_relaxed_price: bool
    passes_clear_sky: bool


@dataclass(frozen=True)
class DaySelectionResult:
    start_date: date
    end_date: date
    latitude_deg: float
    longitude_deg: float
    elevation_m: float
    registry_hash: str
    relaxed_price_rule: bool
    all_days: tuple[DayCandidate, ...]
    qualifying: tuple[DayCandidate, ...]


def compute_hourly_ineichen_ghi(
    interval_starts_utc: pd.DatetimeIndex,
    *,
    latitude_deg: float,
    longitude_deg: float,
    elevation_m: float,
) -> pd.Series:
    """Compute hourly mean Ineichen clear-sky GHI over each ``[t, t + 1 h]`` window.

    Uses 1-minute sampling averaged across each hour so the integral matches Open-Meteo's
    preceding-hour mean ``shortwave_radiation`` without phase bias.

    References:
        [pvlib-0.16.1] pvlib.location.Location.get_clearsky
        [ineichen2002] cielo despejado de Ineichen-Perez
    """
    if interval_starts_utc.empty:
        return pd.Series(dtype=float, index=interval_starts_utc, name="ghi_ineichen_w_per_m2")

    t_min = interval_starts_utc.min()
    t_max = interval_starts_utc.max() + pd.Timedelta(hours=1)
    # Midpoint of each 1-minute subinterval (t + 0.5 min .. t + 59.5 min) for midpoint quadrature.
    fine_index = pd.date_range(
        t_min + pd.Timedelta(seconds=30),
        t_max - pd.Timedelta(seconds=30),
        freq="1min",
        tz="UTC",
    )
    location = pvlib.location.Location(
        latitude=latitude_deg,
        longitude=longitude_deg,
        tz="UTC",
        altitude=elevation_m,
    )
    cs = location.get_clearsky(fine_index, model="ineichen")
    hourly_mean = cs["ghi"].resample("1h", label="left", closed="left").mean()
    aligned = hourly_mean.reindex(interval_starts_utc).astype(float)
    aligned.name = "ghi_ineichen_w_per_m2"
    return aligned


def evaluate_days(
    *,
    prices_df: pd.DataFrame,
    weather_df: pd.DataFrame,
    ineichen_ghi_w_per_m2: pd.Series,
    start_date: date,
    end_date: date,
    latitude_deg: float,
    longitude_deg: float,
    elevation_m: float,
    registry_hash: str = "",
    tz: ZoneInfo = MADRID_TZ,
) -> DaySelectionResult:
    """Evaluate all days in ``[start_date, end_date]`` against the published selection criterion."""
    prices_local = prices_df.copy()
    local_idx_p = prices_local.index.tz_convert(tz)
    prices_local["local_date"] = local_idx_p.date
    prices_local["local_hour"] = local_idx_p.hour

    weather_local = weather_df.copy()
    weather_local["ghi_ineichen_w_per_m2"] = ineichen_ghi_w_per_m2.reindex(weather_local.index)
    local_idx_w = weather_local.index.tz_convert(tz)
    weather_local["local_date"] = local_idx_w.date
    weather_local["local_hour"] = local_idx_w.hour

    candidates: list[DayCandidate] = []
    for day in pd.date_range(start_date, end_date, freq="D").date:
        p_day = prices_local[prices_local["local_date"] == day]
        w_day = weather_local[weather_local["local_date"] == day]
        if p_day.empty or w_day.empty:
            continue

        midday = p_day[
            (p_day["local_hour"] >= MIDDAY_START_HOUR) & (p_day["local_hour"] < MIDDAY_END_HOUR)
        ]
        evening = p_day[
            (p_day["local_hour"] >= EVENING_START_HOUR) & (p_day["local_hour"] < EVENING_END_HOUR)
        ]
        if len(midday) != STRICT_NONPOSITIVE_QUARTERS or len(evening) != 16:
            raise ValueError(
                f"Incomplete price windows on {day}: midday={len(midday)}, evening={len(evening)}"
            )

        midday_prices = midday["price_es_eur_per_mwh"]
        evening_prices = evening["price_es_eur_per_mwh"]
        midday_nonpositive = int((midday_prices <= 0.0).sum())
        midday_mean = float(midday_prices.mean())
        midday_min = float(midday_prices.min())
        evening_max = float(evening_prices.max())
        spread = evening_max - midday_mean

        # Daylight hours ("orto a ocaso"): hours with positive clear-sky irradiance.
        daylight = w_day[w_day["ghi_ineichen_w_per_m2"] > 0.0]
        ghi_meas_sum = float(daylight["ghi_w_per_m2"].sum())
        ghi_cs_sum = float(daylight["ghi_ineichen_w_per_m2"].sum())
        daily_csi = ghi_meas_sum / ghi_cs_sum if ghi_cs_sum > 0.0 else 0.0

        # Every hourly interval within 10:00-17:00 local time ([10:00,11:00) .. [16:00,17:00)).
        core_hours = w_day[
            (w_day["local_hour"] >= CLEAR_SKY_CHECK_START_HOUR)
            & (w_day["local_hour"] < CLEAR_SKY_CHECK_END_HOUR)
        ]
        if len(core_hours) != (CLEAR_SKY_CHECK_END_HOUR - CLEAR_SKY_CHECK_START_HOUR):
            raise ValueError(f"Incomplete 10:00-17:00 weather window on {day}: {len(core_hours)} h")
        hourly_csi = core_hours["ghi_w_per_m2"].to_numpy(dtype=float) / core_hours[
            "ghi_ineichen_w_per_m2"
        ].to_numpy(dtype=float)
        min_hourly_csi = float(np.min(hourly_csi))

        passes_strict = midday_nonpositive >= STRICT_NONPOSITIVE_QUARTERS
        passes_relaxed = midday_nonpositive >= RELAXED_NONPOSITIVE_QUARTERS
        passes_clear_sky = (
            daily_csi >= MIN_DAILY_CLEAR_SKY_INDEX and min_hourly_csi >= MIN_HOURLY_CLEAR_SKY_INDEX
        )

        candidates.append(
            DayCandidate(
                day=day,
                spread_eur_per_mwh=spread,
                evening_max_eur_per_mwh=evening_max,
                midday_mean_eur_per_mwh=midday_mean,
                midday_min_eur_per_mwh=midday_min,
                midday_nonpositive_quarters=midday_nonpositive,
                daily_clear_sky_index=daily_csi,
                min_hourly_csi_10_17=min_hourly_csi,
                ghi_measured_kwh_per_m2=ghi_meas_sum / 1000.0,
                ghi_ineichen_kwh_per_m2=ghi_cs_sum / 1000.0,
                passes_strict_price=passes_strict,
                passes_relaxed_price=passes_relaxed,
                passes_clear_sky=passes_clear_sky,
            )
        )

    strict_matches = [c for c in candidates if c.passes_strict_price and c.passes_clear_sky]
    if strict_matches:
        qualifying = strict_matches
        relaxed = False
    else:
        qualifying = [c for c in candidates if c.passes_relaxed_price and c.passes_clear_sky]
        relaxed = True

    # Highest spread wins; earliest date breaks exact ties (docs/DAY_SELECTION.md).
    qualifying.sort(key=lambda c: (-round(c.spread_eur_per_mwh, 9), c.day))

    return DaySelectionResult(
        start_date=start_date,
        end_date=end_date,
        latitude_deg=latitude_deg,
        longitude_deg=longitude_deg,
        elevation_m=elevation_m,
        registry_hash=registry_hash,
        relaxed_price_rule=relaxed,
        all_days=tuple(candidates),
        qualifying=tuple(qualifying),
    )


def run_day_selection(
    *,
    start_date: date = DEFAULT_START_DATE,
    end_date: date = DEFAULT_END_DATE,
    cache_dir: Path = DEFAULT_CACHE_DIR,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
    refresh: bool = False,
) -> DaySelectionResult:
    """Load site coordinates from data/registry/, fetch OMIE + Open-Meteo, and rank days."""
    reg = load_registry(registry_dir, adr_dir)
    if not reg.ok:
        raise ValueError(f"Invalid registry: {[str(i) for i in reg.issues]}")

    lat_val = reg.parameters["site.latitude_deg"].value
    lon_val = reg.parameters["site.longitude_deg"].value
    if not isinstance(lat_val, int | float) or not isinstance(lon_val, int | float):
        raise ValueError("site.latitude_deg and site.longitude_deg must be numeric")
    lat = float(lat_val)
    lon = float(lon_val)

    prices_df = fetch_omie_range(start_date, end_date, cache_dir=cache_dir, refresh=refresh)
    weather_df, elevation_m = fetch_open_meteo_hourly(
        latitude_deg=lat,
        longitude_deg=lon,
        start_date=start_date,
        end_date=end_date,
        cache_dir=cache_dir,
        refresh=refresh,
    )
    ineichen_ghi = compute_hourly_ineichen_ghi(
        weather_df.index,
        latitude_deg=lat,
        longitude_deg=lon,
        elevation_m=elevation_m,
    )
    return evaluate_days(
        prices_df=prices_df,
        weather_df=weather_df,
        ineichen_ghi_w_per_m2=ineichen_ghi,
        start_date=start_date,
        end_date=end_date,
        latitude_deg=lat,
        longitude_deg=lon,
        elevation_m=elevation_m,
        registry_hash=reg.registry_hash,
    )


def format_candidates_table(result: DaySelectionResult, *, top_n: int = 5) -> str:
    """Format the top candidate days as a Markdown table."""
    price_rule = (
        "RELAJADA (>=12/16 cuartos <= 0)"
        if result.relaxed_price_rule
        else "ESTRICTA (16/16 cuartos <= 0)"
    )
    lines = [
        f"Periodo: {result.start_date} a {result.end_date} ({len(result.all_days)} días evaluados)",
        f"Ubicación: {result.latitude_deg:.2f}° N, {result.longitude_deg:.2f}° E, "
        f"altitud Open-Meteo {result.elevation_m:.0f} m",
        f"Regla de precio aplicada: {price_rule}",
        f"Días que cumplen: {len(result.qualifying)}",
        "",
        "| # | Fecha | Diferencial (€/MWh) | Máx 19-23 (€/MWh) | Media 12-16 (€/MWh) | "
        "Cuartos <= 0 (12-16) | Índice cielo diario | Mín horario 10-17 | GHI med/cs (kWh/m²) |",
        "|---:|---|---:|---:|---:|---:|---:|---:|---|",
    ]
    for rank, cand in enumerate(result.qualifying[:top_n], 1):
        lines.append(
            f"| {rank} | {cand.day.isoformat()} | {cand.spread_eur_per_mwh:.2f} | "
            f"{cand.evening_max_eur_per_mwh:.2f} | {cand.midday_mean_eur_per_mwh:.2f} | "
            f"{cand.midday_nonpositive_quarters}/16 | {cand.daily_clear_sky_index:.3f} | "
            f"{cand.min_hourly_csi_10_17:.3f} | "
            f"{cand.ghi_measured_kwh_per_m2:.2f} / {cand.ghi_ineichen_kwh_per_m2:.2f} |"
        )
    return "\n".join(lines)
