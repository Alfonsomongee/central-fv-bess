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
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    import pandas as pd
    from pydantic import BaseModel


def _atomic(path: Path, write: Callable[[Path], object]) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    try:
        write(tmp)
        tmp.replace(path)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise
    return path


def write_bytes(path: Path, data: bytes) -> Path:
    return _atomic(path, lambda tmp: tmp.write_bytes(data))


def write_text(path: Path, text: str) -> Path:
    """Write UTF-8 text with the newlines it already has (never the platform's)."""
    return write_bytes(path, text.encode("utf-8"))


def dumps_json(payload: Any, *, indent: int | None = 2, sort_keys: bool = False) -> str:
    """JSON text of an artifact; NaN and infinities raise ``ValueError`` (they are not JSON).

    ``indent=None`` gives the smallest text: one line, no spaces and no final newline.
    """
    text = json.dumps(
        payload,
        indent=indent,
        separators=(",", ":") if indent is None else None,
        ensure_ascii=False,
        sort_keys=sort_keys,
        allow_nan=False,
    )
    return text if indent is None else text + "\n"


def write_json(
    path: Path,
    payload: Any,
    *,
    indent: int | None = 2,
    sort_keys: bool = False,
    contract: type[BaseModel] | None = None,
) -> Path:
    """Write ``payload``; with a ``contract``, only if the text to be written follows it."""
    text = dumps_json(payload, indent=indent, sort_keys=sort_keys)
    if contract is not None:
        # Here so that the command line starts without any dependency (vega doctor).
        from vega.contracts import parse

        parse(contract, text)
    return write_text(path, text)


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


def write_parquet(path: Path, frame: pd.DataFrame, *, index: bool | None = None) -> Path:
    """Write a zstd Parquet file, the format of every published series."""
    return _atomic(
        path,
        lambda tmp: frame.to_parquet(tmp, engine="pyarrow", compression="zstd", index=index),
    )


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()
