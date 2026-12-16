"""Offline tests for scripts/check_vigencia.py (phase 4.1); no network."""

import copy
import importlib.util
import json
import sys
from datetime import date
from pathlib import Path
from types import ModuleType
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts" / "check_vigencia.py"
SCHEMA = json.loads((ROOT / "packages" / "schema" / "vigencia.v1.schema.json").read_text("utf-8"))
TODAY = date(2026, 12, 16)


def _load() -> ModuleType:
    spec = importlib.util.spec_from_file_location("check_vigencia", SCRIPT)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules["check_vigencia"] = module
    spec.loader.exec_module(module)
    return module


cv = _load()


def _norma(
    boe_id: str, updated: str, cambios: list[dict[str, Any]] | None = None
) -> dict[str, Any]:
    return {
        "id": boe_id,
        "numero_oficial": None,
        "titulo": None,
        "rango": None,
        "url_eli": None,
        "url_html_consolidada": f"https://www.boe.es/buscar/act.php?id={boe_id}",
        "fecha_actualizacion": updated,
        "estado_consolidacion": "Finalizado",
        "vigencia_agotada": False,
        "derogada": False,
        "estatus_derogacion": "N",
        "cambios": cambios or [],
    }


def _doc(*normas: dict[str, Any], checked: str = "2026-12-14") -> dict[str, Any]:
    return {
        "contrato": "radar-normativo/vigencia",
        "version_contrato": "1.0.0",
        "comprobado_el": checked,
        "fuente": "API de legislación consolidada del BOE",
        "aviso": "Texto consolidado: carácter meramente informativo.",
        "normas": list(normas),
    }


CITED = [
    cv.CitedNorm("boe-a-2020-17278", "BOE-A-2020-17278", "RD 1183/2020", "2026-11-27"),
    cv.CitedNorm("boe-a-2026-3213", "BOE-A-2026-3213", "TED/82/2026", None),
]


def test_reads_the_cited_norms_of_the_real_bibliography() -> None:
    import yaml

    bib = yaml.safe_load((ROOT / "data" / "bibliography" / "references.yaml").read_text("utf-8"))
    cited = {n.boe_id: n for n in cv.cited_norms(bib)}
    assert cited["BOE-A-2020-17278"].consolidated_on == "2026-11-27"
    assert cited["BOE-A-2026-15127"].consolidated_on is None  # resolution, no consolidated text


def test_same_version_is_not_a_finding() -> None:
    report = cv.compare(CITED, _doc(_norma("BOE-A-2020-17278", "2026-11-27")), TODAY, 14)
    assert report.findings == 0
    assert [n.boe_id for n in report.not_consolidated] == ["BOE-A-2026-3213"]


def test_newer_consolidated_text_lists_the_amending_norms_since_then() -> None:
    cambios = [
        {
            "id_norma": "BOE-A-2026-24924",
            "fecha_publicacion": "2026-11-27",
            "fecha_vigencia": None,
            "bloques": [],
        },
        {
            "id_norma": "BOE-A-2026-99999",
            "fecha_publicacion": "2026-12-10",
            "fecha_vigencia": "2026-12-11",
            "bloques": [{"id": "a2-9", "titulo": "Artículo 27"}],
        },
    ]
    doc = _doc(_norma("BOE-A-2020-17278", "2026-12-10", cambios))
    report = cv.compare(CITED, doc, TODAY, 14)
    assert report.findings == 1
    [(_, _, since)] = report.newer
    assert [c["id_norma"] for c in since] == ["BOE-A-2026-99999"]
    assert "Artículo 27" in cv.render(report, doc, "test")


def test_derogated_unwatched_and_stale_are_findings() -> None:
    gone = _norma("BOE-A-2020-17278", "2026-11-27") | {"derogada": True, "estatus_derogacion": "S"}
    report = cv.compare(CITED, _doc(gone, checked="2026-11-01"), TODAY, 14)
    assert len(report.repealed) == 1 and report.stale is not None
    report = cv.compare(CITED, _doc(), TODAY, 14)
    assert [n.boe_id for n in report.unwatched] == ["BOE-A-2020-17278"]


def test_schema_accepts_a_valid_contract_and_rejects_drift() -> None:
    doc = _doc(_norma("BOE-A-2020-17278", "2026-11-27"))
    assert cv.validate_contract(doc, SCHEMA) == []
    for broken in (
        doc | {"version_contrato": "2.0.0"},
        doc | {"contrato": "otro"},
        doc | {"extra": 1},
        {k: v for k, v in doc.items() if k != "normas"},
    ):
        assert cv.validate_contract(broken, SCHEMA)
    bad = copy.deepcopy(doc)
    bad["normas"][0]["derogada"] = "N"
    assert cv.validate_contract(bad, SCHEMA)


@pytest.mark.parametrize(
    ("doc", "code"),
    [
        (_doc(_norma("BOE-A-2020-17278", "2026-11-27")), 0),
        (_doc(_norma("BOE-A-2020-17278", "2026-12-10")), 1),
        (_doc() | {"version_contrato": "2.0.0"}, 2),
    ],
)
def test_exit_codes(tmp_path: Path, doc: dict[str, Any], code: int) -> None:
    src = tmp_path / "vigencia.json"
    src.write_text(json.dumps(doc), encoding="utf-8")
    out = tmp_path / "report.md"
    args = ["--source", str(src), "--out", str(out), "--today", TODAY.isoformat()]
    # Only the real bibliography's other watched norms differ; give them a matching entry each.
    if code != 2:
        bib_doc = json.loads(src.read_text("utf-8"))
        import yaml

        bib = yaml.safe_load(
            (ROOT / "data" / "bibliography" / "references.yaml").read_text("utf-8")
        )
        for norm in cv.cited_norms(bib):
            if norm.consolidated_on and norm.boe_id != "BOE-A-2020-17278":
                bib_doc["normas"].append(_norma(norm.boe_id, norm.consolidated_on))
        src.write_text(json.dumps(bib_doc), encoding="utf-8")
    assert cv.main(args) == code
    assert out.exists()
