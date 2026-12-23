"""Optional copy of the daily ledger in Supabase (ADR 0025).

The files of ``live-runs`` are the ledger; this table is a mirror. A sync therefore never raises:
it reports what happened and the run goes on. ``history/supabase-sync.json`` remembers the digest
of every row the table has confirmed, so only changed rows travel and a failed sync is retried by
the next run.
"""

from __future__ import annotations

import hashlib
import json
import os
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal
from urllib.parse import urlsplit

import requests

from vega.artifacts import write_json
from vega.data.http import DEFAULT_POLICY, RetryPolicy, Transport, request
from vega.sim.history import HistoryCorruptError, read_json_object
from vega.sim.ledger import BASE_COLUMNS, LEDGER_COLUMNS

SYNC_STATE = "supabase-sync.json"
#: PostgREST: the payload names a column the table does not have (yet).
UNKNOWN_COLUMN_CODE = "PGRST204"

SyncStatus = Literal["disabled", "up_to_date", "synced", "synced_base_columns", "failed"]


@dataclass(frozen=True)
class SyncReport:
    status: SyncStatus
    rows: int = 0
    detail: str = ""

    def __str__(self) -> str:
        return {
            "disabled": "Supabase: off (not requested, no history or no credentials)",
            "up_to_date": "Supabase: up to date",
            "synced": f"Supabase: {self.rows} row(s) synced",
            "synced_base_columns": (
                f"Supabase: {self.rows} row(s) synced without the columns the table lacks; apply "
                "supabase/migrations/0002_daily_ledger_additive.sql"
            ),
            "failed": f"Supabase: sync failed, the next run retries ({self.detail})",
        }[self.status]


def _digest(row: dict[str, Any]) -> str:
    text = json.dumps([row.get(c) for c in LEDGER_COLUMNS], sort_keys=True)
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]


def _read_state(path: Path) -> tuple[bool, dict[str, str]]:
    """Whether the table had every column last time, and the digest of each confirmed row."""
    try:
        state = read_json_object(path)
    except HistoryCorruptError:
        state = None  # Only a cache of what was sent: without it everything is sent again.
    if state is None or not isinstance(state.get("rows"), dict):
        return True, {}
    return state.get("columns") == "all", {str(k): str(v) for k, v in state["rows"].items()}


def _is_unknown_column(exc: requests.RequestException) -> bool:
    if exc.response is None:
        return False
    try:
        body = exc.response.json()
    except ValueError:
        return False
    return isinstance(body, dict) and body.get("code") == UNKNOWN_COLUMN_CODE


def sync_ledger(
    rows: Sequence[dict[str, Any]],
    history_dir: Path,
    *,
    supabase_url: str | None = None,
    service_role_key: str | None = None,
    policy: RetryPolicy = DEFAULT_POLICY,
    transport: Transport | None = None,
    sleep: Callable[[float], None] | None = None,
) -> SyncReport:
    """Upsert the rows the table has not confirmed. Never raises on a provider failure."""
    url = (supabase_url or os.environ.get("SUPABASE_URL", "")).strip().rstrip("/")
    key = (service_role_key or os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")).strip()
    if not url or not key:
        return SyncReport("disabled")

    try:
        urlsplit(url)
    except ValueError:
        return SyncReport("failed", detail="SUPABASE_URL is not a valid address")

    state_path = history_dir / SYNC_STATE
    had_all_columns, confirmed = _read_state(state_path)
    digests = {str(row["date_local"]): _digest(row) for row in rows}
    changed = [r for r in rows if confirmed.get(str(r["date_local"])) != digests[r["date_local"]]]
    # While the table lacks the added columns every row still owes them, so the whole ledger is
    # offered again: the first run after the migration completes the table by itself.
    pending = changed if had_all_columns else list(rows)
    if not pending:
        return SyncReport("up_to_date")

    def upsert(batch: Sequence[dict[str, Any]], columns: Sequence[str]) -> None:
        request(
            "POST",
            f"{url}/rest/v1/daily_ledger",
            params={"on_conflict": "date_local"},
            headers={
                "apikey": key,
                "Authorization": f"Bearer {key}",
                "Prefer": "resolution=merge-duplicates",
            },
            json=[{c: row.get(c) for c in columns} for row in batch],
            policy=policy,
            transport=transport,
            sleep=sleep,
        )

    status: SyncStatus = "synced"
    sent: Sequence[dict[str, Any]] = pending
    try:
        try:
            upsert(pending, LEDGER_COLUMNS)
        except requests.HTTPError as exc:
            if not _is_unknown_column(exc):
                raise
            status, sent = "synced_base_columns", changed
            if changed:
                upsert(changed, BASE_COLUMNS)
    except requests.RequestException as exc:
        # `request` names the host only, and the log is public; the key never travels in a message.
        return SyncReport("failed", detail=str(exc).replace(urlsplit(url).netloc, "Supabase"))
    write_json(
        state_path,
        {"columns": "all" if status == "synced" else "base", "rows": digests},
        sort_keys=True,
    )
    return SyncReport(status, rows=len(sent))
