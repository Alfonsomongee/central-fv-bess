"""``vega doctor``: what this machine can run, without ever showing a key (C8)."""

from __future__ import annotations

import json
import subprocess
import sys

import pytest

from vega.cli import main
from vega.doctor import KEYS, diagnose


@pytest.fixture(autouse=True)
def _no_keys(monkeypatch: pytest.MonkeyPatch) -> None:
    for name in KEYS:
        monkeypatch.delenv(name, raising=False)


def test_a_complete_environment_is_right_without_any_key(
    capsys: pytest.CaptureFixture[str],
) -> None:
    assert main(["doctor"]) == 0
    out = capsys.readouterr().out
    assert "ok       python" in out
    assert "ok       scipy" in out
    assert "ok       HiGHS" in out
    assert "missing  AEMET_API_KEY" in out


def test_a_key_is_present_or_not_and_never_shown(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", "s3cr3t-value")
    for option in ((), ("--json",)):
        assert main(["doctor", *option]) == 0
        captured = capsys.readouterr()
        assert "s3cr3t" not in captured.out + captured.err
        assert "SUPABASE_SERVICE_ROLE_KEY" in captured.out
    checks = {c.name: c for c in diagnose()}
    assert checks["SUPABASE_SERVICE_ROLE_KEY"].status == "ok"
    assert checks["ENTSOE_API_KEY"].status == "missing"


def test_an_optional_extra_that_is_missing_is_not_a_failure(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setitem(sys.modules, "andes", None)  # makes `import andes` raise ImportError
    assert main(["doctor"]) == 0
    assert "missing  andes" in (out := capsys.readouterr().out)
    assert "uv sync --directory engine --extra dynamics" in out


def test_a_dependency_that_cannot_be_loaded_is_a_failure(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setitem(sys.modules, "pyarrow", None)
    assert main(["doctor", "--json"]) == 1
    result = json.loads(capsys.readouterr().out)
    assert result["ok"] is False
    failed = [c["name"] for c in result["checks"] if c["status"] == "failed"]
    assert failed == ["pyarrow"]


def test_it_answers_even_if_no_dependency_can_be_loaded() -> None:
    """Smart App Control blocks compiled wheels: that is when somebody runs this command."""
    code = """
import sys
class Block:
    def find_spec(self, name, path=None, target=None):
        if name.split(".")[0] not in {*sys.stdlib_module_names, "vega"}:
            raise ImportError(f"DLL load failed while importing {name}")
sys.meta_path.insert(0, Block())
from vega.cli import main
sys.exit(main(["doctor"]))
"""
    out = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True)
    assert out.stderr == ""
    assert out.returncode == 1
    for name in ("numpy", "pandas", "scipy", "pydantic", "HiGHS"):
        assert f"failed   {name}" in out.stdout
    assert "DLL load failed" in out.stdout
