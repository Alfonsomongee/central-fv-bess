"""Air and intraday prices of a real day, which never touch the run (VALIDATION §2.14)."""

from __future__ import annotations

import json
from datetime import date, timedelta
from pathlib import Path
from typing import Any

import pandas as pd
import pytest
import requests
from live_fixtures import (
    FIXTURES,
    LAT,
    LON,
    NOW,
    fast_simulate_day,
    load_fixture,
    publish_offline,
    synthetic_auctions,
    synthetic_fetch,
    synthetic_prices,
)

from vega.artifacts import sha256_file, write_json
from vega.contracts import DayContext, parse
from vega.data.air import AIR_QUALITY_SIGNALS, AIR_QUALITY_URL, WEATHER_SIGNALS, hours_of_day
from vega.data.live_weather import FORECAST_URL, SATELLITE_ARCHIVE_URL, RealDayKind
from vega.sim import real_day
from vega.sim.backfill import backfill_days
from vega.sim.day_context import build_day_context, missing_sections
from vega.sim.history import compact_months, read_history_manifest, write_history_index
from vega.sim.history_guard import lost_history
from vega.sim.ledger import load_daily_ledger_rows, satellite_resolution_for
from vega.verify import verify_live_runs

DAY = date(2026, 12, 22)
YESTERDAY = NOW.date() - timedelta(days=1)


@pytest.fixture(autouse=True)
def _fast_days(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(real_day, "simulate_day", fast_simulate_day)


def _recorded(url: str, params: dict[str, str | float]) -> dict[str, Any]:
    names = {FORECAST_URL: "air_2026-12-22.json", AIR_QUALITY_URL: "air_quality_2026-12-22.json"}
    return load_fixture(names[url])


def _file(url: str) -> str:
    return (FIXTURES / url.rsplit("=", 1)[1]).read_text(encoding="latin-1")


def _context(kind: RealDayKind = "observed", day: date = DAY, **changes: Any) -> dict[str, Any]:
    return build_day_context(
        kind,
        day,
        **{
            "day_ahead": synthetic_prices(day)["price_es_eur_per_mwh"].round(2),
            "latitude_deg": LAT,
            "longitude_deg": LON,
            "retrieved_utc": "2026-12-23T21:28:00Z",
            "fetch": _recorded,
            "fetch_text": _file,
            **changes,
        },
    )


def _not_found(url: str) -> str:
    response = requests.Response()
    response.status_code = 404
    raise requests.HTTPError("HTTP 404 from www.omie.es", response=response)


def _json(path: Path) -> dict[str, Any]:
    doc: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
    return doc


def test_the_values_are_the_ones_of_the_provider_at_their_instant() -> None:
    context = _context()
    parse(DayContext, json.dumps(context))
    for section, fixture, signals in (
        ("weather", "air_2026-12-22.json", WEATHER_SIGNALS),
        ("air_quality", "air_quality_2026-12-22.json", AIR_QUALITY_SIGNALS),
    ):
        published, hourly = context[section], load_fixture(fixture)["hourly"]
        assert published["timestamps_utc"][0] == "2026-12-21T23:00:00Z"
        assert published["timestamps_utc"][-1] == "2026-12-22T23:00:00Z"
        assert len(published["timestamps_utc"]) == 25
        assert published["forecast_from_utc"] is None
        at = [hourly["time"].index(t[:16]) for t in published["timestamps_utc"]]
        for s in signals:
            signal = published["signals"][s.key]
            assert signal["values"] == [hourly[s.variable][i] for i in at]
            assert signal["nature"] == "model"


def test_the_difference_with_the_day_ahead_price_is_the_subtraction() -> None:
    context = _context()
    day_ahead = synthetic_prices(DAY)["price_es_eur_per_mwh"].round(2)
    first, _, third = context["intraday"]["auctions"]
    for price, difference, base in zip(
        first["price_es_eur_per_mwh"],
        first["minus_day_ahead_eur_per_mwh"],
        day_ahead,
        strict=True,
    ):
        assert round(price * 100) - round(base * 100) == round(difference * 100)
    assert third["price_es_eur_per_mwh"][:48] == [None] * 48
    assert third["minus_day_ahead_eur_per_mwh"][:48] == [None] * 48
    assert None not in third["price_es_eur_per_mwh"][48:]
    assert "not income" in context["intraday"]["note"]


@pytest.mark.parametrize(
    ("day", "hours", "quarters"), [(date(2026, 3, 29), 24, 92), (date(2026, 10, 25), 26, 100)]
)
def test_days_whose_clock_changes(day: date, hours: int, quarters: int) -> None:
    context = _context(day=day, fetch=synthetic_fetch([]), fetch_text=synthetic_auctions)
    assert missing_sections(context) == []
    assert len(context["weather"]["timestamps_utc"]) == len(hours_of_day(day)) == hours
    assert len(context["intraday"]["timestamps_utc"]) == quarters


def test_today_says_where_the_forecast_begins_and_tomorrow_is_all_forecast() -> None:
    now = "2026-12-10T14:41:36Z"
    fetch = synthetic_fetch([])
    today = _context("today", NOW.date(), fetch=fetch, retrieved_utc=now)["weather"]
    assert today["forecast_from_utc"] == "2026-12-10T15:00:00Z"
    assert today["signals"]["cloud_cover_low_pct"]["nature"] == "model"
    ahead = NOW.date() + timedelta(days=1)
    scheduled = _context("scheduled", ahead, fetch=fetch, retrieved_utc=now)["weather"]
    assert scheduled["forecast_from_utc"] == scheduled["timestamps_utc"][0]
    assert scheduled["signals"]["cloud_cover_low_pct"]["nature"] == "forecast"


def test_the_auctions_of_a_day_that_is_not_over_are_not_asked_for() -> None:
    def fetch_text(url: str) -> str:
        raise AssertionError(url)

    context = _context("today", NOW.date(), fetch=synthetic_fetch([]), fetch_text=fetch_text)
    assert context["intraday"]["reason"] == "not_published_yet"
    assert missing_sections(context) == []


def test_a_cancelled_auction_leaves_the_others() -> None:
    def fetch_text(url: str) -> str:
        return _not_found(url) if url.endswith("02.1") else _file(url)

    context = _context(fetch_text=fetch_text)
    parse(DayContext, json.dumps(context))
    assert [a["available"] for a in context["intraday"]["auctions"]] == [True, False, True]
    assert missing_sections(context) == [
        "observed 2026-12-22 without intraday: HTTP 404 from www.omie.es"
    ]


def test_missing_hours_and_impossible_values_are_not_published() -> None:
    def fetch(url: str, params: dict[str, str | float]) -> dict[str, Any]:
        payload = _recorded(url, params)
        if url == FORECAST_URL:
            payload["hourly"]["visibility"][30] = None
        else:
            payload["hourly"]["dust"][30] = -5.0
        return payload

    context = _context(fetch=fetch)
    assert context["weather"] == {
        "available": False,
        "reason": "incomplete",
        "detail": "hours missing in visibility_m",
    }
    assert context["air_quality"]["reason"] == "failed"


# --- the publication ------------------------------------------------------------------------------


def _without_air(url: str, params: dict[str, str | float]) -> dict[str, Any]:
    if url == AIR_QUALITY_URL or "cloud_cover_low" in str(params["hourly"]):
        raise requests.ConnectionError("did not answer")
    answer: dict[str, Any] = synthetic_fetch([])(url, params)
    return answer


def test_with_every_source_down_the_day_is_the_same_and_says_so(tmp_path: Path) -> None:
    full = publish_offline(tmp_path / "a")
    bare = publish_offline(tmp_path / "b", fetch=_without_air, fetch_text=_not_found)
    assert full.warnings == []
    a, b = tmp_path / "a" / "out", tmp_path / "b" / "out"
    for kind in ("observed", "today", "scheduled"):
        for suffix in ("parquet", "manifest.json"):
            assert sha256_file(a / f"{kind}.{suffix}") == sha256_file(b / f"{kind}.{suffix}")
        context = _json(b / f"{kind}.context.json")
        assert [context[s]["available"] for s in ("weather", "air_quality", "intraday")] == [
            False
        ] * 3
    assert len([w for w in bare.warnings if "without weather" in w]) == 3
    assert len([w for w in bare.warnings if "without intraday" in w]) == 1


def test_the_index_and_the_archive_have_the_context(tmp_path: Path) -> None:
    publish_offline(tmp_path)
    out, history = tmp_path / "out", tmp_path / "history"
    for run in _json(out / "index.json")["runs"]:
        context = run["files"]["context"]
        assert context["path"] == f"{run['kind']}.context.json"
        assert context["sha256"] == sha256_file(out / context["path"])
    index = _json(history / "index.json")
    name = f"context/{YESTERDAY}.json"
    assert index["days"][0]["context"] == name
    assert index["context_files"][name]["sha256"] == sha256_file(history / name)
    # The web published before refuses an index with a path that it does not know in ``files``.
    assert all(path.startswith(("days/", "months/")) for path in index["files"])


def test_a_source_that_fails_later_does_not_erase_what_there_was(tmp_path: Path) -> None:
    publish_offline(tmp_path)
    archived = tmp_path / "history" / "context" / f"{YESTERDAY}.json"
    before = _json(archived)
    publish_offline(tmp_path, NOW + timedelta(hours=1), fetch=_without_air, fetch_text=_not_found)
    assert _json(archived) == before == _json(tmp_path / "out" / "observed.context.json")


def test_an_auction_that_fails_later_keeps_its_earlier_price(tmp_path: Path) -> None:
    publish_offline(tmp_path)
    archived = tmp_path / "history" / "context" / f"{YESTERDAY}.json"
    before = _json(archived)["intraday"]["auctions"]
    assert all(a["available"] for a in before)

    def only_the_first(url: str) -> str:
        return synthetic_auctions(url) if url == before[0]["url"] else _not_found(url)

    publish_offline(tmp_path, NOW + timedelta(hours=1), fetch_text=only_the_first)
    assert _json(archived)["intraday"]["auctions"] == before


def test_the_compaction_of_the_month_leaves_the_context(tmp_path: Path) -> None:
    publish_offline(tmp_path)
    history = tmp_path / "history"
    compact_months(history, date(2027, 1, 2))
    index = _json(write_history_index(history, updated_utc="2027-01-02T00:00:00Z"))
    assert index["days"][0]["parquet"] == "months/2026-12.parquet"
    assert index["days"][0]["context"] == f"context/{YESTERDAY}.json"


def test_verify_and_the_guard_look_at_the_context(tmp_path: Path) -> None:
    live = tmp_path / "live"
    publish_offline(tmp_path, out_dir=live, history_dir=live / "history")
    assert verify_live_runs(live).problems == []
    path = live / "today.context.json"
    context = _json(path)
    context["weather"]["signals"]["visibility_m"]["values"].pop()
    write_json(path, context | {"date_local": "2026-12-01"})
    said = [str(p) for p in verify_live_runs(live).problems]
    assert "today.context.json: is today of 2026-12-01" in said
    assert "today.context.json: weather: visibility_m has 24 values of 25" in said
    assert "today.context.json: sha256 is not the published one" in said

    empty = tmp_path / "empty"
    publish_offline(tmp_path / "again", out_dir=empty, history_dir=empty / "history")
    (empty / "history" / "context" / f"{YESTERDAY}.json").unlink()
    assert lost_history(live / "history", empty / "history") == [
        f"context/{YESTERDAY}.json is missing"
    ]


# --- what is published does not change ------------------------------------------------------------


def _manifest_before_adr_0047(history: Path, day: date) -> None:
    path = history / "days" / f"{day}.manifest.json"
    manifest = _json(path)
    for key in ("satellite_resolution_min", "satellite_resolution_fallback"):
        manifest["sources"]["weather"].pop(key, None)
    write_json(path, manifest)


def test_a_day_closed_with_hourly_radiation_is_repeated_with_it(tmp_path: Path) -> None:
    history = tmp_path / "history"
    assert satellite_resolution_for(history, YESTERDAY) == "native"
    publish_offline(tmp_path)
    assert satellite_resolution_for(history, YESTERDAY) == "native"
    # Today has a row, but it is not closed: it can still change of resolution.
    assert satellite_resolution_for(history, NOW.date()) == "native"
    _manifest_before_adr_0047(history, YESTERDAY)
    assert satellite_resolution_for(history, YESTERDAY) == "hourly"

    asked: list[dict[str, Any]] = []
    publish_offline(
        tmp_path,
        NOW + timedelta(hours=1),
        fetch=synthetic_fetch(asked),
        cache_dir=tmp_path / "another-machine",
    )
    satellite = [r for r in asked if r["url"] == SATELLITE_ARCHIVE_URL]
    of_yesterday = [r for r in satellite if r["start_date"] == "2026-12-08"]
    assert len(of_yesterday) == 1
    assert "temporal_resolution" not in of_yesterday[0]
    manifest = read_history_manifest(history, YESTERDAY)
    assert manifest is not None
    assert "satellite_resolution_min" not in manifest["sources"]["weather"]

    # Without its manifest (days archived before 2026-12-22) the closed row is enough.
    (history / "days" / f"{YESTERDAY}.manifest.json").unlink()
    assert satellite_resolution_for(history, YESTERDAY) == "hourly"


def test_a_closed_day_does_not_go_from_ten_minutes_back_to_hours(tmp_path: Path) -> None:
    publish_offline(tmp_path)
    history, out = tmp_path / "history", tmp_path / "out"
    # The synthetic satellite answers by hours: the archived day says that it had ten minutes.
    archived = history / "days" / f"{YESTERDAY}.manifest.json"
    manifest = _json(archived)
    assert manifest["sources"]["weather"]["satellite_resolution_min"] == 60
    manifest["sources"]["weather"]["satellite_resolution_min"] = 10
    write_json(archived, manifest)
    kept = [
        archived,
        history / "days" / f"{YESTERDAY}.parquet",
        out / "observed.parquet",
        out / "observed.manifest.json",
    ]
    before = [sha256_file(p) for p in kept]
    row = load_daily_ledger_rows(history)[0]

    publish_offline(tmp_path, NOW + timedelta(hours=1))
    assert [sha256_file(p) for p in kept] == before
    assert load_daily_ledger_rows(history)[0] == row
    observed, today, _ = _json(out / "index.json")["runs"]
    assert observed["available"]
    assert "stays as it was" in observed["last_attempt"]["reason"]
    # The day in progress has nothing to protect: it goes on with what there is.
    assert today["available"]
    assert "last_attempt" not in today


def test_a_day_filled_afterwards_gets_its_context(tmp_path: Path) -> None:
    day = date(2026, 12, 6)
    history = tmp_path / "history"
    done = backfill_days(
        days=[day],
        history_dir=history,
        cache_dir=tmp_path / "cache",
        now_utc=NOW,
        fetch=synthetic_fetch([]),
        prices_for=synthetic_prices,
        fetch_text=synthetic_auctions,
    )
    assert done == {day: None}
    context = _json(history / "context" / f"{day}.json")
    minus = context["intraday"]["auctions"][0]["minus_day_ahead_eur_per_mwh"]
    assert pd.Series(minus).between(-5.01, -4.99).all()
