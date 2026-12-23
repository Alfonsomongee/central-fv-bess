"""CI splits pytest in lots: together they must run every test, and none twice."""

from __future__ import annotations

import shlex

import yaml

from vega.defaults import REPO_ROOT


def test_the_lots_of_ci_cover_every_test_once() -> None:
    workflow = yaml.safe_load((REPO_ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8"))
    matrix = workflow["jobs"]["engine-tests"]["strategy"]["matrix"]
    lots = {lot["lot"]: shlex.split(lot["select"]) for lot in matrix["include"]}
    assert set(matrix["lot"]) == set(lots) == {"fast", "dynamics", "runs"}
    assert lots["fast"] == ["-m", "not heavy"]
    assert lots["dynamics"][:2] == lots["runs"][:2] == ["-m", "heavy"]
    files = lots["dynamics"][2:]
    assert files, "a lot without files would run every heavy test"
    assert lots["runs"][2:] == [f"--ignore={name}" for name in files]
    assert all((REPO_ROOT / "engine" / name).is_file() for name in files)
