"""The published ERNI scenario matches its inputs: data file, registry and post material."""

from __future__ import annotations

import hashlib
import json

from vega.defaults import DEFAULT_ERNI_CSV, DEFAULT_ERNI_DIR, DEFAULT_PUBLIC_DIR
from vega.registry.check import load_registry
from vega.sim.annual import DEFAULT_YEAR_END, DEFAULT_YEAR_START
from vega.sim.erni import load_erni_series

_ARTIFACT = DEFAULT_ERNI_DIR / "year_erni.json"
_POST = DEFAULT_ERNI_DIR / "post-data.json"


def test_the_study_is_not_served_with_the_web() -> None:
    """ESIOS bulletins are for information only, without redistribution (ADR 0029)."""
    assert _ARTIFACT.is_file()
    assert not [p for p in DEFAULT_PUBLIC_DIR.rglob("*") if "erni" in p.name]


def test_artifact_was_built_from_the_committed_data_and_registry() -> None:
    manifest = json.loads(_ARTIFACT.read_text(encoding="utf-8"))["manifest"]
    # Line endings differ between checkouts; the series is compared as text with LF.
    csv = DEFAULT_ERNI_CSV.read_bytes().replace(b"\r\n", b"\n")
    assert manifest["erni_data"]["sha256"] == hashlib.sha256(csv).hexdigest()
    assert manifest["registry_hash"] == load_registry().registry_hash


def test_months_match_the_series_and_partial_data_is_labelled() -> None:
    data = json.loads(_ARTIFACT.read_text(encoding="utf-8"))
    series = load_erni_series(DEFAULT_ERNI_CSV, DEFAULT_YEAR_START, DEFAULT_YEAR_END)
    assert [m["status"] for m in data["months"]] == list(series["status"])
    pending = [m["month"] for m in data["months"] if m["status"] == "pending"]
    assert data["manifest"]["months_pending"] == pending
    assert (data["manifest"]["data_label"] is None) == (not pending)


def test_post_data_repeats_the_artifact() -> None:
    data = json.loads(_ARTIFACT.read_text(encoding="utf-8"))
    post = json.loads(_POST.read_text(encoding="utf-8"))
    assert post["data_label"] == data["manifest"]["data_label"]
    assert post["sources"]["erni"] == data["manifest"]["erni_data"]
    assert [m["curtailed_mwh"] for m in post["months"]] == [
        m["pv_only_lost_mwh"] for m in data["months"]
    ]
    assert [m["rescued_mwh"] for m in post["months"]] == [m["rescued_mwh"] for m in data["months"]]
    assert _POST.with_name("erni-mensual.png").is_file()
