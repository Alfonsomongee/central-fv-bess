"""The Supabase mirror never stops a run and never leaks its key (A4). No network."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest
import requests

from vega.data.http import RetryPolicy
from vega.sim.ledger import BASE_COLUMNS, LEDGER_COLUMNS
from vega.sim.supabase_sync import SYNC_STATE, sync_ledger

KEY = "service-role-secret-value"
URL = "https://project.supabase.example"


def _rows(*days: str, value: float = 1.0) -> list[dict[str, Any]]:
    return [{"date_local": d, "day_kind": "observed", "pv_available_mwh": value} for d in days]


def _response(status: int, body: Any = None) -> requests.Response:
    res = requests.Response()
    res.status_code = status
    res._content = json.dumps(body).encode()
    return res


class FakeTable:
    """PostgREST endpoint of one table with a given set of columns."""

    def __init__(self, columns: tuple[str, ...] = LEDGER_COLUMNS) -> None:
        self.columns = columns
        self.rows: dict[str, dict[str, Any]] = {}
        self.batches: list[list[str]] = []
        self.answers: list[requests.Response | Exception] = []

    def __call__(self, method: str, url: str, **kwargs: Any) -> requests.Response:
        assert (method, url) == ("POST", f"{URL}/rest/v1/daily_ledger")
        assert kwargs["params"] == {"on_conflict": "date_local"}
        assert kwargs["headers"]["apikey"] == KEY
        assert kwargs["headers"]["Prefer"] == "resolution=merge-duplicates"
        if self.answers:
            answer = self.answers.pop(0)
            if isinstance(answer, Exception):
                raise answer
            return answer
        unknown = [c for c in kwargs["json"][0] if c not in self.columns]
        if unknown:
            return _response(400, {"code": "PGRST204", "message": f"no column {unknown[0]}"})
        self.batches.append([r["date_local"] for r in kwargs["json"]])
        for row in kwargs["json"]:
            self.rows.setdefault(row["date_local"], {}).update(row)
        return _response(201)


def _sync(rows: list[dict[str, Any]], history: Path, table: FakeTable) -> Any:
    return sync_ledger(
        rows,
        history,
        supabase_url=URL,
        service_role_key=KEY,
        policy=RetryPolicy(attempts=2),
        transport=table,
        sleep=lambda _s: None,
    )


def test_without_credentials_nothing_is_sent(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    assert sync_ledger(_rows("2026-12-09"), tmp_path).status == "disabled"
    assert not (tmp_path / SYNC_STATE).exists()


def test_only_changed_rows_travel(tmp_path: Path) -> None:
    table = FakeTable()
    assert _sync(_rows("2026-12-09", "2026-12-10"), tmp_path, table).rows == 2
    assert _sync(_rows("2026-12-09", "2026-12-10"), tmp_path, table).status == "up_to_date"
    rows = _rows("2026-12-09") + _rows("2026-12-10", value=2.0) + _rows("2026-12-11")
    assert _sync(rows, tmp_path, table).rows == 2
    assert table.batches == [["2026-12-09", "2026-12-10"], ["2026-12-10", "2026-12-11"]]


def test_a_missed_sync_is_repaired_by_the_next_run(tmp_path: Path) -> None:
    table = FakeTable()
    table.answers = [requests.ReadTimeout("slow"), requests.ReadTimeout("slow")]
    failed = _sync(_rows("2026-12-09"), tmp_path, table)
    assert failed.status == "failed"
    assert "timed out" in failed.detail
    # Next day the row that was missed goes up together with the new one.
    assert _sync(_rows("2026-12-09", "2026-12-10"), tmp_path, table).rows == 2
    assert set(table.rows) == {"2026-12-09", "2026-12-10"}


@pytest.mark.parametrize("status", [401, 500, 503])
def test_a_provider_error_is_reported_without_the_key(tmp_path: Path, status: int) -> None:
    table = FakeTable()
    table.answers = [_response(status, {"message": f"bad key {KEY}"})] * 2
    report = _sync(_rows("2026-12-09"), tmp_path, table)
    assert report.status == "failed"
    assert str(status) in str(report)
    assert KEY not in str(report)
    # The log of the workflow is public and GitHub only masks the whole address.
    assert URL.removeprefix("https://") not in str(report)
    assert not (tmp_path / SYNC_STATE).exists()


def test_a_malformed_address_does_not_stop_the_publication(tmp_path: Path) -> None:
    report = sync_ledger(
        _rows("2026-12-09"), tmp_path, supabase_url="https://[bad", service_role_key=KEY
    )
    assert report.status == "failed"
    assert "[bad" not in str(report)


def test_a_transient_error_is_retried(tmp_path: Path) -> None:
    table = FakeTable()
    table.answers = [_response(503)]
    assert _sync(_rows("2026-12-09"), tmp_path, table).status == "synced"


def test_a_table_without_the_new_columns_gets_the_old_ones(tmp_path: Path) -> None:
    """The migration is applied by hand, later than the code that writes the new columns."""
    old_table = FakeTable(BASE_COLUMNS)
    report = _sync(_rows("2026-12-09"), tmp_path, old_table)
    assert (report.status, report.rows) == ("synced_base_columns", 1)
    assert "0002_daily_ledger_additive.sql" in str(report)
    assert set(old_table.rows["2026-12-09"]) == set(BASE_COLUMNS)
    # Unchanged rows are not sent again while the table stays the same...
    report = _sync(_rows("2026-12-09", "2026-12-10"), tmp_path, old_table)
    assert (report.status, report.rows) == ("synced_base_columns", 1)
    # ...and the first run after the migration completes all of them.
    old_table.columns = LEDGER_COLUMNS
    report = _sync(_rows("2026-12-09", "2026-12-10"), tmp_path, old_table)
    assert (report.status, report.rows) == ("synced", 2)
    assert old_table.rows["2026-12-09"]["pv_available_mwh"] == 1.0
    assert _sync(_rows("2026-12-09", "2026-12-10"), tmp_path, old_table).status == "up_to_date"


def test_a_broken_state_file_only_means_sending_everything(tmp_path: Path) -> None:
    (tmp_path / SYNC_STATE).write_text("{", encoding="utf-8")
    assert _sync(_rows("2026-12-09"), tmp_path, FakeTable()).rows == 1
