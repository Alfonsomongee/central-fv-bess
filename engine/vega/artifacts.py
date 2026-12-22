"""One writer for every published file: atomic, UTF-8, LF line endings and no NaN.

A file is written next to its destination and moved over it, so a reader (or a run that dies half
way) never sees a truncated artifact, and the same content gives the same bytes on Windows and
Linux.
"""

from __future__ import annotations

import csv
import hashlib
import io
import json
import os
from collections.abc import Callable, Iterable, Mapping, Sequence
from pathlib import Path
from typing import Any

import pandas as pd


def _atomic(path: Path, write: Callable[[Path], None]) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    try:
        write(tmp)
        tmp.replace(path)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise
    return path


def write_text(path: Path, text: str) -> Path:
    """Write UTF-8 text with the newlines it already has (never the platform's)."""
    return _atomic(path, lambda tmp: _write_bytes(tmp, text.encode("utf-8")))


def _write_bytes(path: Path, data: bytes) -> None:
    path.write_bytes(data)


def dumps_json(payload: Any, *, indent: int | None = 2, sort_keys: bool = False) -> str:
    """JSON text of an artifact; NaN and infinities raise ``ValueError`` (they are not JSON)."""
    return (
        json.dumps(payload, indent=indent, ensure_ascii=False, sort_keys=sort_keys, allow_nan=False)
        + "\n"
    )


def write_json(
    path: Path, payload: Any, *, indent: int | None = 2, sort_keys: bool = False
) -> Path:
    return write_text(path, dumps_json(payload, indent=indent, sort_keys=sort_keys))


def write_csv_rows(path: Path, columns: Sequence[str], rows: Iterable[Mapping[str, Any]]) -> Path:
    """Write ``rows`` in the order given; ``None`` and missing keys become empty cells."""
    buffer = io.StringIO()
    writer = csv.DictWriter(
        buffer, fieldnames=list(columns), extrasaction="ignore", lineterminator="\n"
    )
    writer.writeheader()
    for row in rows:
        writer.writerow({c: "" if row.get(c) is None else row[c] for c in columns})
    return write_text(path, buffer.getvalue())


def write_parquet(path: Path, frame: pd.DataFrame) -> Path:
    """Write a zstd Parquet file, the format of every published series."""
    return _atomic(path, lambda tmp: frame.to_parquet(tmp, engine="pyarrow", compression="zstd"))


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()
