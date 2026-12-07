"""Command-line entry point: ``uv run --directory engine vega ...``.

Subcommands are added task by task (``registry check``, ``run``, ``select-day``...).
"""

import argparse
from collections.abc import Sequence

from vega import __version__


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="vega", description=__doc__)
    parser.add_argument("--version", action="version", version=f"vega {__version__}")
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    build_parser().parse_args(argv)
    return 0
