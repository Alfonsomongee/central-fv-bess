# Generated from packages/schema/event-manifest.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field


class Assumptions(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    solver: str
    system_equivalent: str
    gfm_control: str
    gfl_control: str
    limits: str


class ValidationChecks(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    gfm_converged: bool
    gfl_converged: bool
    step_halving_nadir_diff_pct: Annotated[float, Field(ge=0.0)]
    step_halving_pass: bool
    gfm_params_in_et_gfm_range: bool


class Kpis(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    contingency_trip_mw: float
    bess_initial_power_mw: float
    nominal_frequency_hz: float
    f_nadir_gfm_hz: float
    f_nadir_gfl_hz: float
    f_nadir_improvement_mhz: float
    t_nadir_gfm_s: float
    t_nadir_gfl_s: float
    rocof_gfm_hz_per_s: float
    rocof_gfl_hz_per_s: float
    p_bess_gfm_peak_mw: float
    p_bess_gfl_peak_mw: float
    p_bess_gfm_delta_mw: float
    p_bess_gfl_delta_mw: float
    v_poi_gfm_min_pu: float
    v_poi_gfl_min_pu: float


class EventManifest(BaseModel):
    """
    Metadata, provenance, validation checks and KPIs for a published RMS dynamic event run (ADR 0011, VALIDATION §2.4).
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    event_id: Annotated[str, Field(min_length=1)]
    model_scope: Annotated[str, Field(min_length=1)]
    """
    Explicit boundary statement: phasor RMS, never EMT.
    """
    fictional_plant_disclaimer: Annotated[str, Field(min_length=1)]
    engine_version: Annotated[str, Field(min_length=1)]
    andes_version: Annotated[str, Field(min_length=1)]
    registry_hash: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    gfm_model: Annotated[str, Field(min_length=1)]
    gfl_model: Annotated[str, Field(min_length=1)]
    timestep_ms: Annotated[float, Field(gt=0.0)]
    export_step_ms: Annotated[float, Field(gt=0.0)]
    window_duration_s: Annotated[float, Field(gt=0.0)]
    contingency_time_s: Annotated[float, Field(ge=0.0)]
    steps: Annotated[int, Field(ge=2)]
    illustrative_parameters: list[str]
    assumptions: Assumptions
    validation_checks: ValidationChecks
    kpis: Kpis
