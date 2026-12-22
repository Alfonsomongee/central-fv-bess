"""What this machine can run: Python, dependencies, solver, extras and keys (``vega doctor``).

Only the standard library is imported at the top, so it answers even when Windows Smart App
Control blocks a compiled wheel (CLAUDE.md). It never prints the value of a key, and it does not
read ``.env``: it says what the process has in its environment.
"""

from __future__ import annotations

import importlib
import importlib.metadata
import os
import platform
import re
import sys
from dataclasses import dataclass
from typing import Literal

from vega.defaults import DEFAULT_REGISTRY_DIR

Status = Literal["ok", "missing", "failed"]

#: Every key the engine can read, and what it is for. None is needed to simulate.
KEYS: dict[str, str] = {
    "SUPABASE_URL": "the copy of the daily ledger (run real-days --sync-supabase)",
    "SUPABASE_SERVICE_ROLE_KEY": "the copy of the daily ledger (run real-days --sync-supabase)",
    "AEMET_API_KEY": "the cross-check of the weather inputs (ADR 0040)",
    "CAMS_ADS_KEY": "the cross-check of the weather inputs (ADR 0040)",
    "ENTSOE_API_KEY": "the cross-check of the prices (ADR 0040)",
}

_EXTRAS = {
    "dynamics": "the RMS events (run event, dip)",
    "validation": "the CAMS radiation cross-check (ADR 0040)",
}
# Distributions whose import name is not their own name.
_MODULES = {"pyyaml": "yaml"}
_BLOCKED_HINT = (
    "; if Windows blocks it, Smart App Control does not trust that wheel: see CLAUDE.md, Stack"
)


@dataclass(frozen=True)
class Check:
    name: str
    #: ``missing`` is something optional that is not there; only ``failed`` prevents simulating.
    status: Status
    detail: str


def _failure(exc: BaseException) -> str:
    text = str(exc).splitlines()[0] if str(exc) else type(exc).__name__
    return text + (_BLOCKED_HINT if "DLL" in text else "")


def _requirements() -> list[tuple[str, str | None]]:
    """``(distribution, extra)`` of the dependencies declared in ``pyproject.toml``."""
    found: list[tuple[str, str | None]] = []
    for line in importlib.metadata.requires("vega") or []:
        name = re.match(r"[A-Za-z0-9._-]+", line)
        extra = re.search(r"extra == ['\"]([^'\"]+)", line)
        if name:
            found.append((name[0], extra[1] if extra else None))
    return found


def _python() -> Check:
    needed = importlib.metadata.metadata("vega")["Requires-Python"]
    bounds = re.findall(r"(>=|<)\s*(\d+)\.(\d+)", needed)
    here = sys.version_info[:2]
    fits = all(
        here >= (int(major), int(minor)) if sign == ">=" else here < (int(major), int(minor))
        for sign, major, minor in bounds
    )
    detail = f"{platform.python_version()} on {platform.system()} (needs {needed})"
    return Check("python", "ok" if fits else "failed", detail)


def _dependency(name: str, extra: str | None) -> Check:
    try:
        importlib.import_module(_MODULES.get(name, name))
        version = importlib.metadata.version(name)
    except Exception as exc:  # a broken wheel can raise anything while it is imported
        if extra is None:
            return Check(name, "failed", _failure(exc))
        how = f"optional, for {_EXTRAS[extra]}: uv sync --directory engine --extra {extra}"
        absent = isinstance(exc, ModuleNotFoundError)
        return Check(name, "missing", how if absent else f"{how} ({_failure(exc)})")
    return Check(name, "ok", version)


def _solver() -> Check:
    """HiGHS through SciPy, as the engine calls it: the largest integer with 2x <= 5.

    References:
        [scipy-1.16] scipy.optimize.milp
        [huangfu2018] HiGHS, el resolvedor que usa milp
    """
    try:
        from scipy.optimize import LinearConstraint, milp

        result = milp(c=[-1], integrality=[1], constraints=LinearConstraint([[2]], ub=5))
        solved = bool(result.success) and round(float(result.x[0])) == 2
    except Exception as exc:
        return Check("HiGHS", "failed", _failure(exc))
    detail = "solves a test problem through scipy.optimize.milp"
    return Check("HiGHS", "ok", detail) if solved else Check("HiGHS", "failed", result.message)


def _repository() -> Check:
    found = len(list(DEFAULT_REGISTRY_DIR.glob("*.yaml")))
    detail = f"{found} files in {DEFAULT_REGISTRY_DIR}"
    return Check("registry", "ok" if found else "failed", detail)


def _keys() -> list[Check]:
    return [
        Check(name, "ok" if os.environ.get(name, "").strip() else "missing", f"optional, for {use}")
        for name, use in KEYS.items()
    ]


def diagnose() -> list[Check]:
    return [
        _python(),
        _repository(),
        *(_dependency(name, extra) for name, extra in _requirements()),
        _solver(),
        *_keys(),
    ]
