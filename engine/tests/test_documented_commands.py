"""Every command that the documents tell a person to type exists and takes those options."""

from __future__ import annotations

import json
import re
import shlex
from itertools import groupby
from pathlib import Path

import pytest

from vega.cli import build_parser

ROOT = Path(__file__).resolve().parents[2]
DOCUMENTS = ("README.md", "CLAUDE.md", "docs/LIVE_DATA.md", "apps/web/e2e/README.md")
WORKSPACES = {"@vega/web": "apps/web", "@vega/schema": "packages/schema"}
PNPM_BUILT_IN = {"install", "exec"}


def commands(document: str) -> list[list[str]]:
    """Shell commands of the fenced blocks, without comments nor variables set before them."""
    text = (ROOT / document).read_text(encoding="utf-8")
    found: list[list[str]] = []
    for block in re.findall(r"^```bash\n(.*?)^```", text, re.M | re.S):
        for line in block.splitlines():
            words = shlex.split(line, comments=True)
            for joined, group in groupby(words, key=lambda word: word == "&&"):
                if not joined:
                    found.append([w for w in group if not re.match(r"[A-Z_]+=", w)])
    return found


def pnpm_script(command: list[str]) -> tuple[str, str] | None:
    """Package folder and script that a pnpm command runs; None for what pnpm does by itself."""
    rest, folder = command[1:], "."
    if rest[0] == "--filter":
        folder, rest = WORKSPACES[rest[1]], rest[2:]
    return None if rest[0] in PNPM_BUILT_IN else (folder, rest[0])


@pytest.mark.parametrize("document", DOCUMENTS)
def test_documented_commands_exist(document: str) -> None:
    found = commands(document)
    assert found, "no commands: the document changed its format"
    for command in found:
        if command[0] == "pnpm":
            if target := pnpm_script(command):
                folder, script = target
                package = json.loads((ROOT / folder / "package.json").read_text(encoding="utf-8"))
                assert script in package["scripts"], " ".join(command)
        elif command[:5] == ["uv", "run", "--directory", "engine", "python"]:
            if command[5:7] == ["-m", "vega"]:
                build_parser().parse_args(command[7:])
            elif command[5] != "-m":
                assert (ROOT / "engine" / command[5]).is_file(), " ".join(command)
        elif command[0] == "node":
            assert (ROOT / command[1]).is_file(), " ".join(command)
        else:
            assert command[:2] == ["uv", "sync"], f"unknown command: {' '.join(command)}"
