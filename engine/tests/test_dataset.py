"""Citable dataset package (A7): allow-list, licences and checksums."""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import pytest

from vega.dataset import DATASET_FILES, DatasetFile, check_allow_list, export_dataset


def test_allow_list_has_only_redistributable_files() -> None:
    check_allow_list()
    paths = [f.path for f in DATASET_FILES]
    assert len(paths) == len(set(paths))
    assert not any("year_erni" in p or "esios" in p for p in paths)


def test_allow_list_rejects_esios_and_redata() -> None:
    for bad in ("data/market/esios_erni_merida220_2025-12_2026-11.csv", "x/redata.json"):
        with pytest.raises(ValueError, match="not redistributable"):
            check_allow_list((DatasetFile(bad, "generated", "x"),))


def test_export_writes_package_with_verifiable_checksums(tmp_path: Path) -> None:
    out = export_dataset(tmp_path / "pkg")
    package = json.loads((out / "datapackage.json").read_text(encoding="utf-8"))
    assert len(package["resources"]) == len(DATASET_FILES)
    assert "the plant does not exist" in package["description"]
    sums = (out / "SHA256SUMS").read_text(encoding="utf-8").splitlines()
    assert len(sums) == len(DATASET_FILES)
    for line in sums:
        digest, rel = line.split("  ", 1)
        assert hashlib.sha256((out / rel).read_bytes()).hexdigest() == digest
    for res in package["resources"]:
        assert res["licenses"] and res["sources"]


def test_weather_files_carry_the_copernicus_attribution() -> None:
    """ERA5 via Open-Meteo: the C3S line is mandatory (DATA_LICENSES.md), also on Zenodo."""
    from vega.dataset import ATTRIBUTION, OPEN_METEO

    assert "Copernicus Climate Change Service" in ATTRIBUTION[OPEN_METEO]
    assert "Neither the European Commission nor ECMWF" in ATTRIBUTION[OPEN_METEO]
    zenodo = (Path(__file__).resolve().parents[2] / ".zenodo.json").read_text(encoding="utf-8")
    assert "Copernicus Climate Change Service" in zenodo
