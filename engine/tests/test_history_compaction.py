"""Monthly compaction of live-runs day Parquets (ADR 0037)."""

from __future__ import annotations

from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd

from vega.data.live_weather import local_day_bounds_utc
from vega.sim.history import compact_months


def _day(history: Path, day: date, value: float) -> pd.DataFrame:
    t0, t1 = local_day_bounds_utc(day)
    idx = pd.date_range(t0, t1, freq="15min", inclusive="left", name="timestamp_utc")
    df = pd.DataFrame({"p_poi_mw": np.full(len(idx), value)}, index=idx)
    days = history / "days"
    days.mkdir(parents=True, exist_ok=True)
    df.to_parquet(days / f"{day.isoformat()}.parquet", engine="pyarrow", compression="zstd")
    return df


def test_complete_months_are_compacted_and_current_month_kept(tmp_path: Path) -> None:
    first = _day(tmp_path, date(2026, 11, 29), 1.0)
    second = _day(tmp_path, date(2026, 11, 30), 2.0)
    _day(tmp_path, date(2026, 12, 1), 3.0)

    written = compact_months(tmp_path, date(2026, 12, 2))

    assert [p.name for p in written] == ["2026-11.parquet"]
    month = pd.read_parquet(tmp_path / "months" / "2026-11.parquet")
    pd.testing.assert_frame_equal(month, pd.concat([first, second]), check_freq=False)
    left = sorted(p.name for p in (tmp_path / "days").iterdir())
    assert left == ["2026-12-01.parquet"]


def test_a_day_rewritten_after_compaction_replaces_its_rows(tmp_path: Path) -> None:
    _day(tmp_path, date(2026, 11, 29), 1.0)
    _day(tmp_path, date(2026, 11, 30), 2.0)
    compact_months(tmp_path, date(2026, 12, 1))

    # The hourly run refreshes yesterday (30 Nov) after the month was compacted.
    fresh = _day(tmp_path, date(2026, 11, 30), 5.0)
    compact_months(tmp_path, date(2026, 12, 1))

    month = pd.read_parquet(tmp_path / "months" / "2026-11.parquet")
    assert len(month) == 2 * len(fresh)
    assert (month.loc[fresh.index, "p_poi_mw"] == 5.0).all()  # literal-ok: test value
    assert not any((tmp_path / "days").iterdir())


def test_nothing_to_do_without_days(tmp_path: Path) -> None:
    assert compact_months(tmp_path, date(2026, 12, 1)) == []
