"""Offline tests for scripts/check_links.py (ADR 0033, phase 2.3); no network."""

import importlib.util
import sys
from pathlib import Path
from types import ModuleType

SCRIPT = Path(__file__).resolve().parents[2] / "scripts" / "check_links.py"


def _load() -> ModuleType:
    spec = importlib.util.spec_from_file_location("check_links", SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules["check_links"] = module
    spec.loader.exec_module(module)
    return module


def test_collects_bibliography_and_registry_urls_without_anchors() -> None:
    urls = _load().collect_urls()
    assert "https://www.boe.es/buscar/act.php?id=BOE-A-2020-17278" in urls
    assert not any("#" in u for u in urls)
    assert any(f.startswith("data/registry/") for files in urls.values() for f in files)


def test_bot_blocks_and_robots_are_warnings_not_failures() -> None:
    result = _load().Result
    assert not result("u", "200", ()).broken
    assert not result("u", "403", ()).broken
    assert not result("u", "robots", ()).broken
    assert result("u", "404", ()).broken
    assert result("u", "error: URLError", ()).broken


def test_report_lists_broken_first() -> None:
    cl = _load()
    text = cl.report([cl.Result("https://a", "404", ("x",)), cl.Result("https://b", "403", ("y",))])
    assert text.index("## Rotas") < text.index("## Aviso")
    assert "| 404 | https://a | x |" in text
