#!/usr/bin/env python
"""Mantiene una sola incidencia abierta por cada comprobación programada.

    python scripts/tracked_issue.py --title "Título" --report informe.md   # hay un problema
    python scripts/tracked_issue.py --title "Título"                       # ya no lo hay

Abre la incidencia la primera vez, la comenta solo si el informe cambia y la cierra cuando la
comprobación vuelve a salir bien. Usa `gh`, que lee el token de `GH_TOKEN`. Solo biblioteca
estándar: los flujos que la usan no instalan nada más.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import subprocess
import sys
from collections.abc import Callable, Sequence
from pathlib import Path
from typing import Any

Gh = Callable[[Sequence[str], str], str]

RECOVERED = "La comprobación ha vuelto a salir bien. Se cierra la incidencia."
# Va oculta en cada texto: así se reconoce el último informe aunque alguien comente después.
_MARK = re.compile(r"<!-- informe ([0-9a-f]{64}) -->")


def run_gh(args: Sequence[str], text: str = "") -> str:
    done = subprocess.run(
        ["gh", *args], input=text, capture_output=True, check=True, encoding="utf-8"
    )
    return done.stdout


def _open_issue(title: str, gh: Gh) -> dict[str, Any] | None:
    search = f'in:title "{title}"'
    fields = "number,title,body,comments"
    found = gh(["issue", "list", "--state", "open", "--search", search, "--json", fields], "")
    # La búsqueda de GitHub compara palabras, no el título entero.
    return next((issue for issue in json.loads(found) if issue["title"] == title), None)


def _run_link() -> str:
    server, repository, run = (
        os.environ.get(f"GITHUB_{name}", "") for name in ("SERVER_URL", "REPOSITORY", "RUN_ID")
    )
    return f"\n\nEjecución: {server}/{repository}/actions/runs/{run}" if run else ""


def sync(title: str, report: str | None, *, gh: Gh = run_gh) -> str:
    """Deja la incidencia como corresponde a `report` (`None`: sin problemas) y dice qué hizo."""
    issue = _open_issue(title, gh)
    if report is None:
        if issue is None:
            return "nothing to close"
        number = str(issue["number"])
        gh(["issue", "comment", number, "--body-file", "-"], RECOVERED + _run_link())
        gh(["issue", "close", number], "")
        return f"closed #{number}"

    digest = hashlib.sha256(report.strip().encode("utf-8")).hexdigest()
    text = f"{report.strip()}{_run_link()}\n\n<!-- informe {digest} -->"
    if issue is None:
        gh(["issue", "create", "--title", title, "--body-file", "-"], text)
        return "opened"
    written = [issue["body"], *(comment["body"] for comment in issue["comments"])]
    marks = [mark for body in written for mark in _MARK.findall(body)]
    if marks and marks[-1] == digest:
        return f"#{issue['number']} already says it"
    gh(["issue", "comment", str(issue["number"]), "--body-file", "-"], text)
    return f"updated #{issue['number']}"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--title", required=True, help="título exacto de la incidencia")
    parser.add_argument("--report", type=Path, help="informe en Markdown; sin él, se cierra")
    args = parser.parse_args(argv)
    report = args.report.read_text(encoding="utf-8") if args.report else None
    try:
        print(sync(args.title, report))
    except subprocess.CalledProcessError as exc:
        print(f"ERROR: gh: {exc.stderr.strip()}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
