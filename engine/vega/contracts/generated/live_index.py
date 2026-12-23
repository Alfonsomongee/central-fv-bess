# Generated from packages/schema/live-index.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from enum import StrEnum
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field


class Kind(StrEnum):
    observed = "observed"
    today = "today"
    scheduled = "scheduled"


class PublishedFile(BaseModel):
    """
    Lets a reader check that the files it got are the ones of this index.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    path: Annotated[str, Field(min_length=1)]
    """
    Relative to the root of the branch.
    """
    sha256: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    bytes: Annotated[int, Field(ge=1)]


class FailedAttempt(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    reason: Annotated[str, Field(min_length=1)]
    error_type: Annotated[str, Field(min_length=1)]
    failed_utc: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")]


class RunFiles(BaseModel):
    """
    The files of a day. Absent in files published before 2026-12-22.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    parquet: PublishedFile
    manifest: PublishedFile
    context: PublishedFile | None = None
    """
    Air and intraday prices of the day (`day-context.schema.json`). Absent before ADR 0047.
    """


class LiveRun(BaseModel):
    """
    One real day.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    kind: Kind
    date: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}$")]
    available: bool
    file: Annotated[str | None, Field(pattern="^[a-z][a-z0-9_-]{0,31}$")] = None
    """
    Base name of the Parquet and the manifest, when available.
    """
    run_id: Annotated[str | None, Field(min_length=1)] = None
    registry_hash: Annotated[str | None, Field(pattern="^[0-9a-f]{64}$")] = None
    topology_hash: Annotated[str | None, Field(pattern="^[0-9a-f]{64}$")] = None
    files: RunFiles | None = None
    reason: Annotated[str | None, Field(min_length=1)] = None
    """
    Why the day is not available.
    """
    error_type: Annotated[str | None, Field(min_length=1)] = None
    last_attempt: FailedAttempt | None = None
    """
    The last run failed and the files are those of an earlier one.
    """


class LiveIndex(BaseModel):
    """
    `index.json` of the live-runs branch: which real days can be opened (ADR 0014 and 0015).
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    schema_version: Literal[1]
    generated_utc: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")]
    """
    When this publication was computed.
    """
    engine_version: Annotated[str, Field(min_length=1)]
    timezone_display: Annotated[str, Field(min_length=1)]
    runs: list[LiveRun]
