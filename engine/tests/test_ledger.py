"""Tests for cumulative daily ledger, D-1 forecast snapshots and optional Supabase upsert (ADR 0025)."""

from __future__ import annotations

import csv
import json
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any
from unittest.mock import Mock

import pandas as pd

from vega.data.live_weather import FORECAST_URL, SATELLITE_ARCHIVE_URL
from vega.data.omie import parse_marginalpdbc
from vega.sim.ledger import (
    LEDGER_COLUMNS,
    build_ledger_row,
    load_forecast_snapshot,
    save_forecast_snapshot,
    update_daily_ledger,
    upsert_ledger_supabase,
)
from vega.sim.real_day import run_real_days

FIXTURES = Path(__file__).parent / "fixtures" / "live"


def _fake_fetch(url: str, params: dict[str, str | float]) -> dict[str, Any]:
    if url == SATELLITE_ARCHIVE_URL:
        name = "satellite_2026-12-10.json"
    elif url == FORECAST_URL and int(params["past_days"]) > 1:
        name = "forecast_observed_2026-12-09.json"
    elif url == FORECAST_URL and int(params["forecast_days"]) == 2:
        name = "forecast_today_2026-12-10.json"
    else:
        name = "forecast_scheduled_2026-12-11.json"
    return json.loads((FIXTURES / name).read_text(encoding="utf-8"))  # type: ignore[no-any-return]


def _fake_prices(day: date) -> pd.DataFrame:
    return parse_marginalpdbc((FIXTURES / f"marginalpdbc_{day.strftime('%Y%m%d')}.1").read_text(encoding="latin-1"))


def test_ledger_idempotent_merge_and_forecast_snapshot(tmp_path: Path) -> None:
    history_dir = tmp_path / "history"
    out_dir = tmp_path / "out"
    run_real_days(
        out_dir=out_dir,
        cache_dir=tmp_path / "cache",
        history_dir=history_dir,
        now_utc=datetime(2026, 12, 10, 14, 41, 36, tzinfo=UTC),
        fetch=_fake_fetch,
        prices_for=_fake_prices,
    )

    ledger_json = json.loads((history_dir / "daily-ledger.json").read_text(encoding="utf-8"))
    assert ledger_json["schema_version"] == 1
    assert ledger_json["columns"] == list(LEDGER_COLUMNS)
    dates = [r["date_local"] for r in ledger_json["rows"]]
    assert dates == ["2026-12-09", "2026-12-10"]
    assert ledger_json["rows"][0]["day_kind"] == "observed"
    assert ledger_json["rows"][1]["day_kind"] == "today"
    assert (history_dir / "days" / "2026-12-09.parquet").is_file()

    # D-1 scheduled forecast was archived for 2026-12-11 and reloads cleanly.
    fc_11 = load_forecast_snapshot("2026-12-11", history_dir)
    assert fc_11 is not None and len(fc_11) == 96

    # Trying to downgrade 2026-12-09 from observed -> today does not overwrite or duplicate.
    downgrade = dict(ledger_json["rows"][0], day_kind="today", revenue_perfect_eur=999999.0)
    _, csv_path = update_daily_ledger(history_dir, [downgrade])
    after = json.loads((history_dir / "daily-ledger.json").read_text(encoding="utf-8"))
    assert len(after["rows"]) == 2
    assert after["rows"][0]["day_kind"] == "observed"
    assert after["rows"][0]["revenue_perfect_eur"] != 999999.0

    with csv_path.open("r", encoding="utf-8") as f:
        csv_rows = list(csv.DictReader(f))
    assert [r["date_local"] for r in csv_rows] == ["2026-12-09", "2026-12-10"]


def test_supabase_upsert_skips_without_secrets_and_posts_with_secrets(
    monkeypatch: Any,
) -> None:
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    assert upsert_ledger_supabase([{"date_local": "2026-12-09"}]) is False

    mock_resp = Mock()
    mock_post = Mock(return_value=mock_resp)
    monkeypatch.setattr("vega.sim.ledger.requests.post", mock_post)

    ok = upsert_ledger_supabase(
        [{"date_local": "2026-12-09", "revenue_perfect_eur": 1234.5}],
        supabase_url="https://example.supabase.co/",
        service_role_key="secret-role-key",
    )
    assert ok is True
    mock_post.assert_called_once()
    args, kwargs = mock_post.call_args
    assert args[0] == "https://example.supabase.co/rest/v1/daily_ledger?on_conflict=date_local"
    assert kwargs["headers"]["Prefer"] == "resolution=merge-duplicates"
    assert kwargs["headers"]["apikey"] == "secret-role-key"
    mock_resp.raise_for_status.assert_called_once()
    # Clean unused imports reference check.
    assert callable(build_ledger_row) and callable(save_forecast_snapshot)
