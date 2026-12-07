# Generated from packages/schema/topology.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from enum import StrEnum
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field


class SchemaVersion(StrEnum):
    """
    Topology schema version.
    """

    field_1 = "1"


class Zone(StrEnum):
    """
    Functional plant zone, used for grouping in the single-line diagram and analysis.
    """

    grid = "grid"
    substation_hv = "substation_hv"
    substation_mv = "substation_mv"
    collector_mv = "collector_mv"
    pv = "pv"
    bess = "bess"


class BusRole(StrEnum):
    """
    Electrical role of a bus.
    """

    poi = "poi"
    busbar = "busbar"
    collector = "collector"
    generation_lv = "generation_lv"
    storage_lv = "storage_lv"


class LineKind(StrEnum):
    overhead = "overhead"
    cable = "cable"


class TapSide(StrEnum):
    hv = "hv"
    lv = "lv"


class SwitchTargetKind(StrEnum):
    bus = "bus"
    line = "line"
    transformer = "transformer"


class InjectionKind(StrEnum):
    pv = "pv"
    bess = "bess"


class Bus(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    id: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="AssetId")]
    """
    Stable uppercase identifier of a topology node or branch (e.g. TR-30-220, BUS-POI-220).
    """
    rds: Annotated[str | None, Field(min_length=1)] = None
    """
    IEC 81346 reference designation.
    """
    legacy_id: Annotated[str | None, Field(min_length=1)] = None
    """
    Matching equipment ID from data/legacy/, if any.
    """
    name_es: Annotated[str, Field(min_length=1)]
    name_en: Annotated[str, Field(min_length=1)]
    voltage_kv_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    zone: Zone
    role: BusRole


class ExternalGrid(BaseModel):
    """
    Thevenin equivalent of the external transmission network at the POI.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    id: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="AssetId")]
    """
    Stable uppercase identifier of a topology node or branch (e.g. TR-30-220, BUS-POI-220).
    """
    rds: Annotated[str | None, Field(min_length=1)] = None
    legacy_id: Annotated[str | None, Field(min_length=1)] = None
    bus: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="AssetId")]
    """
    Stable uppercase identifier of a topology node or branch (e.g. TR-30-220, BUS-POI-220).
    """
    name_es: Annotated[str, Field(min_length=1)]
    name_en: Annotated[str, Field(min_length=1)]
    vm_pu_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    scr_normal_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    scr_weak_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    x_over_r_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    s_ref_mw_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """


class Line(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    id: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="AssetId")]
    """
    Stable uppercase identifier of a topology node or branch (e.g. TR-30-220, BUS-POI-220).
    """
    rds: Annotated[str | None, Field(min_length=1)] = None
    legacy_id: Annotated[str | None, Field(min_length=1)] = None
    kind: LineKind
    name_es: Annotated[str, Field(min_length=1)]
    name_en: Annotated[str, Field(min_length=1)]
    from_bus: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="AssetId")]
    """
    Stable uppercase identifier of a topology node or branch (e.g. TR-30-220, BUS-POI-220).
    """
    to_bus: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="AssetId")]
    """
    Stable uppercase identifier of a topology node or branch (e.g. TR-30-220, BUS-POI-220).
    """
    length_km_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    r_ohm_per_km_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    x_ohm_per_km_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    c_nf_per_km_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    max_i_ka_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    parallel_ref: Annotated[str | None, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$")] = (
        None
    )
    """
    Optional registry key for number of identical parallel circuits (defaults to 1 when null).
    """


class OltcSpec(BaseModel):
    """
    On-load tap changer specification referencing registry keys.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    tap_side: TapSide
    tap_step_pct_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    tap_min_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    tap_max_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    tap_neutral_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """


class Transformer(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    id: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="AssetId")]
    """
    Stable uppercase identifier of a topology node or branch (e.g. TR-30-220, BUS-POI-220).
    """
    rds: Annotated[str | None, Field(min_length=1)] = None
    legacy_id: Annotated[str | None, Field(min_length=1)] = None
    name_es: Annotated[str, Field(min_length=1)]
    name_en: Annotated[str, Field(min_length=1)]
    hv_bus: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="AssetId")]
    """
    Stable uppercase identifier of a topology node or branch (e.g. TR-30-220, BUS-POI-220).
    """
    lv_bus: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="AssetId")]
    """
    Stable uppercase identifier of a topology node or branch (e.g. TR-30-220, BUS-POI-220).
    """
    sn_mva_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    vn_hv_kv_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    vn_lv_kv_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    vk_pct_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    vkr_pct_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    pfe_kw_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    i0_pct_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    vector_group_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    parallel_ref: Annotated[str | None, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$")] = (
        None
    )
    """
    Optional registry key for number of identical transformer units in parallel (defaults to 1 when null).
    """
    oltc: OltcSpec | None = None


class Switch(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    id: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="AssetId")]
    """
    Stable uppercase identifier of a topology node or branch (e.g. TR-30-220, BUS-POI-220).
    """
    rds: Annotated[str | None, Field(min_length=1)] = None
    legacy_id: Annotated[str | None, Field(min_length=1)] = None
    name_es: Annotated[str, Field(min_length=1)]
    name_en: Annotated[str, Field(min_length=1)]
    ansi_code: Annotated[str, Field(min_length=1)]
    """
    ANSI device number (e.g. 52 for AC circuit breaker).
    """
    target_kind: SwitchTargetKind
    bus: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="AssetId")]
    """
    Stable uppercase identifier of a topology node or branch (e.g. TR-30-220, BUS-POI-220).
    """
    target: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="AssetId")]
    """
    Stable uppercase identifier of a topology node or branch (e.g. TR-30-220, BUS-POI-220).
    """
    closed: bool


class Injection(BaseModel):
    """
    Aggregated PV or BESS converter injection point coupled to a low-voltage bus.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    id: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="AssetId")]
    """
    Stable uppercase identifier of a topology node or branch (e.g. TR-30-220, BUS-POI-220).
    """
    rds: Annotated[str | None, Field(min_length=1)] = None
    legacy_id: Annotated[str | None, Field(min_length=1)] = None
    kind: InjectionKind
    name_es: Annotated[str, Field(min_length=1)]
    name_en: Annotated[str, Field(min_length=1)]
    bus: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="AssetId")]
    """
    Stable uppercase identifier of a topology node or branch (e.g. TR-30-220, BUS-POI-220).
    """
    total_p_nom_mw_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    group_count_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    unit_s_nom_mva_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    units_per_group_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """


class PlantTopology(BaseModel):
    """
    Single source of truth for the electrical topology of the plant (data/topology/plant.yaml). Used to build the pandapower steady-state/short-circuit network, the control-room SVG single-line diagram and the future ANDES dynamic network. Every electrical parameter is referenced by key in data/registry/.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    schema_version: SchemaVersion
    """
    Topology schema version.
    """
    plant_id: Annotated[str, Field(min_length=1)]
    """
    Stable identifier of the plant.
    """
    frequency_hz_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    s_base_mva_ref: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """
    poi_bus: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="AssetId")]
    """
    Stable uppercase identifier of a topology node or branch (e.g. TR-30-220, BUS-POI-220).
    """
    buses: Annotated[list[Bus], Field(min_length=1)]
    external_grid: ExternalGrid
    lines: list[Line]
    transformers: list[Transformer]
    switches: list[Switch]
    injections: list[Injection]
