# Generated from packages/schema/hold-plans.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field


class Run(BaseModel):
    """
    The published day that the plans start from: its prices, its sun and its battery until noon.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    run_id: Annotated[str, Field(min_length=1)]
    date: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}$")]
    parquet_sha256: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    steps: Annotated[int, Field(ge=1)]
    timestep_min: Annotated[int, Field(ge=1)]


class Plan(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    release_step: Annotated[int, Field(ge=0)]
    """
    First quarter in which the battery sells.
    """
    p_pv_mw: list[float]
    """
    PV power delivered, after curtailment.
    """
    p_bess_mw: list[float]
    """
    Battery power: positive when it discharges, negative in charge.
    """
    p_poi_mw: list[float]
    """
    Power towards the grid.
    """
    soc_pct: list[float]
    """
    State of charge at the end of each quarter.
    """
    revenue_eur: list[int]
    """
    Income since the start, at the end of each quarter.
    """


class HoldPlans(BaseModel):
    """
    `runs/<day>.hold-plans.json`: what the plant does if its battery stores from noon and sells from each quarter of an hour on (ADR 0049).
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    schema_version: Literal[1]
    fictional_plant_disclaimer: Annotated[str, Field(min_length=1)]
    engine_version: Annotated[str, Field(min_length=1)]
    registry_hash: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    run: Run
    """
    The published day that the plans start from: its prices, its sun and its battery until noon.
    """
    scope: Annotated[str, Field(min_length=1)]
    """
    Boundary of the income: it is not the one of the figures of the run.
    """
    rule: Annotated[str, Field(min_length=1)]
    """
    What the battery does before and after the release.
    """
    start_step: Annotated[int, Field(ge=0)]
    """
    Quarter of the run in which the plans begin.
    """
    start_soc_pct: float
    """
    State of charge when the plans begin.
    """
    reserve_soc_pct: float
    """
    State of charge at which the battery stops selling.
    """
    price_es_eur_per_mwh: list[float]
    """
    Day-ahead price of each quarter from the start, as in the run: the cover draws it before the run arrives.
    """
    pv_only_revenue_eur: list[int]
    """
    Income since the start without a battery, at the end of each quarter.
    """
    plans: Annotated[list[Plan], Field(min_length=1)]
    """
    One for each quarter in which the battery can start to sell; the last one never does.
    """
