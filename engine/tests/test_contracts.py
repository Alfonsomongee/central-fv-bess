"""The published files and their schemas say the same thing (``packages/schema``)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest
from pydantic import BaseModel, ValidationError

from vega.artifacts import write_json
from vega.contracts import DailyLedger, ForecastSnapshot, LiveIndex, RunManifest, YearRun, parse
from vega.registry.check import REPO_ROOT
from vega.sim.ledger import BASE_COLUMNS, LEDGER_COLUMNS

RUNS = REPO_ROOT / "apps" / "web" / "public" / "runs"
#: Files of the live-runs branch as published on 2026-12-22, before the additive fields.
LIVE = Path(__file__).parent / "fixtures" / "live_runs"


@pytest.mark.parametrize(
    ("model", "path"),
    [
        (RunManifest, RUNS / "2026-05-26.manifest.json"),
        (YearRun, RUNS / "year.json"),
        (LiveIndex, LIVE / "index.json"),
        (RunManifest, LIVE / "today.manifest.json"),
        (DailyLedger, LIVE / "history" / "daily-ledger.json"),
        (ForecastSnapshot, LIVE / "history" / "forecasts" / "2026-12-23.json"),
    ],
    ids=lambda v: v.name if isinstance(v, Path) else v.__name__,
)
def test_what_is_published_follows_its_schema(model: type[BaseModel], path: Path) -> None:
    parse(model, path.read_text(encoding="utf-8"))


def test_the_schema_of_a_ledger_row_lists_the_columns_of_the_engine_in_order() -> None:
    row: dict[str, Any] = DailyLedger.model_json_schema()["$defs"]["LedgerRow"]
    assert tuple(row["properties"]) == LEDGER_COLUMNS
    assert tuple(row["required"]) == BASE_COLUMNS


def _index() -> dict[str, Any]:
    doc: dict[str, Any] = json.loads((LIVE / "index.json").read_text(encoding="utf-8"))
    return doc


@pytest.mark.parametrize(
    "change",
    [{"schema_version": 2}, {"generated_utc": "22/12/2026"}, {"undocumented": 1}],
    ids=["version", "format", "unknown field"],
)
def test_a_file_that_breaks_its_contract_is_not_written(
    tmp_path: Path, change: dict[str, Any]
) -> None:
    path = write_json(tmp_path / "index.json", _index(), contract=LiveIndex)
    before = path.read_bytes()
    with pytest.raises(ValidationError):
        write_json(path, _index() | change, contract=LiveIndex)
    assert path.read_bytes() == before


def test_a_number_written_as_text_breaks_the_contract() -> None:
    doc = json.loads((LIVE / "history" / "daily-ledger.json").read_text(encoding="utf-8"))
    doc["rows"][0]["poi_export_mwh"] = "272.3"
    with pytest.raises(ValidationError, match="poi_export_mwh"):
        parse(DailyLedger, json.dumps(doc))
