"""Satellite radiation at its own step, resampled to quarters of an hour (ADR 0047).

With ``temporal_resolution=native`` the Satellite Radiation API answers at the step of the product:
10 minutes for MTG. The value labelled ``t`` is the mean over ``[t - 10 min, t]``, as the hourly one
is the mean over ``[t - 1 h, t]`` (https://open-meteo.com/en/docs/satellite-radiation-api).

Three values of 10 minutes cover two quarters of an hour, and the middle one belongs half to each,
so the energy of every half hour is the same before and after (VALIDATION §2.13).

References:
    [open-meteo] Satellite Radiation API
"""

from __future__ import annotations

from typing import Any, Literal

import numpy as np
import pandas as pd

QUARTER_MIN = 15

#: Why a day uses hourly radiation although it asked for the native one.
FallbackReason = Literal[
    "request_failed", "invalid_payload", "unsupported_step", "incomplete", "implausible"
]


class NativeUnavailableError(RuntimeError):
    """The native series cannot be used; ``reason`` goes to the manifest."""

    def __init__(self, reason: FallbackReason, detail: str) -> None:
        super().__init__(f"{reason}: {detail}")
        self.reason: FallbackReason = reason


def step_minutes(labels: pd.DatetimeIndex) -> int:
    """Step of a regular series; raises if it is irregular or it has no quarters of its own."""
    steps = set(np.diff(labels.asi8))
    if len(steps) != 1:
        raise NativeUnavailableError("unsupported_step", f"{len(steps)} different steps")
    step = pd.Timedelta(int(steps.pop()), unit=labels.unit)
    for minutes in (10, QUARTER_MIN):
        if step == pd.Timedelta(minutes=minutes):
            return minutes
    raise NativeUnavailableError("unsupported_step", f"step of {step}")


def to_quarters(native: pd.DataFrame) -> pd.DataFrame:
    """Means over quarters of an hour from means over 10 or 15 minutes, conserving energy.

    ``native`` is indexed by the start of each interval. A quarter that needs a missing value is
    missing. Only whole half hours are returned.
    """
    index = pd.DatetimeIndex(native.index)
    if step_minutes(index) == QUARTER_MIN:
        return native.rename_axis("interval_start_utc")
    half_hours = index.floor("30min")
    first, last = half_hours[0], half_hours[-1] + pd.Timedelta(minutes=30)
    grid = pd.date_range(first, last, freq="10min", inclusive="left")
    # (half hours, three values of 10 min, columns)
    v = native.reindex(grid).to_numpy(dtype=float).reshape(-1, 3, native.shape[1])
    quarters = np.stack(
        [(2.0 * v[:, 0] + v[:, 1]), (v[:, 1] + 2.0 * v[:, 2])], axis=1
    ) / np.float64(3)
    return pd.DataFrame(
        quarters.reshape(-1, native.shape[1]),
        index=pd.date_range(first, last, freq="15min", inclusive="left", name="interval_start_utc"),
        columns=native.columns,
    )


def parse_native(payload: dict[str, Any], columns: dict[str, str]) -> tuple[pd.DataFrame, int]:
    """Native payload as ``columns`` indexed by the start of each interval, and its step (min)."""
    try:
        if payload.get("error") or payload.get("utc_offset_seconds", 0) != 0:
            raise ValueError("error or not UTC")
        series = payload["hourly"]
        labels = pd.DatetimeIndex(pd.to_datetime(series["time"], utc=True))
        frame = pd.DataFrame(
            {
                name: [float("nan") if x is None else float(x) for x in series[variable]]
                for variable, name in columns.items()
            },
            index=labels,
        )
    except (KeyError, TypeError, ValueError) as exc:
        raise NativeUnavailableError("invalid_payload", str(exc)) from exc
    if len(frame) < 2:
        raise NativeUnavailableError("incomplete", f"{len(frame)} values")
    step = step_minutes(labels)
    frame.index = labels - pd.Timedelta(minutes=step)
    return frame, step
