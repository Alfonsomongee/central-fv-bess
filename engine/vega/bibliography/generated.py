# Generated from packages/schema/bibliography.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from datetime import date
from enum import StrEnum
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, RootModel, StringConstraints


class ReferenceType(StrEnum):
    """
    Kind of work; decides the IEEE layout.
    """

    article = "article"
    inproceedings = "inproceedings"
    report = "report"
    standard = "standard"
    legislation = "legislation"
    notice = "notice"
    software = "software"
    dataset = "dataset"
    web = "web"


class Group(StrEnum):
    """
    Section of the bibliography in the web (Cómo está hecho).
    """

    normativa = "normativa"
    modelos = "modelos"
    datos = "datos"
    mercado = "mercado"


class Status(StrEnum):
    """
    ok: the work is identified and reachable. missing: part of the reference could not be found. secondary: the work is cited through another source.
    """

    ok = "ok"
    missing = "missing"
    secondary = "secondary"


class Author(RootModel[str]):
    root: Annotated[str, Field(min_length=1)]


class Reference(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    type: ReferenceType
    group: Group
    authors: Annotated[list[Author], Field(min_length=1)]
    """
    "Family, I." for people, the full name for organisations. "et al." may close a truncated list.
    """
    year: Annotated[int | None, Field(ge=1800, le=2100)] = None
    title: Annotated[str, Field(min_length=1)]
    container: Annotated[str | None, Field(min_length=1)] = None
    """
    Journal, proceedings, gazette or site.
    """
    publisher: Annotated[str | None, Field(min_length=1)] = None
    volume: Annotated[str | None, Field(min_length=1)] = None
    issue: Annotated[str | None, Field(min_length=1)] = None
    pages: Annotated[str | None, Field(min_length=1)] = None
    """
    Page range or article number, as printed.
    """
    doi: Annotated[str | None, Field(pattern="^10\\.[0-9]{4,9}/\\S+$")] = None
    url: Annotated[str, Field(pattern="^https?://[^ ]+$")]
    version: Annotated[str | None, Field(min_length=1)] = None
    """
    Software version, commit or document revision.
    """
    consolidated_on: date | None = None
    """
    Date of the consolidated text that the url points to (BOE).
    """
    published_on: date | None = None
    accessed: date
    archive_url: Annotated[str | None, Field(pattern="^https?://[^ ]+$")] = None
    license: Annotated[str | None, Field(min_length=1)] = None
    status: Status
    verified: bool
    """
    True only if the bibliographic data were checked against verified_against. It does not mean that the work supports any figure.
    """
    verified_against: Annotated[str, Field(min_length=1)]
    notes: Annotated[str | None, Field(min_length=1)] = None


class BibliographyFile(
    RootModel[
        dict[Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9.-]*[a-z0-9]$")], Reference]
    ]
):
    root: Annotated[
        dict[Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9.-]*[a-z0-9]$")], Reference],
        Field(title="BibliographyFile"),
    ]
    """
    data/bibliography/references.yaml: a mapping from reference id to reference (ADR 0033). Ids are lower case, digits and hyphens.
    """
