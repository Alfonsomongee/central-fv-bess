"""Load and check data/bibliography/references.yaml (ADR 0033).

Structure comes from packages/schema/bibliography.schema.json (via the generated pydantic model).
This module adds the rules a JSON Schema cannot express: DOI and URL consistency, status versus
verified, and consolidated BOE texts.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path

from pydantic import ValidationError

from vega.bibliography.generated import Reference, ReferenceType, Status
from vega.defaults import DEFAULT_BIBLIOGRAPHY_PATH
from vega.registry.check import Issue, load_yaml_unique

__all__ = ["DEFAULT_BIBLIOGRAPHY_PATH", "Bibliography", "load_bibliography"]
ID_PATTERN = re.compile(r"^[a-z][a-z0-9.-]*[a-z0-9]$")
BOE_CONSOLIDATED = re.compile(r"^https://www\.boe\.es/buscar/act\.php\?id=BOE-A-\d{4}-\d+$")


@dataclass
class Bibliography:
    references: dict[str, Reference] = field(default_factory=dict)
    issues: list[Issue] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.issues


def _check_reference(ref_id: str, ref: Reference) -> list[str]:
    problems: list[str] = []
    if ref.doi is not None and ref.url != f"https://doi.org/{ref.doi}":
        problems.append("an entry with doi must use https://doi.org/<doi> as url")
    if ref.status is Status.missing and ref.verified:
        problems.append("status missing cannot be verified")
    if ref.consolidated_on is not None and not BOE_CONSOLIDATED.fullmatch(ref.url):
        problems.append("consolidated_on requires the consolidated BOE url (buscar/act.php?id=...)")
    if ref.type in (ReferenceType.article, ReferenceType.inproceedings):
        if ref.doi is None:
            problems.append(f"type {ref.type.value} requires a doi")
        if ref.year is None:
            problems.append(f"type {ref.type.value} requires year")
    if ref.type is ReferenceType.software and ref.version is None:
        problems.append("type software requires version")
    if ref_id.startswith("boe-") and ref.type not in (
        ReferenceType.legislation,
        ReferenceType.notice,
    ):
        problems.append("boe-* ids are reserved for legislation and notices")
    return problems


def load_bibliography(path: Path = DEFAULT_BIBLIOGRAPHY_PATH) -> Bibliography:
    bib = Bibliography()
    name = path.name
    if not path.is_file():
        bib.issues.append(Issue(str(path), None, "bibliography file does not exist"))
        return bib
    raw = load_yaml_unique(path.read_text(encoding="utf-8")) or {}
    if not isinstance(raw, dict):
        bib.issues.append(Issue(name, None, "top level must be a mapping of id → reference"))
        return bib
    for key, body in raw.items():
        ref_id = str(key)
        if not ID_PATTERN.fullmatch(ref_id):
            bib.issues.append(
                Issue(name, ref_id, "id must be lower case letters, digits, dots or hyphens")
            )
        try:
            ref = Reference.model_validate(body)
        except ValidationError as exc:
            for err in exc.errors():
                loc = ".".join(str(x) for x in err["loc"]) or "(reference)"
                bib.issues.append(Issue(name, ref_id, f"{loc}: {err['msg']}"))
            continue
        bib.references[ref_id] = ref
        for problem in _check_reference(ref_id, ref):
            bib.issues.append(Issue(name, ref_id, problem))
    return bib
