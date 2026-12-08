# Generated from packages/schema/equipment.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from enum import StrEnum
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, RootModel


class SchemaVersion(StrEnum):
    """
    Equipment schema version.
    """

    field_1 = "1"


class EquipmentId(RootModel[str]):
    root: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="EquipmentId")]
    """
    Stable uppercase identifier, used in the URL (?eq=) and in signal names.
    """


class RegistryKey(RootModel[str]):
    root: Annotated[
        str, Field(pattern="^[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+$", title="RegistryKey")
    ]
    """
    Dotted lower snake case key defined in data/registry/*.yaml.
    """


class TopologyId(RootModel[str]):
    root: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="TopologyId")]
    """
    id of a bus, line, transformer, switch, injection or the external grid in data/topology/plant.yaml.
    """


class Category(StrEnum):
    """
    Plant area the equipment belongs to; groups the scene and the sheet.
    """

    grid = "grid"
    substation_hv = "substation_hv"
    substation_mv = "substation_mv"
    collector_mv = "collector_mv"
    pv = "pv"
    bess = "bess"
    control = "control"
    site = "site"


class VoltageLevel(StrEnum):
    """
    Voltage level that colours the equipment in the electrical layer (DESIGN §2.2, ADR 0009). For equipment that spans several levels, the highest one it connects to.
    """

    dc_1500v = "dc_1500v"
    lv_ac = "lv_ac"
    mv_30kv = "mv_30kv"
    hv_220kv = "hv_220kv"
    control = "control"


class Equipment(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    id: Annotated[str, Field(pattern="^[A-Z0-9][A-Z0-9_-]*$", title="EquipmentId")]
    """
    Stable uppercase identifier, used in the URL (?eq=) and in signal names.
    """
    legacy_id: Annotated[str | None, Field(min_length=1)] = None
    """
    Matching equipment ID in data/legacy/equipment.json, if any.
    """
    rds: Annotated[str, Field(pattern="^=[A-Z0-9]+(\\.[A-Z0-9]+)*$")]
    """
    IEC 81346 reference designation (function aspect, '=').
    """
    category: Category
    parent: EquipmentId | None = None
    """
    id of the containing equipment; null for top-level areas.
    """
    name_es: Annotated[str, Field(min_length=1)]
    name_en: Annotated[str, Field(min_length=1)]
    role_es: Annotated[str, Field(min_length=1)]
    """
    One sentence on what the equipment does. No figures: they come from spec_refs.
    """
    role_en: Annotated[str, Field(min_length=1)]
    """
    English version of role_es. No figures.
    """
    voltage_level: VoltageLevel | None = None
    spec_refs: Annotated[list[RegistryKey] | None, Field(validate_default=True)] = []
    """
    Registry keys shown on the equipment sheet, in display order.
    """
    topology_refs: Annotated[list[TopologyId] | None, Field(validate_default=True)] = []
    """
    Topology elements that model this equipment in the network (an aggregate may model several pieces of equipment).
    """
    model3d: Annotated[str | None, Field(min_length=1)] = None
    """
    Name of the glTF node that draws the equipment; null until its asset exists (W2-5).
    """
    camera_preset: Annotated[str | None, Field(pattern="^[a-z][a-z0-9-]*$")] = None
    """
    Name of the camera preset that frames the equipment; null until presets exist (W2-6).
    """


class EquipmentCatalogue(BaseModel):
    """
    Selectable equipment of the plant (data/assets/equipment.yaml): what the scene highlights, what the equipment sheet shows and how it links to the registry and the topology (ARCHITECTURE §4.2). Holds no numbers: every figure on the sheet comes from spec_refs.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    schema_version: SchemaVersion
    """
    Equipment schema version.
    """
    plant_id: Annotated[str, Field(min_length=1)]
    """
    Must match plant_id in data/topology/plant.yaml.
    """
    equipment: Annotated[list[Equipment], Field(min_length=1)]
