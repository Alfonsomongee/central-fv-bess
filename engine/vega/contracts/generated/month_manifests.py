# Generated from packages/schema/month-manifests.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class MonthManifests(BaseModel):
    """
    `history/months/<month>.manifests.json`: the manifests of a month that is over.
    """

    model_config = ConfigDict(
        extra="forbid",
    )
    schema_version: Literal[1]
    month: Annotated[str, Field(pattern="^\\d{4}-\\d{2}$")]
    days: dict[str, dict[str, Any]]
    """
    Manifest of each day, by local date.
    """
