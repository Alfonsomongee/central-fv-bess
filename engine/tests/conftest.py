"""Fixtures shared by several test modules."""

from __future__ import annotations

import copy
import hashlib
import json
from collections.abc import Callable
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import pytest

from vega.sim import real_day
from vega.sim.launch_day import LaunchDayOutput, simulate_day


@pytest.fixture(scope="session")
def _simulated_days() -> dict[str, LaunchDayOutput]:
    return {}


@pytest.fixture
def simulate_once(
    monkeypatch: pytest.MonkeyPatch, _simulated_days: dict[str, LaunchDayOutput]
) -> Callable[..., LaunchDayOutput]:
    """Run the real ``simulate_day`` once per distinct input and hand out copies.

    A day takes about 20 s (192 power flows); several tests look at the same recorded days. The
    key covers every input, so a test that changes one gets its own simulation.
    """

    def digest(value: Any) -> str:
        if isinstance(value, pd.DataFrame):
            return value.to_csv(float_format="%.12g")
        if isinstance(value, np.ndarray):
            return value.tobytes().hex()
        if isinstance(value, Path):
            return str(value)
        return json.dumps(value, sort_keys=True, default=str)

    def simulate(**kwargs: Any) -> LaunchDayOutput:
        key = hashlib.sha256(
            "\0".join(f"{k}={digest(v)}" for k, v in sorted(kwargs.items())).encode()
        ).hexdigest()
        if key not in _simulated_days:
            _simulated_days[key] = simulate_day(**kwargs)
        out = _simulated_days[key]
        return LaunchDayOutput(out.date_iso, out.timeseries.copy(), copy.deepcopy(out.manifest))

    monkeypatch.setattr(real_day, "simulate_day", simulate)
    return simulate
