"""ANDES (GPL-3.0-or-later) is an optional extra, imported only to run events (ADR 0028)."""

from __future__ import annotations

import subprocess
import sys
import tomllib
from pathlib import Path

import pytest

from vega.cli import main

_PYPROJECT = Path(__file__).resolve().parents[1] / "pyproject.toml"


def test_andes_is_only_in_the_dynamics_extra() -> None:
    project = tomllib.loads(_PYPROJECT.read_text(encoding="utf-8"))["project"]
    assert not [d for d in project["dependencies"] if d.startswith("andes")]
    assert [d for d in project["optional-dependencies"]["dynamics"] if d.startswith("andes")]


def test_importing_the_cli_does_not_load_andes() -> None:
    code = "import sys, vega.cli; print('andes' in sys.modules)"
    out = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, check=True)
    assert out.stdout.strip() == "False"


def test_run_event_without_the_extra_says_how_to_install_it(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    for name in [m for m in sys.modules if m == "vega.dynamics" or m.startswith("vega.dynamics.")]:
        monkeypatch.delitem(sys.modules, name)
    monkeypatch.setitem(sys.modules, "andes", None)  # makes `import andes` raise ImportError
    assert main(["run", "event"]) == 1
    assert "--extra dynamics" in capsys.readouterr().err
