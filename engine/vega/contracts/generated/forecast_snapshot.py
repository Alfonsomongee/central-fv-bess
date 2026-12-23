# Generated from packages/schema/forecast-snapshot.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, RootModel


class TimestampsUtcItem(RootModel[str]):
    root: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")]


class PPvAcAvailableMwItem(RootModel[float]):
    root: Annotated[float, Field(ge=0.0)]


class ForecastIssue(BaseModel):
    """
    One issue of the forecast, on the timestamps of the file.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    issued_utc: Annotated[str | None, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")]
    """
    When the forecast was computed. Absent in files published before 2026-12-22.
    """
    registry_hash: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    pv_model_hash: Annotated[str | None, Field(pattern="^[0-9a-f]{64}$")] = None
    """
    Hash of the parameters that shape the PV forecast.
    """
    p_pv_ac_available_mw: Annotated[list[PPvAcAvailableMwItem], Field(min_length=1)]
    """
    Available AC power of the PV plant (MW) at each timestamp.
    """


class ForecastSnapshot(BaseModel):
    """
    `history/forecasts/<date>.json`: day-ahead PV forecast of one day. The top level is the last issue.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    date_local: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}$")]
    timestamps_utc: Annotated[list[TimestampsUtcItem], Field(min_length=1)]
    """
    Start of each quarter hour.
    """
    issued_utc: Annotated[
        str | None, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")
    ] = None
    """
    When the forecast was computed. Absent in files published before 2026-12-22.
    """
    registry_hash: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    pv_model_hash: Annotated[str | None, Field(pattern="^[0-9a-f]{64}$")] = None
    """
    Hash of the parameters that shape the PV forecast.
    """
    p_pv_ac_available_mw: Annotated[list[PPvAcAvailableMwItem], Field(min_length=1)]
    """
    Available AC power of the PV plant (MW) at each timestamp.
    """
    first_issue: ForecastIssue | None = None
    """
    The first issue archived for that day. Absent in files published before 2026-12-22.
    """
