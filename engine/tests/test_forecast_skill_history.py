"""From the archive to ``history/forecast-skill.json``: which days count and why (ADR 0043)."""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path
from typing import Any

import pandas as pd
import pytest
from live_fixtures import fast_simulate_day, synthetic_prices

from vega.artifacts import write_json
from vega.contracts import ForecastSkill, parse
from vega.sim.forecast_skill import write_forecast_skill
from vega.sim.forecasts import save_forecast_snapshot
from vega.sim.history import compact_months, write_history_day
from vega.sim.ledger import LEDGER_COLUMNS

STAMP = "2026-12-10T14:41:36Z"
OLD, NEW = "a" * 64, "b" * 64
PV_MODEL = "c" * 64


class Archive:
    """A history folder written with the functions of the pipeline."""

    def __init__(self, folder: Path) -> None:
        self.folder = folder
        self.rows: list[dict[str, Any]] = []

    def day(self, day: str, *, power_mw: float, quarters: bool = True, **row: Any) -> None:
        self.rows.append(
            dict.fromkeys(LEDGER_COLUMNS)
            | {
                "date_local": day,
                "day_kind": "observed",
                "registry_hash": NEW,
                "engine_version": "0",
                "weather_source": "test",
                "updated_utc": STAMP,
            }
            | row
        )
        if quarters:
            out = fast_simulate_day(
                date_iso=day, prices_df=synthetic_prices(date.fromisoformat(day))
            )
            out.timeseries["p_pv_ac_available_mw"] = power_mw
            write_history_day(
                self.folder,
                date.fromisoformat(day),
                quarters=out.timeseries,
                manifest=out.manifest | {"pv_model_hash": row.get("pv_model_hash", PV_MODEL)},
            )

    def forecast(
        self, day: str, *, power_mw: float, registry_hash: str = NEW, pv_model: str = PV_MODEL
    ) -> None:
        out = fast_simulate_day(date_iso=day, prices_df=synthetic_prices(date.fromisoformat(day)))
        out.timeseries["p_pv_ac_available_mw"] = power_mw
        out.manifest["registry_hash"] = registry_hash
        save_forecast_snapshot(
            out, self.folder, issued_utc="2026-12-05T13:25:00Z", pv_model_hash=pv_model
        )

    def skill(self) -> dict[str, Any]:
        for row in self.rows:
            row.pop("pv_model_hash", None)
        write_json(self.folder / "daily-ledger.json", {"rows": self.rows})
        text = write_forecast_skill(self.folder, updated_utc=STAMP).read_text("utf-8")
        parse(ForecastSkill, text)
        doc: dict[str, Any] = json.loads(text)
        return doc


@pytest.fixture
def archive(tmp_path: Path) -> Archive:
    return Archive(tmp_path)


def test_each_closed_day_is_compared_or_says_why_not(archive: Archive) -> None:
    archive.day("2026-12-05", power_mw=10.0)  # Nobody forecast it.
    archive.day("2026-12-06", power_mw=10.0)
    archive.forecast("2026-12-06", power_mw=12.0)
    archive.day("2026-12-07", power_mw=10.0, quarters=False)
    archive.forecast("2026-12-07", power_mw=12.0)
    archive.day("2026-12-08", power_mw=10.0)
    archive.forecast("2026-12-08", power_mw=12.0, pv_model="d" * 64)
    archive.day("2026-12-09", power_mw=10.0, day_kind="today")  # Not over yet.
    archive.forecast("2026-12-09", power_mw=12.0)

    doc = archive.skill()
    assert [(d["date_local"], d["excluded_reason"]) for d in doc["days"]] == [
        ("2026-12-05", "no_snapshot"),
        ("2026-12-06", None),
        ("2026-12-07", "no_quarters"),
        ("2026-12-08", "pv_model_changed"),
    ]
    compared = doc["days"][1]
    assert compared["forecast_mwh"] == 288.0
    assert compared["observed_mwh"] == 240.0
    assert compared["error_mwh"] == 48.0
    assert compared["forecast_issued_utc"] == "2026-12-05T13:25:00Z"
    assert compared["observed_hourly_mw"] == [10.0] * 24
    assert (doc["summary"]["days_count"], doc["summary"]["excluded_count"]) == (1, 3)


def test_a_change_of_the_registry_that_does_not_touch_the_pv_does_not_exclude(
    archive: Archive,
) -> None:
    archive.day("2026-12-06", power_mw=10.0, registry_hash=NEW)
    archive.forecast("2026-12-06", power_mw=12.0, registry_hash=OLD)
    assert archive.skill()["summary"]["days_count"] == 1


def test_the_net_cost_only_counts_when_the_closed_day_measured_it(archive: Archive) -> None:
    """The cost of a day in progress mixes forecast with observation: it is not the final one."""
    for day, kind in (("2026-12-06", "observed"), ("2026-12-07", "today")):
        archive.day(day, power_mw=10.0, forecast_error_net_eur=40.0, forecast_run_kind=kind)
        archive.forecast(day, power_mw=12.0)
    doc = archive.skill()
    assert [d["net_cost_eur"] for d in doc["days"]] == [40.0, None]
    assert doc["summary"]["net_cost_eur"] == 40.0
    assert doc["summary"]["net_cost_days_count"] == 1


def test_an_empty_history_has_an_empty_summary(archive: Archive) -> None:
    doc = archive.skill()
    assert doc["days"] == []
    assert doc["summary"]["days_count"] == 0
    assert doc["summary"]["bias_mwh"] is None


def test_the_day_before_only_counts_with_the_same_pv_model(archive: Archive) -> None:
    archive.day("2026-12-05", power_mw=30.0, pv_model_hash="e" * 64)
    archive.day("2026-12-06", power_mw=10.0)
    archive.forecast("2026-12-06", power_mw=12.0)
    assert archive.skill()["summary"]["persistence_days_count"] == 0


def test_the_quarters_of_a_month_that_is_over_are_found(archive: Archive, tmp_path: Path) -> None:
    archive.day("2026-11-29", power_mw=20.0)
    archive.day("2026-11-30", power_mw=10.0)
    archive.forecast("2026-11-30", power_mw=12.0)
    compact_months(tmp_path, date(2026, 12, 2))
    assert not list((tmp_path / "days").glob("*"))
    summary = archive.skill()["summary"]
    assert summary["persistence_days_count"] == 1
    # |12 - 10| against |20 - 10| in every hour.
    assert summary["skill_vs_persistence"] == pytest.approx(0.8)
    assert pd.read_parquet(tmp_path / "months" / "2026-11.parquet").shape[0] == 192
