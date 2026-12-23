"""Satellite radiation of 10 minutes by quarters of an hour (VALIDATION §2.13, ADR 0047)."""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from typing import Any

import numpy as np
import pandas as pd
import pytest
from live_fixtures import LAT, LON, load_fixture

from vega.data.live_weather import (
    FORECAST_URL,
    RADIATION_VARS,
    LiveWeather,
    RealDayKind,
    SatelliteResolution,
    fetch_live_weather,
    local_day_bounds_utc,
    parse_hourly,
)
from vega.data.satellite_native import NativeUnavailableError, parse_native, to_quarters

COLUMNS = {
    "shortwave_radiation": "ghi_w_per_m2",
    "direct_normal_irradiance": "dni_w_per_m2",
    "diffuse_radiation": "dhi_w_per_m2",
}
RADIATION = list(COLUMNS.values())
DAY = date(2026, 12, 22)
#: The recorded answers were downloaded on 2026-12-23 at 21:24 UTC.
NOW = datetime(2026, 12, 23, 21, 24, tzinfo=UTC)
REL = 1e-9


def _native() -> pd.DataFrame:
    frame, step = parse_native(load_fixture("satellite_native_2026-12-22.json"), COLUMNS)
    assert step == 10
    return frame


def _payload(frame: pd.DataFrame, step_min: int) -> dict[str, Any]:
    labels = frame.index + pd.Timedelta(minutes=step_min)
    return {
        "utc_offset_seconds": 0,
        "elevation": 218.0,
        "hourly": {
            "time": [t.strftime("%Y-%m-%dT%H:%M") for t in labels],
            **{
                v: [None if np.isnan(x) else float(x) for x in frame[c]] for v, c in COLUMNS.items()
            },
        },
    }


def test_every_half_hour_keeps_its_energy() -> None:
    native = _native().loc[:"2026-12-23T18:00Z"]
    quarters = to_quarters(native)
    before = native.resample("30min").sum() * 10.0
    after = quarters.resample("30min").sum() * 15.0
    pd.testing.assert_frame_equal(after, before, check_freq=False, check_names=False, rtol=REL)
    day = slice(*local_day_bounds_utc(DAY))
    assert quarters.loc[day, "ghi_w_per_m2"].sum() > 0.0
    for start, n in ((native.index[0], 144), (native.index[144], 144)):
        end = start + pd.Timedelta(minutes=10 * n)
        energy = native[(native.index >= start) & (native.index < end)].sum() / 6
        resampled = quarters[(quarters.index >= start) & (quarters.index < end)].sum() / 4
        np.testing.assert_allclose(resampled, energy, rtol=REL)


def test_random_series_keep_their_energy_and_their_range() -> None:
    rng = np.random.default_rng(47)
    for _ in range(20):
        index = pd.date_range("2026-10-24T22:00Z", periods=150, freq="10min")
        native = pd.DataFrame(rng.uniform(0.0, 900.0, (150, 3)), index=index, columns=RADIATION)
        quarters = to_quarters(native)
        assert len(quarters) == 100
        np.testing.assert_allclose(quarters.sum() * 15.0, native.sum() * 10.0, rtol=REL)
        blocks = np.repeat(np.arange(50), 3)
        lo, hi = native.groupby(blocks).min(), native.groupby(blocks).max()
        for part in (quarters.iloc[0::2], quarters.iloc[1::2]):
            assert (part.to_numpy() >= lo.to_numpy() - 1e-9).all()
            assert (part.to_numpy() <= hi.to_numpy() + 1e-9).all()


def test_a_constant_series_and_one_of_15_minutes_stay_as_they_are() -> None:
    index = pd.date_range("2026-12-22T00:00Z", periods=6, freq="10min")
    flat = to_quarters(pd.DataFrame({c: 321.7 for c in RADIATION}, index=index))
    np.testing.assert_allclose(flat, 321.7, rtol=REL)
    index = pd.date_range("2026-12-22T00:00Z", periods=4, freq="15min")
    frame = pd.DataFrame({c: [1.0, 2.0, 3.0, 4.0] for c in RADIATION}, index=index)
    assert to_quarters(frame).to_numpy().tolist() == frame.to_numpy().tolist()


@pytest.mark.parametrize("shift", [0, 1])
def test_the_labels_close_their_interval(shift: int) -> None:
    """The mean of each hour is the hourly answer of the provider; one step away it is not."""
    hourly, _ = parse_hourly(load_fixture("satellite_hourly_2026-12-22.json"), RADIATION_VARS)
    native = _native().shift(shift)
    means = to_quarters(native).resample("1h").mean()
    columns = ["ghi_w_per_m2", "dhi_w_per_m2"]
    error = (means[columns] - hourly[columns]).abs().max().max()
    assert (error <= 0.1) == (shift == 0), error


# --- the day that the model receives ------------------------------------------------------------


def _forecast(params: dict[str, str | float]) -> dict[str, Any]:
    times = pd.date_range("2026-12-20", "2026-12-25T23:00", freq="1h")
    hour = times.hour.to_numpy()
    sun = np.clip(np.sin((hour - 7) / 10 * np.pi), 0.0, None) * (hour >= 7) * (hour <= 17)
    values = {
        "shortwave_radiation": 400.0 * sun,
        "direct_normal_irradiance": 500.0 * sun,
        "diffuse_radiation": 90.0 * sun,
        "temperature_2m": 8.0 + 5.0 * sun,
        "wind_speed_10m": 2.0 + sun,
    }
    return {
        "utc_offset_seconds": 0,
        "elevation": 218.0,
        "hourly": {
            "time": [t.strftime("%Y-%m-%dT%H:%M") for t in times],
            **{n: values[n].tolist() for n in str(params["hourly"]).split(",")},
        },
    }


def _weather(
    native: dict[str, Any] | Exception,
    *,
    kind: RealDayKind = "observed",
    resolution: SatelliteResolution = "native",
) -> LiveWeather:
    def fetch(url: str, params: dict[str, str | float]) -> dict[str, Any]:
        if url == FORECAST_URL:
            return _forecast(params)
        if params.get("temporal_resolution") != "native":
            return load_fixture("satellite_hourly_2026-12-22.json")
        if isinstance(native, Exception):
            raise native
        return native

    return fetch_live_weather(
        DAY if kind == "observed" else DAY + timedelta(days=1),
        kind,
        latitude_deg=LAT,
        longitude_deg=LON,
        today=DAY + timedelta(days=1),
        now_utc=NOW,
        fetch=fetch,
        satellite_resolution=resolution,
    )


def test_a_closed_day_has_the_native_energy_and_the_same_air() -> None:
    native = _weather(load_fixture("satellite_native_2026-12-22.json"))
    hourly = _weather(ConnectionError(), resolution="hourly")
    assert native.sources["satellite_resolution_min"] == 10
    assert "satellite_resolution_fallback" not in native.sources
    assert native.quarters is not None
    assert len(native.quarters) == 96
    start, end = local_day_bounds_utc(DAY)
    raw = _native()
    raw = raw[(raw.index >= start) & (raw.index < end)]
    np.testing.assert_allclose(
        native.quarters[RADIATION].sum() / 4, raw[RADIATION].sum() / 6, rtol=REL
    )
    # What the model did with the hourly air is what it still gets.
    from vega.pv import disaggregate_hourly_weather_to_15min

    before = disaggregate_hourly_weather_to_15min(
        hourly.hourly, latitude_deg=LAT, longitude_deg=LON, elevation_m=hourly.elevation_m
    )
    for column in ("temp_air_c", "wind_speed_m_per_s"):
        assert native.quarters[column].tolist() == before[column].tolist()
        assert native.hourly[column].tolist() == hourly.hourly[column].tolist()


def test_today_changes_source_at_a_quarter() -> None:
    today = _weather(load_fixture("satellite_native_2026-12-22.json"), kind="today")
    # Data up to 21:10 UTC: the quarter of 21:00 needs the value of 21:20.
    until = pd.Timestamp(str(today.sources["observed_until_utc"]))
    last = _native()["ghi_w_per_m2"].last_valid_index()
    assert last is not None
    assert until <= last + pd.Timedelta(minutes=10) < until + pd.Timedelta(minutes=15)
    assert today.quarters is not None
    assert len(today.quarters) == 96
    assert not today.quarters.isna().any(axis=None)


def _broken(name: str) -> dict[str, Any] | Exception:
    native = _native()
    if name == "request_failed":
        return ConnectionError("no answer")
    if name == "invalid_payload":
        return {"error": True, "reason": "unknown parameter"}
    if name == "unsupported_step":
        return load_fixture("satellite_hourly_2026-12-22.json")
    if name == "incomplete":
        native.loc["2026-12-22T11:20Z"] = np.nan
    if name == "implausible":
        native.loc["2026-12-22T11:20Z", "ghi_w_per_m2"] = 5000.0
    return _payload(native, 10)


@pytest.mark.parametrize("kind", ["observed", "today"])
@pytest.mark.parametrize(
    "reason",
    ["request_failed", "invalid_payload", "unsupported_step", "incomplete", "implausible"],
)
def test_without_a_native_answer_the_day_is_the_hourly_one(reason: str, kind: RealDayKind) -> None:
    broken = _broken(reason)
    if kind == "today" and reason in ("incomplete", "implausible"):
        moved = _native()
        at = pd.Timestamp("2026-12-23T11:20Z")
        moved.loc[at] = np.nan if reason == "incomplete" else 5000.0
        broken = _payload(moved, 10)
    fallback = _weather(broken, kind=kind)
    before = _weather(ConnectionError(), kind=kind, resolution="hourly")
    assert fallback.quarters is None
    pd.testing.assert_frame_equal(fallback.for_model, before.for_model, check_exact=True)
    assert fallback.sources == before.sources | {
        "satellite_resolution_min": 60,
        "satellite_resolution_fallback": reason,
    }


def test_the_manifest_of_a_day_repeated_by_hours_says_what_it_said() -> None:
    sources = _weather(ConnectionError(), resolution="hourly").sources
    assert not [key for key in sources if key.startswith("satellite_resolution")]


def test_a_step_without_quarters_is_refused() -> None:
    index = pd.date_range("2026-12-22T00:00Z", periods=8, freq="30min")
    with pytest.raises(NativeUnavailableError, match="unsupported_step"):
        to_quarters(pd.DataFrame({c: 1.0 for c in RADIATION}, index=index))
