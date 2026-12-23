"""Slow runs that several tests look at, made once per session."""

from __future__ import annotations

import copy
import hashlib
import inspect
import json
from collections.abc import Callable
from typing import Any

import numpy as np
import pandas as pd


def _digest(value: Any) -> str:
    if isinstance(value, pd.DataFrame | pd.Series):
        return value.to_csv()
    if isinstance(value, np.ndarray):
        return value.tobytes().hex()
    if isinstance(value, dict | list | tuple):
        return json.dumps(value, sort_keys=True, default=str)
    return repr(value)


class SharedRuns:
    """Results of slow, deterministic runs, kept for the whole session.

    The key covers the function and every input, so a test that changes one gets its own run. Each
    caller receives a copy. A test about repeating a run must call the function itself.
    """

    def __init__(self) -> None:
        self._results: dict[str, Any] = {}

    def once[**P, T](self, function: Callable[P, T]) -> Callable[P, T]:
        signature = inspect.signature(function)

        def run(*args: P.args, **kwargs: P.kwargs) -> T:
            bound = signature.bind(*args, **kwargs)
            bound.apply_defaults()
            inputs = "\0".join(f"{k}={_digest(v)}" for k, v in sorted(bound.arguments.items()))
            name = f"{function.__module__}.{function.__qualname__}"
            key = hashlib.sha256(f"{name}\0{inputs}".encode()).hexdigest()
            if key not in self._results:
                self._results[key] = function(*args, **kwargs)
            result: T = copy.deepcopy(self._results[key])
            return result

        return run
