"""Offline tests for OMIE parser, Open-Meteo parser, Ineichen alignment and day selection (T7)."""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

import pandas as pd
import pytest

from vega.data.day_selection import (
    compute_hourly_ineichen_ghi,
    evaluate_days,
    format_candidates_table,
)
from vega.data.omie import parse_marginalpdbc
from vega.data.weather import parse_open_meteo_hourly

MADRID = ZoneInfo("Europe/Madrid")


def _build_omie_text(day: date, pt_prices: list[float], es_prices: list[float]) -> str:
    lines = ["MARGINALPDBC;"]
    for idx, (pt, es) in enumerate(zip(pt_prices, es_prices, strict=True), 1):
        lines.append(f"{day.year};{day.month:02d};{day.day:02d};{idx};{pt};{es};")
    lines.append("*")
    return "\n".join(lines) + "\n"


def test_parse_marginalpdbc_normal_day_and_spain_column() -> None:
    """Column 5 (index 5) is Spain, column 4 (index 4) is Portugal (verified on 2026-04-12)."""
    day = date(2026, 4, 12)
    pt = [10.0] * 96
    es = [10.0] * 96
    pt[81] = 27.88
    es[81] = 35.00
    df = parse_marginalpdbc(_build_omie_text(day, pt, es))
    assert len(df) == 96
    assert str(df.index.tz) == "UTC"
    # Period 82 on a CEST day (UTC+2) starts at 20:15 local = 18:15 UTC.
    ts = pd.Timestamp("2026-04-12T18:15:00Z")
    assert df.loc[ts, "price_pt_eur_per_mwh"] == pytest.approx(27.88)
    assert df.loc[ts, "price_es_eur_per_mwh"] == pytest.approx(35.00)


def test_parse_marginalpdbc_spring_dst_92_quarters() -> None:
    """2026-03-29 is Spain spring DST (23 h = 92 quarters); 02:00 jumps to 03:00."""
    day = date(2026, 3, 29)
    prices = [float(i) for i in range(92)]
    df = parse_marginalpdbc(_build_omie_text(day, prices, prices))
    assert len(df) == 92
    local_hours = df.index.tz_convert(MADRID).hour.unique().tolist()
    assert 2 not in local_hours
    assert local_hours[0] == 0
    assert local_hours[-1] == 23


def test_parse_open_meteo_hourly_preceding_hour_convention() -> None:
    """Open-Meteo timestamp t represents the preceding hour [t - 1 h, t]."""
    payload = {
        "elevation": 218.0,
        "utc_offset_seconds": 0,
        "hourly": {
            "time": ["2026-04-15T12:00", "2026-04-15T13:00"],
            "shortwave_radiation": [857.0, 886.0],
            "direct_normal_irradiance": [816.5, 826.9],
            "diffuse_radiation": [163.0, 165.0],
            "temperature_2m": [22.4, 23.6],
            "wind_speed_10m": [2.2, 3.2],
        },
    }
    df, elev = parse_open_meteo_hourly(payload)
    assert elev == pytest.approx(218.0)
    assert df.index[0] == pd.Timestamp("2026-04-15T11:00:00Z")
    assert df.index[1] == pd.Timestamp("2026-04-15T12:00:00Z")
    assert df.loc[pd.Timestamp("2026-04-15T12:00:00Z"), "ghi_w_per_m2"] == pytest.approx(886.0)


def test_parse_open_meteo_rejects_non_utc() -> None:
    with pytest.raises(ValueError, match="UTC"):
        parse_open_meteo_hourly({"utc_offset_seconds": 3600, "hourly": {}})


def _synthetic_day(
    day: date,
    *,
    midday_prices: list[float],
    evening_peak: float,
    csi_scale: float = 0.96,
    hour_14_scale: float | None = None,
) -> tuple[pd.DataFrame, pd.DataFrame, pd.Series]:
    """Build synthetic UTC prices, weather and Ineichen series for one local day."""
    assert len(midday_prices) == 16
    start_utc = datetime(day.year, day.month, day.day, 0, 0, tzinfo=MADRID).astimezone(UTC)
    next_d = day + timedelta(days=1)
    end_utc = datetime(next_d.year, next_d.month, next_d.day, 0, 0, tzinfo=MADRID).astimezone(UTC)

    p_idx = pd.date_range(start_utc, end_utc, freq="15min", inclusive="left")
    es_vals: list[float] = []
    mid_cursor = 0
    for ts in p_idx:
        local_h = ts.tz_convert(MADRID).hour
        if 12 <= local_h < 16:
            es_vals.append(midday_prices[mid_cursor])
            mid_cursor += 1
        elif local_h == 21 and ts.minute == 0:
            es_vals.append(evening_peak)
        else:
            es_vals.append(30.0)
    prices_df = pd.DataFrame(
        {"period_index": range(1, len(p_idx) + 1), "price_es_eur_per_mwh": es_vals},
        index=pd.DatetimeIndex(p_idx, name="timestamp_utc"),
    )

    w_idx = pd.date_range(start_utc, end_utc, freq="1h", inclusive="left")
    ineichen = compute_hourly_ineichen_ghi(
        w_idx, latitude_deg=38.92, longitude_deg=-6.34, elevation_m=218.0
    )
    ghi_meas = ineichen * csi_scale
    if hour_14_scale is not None:
        for ts in w_idx:
            if ts.tz_convert(MADRID).hour == 14:
                ghi_meas.loc[ts] = ineichen.loc[ts] * hour_14_scale
    weather_df = pd.DataFrame(
        {
            "ghi_w_per_m2": ghi_meas.to_numpy(dtype=float),
            "dni_w_per_m2": 0.0,
            "dhi_w_per_m2": 0.0,
            "temp_air_c": 22.0,
            "wind_speed_m_per_s": 2.0,
        },
        index=w_idx,
    )
    return prices_df, weather_df, ineichen


def test_evaluate_days_strict_ranking_and_earliest_tiebreak() -> None:
    """Strict 16/16 filter, cloud rejection (hour 14 < 0.80) and earliest-date tiebreak."""
    d1 = date(2026, 4, 10)  # valid, spread = 100 - (-1) = 101
    d2 = date(2026, 4, 11)  # valid, exact tie spread = 101 -> d1 must win
    d3 = date(2026, 4, 12)  # higher spread 140, but 14:00 cloud dip (0.75 < 0.80) -> rejected
    d4 = date(2026, 4, 13)  # higher spread 130, only 15/16 quarters <= 0 -> rejected in strict

    packs = [
        _synthetic_day(d1, midday_prices=[-1.0] * 16, evening_peak=100.0, csi_scale=0.95),
        _synthetic_day(d2, midday_prices=[-1.0] * 16, evening_peak=100.0, csi_scale=0.96),
        _synthetic_day(
            d3, midday_prices=[-2.0] * 16, evening_peak=138.0, csi_scale=0.97, hour_14_scale=0.75
        ),
        _synthetic_day(d4, midday_prices=[-1.0] * 15 + [0.5], evening_peak=130.0, csi_scale=0.96),
    ]
    prices = pd.concat([p[0] for p in packs])
    weather = pd.concat([p[1] for p in packs])
    ineichen = pd.concat([p[2] for p in packs])

    res = evaluate_days(
        prices_df=prices,
        weather_df=weather,
        ineichen_ghi_w_per_m2=ineichen,
        start_date=d1,
        end_date=d4,
        latitude_deg=38.92,
        longitude_deg=-6.34,
        elevation_m=218.0,
    )
    assert res.relaxed_price_rule is False
    assert [c.day for c in res.qualifying] == [d1, d2]
    assert res.qualifying[0].spread_eur_per_mwh == pytest.approx(101.0)
    md = format_candidates_table(res, top_n=5)
    assert "ESTRICTA" in md
    assert "2026-04-10" in md


def test_evaluate_days_relaxes_only_price_when_no_strict_match() -> None:
    """When zero days hit 16/16 <= 0, relax ONLY price to >= 12/16 (clear-sky stays strict)."""
    d1 = date(2026, 5, 1)  # 13/16 <= 0, clear sky -> qualifies under relaxed rule
    d2 = date(2026, 5, 2)  # 11/16 <= 0, clear sky -> rejected even under relaxed rule
    d3 = date(2026, 5, 3)  # 14/16 <= 0, cloudy (0.85 < 0.90) -> rejected (clear sky never relaxed)

    packs = [
        _synthetic_day(d1, midday_prices=[0.0] * 13 + [1.0] * 3, evening_peak=90.0, csi_scale=0.94),
        _synthetic_day(
            d2, midday_prices=[0.0] * 11 + [1.0] * 5, evening_peak=150.0, csi_scale=0.95
        ),
        _synthetic_day(
            d3, midday_prices=[0.0] * 14 + [1.0] * 2, evening_peak=140.0, csi_scale=0.85
        ),
    ]
    prices = pd.concat([p[0] for p in packs])
    weather = pd.concat([p[1] for p in packs])
    ineichen = pd.concat([p[2] for p in packs])

    res = evaluate_days(
        prices_df=prices,
        weather_df=weather,
        ineichen_ghi_w_per_m2=ineichen,
        start_date=d1,
        end_date=d3,
        latitude_deg=38.92,
        longitude_deg=-6.34,
        elevation_m=218.0,
    )
    assert res.relaxed_price_rule is True
    assert [c.day for c in res.qualifying] == [d1]
    assert "RELAJADA" in format_candidates_table(res, top_n=5)


def test_published_launch_day_datasets_match_selection_criterion() -> None:
    """Verify committed 2026-05-26 CSVs and SOURCE.md files reproduce the #1 T7 candidate."""
    from vega.registry.check import REPO_ROOT

    market_csv = REPO_ROOT / "data" / "market" / "omie_2026-05-26.csv"
    weather_csv = REPO_ROOT / "data" / "weather" / "open_meteo_merida_2026-05-26.csv"
    assert market_csv.is_file()
    assert weather_csv.is_file()
    assert (market_csv.parent / "SOURCE.md").is_file()
    assert (weather_csv.parent / "SOURCE.md").is_file()

    prices_df = pd.read_csv(market_csv, index_col="timestamp_utc", parse_dates=True)
    weather_df = pd.read_csv(weather_csv, index_col="interval_start_utc", parse_dates=True)
    assert len(prices_df) == 96
    assert len(weather_df) == 24
    elevation_m = float(weather_df["elevation_m"].iloc[0])
    ineichen = compute_hourly_ineichen_ghi(
        weather_df.index,
        latitude_deg=38.92,
        longitude_deg=-6.34,
        elevation_m=elevation_m,
    )
    launch = date(2026, 5, 26)
    res = evaluate_days(
        prices_df=prices_df,
        weather_df=weather_df,
        ineichen_ghi_w_per_m2=ineichen,
        start_date=launch,
        end_date=launch,
        latitude_deg=38.92,
        longitude_deg=-6.34,
        elevation_m=elevation_m,
    )
    assert res.relaxed_price_rule is False
    assert len(res.qualifying) == 1
    cand = res.qualifying[0]
    assert cand.day == launch
    assert cand.midday_nonpositive_quarters == 16
    assert cand.evening_max_eur_per_mwh == pytest.approx(167.20, abs=0.01)
    assert cand.spread_eur_per_mwh == pytest.approx(167.27, abs=0.02)
    assert cand.daily_clear_sky_index >= 0.90
    assert cand.min_hourly_csi_10_17 >= 0.80
