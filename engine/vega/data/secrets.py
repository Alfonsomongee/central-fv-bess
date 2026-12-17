"""API keys of the validation sources (ADR 0040): read from the environment, never logged.

Keys live in the author's ``.env`` (CLAUDE.md, rule 5) or in GitHub Secrets. ``load_dotenv`` fills
only the names asked for, and only if they are not already set; nothing here prints a value.
"""

from __future__ import annotations

import os
from collections.abc import Iterable
from pathlib import Path


class MissingKeyError(RuntimeError):
    """An API key the client needs is not set."""


def load_dotenv(path: Path, names: Iterable[str]) -> None:
    """Set ``names`` from a ``KEY=VALUE`` file when they are not in the environment already."""
    if not path.is_file():
        return
    wanted = set(names)
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key = key.removeprefix("export ").strip()
        if key in wanted and not os.environ.get(key):
            os.environ[key] = value.strip().strip('"').strip("'")


def require_key(name: str) -> str:
    """The value of ``name``, or :class:`MissingKeyError` naming the variable (not its value)."""
    value = os.environ.get(name, "").strip()
    if not value:
        raise MissingKeyError(f"{name} is not set (put it in .env or in the CI secrets)")
    return value
