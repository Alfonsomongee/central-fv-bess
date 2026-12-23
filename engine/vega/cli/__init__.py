"""Command-line entry point: ``uv run --directory engine python -m vega ...``.

Each module registers a family of commands. A command imports what it needs when it runs: the
rest of them, and ``vega doctor``, work even if a compiled dependency cannot be loaded.
"""

from __future__ import annotations

import argparse
from collections.abc import Sequence

from vega import __version__
from vega.cli import catalogue, maintenance, runs, studies


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="vega", description="Simulation engine of the fictional Vega del Guadiana plant."
    )
    parser.add_argument("--version", action="version", version=f"vega {__version__}")
    sub = parser.add_subparsers(dest="command")
    for family in (catalogue, studies, runs, maintenance):
        family.register(sub)
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    handler = getattr(args, "handler", None)
    if handler is None:
        return 0
    result: int = handler(args)
    return result
