"""Publish the registry as JSON for the web and the 3D asset generators (W2-5)."""

from __future__ import annotations

from typing import Any

from vega.registry.check import REPO_ROOT, Registry

DEFAULT_REGISTRY_JSON_PATH = REPO_ROOT / "apps" / "web" / "public" / "registry" / "registry.json"


def registry_to_json(reg: Registry) -> dict[str, Any]:
    """Every parameter with its provenance, so the UI can show where each value comes from."""
    params: dict[str, Any] = {}
    for key in sorted(reg.parameters):
        p = reg.parameters[key]
        params[key] = {
            "value": p.value,
            "unit": p.unit,
            "kind": p.kind.value,
            "verified": p.verified,
            "source": p.source,
            "source_url": p.source_url,
            "cites": [c.root for c in p.cites or []],
            "locator": p.locator,
            "rationale": p.rationale,
            "decided_in": p.decided_in,
        }
    return {"registry_hash": reg.registry_hash, "parameters": params}
