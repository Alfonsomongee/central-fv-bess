# Generated from packages/schema/day-context.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from enum import IntEnum, StrEnum
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, RootModel


class DayKind(StrEnum):
    observed = "observed"
    today = "today"
    scheduled = "scheduled"


class Reason(StrEnum):
    """
    Only when it is not available.
    """

    not_published_yet = "not_published_yet"
    incomplete = "incomplete"
    failed = "failed"


class TimestampsUtcItem(RootModel[str]):
    root: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")]


class Nature(StrEnum):
    """
    `model`: output of a weather model for an hour that is over. Nothing in this file is an observation today.
    """

    observation = "observation"
    model = "model"
    forecast = "forecast"


class ValidTime(StrEnum):
    instant = "instant"
    preceding_hour_max = "preceding_hour_max"
    preceding_hour_sum = "preceding_hour_sum"


class AirSignal(BaseModel):
    """
    One signal by hours, as the provider gives it.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    unit: Annotated[str, Field(min_length=1)]
    nature: Nature
    """
    `model`: output of a weather model for an hour that is over. Nothing in this file is an observation today.
    """
    valid_time: ValidTime
    values: Annotated[list[float], Field(min_length=1)]
    """
    One value per instant of `timestamps_utc`.
    """


class ContextSource(BaseModel):
    """
    Where a section comes from.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    provider: Annotated[str, Field(min_length=1)]
    license: Annotated[str, Field(min_length=1)]
    attribution: Annotated[str, Field(min_length=1)]
    """
    To show next to the data.
    """
    url: Annotated[str, Field(min_length=1)]
    retrieved_utc: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")]


class Auction(IntEnum):
    integer_1 = 1
    integer_2 = 2
    integer_3 = 3


class IntradayAuction(BaseModel):
    """
    One auction.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    auction: Auction
    url: Annotated[str, Field(min_length=1)]
    """
    File of OMIE.
    """
    available: bool
    """
    If false, only `reason` and `detail` come with it.
    """
    reason: Reason | None = None
    """
    Only when it is not available.
    """
    detail: Annotated[str | None, Field(min_length=1)] = None
    """
    Only when it is not available: the same in words.
    """
    price_es_eur_per_mwh: Annotated[list[float | None] | None, Field(min_length=1)] = None
    """
    Price of the auction, unaltered. Null in the quarters it does not cover: the third one starts at 12:00 local time.
    """
    minus_day_ahead_eur_per_mwh: Annotated[list[float | None] | None, Field(min_length=1)] = None
    """
    Calculation of this project: price of the auction less the day-ahead price.
    """


class Signals(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    cloud_cover_low_pct: AirSignal
    """
    Low clouds, up to 3 km.
    """
    cloud_cover_mid_pct: AirSignal
    """
    Clouds from 3 to 8 km.
    """
    cloud_cover_high_pct: AirSignal
    """
    Clouds above 8 km.
    """
    wind_speed_m_per_s: AirSignal
    """
    Wind at 10 m.
    """
    wind_direction_deg: AirSignal
    """
    Direction the wind at 10 m comes from, clockwise from north. Interpolate it as an angle.
    """
    wind_gust_m_per_s: AirSignal
    """
    Highest gust at 10 m of the hour that ends there.
    """
    relative_humidity_pct: AirSignal
    """
    At 2 m.
    """
    visibility_m: AirSignal
    """
    Horizontal visibility.
    """
    precipitation_mm: AirSignal
    """
    Precipitation of the hour that ends there.
    """


class WeatherSection(BaseModel):
    """
    Air of the day from the Open-Meteo Forecast API.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    available: bool
    """
    If false, only `reason` and `detail` come with it.
    """
    reason: Reason | None = None
    """
    Only when it is not available.
    """
    detail: Annotated[str | None, Field(min_length=1)] = None
    """
    Only when it is not available: the same in words.
    """
    source: ContextSource | None = None
    forecast_from_utc: Annotated[
        str | None, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")
    ] = None
    """
    First instant that is still a forecast; null when none is. Before it, the value is what `nature` says.
    """
    timestamps_utc: Annotated[list[TimestampsUtcItem] | None, Field(min_length=1)] = None
    """
    On-the-hour instants from one local midnight to the next, both included: 25 values in a day of 24 h.
    """
    signals: Signals | None = None


class Signals1(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    dust_ug_per_m3: AirSignal
    """
    Saharan dust near the ground.
    """
    aerosol_optical_depth_ratio: AirSignal
    """
    Aerosol optical depth at 550 nm of the whole column.
    """


class AirQualitySection(BaseModel):
    """
    Dust and aerosol of the CAMS forecasts of Copernicus, by the Open-Meteo Air Quality API.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    available: bool
    """
    If false, only `reason` and `detail` come with it.
    """
    reason: Reason | None = None
    """
    Only when it is not available.
    """
    detail: Annotated[str | None, Field(min_length=1)] = None
    """
    Only when it is not available: the same in words.
    """
    source: ContextSource | None = None
    forecast_from_utc: Annotated[
        str | None, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")
    ] = None
    """
    First instant that is still a forecast; null when none is. Before it, the value is what `nature` says.
    """
    timestamps_utc: Annotated[list[TimestampsUtcItem] | None, Field(min_length=1)] = None
    """
    On-the-hour instants from one local midnight to the next, both included: 25 values in a day of 24 h.
    """
    signals: Signals1 | None = None


class IntradaySection(BaseModel):
    """
    Intraday auctions of OMIE, zone of Spain. Only in days that are over.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    available: bool
    """
    If false, only `reason` and `detail` come with it.
    """
    reason: Reason | None = None
    """
    Only when it is not available.
    """
    detail: Annotated[str | None, Field(min_length=1)] = None
    """
    Only when it is not available: the same in words.
    """
    source: ContextSource | None = None
    note: Annotated[str | None, Field(min_length=1)] = None
    """
    What the prices are not.
    """
    timestamps_utc: Annotated[list[TimestampsUtcItem] | None, Field(min_length=1)] = None
    """
    Start of each quarter of the local day (92, 96 or 100).
    """
    auctions: Annotated[list[IntradayAuction] | None, Field(max_length=3, min_length=3)] = None


class DayContext(BaseModel):
    """
    `<kind>.context.json` and `history/context/YYYY-MM-DD.json`: air of the day and intraday auctions. The simulation reads none of it (ADR 0047).
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    schema_version: Literal[1]
    date_local: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}$")]
    day_kind: DayKind
    timezone_display: Annotated[str, Field(min_length=1)]
    scope: Annotated[str, Field(min_length=1)]
    """
    What this file is not.
    """
    weather: WeatherSection
    air_quality: AirQualitySection
    intraday: IntradaySection
