"""Load and cross-validate data/topology/plant.yaml against data/registry/."""

from __future__ import annotations

import hashlib
import math
from dataclasses import dataclass, field
from pathlib import Path

import pint
import yaml
from pydantic import ValidationError

from vega.registry.check import (
    DEFAULT_ADR_DIR,
    DEFAULT_REGISTRY_DIR,
    REPO_ROOT,
    Registry,
    load_registry,
    load_yaml_unique,
)
from vega.registry.units import DIMENSIONLESS
from vega.topology.generated import InjectionKind, PlantTopology, SwitchTargetKind

DEFAULT_TOPOLOGY_PATH = REPO_ROOT / "data" / "topology" / "plant.yaml"

_UREG = pint.UnitRegistry()
_UREG.define("pu = [] = per_unit")
_UREG.define("euro = [currency] = € = EUR")


def _pint_unit(unit: str) -> str:
    return (
        unit.replace("°C", "degC")
        .replace("°", "degree")
        .replace("%", "percent")
        .replace("m²", "m**2")
        .replace("Mvar", "MVA")
        .replace("Wp", "W")
    )


def resolve_float(registry: Registry, key: str) -> float:
    """Return a numeric registry parameter as float."""
    param = registry.parameters[key]
    if not isinstance(param.value, int | float) or isinstance(param.value, bool):
        raise TypeError(f"Registry key {key!r} is not numeric: {param.value!r}")
    return float(param.value)


def resolve_int(registry: Registry, key: str) -> int:
    """Return an integer-valued registry parameter as int."""
    val = resolve_float(registry, key)
    if not math.isfinite(val) or not val.is_integer():
        raise ValueError(f"Registry key {key!r} must be an integer, got {val}")
    return int(val)


def resolve_str(registry: Registry, key: str) -> str:
    """Return a string-valued registry parameter as str."""
    param = registry.parameters[key]
    if not isinstance(param.value, str):
        raise TypeError(f"Registry key {key!r} is not a string: {param.value!r}")
    return param.value


def resolve_kv(registry: Registry, key: str) -> float:
    """Resolve a voltage registry parameter (kV or V) into kV using pint."""
    param = registry.parameters[key]
    val = resolve_float(registry, key)
    qty = _UREG.Quantity(val, _pint_unit(param.unit))
    return float(qty.to("kV").magnitude)


@dataclass(frozen=True)
class TopologyIssue:
    location: str
    message: str

    def __str__(self) -> str:
        return f"{self.location}: {self.message}"


@dataclass
class TopologyResult:
    topology: PlantTopology | None = None
    issues: list[TopologyIssue] = field(default_factory=list)
    topology_hash: str = ""

    @property
    def ok(self) -> bool:
        return not self.issues and self.topology is not None


def _file_hash(path: Path) -> str:
    return hashlib.sha256(path.read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def _check_ref(
    issues: list[TopologyIssue],
    registry: Registry,
    location: str,
    key: str,
    *,
    allowed_units: set[str],
    expect_str: bool = False,
    expect_int: bool = False,
    positive: bool = False,
) -> float | str | None:
    if key not in registry.parameters:
        issues.append(TopologyIssue(location, f"registry key {key!r} does not exist"))
        return None
    param = registry.parameters[key]
    if param.unit not in allowed_units:
        allowed = ", ".join(sorted(allowed_units))
        issues.append(
            TopologyIssue(
                location,
                f"registry key {key!r} has unit {param.unit!r}, expected unit in {{{allowed}}}",
            )
        )
        return None
    if expect_str:
        if not isinstance(param.value, str):
            issues.append(TopologyIssue(location, f"registry key {key!r} must be a string"))
            return None
        return param.value
    if not isinstance(param.value, int | float) or isinstance(param.value, bool):
        issues.append(TopologyIssue(location, f"registry key {key!r} must be numeric"))
        return None
    num = float(param.value)
    if expect_int and not num.is_integer():
        issues.append(TopologyIssue(location, f"registry key {key!r} must be an integer"))
        return None
    if positive and num <= 0.0:
        issues.append(TopologyIssue(location, f"registry key {key!r} must be > 0"))
        return None
    return num


def _check_unique_ids(issues: list[TopologyIssue], topo: PlantTopology) -> None:
    seen: dict[str, str] = {}
    entries: list[tuple[str, str]] = [
        *((b.id, "buses") for b in topo.buses),
        (topo.external_grid.id, "external_grid"),
        *((ln.id, "lines") for ln in topo.lines),
        *((tr.id, "transformers") for tr in topo.transformers),
        *((sw.id, "switches") for sw in topo.switches),
        *((inj.id, "injections") for inj in topo.injections),
    ]
    for item_id, section in entries:
        if item_id in seen:
            issues.append(
                TopologyIssue(
                    f"{section}.{item_id}",
                    f"duplicate id {item_id!r} (already defined in {seen[item_id]})",
                )
            )
        else:
            seen[item_id] = section


def _validate_cross_references(
    topo: PlantTopology, registry: Registry, issues: list[TopologyIssue]
) -> None:
    _check_unique_ids(issues, topo)

    _check_ref(
        issues,
        registry,
        "frequency_hz_ref",
        topo.frequency_hz_ref,
        allowed_units={"Hz"},
        positive=True,
    )
    _check_ref(
        issues,
        registry,
        "s_base_mva_ref",
        topo.s_base_mva_ref,
        allowed_units={"MVA"},
        positive=True,
    )

    bus_kv: dict[str, float] = {}
    for bus in topo.buses:
        loc = f"buses.{bus.id}"
        val = _check_ref(
            issues,
            registry,
            f"{loc}.voltage_kv_ref",
            bus.voltage_kv_ref,
            allowed_units={"kV", "V"},
            positive=True,
        )
        if isinstance(val, float):
            bus_kv[bus.id] = resolve_kv(registry, bus.voltage_kv_ref)

    bus_ids = {b.id for b in topo.buses}
    if topo.poi_bus not in bus_ids:
        issues.append(TopologyIssue("poi_bus", f"unknown bus {topo.poi_bus!r}"))

    eg = topo.external_grid
    eg_loc = f"external_grid.{eg.id}"
    if eg.bus not in bus_ids:
        issues.append(TopologyIssue(f"{eg_loc}.bus", f"unknown bus {eg.bus!r}"))
    _check_ref(
        issues, registry, f"{eg_loc}.vm_pu_ref", eg.vm_pu_ref, allowed_units={"pu"}, positive=True
    )
    _check_ref(
        issues,
        registry,
        f"{eg_loc}.scr_normal_ref",
        eg.scr_normal_ref,
        allowed_units={DIMENSIONLESS},
        positive=True,
    )
    _check_ref(
        issues,
        registry,
        f"{eg_loc}.scr_weak_ref",
        eg.scr_weak_ref,
        allowed_units={DIMENSIONLESS},
        positive=True,
    )
    _check_ref(
        issues,
        registry,
        f"{eg_loc}.x_over_r_ref",
        eg.x_over_r_ref,
        allowed_units={DIMENSIONLESS},
        positive=True,
    )
    _check_ref(
        issues,
        registry,
        f"{eg_loc}.s_ref_mw_ref",
        eg.s_ref_mw_ref,
        allowed_units={"MW", "MVA"},
        positive=True,
    )

    line_endpoints: dict[str, tuple[str, str]] = {}
    for line in topo.lines:
        loc = f"lines.{line.id}"
        line_endpoints[line.id] = (line.from_bus, line.to_bus)
        for field_name, target_bus in (("from_bus", line.from_bus), ("to_bus", line.to_bus)):
            if target_bus not in bus_ids:
                issues.append(TopologyIssue(f"{loc}.{field_name}", f"unknown bus {target_bus!r}"))
        if line.from_bus == line.to_bus:
            issues.append(TopologyIssue(loc, "from_bus and to_bus must be distinct"))
        elif (
            line.from_bus in bus_kv
            and line.to_bus in bus_kv
            and not math.isclose(bus_kv[line.from_bus], bus_kv[line.to_bus], rel_tol=1e-6)
        ):
            issues.append(
                TopologyIssue(
                    loc,
                    f"bus voltage mismatch: {line.from_bus} ({bus_kv[line.from_bus]} kV) "
                    f"!= {line.to_bus} ({bus_kv[line.to_bus]} kV)",
                )
            )
        _check_ref(
            issues,
            registry,
            f"{loc}.length_km_ref",
            line.length_km_ref,
            allowed_units={"km"},
            positive=True,
        )
        _check_ref(
            issues,
            registry,
            f"{loc}.r_ohm_per_km_ref",
            line.r_ohm_per_km_ref,
            allowed_units={"Ω/km"},
            positive=True,
        )
        _check_ref(
            issues,
            registry,
            f"{loc}.x_ohm_per_km_ref",
            line.x_ohm_per_km_ref,
            allowed_units={"Ω/km"},
            positive=True,
        )
        _check_ref(
            issues,
            registry,
            f"{loc}.c_nf_per_km_ref",
            line.c_nf_per_km_ref,
            allowed_units={"nF/km"},
        )
        _check_ref(
            issues,
            registry,
            f"{loc}.max_i_ka_ref",
            line.max_i_ka_ref,
            allowed_units={"kA"},
            positive=True,
        )
        if line.parallel_ref is not None:
            _check_ref(
                issues,
                registry,
                f"{loc}.parallel_ref",
                line.parallel_ref,
                allowed_units={DIMENSIONLESS},
                expect_int=True,
                positive=True,
            )

    trafo_endpoints: dict[str, tuple[str, str]] = {}
    for tr in topo.transformers:
        loc = f"transformers.{tr.id}"
        trafo_endpoints[tr.id] = (tr.hv_bus, tr.lv_bus)
        for field_name, target_bus in (("hv_bus", tr.hv_bus), ("lv_bus", tr.lv_bus)):
            if target_bus not in bus_ids:
                issues.append(TopologyIssue(f"{loc}.{field_name}", f"unknown bus {target_bus!r}"))
        if tr.hv_bus == tr.lv_bus:
            issues.append(TopologyIssue(loc, "hv_bus and lv_bus must be distinct"))

        sn = _check_ref(
            issues,
            registry,
            f"{loc}.sn_mva_ref",
            tr.sn_mva_ref,
            allowed_units={"MVA"},
            positive=True,
        )
        hv_raw = _check_ref(
            issues,
            registry,
            f"{loc}.vn_hv_kv_ref",
            tr.vn_hv_kv_ref,
            allowed_units={"kV", "V"},
            positive=True,
        )
        lv_raw = _check_ref(
            issues,
            registry,
            f"{loc}.vn_lv_kv_ref",
            tr.vn_lv_kv_ref,
            allowed_units={"kV", "V"},
            positive=True,
        )
        if isinstance(hv_raw, float) and isinstance(lv_raw, float):
            vn_hv = resolve_kv(registry, tr.vn_hv_kv_ref)
            vn_lv = resolve_kv(registry, tr.vn_lv_kv_ref)
            if vn_hv <= vn_lv:
                issues.append(
                    TopologyIssue(loc, f"vn_hv ({vn_hv} kV) must be > vn_lv ({vn_lv} kV)")
                )
            if tr.hv_bus in bus_kv and not math.isclose(vn_hv, bus_kv[tr.hv_bus], rel_tol=1e-6):
                hv_bus_kv = bus_kv[tr.hv_bus]
                issues.append(
                    TopologyIssue(
                        loc,
                        f"vn_hv ({vn_hv} kV) does not match hv_bus {tr.hv_bus} ({hv_bus_kv} kV)",
                    )
                )
            if tr.lv_bus in bus_kv and not math.isclose(vn_lv, bus_kv[tr.lv_bus], rel_tol=1e-6):
                lv_bus_kv = bus_kv[tr.lv_bus]
                issues.append(
                    TopologyIssue(
                        loc,
                        f"vn_lv ({vn_lv} kV) does not match lv_bus {tr.lv_bus} ({lv_bus_kv} kV)",
                    )
                )

        vk = _check_ref(
            issues, registry, f"{loc}.vk_pct_ref", tr.vk_pct_ref, allowed_units={"%"}, positive=True
        )
        vkr = _check_ref(
            issues,
            registry,
            f"{loc}.vkr_pct_ref",
            tr.vkr_pct_ref,
            allowed_units={"%"},
            positive=True,
        )
        pfe = _check_ref(issues, registry, f"{loc}.pfe_kw_ref", tr.pfe_kw_ref, allowed_units={"kW"})
        i0 = _check_ref(issues, registry, f"{loc}.i0_pct_ref", tr.i0_pct_ref, allowed_units={"%"})
        _check_ref(
            issues,
            registry,
            f"{loc}.vector_group_ref",
            tr.vector_group_ref,
            allowed_units={DIMENSIONLESS},
            expect_str=True,
        )
        if isinstance(vk, float) and isinstance(vkr, float) and vkr >= vk:
            issues.append(TopologyIssue(loc, f"vkr_pct ({vkr}) must be < vk_pct ({vk})"))
        if isinstance(sn, float) and isinstance(pfe, float) and isinstance(i0, float):
            pfe_pct = (pfe / (sn * 1000.0)) * 100.0
            if pfe_pct > i0:
                issues.append(
                    TopologyIssue(loc, f"no-load loss ({pfe_pct:.4f} %) exceeds i0_pct ({i0} %)")
                )
        if tr.parallel_ref is not None:
            _check_ref(
                issues,
                registry,
                f"{loc}.parallel_ref",
                tr.parallel_ref,
                allowed_units={DIMENSIONLESS},
                expect_int=True,
                positive=True,
            )
        if tr.oltc is not None:
            oltc_loc = f"{loc}.oltc"
            _check_ref(
                issues,
                registry,
                f"{oltc_loc}.tap_step_pct_ref",
                tr.oltc.tap_step_pct_ref,
                allowed_units={"%"},
                positive=True,
            )
            t_min = _check_ref(
                issues,
                registry,
                f"{oltc_loc}.tap_min_ref",
                tr.oltc.tap_min_ref,
                allowed_units={DIMENSIONLESS},
                expect_int=True,
            )
            t_max = _check_ref(
                issues,
                registry,
                f"{oltc_loc}.tap_max_ref",
                tr.oltc.tap_max_ref,
                allowed_units={DIMENSIONLESS},
                expect_int=True,
            )
            t_neu = _check_ref(
                issues,
                registry,
                f"{oltc_loc}.tap_neutral_ref",
                tr.oltc.tap_neutral_ref,
                allowed_units={DIMENSIONLESS},
                expect_int=True,
            )
            if (
                isinstance(t_min, float)
                and isinstance(t_max, float)
                and isinstance(t_neu, float)
                and not (t_min <= t_neu <= t_max)
            ):
                issues.append(
                    TopologyIssue(
                        oltc_loc,
                        f"tap_neutral ({t_neu}) must lie within [{t_min}, {t_max}]",
                    )
                )

    for sw in topo.switches:
        loc = f"switches.{sw.id}"
        if sw.bus not in bus_ids:
            issues.append(TopologyIssue(f"{loc}.bus", f"unknown bus {sw.bus!r}"))
            continue
        if sw.target_kind == SwitchTargetKind.bus:
            if sw.target not in bus_ids:
                issues.append(TopologyIssue(f"{loc}.target", f"unknown bus {sw.target!r}"))
            elif sw.target == sw.bus:
                issues.append(TopologyIssue(loc, "bus switch cannot connect a bus to itself"))
            elif (
                sw.bus in bus_kv
                and sw.target in bus_kv
                and not math.isclose(bus_kv[sw.bus], bus_kv[sw.target], rel_tol=1e-6)
            ):
                issues.append(
                    TopologyIssue(
                        loc,
                        f"bus switch voltage mismatch: {sw.bus} ({bus_kv[sw.bus]} kV) "
                        f"!= {sw.target} ({bus_kv[sw.target]} kV)",
                    )
                )
        elif sw.target_kind == SwitchTargetKind.line:
            if sw.target not in line_endpoints:
                issues.append(TopologyIssue(f"{loc}.target", f"unknown line {sw.target!r}"))
            elif sw.bus not in line_endpoints[sw.target]:
                issues.append(
                    TopologyIssue(loc, f"bus {sw.bus!r} is not connected to line {sw.target!r}")
                )
        elif sw.target_kind == SwitchTargetKind.transformer:
            if sw.target not in trafo_endpoints:
                issues.append(TopologyIssue(f"{loc}.target", f"unknown transformer {sw.target!r}"))
            elif sw.bus not in trafo_endpoints[sw.target]:
                issues.append(
                    TopologyIssue(
                        loc, f"bus {sw.bus!r} is not connected to transformer {sw.target!r}"
                    )
                )

    kind_counts: dict[InjectionKind, int] = {InjectionKind.pv: 0, InjectionKind.bess: 0}
    for inj in topo.injections:
        kind_counts[inj.kind] += 1

    for inj in topo.injections:
        loc = f"injections.{inj.id}"
        if inj.bus not in bus_ids:
            issues.append(TopologyIssue(f"{loc}.bus", f"unknown bus {inj.bus!r}"))
        _check_ref(
            issues,
            registry,
            f"{loc}.total_p_nom_mw_ref",
            inj.total_p_nom_mw_ref,
            allowed_units={"MW"},
            positive=True,
        )
        grp_cnt = _check_ref(
            issues,
            registry,
            f"{loc}.group_count_ref",
            inj.group_count_ref,
            allowed_units={DIMENSIONLESS},
            expect_int=True,
            positive=True,
        )
        if isinstance(grp_cnt, float) and int(grp_cnt) != kind_counts[inj.kind]:
            issues.append(
                TopologyIssue(
                    loc,
                    f"group_count_ref ({int(grp_cnt)}) does not match number of {inj.kind.value} "
                    f"injections in topology ({kind_counts[inj.kind]})",
                )
            )
        _check_ref(
            issues,
            registry,
            f"{loc}.unit_s_nom_mva_ref",
            inj.unit_s_nom_mva_ref,
            allowed_units={"MVA"},
            positive=True,
        )
        _check_ref(
            issues,
            registry,
            f"{loc}.units_per_group_ref",
            inj.units_per_group_ref,
            allowed_units={DIMENSIONLESS},
            expect_int=True,
            positive=True,
        )


def load_topology(
    path: Path = DEFAULT_TOPOLOGY_PATH,
    registry: Registry | None = None,
    *,
    registry_dir: Path = DEFAULT_REGISTRY_DIR,
    adr_dir: Path = DEFAULT_ADR_DIR,
) -> TopologyResult:
    """Load and validate plant.yaml against the JSON Schema and the parameter registry."""
    result = TopologyResult()
    if not path.is_file():
        result.issues.append(TopologyIssue(str(path), "topology file does not exist"))
        return result

    result.topology_hash = _file_hash(path)
    try:
        raw = load_yaml_unique(path.read_text(encoding="utf-8"))
    except yaml.YAMLError as exc:
        result.issues.append(TopologyIssue(path.name, f"invalid YAML: {exc}"))
        return result

    try:
        topo = PlantTopology.model_validate(raw)
    except ValidationError as exc:
        for err in exc.errors():
            loc = ".".join(str(x) for x in err["loc"]) or "(root)"
            result.issues.append(TopologyIssue(loc, err["msg"]))
        return result

    reg = registry if registry is not None else load_registry(registry_dir, adr_dir)
    if not reg.ok:
        for reg_issue in reg.issues:
            result.issues.append(TopologyIssue("registry", str(reg_issue)))
        return result

    _validate_cross_references(topo, reg, result.issues)
    if not result.issues:
        result.topology = topo
    return result
