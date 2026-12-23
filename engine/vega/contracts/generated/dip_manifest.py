# Generated from packages/schema/dip-manifest.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from enum import StrEnum
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, RootModel


class Case(StrEnum):
    voltage_dip = "voltage-dip"


class NotModelledItem(RootModel[str]):
    root: Annotated[str, Field(min_length=1)]


class Fault(BaseModel):
    """
    Three-phase balanced fault.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    time_s: Annotated[float, Field(ge=0.0)]
    clear_s: Annotated[float, Field(ge=0.0)]
    reactance_pu: Annotated[float, Field(ge=0.0)]
    """
    Illustrative.
    """


class IllustrativeParameter(RootModel[str]):
    root: Annotated[str, Field(min_length=1)]


class ValidationChecks(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    converged: bool
    step_halving_pass: bool
    step_halving_iq_diff_pct: float
    settled_inside_band: bool
    response_time_within_limit: bool
    current_within_limit: bool
    inside_ride_through_profile: bool
    active_power_recovery_within_limit: bool


class Kpis(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    p_before_mw: float
    """
    Active power before the fault, positive towards the grid.
    """
    v_poi_residual_pu: Annotated[float, Field(ge=0.0)]
    """
    Highest voltage at the point of connection while the fault lasts.
    """
    iq_during_fault_mean_pu: float
    """
    Mean reactive current of the battery once settled and until the fault clears; positive when it raises the voltage.
    """
    iq_response_time_ms: Annotated[float | None, Field(ge=0.0)]
    """
    Time to reach the required share of the reactive current; null if it is not reached.
    """
    iq_settled_window_ms: Annotated[float, Field(ge=0.0)]
    """
    Length of that settled window.
    """
    iq_to_required_min_ratio: float
    """
    Lowest ratio between the injected and the required reactive current in that window.
    """
    i_max_pu: Annotated[float, Field(ge=0.0)]
    """
    Highest converter current, on its rating.
    """
    p_recovery_after_voltage_s: Annotated[float | None, Field(ge=0.0)]
    """
    Time to recover the active power once the voltage is back; null if it is not recovered.
    """
    v_poi_end_pu: Annotated[float, Field(ge=0.0)]
    """
    Voltage at the end of the window.
    """
    v_poi_max_after_clear_pu: Annotated[float, Field(ge=0.0)]
    """
    Highest voltage after clearing. It comes from the generic model and is not validated.
    """
    v_poi_above_v_max_ms: Annotated[float, Field(ge=0.0)]
    """
    Time above the highest operating voltage after clearing.
    """


class DipManifest(BaseModel):
    """
    Provenance, limits, checks and results of a published voltage dip run (ADR 0030, VALIDATION §2.10).
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    event_id: Annotated[str, Field(min_length=1)]
    case: Case
    model_scope: Annotated[str, Field(min_length=1)]
    """
    What the model is and is not: phasor RMS, never EMT, no compliance claim.
    """
    fictional_plant_disclaimer: Annotated[str, Field(min_length=1)]
    """
    Shown next to the figures: the plant does not exist.
    """
    not_modelled: Annotated[list[NotModelledItem], Field(min_length=1)]
    """
    Limits that must be read next to the result.
    """
    gfm_published: bool
    """
    Whether the grid-forming case is part of the run.
    """
    gfm_exclusion_reason: Annotated[str, Field(min_length=1)]
    """
    Why the grid-forming case is not published.
    """
    gfl_model: Annotated[str, Field(min_length=1)]
    engine_version: Annotated[str, Field(min_length=1)]
    andes_version: Annotated[str, Field(min_length=1)]
    registry_hash: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    parameters_file: Annotated[str, Field(min_length=1)]
    """
    File with the parameters of the test, relative to the repository.
    """
    parameters_sha256: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    """
    Hash of the values of that file, computed as registry_hash.
    """
    scr_key: Annotated[str, Field(min_length=1)]
    scr_ratio: float
    """
    Short-circuit ratio of the external grid, illustrative.
    """
    fault: Fault
    """
    Three-phase balanced fault.
    """
    timestep_ms: float
    export_step_ms: float
    window_duration_s: float
    steps: Annotated[int, Field(ge=1)]
    """
    Rows of the Parquet.
    """
    illustrative_parameters: list[IllustrativeParameter]
    validation_checks: ValidationChecks
    kpis: Kpis
