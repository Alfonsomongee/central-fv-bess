"""External data ingestion (OMIE, Open-Meteo) and launch-day selection (T7)."""

from vega.data.day_selection import (
    DEFAULT_END_DATE,
    DEFAULT_START_DATE,
    DayCandidate,
    DaySelectionResult,
    compute_hourly_ineichen_ghi,
    evaluate_days,
    format_candidates_table,
    run_day_selection,
)
from vega.data.omie import fetch_omie_range, parse_marginalpdbc
from vega.data.weather import fetch_open_meteo_hourly, parse_open_meteo_hourly

__all__ = [
    "DEFAULT_END_DATE",
    "DEFAULT_START_DATE",
    "DayCandidate",
    "DaySelectionResult",
    "compute_hourly_ineichen_ghi",
    "evaluate_days",
    "fetch_omie_range",
    "fetch_open_meteo_hourly",
    "format_candidates_table",
    "parse_marginalpdbc",
    "parse_open_meteo_hourly",
    "run_day_selection",
]
