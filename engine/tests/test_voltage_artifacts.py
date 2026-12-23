"""The published voltage control run matches its inputs and its post material."""

from __future__ import annotations

import json

from vega.defaults import REPO_ROOT
from vega.grid.voltage_control import load_voltage_control_parameters
from vega.registry.check import load_registry

_RUN = REPO_ROOT / "apps" / "web" / "public" / "runs" / "voltage_control.json"
_POST = REPO_ROOT / "docs" / "devlog" / "control-de-tension" / "post-data.json"


def test_artifact_was_built_from_the_committed_inputs() -> None:
    run = json.loads(_RUN.read_text(encoding="utf-8"))
    assert run["registry_hash"] == load_registry().registry_hash
    assert run["parameters_sha256"] == load_voltage_control_parameters().sha256


def test_post_data_repeats_the_run() -> None:
    run = json.loads(_RUN.read_text(encoding="utf-8"))
    post = json.loads(_POST.read_text(encoding="utf-8"))
    assert post["totals"] == run["totals"]
    assert post["sensitivity"] == run["sensitivity"]
    assert _POST.with_name("control-de-tension.png").is_file()
