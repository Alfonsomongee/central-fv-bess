"""IEEE reference formatter for data/bibliography/references.yaml (ADR 0033).

Own formatter instead of CSL: five layouts, no new dependency. The output is a list of three
plain-text parts (before, italic, after) so the web can italicise the container or title without
injecting HTML.

Layout rules followed: author initials first, "et al." past six authors, en dash in page
ranges, "[Online]. Available:" before the URL, access date for pages without DOI.
"""

from __future__ import annotations

from datetime import date
from typing import Literal

from vega.bibliography.generated import Reference, ReferenceType

Lang = Literal["es", "en"]

_MONTHS: dict[Lang, tuple[str, ...]] = {
    "en": (
        "Jan.",
        "Feb.",
        "Mar.",
        "Apr.",
        "May",
        "Jun.",
        "Jul.",
        "Aug.",
        "Sep.",
        "Oct.",
        "Nov.",
        "Dec.",
    ),
    "es": (
        "ene.",
        "feb.",
        "mar.",
        "abr.",
        "may.",
        "jun.",
        "jul.",
        "ago.",
        "sep.",
        "oct.",
        "nov.",
        "dic.",
    ),
}
_WORDS: dict[Lang, dict[str, str]] = {
    "en": {
        "and": "and",
        "online": "[Online]. Available:",
        "accessed": "Accessed",
        "consolidated": "consolidated text of",
        "version": "version",
        "in": "in",
        "report": "Tech. Rep.",
    },
    "es": {
        "and": "y",
        "online": "[En línea]. Disponible en:",
        "accessed": "Consultado el",
        "consolidated": "texto consolidado de",
        "version": "versión",
        "in": "en",
        "report": "Informe técnico",
    },
}
MAX_AUTHORS = 6
EN_DASH = chr(0x2013)


def _date(d: str | date, lang: Lang) -> str:
    v = d if isinstance(d, date) else date.fromisoformat(str(d))
    return f"{v.day} {_MONTHS[lang][v.month - 1]} {v.year}"


def _person(name: str) -> str:
    """'Family, I. J.' -> 'I. J. Family'; organisations (no comma) stay as they are."""
    if name == "et al." or "," not in name:
        return name
    family, initials = (part.strip() for part in name.split(",", 1))
    return f"{initials} {family}" if initials else family


def format_authors(authors: list[str], lang: Lang = "en") -> str:
    names = [_person(a) for a in authors]
    truncated = names[-1] == "et al."
    if truncated:
        names = names[:-1]
    if len(names) > MAX_AUTHORS:
        names, truncated = names[:1], True
    if truncated:
        return ", ".join(names) + " et al."
    if len(names) == 1:
        return names[0]
    if len(names) == 2:
        return f"{names[0]} {_WORDS[lang]['and']} {names[1]}"
    return ", ".join(names[:-1]) + f", {_WORDS[lang]['and']} {names[-1]}"


def _pages(pages: str) -> str:
    if "-" in pages and pages.replace("-", "").isdigit():
        return "pp. " + pages.replace("-", EN_DASH)
    return f"Art. no. {pages}" if pages.isdigit() else pages


def format_reference(ref: Reference, lang: Lang = "en") -> tuple[str, str, str]:
    """IEEE reference as (before, italic, after)."""
    w = _WORDS[lang]
    authors = format_authors([a.root for a in ref.authors], lang)
    year = str(ref.year) if ref.year is not None else None
    online = f"{w['online']} {ref.url}"
    accessed = f"({w['accessed']} {_date(ref.accessed, lang)})"
    doi = f"doi: {ref.doi}" if ref.doi else None

    t = ref.type
    if t is ReferenceType.article:
        tail = [
            x
            for x in (
                f"vol. {ref.volume}" if ref.volume else None,
                f"no. {ref.issue}" if ref.issue else None,
                _pages(ref.pages) if ref.pages else None,
                year,
                doi,
            )
            if x
        ]
        return f'{authors}, "{ref.title}," ', ref.container or "", ", " + ", ".join(tail) + "."
    if t is ReferenceType.inproceedings:
        tail = [x for x in (year, _pages(ref.pages) if ref.pages else None, doi) if x]
        return (
            f'{authors}, "{ref.title}," {w["in"]} ',
            ref.container or "",
            ", " + ", ".join(tail) + ".",
        )
    if t is ReferenceType.software:
        tail = [x for x in (f"{w['version']} {ref.version}" if ref.version else None, year) if x]
        return f"{authors}, ", ref.title, (", " + ", ".join(tail) if tail else "") + f". {online}"
    if t is ReferenceType.standard:
        tail = [x for x in (ref.container, year) if x]
        return f"{authors}, ", ref.title, ", " + ", ".join(tail) + f". {online}"

    # report, legislation, notice, dataset, web: "Title," Container, details. [Online]...
    details: list[str] = []
    if t is ReferenceType.report:
        details.append(w["report"])
    if ref.pages:
        details.append(_pages(ref.pages))
    if ref.published_on is not None:
        details.append(_date(ref.published_on, lang))
    elif year:
        details.append(year)
    if ref.consolidated_on is not None:
        details.append(f"{w['consolidated']} {_date(ref.consolidated_on, lang)}")
    if ref.version and t is ReferenceType.report:
        details.append(ref.version)
    if doi:
        details.append(doi)
    after = (", " + ", ".join(details) if details else "") + "."
    if not doi:
        after += f" {online} {accessed}"
    return f'{authors}, "{ref.title}," ', ref.container or "", after


def format_plain(ref: Reference, lang: Lang = "en") -> str:
    before, italic, after = format_reference(ref, lang)
    return before + italic + after
