"""Tests for data/topology/plant.yaml loading, cross-validation against registry, and CLI."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from vega.cli import main
from vega.defaults import DEFAULT_TOPOLOGY_JSON_PATH, DEFAULT_TOPOLOGY_PATH
from vega.registry.check import Registry, load_registry
from vega.topology import load_topology, topology_to_json


@pytest.fixture(scope="module")
def reg() -> Registry:
    result = load_registry()
    assert result.ok
    return result


def test_plant_topology_is_valid(reg: Registry) -> None:
    result = load_topology(DEFAULT_TOPOLOGY_PATH, registry=reg)
    assert result.issues == []
    assert result.ok
    assert result.topology is not None
    assert len(result.topology_hash) == 64

    topo = result.topology
    assert topo.poi_bus == "BUS-POI-220"
    assert len(topo.buses) == 20
    assert len(topo.lines) == 9
    assert len(topo.transformers) == 9
    assert len(topo.switches) == 12
    assert len(topo.injections) == 8


def test_missing_registry_key_is_rejected(tmp_path: Path, reg: Registry) -> None:
    text = DEFAULT_TOPOLOGY_PATH.read_text(encoding="utf-8").replace(
        "grid.evacuation_line_length_km", "grid.nonexistent_km"
    )
    bad = tmp_path / "plant.yaml"
    bad.write_text(text, encoding="utf-8")
    result = load_topology(bad, registry=reg)
    assert not result.ok
    assert any("grid.nonexistent_km" in i.message for i in result.issues)


def test_wrong_unit_ref_is_rejected(tmp_path: Path, reg: Registry) -> None:
    text = DEFAULT_TOPOLOGY_PATH.read_text(encoding="utf-8").replace(
        "length_km_ref: grid.evacuation_line_length_km",
        "length_km_ref: poi.access_capacity_mw",
    )
    bad = tmp_path / "plant.yaml"
    bad.write_text(text, encoding="utf-8")
    result = load_topology(bad, registry=reg)
    assert not result.ok
    assert any("expected unit" in i.message.lower() for i in result.issues)


def test_bus_voltage_mismatch_on_line_is_rejected(tmp_path: Path, reg: Registry) -> None:
    text = DEFAULT_TOPOLOGY_PATH.read_text(encoding="utf-8").replace(
        "to_bus: BUS-POI-220", "to_bus: BUS-GIS-30-A", 1
    )
    bad = tmp_path / "plant.yaml"
    bad.write_text(text, encoding="utf-8")
    result = load_topology(bad, registry=reg)
    assert not result.ok
    assert any("voltage" in i.message.lower() for i in result.issues)


def test_unknown_bus_reference_is_rejected(tmp_path: Path, reg: Registry) -> None:
    text = DEFAULT_TOPOLOGY_PATH.read_text(encoding="utf-8").replace(
        "from_bus: BUS-AIS-220", "from_bus: BUS-UNKNOWN"
    )
    bad = tmp_path / "plant.yaml"
    bad.write_text(text, encoding="utf-8")
    result = load_topology(bad, registry=reg)
    assert not result.ok
    assert any("BUS-UNKNOWN" in i.message for i in result.issues)


def test_switch_on_unrelated_bus_is_rejected(tmp_path: Path, reg: Registry) -> None:
    text = DEFAULT_TOPOLOGY_PATH.read_text(encoding="utf-8").replace(
        "target: OHL-220KV", "target: MT-FEED-PV1", 1
    )
    bad = tmp_path / "plant.yaml"
    bad.write_text(text, encoding="utf-8")
    result = load_topology(bad, registry=reg)
    assert not result.ok
    assert any("not connected" in i.message.lower() for i in result.issues)


def test_cli_topology_check(capsys: pytest.CaptureFixture[str]) -> None:
    code = main(["topology", "check"])
    out = capsys.readouterr().out
    assert code == 0
    assert "buses: 20" in out
    assert "topology_hash:" in out


def test_published_topology_json_is_fresh(reg: Registry) -> None:
    res = load_topology(DEFAULT_TOPOLOGY_PATH, registry=reg)
    assert res.ok and res.topology is not None
    expected = topology_to_json(res.topology, reg, res.topology_hash)
    assert DEFAULT_TOPOLOGY_JSON_PATH.is_file(), (
        "Run `uv run --directory engine python -m vega topology export`"
    )
    published = json.loads(DEFAULT_TOPOLOGY_JSON_PATH.read_text(encoding="utf-8"))
    assert published == expected


def test_cli_topology_export(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    out_file = tmp_path / "topology.json"
    code = main(["topology", "export", "--out", str(out_file)])
    out = capsys.readouterr().out
    assert code == 0
    assert "topology_hash:" in out
    assert out_file.is_file()
