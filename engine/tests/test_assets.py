"""Tests for data/assets/equipment.yaml against its schema, the registry and the topology."""

from __future__ import annotations

from pathlib import Path

import pytest

from vega.assets import load_equipment
from vega.cli import main
from vega.defaults import DEFAULT_EQUIPMENT_PATH
from vega.registry.check import Registry, load_registry
from vega.topology import load_topology
from vega.topology.generated import PlantTopology


@pytest.fixture(scope="module")
def reg() -> Registry:
    result = load_registry()
    assert result.ok
    return result


@pytest.fixture(scope="module")
def topo(reg: Registry) -> PlantTopology:
    result = load_topology(registry=reg)
    assert result.topology is not None
    return result.topology


def _variant(tmp_path: Path, old: str, new: str) -> Path:
    text = DEFAULT_EQUIPMENT_PATH.read_text(encoding="utf-8")
    assert old in text
    path = tmp_path / "equipment.yaml"
    path.write_text(text.replace(old, new, 1), encoding="utf-8")
    return path


def test_equipment_catalogue_is_valid(reg: Registry, topo: PlantTopology) -> None:
    result = load_equipment(reg, topo)
    assert result.issues == []
    assert result.catalogue is not None
    ids = [eq.id for eq in result.catalogue.equipment]
    # One entry per PV block (MV station) and per BESS block, as derived in the registry.
    pv_blocks = [i for i in ids if i.startswith("PV-B")]
    bess_blocks = [i for i in ids if i.startswith("BESS-B")]
    pv_per_feeder = reg.parameters["pv.mv_stations_per_feeder_count"].value
    pv_feeders = reg.parameters["pv.mv_feeder_count"].value
    assert isinstance(pv_per_feeder, float | int) and isinstance(pv_feeders, float | int)
    assert len(pv_blocks) == pv_per_feeder * pv_feeders
    assert len(bess_blocks) == reg.parameters["bess.block_count"].value
    assert len(result.equipment_hash) == 64


@pytest.mark.parametrize(
    ("old", "new", "message"),
    [
        ("- poi.access_capacity_mw", "- poi.nonexistent_mw", "not in the registry"),
        ("- GRID-EXT", "- GRID-NOPE", "not in plant.yaml"),
        ("parent: PV-C1", "parent: PV-C9", "does not exist"),
        ('rds: "=E1.TA1"', 'rds: "=E1.WD1"', "already used"),
        ("legacy_id: POI-REE", "legacy_id: NOT-IN-LEGACY", "not in data/legacy"),
        ("Frontera entre la planta", "Frontera de 120 MW entre la planta", "contains a figure"),
        (
            "Transformador principal",
            "Transformador principal 30/220 kV",
            "contains a domain quantity",
        ),
    ],
)
def test_bad_references_are_rejected(
    tmp_path: Path, reg: Registry, topo: PlantTopology, old: str, new: str, message: str
) -> None:
    result = load_equipment(reg, topo, _variant(tmp_path, old, new))
    assert not result.ok
    assert any(message in str(i) for i in result.issues), result.issues


def test_parent_cycle_is_rejected(tmp_path: Path, reg: Registry, topo: PlantTopology) -> None:
    path = _variant(
        tmp_path,
        "    category: substation_hv\n    parent: null",
        "    category: substation_hv\n    parent: TR-30-220",
    )
    result = load_equipment(reg, topo, path)
    assert any("cycle" in str(i) for i in result.issues), result.issues


def test_cli_assets_check(capsys: pytest.CaptureFixture[str]) -> None:
    assert main(["assets", "check"]) == 0
    assert "equipment_hash:" in capsys.readouterr().out


def test_published_equipment_json_matches_a_fresh_export(
    reg: Registry, topo: PlantTopology
) -> None:
    """apps/web/public/equipment/equipment.json is what the equipment sheet reads (W2-8)."""
    import json

    from vega.assets.export import equipment_to_json
    from vega.defaults import DEFAULT_EQUIPMENT_JSON_PATH

    result = load_equipment(reg, topo)
    assert result.catalogue is not None
    saved = json.loads(DEFAULT_EQUIPMENT_JSON_PATH.read_text(encoding="utf-8"))
    assert saved == equipment_to_json(result.catalogue, result.equipment_hash, reg.registry_hash)
    assert saved["registry_hash"] == reg.registry_hash
