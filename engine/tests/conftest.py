"""Fixtures shared by several test modules."""

from __future__ import annotations

from collections.abc import Callable

import pytest
from shared_runs import SharedRuns

from vega.sim import real_day
from vega.sim.launch_day import LaunchDayOutput, simulate_day


@pytest.fixture(scope="session")
def shared_runs() -> SharedRuns:
    return SharedRuns()


@pytest.fixture
def simulate_once(
    monkeypatch: pytest.MonkeyPatch, shared_runs: SharedRuns
) -> Callable[..., LaunchDayOutput]:
    """``simulate_day`` of the real days, run once per distinct day (192 power flows each)."""
    simulate = shared_runs.once(simulate_day)
    monkeypatch.setattr(real_day, "simulate_day", simulate)
    return simulate
