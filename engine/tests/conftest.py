"""Fixtures shared by several test modules."""

from __future__ import annotations

from collections.abc import Callable
from typing import Any, NoReturn

import pytest
import requests
from shared_runs import SharedRuns

from vega.sim import real_day
from vega.sim.launch_day import LaunchDayOutput, simulate_day


@pytest.fixture(autouse=True)
def _no_network(monkeypatch: pytest.MonkeyPatch) -> None:
    """A test that forgets to give a provider fails at once instead of downloading."""

    def refuse(method: str, url: str, **_: Any) -> NoReturn:
        raise AssertionError(f"a test tried to reach the network: {method} {url}")

    monkeypatch.setattr(requests, "request", refuse)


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
