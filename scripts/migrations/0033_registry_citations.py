# ruff: noqa: E501
"""ADR 0033: add `cites`, rename `section` to `locator`, consolidated BOE urls, rationales.

One-off, deterministic and idempotent. It edits the YAML as text so comments and layout survive,
and refuses to write if any key, value or unit would change (registry_hash before == after).

    uv run --directory engine python ../scripts/migrations/0033_registry_citations.py [--check]
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import yaml

from vega.registry.check import registry_hash

ROOT = Path(__file__).resolve().parents[2]
DIRS = [ROOT / "data" / "registry", ROOT / "data" / "regulation", ROOT / "data" / "dynamics"]

ACT = "https://www.boe.es/buscar/act.php?id="
BLAST_URL = (
    "https://github.com/NatLabRockies/BLAST-Lite/blob/fdd0c778de5714a45ad4b512cc5328bd426c0341/"
    "blast/models/lfp_gr_250AhPrismatic_2019.py#L96-L109"
)

# Old source_url -> (cites, new source_url or None to keep it).
BY_URL: dict[str, tuple[list[str], str | None]] = {
    "https://www.boe.es/eli/es/o/2020/07/16/ted749": (
        ["boe-a-2020-8965"],
        ACT + "BOE-A-2020-8965#ai",
    ),
    "https://www.boe.es/boe/dias/2020/08/01/pdfs/BOE-A-2020-8965.pdf": (
        ["boe-a-2020-8965"],
        ACT + "BOE-A-2020-8965#ai",
    ),
    "https://raw.githubusercontent.com/NatLabRockies/BLAST-Lite/main/blast/models/lfp_gr_250AhPrismatic_2019.py": (
        ["blast-lite", "gasper2023"],
        BLAST_URL,
    ),
    "https://www.ree.es/sites/default/files/gallery/especificacion-tecnica-capacidades-grid-forming-et-gfm-2025-11.pdf": (
        ["ree-etgfm-2025"],
        None,
    ),
    "https://arxiv.org/abs/1802.01502": (["thurner2018sc", "iec-60909-0-2016"], None),
    "https://www.boe.es/eli/es/rd/2026/11/26/1064": (
        ["boe-a-2026-24926"],
        ACT + "BOE-A-2026-24926#av",
    ),
    "https://www.endesa.com/es/prensa/sala-de-prensa/noticias/transicion-energetica/renovables/construccion-proyectos-baterias-litio-plantas-solares": (
        ["endesa-2026-ardila"],
        None,
    ),
    "https://www.boe.es/boe/dias/2026/10/20/pdfs/BOE-B-2026-34144.pdf": (
        ["boe-b-2026-34144"],
        None,
    ),
    "https://www.boe.es/boe/dias/2026/07/09/pdfs/BOE-B-2026-23608.pdf": (
        ["boe-b-2026-23608"],
        None,
    ),
    "https://www.energyglobal.com/energy-storage/05102026/zelestra-and-edp-expand-hybrid-solar-plus-storage-partnership-in-spain/": (
        ["energyglobal-2026-zelestra"],
        None,
    ),
    "https://www.catl.com/en/news/6232.html": (["fabricante-2024-contenedor-lfp"], None),
    "https://www.sungrowpower.com/en/newsdetail/6491": (["fabricante-2025-plataforma-bess"], None),
    "https://www.boe.es/eli/es/rd/2020/12/29/1183": (
        ["boe-a-2020-17278"],
        ACT + "BOE-A-2020-17278#a2-9",
    ),
    "https://www.boe.es/eli/es/o/2026/02/09/ted82": (
        ["boe-a-2026-3213"],
        "https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-3213",
    ),
    "https://www.boe.es/eli/es/rd/2025/11/05/997": (
        ["boe-a-2025-22434"],
        ACT + "BOE-A-2025-22434#a5",
    ),
    "https://www.boe.es/eli/es/rd/2026/02/11/88": (["boe-a-2026-3212"], ACT + "BOE-A-2026-3212#a1"),
    "https://www.boe.es/eli/es/rdl/2026/03/20/7": (["boe-a-2026-6544"], ACT + "BOE-A-2026-6544"),
    "https://www.boe.es/diario_boe/txt.php?id=BOE-A-2026-15127": (["boe-a-2026-15127"], None),
    "https://www.boe.es/eli/es/o/2026/09/15/ted966": (
        ["boe-a-2026-19329"],
        ACT + "BOE-A-2026-19329#a1",
    ),
}

# Keys that cite the whole norm (value = BOE id): consolidated url without a block anchor.
WHOLE_NORM = {
    "regulation.ted_749_2020_code": ACT + "BOE-A-2020-8965",
    "regulation.rd_1064_2026_code": ACT + "BOE-A-2026-24926",
}
_SCENE = (
    "Cota del modelo 3D: solo da forma a la escena (assets-src o apps/web); ningún cálculo del motor "
    "la lee. Se eligió para que la pieza se lea a escala junto a las demás. No se da rango: saldría de "
    "fichas de fabricante, que el proyecto no usa (CLAUDE.md, regla 5)."
)
_LAYOUT = (
    "Distancia de implantación que usa vega.layout.geometry para trazar la planta. La real la fijan el "
    "proyecto y la normativa local, que esta planta ficticia no tiene; por eso no hay fuente ni rango."
)
_SYS = (
    "Parámetro del sistema equivalente reducido de la ADR 0011, que no modela ninguna red real: es un "
    "valor de orden de magnitud para el modelo genérico de ANDES. El rango plausible está en "
    "typical_range y tampoco está verificado."
)
_TUNE = (
    "Ajuste del modelo genérico de ANDES (ADR 0011) elegido para que la simulación RMS sea estable; no "
    "reproduce el ajuste de ningún equipo real. El rango plausible está en typical_range y tampoco "
    "está verificado."
)
_GRID = (
    "La planta es ficticia y su punto de conexión no tiene potencia de cortocircuito publicada; el valor "
    "ilustra {what} en 220 kV (ADR 0005). El rango plausible está en typical_range y no está verificado."
)
RATIONALE_EXACT = {
    "bess.thermal_ambient_coupling_ratio": (
        "Sensibilidad del modelo térmico simplificado de la batería; no hay dato público para esta clase "
        "de producto. El rango plausible está en typical_range y no está verificado."
    ),
    "dynamics.contingency_trip_mw": (
        "Escenario elegido en la ADR 0011: una pérdida de generación del tamaño del acceso de la planta, "
        "para que el evento se lea a la escala de la planta. No describe ningún incidente real. El rango "
        "plausible está en typical_range."
    ),
    "dynamics.bess_initial_power_mw": (
        "Punto de partida del escenario (ADR 0011): la batería a media potencia deja margen para subir y "
        "bajar. Es una elección de escenario, no un dato. El rango plausible está en typical_range."
    ),
    "grid.scr_normal_ratio": _GRID.format(what="una red normal"),
    "grid.scr_weak_ratio": _GRID.format(what="una red débil"),
    "grid.x_over_r_ratio": _GRID.format(what="la relación X/R de un equivalente de red típico"),
}


def rationale_for(key: str) -> str | None:
    if key in RATIONALE_EXACT:
        return RATIONALE_EXACT[key]
    if key.startswith("asset."):
        return _SCENE
    if key.startswith("layout."):
        return _LAYOUT
    if key.startswith("dynamics.sys_equiv_"):
        return _SYS
    if key.startswith(("dynamics.gfm_", "dynamics.gfl_")):
        return _TUNE
    return None


BLOCK = re.compile(r"(?m)^(?=[a-z][a-z0-9_]*\.[a-z0-9_.]+:\s*$)")


def _flow(ids: list[str]) -> str:
    return "[" + ", ".join(ids) + "]"


def migrate_block(block: str) -> str:
    lines = block.split("\n")
    key = lines[0].rstrip(":").strip()
    body = yaml.safe_load(block)[key]
    out: list[str] = []
    url = body.get("source_url")
    cites, new_url = BY_URL.get(url, ([], None)) if url else ([], None)
    if key in WHOLE_NORM:
        new_url = WHOLE_NORM[key]
    if "TED/82/2026" in str(body.get("section", "")) and "boe-a-2026-3213" not in cites:
        cites = [*cites, "boe-a-2026-3213"]
    has_cites = any(line.startswith("  cites:") for line in lines)
    for line in lines:
        if line.startswith("  section:"):
            line = "  locator:" + line[len("  section:") :]
        if line.startswith("  source_url:") and new_url:
            line = f"  source_url: {new_url}"
        if (
            line.startswith("  verified:")
            and body.get("kind") == "illustrative"
            and not body.get("rationale")
        ):
            text = rationale_for(key)
            if text:
                out.append(f"  rationale: {json.dumps(text, ensure_ascii=False)}")
        out.append(line)
        if line.startswith("  source_url:") and cites and not has_cites:
            out.append(f"  cites: {_flow(cites)}")
    if url and url.startswith("https://raw.githubusercontent.com/NatLabRockies/BLAST-Lite"):
        out = [
            "  locator: Lfp_Gr_250AhPrismatic._params_life, líneas 96" + chr(0x2013) + "109 del commit fdd0c77"
            if x.startswith("  locator:")
            else x
            for x in out
        ]
    return "\n".join(out)


def migrate_text(text: str) -> str:
    parts = BLOCK.split(text)
    return parts[0] + "".join(migrate_block(p) for p in parts[1:])


def main(argv: list[str]) -> int:
    check_only = "--check" in argv
    for d in DIRS:
        files = sorted(d.glob("*.yaml"))
        before = registry_hash(files, d)
        new_texts = {}
        for f in files:
            old = f.read_text(encoding="utf-8")
            new = migrate_text(old)
            parsed_old = {
                k: (v.get("value"), v.get("unit")) for k, v in (yaml.safe_load(old) or {}).items()
            }
            parsed_new = {
                k: (v.get("value"), v.get("unit")) for k, v in (yaml.safe_load(new) or {}).items()
            }
            if parsed_old != parsed_new:
                print(f"ABORT {f}: a key, value or unit would change", file=sys.stderr)
                return 1
            new_texts[f] = new
        if check_only:
            print(d.name, "ok", before)
            continue
        for f, new in new_texts.items():
            f.write_text(new, encoding="utf-8", newline="\n")
        after = registry_hash(files, d)
        if after != before:
            print(f"ABORT {d}: registry_hash changed {before} -> {after}", file=sys.stderr)
            return 1
        print(d.name, "registry_hash unchanged", after)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
