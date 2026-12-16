"""Check the `References:` blocks of engine/vega against data/bibliography (ADR 0033, phase 2.3).

Two rules:
1. Every `[id]` in a `References:` block exists in data/bibliography/references.yaml.
2. A function that calls a model or dataset listed in RULES cites the works of that row, in its own
   docstring or in its module docstring.

    uv run --directory engine python ../scripts/check_citations.py
"""

from __future__ import annotations

import ast
import re
import sys
from dataclasses import dataclass
from pathlib import Path

from vega.bibliography.check import load_bibliography

ROOT = Path(__file__).resolve().parents[1]
ENGINE = ROOT / "engine" / "vega"

# Pattern in the function source -> works it must cite.
RULES: tuple[tuple[str, tuple[str, ...]], ...] = (
    (r"pvlib\.tracking\.singleaxis", ("pvlib-0.16.1", "lorenzo2011", "anderson2020")),
    (r"model=\"perez\"", ("pvlib-0.16.1", "perez1990")),
    (r"pvlib\.bifacial\.infinite_sheds", ("pvlib-0.16.1", "mikofski2019")),
    (r"get_clearsky\([^)]*\"ineichen\"", ("pvlib-0.16.1", "ineichen2002")),
    (r"pvlib\.iam\.martin_ruiz", ("pvlib-0.16.1", "martin2001")),
    (r"pvlib\.temperature\.faiman", ("pvlib-0.16.1", "faiman2008")),
    (r"pvlib\.pvsystem\.pvwatts_dc", ("pvlib-0.16.1", "dobos2014")),
    (r"pvlib\.pvarray\.huld", ("pvlib-0.16.1", "huld2011")),
    (r"\bpp\.runpp\(", ("pandapower-3.5.6", "thurner2018")),
    (r"\bsc\.calc_sc\(", ("pandapower-3.5.6", "thurner2018sc", "iec-60909-0-2016")),
    (r"\bmilp\(", ("scipy-1.16", "huangfu2018")),
    (r"\"REGF2\"", ("andes-2.0.0", "cui2021", "epri-gfm-memo")),
    (r"\.TDS\.", ("andes-2.0.0", "cui2021")),
    (r"0\.6379", ("safari2011", "blast-lite")),
    (r"\bupdate_power_state\(", ("blast-lite", "gasper2023")),
    (r"OPEN_METEO|open-meteo\.com|parse_open_meteo", ("open-meteo",)),
    (r"\bERA5\b", ("open-meteo", "hersbach2020")),
    (r"marginalpdbc", ("omie-marginal",)),
    (r"\[\"tmy_hourly\"\]|\bPVcalc\b", ("pvgis-5.3",)),
)

REF_LINE = re.compile(r"^\s*\[([a-z][a-z0-9.-]*[a-z0-9])\]")


@dataclass(frozen=True)
class Problem:
    path: str
    line: int
    message: str

    def __str__(self) -> str:
        return f"{self.path}:{self.line}: {self.message}"


def cited_ids(docstring: str | None) -> set[str]:
    """Ids of the `References:` block of a docstring (lines `[id] locator...`)."""
    if not docstring:
        return set()
    ids: set[str] = set()
    inside = False
    for line in docstring.splitlines():
        if line.strip() == "References:":
            inside = True
            continue
        if inside:
            if line.strip() and not line.startswith((" ", "\t")):
                inside = False
                continue
            m = REF_LINE.match(line)
            if m:
                ids.add(m.group(1))
    return ids


def check_file(path: Path, known: set[str]) -> list[Problem]:
    src = path.read_text(encoding="utf-8")
    tree = ast.parse(src)
    rel = path.relative_to(ROOT).as_posix()
    module_ids = cited_ids(ast.get_docstring(tree))
    problems = [
        Problem(rel, 1, f"References cites unknown id [{i}]") for i in sorted(module_ids - known)
    ]
    for node in ast.walk(tree):
        if not isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef | ast.ClassDef):
            continue
        own = cited_ids(ast.get_docstring(node))
        problems += [
            Problem(rel, node.lineno, f"References cites unknown id [{i}]")
            for i in sorted(own - known)
        ]
        if isinstance(node, ast.ClassDef):
            continue
        body = ast.get_source_segment(src, node) or ""
        have = own | module_ids
        for pattern, needed in RULES:
            if re.search(pattern, body):
                missing = [i for i in needed if i not in have]
                if missing:
                    problems.append(
                        Problem(
                            rel,
                            node.lineno,
                            f"{node.name} matches {pattern!r} and must cite "
                            + ", ".join(f"[{i}]" for i in missing),
                        )
                    )
    return problems


def main() -> int:
    bib = load_bibliography()
    if not bib.ok:
        for issue in bib.issues:
            print(issue)
        return 1
    known = set(bib.references)
    files = sorted(p for p in ENGINE.rglob("*.py") if p.name != "generated.py")
    problems = [p for f in files for p in check_file(f, known)]
    for p in problems:
        print(p)
    status = "FAIL" if problems else "OK"
    print(f"{status}: {len(files)} files checked against {len(RULES)} rules, {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
