"""Default inputs, outputs and dates of the commands.

Only the standard library: the command line and ``vega doctor`` read them even when a compiled
dependency cannot be imported.
"""

from __future__ import annotations

from datetime import date
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]

_DATA = REPO_ROOT / "data"

# Inputs
DEFAULT_REGISTRY_DIR = _DATA / "registry"
DEFAULT_ADR_DIR = REPO_ROOT / "docs" / "adr"
DEFAULT_BIBLIOGRAPHY_PATH = _DATA / "bibliography" / "references.yaml"
DEFAULT_BOE_PROJECTS_PATH = _DATA / "references" / "boe_projects.yaml"
DEFAULT_TOPOLOGY_PATH = _DATA / "topology" / "plant.yaml"
DEFAULT_EQUIPMENT_PATH = _DATA / "assets" / "equipment.yaml"
DEFAULT_LEGACY_EQUIPMENT_PATH = _DATA / "legacy" / "equipment.json"
DEFAULT_WEATHER_CSV = _DATA / "weather" / "open_meteo_merida_year_2025-12_2026-11.csv"
DEFAULT_MARKET_CSV = _DATA / "market" / "omie_year_2025-12_2026-11.csv"
DEFAULT_ERNI_CSV = _DATA / "market" / "esios_erni_merida220_2025-12_2026-11.csv"
#: Parameters of a single study: same format and checks as the registry, outside its hash.
DEFAULT_DIP_PARAMETERS_DIR = _DATA / "dynamics"
DEFAULT_VOLTAGE_PARAMETERS_DIR = _DATA / "regulation"
PVGIS_DIR = _DATA / "weather" / "pvgis"

#: ERNI study with its figure (ADR 0029): not served, since ESIOS does not allow redistribution.
DEFAULT_ERNI_DIR = REPO_ROOT / "docs" / "devlog" / "erni-merida220"

#: Downloads that can be repeated; ignored by git.
DEFAULT_CACHE_DIR = _DATA / "cache"

# Files that the web reads
DEFAULT_PUBLIC_DIR = REPO_ROOT / "apps" / "web" / "public"
DEFAULT_RUNS_DIR = DEFAULT_PUBLIC_DIR / "runs"
DEFAULT_REGISTRY_JSON_PATH = DEFAULT_PUBLIC_DIR / "registry" / "registry.json"
DEFAULT_BIBLIOGRAPHY_JSON_PATH = DEFAULT_PUBLIC_DIR / "bibliography" / "bibliography.json"
DEFAULT_BOE_PROJECTS_JSON_PATH = DEFAULT_PUBLIC_DIR / "references" / "boe_projects.json"
DEFAULT_TOPOLOGY_JSON_PATH = DEFAULT_PUBLIC_DIR / "topology" / "topology.json"
DEFAULT_EQUIPMENT_JSON_PATH = DEFAULT_PUBLIC_DIR / "equipment" / "equipment.json"
DEFAULT_LAYOUT_JSON_PATH = DEFAULT_PUBLIC_DIR / "layout" / "layout.json"
DEFAULT_VALIDATION_JSON_PATH = DEFAULT_PUBLIC_DIR / "validation" / "pvgis.json"
DEFAULT_INTERANNUAL_JSON_PATH = DEFAULT_PUBLIC_DIR / "validation" / "pvgis_interannual.json"
DEFAULT_TRACE_JSON_PATH = DEFAULT_RUNS_DIR / "trace.json"

#: The published day (docs/PRODUCT.md, section 6) and the range it was chosen from.
DEFAULT_LAUNCH_DAY = date(2026, 5, 26)
DEFAULT_START_DATE = date(2026, 3, 21)
DEFAULT_END_DATE = date(2026, 6, 21)
