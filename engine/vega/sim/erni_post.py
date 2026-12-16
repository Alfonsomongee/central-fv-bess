"""Post material of the ERNI scenario: ``post-data.json`` and a monthly figure (ADR 0029).

The post text is written by the author. Both files repeat the figures of the scenario; nothing is
computed here. A month without data is written as such, never drawn as zero.

References:
    [open-meteo] meteorología
    [hersbach2020] ERA5, base de la meteorología histórica de Open-Meteo
    [omie-marginal] precios del mercado diario
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    from matplotlib.figure import Figure

    from vega.sim.erni import ErniOutput

__all__ = ["monthly_figure", "post_data", "write_erni_post"]

FIGURE_NAME = "erni-mensual.png"
DATA_NAME = "post-data.json"

_WIDTH_PX, _HEIGHT_PX = 1080, 1350
_DPI = 135  # literal-ok: figure resolution
# Neutral ground and ink; the curtailed bar is context (grey), the rescued one the subject (blue).
_SURFACE, _INK, _INK_MUTED, _GRID = "#fcfcfb", "#0b0b0b", "#52514e", "#e4e3df"
_CURTAILED, _RESCUED = "#8d8c87", "#2a78d6"
_BAR = 0.36  # literal-ok: figure layout
_MONTHS_ES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
_STATUS_NOTE = {
    "pending": "pendiente de boletín",
    "not_published": "sin cifra localizada (boletín sin contrastar)",
}


def post_data(output: ErniOutput) -> dict[str, Any]:
    """Exact figures of the post and where each comes from."""
    manifest = output.manifest
    months = [
        {
            "month": m["month"],
            "status": m["status"],
            "erni_pct": m["erni_pct"],
            "curtailed_mwh": m["pv_only_lost_mwh"],
            "rescued_mwh": m["rescued_mwh"],
            "rescued_eur": m["rescued_eur"],
            "source_url": m["source_url"],
            "document_date": m["document_date"],
        }
        for m in output.months
    ]
    totals = manifest["totals"]
    return {
        "scenario": manifest["scenario"],
        "data_label": manifest["data_label"],
        "period_start_local": manifest["period_start_local"],
        "period_end_local": manifest["period_end_local"],
        "months": months,
        "totals": {
            "curtailed_mwh": totals["pv_only_lost_mwh"],
            "rescued_mwh": totals["rescued_mwh"],
            "rescued_eur": totals["rescued_eur"],
        },
        "totals_are_lower_bound": manifest["totals_are_lower_bound"],
        "sources": {"erni": manifest["erni_data"], **manifest["sources"]},
        "assumptions": manifest["assumptions"],
        "engine_version": manifest["engine_version"],
        "registry_hash": manifest["registry_hash"],
        "disclaimer": manifest["fictional_plant_disclaimer"],
    }


def _number(value: float, decimals: int = 1) -> str:
    """Spanish format: thousands with a point, decimals with a comma."""
    return f"{value:,.{decimals}f}".replace(",", " ").replace(".", ",").replace(" ", ".")


def monthly_figure(data: dict[str, Any]) -> Figure:
    """1080 x 1350 px: curtailed and rescued energy per month, horizontal so labels read."""
    from matplotlib.figure import Figure
    from matplotlib.patches import Patch

    figure = Figure(figsize=(_WIDTH_PX / _DPI, _HEIGHT_PX / _DPI), dpi=_DPI, facecolor=_SURFACE)
    axes = figure.add_axes(
        (0.13, 0.15, 0.80, 0.63),  # literal-ok: figure layout
        facecolor=_SURFACE,
    )
    months = data["months"]
    values = [
        m[key] / 1000.0
        for m in months
        for key in ("curtailed_mwh", "rescued_mwh")
        if m["status"] == "published"
    ]
    top = max([*values, 0.1]) * 1.18  # literal-ok: figure layout
    for row, month in enumerate(months):
        if month["status"] != "published":
            axes.text(
                top * 0.01,  # literal-ok: figure layout
                row,
                _STATUS_NOTE[month["status"]],
                va="center",
                fontsize=8.5,  # literal-ok: figure layout
                color=_INK_MUTED,
                style="italic",
            )
            continue
        for offset, key, colour in (
            (-_BAR / 2, "curtailed_mwh", _CURTAILED),
            (_BAR / 2, "rescued_mwh", _RESCUED),
        ):
            gwh = month[key] / 1000.0
            axes.barh(
                row + offset,
                gwh,
                height=_BAR * 0.92,  # literal-ok: figure layout
                color=colour,
                linewidth=0,
            )
            axes.text(
                max(gwh, 0.0) + top * 0.012,  # literal-ok: figure layout
                row + offset,
                _number(gwh, 2),
                va="center",
                fontsize=8,
                color=_INK,
            )

    axes.set_xlim(0.0, top)
    axes.set_ylim(len(months) - 0.5, -0.5)
    axes.set_yticks(
        range(len(months)),
        [f"{_MONTHS_ES[int(m['month'][5:7]) - 1]} {m['month'][2:4]}" for m in months],
    )
    axes.tick_params(length=0, labelsize=9, labelcolor=_INK_MUTED)
    axes.xaxis.set_major_formatter(lambda x, _pos: _number(x, 0 if x == int(x) else 1))
    axes.grid(axis="x", color=_GRID, linewidth=0.8)  # literal-ok: figure layout
    axes.set_axisbelow(True)
    for spine in axes.spines.values():
        spine.set_visible(False)
    axes.set_xlabel("GWh", fontsize=9, color=_INK_MUTED)

    def line(y: float, text: str, size: float, colour: str = _INK, weight: str = "normal") -> None:
        figure.text(
            0.05,  # literal-ok: figure layout
            y,
            text,
            fontsize=size,
            color=colour,
            weight=weight,
            va="top",
        )

    line(
        0.965,  # literal-ok: figure layout
        "Energía recortada y rescatada por la batería",
        14.5,  # literal-ok: figure layout
        weight="bold",
    )
    line(
        0.928,  # literal-ok: figure layout
        "Planta ficticia con la congestión de MERIDA 220 kV (ERNI)",
        10.5,  # literal-ok: figure layout
        _INK_MUTED,
    )
    if data["data_label"]:
        head, _, tail = data["data_label"].partition(";")
        line(0.895, f"{head};", 9.5, weight="bold")  # literal-ok: figure layout
        line(0.873, tail.strip(), 9.5, weight="bold")  # literal-ok: figure layout
    figure.legend(
        handles=[
            Patch(color=_CURTAILED, label="Recortada sin batería"),
            Patch(color=_RESCUED, label="Rescatada con batería"),
        ],
        loc="upper left",
        bbox_to_anchor=(0.04, 0.845),  # literal-ok: figure layout
        ncols=2,
        frameon=False,
        fontsize=9,
        labelcolor=_INK,
    )

    totals = data["totals"]
    bound = "Suma de los meses con dato: " if data["totals_are_lower_bound"] else "Total: "
    line(
        0.105,  # literal-ok: figure layout
        f"{bound}{_number(totals['curtailed_mwh'] / 1000.0, 2)} GWh recortados, "
        f"{_number(totals['rescued_mwh'] / 1000.0, 2)} GWh rescatados.",
        9.5,  # literal-ok: figure layout
    )
    line(0.075, data["disclaimer"], 7.5, _INK_MUTED)  # literal-ok: figure layout
    line(
        0.056,  # literal-ok: figure layout
        "El punto de conexión es ficticio. Límite mensual y previsión perfecta:",
        7.5,  # literal-ok: figure layout
        _INK_MUTED,
    )
    line(
        0.040,  # literal-ok: figure layout
        "cota superior de lo rescatable. ERNI: Red Eléctrica (ESIOS). Precios: OMIE.",
        7.5,  # literal-ok: figure layout
        _INK_MUTED,
    )
    line(
        0.024,  # literal-ok: figure layout
        "Meteorología: Open-Meteo (ERA5/IFS), CC BY 4.0.",
        7.5,  # literal-ok: figure layout
        _INK_MUTED,
    )
    return figure


def write_erni_post(output: ErniOutput, *, out_dir: Path) -> tuple[Path, Path]:
    """Write the figure and ``post-data.json`` into ``out_dir``."""
    out_dir.mkdir(parents=True, exist_ok=True)
    data = post_data(output)
    png, post_json = out_dir / FIGURE_NAME, out_dir / DATA_NAME
    monthly_figure(data).savefig(png, dpi=_DPI, metadata={"Software": None})
    post_json.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return png, post_json
