"""Annual PV benchmark against PVGIS 5.3 (VALIDATION §2.1, ADR 0007).

One implementation shared by the validation test and by ``vega validation export``, so the
figures shown on ``/como-esta-hecho`` are exactly the ones the test checks.

PVGIS models an isolated horizontal N-S tracker with a generic c-Si module (Huld power model)
and a lumped system loss. The engine runs in that comparable configuration
(``isolated_tracker=True``, bifaciality 0, energy before inverter clipping) on PVGIS's own TMY;
PVGIS's yield is rescaled from the loss sent in the request to the registry chain. Three
comparisons decompose the gap:

1. plane-of-array irradiance ``H(i)_y`` (weather, solar geometry, tracker, transposition);
2. yield without the module thermal / low-irradiance term on both sides (PVGIS ``l_tg``
   removed, engine with ``gamma_pdc = 0``): IAM, DC losses and inverter chain;
3. full yield, where the module power model differs (TOPCon PVWatts vs c-Si Huld).
"""

from __future__ import annotations

import copy
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from vega.data.pvgis import load_pvgis_pvcalc, load_pvgis_tmy_hourly
from vega.pv.model import simulate_pv
from vega.registry.check import REPO_ROOT, Registry

PVGIS_DIR = REPO_ROOT / "data" / "weather" / "pvgis"
PVGIS_TMY_FILE = "pvgis_tmy_merida.json"
PVGIS_PVCALC_FILE = "pvgis_pvcalc_merida_tracker1.json"
DEFAULT_VALIDATION_JSON_PATH = REPO_ROOT / "apps" / "web" / "public" / "validation" / "pvgis.json"

#: Tolerance of VALIDATION §2.1 for the annual comparison against PVGIS (percent).
PVGIS_TOLERANCE_PCT = 3.0  # literal-ok: tolerance stated in docs/VALIDATION.md §2.1

_DT_H = 0.25  # literal-ok: 15-min step (h)


@dataclass(frozen=True)
class BenchmarkRow:
    """One engine-vs-PVGIS comparison."""

    key: str
    unit: str
    engine: float
    pvgis: float

    @property
    def diff_pct(self) -> float:
        return (self.engine - self.pvgis) / self.pvgis * 100.0

    @property
    def within_tolerance(self) -> bool:
        return abs(self.diff_pct) <= PVGIS_TOLERANCE_PCT


@dataclass(frozen=True)
class PvgisBenchmark:
    poa_irradiance: BenchmarkRow
    yield_without_thermal: BenchmarkRow
    yield_full: BenchmarkRow
    pvgis_version: str

    @property
    def rows(self) -> tuple[BenchmarkRow, BenchmarkRow, BenchmarkRow]:
        return (self.poa_irradiance, self.yield_without_thermal, self.yield_full)


def _registry_with(reg: Registry, key: str, value: float | str) -> Registry:
    clone = copy.deepcopy(reg)
    clone.parameters[key] = clone.parameters[key].model_copy(update={"value": value})
    return clone


def _pct(reg: Registry, key: str) -> float:
    value = reg.parameters[key].value
    if not isinstance(value, int | float) or isinstance(value, bool):
        raise TypeError(f"{key} is not numeric")
    return float(value) / 100.0


def pvgis_api_version(source_md: Path) -> str:
    """PVGIS API version from the request URLs recorded in ``SOURCE.md`` (``/api/v5_3/``)."""
    found = set(re.findall(r"/api/v(\d+)_(\d+)/", source_md.read_text(encoding="utf-8")))
    if len(found) != 1:
        raise ValueError(f"expected one PVGIS API version in {source_md}, found {sorted(found)}")
    major, minor = found.pop()
    return f"{major}.{minor}"


def run_pvgis_benchmark(registry: Registry, pvgis_dir: Path = PVGIS_DIR) -> PvgisBenchmark:
    """Runs the engine on the PVGIS TMY and compares the three annual figures."""
    weather, elevation_m = load_pvgis_tmy_hourly(pvgis_dir / PVGIS_TMY_FILE)
    calc = load_pvgis_pvcalc(pvgis_dir / PVGIS_PVCALC_FILE)
    location = calc["inputs"]["location"]
    if (
        location["latitude"] != registry.parameters["site.latitude_deg"].value
        or location["longitude"] != registry.parameters["site.longitude_deg"].value
    ):
        raise ValueError("PVGIS request location does not match site.latitude/longitude_deg")
    if calc["inputs"]["mounting_system"]["inclined_axis"]["slope"]["value"] != 0:
        raise ValueError("PVGIS request is not a horizontal single-axis tracker")
    totals = calc["outputs"]["totals"]["inclined_axis"]

    chain = (
        (1.0 - _pct(registry, "pv.dc_soiling_loss_pct"))
        * (1.0 - _pct(registry, "pv.dc_mismatch_loss_pct"))
        * (1.0 - _pct(registry, "pv.dc_wiring_loss_pct"))
        * (1.0 - _pct(registry, "pv.dc_availability_loss_pct"))
        * _pct(registry, "pv.inverter_efficiency_pct")
    )
    pvgis_loss = float(calc["inputs"]["pv_module"]["system_loss"]) / 100.0
    yield_pvgis = float(totals["E_y"]) / (1.0 - pvgis_loss) * chain
    yield_pvgis_no_tg = yield_pvgis / (1.0 + float(totals["l_tg"]) / 100.0)

    mono = _registry_with(registry, "pv.bifaciality_effective_ratio", 0.0)

    def run(reg: Registry) -> tuple[float, float]:
        res = simulate_pv(weather, reg, elevation_m=elevation_m, isolated_tracker=True)
        kwp = res.layout.installed_dc_mwp * 1000.0
        h_kwh_m2 = float(res.timeseries["poa_front_w_per_m2"].sum()) * _DT_H / 1000.0
        y = float(res.timeseries["p_pv_available_mw"].sum()) * _DT_H * 1000.0 / kwp
        return h_kwh_m2, y

    h_engine, yield_engine = run(mono)
    # PVGIS's l_tg lumps temperature and low irradiance: remove both on the engine side too.
    no_tg = _registry_with(mono, "pv.module_temp_coeff_pdc_pct_per_k", 0.0)
    no_tg = _registry_with(no_tg, "pv.low_irradiance_model_code", "none")
    _, yield_engine_no_tg = run(no_tg)

    version = pvgis_api_version(pvgis_dir / "SOURCE.md")
    return PvgisBenchmark(
        poa_irradiance=BenchmarkRow("poa_irradiance", "kWh/m²", h_engine, float(totals["H(i)_y"])),
        yield_without_thermal=BenchmarkRow(
            "yield_without_thermal", "kWh/kWp", yield_engine_no_tg, yield_pvgis_no_tg
        ),
        yield_full=BenchmarkRow("yield_full", "kWh/kWp", yield_engine, yield_pvgis),
        pvgis_version=version,
    )


def benchmark_to_json(bench: PvgisBenchmark, registry: Registry) -> dict[str, Any]:
    """Static artifact for the web (values rounded for display; the test uses the raw floats)."""
    return {
        "registry_hash": registry.registry_hash,
        "reference": f"PVGIS {bench.pvgis_version}",
        "tolerance_pct": PVGIS_TOLERANCE_PCT,
        "rows": [
            {
                "key": row.key,
                "unit": row.unit,
                "engine": round(row.engine, 1),
                "pvgis": round(row.pvgis, 1),
                "diff_pct": round(row.diff_pct, 2),
                "within_tolerance": row.within_tolerance,
            }
            for row in bench.rows
        ],
    }
