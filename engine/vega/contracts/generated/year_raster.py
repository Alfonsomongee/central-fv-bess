# Generated from packages/schema/year-raster.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from enum import IntEnum, StrEnum
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, RootModel


class Year(BaseModel):
    """
    The daily table that these quarters add up to.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    file: Annotated[str, Field(min_length=1)]
    table_sha256: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    """
    Of its `dates` and `days`, as compact JSON.
    """
    period_start_local: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}$")]
    period_end_local: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}$")]


class OrderEnum(StrEnum):
    signal = "signal"
    day = "day"
    quarter = "quarter"


class ShapeItem(RootModel[int]):
    root: Annotated[int, Field(ge=1)]


class Binary(BaseModel):
    """
    The file is a gzip stream of its own, whatever the server does.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    file: Annotated[str, Field(min_length=1)]
    compression: Literal["gzip"]
    raw_sha256: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    """
    Of the bytes once decompressed.
    """
    raw_bytes: Annotated[int, Field(ge=1)]
    dtype: Literal["int16"]
    byte_order: Literal["little"]
    nodata: Literal[-32768]
    order: Annotated[list[OrderEnum], Field(max_length=3, min_length=3)]
    """
    From the slowest index to the fastest.
    """
    shape: Annotated[list[ShapeItem], Field(max_length=3, min_length=3)]


class RasterSignal(BaseModel):
    """
    value = offset + scale * integer.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    key: Annotated[str, Field(min_length=1)]
    unit: Annotated[str, Field(min_length=1)]
    description: Annotated[str, Field(min_length=1)]
    scale: Annotated[float, Field(gt=0.0)]
    offset: float
    min: float
    """
    Of the year, before quantising.
    """
    max: float
    """
    Of the year, before quantising.
    """
    max_error: Annotated[float, Field(ge=0.0)]
    """
    Largest quantisation error found; never above half a `scale`.
    """


class Quarters(IntEnum):
    integer_92 = 92
    integer_100 = 100


class Column(RootModel[int]):
    root: Annotated[int, Field(ge=0, le=95)]


class DstDay(BaseModel):
    """
    A day whose clock changes.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    date_local: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}$")]
    day_index: Annotated[int, Field(ge=0)]
    quarters: Quarters
    columns: Annotated[list[Column], Field(min_length=1)]
    """
    Columns of 02:00 to 02:45.
    """
    second_pass: dict[str, Any] | None
    """
    Day of 100 quarters: the raster has the first 02:00 to 02:45 and this has the second one, by signal and quantised the same way. Null in the day of 92, whose columns are `nodata`.
    """


class Time(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    timezone: Annotated[str, Field(min_length=1)]
    quarter_min: Literal[15]
    columns: Annotated[str, Field(min_length=1)]
    """
    What a column is.
    """
    dst_days: list[DstDay]


class YearRaster(BaseModel):
    """
    `runs/year-raster.json`: how to read `runs/year-raster.bin`, the published year by quarters of an hour (ADR 0047).
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    schema_version: Literal[1]
    fictional_plant_disclaimer: Annotated[str, Field(min_length=1)]
    engine_version: Annotated[str, Field(min_length=1)]
    registry_hash: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    year: Year
    """
    The daily table that these quarters add up to.
    """
    binary: Binary
    """
    The file is a gzip stream of its own, whatever the server does.
    """
    time: Time
    signals: Annotated[list[RasterSignal], Field(min_length=1)]
    """
    In the order of the first index.
    """
