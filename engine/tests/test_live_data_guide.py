"""``docs/LIVE_DATA.md``: its column dictionary and its Python example are true (C9)."""

from __future__ import annotations

import re
from datetime import timedelta
from pathlib import Path

import pandas as pd
import pytest
from live_fixtures import NOW, fast_simulate_day, publish_offline

from vega.contracts import RunQuarter
from vega.contracts.generated.daily_ledger import LedgerRow
from vega.defaults import DEFAULT_LAUNCH_DAY, DEFAULT_RUNS_DIR, REPO_ROOT
from vega.sim import real_day

GUIDE = REPO_ROOT / "docs" / "LIVE_DATA.md"
PUBLISHED = DEFAULT_RUNS_DIR / f"{DEFAULT_LAUNCH_DAY.isoformat()}.parquet"


def test_the_contract_has_every_column_of_a_published_day_in_its_order() -> None:
    quarters = pd.read_parquet(PUBLISHED)
    columns = [quarters.index.name, *quarters.columns]
    documented = list(RunQuarter.model_fields)
    assert [c for c in documented if c in columns] == columns
    optional = {name for name, f in RunQuarter.model_fields.items() if not f.is_required()}
    assert set(documented) - set(columns) == {c for c in optional if c.startswith("ems_mpc_")}


def test_every_published_quarter_follows_the_contract() -> None:
    quarters = pd.read_parquet(PUBLISHED).reset_index()
    quarters["timestamp_utc"] = quarters["timestamp_utc"].dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    for record in quarters.to_dict("records"):
        RunQuarter.model_validate(record)


def test_the_guide_lists_every_column() -> None:
    text = GUIDE.read_text(encoding="utf-8")
    for column in [*RunQuarter.model_fields, *LedgerRow.model_fields]:
        assert f"| `{column}` |" in text


def test_the_python_example_runs(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(real_day, "simulate_day", fast_simulate_day)
    live = tmp_path / "live"
    for ago in (1, 0):
        now = NOW - timedelta(days=ago)
        publish_offline(tmp_path, now, out_dir=live, history_dir=live / "history")
    found = re.findall(r"```python\n(.*?)```", GUIDE.read_text(encoding="utf-8"), re.S)
    assert len(found) == 1
    example, replaced = re.subn(
        r'BASE = "https://[^"]+/live-runs/"', f'BASE = "{live.as_uri()}/"', found[0]
    )
    assert replaced == 1
    exec(compile(example, str(GUIDE), "exec"), {})  # the text of this repository
    out = capsys.readouterr().out
    assert "2026-12-09" in out
    assert "MWh" in out
