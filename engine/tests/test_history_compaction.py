"""Archive of observed days and its monthly compaction (ADR 0037, ADR 0044)."""

from __future__ import annotations

import json
from datetime import date
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import pytest
from live_fixtures import fake_prices, fast_simulate_day

from vega.artifacts import sha256_file
from vega.data.live_weather import local_day_bounds_utc
from vega.sim.history import (
    HistoryCorruptError,
    compact_months,
    read_history_day,
    read_history_manifest,
    write_history_day,
    write_history_index,
)
from vega.sim.history_guard import lost_history

STAMP = "2026-12-10T14:41:36Z"


def _manifest(day: date, value: float) -> dict[str, Any]:
    prices = fake_prices(date(2026, 12, 9))
    t0, _ = local_day_bounds_utc(day)
    prices.index = pd.date_range(t0, periods=len(prices), freq="15min")
    out = fast_simulate_day(date_iso=day.isoformat(), prices_df=prices)
    out.manifest["kpis"]["hybrid_revenue_eur"] = value
    return out.manifest


def _day(history: Path, day: date, value: float, *, manifest: bool = True) -> pd.DataFrame:
    t0, t1 = local_day_bounds_utc(day)
    idx = pd.date_range(t0, t1, freq="15min", inclusive="left", name="timestamp_utc")
    df = pd.DataFrame({"p_poi_mw": np.full(len(idx), value)}, index=idx)
    write_history_day(history, day, quarters=df, manifest=_manifest(day, value))
    if not manifest:  # As published before the manifests were archived.
        (history / "days" / f"{day}.manifest.json").unlink()
    return df


def _revenue(history: Path, day: date) -> float | None:
    manifest = read_history_manifest(history, day)
    return None if manifest is None else float(manifest["kpis"]["hybrid_revenue_eur"])


def test_complete_months_are_compacted_and_current_month_kept(tmp_path: Path) -> None:
    first = _day(tmp_path, date(2026, 11, 29), 1.0)
    second = _day(tmp_path, date(2026, 11, 30), 2.0)
    _day(tmp_path, date(2026, 12, 1), 3.0)

    written = compact_months(tmp_path, date(2026, 12, 2))

    assert [p.name for p in written] == ["2026-11.parquet"]
    month = pd.read_parquet(tmp_path / "months" / "2026-11.parquet")
    pd.testing.assert_frame_equal(month, pd.concat([first, second]), check_freq=False)
    left = sorted(p.name for p in (tmp_path / "days").iterdir())
    assert left == ["2026-12-01.manifest.json", "2026-12-01.parquet"]
    assert _revenue(tmp_path, date(2026, 11, 29)) == 1.0
    assert _revenue(tmp_path, date(2026, 12, 1)) == 3.0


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
    assert _revenue(tmp_path, date(2026, 11, 29)) == 1.0
    assert _revenue(tmp_path, date(2026, 11, 30)) == 5.0


def test_nothing_to_do_without_days(tmp_path: Path) -> None:
    assert compact_months(tmp_path, date(2026, 12, 1)) == []


def test_a_day_without_manifest_is_compacted_and_says_so(tmp_path: Path) -> None:
    _day(tmp_path, date(2026, 11, 29), 1.0, manifest=False)
    _day(tmp_path, date(2026, 11, 30), 2.0)
    compact_months(tmp_path, date(2026, 12, 1))
    assert read_history_day(tmp_path, date(2026, 11, 29)) is not None
    assert _revenue(tmp_path, date(2026, 11, 29)) is None
    assert _revenue(tmp_path, date(2026, 11, 30)) == 2.0


def test_an_unreadable_month_of_manifests_is_not_an_empty_one(tmp_path: Path) -> None:
    _day(tmp_path, date(2026, 11, 30), 2.0)
    compact_months(tmp_path, date(2026, 12, 1))
    target = tmp_path / "months" / "2026-11.manifests.json"
    target.write_text("{", encoding="utf-8")
    _day(tmp_path, date(2026, 11, 29), 1.0)
    with pytest.raises(HistoryCorruptError, match="2026-11"):
        compact_months(tmp_path, date(2026, 12, 1))
    assert target.read_text(encoding="utf-8") == "{"
    assert (tmp_path / "days" / "2026-11-29.parquet").is_file()


def test_the_index_tells_where_each_day_is(tmp_path: Path) -> None:
    _day(tmp_path, date(2026, 11, 29), 1.0, manifest=False)
    _day(tmp_path, date(2026, 11, 30), 2.0)
    compact_months(tmp_path, date(2026, 12, 1))
    _day(tmp_path, date(2026, 12, 1), 3.0)
    doc = json.loads(write_history_index(tmp_path, updated_utc=STAMP).read_text(encoding="utf-8"))
    month, manifests = "months/2026-11.parquet", "months/2026-11.manifests.json"
    loose = "days/2026-12-01"
    assert doc["days"] == [
        {"date_local": "2026-11-29", "parquet": month, "manifest": None},
        {"date_local": "2026-11-30", "parquet": month, "manifest": manifests},
        {
            "date_local": "2026-12-01",
            "parquet": f"{loose}.parquet",
            "manifest": f"{loose}.manifest.json",
        },
    ]
    assert set(doc["files"]) == {
        month,
        manifests,
        f"{loose}.parquet",
        f"{loose}.manifest.json",
    }
    for path, entry in doc["files"].items():
        assert entry == {
            "sha256": sha256_file(tmp_path / path),
            "bytes": (tmp_path / path).stat().st_size,
        }


def test_the_guard_counts_manifests_wherever_they_are(tmp_path: Path) -> None:
    before, after = tmp_path / "before", tmp_path / "after"
    for history in (before, after):
        _day(history, date(2026, 11, 29), 1.0)
        _day(history, date(2026, 11, 30), 2.0)
    compact_months(after, date(2026, 12, 1))
    assert lost_history(before, after) == []

    (after / "months" / "2026-11.manifests.json").unlink()
    assert lost_history(before, after) == [
        "manifest of 2026-11-29 is missing",
        "manifest of 2026-11-30 is missing",
    ]
