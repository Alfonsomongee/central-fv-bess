"""Figure and post data of the voltage control service (ADR 0031)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from vega.registry.check import REPO_ROOT

DEFAULT_POST_DIR = REPO_ROOT / "docs" / "devlog" / "control-de-tension"
FIGURE_NAME = "control-de-tension.png"
_BLUE, _ORANGE, _INK, _MUTED, _GRID = "#2a78d6", "#eb6834", "#1a1a1a", "#666666", "#dddddd"
_DPI = 150
# Figure layout, fractions of the canvas.
_LAYOUT = {"left": 0.13, "right": 0.96, "top": 0.86, "bottom": 0.11}  # literal-ok: figure layout
_HSPACE = 0.45  # literal-ok: figure layout
_TITLE_Y = 0.97  # literal-ok: figure layout
_SUBTITLE_Y = 0.915  # literal-ok: figure layout
_LEGEND_Y = -0.2  # literal-ok: figure layout
_BAR_WIDTH = 0.4  # literal-ok: figure layout
_GRID_WIDTH = 0.6  # literal-ok: figure layout
_HEADROOM = 1.35  # literal-ok: figure layout, room for the legend


def voltage_figure(payload: dict[str, Any], path: Path) -> None:
    """1080x1350 px: P-Q capability at the POI and monthly potential income."""
    import matplotlib

    matplotlib.use("Agg")
    from matplotlib import pyplot as plt

    fig, (top, bottom) = plt.subplots(2, 1, figsize=(1080 / _DPI, 1350 / _DPI), dpi=_DPI)
    fig.subplots_adjust(hspace=_HSPACE, **_LAYOUT)
    fig.suptitle(
        "Control de tensión: capacidad e ingreso potencial", fontsize=12, color=_INK, y=_TITLE_Y
    )
    fig.text(
        0.5,
        _SUBTITLE_Y,
        "Planta ficticia; consigna y tensión de red ilustrativas",
        ha="center",
        fontsize=8,
        color=_MUTED,
    )

    curve = payload["pq_curve"]
    for sign, label in ((1.0, "Inyección máxima"), (-1.0, "Absorción máxima")):
        rows = [r for r in curve if r["q_conv_mvar"] * sign >= 0.0]
        colour = _BLUE if sign > 0 else _ORANGE
        top.plot(
            [r["p_poi_mw"] for r in rows],
            [r["q_poi_mvar"] for r in rows],
            color=colour,
            lw=2,
            label=label,
        )
    obligatory = payload["q_obligatory_mvar"]
    for value in (obligatory, -obligatory):
        top.axhline(value, color=_MUTED, lw=1, ls="--")
    top.set_xlabel("P en el punto de conexión (MW)", fontsize=8)
    top.set_ylabel("Q (Mvar); positivo inyecta", fontsize=8)
    top.set_title(
        f"Curva P-Q; a trazos, obligatoria ±{obligatory:.0f} Mvar", fontsize=9, loc="left"
    )
    q_values = [r["q_poi_mvar"] for r in curve]
    top.set_ylim(min(q_values) * _HEADROOM, max(q_values) * _HEADROOM)
    top.legend(fontsize=7, frameon=False, loc="upper left", ncols=2)

    months = [row["month"] for row in payload["months"]["tr"]]
    for offset, key, colour, label in (
        (-_BAR_WIDTH / 2, "tr", _BLUE, "Consigna en tiempo real"),
        (_BAR_WIDTH / 2, "fixed", _ORANGE, "Consigna fija"),
    ):
        values = [row["net_eur"] / 1000.0 for row in payload["months"][key]]
        total = payload["totals"][key]["net_eur"] / 1000.0
        positions = [i + offset for i in range(len(months))]
        bottom.bar(
            positions, values, width=_BAR_WIDTH, color=colour, label=f"{label}: {total:.0f} k€/año"
        )
    bottom.set_xticks(range(len(months)), [f"{m[5:]}/{m[2:4]}" for m in months], rotation=45)
    bottom.set_ylabel("Neto (miles de €)", fontsize=8)
    bottom.set_title("Ingreso potencial menos pérdidas añadidas", fontsize=9, loc="left")
    bottom.legend(fontsize=7, frameon=False, loc="upper left", bbox_to_anchor=(0.0, _LEGEND_Y))
    for axis in (top, bottom):
        axis.tick_params(labelsize=7, colors=_MUTED)
        axis.grid(color=_GRID, lw=_GRID_WIDTH)
        axis.set_axisbelow(True)
        for side in ("top", "right"):
            axis.spines[side].set_visible(False)
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, dpi=_DPI)
    plt.close(fig)


def write_voltage_post(payload: dict[str, Any], *, out_dir: Path = DEFAULT_POST_DIR) -> Path:
    """``post-data.json`` (figures of the artifact, not recomputed) and the figure."""
    out_dir.mkdir(parents=True, exist_ok=True)
    keep = (
        "label",
        "period_start_local",
        "period_end_local",
        "q_obligatory_mvar",
        "u_ref_kv",
        "totals",
        "sensitivity",
        "assumptions",
        "engine_version",
        "registry_hash",
        "parameters_sha256",
        "disclaimer",
    )
    data = {key: payload[key] for key in keep}
    data["attribution"] = (
        "Basado en datos de la Agencia Estatal Boletín Oficial del Estado (https://www.boe.es)."
    )
    data["sources"] = ["https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-15127"]
    path = out_dir / "post-data.json"
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    path.write_text(text, encoding="utf-8", newline="\n")
    voltage_figure(payload, out_dir / FIGURE_NAME)
    return path
