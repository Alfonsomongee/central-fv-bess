# Generated from packages/schema/registry.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from datetime import date
from enum import StrEnum
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, RootModel, StringConstraints


class Kind(StrEnum):
    """
    normative: set by a regulation. market: observed in real projects or products. design: a decision of this project. illustrative: no source; plausible value only.
    """

    normative = "normative"
    market = "market"
    design = "design"
    illustrative = "illustrative"


class Cite(RootModel[str]):
    root: Annotated[str, Field(pattern="^[a-z][a-z0-9.-]*[a-z0-9]$")]


class Parameter(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    value: float | str | bool
    """
    The value in `unit`.
    """
    unit: Annotated[str, Field(min_length=1)]
    """
    Unit of `value`, consistent with the key suffix. Use "1" for dimensionless counts and ratios.
    """
    kind: Kind
    source: Annotated[str, Field(min_length=1)]
    """
    Human-readable origin of the value. For illustrative values, say that there is no source.
    """
    source_url: Annotated[str | None, Field(pattern="^https?://[^ ]+$")] = None
    """
    Public URL of the source, if any.
    """
    cites: Annotated[list[Cite] | None, Field(validate_default=True)] = []
    """
    Ids of data/bibliography/references.yaml that support the value (ADR 0033).
    """
    locator: Annotated[str | None, Field(min_length=1)] = None
    """
    Where in the cited work the value is: article, section, table, figure, page or line (ADR 0033).
    """
    rationale: Annotated[str | None, Field(min_length=1)] = None
    """
    Why this value was chosen. Required for illustrative values: why there is no source and, if known, the plausible range.
    """
    typical_range: Annotated[list[float] | None, Field(max_length=2, min_length=2)] = None
    """
    Typical [min, max] for the class of product or practice, in `unit`.
    """
    decided_in: Annotated[str | None, Field(pattern="^ADR-[0-9]{4}$")] = None
    """
    ADR where the value was decided, e.g. ADR-0002. Being decided does not make a value verified.
    """
    verified: bool
    """
    True only if the value (or the range of its product class) was checked against an external source.
    """
    verified_on: date | None = None
    verified_by: Annotated[str | None, Field(min_length=1)] = None
    legacy_key: Annotated[str | None, Field(min_length=1)] = None
    """
    Key of the same parameter in data/legacy/, if it existed in the v0.
    """


class RegistryFile(
    RootModel[
        dict[
            Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$")],
            Parameter,
        ]
    ]
):
    root: Annotated[
        dict[
            Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$")],
            Parameter,
        ],
        Field(title="RegistryFile"),
    ]
    """
    One file of data/registry/: a mapping from parameter key to parameter. Keys are dotted, lower snake case, and end with a unit suffix (e.g. bess.container_power_mw).
    """
