"""Guard against domain literals in ``engine/vega`` (CLAUDE.md rule 1, ``.claude/rules/engine.md``).

Scope (deliberately narrow, documented in ``docs/VALIDATION.md`` §1 note):
- Every *float* literal in ``engine/vega`` (generated code excluded) is flagged unless it is a
  unit-conversion / geometry constant (``GENERIC_FLOATS``), a numerical epsilon
  (``|x| <= NUMERICAL_EPSILON``), or its line carries ``# literal-ok: <reason>``.
- Integer literals are not checked (indices, rounding digits, calendar fields); integer domain
  thresholds must still come from the registry or be annotated.

A hit means: move the value to ``data/registry/`` with ``kind``/source, or justify it inline.
"""

from __future__ import annotations

import ast
from pathlib import Path

ENGINE_SRC = Path(__file__).resolve().parents[1] / "vega"
GENERIC_FLOATS = {0.0, 0.5, 1.0, 2.0, 60.0, 100.0, 180.0, 360.0, 900.0, 1000.0, 3600.0, 1e6, 1e9}
NUMERICAL_EPSILON = 1e-5
MARKER = "# literal-ok:"


def _hits() -> list[str]:
    out: list[str] = []
    for path in sorted(ENGINE_SRC.rglob("*.py")):
        if path.name == "generated.py":
            continue
        text = path.read_text(encoding="utf-8")
        lines = text.splitlines()
        for node in ast.walk(ast.parse(text)):
            if not isinstance(node, ast.Constant) or type(node.value) is not float:
                continue
            val = abs(node.value)
            if val in GENERIC_FLOATS or val <= NUMERICAL_EPSILON:
                continue
            if MARKER in lines[node.lineno - 1]:
                continue
            rel = path.relative_to(ENGINE_SRC.parent).as_posix()
            out.append(f"{rel}:{node.lineno}: {node.value!r}")
    return out


def test_no_unannotated_float_literals_in_engine() -> None:
    hits = _hits()
    assert not hits, "Domain-like float literals outside data/registry/:\n" + "\n".join(hits)
