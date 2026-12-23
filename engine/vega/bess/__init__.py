"""BESS electro-thermal and multi-year LFP degradation model (T9, ADR 0023)."""

from vega.bess.degradation import (
    LfpDegradationParams,
    YearlyDegradationPoint,
    degradation_to_dicts,
    graphite_anode_potential_v,
    simulate_degradation_multiyear,
)
from vega.bess.model import (
    BessModel,
    BessState,
    BessStepResult,
    BessTrajectory,
    equivalent_full_cycles,
)

__all__ = [
    "BessModel",
    "BessState",
    "BessStepResult",
    "BessTrajectory",
    "LfpDegradationParams",
    "YearlyDegradationPoint",
    "degradation_to_dicts",
    "equivalent_full_cycles",
    "graphite_anode_potential_v",
    "simulate_degradation_multiyear",
]
