# Generated from packages/schema/boe-projects.schema.json by datamodel-code-generator.
# Do not edit: run pnpm schema:gen.

from __future__ import annotations

from datetime import date
from enum import StrEnum
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, RootModel


class Figure(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    value: Annotated[float, Field(gt=0.0)]
    """
    Figure in the unit of the field name (MW or MWh).
    """
    page: Annotated[int, Field(ge=1)]
    """
    BOE page number printed on the notice (Pág.).
    """
    quote: Annotated[str, Field(min_length=1)]
    """
    Literal passage of the notice that states the figure, at most 25 words.
    """


class Basis(StrEnum):
    """
    What the notice says the energy is: usable, nominal at a stated duration, installed, or at beginning of life.
    """

    util = "util"
    nominal = "nominal"
    instalada = "instalada"
    comienzo_de_vida = "comienzo_de_vida"


class EnergyFigure(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    value: Annotated[float, Field(gt=0.0)]
    page: Annotated[int, Field(ge=1)]
    quote: Annotated[str, Field(min_length=1)]
    basis: Basis
    """
    What the notice says the energy is: usable, nominal at a stated duration, installed, or at beginning of life.
    """


class Project(BaseModel):
    model_config = ConfigDict(
        extra="forbid",
    )
    notice: Annotated[str, Field(pattern="^BOE-B-\\d{4}-\\d+$")]
    published_on: date
    pdf_url: Annotated[
        str,
        Field(
            pattern="^https://www\\.boe\\.es/boe/dias/\\d{4}/\\d{2}/\\d{2}/pdfs/BOE-B-\\d{4}-\\d+\\.pdf$"
        ),
    ]
    province: Annotated[str, Field(min_length=1)]
    municipality: Annotated[str, Field(min_length=1)]
    bess_name: Annotated[str, Field(min_length=1)]
    """
    Name of the storage module as the notice gives it.
    """
    pv_name: Annotated[str, Field(min_length=1)]
    """
    Name of the PV plant it hybridises.
    """
    pv_mw: Figure
    bess_mw: Figure
    bess_mwh: EnergyFigure
    access_mw: Figure | None
    """
    Granted access capacity, only when the notice states it as a number.
    """
    notes: str | None = None
    extracted_by: Annotated[str, Field(min_length=1)]
    extracted_on: date
    verified: bool
    """
    A person opened the PDF and checked every figure, page and quote of this row.
    """
    verified_by: str | None = None
    verified_on: date | None = None


class BoeProjects(RootModel[dict[str, Project]]):
    """
    Real PV + BESS hybridisation projects read from BOE-B notices (ADR 0036). Every figure carries the notice page and a literal quote; a row is published only after a person sets verified: true.
    """

    root: dict[str, Project]
