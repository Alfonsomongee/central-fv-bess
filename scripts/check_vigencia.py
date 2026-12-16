"""Weekly check that the norms cited by the bibliography are still the version we read.

Reads the «vigencia» contract published by the Radar Normativo (radar-normativo/vigencia v1, schema
vendored in packages/schema/vigencia.v1.schema.json) and compares it with
data/bibliography/references.yaml. A finding is:

- a newer consolidated text: the contract's `fecha_actualizacion` is later than our
  `consolidated_on` (the report lists the amending norms published since then);
- a norm the API marks as derogated or with its validity exhausted;
- a cited norm with `consolidated_on` that the radar does not watch (add it to its anchors);
- a contract older than --max-age-days (the radar stopped updating it).

Deterministic and without any LLM (phase 4.1). Exit codes: 0 nothing to report, 1 findings,
2 the contract could not be read or does not follow the schema.

Usage:
    uv run --directory engine python ../scripts/check_vigencia.py \
        --source <url-or-file> [--out report.md]

A source on api.github.com is read with the token in RADAR_READ_TOKEN (the radar repo is private);
any other URL is read without credentials.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parents[1]
BIBLIOGRAPHY = ROOT / "data" / "bibliography" / "references.yaml"
SCHEMA = ROOT / "packages" / "schema" / "vigencia.v1.schema.json"
CONTRACT = "radar-normativo/vigencia"
USER_AGENT = "vega-vigencia-check/1.0"
BOE_ID = re.compile(r"BOE-A-\d{4}-\d+")


# ------------------------------------------------------------------ minimal JSON Schema validator
def _check(value: Any, schema: dict[str, Any], defs: dict[str, Any], path: str) -> list[str]:
    """Covers the keywords pydantic emits for this contract; anything else is ignored."""
    if "$ref" in schema:
        return _check(value, defs[schema["$ref"].rsplit("/", 1)[-1]], defs, path)
    if "anyOf" in schema:
        options = [_check(value, s, defs, path) for s in schema["anyOf"]]
        return [] if any(not o for o in options) else [f"{path}: no option of anyOf matches"]
    errors: list[str] = []
    if "const" in schema and value != schema["const"]:
        errors.append(f"{path}: expected {schema['const']!r}")
    kind = schema.get("type")
    types = {
        "object": dict,
        "array": list,
        "string": str,
        "boolean": bool,
        "null": type(None),
    }
    if kind in types and not isinstance(value, types[kind]):
        return [*errors, f"{path}: expected {kind}"]
    if kind == "string" and "pattern" in schema and not re.search(schema["pattern"], value):
        errors.append(f"{path}: does not match {schema['pattern']}")
    if kind == "array":
        for i, item in enumerate(value):
            errors += _check(item, schema.get("items", {}), defs, f"{path}[{i}]")
    if kind == "object":
        props = schema.get("properties", {})
        errors += [f"{path}.{k}: missing" for k in schema.get("required", []) if k not in value]
        if schema.get("additionalProperties") is False:
            errors += [f"{path}.{k}: not in the contract" for k in value if k not in props]
        for key, sub in props.items():
            if key in value:
                errors += _check(value[key], sub, defs, f"{path}.{key}")
    return errors


def validate_contract(doc: Any, schema: dict[str, Any]) -> list[str]:
    errors = _check(doc, schema, schema.get("$defs", {}), "$")
    if not errors and doc.get("contrato") != CONTRACT:
        errors.append(f"$.contrato: expected {CONTRACT}")
    return errors


# ------------------------------------------------------------------ comparison
@dataclass(frozen=True)
class CitedNorm:
    key: str
    boe_id: str
    title: str
    consolidated_on: str | None


@dataclass
class Report:
    newer: list[tuple[CitedNorm, dict[str, Any], list[dict[str, Any]]]] = field(
        default_factory=list
    )
    repealed: list[tuple[CitedNorm, dict[str, Any]]] = field(default_factory=list)
    unwatched: list[CitedNorm] = field(default_factory=list)
    stale: str | None = None
    not_consolidated: list[CitedNorm] = field(default_factory=list)

    @property
    def findings(self) -> int:
        return len(self.newer) + len(self.repealed) + len(self.unwatched) + bool(self.stale)


def cited_norms(bibliography: dict[str, Any]) -> list[CitedNorm]:
    """Bibliography entries that are BOE dispositions, by the id in their url."""
    out = []
    for key, entry in bibliography.items():
        match = BOE_ID.search(str(entry.get("url", "")))
        if entry.get("type") != "legislation" or match is None:
            continue
        on = entry.get("consolidated_on")
        out.append(CitedNorm(key, match.group(0), str(entry.get("title", key)), on and str(on)))
    return out


def compare(cited: list[CitedNorm], doc: dict[str, Any], today: date, max_age: int) -> Report:
    report = Report()
    by_id = {n["id"]: n for n in doc["normas"]}
    age = (today - date.fromisoformat(doc["comprobado_el"])).days
    if age > max_age:
        report.stale = (
            f"El radar consultó la API por última vez el {doc['comprobado_el']} ({age} días)."
        )
    for norm in cited:
        if norm.consolidated_on is None:
            report.not_consolidated.append(norm)
            continue
        watched = by_id.get(norm.boe_id)
        if watched is None:
            report.unwatched.append(norm)
            continue
        if watched["derogada"] or watched["vigencia_agotada"]:
            report.repealed.append((norm, watched))
        updated = watched["fecha_actualizacion"]
        if updated is not None and updated > norm.consolidated_on:
            since = [
                c
                for c in watched["cambios"]
                if (c["fecha_publicacion"] or "") > norm.consolidated_on
            ]
            report.newer.append((norm, watched, since))
    return report


def render(report: Report, doc: dict[str, Any], source: str) -> str:
    lines = [
        "# Vigencia de las normas citadas",
        "",
        f"Contrato `{doc['contrato']}` {doc['version_contrato']}, "
        f"comprobado el {doc['comprobado_el']}. "
        f"Fuente: {doc['fuente']}. Leído de `{source}`.",
        "",
    ]
    if report.stale:
        lines += ["## Radar sin actualizar", "", f"- {report.stale}", ""]
    if report.newer:
        lines += ["## Texto consolidado posterior al consultado", ""]
        for norm, watched, since in report.newer:
            lines.append(
                f"- `{norm.key}` ({norm.boe_id}): consultado el {norm.consolidated_on}, "
                f"actualizado el {watched['fecha_actualizacion']}. "
                f"{watched['url_html_consolidada'] or ''}"
            )
            for change in since:
                blocks = ", ".join(b["titulo"] for b in change["bloques"]) or "sin bloques"
                lines.append(f"  - {change['id_norma']} ({change['fecha_publicacion']}): {blocks}")
        lines += [
            "",
            "Revisa si cambian los apartados que cita el registro (`locator`) y, después, "
            "actualiza "
            "`consolidated_on`.",
            "",
        ]
    if report.repealed:
        lines += ["## Derogada o con vigencia agotada", ""]
        for norm, watched in report.repealed:
            lines.append(
                f"- `{norm.key}` ({norm.boe_id}): vigencia_agotada={watched['vigencia_agotada']}, "
                f"estatus_derogacion={watched['estatus_derogacion']!r}."
            )
        lines.append("")
    if report.unwatched:
        lines += ["## Citadas y sin vigilar", ""]
        lines += [
            f"- `{n.key}` ({n.boe_id}): añádela a `config/anchors.yml` del radar."
            for n in report.unwatched
        ]
        lines.append("")
    if report.not_consolidated:
        lines += ["## Fuera de este control (sin texto consolidado)", ""]
        lines += [f"- `{n.key}` ({n.boe_id})" for n in report.not_consolidated]
        lines.append("")
    if not report.findings:
        lines += ["Sin cambios: todas las normas vigiladas coinciden con la versión citada.", ""]
    lines.append(doc["aviso"])
    return "\n".join(lines) + "\n"


def read_source(source: str) -> Any:
    if not source.startswith(("http://", "https://")):
        return json.loads(Path(source).read_text(encoding="utf-8"))
    headers = {"User-Agent": USER_AGENT}
    if urllib.parse.urlparse(source).hostname == "api.github.com":
        token = os.environ.get("RADAR_READ_TOKEN", "")
        if not token:
            raise RuntimeError("RADAR_READ_TOKEN is not set")
        headers |= {"Authorization": f"Bearer {token}", "Accept": "application/vnd.github.raw"}
    request = urllib.request.Request(source, headers=headers)
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.loads(response.read().decode("utf-8"))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--source", required=True, help="URL or path of vigencia.json")
    parser.add_argument("--out", type=Path, help="Write the Markdown report here")
    parser.add_argument("--max-age-days", type=int, default=14)
    parser.add_argument("--today", type=date.fromisoformat, default=date.today())
    args = parser.parse_args(argv)
    try:
        doc = read_source(args.source)
    except (OSError, ValueError, RuntimeError) as exc:
        print(f"No se pudo leer el contrato de vigencia: {exc}", file=sys.stderr)
        return 2
    errors = validate_contract(doc, json.loads(SCHEMA.read_text(encoding="utf-8")))
    if errors:
        text = (
            "# Contrato de vigencia no válido\n\n" + "\n".join(f"- {e}" for e in errors[:50]) + "\n"
        )
        if args.out:
            args.out.write_text(text, encoding="utf-8")
        print(text, file=sys.stderr)
        return 2
    bibliography = yaml.safe_load(BIBLIOGRAPHY.read_text(encoding="utf-8"))
    report = compare(cited_norms(bibliography), doc, args.today, args.max_age_days)
    text = render(report, doc, args.source)
    if args.out:
        args.out.write_text(text, encoding="utf-8")
    print(text)
    return 1 if report.findings else 0


if __name__ == "__main__":
    sys.exit(main())
