"""Publish the resolved plant electrical topology as JSON for the control room SLD (W3-1).

Single source of truth (ARCHITECTURE §4.2): both pandapower and the SVG single-line diagram read
from ``data/topology/plant.yaml`` resolved against ``data/registry/``.
"""

from __future__ import annotations

from typing import Any

from vega.registry.check import REPO_ROOT, Registry
from vega.topology.check import resolve_float, resolve_int, resolve_kv, resolve_str
from vega.topology.generated import PlantTopology

DEFAULT_TOPOLOGY_JSON_PATH = REPO_ROOT / "apps" / "web" / "public" / "topology" / "topology.json"


def topology_to_json(
    topology: PlantTopology,
    registry: Registry,
    topology_hash: str,
) -> dict[str, Any]:
    """Resolve every registry reference in ``plant.yaml`` for the control room single-line diagram.

    The web checks ``topology_hash`` and ``registry_hash`` against the published run manifest so the
    single-line diagram never mixes parameters or topology from another build.
    """
    eg = topology.external_grid
    return {
        "topology_hash": topology_hash,
        "registry_hash": registry.registry_hash,
        "plant_id": topology.plant_id,
        "poi_bus": topology.poi_bus,
        "frequency_hz": resolve_float(registry, topology.frequency_hz_ref),
        "s_base_mva": resolve_float(registry, topology.s_base_mva_ref),
        "external_grid": {
            "id": eg.id,
            "rds": eg.rds,
            "legacy_id": eg.legacy_id,
            "bus": eg.bus,
            "name_es": eg.name_es,
            "name_en": eg.name_en,
            "vm_pu": resolve_float(registry, eg.vm_pu_ref),
            "scr_normal": resolve_float(registry, eg.scr_normal_ref),
            "scr_weak": resolve_float(registry, eg.scr_weak_ref),
            "s_ref_mw": resolve_float(registry, eg.s_ref_mw_ref),
        },
        "buses": [
            {
                "id": bus.id,
                "rds": bus.rds,
                "legacy_id": bus.legacy_id,
                "name_es": bus.name_es,
                "name_en": bus.name_en,
                "voltage_kv": resolve_kv(registry, bus.voltage_kv_ref),
                "zone": bus.zone.value,
                "role": bus.role.value,
            }
            for bus in topology.buses
        ],
        "lines": [
            {
                "id": line.id,
                "rds": line.rds,
                "legacy_id": line.legacy_id,
                "kind": line.kind.value,
                "name_es": line.name_es,
                "name_en": line.name_en,
                "from_bus": line.from_bus,
                "to_bus": line.to_bus,
                "length_km": resolve_float(registry, line.length_km_ref),
                "max_i_ka": resolve_float(registry, line.max_i_ka_ref),
                "parallel": resolve_int(registry, line.parallel_ref) if line.parallel_ref else 1,
            }
            for line in topology.lines
        ],
        "transformers": [
            {
                "id": tr.id,
                "rds": tr.rds,
                "legacy_id": tr.legacy_id,
                "name_es": tr.name_es,
                "name_en": tr.name_en,
                "hv_bus": tr.hv_bus,
                "lv_bus": tr.lv_bus,
                "sn_mva": resolve_float(registry, tr.sn_mva_ref),
                "vn_hv_kv": resolve_kv(registry, tr.vn_hv_kv_ref),
                "vn_lv_kv": resolve_kv(registry, tr.vn_lv_kv_ref),
                "vector_group": resolve_str(registry, tr.vector_group_ref),
                "parallel": resolve_int(registry, tr.parallel_ref) if tr.parallel_ref else 1,
                "has_oltc": tr.oltc is not None,
            }
            for tr in topology.transformers
        ],
        "switches": [
            {
                "id": sw.id,
                "rds": sw.rds,
                "legacy_id": sw.legacy_id,
                "name_es": sw.name_es,
                "name_en": sw.name_en,
                "ansi_code": sw.ansi_code,
                "target_kind": sw.target_kind.value,
                "bus": sw.bus,
                "target": sw.target,
                "closed": sw.closed,
            }
            for sw in topology.switches
        ],
        "injections": [
            {
                "id": inj.id,
                "rds": inj.rds,
                "legacy_id": inj.legacy_id,
                "kind": inj.kind.value,
                "name_es": inj.name_es,
                "name_en": inj.name_en,
                "bus": inj.bus,
                "total_p_nom_mw": resolve_float(registry, inj.total_p_nom_mw_ref),
                "group_count": resolve_int(registry, inj.group_count_ref),
                "unit_s_nom_mva": resolve_float(registry, inj.unit_s_nom_mva_ref),
                "units_per_group": resolve_int(registry, inj.units_per_group_ref),
            }
            for inj in topology.injections
        ],
    }
