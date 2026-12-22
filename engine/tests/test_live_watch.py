"""The watch over ``live-runs`` and the single issue that it keeps (C7), all offline."""

from __future__ import annotations

import json
import shutil
from collections.abc import Sequence
from datetime import timedelta
from pathlib import Path
from typing import Any

import pandas as pd
import pytest
from live_fixtures import NOW, fast_simulate_day, publish_offline
from script_loader import load_script

from vega.artifacts import write_parquet
from vega.sim import real_day

live_watch = load_script("live_watch")
tracked_issue = load_script("tracked_issue")


@pytest.fixture
def live(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Four days of publications."""
    monkeypatch.setattr(real_day, "simulate_day", fast_simulate_day)
    root = tmp_path / "live"
    for ago in (3, 2, 1, 0):
        now = NOW - timedelta(days=ago)
        publish_offline(tmp_path, now, out_dir=root, history_dir=root / "history")
    return root


def _watch(live: Path, tmp_path: Path, *extra: str, hours_later: float = 1.0) -> tuple[int, str]:
    report = tmp_path / "report.md"
    now = (NOW + timedelta(hours=hours_later)).isoformat()
    code = live_watch.main(["--dir", str(live), "--out", str(report), "--now", now, *extra])
    return code, report.read_text("utf-8") if report.is_file() else ""


def test_a_healthy_publication_needs_no_report(live: Path, tmp_path: Path) -> None:
    assert _watch(live, tmp_path) == (0, "")


def test_the_age_is_measured_from_the_publication(live: Path, tmp_path: Path) -> None:
    hours = live_watch.MAX_AGE_H
    assert _watch(live, tmp_path, hours_later=hours - 0.1)[0] == 0
    code, report = _watch(live, tmp_path, hours_later=hours + 0.1)
    assert code == 1
    assert "2026-12-10T14:41:36Z" in report
    assert f"{hours} h" in report


def test_the_report_does_not_change_while_the_problem_is_the_same(
    live: Path, tmp_path: Path
) -> None:
    """Otherwise the issue would get a comment every few hours."""
    first = _watch(live, tmp_path, hours_later=30)[1]
    assert first == _watch(live, tmp_path, hours_later=40)[1]


def test_a_damaged_file_is_reported(live: Path, tmp_path: Path) -> None:
    path = live / "today.parquet"
    write_parquet(path, pd.read_parquet(path).assign(temp_air_c=1.0))
    code, report = _watch(live, tmp_path)
    assert code == 1
    assert "today.parquet: sha256" in report


def test_a_day_that_was_never_closed_is_reported_and_the_last_one_is_not(
    live: Path, tmp_path: Path
) -> None:
    """Yesterday can still arrive; an older day that nobody filled needs somebody to look."""
    history = live / "history"
    for name in ("2026-12-08.parquet", "2026-12-09.parquet"):
        (history / "days" / name).unlink()
    (history / "index.json").unlink()
    code, report = _watch(live, tmp_path)
    assert code == 1
    assert "2026-12-08" in report
    assert "backfill" in report
    assert "2026-12-09: quarters" not in report


def test_an_old_day_without_manifest_is_not_a_gap(live: Path, tmp_path: Path) -> None:
    """Days published before the manifests were archived (ADR 0044)."""
    (live / "history" / "days" / "2026-12-08.manifest.json").unlink()
    (live / "history" / "index.json").unlink()
    assert _watch(live, tmp_path)[0] == 0


def test_a_history_that_shrinks_is_reported(live: Path, tmp_path: Path) -> None:
    before = tmp_path / "before"
    shutil.copytree(live / "history", before)
    assert _watch(live, tmp_path, "--previous-history", str(before))[0] == 0
    (live / "history" / "forecasts" / "2026-12-09.json").unlink()
    code, report = _watch(live, tmp_path, "--previous-history", str(before))
    assert code == 1
    assert "forecasts/2026-12-09.json is missing" in report


def test_a_loss_is_reported_until_the_data_come_back(live: Path, tmp_path: Path) -> None:
    """The copy to compare with is only replaced by a history that lacks nothing."""
    seen = tmp_path / "seen"
    assert _watch(live, tmp_path, "--previous-history", str(seen))[0] == 0
    lost = live / "history" / "forecasts" / "2026-12-09.json"
    content = lost.read_bytes()
    lost.unlink()
    for _ in range(2):
        assert _watch(live, tmp_path, "--previous-history", str(seen))[0] == 1
    lost.write_bytes(content)
    assert _watch(live, tmp_path, "--previous-history", str(seen))[0] == 0


def test_the_first_time_there_is_nothing_to_compare_with(live: Path, tmp_path: Path) -> None:
    assert _watch(live, tmp_path, "--previous-history", str(tmp_path / "nowhere"))[0] == 0


def test_an_unreadable_ledger_is_reported(live: Path, tmp_path: Path) -> None:
    (live / "history" / "daily-ledger.json").write_text("{", encoding="utf-8")
    code, report = _watch(live, tmp_path)
    assert code == 1
    assert "daily-ledger.json" in report


def test_an_empty_branch_is_reported(tmp_path: Path) -> None:
    (tmp_path / "live").mkdir()
    code, report = _watch(tmp_path / "live", tmp_path)
    assert code == 1
    assert "index.json: missing" in report


class FakeGitHub:
    """Enough of ``gh issue`` to see what would be written."""

    def __init__(self, *issues: dict[str, Any]) -> None:
        self.open = [{"comments": [], **issue} for issue in issues]
        self.actions: list[str] = []

    def __call__(self, args: Sequence[str], text: str = "") -> str:
        verb = args[1]
        if verb == "list":
            return json.dumps(self.open)
        self.actions.append(verb)
        if verb == "create":
            title = args[args.index("--title") + 1]
            self.open.append({"number": 7, "title": title, "body": text, "comments": []})
        else:
            issue = next(i for i in self.open if str(i["number"]) == args[2])
            if verb == "comment":
                issue["comments"].append({"body": text})
            elif verb == "close":
                self.open.remove(issue)
        return ""


TITLE = "Datos reales: revisar"


def test_one_problem_is_one_issue_however_often_it_is_seen() -> None:
    gh = FakeGitHub()
    for _ in range(3):
        tracked_issue.sync(TITLE, "falta un día", gh=gh)
    assert gh.actions == ["create"]


def test_a_report_that_changes_is_a_comment() -> None:
    gh = FakeGitHub()
    for report in ("falta un día", "faltan dos días", "faltan dos días"):
        tracked_issue.sync(TITLE, report, gh=gh)
    assert gh.actions == ["create", "comment"]


def test_what_a_person_writes_in_the_issue_does_not_repeat_the_report() -> None:
    gh = FakeGitHub()
    tracked_issue.sync(TITLE, "falta un día", gh=gh)
    gh.open[0]["comments"].append({"body": "lo estoy mirando"})
    tracked_issue.sync(TITLE, "falta un día", gh=gh)
    assert gh.actions == ["create"]


def test_the_recovery_closes_it_and_says_so() -> None:
    gh = FakeGitHub()
    tracked_issue.sync(TITLE, "falta un día", gh=gh)
    tracked_issue.sync(TITLE, None, gh=gh)
    tracked_issue.sync(TITLE, None, gh=gh)
    assert gh.actions == ["create", "comment", "close"]
    assert gh.open == []


def test_an_issue_with_a_similar_title_is_not_touched() -> None:
    """The search of GitHub matches words, not the whole title."""
    gh = FakeGitHub({"number": 3, "title": f"{TITLE} el umbral", "body": "de una persona"})
    tracked_issue.sync(TITLE, None, gh=gh)
    assert gh.actions == []
    tracked_issue.sync(TITLE, "falta un día", gh=gh)
    assert gh.actions == ["create"]


def test_the_report_links_to_its_run(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("GITHUB_SERVER_URL", "https://github.com")
    monkeypatch.setenv("GITHUB_REPOSITORY", "someone/something")
    monkeypatch.setenv("GITHUB_RUN_ID", "42")
    gh = FakeGitHub()
    tracked_issue.sync(TITLE, "falta un día", gh=gh)
    assert "https://github.com/someone/something/actions/runs/42" in gh.open[0]["body"]
    monkeypatch.setenv("GITHUB_RUN_ID", "43")
    tracked_issue.sync(TITLE, "falta un día", gh=gh)
    assert gh.actions == ["create"]
