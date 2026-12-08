"""Publish the equipment catalogue as JSON for the equipment sheet of the web (W2-8)."""

from __future__ import annotations

from typing import Any

from vega.assets.generated import EquipmentCatalogue
from vega.registry.check import REPO_ROOT

DEFAULT_EQUIPMENT_JSON_PATH = REPO_ROOT / "apps" / "web" / "public" / "equipment" / "equipment.json"


def equipment_to_json(
    catalogue: EquipmentCatalogue, equipment_hash: str, registry_hash: str
) -> dict[str, Any]:
    """The catalogue as validated by `vega assets check`, with the hashes it was checked against.

    The web requires `registry_hash` to match registry.json, so a sheet never pairs spec_refs with
    values from another registry.
    """
    return {
        "equipment_hash": equipment_hash,
        "registry_hash": registry_hash,
        "plant_id": catalogue.plant_id,
        "equipment": [e.model_dump(mode="json") for e in catalogue.equipment],
    }
