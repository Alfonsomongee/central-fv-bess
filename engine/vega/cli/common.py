"""Pieces that several commands share."""

from __future__ import annotations

import argparse
import json
import sys
from collections.abc import Iterable
from pathlib import Path
from typing import TYPE_CHECKING, Any

from vega.defaults import DEFAULT_ADR_DIR, DEFAULT_REGISTRY_DIR

if TYPE_CHECKING:
    from vega.registry.check import Registry

type Subcommands = argparse._SubParsersAction[argparse.ArgumentParser]


def add_registry_options(parser: argparse.ArgumentParser) -> None:
    parser.add_argument(
        "--registry-dir", default=str(DEFAULT_REGISTRY_DIR), help="registry directory"
    )
    parser.add_argument("--adr-dir", default=str(DEFAULT_ADR_DIR), help="ADR directory")


def load_valid_registry(args: argparse.Namespace) -> Registry | None:
    """The registry of the options, or ``None`` after printing its problems."""
    from vega.registry.check import load_registry

    reg = load_registry(Path(args.registry_dir), Path(args.adr_dir))
    if reg.ok:
        return reg
    for issue in reg.issues:
        print(f"  {issue}", file=sys.stderr)
    return None


def add_json_option(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--json", action="store_true", help="print the result as JSON")


def print_json(payload: dict[str, Any]) -> None:
    """ASCII, so that no console encoding can break it."""
    print(json.dumps(payload, indent=2))


def report_check(args: argparse.Namespace, issues: Iterable[object], **facts: Any) -> int:
    """End of a ``check`` command that found ``issues`` or answers with ``facts`` as JSON."""
    problems = [str(issue) for issue in issues]
    if args.json:
        print_json({"ok": not problems, "problems": problems, **facts})
    elif problems:
        print(f"{len(problems)} problem(s):", file=sys.stderr)
        for problem in problems:
            print(f"  {problem}", file=sys.stderr)
    return 1 if problems else 0
