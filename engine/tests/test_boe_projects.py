"""BOE-B hybridisation projects (ADR 0036): data file rules and the verified-only export."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import yaml

from vega.defaults import DEFAULT_BOE_PROJECTS_JSON_PATH, DEFAULT_BOE_PROJECTS_PATH
from vega.references.boe import (
    export_boe_projects,
    load_boe_projects,
)


def _row(**over: Any) -> dict[str, Any]:
    row: dict[str, Any] = {
        "notice": "BOE-B-2026-36301",
        "published_on": "2026-11-06",
        "pdf_url": "https://www.boe.es/boe/dias/2026/11/06/pdfs/BOE-B-2026-36301.pdf",
        "province": "Soria",
        "municipality": "Fuentestrún",
        "bess_name": "Módulo",
        "pv_name": "Planta",
        "pv_mw": {"value": 34.8, "page": 58908, "quote": "(34,8 MW de potencia instalada)"},
        "bess_mw": {"value": 30, "page": 58909, "quote": "Potencia instalada: 30,00 MW"},
        "bess_mwh": {
            "value": 120,
            "basis": "util",
            "page": 58909,
            "quote": "Capacidad útil: 120,00 MWh",
        },
        "access_mw": {
            "value": 30,
            "page": 58909,
            "quote": "limitada a 30,00 MW, capacidad de acceso concedida",
        },
        "extracted_by": "test",
        "extracted_on": "2026-12-16",
        "verified": False,
    }
    row.update(over)
    return row


def _load(tmp_path: Path, rows: dict[str, Any]) -> Any:
    path = tmp_path / "boe.yaml"
    path.write_text(yaml.safe_dump(rows, allow_unicode=True), encoding="utf-8")
    return load_boe_projects(path)


def _messages(result: Any) -> list[str]:
    return [i.message for i in result.issues]


def test_repository_file_is_clean() -> None:
    result = load_boe_projects()
    assert result.ok, [str(i) for i in result.issues]
    assert len(result.projects) >= 1


def test_published_json_is_current() -> None:
    published = json.loads(DEFAULT_BOE_PROJECTS_JSON_PATH.read_text(encoding="utf-8"))
    assert published == export_boe_projects(load_boe_projects(DEFAULT_BOE_PROJECTS_PATH))


def test_good_row_passes(tmp_path: Path) -> None:
    assert _load(tmp_path, {"trevago": _row()}).ok


def test_value_must_appear_in_its_quote(tmp_path: Path) -> None:
    bad = _row(bess_mw={"value": 31, "page": 58909, "quote": "Potencia instalada: 30,00 MW"})
    assert any("does not appear" in m for m in _messages(_load(tmp_path, {"tv": bad})))


def test_kwh_quote_matches_mwh_value(tmp_path: Path) -> None:
    row = _row(
        bess_mwh={
            "value": 128.592,
            "basis": "nominal",
            "page": 1,
            "quote": "Capacidad: 128.592 kWh (4 horas)",
        }
    )
    assert _load(tmp_path, {"tv": row}).ok


def test_brand_in_quote_is_rejected(tmp_path: Path) -> None:
    bad = _row(
        bess_mwh={
            "value": 120,
            "basis": "util",
            "page": 1,
            "quote": "120 MWh en contenedores Sungrow",
        }
    )
    assert any("brand" in m for m in _messages(_load(tmp_path, {"tv": bad})))


def test_long_quote_is_rejected(tmp_path: Path) -> None:
    long_quote = "Potencia instalada: 30,00 MW " + "palabra " * 30
    bad = _row(bess_mw={"value": 30, "page": 1, "quote": long_quote})
    assert any("longer than" in m for m in _messages(_load(tmp_path, {"tv": bad})))


def test_pdf_must_belong_to_the_notice(tmp_path: Path) -> None:
    bad = _row(pdf_url="https://www.boe.es/boe/dias/2026/11/06/pdfs/BOE-B-2026-36324.pdf")
    assert any("own PDF" in m for m in _messages(_load(tmp_path, {"tv": bad})))


def test_verified_needs_who_and_when(tmp_path: Path) -> None:
    assert any("verified_by" in m for m in _messages(_load(tmp_path, {"tv": _row(verified=True)})))


def test_export_publishes_only_verified_rows(tmp_path: Path) -> None:
    rows = {
        "a": _row(),
        "b": _row(verified=True, verified_by="author", verified_on="2026-12-17"),
    }
    doc = export_boe_projects(_load(tmp_path, rows))
    assert doc["candidates"] == 2
    assert doc["verified"] == 1
    assert [p["id"] for p in doc["projects"]] == ["b"]
    assert "quote" not in json.dumps(doc)
