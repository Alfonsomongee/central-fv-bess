"""Offline tests for scripts/check_links.py (ADR 0033, phase 2.3); no network."""

from typing import Any

from script_loader import load_script


def test_collects_bibliography_and_registry_urls_without_anchors() -> None:
    urls = load_script("check_links").collect_urls()
    assert "https://www.boe.es/buscar/act.php?id=BOE-A-2020-17278" in urls
    assert not any("#" in u for u in urls)
    assert any(f.startswith("data/registry/") for files in urls.values() for f in files)


def test_bot_blocks_and_robots_are_warnings_not_failures() -> None:
    result = load_script("check_links").Result
    assert not result("u", "200", ()).broken
    assert not result("u", "403", ()).broken
    assert not result("u", "robots", ()).broken
    assert result("u", "404", ()).broken
    assert result("u", "error: URLError", ()).broken


def test_report_lists_broken_first() -> None:
    cl = load_script("check_links")
    text = cl.report([cl.Result("https://a", "404", ("x",)), cl.Result("https://b", "403", ("y",))])
    assert text.index("## Rotas") < text.index("## Aviso")
    assert "| 404 | https://a | x |" in text


DOI = "https://doi.org/10.2172/1158421"
OSTI = "https://www.osti.gov/biblio/1158421"


def _results(statuses: dict[str, str]) -> list[Any]:
    cl = load_script("check_links")
    files = {DOI: {"references.yaml"}, OSTI: {"references.yaml"}}
    return cl.check(files, {DOI: OSTI}, statuses.__getitem__)


def test_the_archived_copy_of_each_reference_is_known() -> None:
    assert load_script("check_links").archived_copies()[DOI] == OSTI


def test_a_dead_url_with_an_archived_copy_that_answers_is_a_warning() -> None:
    doi, _ = _results({DOI: "404", OSTI: "200"})
    assert not doi.broken
    text = load_script("check_links").report([doi])
    assert "0 rotas, 1 con aviso" in text
    assert f"| 404 | {DOI} (responde su copia: {OSTI}) | references.yaml |" in text


def test_a_dead_url_whose_archived_copy_is_dead_too_is_broken() -> None:
    assert all(r.broken for r in _results({DOI: "404", OSTI: "404"}))
