"""Tests for vega.bibliography: the published file, the extra rules and the IEEE formatter."""

from pathlib import Path
from textwrap import dedent

from vega.bibliography.check import load_bibliography
from vega.bibliography.generated import Reference
from vega.bibliography.ieee import format_authors, format_plain, format_reference

ARTICLE = {
    "type": "article",
    "group": "modelos",
    "authors": ["Faiman, D."],
    "year": 2008,
    "title": "Assessing the outdoor operating temperature of photovoltaic modules",
    "container": "Progress in Photovoltaics: Research and Applications",
    "volume": "16",
    "issue": "4",
    "pages": "307-315",
    "doi": "10.1002/pip.813",
    "url": "https://doi.org/10.1002/pip.813",
    "accessed": "2026-12-15",
    "status": "ok",
    "verified": True,
    "verified_against": "Crossref",
}


def _ref(**over: object) -> Reference:
    return Reference.model_validate({**ARTICLE, **over})


def test_published_bibliography_is_clean() -> None:
    bib = load_bibliography()
    assert bib.ok, [str(i) for i in bib.issues]
    assert len(bib.references) >= 40


def test_missing_and_secondary_are_never_verified() -> None:
    for ref in load_bibliography().references.values():
        if ref.status.value != "ok":
            assert not ref.verified


def test_article_layout() -> None:
    assert format_plain(_ref()) == (
        'D. Faiman, "Assessing the outdoor operating temperature of photovoltaic modules," '
        "Progress in Photovoltaics: Research and Applications, vol. 16, no. 4, pp. 307"
        + chr(0x2013)
        + "315, "
        "2008, doi: 10.1002/pip.813."
    )
    before, italic, after = format_reference(_ref())
    assert italic == "Progress in Photovoltaics: Research and Applications"
    assert before.endswith('," ') and after.startswith(", vol. 16")


def test_article_number_instead_of_pages() -> None:
    assert "Art. no. 109042" in format_plain(_ref(pages="109042"))


def test_authors() -> None:
    assert format_authors(["Ineichen, P.", "Perez, R."]) == "P. Ineichen and R. Perez"
    assert format_authors(["Ineichen, P.", "Perez, R."], "es") == "P. Ineichen y R. Perez"
    assert format_authors(["Cui, H.", "Li, F.", "Tomsovic, K."]) == "H. Cui, F. Li, and K. Tomsovic"
    assert format_authors(["Red Eléctrica de España"]) == "Red Eléctrica de España"
    seven = [f"Author{i}, A." for i in range(7)]
    assert format_authors(seven) == "A. Author0 et al."
    assert format_authors(["Hersbach, H.", "Bell, B.", "et al."]) == "H. Hersbach, B. Bell et al."


def test_consolidated_legislation_shows_version_and_access_date() -> None:
    ref = load_bibliography().references["boe-a-2020-17278"]
    es = format_plain(ref, "es")
    assert "texto consolidado de 27 nov. 2026" in es
    assert "[En línea]. Disponible en: https://www.boe.es/buscar/act.php?id=BOE-A-2020-17278" in es
    assert "(Consultado el 15 dic. 2026)" in format_plain(ref, "es")
    assert "(Accessed 15 Dec. 2026)" in format_plain(ref, "en")


def _issues(tmp_path: Path, body: str) -> list[str]:
    path = tmp_path / "references.yaml"
    path.write_text(dedent(body), encoding="utf-8")
    return [i.message for i in load_bibliography(path).issues]


BASE = """\
  type: article
  group: modelos
  authors: ["Faiman, D."]
  year: 2008
  title: T
  container: C
  accessed: 2026-12-15
  status: ok
  verified_against: Crossref
"""


def test_rule_doi_url(tmp_path: Path) -> None:
    body = (
        "faiman2008:\n"
        + BASE
        + "  doi: 10.1002/pip.813\n  url: https://example.org/x\n  verified: true\n"
    )
    assert any("https://doi.org/<doi>" in m for m in _issues(tmp_path, body))


def test_rule_article_needs_doi(tmp_path: Path) -> None:
    body = "faiman2008:\n" + BASE + "  url: https://example.org/x\n  verified: true\n"
    assert any("requires a doi" in m for m in _issues(tmp_path, body))


def test_rule_missing_not_verified(tmp_path: Path) -> None:
    body = (
        "memo:\n"
        + BASE.replace("type: article", "type: report").replace("status: ok", "status: missing")
        + "  url: https://example.org/x\n  verified: true\n"
    )
    assert any("missing cannot be verified" in m for m in _issues(tmp_path, body))


def test_rule_consolidated_url(tmp_path: Path) -> None:
    body = (
        "boe-a-2020-17278:\n"
        + BASE.replace("type: article", "type: legislation")
        + "  url: https://www.boe.es/eli/es/rd/2020/12/29/1183\n"
        + "  consolidated_on: 2026-11-27\n  verified: true\n"
    )
    assert any("consolidated BOE url" in m for m in _issues(tmp_path, body))


def test_rule_bad_id(tmp_path: Path) -> None:
    body = (
        "Faiman_2008:\n"
        + BASE
        + "  doi: 10.1002/pip.813\n  url: https://doi.org/10.1002/pip.813\n  verified: true\n"
    )
    assert any("id must be" in m for m in _issues(tmp_path, body))
