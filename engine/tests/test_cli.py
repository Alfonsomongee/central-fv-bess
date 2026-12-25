"""The command line: every name, option and exit code is a contract (CI, docs and workflows)."""

from __future__ import annotations

import argparse
import json
import re
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import pandas as pd
import pytest

from vega.cli import build_parser, main
from vega.defaults import (
    DEFAULT_BIBLIOGRAPHY_JSON_PATH,
    DEFAULT_BOE_PROJECTS_JSON_PATH,
    DEFAULT_EQUIPMENT_JSON_PATH,
    DEFAULT_INTERANNUAL_JSON_PATH,
    DEFAULT_LAYOUT_JSON_PATH,
    DEFAULT_REGISTRY_JSON_PATH,
    DEFAULT_RUNS_DIR,
    DEFAULT_TOPOLOGY_JSON_PATH,
)
from vega.sim.annual import AnnualOutput
from vega.sim.launch_day import LaunchDayOutput

REGISTRY = {"--registry-dir", "--adr-dir"}
PERIOD = {"--weather-csv", "--market-csv", "--start", "--end"}
COMMANDS: dict[str, set[str]] = {
    "registry check": {"--dir", "--adr-dir", "--illustrative", "--json"},
    "registry export": {"--out", *REGISTRY},
    "bibliography export": {"--out", *REGISTRY},
    "references export": {"--data", "--out"},
    "trace export": {"--out"},
    "topology check": {"--file", "--json", *REGISTRY},
    "topology export": {"--file", "--out", *REGISTRY},
    "assets check": {"--file", "--topology", "--json", *REGISTRY},
    "assets export": {"--file", "--out", "--topology", *REGISTRY},
    "layout export": {"--out", *REGISTRY},
    "validation export": {"--out", *REGISTRY},
    "validation interannual": {"--prepare", "--out", "--weather-csv", *REGISTRY},
    "dataset export": {"--out-dir"},
    "select-day": {"--start", "--end", "--cache-dir", "--top", "--refresh", *REGISTRY},
    "annual": {"--prepare", "--cache-dir", "--out-dir"},
    "raster": {"--year-json", "--out-dir"},
    "erni": {"--csv", "--out-dir", "--post-dir"},
    "volt": {"--out-dir", "--post-dir"},
    "capture": {"--out-dir", *PERIOD, *REGISTRY},
    "sensitivity": {
        *("--powers", "--durations", "--no-degradation", "--no-cycle-cost-sweep", "--out-dir"),
        *PERIOD,
        *REGISTRY,
    },
    "run launch-day": {"--date", "--out-dir", "--topology", *REGISTRY},
    "run real-days": {"--out-dir", "--cache-dir", "--history-dir", "--sync-supabase"},
    "run backfill": {"--from", "--to", "--history-dir", "--cache-dir", "--dry-run"},
    "run event": {"--out-dir", "--grid", *REGISTRY},
    "dip": {"--out-dir", "--post-dir"},
    "verify": {"--public-dir", "--live-dir", "--json"},
    "doctor": {"--json"},
}


def _commands(
    parser: argparse.ArgumentParser, path: tuple[str, ...] = ()
) -> Iterator[tuple[str, argparse.ArgumentParser]]:
    groups = [a for a in parser._actions if isinstance(a, argparse._SubParsersAction)]
    if not groups:
        yield " ".join(path), parser
    for group in groups:
        for name, child in group.choices.items():
            yield from _commands(child, (*path, name))


def test_names_and_options_do_not_change_by_accident() -> None:
    found = {
        name: {o for a in parser._actions for o in a.option_strings} - {"-h", "--help"}
        for name, parser in _commands(build_parser())
    }
    assert found == COMMANDS


@pytest.mark.parametrize("command", ["", *COMMANDS])
def test_every_command_explains_itself(command: str, capsys: pytest.CaptureFixture[str]) -> None:
    with pytest.raises(SystemExit) as stop:
        main([*command.split(), "--help"])
    assert stop.value.code == 0
    out = capsys.readouterr().out
    assert out.startswith(f"usage: vega {command}".rstrip())
    for option in COMMANDS.get(command, ()):
        assert option in out


@pytest.mark.parametrize("command", [c.split()[0] for c in COMMANDS if " " in c])
def test_a_group_without_its_command_is_a_usage_error(command: str) -> None:
    with pytest.raises(SystemExit) as stop:
        main([command])
    assert stop.value.code == 2


@pytest.mark.parametrize(
    ("command", "published"),
    [
        ("registry export", DEFAULT_REGISTRY_JSON_PATH),
        ("bibliography export", DEFAULT_BIBLIOGRAPHY_JSON_PATH),
        ("references export", DEFAULT_BOE_PROJECTS_JSON_PATH),
        ("topology export", DEFAULT_TOPOLOGY_JSON_PATH),
        ("assets export", DEFAULT_EQUIPMENT_JSON_PATH),
        ("layout export", DEFAULT_LAYOUT_JSON_PATH),
        ("validation interannual", DEFAULT_INTERANNUAL_JSON_PATH),
    ],
)
def test_an_export_writes_what_is_published(command: str, published: Path, tmp_path: Path) -> None:
    out = tmp_path / published.name
    assert main([*command.split(), "--out", str(out)]) == 0
    assert _without_version(out) == _without_version(published)


def _without_version(path: Path) -> bytes:
    """A release does not remake what it does not change: the file keeps the engine that made it."""
    return re.sub(rb'"engine_version": "[^"]+"', b"", path.read_bytes())


def _fake_git(dirty: str) -> Callable[..., str]:
    return lambda *args: "c0ffee" if args[0] == "rev-parse" else dirty


def test_the_trace_is_pinned_to_the_current_commit(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("vega.trace._git", _fake_git(dirty=""))
    out = tmp_path / "trace.json"
    assert main(["trace", "export", "--out", str(out)]) == 0
    assert json.loads(out.read_text("utf-8"))["commit"] == "c0ffee"


def test_the_trace_is_not_written_if_the_code_differs_from_the_commit(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr("vega.trace._git", _fake_git(dirty=" M engine/vega/pv/model.py"))
    out = tmp_path / "trace.json"
    assert main(["trace", "export", "--out", str(out)]) == 1
    assert "commit them before exporting the trace" in capsys.readouterr().err
    assert not out.exists()


@pytest.mark.parametrize(
    ("command", "hash_name"),
    [
        ("registry check", "registry_hash"),
        ("topology check", "topology_hash"),
        ("assets check", "equipment_hash"),
    ],
)
def test_a_check_prints_the_hash_of_what_it_checked(
    command: str, hash_name: str, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main(command.split()) == 0
    out = capsys.readouterr().out
    assert "OK: " in out
    assert f"{hash_name}: " in out


@pytest.mark.parametrize(
    ("command", "facts"),
    [
        ("registry check", {"registry_hash", "parameters", "verified", "illustrative"}),
        ("topology check", {"topology_hash", "buses"}),
        ("assets check", {"equipment_hash", "equipment"}),
    ],
)
def test_a_check_can_answer_in_json(
    command: str, facts: set[str], tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main([*command.split(), "--json"]) == 0
    good = json.loads(capsys.readouterr().out)
    assert good["ok"] is True
    assert good["problems"] == []
    assert facts <= good.keys()
    source = "--dir" if command == "registry check" else "--file"
    broken = tmp_path / "broken.yaml"
    broken.write_text("nothing: true\n", encoding="utf-8")
    where = tmp_path if source == "--dir" else broken
    assert main([*command.split(), source, str(where), "--json"]) == 1
    bad = json.loads(capsys.readouterr().out)
    assert bad["ok"] is False
    assert bad["problems"]


@pytest.mark.parametrize(
    "command",
    [
        "registry export",
        "bibliography export",
        "topology export",
        "assets export",
        "layout export",
        "validation export",
        "validation interannual",
    ],
)
def test_a_broken_registry_is_an_error_and_nothing_is_written(
    command: str, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    (tmp_path / "registry").mkdir()
    (tmp_path / "registry" / "site.yaml").write_text("site.latitude_deg: 38.9\n", encoding="utf-8")
    out = tmp_path / "out.json"
    args = [*command.split(), "--out", str(out), "--registry-dir", str(tmp_path / "registry")]
    assert main(args) == 1
    assert capsys.readouterr().err.strip()
    assert not out.exists()


def test_the_launch_day_is_written_where_it_is_told(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """The simulation has its own test; here it answers with the published run."""
    asked: dict[str, Any] = {}

    def published(**kwargs: Any) -> LaunchDayOutput:
        asked.update(kwargs)
        day = kwargs["launch_day"].isoformat()
        return LaunchDayOutput(
            date_iso=day,
            timeseries=pd.read_parquet(DEFAULT_RUNS_DIR / f"{day}.parquet"),
            manifest=json.loads((DEFAULT_RUNS_DIR / f"{day}.manifest.json").read_text("utf-8")),
        )

    monkeypatch.setattr("vega.sim.run_launch_day", published)
    assert main(["run", "launch-day", "--out-dir", str(tmp_path)]) == 0
    assert asked["launch_day"].isoformat() == "2026-05-26"
    for name in ("2026-05-26.manifest.json", "2026-05-26.parquet"):
        assert (tmp_path / name).read_bytes() == (DEFAULT_RUNS_DIR / name).read_bytes()


def test_the_year_is_written_where_it_is_told(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    path = DEFAULT_RUNS_DIR / "year.json"
    doc = json.loads(path.read_text("utf-8"))
    published = AnnualOutput(
        year_id="year",
        days=pd.DataFrame(doc["days"], index=doc["dates"]),
        manifest=doc["manifest"],
        degradation_10y=doc["degradation_10y"],
    )
    monkeypatch.setattr("vega.sim.annual.run_annual", lambda: published)
    assert main(["annual", "--out-dir", str(tmp_path)]) == 0
    assert (tmp_path / path.name).read_bytes() == path.read_bytes()


def test_voltage_control_is_written_where_it_is_told(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    path = DEFAULT_RUNS_DIR / "voltage_control.json"
    payload = json.loads(path.read_text("utf-8"))
    monkeypatch.setattr("vega.grid.voltage_control.run_voltage_control", lambda: payload)
    assert main(["volt", "--out-dir", str(tmp_path)]) == 0
    assert (tmp_path / path.name).read_bytes() == path.read_bytes()
    out = capsys.readouterr().out
    assert all(f"{name}: net " in out for name in payload["totals"])
