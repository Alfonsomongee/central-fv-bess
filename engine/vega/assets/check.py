"""Load and cross-validate data/assets/equipment.yaml (ARCHITECTURE §4.2)."""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from pathlib import Path

import yaml
from pydantic import ValidationError

from vega.assets.generated import EquipmentCatalogue
from vega.registry.check import REPO_ROOT, Registry, load_yaml_unique
from vega.topology.generated import PlantTopology

DEFAULT_EQUIPMENT_PATH = REPO_ROOT / "data" / "assets" / "equipment.yaml"
DEFAULT_LEGACY_EQUIPMENT_PATH = REPO_ROOT / "data" / "legacy" / "equipment.json"

# Equipment text carries no figures: the sheet shows them from spec_refs (CLAUDE.md rule 1).
# Names may include ordinal indices ("Bloque FV 03"), but never physical quantities with units.
_DIGIT = re.compile(r"\d")
_NAME_QUANTITY = re.compile(
    r"\d+(?:[.,/]\d+)?\s?(?:MWh|MWp|MW|Mvar|MVA|kV|kWh|kVA|kW|Wp|kA|Hz|pu|°C|€/MWh|GWh|W/m²|km)\b"
)


@dataclass(frozen=True)
class EquipmentIssue:
    location: str
    message: str

    def __str__(self) -> str:
        return f"{self.location}: {self.message}"


@dataclass
class EquipmentResult:
    catalogue: EquipmentCatalogue | None = None
    issues: list[EquipmentIssue] = field(default_factory=list)
    equipment_hash: str = ""

    @property
    def ok(self) -> bool:
        return not self.issues and self.catalogue is not None


def topology_ids(topo: PlantTopology) -> set[str]:
    """Every element id defined in the topology."""
    ids = {topo.external_grid.id}
    for group in (topo.buses, topo.lines, topo.transformers, topo.switches, topo.injections):
        ids.update(item.id for item in group)
    return ids


def legacy_equipment_ids(path: Path = DEFAULT_LEGACY_EQUIPMENT_PATH) -> set[str]:
    items = json.loads(path.read_text(encoding="utf-8"))
    return {str(item["id"]) for item in items}


def _validate(
    cat: EquipmentCatalogue,
    registry: Registry,
    topology: PlantTopology,
    legacy_ids: set[str],
    issues: list[EquipmentIssue],
) -> None:
    if cat.plant_id != topology.plant_id:
        issues.append(
            EquipmentIssue(
                "plant_id", f"{cat.plant_id!r} does not match topology {topology.plant_id!r}"
            )
        )

    by_id: dict[str, str | None] = {}
    seen_rds: dict[str, str] = {}
    topo_ids = topology_ids(topology)
    for eq in cat.equipment:
        loc = f"equipment.{eq.id}"
        if eq.id in by_id:
            issues.append(EquipmentIssue(loc, "duplicate id"))
        by_id[eq.id] = eq.parent.root if eq.parent is not None else None
        if eq.rds in seen_rds:
            issues.append(EquipmentIssue(loc, f"rds {eq.rds} already used by {seen_rds[eq.rds]}"))
        seen_rds.setdefault(eq.rds, eq.id)
        if eq.legacy_id is not None and eq.legacy_id not in legacy_ids:
            issues.append(EquipmentIssue(loc, f"legacy_id {eq.legacy_id} is not in data/legacy"))
        for lang, text in (("name_es", eq.name_es), ("name_en", eq.name_en)):
            if _NAME_QUANTITY.search(text):
                issues.append(
                    EquipmentIssue(f"{loc}.{lang}", "contains a domain quantity; use spec_refs")
                )
        for lang, text in (("role_es", eq.role_es), ("role_en", eq.role_en)):
            if _DIGIT.search(text):
                issues.append(EquipmentIssue(f"{loc}.{lang}", "contains a figure; use spec_refs"))
        for ref in eq.spec_refs or []:
            if ref.root not in registry.parameters:
                issues.append(EquipmentIssue(loc, f"spec_ref {ref.root} is not in the registry"))
        for tref in eq.topology_refs or []:
            if tref.root not in topo_ids:
                issues.append(EquipmentIssue(loc, f"topology_ref {tref.root} is not in plant.yaml"))

    for eq_id, parent in by_id.items():
        if parent is not None and parent not in by_id:
            issues.append(EquipmentIssue(f"equipment.{eq_id}", f"parent {parent} does not exist"))
    for eq_id in by_id:
        chain, cur = {eq_id}, by_id[eq_id]
        while cur is not None and cur in by_id:
            if cur in chain:
                issues.append(EquipmentIssue(f"equipment.{eq_id}", "parent chain has a cycle"))
                break
            chain.add(cur)
            cur = by_id[cur]


def load_equipment(
    registry: Registry,
    topology: PlantTopology,
    path: Path = DEFAULT_EQUIPMENT_PATH,
    legacy_path: Path = DEFAULT_LEGACY_EQUIPMENT_PATH,
) -> EquipmentResult:
    """Load equipment.yaml and check it against its schema, the registry and the topology."""
    result = EquipmentResult()
    if not path.is_file():
        result.issues.append(EquipmentIssue(str(path), "equipment file does not exist"))
        return result
    result.equipment_hash = hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()
    try:
        raw = load_yaml_unique(path.read_text(encoding="utf-8"))
    except yaml.YAMLError as exc:
        result.issues.append(EquipmentIssue(path.name, f"invalid YAML: {exc}"))
        return result
    try:
        cat = EquipmentCatalogue.model_validate(raw)
    except ValidationError as exc:
        for err in exc.errors():
            loc = ".".join(str(x) for x in err["loc"]) or "(root)"
            result.issues.append(EquipmentIssue(loc, err["msg"]))
        return result

    _validate(cat, registry, topology, legacy_equipment_ids(legacy_path), result.issues)
    if not result.issues:
        result.catalogue = cat
    return result
