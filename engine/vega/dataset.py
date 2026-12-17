"""Citable dataset package for Zenodo (proposal A7).

``export_dataset`` copies an explicit allow-list of published files into one directory and writes
``datapackage.json`` (Frictionless Data) and ``SHA256SUMS``. Only data the repository may
redistribute enters the package (``docs/DATA_LICENSES.md``, ADR 0028): REData is never stored
(ADR 0016) and the ESIOS ERNI bulletins and figures derived from them (``year_erni.json``) carry
a no-redistribution clause, so they stay out.
"""

from __future__ import annotations

import hashlib
import json
import shutil
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from vega import __version__
from vega.registry.check import REPO_ROOT, Registry, load_registry

GENERATED = "generated"
OMIE = "omie"
OPEN_METEO = "open-meteo"

LICENSES: dict[str, dict[str, str]] = {
    GENERATED: {
        "name": "CC-BY-4.0",
        "title": "Creative Commons Attribution 4.0 (simulation outputs of this repository)",
        "path": "https://creativecommons.org/licenses/by/4.0/",
    },
    OMIE: {
        "name": "OMIE-legal-notice",
        "title": "OMIE legal notice: free use citing the source, without altering the prices",
        "path": "https://www.omie.es/es/aviso-legal",
    },
    OPEN_METEO: {
        "name": "CC-BY-4.0",
        "title": "Creative Commons Attribution 4.0 (Open-Meteo data)",
        "path": "https://open-meteo.com/en/licence",
    },
}

C3S_ATTRIBUTION = (
    "Contains modified Copernicus Climate Change Service information [2025-2026]. "
    "Neither the European Commission nor ECMWF is responsible for any use that may be made "
    "of the Copernicus information or data it contains."
)

ATTRIBUTION: dict[str, str] = {
    GENERATED: "Planta Híbrida Vega del Guadiana (fictional plant), simulation outputs",
    OMIE: "Fuente: OMIE (https://www.omie.es/)",
    # The weather CSVs are ERA5 via Open-Meteo: the C3S line is required too (DATA_LICENSES.md).
    OPEN_METEO: (
        "Weather data by Open-Meteo.com (https://open-meteo.com/), CC BY 4.0. " + C3S_ATTRIBUTION
    ),
}


@dataclass(frozen=True)
class DatasetFile:
    path: str
    source: str
    description: str


#: Allow-list. A file not listed here never enters the package.
DATASET_FILES: tuple[DatasetFile, ...] = (
    DatasetFile("apps/web/public/runs/2026-05-26.parquet", GENERATED, "Launch day, 15-min series"),
    DatasetFile("apps/web/public/runs/2026-05-26.manifest.json", GENERATED, "Launch day manifest"),
    DatasetFile("apps/web/public/runs/year.json", GENERATED, "Reference year, daily (ADR 0020)"),
    DatasetFile(
        "apps/web/public/runs/voltage_control.json", GENERATED, "Voltage control study (Q/V)"
    ),
    DatasetFile(
        "apps/web/public/runs/event-gfm-vs-gfl.parquet", GENERATED, "RMS event: GFM vs GFL trip"
    ),
    DatasetFile(
        "apps/web/public/runs/event-gfm-vs-gfl.manifest.json", GENERATED, "RMS event manifest"
    ),
    DatasetFile("apps/web/public/runs/event-weak-grid.parquet", GENERATED, "RMS event: weak grid"),
    DatasetFile(
        "apps/web/public/runs/event-weak-grid.manifest.json", GENERATED, "RMS event manifest"
    ),
    DatasetFile("apps/web/public/runs/event-dip.parquet", GENERATED, "RMS event: voltage dip"),
    DatasetFile("apps/web/public/runs/event-dip.manifest.json", GENERATED, "RMS event manifest"),
    DatasetFile(
        "apps/web/public/runs/event-dip-weak-grid.parquet",
        GENERATED,
        "RMS event: voltage dip on a weak grid",
    ),
    DatasetFile(
        "apps/web/public/runs/event-dip-weak-grid.manifest.json", GENERATED, "RMS event manifest"
    ),
    DatasetFile("apps/web/public/runs/trace.json", GENERATED, "Trace of figures to code/sources"),
    DatasetFile("data/market/omie_2026-05-26.csv", OMIE, "OMIE day-ahead prices, launch day"),
    DatasetFile(
        "data/market/omie_year_2025-12_2026-11.csv", OMIE, "OMIE day-ahead prices, reference year"
    ),
    DatasetFile(
        "data/weather/open_meteo_merida_2026-05-26.csv", OPEN_METEO, "Weather, launch day (hourly)"
    ),
    DatasetFile(
        "data/weather/open_meteo_merida_year_2025-12_2026-11.csv",
        OPEN_METEO,
        "Weather, reference year (hourly)",
    ),
)

#: Path fragments that must never be packaged (non-redistributable sources).
FORBIDDEN_FRAGMENTS: tuple[str, ...] = ("redata", "esios", "erni", ".env")


def _fmt(reg: Registry, key: str) -> str:
    return f"{float(reg.parameters[key].value):g}"


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def check_allow_list(files: tuple[DatasetFile, ...] = DATASET_FILES) -> None:
    for item in files:
        low = item.path.lower()
        bad = [frag for frag in FORBIDDEN_FRAGMENTS if frag in low]
        if bad:
            raise ValueError(f"{item.path}: not redistributable ({', '.join(bad)})")
        if item.source not in LICENSES:
            raise ValueError(f"{item.path}: unknown source {item.source}")


def export_dataset(out_dir: Path, *, root: Path = REPO_ROOT) -> Path:
    """Copy the allow-listed files under ``out_dir`` and write the data package descriptors."""
    check_allow_list()
    reg = load_registry()
    out_dir.mkdir(parents=True, exist_ok=True)
    resources: list[dict[str, Any]] = []
    sums: list[str] = []
    for item in DATASET_FILES:
        src = root / item.path
        if not src.is_file():
            raise FileNotFoundError(item.path)
        dest = out_dir / item.path
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dest)
        digest = _sha256(dest)
        sums.append(f"{digest}  {item.path}")
        resources.append(
            {
                "name": Path(item.path).name.lower().replace("_", "-"),
                "path": item.path,
                "description": item.description,
                "bytes": dest.stat().st_size,
                "hash": f"sha256:{digest}",
                "licenses": [LICENSES[item.source]],
                "sources": [{"title": ATTRIBUTION[item.source]}],
            }
        )
    package = {
        "name": "vega-del-guadiana-dataset",
        "title": "Planta Híbrida Vega del Guadiana — simulation outputs and inputs",
        "description": (
            f"Fictional plant ({_fmt(reg, 'pv.dc_power_mwp')} MWp PV + "
            f"{_fmt(reg, 'bess.power_mw')} MW / {_fmt(reg, 'bess.energy_mwh')} MWh grid-forming "
            f"BESS, {_fmt(reg, 'poi.access_capacity_mw')} MW access): real physics, market and "
            "weather; the plant does not exist. Dynamics are RMS, not EMT. Sign convention: "
            "P > 0 towards the grid; p_bess_mw > 0 discharges; Q > 0 injection. Timestamps in "
            "UTC; daily and monthly aggregates in Europe/Madrid."
        ),
        "version": __version__,
        "homepage": "https://github.com/Alfonsomongee/central-fv-bess",
        "registry_hash": reg.registry_hash,
        "licenses": [LICENSES[GENERATED]],
        "excluded_by_license": [
            "REData (Red Eléctrica): not stored, queried by the visitor's browser (ADR 0016)",
            "ESIOS ERNI bulletins and year_erni.json: informative use only, no redistribution",
        ],
        "resources": resources,
    }
    (out_dir / "datapackage.json").write_text(
        json.dumps(package, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n"
    )
    (out_dir / "SHA256SUMS").write_text("\n".join(sums) + "\n", encoding="utf-8", newline="\n")
    return out_dir
