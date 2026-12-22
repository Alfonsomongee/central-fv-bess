"""Load and check data/registry/*.yaml.

Structure comes from packages/schema/registry.schema.json (via the generated pydantic model).
This module adds the rules a JSON Schema cannot express: unit suffixes, provenance rules for each
``kind``, ``verified`` consistency, references to existing ADRs and duplicate keys.
"""

import hashlib
import json
import re
from collections.abc import Hashable, Iterable, Mapping
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path
from typing import Any

import yaml
from pydantic import ValidationError

from vega.bibliography.generated import Reference
from vega.registry.generated import Kind, Parameter
from vega.registry.units import expected_unit

REPO_ROOT = Path(__file__).resolve().parents[3]
DEFAULT_REGISTRY_DIR = REPO_ROOT / "data" / "registry"
DEFAULT_ADR_DIR = REPO_ROOT / "docs" / "adr"
DEFAULT_BIBLIOGRAPHY_PATH = REPO_ROOT / "data" / "bibliography" / "references.yaml"

# Same pattern as propertyNames in packages/schema/registry.schema.json.
KEY_PATTERN = re.compile(r"^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$")


@dataclass(frozen=True)
class Issue:
    file: str
    key: str | None
    message: str

    def __str__(self) -> str:
        where = f"{self.file}:{self.key}" if self.key else self.file
        return f"{where}: {self.message}"


class ParameterSet:
    """Typed reads of a set of parameters: the registry or one of the files in its format."""

    parameters: dict[str, Parameter]

    def number(self, key: str) -> float:
        value = self._parameter(key).value
        if isinstance(value, bool) or not isinstance(value, int | float):
            raise self._wrong_type(key, "a number")
        return float(value)

    def integer(self, key: str) -> int:
        value = self.number(key)
        if not value.is_integer():
            raise self._wrong_type(key, "a whole number")
        return int(value)

    def fraction(self, key: str) -> float:
        """A percentage as a fraction of one."""
        if self._parameter(key).unit != "%":
            raise self._wrong_type(key, "a percentage")
        return self.number(key) / 100.0

    def flag(self, key: str) -> bool:
        value = self._parameter(key).value
        if not isinstance(value, bool):
            raise self._wrong_type(key, "true or false")
        return value

    def text(self, key: str) -> str:
        value = self._parameter(key).value
        if not isinstance(value, str):
            raise self._wrong_type(key, "a text")
        return value

    def _parameter(self, key: str) -> Parameter:
        if key not in self.parameters:
            raise KeyError(f"{key} is not in the registry")
        return self.parameters[key]

    def _wrong_type(self, key: str, expected: str) -> TypeError:
        p = self.parameters[key]
        kind = type(p.value).__name__
        return TypeError(f"{key} must be {expected}, not {p.value!r} ({kind}, unit {p.unit!r})")


@dataclass
class Registry(ParameterSet):
    parameters: dict[str, Parameter] = field(default_factory=dict)
    files: dict[str, list[str]] = field(default_factory=dict)
    issues: list[Issue] = field(default_factory=list)
    registry_hash: str = ""

    @property
    def ok(self) -> bool:
        return not self.issues

    def keys_of_kind(self, kind: Kind) -> list[str]:
        return sorted(k for k, p in self.parameters.items() if p.kind == kind)


class _UniqueKeyLoader(yaml.SafeLoader):
    """SafeLoader that rejects duplicate mapping keys instead of silently keeping the last one."""


def _construct_unique_mapping(loader: _UniqueKeyLoader, node: yaml.MappingNode) -> dict[Any, Any]:
    seen: set[Hashable] = set()
    for key_node, _ in node.value:
        key = loader.construct_object(key_node)
        if key in seen:
            raise yaml.constructor.ConstructorError(
                None, None, f"duplicate key {key!r}", key_node.start_mark
            )
        seen.add(key)
    return loader.construct_mapping(node)


_UniqueKeyLoader.add_constructor(
    yaml.resolver.BaseResolver.DEFAULT_MAPPING_TAG, _construct_unique_mapping
)


def load_yaml_unique(text: str) -> Any:
    """Parse YAML rejecting duplicate mapping keys."""
    return yaml.load(text, Loader=_UniqueKeyLoader)


@lru_cache(maxsize=64)
def _parse_registry_file(text: bytes) -> Any:
    """Parsed content of one file, shared by every load: a run loads the registry several times.

    Callers only read it.
    """
    return load_yaml_unique(text.decode("utf-8"))


def registry_hash(files: Iterable[Path], root: Path) -> str:
    """sha256 over the key, value and unit of every parameter (ADR 0033).

    Provenance (source, locator, cites, rationale...) is left out on purpose: improving where a
    number comes from must not invalidate runs and assets computed with the same numbers. A file
    that is not a valid mapping is hashed by its bytes, so a broken file still changes the hash.
    """
    entries: list[tuple[str, str, str]] = []
    raw_parts: list[bytes] = []
    for path in sorted(files, key=lambda p: p.relative_to(root).as_posix()):
        text = path.read_bytes().replace(b"\r\n", b"\n")
        try:
            data = _parse_registry_file(text)
        except (yaml.YAMLError, UnicodeDecodeError):
            data = None
        if not isinstance(data, dict):
            raw_parts.append(path.relative_to(root).as_posix().encode() + b"\0" + text)
            continue
        for key, body in data.items():
            value = body.get("value") if isinstance(body, dict) else body
            unit = body.get("unit") if isinstance(body, dict) else None
            entries.append((str(key), json.dumps(value, sort_keys=True, default=str), str(unit)))
    digest = hashlib.sha256()
    for key, value, unit in sorted(entries):
        digest.update(f"{key}\0{value}\0{unit}\n".encode())
    for part in raw_parts:
        digest.update(b"\1" + part)
    return digest.hexdigest()


def _check_citations(p: Parameter, bib: Mapping[str, Reference] | None) -> list[str]:
    """ADR 0033: cites, locator, consolidated BOE urls and rationale of illustrative values."""
    problems: list[str] = []
    cites = [c.root for c in p.cites or []]
    if p.kind in (Kind.normative, Kind.market):
        if not cites:
            problems.append(f"kind {p.kind.value} requires cites")
        if p.locator is None:
            problems.append(f"kind {p.kind.value} requires locator")
    if p.kind == Kind.illustrative and p.rationale is None:
        problems.append("kind illustrative requires rationale (why there is no source)")
    if bib is None:
        return problems
    for ref_id in cites:
        ref = bib.get(ref_id)
        if ref is None:
            problems.append(f"cites {ref_id!r}, which is not in data/bibliography/references.yaml")
            continue
        if (
            ref.consolidated_on is not None
            and p.source_url is not None
            and p.source_url.startswith("https://www.boe.es/")
            and not (p.source_url == ref.url or p.source_url.startswith(ref.url + "#"))
        ):
            problems.append(
                f"{ref_id} has a consolidated text: source_url must be {ref.url}[#block]"
            )
    return problems


def _check_parameter(key: str, p: Parameter, adr_ids: set[str]) -> list[str]:
    problems: list[str] = []

    unit = expected_unit(key)
    if unit is None:
        problems.append("key has no known unit suffix (see vega/registry/units.py)")
    elif p.unit != unit:
        problems.append(f"unit {p.unit!r} does not match the key suffix (expected {unit!r})")

    numeric = isinstance(p.value, int | float) and not isinstance(p.value, bool)
    if p.typical_range is not None:
        lo, hi = p.typical_range
        if lo > hi:
            problems.append(f"typical_range min {lo} is greater than max {hi}")
        if not numeric:
            problems.append("typical_range given for a non-numeric value")

    if p.verified:
        missing = [
            name
            for name, v in (
                ("source_url", p.source_url),
                ("verified_on", p.verified_on),
                ("verified_by", p.verified_by),
            )
            if v is None
        ]
        if missing:
            problems.append(f"verified: true requires {', '.join(missing)}")
        if p.kind == Kind.normative and p.locator is None:
            problems.append("a verified normative value requires the exact locator")
    elif p.verified_on is not None or p.verified_by is not None:
        problems.append("verified_on/verified_by set but verified is false")

    if p.kind == Kind.illustrative and p.verified:
        problems.append("illustrative values cannot be verified")
    if p.kind in (Kind.normative, Kind.market) and p.source_url is None:
        problems.append(f"kind {p.kind.value} requires source_url")
    if p.kind == Kind.design and p.decided_in is None and p.source_url is None:
        problems.append("kind design requires decided_in or source_url")
    if p.decided_in is not None and p.decided_in not in adr_ids:
        problems.append(f"decided_in {p.decided_in} does not match any file in docs/adr/")

    return problems


def _load_bibliography(path: Path | None, reg: Registry) -> Mapping[str, Reference] | None:
    if path is None:
        return None
    from vega.bibliography.check import load_bibliography  # avoids a circular import

    bib = load_bibliography(path)
    reg.issues.extend(bib.issues)
    return bib.references


def _adr_ids(adr_dir: Path) -> set[str]:
    ids: set[str] = set()
    for path in adr_dir.glob("[0-9][0-9][0-9][0-9]-*.md"):
        ids.add(f"ADR-{path.name[:4]}")
    return ids


def load_registry(
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
    bibliography_path: Path | None = DEFAULT_BIBLIOGRAPHY_PATH,
) -> Registry:
    """Load and check one registry-format directory.

    ``bibliography_path=None`` skips the checks that need the bibliography (cites that exist,
    consolidated urls); the per-kind rules on cites, locator and rationale still apply.
    """
    reg = Registry()
    if not registry_dir.is_dir():
        reg.issues.append(Issue(str(registry_dir), None, "registry directory does not exist"))
        return reg

    files = sorted(registry_dir.glob("*.yaml"))
    if not files:
        reg.issues.append(Issue(str(registry_dir), None, "no *.yaml files"))
        return reg
    reg.registry_hash = registry_hash(files, registry_dir)
    adr_ids = _adr_ids(adr_dir)
    bib = _load_bibliography(bibliography_path, reg)

    for path in files:
        name = path.name
        try:
            raw = _parse_registry_file(path.read_bytes().replace(b"\r\n", b"\n"))
        except yaml.YAMLError as exc:
            reg.issues.append(Issue(name, None, f"invalid YAML: {exc}"))
            continue
        if raw is None:
            raw = {}
        if not isinstance(raw, dict):
            reg.issues.append(Issue(name, None, "top level must be a mapping of key → parameter"))
            continue

        reg.files[name] = []
        prefix = path.stem + "."
        for key, body in raw.items():
            key_s = str(key)
            if not KEY_PATTERN.fullmatch(key_s):
                reg.issues.append(Issue(name, key_s, "key must be dotted lower snake case"))
            if not key_s.startswith(prefix):
                reg.issues.append(Issue(name, key_s, f"keys in {name} must start with {prefix!r}"))
            try:
                param = Parameter.model_validate(body)
            except ValidationError as exc:
                for err in exc.errors():
                    loc = ".".join(str(x) for x in err["loc"]) or "(parameter)"
                    reg.issues.append(Issue(name, key_s, f"{loc}: {err['msg']}"))
                continue
            if key_s in reg.parameters:
                reg.issues.append(Issue(name, key_s, "key defined in more than one file"))
                continue
            reg.parameters[key_s] = param
            reg.files[name].append(key_s)
            for problem in _check_parameter(key_s, param, adr_ids) + _check_citations(param, bib):
                reg.issues.append(Issue(name, key_s, problem))

    return reg
