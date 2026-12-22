"""Pieces that several commands share."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import TYPE_CHECKING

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
