"""The live pipeline from the provider responses to the files and the mirror (ADR 0025)."""

from __future__ import annotations

import json
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
import requests
from live_fixtures import (
    NOW,
    fake_fetch,
    fake_prices,
    fast_simulate_day,
    synthetic_auctions,
)

from vega.artifacts import sha256_file
from vega.sim import live_publication, real_day, supabase_sync
from vega.sim.forecasts import read_forecast_snapshot
from vega.sim.history import HistoryCorruptError, read_history_manifest
from vega.sim.ledger import build_ledger_row, load_daily_ledger_rows
from vega.sim.live_publication import RealDaysReport, run_real_days

OBSERVED, TODAY, SCHEDULED = "2026-12-09", "2026-12-10", "2026-12-11"


@pytest.fixture(autouse=True)
def _fast_days(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(real_day, "simulate_day", fast_simulate_day)


def _run(tmp_path: Path, *, now: datetime = NOW, **changes: Any) -> RealDaysReport:
    return run_real_days(
        **{
            "out_dir": tmp_path / "out",
            "cache_dir": tmp_path / "cache",
            "history_dir": tmp_path / "history",
            "now_utc": now,
            "fetch": fake_fetch,
            "prices_for": fake_prices,
            "fetch_text": synthetic_auctions,
            **changes,
        }
    )


def _index(tmp_path: Path) -> dict[str, Any]:
    doc: dict[str, Any] = json.loads((tmp_path / "out" / "index.json").read_text("utf-8"))
    return doc


def test_a_run_writes_the_ledger_the_archive_and_tomorrows_forecast(tmp_path: Path) -> None:
    _run(tmp_path)
    history = tmp_path / "history"
    rows = load_daily_ledger_rows(history)
    assert [(r["date_local"], r["day_kind"]) for r in rows] == [
        (OBSERVED, "observed"),
        (TODAY, "today"),
    ]
    assert (history / "days" / f"{OBSERVED}.parquet").is_file()
    snapshot = read_forecast_snapshot(SCHEDULED, history)
    assert snapshot is not None
    assert snapshot.last.issued_utc == "2026-12-10T14:41:36Z"
    # Without an archived forecast `today` plans with the one it downloads, and says so.
    today = rows[1]
    assert today["revenue_mpc_eur"] == 14750.0
    assert today["forecast_origin"] == "same_day"
    assert today["forecast_issued_utc"] == "2026-12-10T14:41:36Z"
    observed = json.loads((tmp_path / "out" / "observed.manifest.json").read_text("utf-8"))
    assert observed["pv_forecast"] == {
        "origin": None,
        "issued_utc": None,
        "first_issued_utc": None,
        "missing_reason": "no_snapshot",
    }


def test_the_issue_times_of_the_forecast_reach_the_ledger(tmp_path: Path) -> None:
    """A10: the plan of tomorrow is archived twice, then used once tomorrow is today."""
    first = NOW - timedelta(hours=3)
    _run(tmp_path, now=first)
    _run(tmp_path)

    def one_day_later(url: str, params: dict[str, str | float]) -> dict[str, Any]:
        # The recorded responses, moved one day ahead.
        payload = fake_fetch(url, params)
        times = payload["hourly"]["time"]
        payload["hourly"]["time"] = [
            (datetime.fromisoformat(t) + timedelta(days=1)).strftime("%Y-%m-%dT%H:%M")
            for t in times
        ]
        return payload

    _run(
        tmp_path,
        now=NOW + timedelta(days=1),
        fetch=one_day_later,
        prices_for=lambda day: fake_prices(date(2026, 12, 11)),
    )
    row = load_daily_ledger_rows(tmp_path / "history")[-1]
    assert (row["date_local"], row["day_kind"]) == (SCHEDULED, "today")
    assert row["forecast_origin"] == "d_minus_1"
    assert row["forecast_first_issued_utc"] == "2026-12-10T11:41:36Z"
    assert row["forecast_issued_utc"] == "2026-12-10T14:41:36Z"


def test_a_run_archives_the_manifest_the_index_and_the_forecast_skill(tmp_path: Path) -> None:
    _run(tmp_path)
    history = tmp_path / "history"
    manifest = read_history_manifest(history, date.fromisoformat(OBSERVED))
    published = json.loads((tmp_path / "out" / "observed.manifest.json").read_text("utf-8"))
    assert manifest == published
    assert len(published["pv_model_hash"]) == 64
    index = json.loads((history / "index.json").read_text("utf-8"))
    assert [d["date_local"] for d in index["days"]] == [OBSERVED]
    skill = json.loads((history / "forecast-skill.json").read_text("utf-8"))
    assert skill["updated_utc"] == "2026-12-10T14:41:36Z"
    assert [d["excluded_reason"] for d in skill["days"]] == ["no_snapshot"]


def test_a_second_run_of_the_same_hour_changes_nothing(tmp_path: Path) -> None:
    _run(tmp_path)
    files = sorted(p for p in (tmp_path / "history").rglob("*") if p.is_file())
    before = {p: p.read_bytes() for p in files}
    _run(tmp_path)
    assert {p: p.read_bytes() for p in files} == before


@pytest.mark.parametrize("error", [ValueError, RuntimeError, AssertionError, KeyError])
@pytest.mark.parametrize("bad_day", [OBSERVED, TODAY, SCHEDULED])
def test_one_bad_day_does_not_take_the_others_down(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, error: type[Exception], bad_day: str
) -> None:
    """A5: only provider errors were isolated; a solver or data error killed the whole run."""

    def simulate(**kwargs: Any) -> Any:
        if kwargs["date_iso"] == bad_day:
            raise error("the day does not add up")
        return fast_simulate_day(**kwargs)

    monkeypatch.setattr(real_day, "simulate_day", simulate)
    report = _run(tmp_path)
    assert [d.output is not None for d in report.days] == [
        d != bad_day for d in (OBSERVED, TODAY, SCHEDULED)
    ]
    entries = {e["date"]: e for e in _index(tmp_path)["runs"]}
    assert [d for d, e in entries.items() if not e["available"]] == [bad_day]
    assert entries[bad_day]["error_type"] == error.__name__
    assert "does not add up" in entries[bad_day]["reason"]


def test_a_day_that_fails_keeps_its_last_publication_of_the_same_date(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """One bad download used to withdraw a day that was already published an hour before."""
    _run(tmp_path)
    before = {e["kind"]: e for e in _index(tmp_path)["runs"]}

    def simulate(**kwargs: Any) -> Any:
        raise requests.ReadTimeout("slow provider")

    monkeypatch.setattr(real_day, "simulate_day", simulate)
    report = _run(tmp_path, now=NOW + timedelta(hours=1))
    # The run has nothing new to publish, and says so...
    assert all(d.output is None for d in report.days)
    after = {e["kind"]: e for e in _index(tmp_path)["runs"]}
    # ...and the index still offers the files that are there, with the failed attempt next to them.
    for kind, entry in after.items():
        attempt = entry.pop("last_attempt")
        assert attempt["failed_utc"] == "2026-12-10T15:41:36Z"
        assert attempt["error_type"] == "ReadTimeout"
        assert entry == before[kind]

    # Another date is another day: yesterday's files are not tomorrow's.
    _run(tmp_path, now=NOW + timedelta(days=1))
    assert not any(e["available"] for e in _index(tmp_path)["runs"])


def test_files_that_do_not_match_the_index_are_not_kept(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _run(tmp_path)
    (tmp_path / "out" / "today.manifest.json").write_text("{}", encoding="utf-8")

    def simulate(**kwargs: Any) -> Any:
        raise ValueError("no")

    monkeypatch.setattr(real_day, "simulate_day", simulate)
    _run(tmp_path)
    available = {e["kind"]: e["available"] for e in _index(tmp_path)["runs"]}
    assert available == {"observed": True, "today": False, "scheduled": True}


def test_the_public_reason_has_no_secrets_paths_or_queries(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("SOME_API_KEY", "abc123secret")

    def simulate(**_kwargs: Any) -> Any:
        raise ValueError(
            "GET https://api.example.org/v1/data?key=abc123secret failed; see "
            "/home/runner/work/_temp/cache/file.json and C:\\Users\\someone\\cache\\x.json "
            "with abc123secret " + "x" * 500
        )

    monkeypatch.setattr(real_day, "simulate_day", simulate)
    report = _run(tmp_path)
    assert all(d.output is None for d in report.days)
    text = (tmp_path / "out" / "index.json").read_text("utf-8")
    for private in ("abc123secret", "runner", "someone", "?key", "/v1/data"):
        assert private not in text
    reason = _index(tmp_path)["runs"][0]["reason"]
    assert "api.example.org" in reason and "file.json" in reason and len(reason) <= 300


def test_an_unreadable_history_stops_the_run_before_writing(tmp_path: Path) -> None:
    ledger = tmp_path / "history" / "daily-ledger.json"
    ledger.parent.mkdir()
    ledger.write_text('{"rows": [', encoding="utf-8")
    with pytest.raises(HistoryCorruptError):
        _run(tmp_path)
    assert ledger.read_text("utf-8") == '{"rows": ['
    assert not (tmp_path / "out").exists()


def test_the_index_identifies_the_files_of_each_day(tmp_path: Path) -> None:
    """A12: the web checks that manifest and Parquet come from the same publication."""
    _run(tmp_path)
    for entry in _index(tmp_path)["runs"]:
        for role, name in (("parquet", ".parquet"), ("manifest", ".manifest.json")):
            described = entry["files"][role]
            path = tmp_path / "out" / f"{entry['kind']}{name}"
            assert described == {
                "path": path.name,
                "sha256": sha256_file(path),
                "bytes": path.stat().st_size,
            }


def test_supabase_down_does_not_stop_the_publication(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A4: the upsert ran before `index.json` was written and its error propagated."""
    monkeypatch.setenv("SUPABASE_URL", "https://project.supabase.example")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "service-role-secret-value")
    written_first: list[bool] = []

    def slow(*_args: Any, **_kwargs: Any) -> requests.Response:
        written_first.append((tmp_path / "out" / "index.json").is_file())
        raise requests.ReadTimeout("slow")

    monkeypatch.setattr("vega.data.http.requests.request", slow)
    monkeypatch.setattr("vega.data.http.time.sleep", lambda _s: None)
    report = _run(tmp_path, sync_supabase=True)
    assert all(d.output is not None for d in report.days)
    assert report.sync.status == "failed"
    assert written_first and all(written_first)
    assert "service-role-secret-value" not in str(report.sync)


def test_the_sync_offers_the_whole_ledger(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """A row missed by an earlier sync goes up later: the mirror is compared with the ledger."""
    _run(tmp_path)
    offered: list[list[str]] = []

    def record(rows: Any, _history: Path) -> supabase_sync.SyncReport:
        offered.append([r["date_local"] for r in rows])
        return supabase_sync.SyncReport("synced", len(rows))

    monkeypatch.setattr(live_publication, "sync_ledger", record)
    _run(tmp_path, sync_supabase=True)
    assert offered == [[OBSERVED, TODAY]]


def test_ledger_row_compares_every_revenue_on_the_ems_boundary() -> None:
    """The no-BESS figure must be measured where the strategy figures are (ADR 0025)."""
    output = fast_simulate_day(
        date_iso=OBSERVED, prices_df=fake_prices(date(2026, 12, 9)), sources={}
    )
    row = build_ledger_row(output, day_kind="observed", updated_utc="2026-12-10T00:00:00Z")
    assert output.manifest["kpis"]["pv_only_revenue_eur"] == 12000.0
    assert row["pv_only_revenue_eur"] == 12500.0
