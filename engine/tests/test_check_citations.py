"""Tests for scripts/check_citations.py (ADR 0033, phase 2.3)."""

import importlib.util
import sys
from pathlib import Path
from types import ModuleType

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "check_citations.py"


def _load() -> ModuleType:
    spec = importlib.util.spec_from_file_location("check_citations", SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules["check_citations"] = module
    spec.loader.exec_module(module)
    return module


def test_cited_ids_reads_only_the_references_block() -> None:
    cc = _load()
    doc = (
        "Summary [not-this].\n\nReferences:\n    [faiman2008] eq.\n    [dobos2014]\n"
        "\nNotes:\n    [nope]\n"
    )
    assert cc.cited_ids(doc) == {"faiman2008", "dobos2014"}
    assert cc.cited_ids(None) == set()


def _write(tmp_path: Path, text: str) -> Path:
    path = tmp_path / "vega_mod.py"
    path.write_text(text, encoding="utf-8")
    return path


def test_a_model_call_without_its_citation_is_reported(tmp_path: Path, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    cc = _load()
    monkeypatch.setattr(cc, "ROOT", tmp_path)
    src = 'def f():\n    """Cell temperature."""\n    return pvlib.temperature.faiman(1, 2)\n'
    problems = cc.check_file(_write(tmp_path, src), {"faiman2008", "pvlib-0.16.1"})
    assert any("must cite [pvlib-0.16.1], [faiman2008]" in p.message for p in problems)


def test_module_references_cover_its_functions(tmp_path: Path, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    cc = _load()
    monkeypatch.setattr(cc, "ROOT", tmp_path)
    src = (
        '"""Module.\n\nReferences:\n    [pvlib-0.16.1] pvlib\n    [faiman2008]\n"""\n\n'
        'def f():\n    """Cell temperature."""\n    return pvlib.temperature.faiman(1, 2)\n'
    )
    assert cc.check_file(_write(tmp_path, src), {"faiman2008", "pvlib-0.16.1"}) == []


def test_unknown_id_is_reported(tmp_path: Path, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    cc = _load()
    monkeypatch.setattr(cc, "ROOT", tmp_path)
    src = '"""Module.\n\nReferences:\n    [no-such-work]\n"""\n'
    problems = cc.check_file(_write(tmp_path, src), {"faiman2008"})
    assert [p.message for p in problems] == ["References cites unknown id [no-such-work]"]
