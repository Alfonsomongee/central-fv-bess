"""Real-day runs (ADR 0014) on recorded provider responses (``live_fixtures``): no network."""

from __future__ import annotations

import json
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

import pandas as pd
import pytest
import requests
from live_fixtures import LAT, LON, NOW, TODAY, fake_fetch, fake_prices, load_fixture

from vega.bess.model import BessModel
from vega.data.live_weather import (
    FORECAST_URL,
    SATELLITE_ARCHIVE_URL,
    LiveDataUnavailableError,
    blend_today,
    check_plausible,
    fetch_live_weather,
    local_day_bounds_utc,
    parse_hourly,
)
from vega.registry.check import load_registry
from vega.sim.real_day import madrid_today, run_real_day, run_real_days, target_day


def test_target_days_follow_madrid_calendar() -> None:
    # 23:30 UTC on 9 Dec is already 10 Dec in Madrid.
    assert madrid_today(datetime(2026, 12, 9, 23, 30, tzinfo=UTC)) == TODAY
    assert target_day("observed", TODAY) == date(2026, 12, 9)
    assert target_day("today", TODAY) == TODAY
    assert target_day("scheduled", TODAY) == date(2026, 12, 11)


def test_local_day_bounds_cover_dst_days() -> None:
    start, end = local_day_bounds_utc(date(2026, 3, 29))  # spring forward: 23 h
    assert (end - start) == pd.Timedelta(hours=23)
    start, end = local_day_bounds_utc(date(2026, 10, 25))  # fall back: 25 h
    assert (end - start) == pd.Timedelta(hours=25)


@pytest.mark.parametrize(
    ("day", "kind"),
    [
        (date(2026, 12, 9), "observed"),
        (date(2026, 12, 10), "today"),
        (date(2026, 12, 11), "scheduled"),
    ],
)
def test_live_weather_is_one_complete_local_day(day: date, kind: str) -> None:
    w = fetch_live_weather(
        day,
        kind,
        latitude_deg=LAT,
        longitude_deg=LON,
        today=TODAY,
        now_utc=NOW,
        fetch=fake_fetch,  # type: ignore[arg-type]
    )
    start, end = local_day_bounds_utc(day)
    assert len(w.hourly) == 24
    assert w.hourly.index[0] == start
    assert w.hourly.index[-1] == end - pd.Timedelta(hours=1)
    assert list(w.hourly.columns) == [
        "ghi_w_per_m2",
        "dni_w_per_m2",
        "dhi_w_per_m2",
        "temp_air_c",
        "wind_speed_m_per_s",
        "elevation_m",
    ]
    assert not w.hourly.isna().any().any()
    # Night hours have no irradiance; the winter day has some.
    assert w.hourly["ghi_w_per_m2"].iloc[0] == 0.0
    assert w.hourly["ghi_w_per_m2"].max() > 0.0
    assert ("satellite_model" in w.sources) == (kind != "scheduled")


def test_observed_radiation_is_the_satellite_series() -> None:
    w = fetch_live_weather(
        date(2026, 12, 9),
        "observed",
        latitude_deg=LAT,
        longitude_deg=LON,
        today=TODAY,
        now_utc=NOW,
        fetch=fake_fetch,
    )
    sat, _ = parse_hourly(
        load_fixture("satellite_2026-12-10.json"),
        ("shortwave_radiation", "direct_normal_irradiance", "diffuse_radiation"),
    )
    common = w.hourly.index.intersection(sat.index)
    assert len(common) >= 22
    pd.testing.assert_series_equal(
        w.hourly.loc[common, "ghi_w_per_m2"], sat.loc[common, "ghi_w_per_m2"], check_freq=False
    )


def test_missing_hours_mean_not_published() -> None:
    payload = load_fixture("satellite_2026-12-10.json")
    noon = payload["hourly"]["time"].index("2026-12-09T12:00")
    payload["hourly"]["shortwave_radiation"][noon] = None

    def fetch(url: str, params: dict[str, str | float]) -> dict[str, Any]:
        return payload if url == SATELLITE_ARCHIVE_URL else fake_fetch(url, params)

    with pytest.raises(LiveDataUnavailableError):
        fetch_live_weather(
            date(2026, 12, 9),
            "observed",
            latitude_deg=LAT,
            longitude_deg=LON,
            today=TODAY,
            now_utc=NOW,
            fetch=fetch,
        )


def test_wrong_direction_is_refused() -> None:
    with pytest.raises(ValueError, match="past day"):
        fetch_live_weather(
            TODAY,
            "observed",
            latitude_deg=LAT,
            longitude_deg=LON,
            today=TODAY,
            now_utc=NOW,
            fetch=fake_fetch,
        )
    with pytest.raises(ValueError, match="future day"):
        fetch_live_weather(
            TODAY,
            "scheduled",
            latitude_deg=LAT,
            longitude_deg=LON,
            today=TODAY,
            now_utc=NOW,
            fetch=fake_fetch,
        )
    with pytest.raises(ValueError, match="current day"):
        fetch_live_weather(
            date(2026, 12, 9),
            "today",
            latitude_deg=LAT,
            longitude_deg=LON,
            today=TODAY,
            now_utc=NOW,
            fetch=fake_fetch,
        )


def test_implausible_values_are_refused() -> None:
    idx = pd.date_range("2026-12-09", periods=2, freq="1h", tz="UTC")
    ok = pd.DataFrame(
        {
            "ghi_w_per_m2": [0.0, 400.0],
            "dni_w_per_m2": [0.0, 700.0],
            "dhi_w_per_m2": [0.0, 90.0],
            "temp_air_c": [8.0, 14.0],
            "wind_speed_m_per_s": [1.0, 3.0],
        },
        index=idx,
    )
    check_plausible(ok)
    with pytest.raises(ValueError, match="diffuse"):
        check_plausible(ok.assign(dhi_w_per_m2=[0.0, 450.0]))
    with pytest.raises(ValueError, match="outside plausible"):
        check_plausible(ok.assign(temp_air_c=[8.0, 90.0]))


@pytest.mark.parametrize("kind", ["observed", "today", "scheduled"])
@pytest.mark.usefixtures("simulate_once")
def test_real_day_run_keeps_the_run_invariants(kind: str, tmp_path: Path) -> None:
    """VALIDATION §1 invariants hold on a real day too (simulate_day asserts them per step)."""
    day = target_day(kind, TODAY)  # type: ignore[arg-type]
    out = run_real_day(
        kind,  # type: ignore[arg-type]
        today=TODAY,
        cache_dir=tmp_path,
        now_utc=NOW,
        fetch=fake_fetch,
        prices=fake_prices(day),
    )
    m = out.manifest
    reg = load_registry()
    assert m["date"] == day.isoformat()
    assert m["run_id"] == f"vega-{kind}-{day.isoformat()}"
    assert m["real_day_kind"] == kind
    assert ("observed_until_utc" in m) == (kind == "today")
    assert m["registry_hash"] == reg.registry_hash
    assert m["steps"] == 96
    assert m["validation_checks"]["all_power_flows_converged"] is True
    assert m["validation_checks"]["max_power_balance_error_pu"] <= 1e-6
    p_access = float(reg.parameters["poi.access_capacity_mw"].value)  # type: ignore[arg-type]
    assert m["validation_checks"]["max_p_poi_mw"] <= p_access + 1e-6
    # Provenance says what the inputs are, not the launch-day text.
    assert "Not selected" in m["assumptions"]["day_selection"]
    weather = m["sources"]["weather"]
    assert weather["retrieved_utc"] == "2026-12-10T14:41:36Z"
    assert ("Satellite" in weather["provider"]) == (kind != "scheduled")
    assert ("forecast" in weather["provider"].lower()) is True
    assert "ficticia" in m["fictional_plant_disclaimer"]
    # A2: the day and its EMS table count the cycles of the same dispatch on the same energy.
    assert m["kpis"]["bess_equivalent_cycles_usable"] == pytest.approx(
        m["ems"]["strategies"]["perfect_foresight"]["bess_equivalent_cycles"], abs=1e-4
    )
    assert "usable" in m["assumptions"]["bess_equivalent_cycles_basis"]
    # Energy bookkeeping (VALIDATION §2.7 tolerance): revenue = sum of steps.
    ts = out.timeseries
    assert abs(ts["revenue_step_eur"].sum() - m["kpis"]["hybrid_revenue_eur"]) <= 1e-2


@pytest.mark.usefixtures("simulate_once")
def test_index_lists_available_and_missing_days(tmp_path: Path) -> None:
    def prices_for(day: date) -> pd.DataFrame:
        if day == date(2026, 12, 11):
            raise LiveDataUnavailableError("OMIE has not published 2026-12-11 yet")
        return fake_prices(day)

    report = run_real_days(
        out_dir=tmp_path,
        cache_dir=tmp_path / "cache",
        now_utc=datetime(2026, 12, 10, 14, 41, 36, tzinfo=UTC),
        fetch=fake_fetch,
        prices_for=prices_for,
    )
    assert [r.kind for r in report.days] == ["observed", "today", "scheduled"]
    index = json.loads((tmp_path / "index.json").read_text(encoding="utf-8"))
    assert index["schema_version"] == 1
    assert index["generated_utc"] == "2026-12-10T14:41:36Z"
    observed, today, scheduled = index["runs"]
    assert today["available"] is True
    assert today["file"] == "today"
    assert today["date"] == "2026-12-10"
    assert observed == {
        "kind": "observed",
        "date": "2026-12-09",
        "available": True,
        "file": "observed",
        "run_id": "vega-observed-2026-12-09",
        "registry_hash": load_registry().registry_hash,
        "topology_hash": observed["topology_hash"],
        "files": observed["files"],
    }
    assert scheduled["available"] is False
    assert "not published" in scheduled["reason"]
    assert (tmp_path / "observed.parquet").is_file()
    assert (tmp_path / "observed.manifest.json").is_file()
    assert not (tmp_path / "scheduled.parquet").exists()


def test_today_is_satellite_then_forecast() -> None:
    """ADR 0015: observed radiation up to the last published hour, forecast after it."""
    w = fetch_live_weather(
        TODAY,
        "today",
        latitude_deg=LAT,
        longitude_deg=LON,
        today=TODAY,
        now_utc=NOW,
        fetch=fake_fetch,
    )
    until = pd.Timestamp(w.sources["observed_until_utc"])
    assert until == pd.Timestamp("2026-12-10T15:00:00Z")
    rad = ("shortwave_radiation", "direct_normal_irradiance", "diffuse_radiation")
    sat, _ = parse_hourly(load_fixture("satellite_2026-12-10.json"), rad)
    fc, _ = parse_hourly(load_fixture("forecast_today_2026-12-10.json"), (*rad, "temperature_2m"))
    past = w.hourly.index[w.hourly.index < until]
    future = w.hourly.index[w.hourly.index >= until]
    assert len(past) + len(future) == 24
    pd.testing.assert_series_equal(
        w.hourly.loc[past, "ghi_w_per_m2"], sat.loc[past, "ghi_w_per_m2"], check_freq=False
    )
    pd.testing.assert_series_equal(
        w.hourly.loc[future, "ghi_w_per_m2"], fc.loc[future, "ghi_w_per_m2"], check_freq=False
    )


def test_today_before_any_satellite_hour_is_all_forecast() -> None:
    rad_cols = ["ghi_w_per_m2", "dni_w_per_m2", "dhi_w_per_m2"]
    idx = pd.date_range("2026-12-09T23:00Z", periods=24, freq="1h", name="interval_start_utc")
    fc = pd.DataFrame({c: 1.0 for c in [*rad_cols, "temp_air_c"]}, index=idx)
    sat = pd.DataFrame({c: float("nan") for c in rad_cols}, index=idx)
    out, until = blend_today(sat, fc)
    assert until is None
    pd.testing.assert_frame_equal(out, fc)
    # A gap stops observation there, even if later hours come back.
    sat.iloc[0:3] = 5.0
    sat.iloc[5:7] = 5.0
    out, until = blend_today(sat, fc)
    assert until == idx[3]
    assert out["ghi_w_per_m2"].tolist()[:8] == [5.0, 5.0, 5.0, 1.0, 1.0, 1.0, 1.0, 1.0]


@pytest.mark.usefixtures("simulate_once")
def test_a_provider_that_does_not_answer_skips_only_that_day(tmp_path: Path) -> None:
    """The hourly workflow survives a timeout: that day is listed as unavailable."""

    def fetch(url: str, params: dict[str, str | float]) -> dict[str, Any]:
        if url == FORECAST_URL and int(params["forecast_days"]) == 3:
            raise requests.ReadTimeout("read timed out")
        return fake_fetch(url, params)

    report = run_real_days(
        out_dir=tmp_path,
        cache_dir=tmp_path / "cache",
        now_utc=datetime(2026, 12, 10, 14, 41, 36, tzinfo=UTC),
        fetch=fetch,
        prices_for=fake_prices,
    )
    assert [r.output is not None for r in report.days] == [True, True, False]
    index = json.loads((tmp_path / "index.json").read_text(encoding="utf-8"))
    assert index["runs"][2]["available"] is False
    assert "timed out" in index["runs"][2]["reason"]


@pytest.mark.parametrize("kind", ["observed", "today", "scheduled"])
@pytest.mark.usefixtures("simulate_once")
def test_idle_fixed_rules_trail_pv_only_by_the_auxiliary_consumption(
    kind: str, tmp_path: Path
) -> None:
    """A strategy that never moves the battery still pays for its auxiliaries (backlog T10).

    The EMS table says so under the figures, so it is checked on real days: over the day, the
    PV-only reference minus the idle strategy equals the sum of price x auxiliary power of each
    quarter, within 1 EUR.
    """
    day = target_day(kind, TODAY)  # type: ignore[arg-type]
    out = run_real_day(
        kind,  # type: ignore[arg-type]
        today=TODAY,
        cache_dir=tmp_path,
        now_utc=NOW,
        fetch=fake_fetch,
        prices=fake_prices(day),
    )
    ems = out.manifest["ems"]
    rules = ems["strategies"]["fixed_rules"]
    # Premise of the case: on these recorded days the fixed rules never act.
    assert rules["bess_charged_mwh"] == 0.0
    assert rules["bess_discharged_mwh"] == 0.0
    # An idle battery draws its standby load. The run's `p_aux_mw` column is the battery of the
    # main run, which does move and draws more, so it is not the one to multiply here.
    aux_idle_mw = BessModel.from_registry(load_registry()).aux_standby_mw
    dt_h = out.manifest["timestep_min"] / 60.0
    aux_cost_eur = float(out.timeseries["price_es_eur_per_mwh"].sum() * aux_idle_mw * dt_h)
    assert aux_cost_eur > 0.0
    assert ems["pv_only_revenue_eur"] - rules["revenue_eur"] == pytest.approx(aux_cost_eur, abs=1.0)


def test_the_scheduled_forecast_keeps_the_site_elevation() -> None:
    """A1: without ``elevation_m`` the forecast ran at sea level and invented a forecast error."""
    w = fetch_live_weather(
        date(2026, 12, 11),
        "scheduled",
        latitude_deg=LAT,
        longitude_deg=LON,
        today=TODAY,
        now_utc=NOW,
        fetch=fake_fetch,
    )
    assert w.forecast_hourly is not None
    pd.testing.assert_frame_equal(w.forecast_hourly, w.hourly)
    assert set(w.forecast_hourly["elevation_m"]) == {w.elevation_m}


@pytest.mark.usefixtures("simulate_once")
def test_a_scheduled_day_has_no_forecast_error(tmp_path: Path) -> None:
    """A1: the plan and its forecast are the same series, so the error is zero by construction."""
    day = target_day("scheduled", TODAY)
    out = run_real_day(
        "scheduled",
        today=TODAY,
        cache_dir=tmp_path,
        now_utc=NOW,
        fetch=fake_fetch,
        prices=fake_prices(day),
    )
    ems = out.manifest["ems"]
    assert ems["pv_forecast_mwh"] == pytest.approx(ems["pv_actual_mwh"], abs=1e-3)
    assert ems["forecast_error_cost_eur"] == pytest.approx(0.0, abs=0.01)


def _synthetic_fetch(requests_seen: list[dict[str, Any]]) -> Any:
    """Provider that covers whatever window it is asked for with a plausible flat day."""

    def fetch(url: str, params: dict[str, str | float]) -> dict[str, Any]:
        requests_seen.append({"url": url, **params})
        if url == SATELLITE_ARCHIVE_URL:
            first = pd.Timestamp(str(params["start_date"]), tz="UTC")
            last = pd.Timestamp(str(params["end_date"]), tz="UTC") + pd.Timedelta(hours=23)
        else:
            # Generous window: the function under test selects the local day from it.
            first = pd.Timestamp("2026-01-01", tz="UTC")
            last = pd.Timestamp("2027-01-05T23:00", tz="UTC")
        times = pd.date_range(first, last, freq="1h")
        values = {
            "shortwave_radiation": 100.0,
            "direct_normal_irradiance": 50.0,
            "diffuse_radiation": 60.0,
            "temperature_2m": 12.0,
            "wind_speed_10m": 2.0,
        }
        names = str(params["hourly"]).split(",")
        return {
            "utc_offset_seconds": 0,
            "elevation": 210.0,
            "hourly": {
                "time": [t.strftime("%Y-%m-%dT%H:%M") for t in times],
                **{n: [values[n]] * len(times) for n in names},
            },
        }

    return fetch


@pytest.mark.parametrize(
    ("now", "day", "hours", "last_satellite_date"),
    [
        # 00:30 in Madrid: the UTC date is still the day before, and so is the archive's last date.
        (datetime(2026, 12, 9, 23, 30, tzinfo=UTC), date(2026, 12, 10), 24, "2026-12-09"),
        (datetime(2026, 12, 10, 0, 30, tzinfo=UTC), date(2026, 12, 10), 24, "2026-12-10"),
        # Spring forward (23 h) and fall back (25 h).
        (datetime(2026, 3, 29, 10, 0, tzinfo=UTC), date(2026, 3, 29), 23, "2026-03-29"),
        (datetime(2026, 10, 25, 10, 0, tzinfo=UTC), date(2026, 10, 25), 25, "2026-10-25"),
        # New Year's Eve just after the Madrid midnight.
        (datetime(2026, 12, 31, 23, 5, tzinfo=UTC), date(2027, 1, 1), 24, "2026-12-31"),
    ],
    ids=["midnight", "utc-midnight", "92-quarters", "100-quarters", "new-year"],
)
def test_today_only_depends_on_the_injected_clock(
    now: datetime, day: date, hours: int, last_satellite_date: str
) -> None:
    """A9: the archive window follows the run's instant, not the machine's."""
    assert madrid_today(now) == day
    seen: list[dict[str, Any]] = []
    w = fetch_live_weather(
        day,
        "today",
        latitude_deg=LAT,
        longitude_deg=LON,
        today=day,
        now_utc=now,
        fetch=_synthetic_fetch(seen),
    )
    assert len(w.hourly) == hours
    satellite = next(r for r in seen if r["url"] == SATELLITE_ARCHIVE_URL)
    assert satellite["end_date"] == last_satellite_date
