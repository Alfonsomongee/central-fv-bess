"""Purely visual constants of the Blender assets: not claims about the plant.

Dimensions that mean something come from the registry through `inputs.ts` (see `dimensions.json`).
What is here only makes the models read as real objects (sheet thickness, bolt sizes, colours,
dust) and never reaches the user as a figure.
"""

from __future__ import annotations

# Vertex positions are rounded to 1/2048 m (0.5 mm): invisible, and it compresses far better.
POSITION_GRID = 2048

# Linear colour that dust pulls surfaces towards: dry ochre soil of the site.
DUST = (0.80, 0.66, 0.47)


def _linear(hex_color: str) -> list[float]:
    out = []
    for i in (1, 3, 5):
        c = int(hex_color[i : i + 2], 16) / 255
        out.append(round(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4, 5))
    return out


# Material contract with the web: the names are fixed, the web may replace the response.
# Colours follow `sceneMaterial` of @vega/ui-tokens where the token exists. `dirt` scales the dust.
MATERIALS: dict[str, dict] = {
    "module-glass": {"color": "#232E3B", "metallic": 0.05, "roughness": 0.14, "dirt": 0.25},
    "module-back": {"color": "#D9DBDC", "metallic": 0.0, "roughness": 0.55, "dirt": 0.5},
    "module-frame": {"color": "#B6B9BC", "metallic": 0.85, "roughness": 0.35, "dirt": 0.4},
    "galvanised-steel": {"color": "#BDC0C2", "metallic": 0.82, "roughness": 0.42, "dirt": 0.7},
    "painted-steel": {"color": "#ECEBE9", "metallic": 0.0, "roughness": 0.5, "dirt": 0.8},
    "painted-dark": {"color": "#797D82", "metallic": 0.0, "roughness": 0.5, "dirt": 0.8},
    "dark-metal": {"color": "#44484B", "metallic": 0.4, "roughness": 0.5, "dirt": 0.7},
    "concrete": {"color": "#B9B7B4", "metallic": 0.0, "roughness": 0.92, "dirt": 1.0},
    "porcelain": {"color": "#7E665A", "metallic": 0.0, "roughness": 0.22, "dirt": 0.4},
    "copper": {"color": "#9B7F6A", "metallic": 0.92, "roughness": 0.35, "dirt": 0.3},
    "rubber": {"color": "#1E1F21", "metallic": 0.0, "roughness": 0.7, "dirt": 0.6},
    "window-glass": {"color": "#20292E", "metallic": 0.0, "roughness": 0.08, "dirt": 0.2},
    "lamp": {"color": "#F4F1E6", "metallic": 0.0, "roughness": 0.4, "dirt": 0.0, "emissive": "#FFF1DC"},
    "pilot-green": {"color": "#2F8F57", "metallic": 0.0, "roughness": 0.35, "dirt": 0.0, "emissive": "#2F8F57"},
    "pilot-amber": {"color": "#C58A24", "metallic": 0.0, "roughness": 0.35, "dirt": 0.0, "emissive": "#C58A24"},
    "label": {"color": "#FFFFFF", "metallic": 0.0, "roughness": 0.45, "dirt": 0.3},
}


def gltf_material(name: str) -> dict:
    m = MATERIALS[name]
    out: dict = {
        "name": name,
        "pbrMetallicRoughness": {
            "baseColorFactor": [*_linear(m["color"]), 1.0],
            "metallicFactor": m["metallic"],
            "roughnessFactor": m["roughness"],
        },
    }
    if "emissive" in m:
        out["emissiveFactor"] = _linear(m["emissive"])
    return out
