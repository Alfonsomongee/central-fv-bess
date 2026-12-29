"""Contracts of the published JSON files, generated from ``packages/schema`` (``pnpm schema:gen``).

The web reads the same schemas as TypeScript types. Files are checked as they are written
(``vega.artifacts.write_json``), and ``vega verify`` checks the ones already published.
"""

from pydantic import BaseModel

from vega.contracts.generated.daily_ledger import DailyLedger
from vega.contracts.generated.day_context import DayContext
from vega.contracts.generated.dip_manifest import DipManifest
from vega.contracts.generated.event_manifest import EventManifest
from vega.contracts.generated.forecast_skill import ForecastSkill
from vega.contracts.generated.forecast_snapshot import ForecastSnapshot
from vega.contracts.generated.history_index import HistoryIndex
from vega.contracts.generated.hold_plans import HoldPlans
from vega.contracts.generated.live_index import LiveIndex
from vega.contracts.generated.month_manifests import MonthManifests
from vega.contracts.generated.run_manifest import RunManifest
from vega.contracts.generated.run_quarter import RunQuarter
from vega.contracts.generated.voltage_control import VoltageControl
from vega.contracts.generated.year import YearRun
from vega.contracts.generated.year_raster import YearRaster

__all__ = [
    "DailyLedger",
    "DayContext",
    "DipManifest",
    "EventManifest",
    "ForecastSkill",
    "ForecastSnapshot",
    "HistoryIndex",
    "HoldPlans",
    "LiveIndex",
    "MonthManifests",
    "RunManifest",
    "RunQuarter",
    "VoltageControl",
    "YearRaster",
    "YearRun",
    "parse",
]


def parse[T: BaseModel](model: type[T], text: str) -> T:
    """Read a published file; a wrong type or an undocumented field raises ``ValidationError``.

    Strict: the text ``"1.5"`` is not the number 1.5, because the web does not read it as one.
    """
    return model.model_validate_json(text, strict=True)
