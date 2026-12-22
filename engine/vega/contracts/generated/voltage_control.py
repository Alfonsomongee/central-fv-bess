# Generated from packages/schema/voltage-control.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from enum import StrEnum
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, RootModel


class Assumption(RootModel[str]):
    root: Annotated[str, Field(min_length=1)]


class Month(BaseModel):
    """
    Settlement of one month.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    month: Annotated[str, Field(pattern="^\\d{4}-\\d{2}$")]
    q_mvarh: Annotated[float, Field(ge=0.0)]
    """
    Reactive energy delivered under the setpoint, in absolute value.
    """
    q_absorbed_mvarh: Annotated[float, Field(ge=0.0)]
    """
    Part of q_mvarh that is absorbed.
    """
    delivered_share_nonpositive: float
    """
    Share of the required reactive energy that is delivered in the hours without export (active power <= 0).
    """
    variable_eur: float
    """
    Paid for the reactive energy.
    """
    fixed_eur: float
    """
    Paid for the available band.
    """
    penalty_eur: Annotated[float, Field(ge=0.0)]
    """
    Penalty for not complying; 0 because compliance is assumed.
    """
    loss_cost_eur: float
    """
    Cost of the losses against unity power factor; negative when they go down.
    """
    net_eur: float
    """
    variable_eur + fixed_eur - penalty_eur - loss_cost_eur.
    """


class Settlement(BaseModel):
    """
    Settlement of the period.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    q_mvarh: Annotated[float, Field(ge=0.0)]
    """
    Reactive energy delivered under the setpoint, in absolute value.
    """
    q_absorbed_mvarh: Annotated[float, Field(ge=0.0)]
    """
    Part of q_mvarh that is absorbed.
    """
    variable_eur: float
    """
    Paid for the reactive energy.
    """
    fixed_eur: float
    """
    Paid for the available band.
    """
    penalty_eur: Annotated[float, Field(ge=0.0)]
    """
    Penalty for not complying; 0 because compliance is assumed.
    """
    loss_cost_eur: float
    """
    Cost of the losses against unity power factor; negative when they go down.
    """
    net_eur: float
    """
    variable_eur + fixed_eur - penalty_eur - loss_cost_eur.
    """


class Modality(StrEnum):
    tr = "tr"
    fixed = "fixed"


class SensitivityPoint(BaseModel):
    """
    Period with another setpoint.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    offset_pu: float
    """
    Added to the setpoint.
    """
    modality: Modality
    q_mvarh: Annotated[float, Field(ge=0.0)]
    """
    Reactive energy delivered under the setpoint, in absolute value.
    """
    q_absorbed_mvarh: Annotated[float, Field(ge=0.0)]
    """
    Part of q_mvarh that is absorbed.
    """
    variable_eur: float
    """
    Paid for the reactive energy.
    """
    fixed_eur: float
    """
    Paid for the available band.
    """
    penalty_eur: Annotated[float, Field(ge=0.0)]
    """
    Penalty for not complying; 0 because compliance is assumed.
    """
    loss_cost_eur: float
    """
    Cost of the losses against unity power factor; negative when they go down.
    """
    net_eur: float
    """
    variable_eur + fixed_eur - penalty_eur - loss_cost_eur.
    """


class PqPoint(BaseModel):
    """
    One operating point on the limit.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    p_target_mw: float
    p_conv_mw: float
    """
    At the converters.
    """
    q_conv_mvar: float
    p_poi_mw: float
    """
    At the point of connection, positive towards the grid.
    """
    q_poi_mvar: float
    """
    Positive when injected.
    """
    u_poi_pu: Annotated[float, Field(ge=0.0)]
    u_bus_min_pu: Annotated[float, Field(ge=0.0)]
    u_bus_max_pu: Annotated[float, Field(ge=0.0)]
    trafo_loading_pct: Annotated[float, Field(ge=0.0)]
    trafo_s_ratio: Annotated[float, Field(ge=0.0)]
    """
    Apparent power of the main transformer over its rating.
    """


class Months(BaseModel):
    """
    One list per modality: real-time setpoint (tr) or fixed setpoint.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    tr: list[Month]
    fixed: list[Month]


class Totals(BaseModel):
    """
    Whole period, per modality.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    tr: Settlement
    fixed: Settlement


class VoltageControl(BaseModel):
    """
    Voltage control on the published year: potential revenue under an illustrative setpoint, and P-Q curve (ADR 0031).
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    label: Annotated[str, Field(min_length=1)]
    """
    What the figures are: potential, under an illustrative setpoint.
    """
    disclaimer: Annotated[str, Field(min_length=1)]
    """
    Shown next to the figures: the plant does not exist.
    """
    period_start_local: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}$")]
    period_end_local: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}$")]
    installed_mw: Annotated[float, Field(ge=0.0)]
    q_obligatory_mvar: Annotated[float, Field(ge=0.0)]
    u_ref_kv: Annotated[float, Field(ge=0.0)]
    months: Months
    """
    One list per modality: real-time setpoint (tr) or fixed setpoint.
    """
    totals: Totals
    """
    Whole period, per modality.
    """
    sensitivity: list[SensitivityPoint]
    """
    Totals if the setpoint moves.
    """
    pq_curve: list[PqPoint]
    """
    Capability at the point of connection: the two reactive limits of each active power.
    """
    assumptions: Annotated[list[Assumption], Field(min_length=1)]
    """
    Must be read next to the figures.
    """
    engine_version: Annotated[str, Field(min_length=1)]
    registry_hash: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    parameters_sha256: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    """
    Hash of the values of data/regulation.
    """
    weather_file: Annotated[str, Field(min_length=1)]
    market_file: Annotated[str, Field(min_length=1)]
    seed: None
    """
    The run has no random part.
    """
