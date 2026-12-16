"""Publish the bibliography for the web (ADR 0033, phase 2.4).

Each reference is formatted in IEEE style in Spanish and English as three plain-text parts
(before, italic, after). Manufacturer brands stay in the data but never reach the page
(CLAUDE.md rule 5): a reference whose displayed text names an equipment maker is published with
a neutral description, and its link still leads to the source.
"""

from __future__ import annotations

from typing import Any

from vega.bibliography.check import Bibliography
from vega.bibliography.generated import Reference
from vega.bibliography.ieee import Lang, format_reference
from vega.registry.check import REPO_ROOT, Registry
from vega.registry.generated import Kind

DEFAULT_BIBLIOGRAPHY_JSON_PATH = (
    REPO_ROOT / "apps" / "web" / "public" / "bibliography" / "bibliography.json"
)

#: Equipment makers whose names the interface must not show (same list as the registry test).
EQUIPMENT_BRANDS: tuple[str, ...] = (
    "catl",
    "sungrow",
    "envision",
    "power electronics",
    "ingeteam",
    "huawei",
    "jinko",
    "hithium",
    "narada",
    "sunwoda",
    "tesla",
    "byd",
    "wartsila",
    "powin",
    "wärtsilä",
)

_NEUTRAL: dict[Lang, str] = {
    "es": "Nota de prensa de un fabricante de equipos (la interfaz omite la marca)",
    "en": "Equipment manufacturer press release (the interface omits the brand)",
}


def names_a_brand(text: str) -> bool:
    low = text.lower()
    return any(brand in low for brand in EQUIPMENT_BRANDS)


def _parts(ref: Reference, lang: Lang) -> list[str]:
    before, italic, after = format_reference(ref, lang)
    if names_a_brand(before + italic + after):
        year = str(ref.year) if ref.year is not None else ""
        if not year and ref.published_on is not None:
            year = str(ref.published_on)[:4]
        return [f"{_NEUTRAL[lang]}, {year}." if year else f"{_NEUTRAL[lang]}.", "", ""]
    return [before, italic, after]


def coverage(reg: Registry) -> dict[str, int]:
    """How much of the registry is traced to a work or explained (the page's coverage line)."""
    params = list(reg.parameters.values())
    sourced = [p for p in params if p.kind in (Kind.normative, Kind.market)]
    illustrative = [p for p in params if p.kind == Kind.illustrative]
    return {
        "parameters": len(params),
        "sourced": len(sourced),
        "sourced_cited": sum(1 for p in sourced if p.cites and p.locator),
        "sourced_verified": sum(1 for p in sourced if p.verified),
        "illustrative": len(illustrative),
        "illustrative_explained": sum(1 for p in illustrative if p.rationale),
    }


def bibliography_to_json(bib: Bibliography, reg: Registry) -> dict[str, Any]:
    refs: list[dict[str, Any]] = []
    cited_by: dict[str, list[str]] = {}
    for key in sorted(reg.parameters):
        for c in reg.parameters[key].cites or []:
            cited_by.setdefault(c.root, []).append(key)
    for ref_id in sorted(bib.references):
        ref = bib.references[ref_id]
        refs.append(
            {
                "id": ref_id,
                "group": ref.group.value,
                "status": ref.status.value,
                "verified": ref.verified,
                "url": ref.url,
                "archive_url": ref.archive_url,
                "es": _parts(ref, "es"),
                "en": _parts(ref, "en"),
                "cited_by": cited_by.get(ref_id, []),
            }
        )
    return {
        "registry_hash": reg.registry_hash,
        "coverage": {
            **coverage(reg),
            "references": len(refs),
            "references_verified": sum(1 for r in refs if r["verified"]),
        },
        "references": refs,
    }
