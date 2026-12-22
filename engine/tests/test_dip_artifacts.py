"""The published dip cases match their inputs: registry, parameters and post material."""

from __future__ import annotations

import json

import pytest

from vega.defaults import REPO_ROOT
from vega.registry.check import load_registry

_RUNS = REPO_ROOT / "apps" / "web" / "public" / "runs"
_POST = REPO_ROOT / "docs" / "devlog" / "huecos-de-tension" / "post-data.json"
_EVENTS = ("event-dip", "event-dip-weak-grid")


def _manifest(event_id: str) -> dict[str, object]:
    text = (_RUNS / f"{event_id}.manifest.json").read_text(encoding="utf-8")
    loaded: dict[str, object] = json.loads(text)
    return loaded


@pytest.mark.parametrize("event_id", _EVENTS)
def test_artifacts_were_built_from_the_committed_inputs(event_id: str) -> None:
    manifest = _manifest(event_id)
    assert manifest["registry_hash"] == load_registry().registry_hash
    assert (
        manifest["parameters_sha256"]
        == load_registry(REPO_ROOT / "data" / "dynamics").registry_hash
    )
    assert (_RUNS / f"{event_id}.parquet").is_file()


def test_post_data_repeats_the_manifests() -> None:
    post = json.loads(_POST.read_text(encoding="utf-8"))
    assert [c["event_id"] for c in post["cases"]] == list(_EVENTS)
    assert [c["kpis"] for c in post["cases"]] == [_manifest(e)["kpis"] for e in _EVENTS]
    assert _POST.with_name("hueco-de-tension.png").is_file()
