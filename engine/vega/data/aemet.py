"""AEMET OpenData: daily climatological values of a station, to cross-check input temperature.

Endpoints and authentication come from AEMET's OpenAPI specification
(``https://opendata.aemet.es/AEMET_OpenData_specification.json``, read 2026-12-17):

- base ``https://opendata.aemet.es/opendata``; key in the ``api_key`` header (recommended);
- ``/api/valores/climatologicos/diarios/datos/fechaini/{fechaIniStr}/fechafin/{fechaFinStr}/``
  ``estacion/{idema}``, with dates as ``AAAA-MM-DDTHH:MM:SSUTC``;
- ``/api/valores/climatologicos/inventarioestaciones/todasestaciones``;
- every call answers ``{descripcion, estado, datos, metadatos}``: ``datos`` is the URL of the
  records and ``metadatos`` the URL of their field description.

The record field names (``DAILY_FIELDS``) and the inventory coordinate format are NOT in that
specification: they are described by ``metadatos``. ``fetch_daily`` downloads it next to the
data and ``missing_fields`` checks the mapping against it on every run (OPEN_QUESTIONS, ADR 0040).

References:
    [aemet-opendata] AEMET OpenData
"""

from __future__ import annotations

import json
import math
import re
import time
from collections.abc import Callable, Iterable, Sequence
from datetime import date, timedelta
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import pandas as pd
import requests

from vega.data.secrets import require_key

BASE_URL = "https://opendata.aemet.es/opendata"
DAILY_PATH = (
    "/api/valores/climatologicos/diarios/datos/fechaini/{start}/fechafin/{end}/estacion/{idema}"
)
INVENTORY_PATH = "/api/valores/climatologicos/inventarioestaciones/todasestaciones"
KEY_ENV = "AEMET_API_KEY"
# Conservative request window: the specification states no limit, so one month per call.
CHUNK_DAYS = 31

# AEMET field -> project column. To be confirmed against `metadatos` (see module docstring).
DAILY_FIELDS: dict[str, str] = {
    "tmed": "temp_mean_c",
    "tmax": "temp_max_c",
    "tmin": "temp_min_c",
    "prec": "precip_mm",
    "sol": "sunshine_h",
}

Getter = Callable[[str, dict[str, str]], bytes]


class AemetError(RuntimeError):
    """AEMET answered with an error state (the message never contains the key)."""


def _http_get(url: str, headers: dict[str, str]) -> bytes:
    for attempt in range(4):
        try:
            resp = requests.get(url, headers=headers, timeout=60)
        except (requests.ConnectionError, requests.Timeout) as exc:
            if attempt == 3:
                raise AemetError(f"AEMET unreachable: {type(exc).__name__}") from None
            time.sleep(2**attempt)
            continue
        if resp.status_code == 429 and attempt < 3:
            time.sleep(2 ** (attempt + 2))
            continue
        if resp.status_code >= 400:
            raise AemetError(f"AEMET HTTP {resp.status_code}")
        return resp.content
    raise AemetError("AEMET: retries exhausted")


def decode_json(raw: bytes) -> Any:
    """AEMET payloads are not always UTF-8; fall back to Latin-1 instead of failing."""
    try:
        return json.loads(raw.decode("utf-8"))
    except UnicodeDecodeError:
        return json.loads(raw.decode("latin-1"))


ALLOWED_HOST = "opendata.aemet.es"


def _check_url(url: str) -> str:
    """The key is only ever sent to AEMET over HTTPS, whatever URL the answer points to."""
    parsed = urlparse(url)
    if parsed.scheme != "https" or parsed.hostname != ALLOWED_HOST:
        raise AemetError(f"refusing to send the key to {parsed.scheme}://{parsed.hostname}")
    return url


def _two_step(path: str, key: str, get: Getter) -> tuple[Any, Any]:
    headers = {"api_key": key, "Accept": "application/json"}
    envelope = decode_json(get(BASE_URL + path, headers))
    estado = envelope.get("estado") if isinstance(envelope, dict) else None
    if estado != 200 or not envelope.get("datos"):
        raise AemetError(f"AEMET estado={estado}: {envelope.get('descripcion', '')}")
    data = decode_json(get(_check_url(str(envelope["datos"])), headers))
    meta_url = envelope.get("metadatos")
    meta = decode_json(get(_check_url(str(meta_url)), headers)) if meta_url else None
    return data, meta


def _stamp(day: date) -> str:
    return f"{day.isoformat()}T00:00:00UTC"


def chunks(start: date, end: date, days: int = CHUNK_DAYS) -> list[tuple[date, date]]:
    """Inclusive ``[start, end]`` split into windows of at most ``days`` days."""
    if end < start:
        raise ValueError("end before start")
    out: list[tuple[date, date]] = []
    cur = start
    while cur <= end:
        last = min(end, cur + timedelta(days=days - 1))
        out.append((cur, last))
        cur = last + timedelta(days=1)
    return out


def to_number(value: Any) -> float:
    """``"12,3"`` -> 12.3. Anything that is not a number (codes such as ``"Ip"``) is NaN."""
    if isinstance(value, (int, float)):
        return float(value)
    if not isinstance(value, str):
        return math.nan
    try:
        return float(value.strip().replace(",", "."))
    except ValueError:
        return math.nan


def parse_daily(records: Sequence[dict[str, Any]]) -> pd.DataFrame:
    """Records -> one row per local date with the ``DAILY_FIELDS`` columns (NaN when absent)."""
    rows = []
    for rec in records:
        row: dict[str, Any] = {"date": pd.Timestamp(str(rec["fecha"])).date()}
        for field, column in DAILY_FIELDS.items():
            row[column] = to_number(rec.get(field))
        rows.append(row)
    cols = ["date", *DAILY_FIELDS.values()]
    return pd.DataFrame(rows, columns=cols).sort_values("date").reset_index(drop=True)


def field_ids(meta: Any) -> set[str]:
    """Every ``id`` string anywhere in a ``metadatos`` document."""
    found: set[str] = set()

    def walk(node: Any) -> None:
        if isinstance(node, dict):
            ident = node.get("id")
            if isinstance(ident, str):
                found.add(ident)
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)

    walk(meta)
    return found


def missing_fields(meta: Any, wanted: Iterable[str] = ("fecha", *DAILY_FIELDS)) -> set[str]:
    """Fields of the mapping that ``metadatos`` does not describe (empty = mapping confirmed)."""
    return set(wanted) - field_ids(meta)


_DMS = re.compile(r"^(\d{2,3})(\d{2})(\d{2})([NSEW])$")


def parse_coordinate(value: str) -> float:
    """``"385401N"``/``"0062010W"`` (degrees, minutes, seconds, hemisphere) or a decimal string."""
    text = value.strip()
    match = _DMS.match(text)
    if match:
        deg, minutes, seconds, hemi = match.groups()
        dec = int(deg) + int(minutes) / 60 + int(seconds) / 3600  # literal-ok: DMS arithmetic
        return -dec if hemi in "SW" else dec
    return float(text.replace(",", "."))


def nearest_station(
    inventory: Sequence[dict[str, Any]], latitude_deg: float, longitude_deg: float
) -> dict[str, Any]:
    """The inventory record closest to the site (equirectangular distance; fine at this scale)."""

    def dist2(rec: dict[str, Any]) -> float:
        lat = parse_coordinate(str(rec["latitud"]))
        lon = parse_coordinate(str(rec["longitud"]))
        dx = (lon - longitude_deg) * math.cos(math.radians(latitude_deg))
        return dx * dx + (lat - latitude_deg) ** 2

    return min(inventory, key=dist2)


def fetch_inventory(get: Getter = _http_get) -> list[dict[str, Any]]:
    data, _ = _two_step(INVENTORY_PATH, require_key(KEY_ENV), get)
    return list(data)


def fetch_daily(
    idema: str, start: date, end: date, cache_dir: Path | None = None, get: Getter = _http_get
) -> tuple[pd.DataFrame, Any]:
    """Daily values of station ``idema`` in ``[start, end]`` and the last call's ``metadatos``."""
    key = require_key(KEY_ENV)
    records: list[dict[str, Any]] = []
    meta: Any = None
    for lo, hi in chunks(start, end):
        path = DAILY_PATH.format(start=_stamp(lo), end=_stamp(hi), idema=idema)
        data, meta = _two_step(path, key, get)
        records.extend(data)
    if cache_dir is not None:
        cache_dir.mkdir(parents=True, exist_ok=True)
        stem = f"aemet_{idema}_{start}_{end}"
        (cache_dir / f"{stem}.json").write_text(json.dumps(records, ensure_ascii=False), "utf-8")
        (cache_dir / f"{stem}.meta.json").write_text(json.dumps(meta, ensure_ascii=False), "utf-8")
    return parse_daily(records), meta
