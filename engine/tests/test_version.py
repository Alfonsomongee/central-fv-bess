"""One version for the project: the one of the engine, which its runs and the dataset carry."""

from __future__ import annotations

import json
import re
import tomllib
from pathlib import Path

import yaml

import vega

ROOT = Path(__file__).resolve().parents[2]
# `assets-src` and the packages are private: only the engine and the release have a version.
JS_PACKAGES = [
    ROOT / "package.json",
    ROOT / "assets-src" / "package.json",
    *sorted((ROOT / "apps").glob("*/package.json")),
    *sorted((ROOT / "packages").glob("*/package.json")),
]


def test_the_installed_engine_has_the_version_of_its_project_file() -> None:
    project = tomllib.loads((ROOT / "engine" / "pyproject.toml").read_text(encoding="utf-8"))
    assert vega.__version__ == project["project"]["version"]


def test_the_citation_and_the_changelog_name_that_release() -> None:
    release = ".".join(vega.__version__.split(".")[:2])
    citation = yaml.safe_load((ROOT / "CITATION.cff").read_text(encoding="utf-8"))
    changelog = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    released = re.findall(r"^## \[(\d[^\]]*)\]", changelog, flags=re.MULTILINE)
    assert (citation["version"], released[0]) == (release, release)


def test_no_other_package_declares_its_own_version() -> None:
    declared = [p for p in JS_PACKAGES if "version" in json.loads(p.read_text(encoding="utf-8"))]
    assert declared == []
