"""Trace and bibliography exports for the web (ADR 0033, phase 2.4)."""

import json
import re

from vega.bibliography.check import load_bibliography
from vega.bibliography.export import (
    bibliography_to_json,
    names_a_brand,
)
from vega.defaults import DEFAULT_BIBLIOGRAPHY_JSON_PATH, DEFAULT_RUNS_DIR, REPO_ROOT
from vega.registry.check import load_registry
from vega.trace import FIGURES, PUBLISHED_RUNS, trace_to_json

COMMIT = "0" * 40


def test_every_traced_cite_exists() -> None:
    refs = load_bibliography().references
    for fig_id, fig in FIGURES.items():
        assert fig.cites or fig_id.startswith("signal:price"), fig_id
        for c in fig.cites:
            assert c in refs, f"{fig_id} cites unknown [{c}]"


def test_permalinks_are_pinned_and_point_at_real_lines() -> None:
    doc = trace_to_json(COMMIT)
    for fig in doc["figures"].values():
        assert fig["run"] in PUBLISHED_RUNS
        for code in fig["code"]:
            m = re.fullmatch(rf".*/blob/{COMMIT}/(.+)#L(\d+)-L(\d+)", code["url"])
            assert m, code["url"]
            lines = (REPO_ROOT / m.group(1)).read_text(encoding="utf-8").splitlines()
            first = lines[int(m.group(2)) - 1].strip()
            short = code["name"].rsplit(".", 1)[-1]
            assert first.startswith(("def", "@")) or f"def {short}" in first, (code, first)
            assert "blob/main" not in code["url"]


def test_runs_carry_their_registry_hash() -> None:
    doc = trace_to_json(COMMIT)
    for run_id, run in doc["runs"].items():
        assert (DEFAULT_RUNS_DIR / PUBLISHED_RUNS[run_id]).exists()
        assert isinstance(run["registry_hash"], str), run_id


def test_web_figure_ids_are_all_traced() -> None:
    story = (REPO_ROOT / "apps" / "web" / "src" / "story" / "story.ts").read_text(encoding="utf-8")
    prefix = {"sig": "signal", "sigAt": "signal", "kpi": "kpi", "yr": "year", "evKpi": "event"}
    for fn, key in re.findall(r"\b(sig|sigAt|kpi|yr|evKpi)\(\"([a-z_]+)\"", story):
        assert f"{prefix[fn]}:{key}" in FIGURES, f"{prefix[fn]}:{key} has no trace"


def test_bibliography_json_shows_no_equipment_brand() -> None:
    doc = bibliography_to_json(load_bibliography(), load_registry())
    for ref in doc["references"]:
        assert not names_a_brand(ref["id"]), ref["id"]
        for lang in ("es", "en"):
            assert not names_a_brand("".join(ref[lang])), ref["id"]
    assert doc["coverage"]["sourced_cited"] == doc["coverage"]["sourced"]


def test_published_bibliography_is_current() -> None:
    doc = bibliography_to_json(load_bibliography(), load_registry())
    published = json.loads(DEFAULT_BIBLIOGRAPHY_JSON_PATH.read_text(encoding="utf-8"))
    assert published == doc, "run: vega bibliography export"
