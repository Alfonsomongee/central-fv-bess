# ruff: noqa: E501  (Markdown table printing)
"""Traceability audit: registry coverage, links, normative status and engine citations.

Measures; it does not judge. Writes ``scripts/audit/out/traceability.json`` and prints Markdown
tables for ``docs/AUDIT_TRAZABILIDAD_Y_ESTILO.md``.

Run (repo root):
    uv run --directory engine python ../scripts/audit/audit_traceability.py [--online]

``--online`` also checks that every external URL answers (one request per host per second,
GET with a 20 s timeout, no retries) and queries the BOE open-data API for each BOE-A id.
"""

from __future__ import annotations

import argparse
import ast
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "scripts" / "audit" / "out"
KINDS = ("normative", "market", "design", "illustrative")

# A `section` counts as a locator only if it points inside the source (article, page, table...).
LOCATOR_RE = re.compile(
    r"(art[íi]culo|art\.|anexo|annex|apartado|§|p[áa]g|page|p\.\s?\d|tabla|table|ec\.|eq\.|"
    r"ecuaci[óo]n|equation|figura|figure|fig\.|secci[óo]n|section|cl[áa]usula|clause|disposici[óo]n)",
    re.IGNORECASE,
)
URL_RE = re.compile(r"https?://[^\s\"'`<>)\]}|,]+")
BOE_ID_RE = re.compile(r"BOE-[AB]-\d{4}-\d+")
GH_BLOB_RE = re.compile(r"github\.com/[^/]+/[^/]+/(blob|tree)/([^/]+)/")
DOI_RE = re.compile(r"\b10\.\d{4,9}/[^\s\"'<>]+")

SCAN_DIRS = {
    "registry": (ROOT / "data" / "registry", ("*.yaml",)),
    "engine": (ROOT / "engine" / "vega", ("*.py",)),
    "web": (ROOT / "apps" / "web" / "src", ("*.ts", "*.tsx", "*.json")),
    "docs": (ROOT / "docs", ("*.md",)),
}


SATELLITES = (ROOT / "data" / "regulation", ROOT / "data" / "dynamics")


def load_registry(
    dirs: tuple[Path, ...] = (ROOT / "data" / "registry",),
) -> dict[str, dict[str, Any]]:
    params: dict[str, dict[str, Any]] = {}
    for path in sorted(p for d in dirs for p in d.glob("*.yaml")):
        data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
        for key, p in data.items():
            p = dict(p)
            p["_file"] = path.name
            params[key] = p
    return params


def registry_coverage(params: dict[str, dict[str, Any]]) -> dict[str, dict[str, int]]:
    cov: dict[str, dict[str, int]] = {}
    for kind in KINDS:
        sel = [p for p in params.values() if p["kind"] == kind]
        cov[kind] = {
            "total": len(sel),
            "source_url": sum(bool(p.get("source_url")) for p in sel),
            "section_any": sum(bool(p.get("section")) for p in sel),
            "locator": sum(bool(p.get("section") and LOCATOR_RE.search(p["section"])) for p in sel),
            "verified": sum(bool(p.get("verified")) for p in sel),
            "decided_in": sum(bool(p.get("decided_in")) for p in sel),
            "rationale": sum(bool(p.get("rationale")) for p in sel),
            "typical_range": sum(bool(p.get("typical_range")) for p in sel),
            "url_and_locator_and_verified": sum(
                bool(p.get("source_url"))
                and bool(p.get("section") and LOCATOR_RE.search(p["section"]))
                and bool(p.get("verified"))
                for p in sel
            ),
            "doi": sum(
                bool(DOI_RE.search(json.dumps(p, ensure_ascii=False, default=str))) for p in sel
            ),
        }
    return cov


def iter_files() -> list[tuple[str, Path]]:
    files: list[tuple[str, Path]] = []
    for area, (base, globs) in SCAN_DIRS.items():
        for g in globs:
            for f in base.rglob(g):
                if "node_modules" in f.parts or "__pycache__" in f.parts or "generated" in f.name:
                    continue
                if area == "docs" and ("devlog" in f.parts or "ux-brief" in f.parts):
                    continue
                files.append((area, f))
    return files


def link_inventory() -> dict[str, Any]:
    by_area: dict[str, Counter[str]] = defaultdict(Counter)
    urls: dict[str, set[str]] = defaultdict(set)
    gh_refs: Counter[str] = Counter()
    for area, f in iter_files():
        text = f.read_text(encoding="utf-8", errors="replace")
        for u in URL_RE.findall(text):
            u = u.rstrip(".;:")
            if "${" in u:  # template literal: count the pattern, not a URL
                by_area[area]["template"] += 1
            host = urllib.parse.urlparse(u).netloc
            by_area[area]["urls"] += 1
            m = GH_BLOB_RE.search(u)
            if m:
                ref = m.group(2)
                kind = (
                    "main"
                    if ref == "main"
                    else ("sha" if re.fullmatch(r"[0-9a-f]{7,40}", ref) else ref)
                )
                gh_refs[f"{area}:{kind}"] += 1
            if host:
                urls[u].add(str(f.relative_to(ROOT)).replace("\\", "/"))
        # Template-built GitHub links (`${REPO_URL}/blob/main/...`) are invisible to URL_RE.
        for m in re.finditer(r"REPO_URL\}/(blob|tree)/([A-Za-z0-9_.-]+)/", text):
            gh_refs[f"{area}:{'main' if m.group(2) == 'main' else 'sha'}(template)"] += 1
    return {
        "by_area": {a: dict(c) for a, c in by_area.items()},
        "github_refs": dict(gh_refs),
        "unique_urls": len(urls),
        "urls": {u: sorted(v) for u, v in sorted(urls.items())},
    }


def check_urls(urls: list[str]) -> dict[str, str]:
    """GET each URL once; one request per host per second; no retries."""
    last: dict[str, float] = {}
    status: dict[str, str] = {}
    for u in urls:
        if "${" in u or "{" in u or "localhost" in u or "example" in u:
            status[u] = "skipped"
            continue
        host = urllib.parse.urlparse(u).netloc
        wait = 1.0 - (time.monotonic() - last.get(host, 0.0))
        if wait > 0:
            time.sleep(wait)
        req = urllib.request.Request(u, headers={"User-Agent": "vega-link-audit/1.0 (+repo audit)"})
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                status[u] = str(r.status)
        except urllib.error.HTTPError as e:
            status[u] = str(e.code)
        except Exception as e:
            status[u] = type(e).__name__
        last[host] = time.monotonic()
    return status


def boe_status(ids: list[str]) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for boe_id in ids:
        url = f"https://www.boe.es/datosabiertos/api/legislacion-consolidada/id/{boe_id}/metadatos"
        req = urllib.request.Request(url, headers={"Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                d = json.load(r)["data"][0]
            out[boe_id] = {
                "titulo": d.get("titulo"),
                "fecha_actualizacion": d.get("fecha_actualizacion"),
                "vigencia_agotada": d.get("vigencia_agotada"),
                "derogada": d.get("estatus_derogacion"),
                "anulada": d.get("estatus_anulacion"),
                "consolidacion": (d.get("estado_consolidacion") or {}).get("texto"),
                "url_html_consolidada": d.get("url_html_consolidada"),
                "url_eli": d.get("url_eli"),
            }
        except urllib.error.HTTPError as e:
            out[boe_id] = {"error": f"HTTP {e.code} (no consolidated text)"}
        except Exception as e:
            out[boe_id] = {"error": type(e).__name__}
        time.sleep(1.0)
    return out


def boe_ids_by_file() -> dict[str, list[str]]:
    found: dict[str, set[str]] = defaultdict(set)
    for _, f in iter_files():
        for m in BOE_ID_RE.findall(f.read_text(encoding="utf-8", errors="replace")):
            found[m].add(str(f.relative_to(ROOT)).replace("\\", "/"))
    return {k: sorted(v) for k, v in sorted(found.items())}


def engine_citations() -> dict[str, Any]:
    """Functions in engine/vega with a `References:` block, URLs or DOIs in their docstring."""
    funcs = 0
    with_refs = 0
    with_url_or_doi = 0
    for f in (ROOT / "engine" / "vega").rglob("*.py"):
        if "__pycache__" in f.parts or "generated" in f.name:
            continue
        tree = ast.parse(f.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if isinstance(
                node, ast.FunctionDef | ast.AsyncFunctionDef
            ) and not node.name.startswith("_"):
                funcs += 1
                doc = ast.get_docstring(node) or ""
                with_refs += "References:" in doc
                with_url_or_doi += bool(URL_RE.search(doc) or DOI_RE.search(doc))
    return {
        "public_functions": funcs,
        "with_references_block": with_refs,
        "with_url_or_doi_in_docstring": with_url_or_doi,
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--online", action="store_true")
    args = ap.parse_args()

    params = load_registry()
    sat = load_registry(SATELLITES)
    result: dict[str, Any] = {
        "registry_total": len(params),
        "coverage": registry_coverage(params),
        "satellite_total": len(sat),
        "satellite_coverage": registry_coverage(sat),
        "links": link_inventory(),
        "boe_ids": boe_ids_by_file(),
        "engine": engine_citations(),
    }
    if args.online:
        result["url_status"] = check_urls(list(result["links"]["urls"]))
        result["boe_status"] = boe_status([i for i in result["boe_ids"] if i.startswith("BOE-A")])

    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "traceability.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8"
    )

    cov = result["coverage"]
    print(f"Registry: {result['registry_total']} parameters\n")
    print(
        "| kind | total | source_url | section | locator | verified | url+locator+verified | decided_in (ADR) | rationale | typical_range |"
    )
    print("|---|---|---|---|---|---|---|---|---|---|")
    for k in KINDS:
        c = cov[k]
        print(
            f"| {k} | {c['total']} | {c['source_url']} | {c['section_any']} | {c['locator']} | {c['verified']} | "
            f"{c['url_and_locator_and_verified']} | {c['decided_in']} | {c['rationale']} | {c['typical_range']} |"
        )
    print(
        f"\nOutside data/registry/ (data/regulation, data/dynamics): {result['satellite_total']} parameters"
    )
    for k in KINDS:
        c = result["satellite_coverage"][k]
        if c["total"]:
            print(
                f"| {k} | {c['total']} | {c['source_url']} | {c['section_any']} | {c['locator']} | {c['verified']} | {c['url_and_locator_and_verified']} | {c['decided_in']} |"
            )
    print("\nGitHub links by ref:", result["links"]["github_refs"])
    print("URLs by area:", result["links"]["by_area"], "unique:", result["links"]["unique_urls"])
    print("Engine:", result["engine"])
    if args.online:
        st = Counter(result["url_status"].values())
        print("URL status:", dict(st))
        for u, s in result["url_status"].items():
            if s not in ("200", "skipped"):
                print(f"  {s}  {u}")
        print("\n| BOE id | vigente | derogada | consolidación | actualizada |")
        print("|---|---|---|---|---|")
        for i, d in result["boe_status"].items():
            if "error" in d:
                print(f"| {i} | — | — | {d['error']} | — |")
            else:
                print(
                    f"| {i} | {'no' if d['vigencia_agotada'] == 'S' else 'sí'} | {d['derogada']} | "
                    f"{d['consolidacion']} | {d['fecha_actualizacion']} |"
                )
    return 0


if __name__ == "__main__":
    sys.exit(main())
