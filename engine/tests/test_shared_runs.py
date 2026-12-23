"""``SharedRuns`` must never hand a test the result of other inputs."""

from __future__ import annotations

import pandas as pd
from shared_runs import SharedRuns


def test_a_run_is_shared_only_between_equal_inputs() -> None:
    calls: list[float] = []

    def run(prices: pd.Series, *, step_s: float = 1.0) -> dict[str, float]:
        calls.append(step_s)
        return {"total": float(prices.sum()) * step_s}

    prices = pd.Series([0.1, 0.2])
    once = SharedRuns().once(run)
    first = once(prices)
    first["total"] = -1.0
    assert once(prices.copy(), step_s=1.0) == run(prices), "equal inputs, and a clean copy"
    calls.clear()
    once(prices)
    assert calls == []
    once(prices, step_s=0.5)
    once(prices + 1e-15)
    assert calls == [0.5, 1.0]
