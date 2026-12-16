"""Real PV + BESS hybridisation projects read from BOE-B notices (ADR 0036, phase 4.2).

Structure comes from packages/schema/boe-projects.schema.json (via the generated pydantic model).
This module adds what a JSON Schema cannot express: the PDF url belongs to the notice, quotes are
short and name no equipment brand, the figures appear in their own quote, a verified row says who
verified it and when. ``export_boe_projects`` publishes only the rows a person has verified.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from pydantic import ValidationError

from vega.bibliography.export import names_a_brand
from vega.references.generated import EnergyFigure, Figure, Project
from vega.registry.check import REPO_ROOT, Issue, load_yaml_unique

__all__ = [
    "DEFAULT_BOE_PROJECTS_JSON_PATH",
    "DEFAULT_BOE_PROJECTS_PATH",
    "BoeProjects",
    "export_boe_projects",
    "load_boe_projects",
]

DEFAULT_BOE_PROJECTS_PATH = REPO_ROOT / "data" / "references" / "boe_projects.yaml"
DEFAULT_BOE_PROJECTS_JSON_PATH = (
    REPO_ROOT / "apps" / "web" / "public" / "references" / "boe_projects.json"
)
MAX_QUOTE_WORDS = 25
ID_PATTERN = re.compile(r"^[a-z][a-z0-9-]*[a-z0-9]$")


@dataclass
class BoeProjects:
    projects: dict[str, Project] = field(default_factory=dict)
    issues: list[Issue] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.issues

    @property
    def verified(self) -> dict[str, Project]:
        return {k: p for k, p in self.projects.items() if p.verified}


def _spanish_number(value: float) -> str:
    """The figure as a Spanish notice may print it, without thousands separators: 26.74 -> 26,74."""
    text = f"{value:.6f}".rstrip("0").rstrip(".")
    return text.replace(".", ",")


def _figure_in_quote(fig: Figure | EnergyFigure, *, kwh: bool = False) -> bool:
    quote = re.sub(r"(?<=\d)\.(?=\d{3}\b)", "", fig.quote)  # 128.592 kWh -> 128592
    candidates = {_spanish_number(fig.value)}
    if kwh:
        candidates.add(_spanish_number(round(fig.value * 1000, 3)))
    # Trailing zeros the notice prints (30,00 MW, 40,500 MW) do not change the figure.
    numbers = {
        _spanish_number(float(n.replace(",", "."))) for n in re.findall(r"\d+(?:,\d+)?", quote)
    }
    return bool(candidates & numbers)


def _check_project(pid: str, p: Project) -> list[str]:
    problems: list[str] = []
    if not ID_PATTERN.fullmatch(pid):
        problems.append("id must be lowercase kebab-case")
    if not p.pdf_url.endswith(f"/{p.notice}.pdf"):
        problems.append("pdf_url must point at the notice's own PDF")
    if p.pdf_url.split("/dias/")[1][:10].replace("/", "-") != p.published_on.isoformat():
        problems.append("pdf_url date must match published_on")
    figures: dict[str, Figure | EnergyFigure] = {
        "pv_mw": p.pv_mw,
        "bess_mw": p.bess_mw,
        "bess_mwh": p.bess_mwh,
    }
    if p.access_mw is not None:
        figures["access_mw"] = p.access_mw
    for name, fig in figures.items():
        if len(fig.quote.split()) > MAX_QUOTE_WORDS:
            problems.append(f"{name}: quote longer than {MAX_QUOTE_WORDS} words")
        if names_a_brand(fig.quote):
            problems.append(f"{name}: quote names an equipment brand")
        if not _figure_in_quote(fig, kwh=name == "bess_mwh"):
            problems.append(f"{name}: value {fig.value} does not appear in its quote")
    for text in (p.bess_name, p.pv_name, p.notes or ""):
        if names_a_brand(text):
            problems.append("names or notes mention an equipment brand")
    if p.access_mw is not None and p.bess_mw.value > p.access_mw.value:
        problems.append("bess_mw above the stated access capacity")
    if p.verified and (p.verified_by is None or p.verified_on is None):
        problems.append("verified: true needs verified_by and verified_on")
    if not p.verified and (p.verified_by is not None or p.verified_on is not None):
        problems.append("verified_by/verified_on set on a row that is not verified")
    if p.verified_on is not None and p.verified_on < p.extracted_on:
        problems.append("verified_on before extracted_on")
    return problems


def load_boe_projects(path: Path = DEFAULT_BOE_PROJECTS_PATH) -> BoeProjects:
    out = BoeProjects()
    name = path.name
    if not path.is_file():
        out.issues.append(Issue(name, None, "file not found"))
        return out
    try:
        raw = load_yaml_unique(path.read_text(encoding="utf-8"))
    except ValueError as exc:
        out.issues.append(Issue(name, None, str(exc)))
        return out
    if not isinstance(raw, dict):
        out.issues.append(Issue(name, None, "top level must be a mapping"))
        return out
    for pid, body in raw.items():
        try:
            project = Project.model_validate(body)
        except ValidationError as exc:
            for err in exc.errors():
                loc = ".".join(str(x) for x in err["loc"])
                out.issues.append(Issue(name, str(pid), f"{loc}: {err['msg']}"))
            continue
        out.issues.extend(Issue(name, str(pid), m) for m in _check_project(str(pid), project))
        out.projects[str(pid)] = project
    return out


def _figure(fig: Figure | EnergyFigure) -> dict[str, Any]:
    return {"value": fig.value, "page": fig.page}


def export_boe_projects(projects: BoeProjects) -> dict[str, Any]:
    """Verified rows only, ordered by publication; quotes stay in the data file, not on the web."""
    rows: list[dict[str, Any]] = []
    for pid, p in sorted(projects.verified.items(), key=lambda kv: (kv[1].published_on, kv[0])):
        rows.append(
            {
                "id": pid,
                "notice": p.notice,
                "published_on": p.published_on.isoformat(),
                "pdf_url": p.pdf_url,
                "province": p.province,
                "municipality": p.municipality,
                "bess_name": p.bess_name,
                "pv_name": p.pv_name,
                "pv_mw": _figure(p.pv_mw),
                "bess_mw": _figure(p.bess_mw),
                "bess_mwh": {**_figure(p.bess_mwh), "basis": p.bess_mwh.basis.value},
                "access_mw": None if p.access_mw is None else _figure(p.access_mw),
                "verified_by": p.verified_by,
                "verified_on": None if p.verified_on is None else p.verified_on.isoformat(),
            }
        )
    return {"candidates": len(projects.projects), "verified": len(rows), "projects": rows}
