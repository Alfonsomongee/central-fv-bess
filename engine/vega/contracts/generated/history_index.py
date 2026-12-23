# Generated from packages/schema/history-index.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field


class ArchiveFile(BaseModel):
    """
    Lets a reader check that the file it got is the one of this index.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    sha256: Annotated[str, Field(pattern="^[0-9a-f]{64}$")]
    bytes: Annotated[int, Field(ge=1)]


class ArchivedDay(BaseModel):
    """
    One local day.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    date_local: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}$")]
    parquet: Annotated[str, Field(min_length=1)]
    """
    A file of the day, or of the whole month once it is over (ADR 0037): then the day is the rows between its two local midnights.
    """
    manifest: Annotated[str | None, Field(min_length=1)]
    """
    A manifest, or the manifests of the month by date. Null for days archived before 2026-12-22.
    """
    context: Annotated[str | None, Field(min_length=1)] = None
    """
    Air and intraday prices of the day (`day-context.schema.json`). Absent in days archived before ADR 0047.
    """


class HistoryIndex(BaseModel):
    """
    `history/index.json`: where the quarters and the manifest of each archived day are (ADR 0044).
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    schema_version: Literal[1]
    updated_utc: Annotated[str, Field(pattern="^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z$")]
    files: dict[str, ArchiveFile]
    """
    Digest of every archive file, by its path relative to `history/`.
    """
    context_files: dict[str, ArchiveFile] | None = None
    """
    The same for the files of `context/`. Apart, so that `files` keeps the two kinds of path it always had.
    """
    days: list[ArchivedDay]
    """
    One entry per observed day, oldest first.
    """
