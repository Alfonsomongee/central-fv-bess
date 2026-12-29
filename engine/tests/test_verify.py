"""``vega verify``: what is published is what the repository would publish (C8)."""

from __future__ import annotations

import json
import shutil
from collections.abc import Callable
from datetime import timedelta
from pathlib import Path
from typing import Any

import pandas as pd
import pytest
from live_fixtures import NOW, fast_simulate_day, publish_offline

from vega.artifacts import write_json, write_parquet
from vega.cli import main
from vega.defaults import DEFAULT_PUBLIC_DIR
from vega.sim import real_day
from vega.verify import verify_live_runs, verify_published

FOLDERS = (
    *("bibliography", "equipment", "layout", "references"),
    *("registry", "runs", "topology", "validation"),
)
Edit = Callable[[dict[str, Any]], None]


@pytest.fixture
def public(tmp_path: Path) -> Path:
    for folder in FOLDERS:
        shutil.copytree(DEFAULT_PUBLIC_DIR / folder, tmp_path / "public" / folder)
    return tmp_path / "public"


@pytest.fixture
def live(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Two days of publications, as they are in the ``live-runs`` branch."""
    monkeypatch.setattr(real_day, "simulate_day", fast_simulate_day)
    root = tmp_path / "live"
    for now in (NOW - timedelta(days=1), NOW):
        publish_offline(tmp_path, now, out_dir=root, history_dir=root / "history")
    return root


def _edit(path: Path, change: Edit) -> None:
    doc = json.loads(path.read_text("utf-8"))
    change(doc)
    write_json(path, doc)


def _problems(root: Path, live: bool = False) -> list[str]:
    report = verify_live_runs(root) if live else verify_published(root)
    return [str(p) for p in report.problems]


def test_the_published_files_are_right() -> None:
    report = verify_published()
    assert [str(p) for p in report.problems] == []
    assert {"runs/year.json", "runs/2026-05-26.parquet", "runs/voltage_control.json"} <= set(
        report.checked
    )


@pytest.mark.parametrize(
    "name",
    [
        "registry/registry.json",
        "runs/year.json",
        "runs/2026-05-26.parquet",
        "runs/2026-05-26.hold-plans.json",
        "runs/event-dip.manifest.json",
        "runs/year-raster.bin",
        "validation/pvgis.json",
    ],
)
def test_an_absent_file_is_named(public: Path, name: str) -> None:
    (public / name).unlink()
    assert [p for p in _problems(public) if p.startswith(f"{name}: missing")]


def test_a_file_cut_short_is_not_a_crash(public: Path) -> None:
    path = public / "runs" / "year.json"
    path.write_text(path.read_text("utf-8")[:1000], encoding="utf-8")
    assert [p for p in _problems(public) if p.startswith("runs/year.json: not valid JSON")]


def test_the_columns_of_a_day_are_the_ones_of_the_contract(public: Path) -> None:
    path = public / "runs" / "2026-05-26.parquet"
    quarters = pd.read_parquet(path)
    write_parquet(path, quarters.rename(columns={"p_poi_mw": "p_poi_kw"}))
    problems = _problems(public)
    assert "runs/2026-05-26.parquet: columns missing: p_poi_mw" in problems
    assert "runs/2026-05-26.parquet: columns out of the contract: p_poi_kw" in problems


def test_a_file_that_is_not_a_parquet_is_not_a_crash(public: Path) -> None:
    (public / "runs" / "2026-05-26.parquet").write_bytes(b"not a parquet")
    assert [p for p in _problems(public) if p.startswith("runs/2026-05-26.parquet: unreadable")]


@pytest.mark.parametrize(
    ("name", "change", "said"),
    [
        (
            "runs/bess_sensitivity.json",
            lambda d: d["manifest"].update(registry_hash="0" * 64),
            "made with registry 00000000",
        ),
        (
            "runs/2026-05-26.manifest.json",
            lambda d: d.update(topology_hash="0" * 64),
            "made with topology 00000000",
        ),
        (
            "runs/event-dip.manifest.json",
            lambda d: d.update(parameters_sha256="0" * 64),
            "made with parameters 00000000",
        ),
        (
            "runs/voltage_control.json",
            lambda d: d.update(parameters_sha256="0" * 64),
            "made with parameters 00000000",
        ),
        (
            "topology/topology.json",
            lambda d: d["buses"].pop(),
            "differs from what `vega topology export` writes",
        ),
        (
            "registry/registry.json",
            lambda d: d["parameters"].popitem(),
            "differs from what `vega registry export` writes",
        ),
        ("runs/year.json", lambda d: d["manifest"].pop("year_id"), "contract"),
        (
            "runs/2026-05-26.manifest.json",
            lambda d: d.update(steps=95),
            "95 steps in the manifest and 96 in the Parquet",
        ),
        (
            "runs/2026-05-26.manifest.json",
            lambda d: d["kpis"].update(bess_discharged_mwh=300.0),
            "bess_discharged_mwh is 300",
        ),
        (
            "runs/2026-05-26.hold-plans.json",
            lambda d: d["run"].update(parquet_sha256="0" * 64),
            "was made from another runs/2026-05-26.parquet",
        ),
        (
            "runs/2026-05-26.hold-plans.json",
            lambda d: d["plans"][35]["p_bess_mw"].__setitem__(35, 0.0),
            "its state of charge is not the one of its power",
        ),
        (
            "runs/event-weak-grid.manifest.json",
            lambda d: d.update(steps=2),
            "2 steps in the manifest and 1201 in the Parquet",
        ),
        (
            "runs/year.json",
            lambda d: d["days"]["pv_ac_available_mwh"].__setitem__(0, 9999.0),
            "pv_ac_available_gwh",
        ),
        (
            "runs/capture_prices.json",
            lambda d: d["annual"].update(bess_added_revenue_eur=12_000_000.0),
            "added revenue",
        ),
        (
            "runs/bess_sensitivity.json",
            lambda d: [c.update(poi_export_gwh=1.0) for c in d["cells"] if c["is_reference"]],
            "energy exported",
        ),
        (
            "runs/voltage_control.json",
            lambda d: d["totals"]["tr"].update(net_eur=1.0),
            "net_eur of tr",
        ),
        (
            "runs/year-raster.json",
            lambda d: d["year"].update(table_sha256="0" * 64),
            "was made from another runs/year.json",
        ),
    ],
)
def test_what_does_not_match_is_said(public: Path, name: str, change: Edit, said: str) -> None:
    _edit(public / name, change)
    assert [p for p in _problems(public) if p.startswith(name) and said in p], _problems(public)


def test_a_raster_that_does_not_add_up_is_said_in_a_few_lines(public: Path) -> None:
    _edit(public / "runs" / "year-raster.json", lambda d: d["signals"][2].update(scale=0.02))
    said = [p for p in _problems(public) if p.startswith("runs/year-raster.bin")]
    assert "bess_discharged_mwh of 2025-12-01" in said[0]
    assert len(said) == 4


def test_another_engine_version_is_only_a_warning_and_one_line_per_version(public: Path) -> None:
    _edit(public / "runs" / "year.json", lambda d: d["manifest"].update(engine_version="0.0.1"))
    _edit(public / "runs" / "voltage_control.json", lambda d: d.update(engine_version="0.0.1"))
    report = verify_published(public)
    assert report.ok
    said = [str(w) for w in report.warnings if "engine 0.0.1" in str(w)]
    assert len(said) == 1
    assert said[0].startswith("2 files: ")


def test_a_publication_is_right(live: Path) -> None:
    report = verify_live_runs(live)
    assert [str(p) for p in report.problems] == []
    assert {"index.json", "today.parquet", "history/daily-ledger.json"} <= set(report.checked)
    assert "history/days/2026-12-09.parquet" in report.checked


def test_a_folder_that_is_not_a_publication_says_so(tmp_path: Path) -> None:
    assert [p for p in _problems(tmp_path, live=True) if p.startswith("index.json: missing")]


def test_the_two_files_of_a_day_must_be_the_published_ones(live: Path) -> None:
    """The case of A12: a manifest of one hour with the Parquet of another."""
    path = live / "today.parquet"
    write_parquet(path, pd.read_parquet(path).assign(p_pv_mw=1.0))
    problems = _problems(live, live=True)
    assert [p for p in problems if p.startswith("today.parquet: sha256")]
    assert [p for p in problems if p.startswith("today.manifest.json: kpis.pv_ac_generated_mwh")]


@pytest.mark.parametrize(
    ("name", "change", "said"),
    [
        ("index.json", lambda d: d["runs"].pop(), "scheduled is not in the index"),
        ("history/daily-ledger.json", lambda d: d["rows"].reverse(), "not in order"),
        ("history/daily-ledger.json", lambda d: d["rows"].pop(0), "daily-ledger.csv"),
        ("history/index.json", lambda d: d["days"].pop(0), "history/index.json: 2026-12-08"),
        (
            "history/days/2026-12-09.manifest.json",
            lambda d: d.update(date="2026-12-08"),
            "is of 2026-12-08",
        ),
        (
            "history/forecasts/2026-12-10.json",
            lambda d: d.update(date_local="2026-12-11"),
            "is of 2026-12-11",
        ),
        (
            "history/forecast-skill.json",
            lambda d: d["summary"].update(days_count=400),
            "days_count is 400",
        ),
    ],
)
def test_what_does_not_match_in_a_publication_is_said(
    live: Path, name: str, change: Edit, said: str
) -> None:
    _edit(live / name, change)
    problems = _problems(live, live=True)
    assert [p for p in problems if said in p], problems


def test_the_context_of_a_day_is_checked(live: Path) -> None:
    assert "observed.context.json" in verify_live_runs(live).checked
    path = live / "history" / "context" / "2026-12-09.json"
    _edit(path, lambda d: d.pop("intraday"))
    said = _problems(live, live=True)
    assert [p for p in said if "context/2026-12-09.json" in p and "contract" in p], said
    path.unlink()
    said = _problems(live, live=True)
    assert [p for p in said if "context/2026-12-09.json: missing" in p], said


def test_an_archived_day_that_disappears_is_said(live: Path) -> None:
    (live / "history" / "days" / "2026-12-09.parquet").unlink()
    assert [p for p in _problems(live, live=True) if "2026-12-09.parquet: missing" in p]


def test_the_command_says_it_and_answers_with_its_exit_code(
    public: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert main(["verify", "--public-dir", str(public)]) == 0
    assert "OK: " in capsys.readouterr().out
    (public / "runs" / "year.json").unlink()
    assert main(["verify", "--public-dir", str(public)]) == 1
    assert "runs/year.json: missing" in capsys.readouterr().err


def test_the_command_can_answer_in_json(live: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["verify", "--live-dir", str(live), "--json"]) == 0
    good = json.loads(capsys.readouterr().out)
    assert good["ok"] is True
    assert good["problems"] == []
    (live / "today.parquet").unlink()
    assert main(["verify", "--live-dir", str(live), "--json"]) == 1
    bad = json.loads(capsys.readouterr().out)
    assert bad["ok"] is False
    assert {"path": "today.parquet", "message": "missing"} in bad["problems"]


def test_nothing_is_written(live: Path) -> None:
    before = {p: p.stat().st_mtime_ns for p in live.rglob("*")}
    verify_live_runs(live)
    assert {p: p.stat().st_mtime_ns for p in live.rglob("*")} == before
