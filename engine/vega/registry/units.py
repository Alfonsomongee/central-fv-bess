"""Unit suffixes of registry keys (CLAUDE.md: units in the name).

The last ``_<suffix>`` of a key fixes its unit exactly: ``bess.container_power_mw`` must be in MW,
never in kW. Longer suffixes are matched first (``_eur_per_mwh`` before ``_mwh``).
"""

from typing import Final

DIMENSIONLESS: Final = "1"

SUFFIX_UNITS: Final[dict[str, str]] = {
    # Power, energy, voltage, frequency (sector units)
    "mw": "MW",
    "mwh": "MWh",
    "mwp": "MWp",
    "mvar": "Mvar",
    "mva": "MVA",
    "kva": "kVA",
    "kw": "kW",
    "kwh": "kWh",
    "wp": "Wp",
    "w": "W",
    "kv": "kV",
    "v": "V",
    "ka": "kA",
    "a": "A",
    "hz": "Hz",
    "hz_per_s": "Hz/s",
    "mw_per_min": "MW/min",
    "pct_per_min": "%/min",
    # Per unit, ratios and percentages
    "pu": "pu",
    "pct": "%",
    "ratio": DIMENSIONLESS,
    "count": DIMENSIONLESS,
    # Time, temperature, geometry, mass
    "s": "s",
    "ms": "ms",
    "min": "min",
    "h": "h",
    "c": "°C",
    "pct_per_k": "%/K",
    "w_per_m2_k": "W/(m²*K)",
    "w_per_m2_k_per_ms": "W/(m²*K*(m/s))",
    "deg": "°",
    "m": "m",
    "km": "km",
    "m2": "m²",
    "kg": "kg",
    "t": "t",
    # Line/cable electrical parameters (per unit length)
    "ohm_per_km": "Ω/km",
    "nf_per_km": "nF/km",
    # Market
    "eur_per_mwh": "€/MWh",
    "eur_per_mvarh": "€/Mvarh",
    "eur_per_mw_day": "€/MW/day",
    "eur_per_mw": "€/MW",
    # Non-numeric values (e.g. chemistry "LFP", coordinates reference names)
    "name": DIMENSIONLESS,
    "code": DIMENSIONLESS,
    "flag": DIMENSIONLESS,
}

_BY_LENGTH: Final = sorted(SUFFIX_UNITS, key=lambda s: s.count("_"), reverse=True)


def expected_unit(key: str) -> str | None:
    """Unit implied by the key's suffix, or None if the suffix is unknown."""
    leaf = key.rsplit(".", 1)[-1]
    for suffix in _BY_LENGTH:
        if leaf == suffix or leaf.endswith("_" + suffix):
            return SUFFIX_UNITS[suffix]
    return None
