"""Rebuild ``live-archive/``, the archive of days that the e2e suite serves as ``history/``.

It is written by the engine's own functions, so the suite checks the real contract between the
engine and the web. The quarters are those of the published run, moved to other dates; one euro per
MWh is added to the price for each day so that every day can be told apart on screen. The forecast
of each day falls a tenth short, except on the first one, which has none: the skill file has
compared and excluded days.

    uv run --directory engine python ../apps/web/e2e/fixtures/make_live_archive.py
"""

from __future__ import annotations

import json
import shutil
from datetime import date
from pathlib import Path

import pandas as pd

from vega.data.live_weather import local_day_bounds_utc
from vega.registry.check import load_registry
from vega.sim.forecast_skill import write_forecast_skill
from vega.sim.forecasts import pv_model_hash, save_forecast_snapshot
from vega.sim.history import compact_months, write_history_day, write_history_index
from vega.sim.launch_day import LaunchDayOutput
from vega.sim.ledger import build_ledger_row, update_daily_ledger

HERE = Path(__file__).resolve().parent
ARCHIVE = HERE / "live-archive"
PUBLISHED = HERE.parents[1] / "public" / "runs" / "2026-05-26"
CLOSED_MONTH = [date(2026, 11, 29), date(2026, 11, 30)]
CURRENT_MONTH = [date(2026, 12, 8)]
UPDATED_UTC = "2026-12-10T07:05:00Z"
FORECAST_OVER_OBSERVED = 0.9


def main() -> None:
    quarters = pd.read_parquet(PUBLISHED.with_suffix(".parquet"))
    published = json.loads(PUBLISHED.with_suffix(".manifest.json").read_text(encoding="utf-8"))
    shutil.rmtree(ARCHIVE, ignore_errors=True)
    reg = load_registry()
    rows = []
    for number, day in enumerate(CLOSED_MONTH + CURRENT_MONTH, start=1):
        start, _ = local_day_bounds_utc(day)
        moved = quarters.set_axis(quarters.index + (start - quarters.index[0]))
        moved["price_es_eur_per_mwh"] += number
        manifest = {**published, "date": day.isoformat(), "real_day_kind": "observed"}
        write_history_day(ARCHIVE, day, quarters=moved, manifest=manifest)
        run = LaunchDayOutput(day.isoformat(), moved, manifest)
        rows.append(build_ledger_row(run, day_kind="observed", updated_utc=UPDATED_UTC))
        if number > 1:
            available = moved["p_pv_ac_available_mw"] * FORECAST_OVER_OBSERVED
            expected = moved.assign(p_pv_ac_available_mw=available)
            save_forecast_snapshot(
                LaunchDayOutput(run.date_iso, expected, manifest),
                ARCHIVE,
                issued_utc=UPDATED_UTC,
                pv_model_hash=pv_model_hash(reg),
            )
    _, ledger_csv = update_daily_ledger(ARCHIVE, rows, reg=reg, updated_utc=UPDATED_UTC)
    write_forecast_skill(ARCHIVE, updated_utc=UPDATED_UTC)
    compact_months(ARCHIVE, CURRENT_MONTH[0])
    write_history_index(ARCHIVE, updated_utc=UPDATED_UTC)
    # The web reads neither of these.
    shutil.rmtree(ARCHIVE / "forecasts")
    ledger_csv.unlink()


if __name__ == "__main__":
    main()
