"""Shared artifact writer: atomic, UTF-8, LF, stable order and no NaN."""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd
import pytest

from vega.artifacts import sha256_file, write_csv_rows, write_json, write_parquet, write_text


def test_json_is_utf8_lf_and_ends_with_a_newline(tmp_path: Path) -> None:
    path = write_json(tmp_path / "sub" / "a.json", {"b": "€", "a": 1})
    raw = path.read_bytes()
    assert b"\r" not in raw
    assert raw.endswith(b"\n")
    assert "€".encode() in raw
    assert list(json.loads(raw)) == ["b", "a"]
    assert list(json.loads(write_json(path, {"b": 2, "a": 1}, sort_keys=True).read_bytes())) == [
        "a",
        "b",
    ]


@pytest.mark.parametrize("bad", [float("nan"), float("inf")])
def test_non_finite_numbers_are_refused_and_keep_the_previous_file(
    tmp_path: Path, bad: float
) -> None:
    path = write_json(tmp_path / "a.json", {"x": 1})
    with pytest.raises(ValueError):
        write_json(path, {"x": bad})
    assert json.loads(path.read_text(encoding="utf-8")) == {"x": 1}
    assert [p.name for p in tmp_path.iterdir()] == ["a.json"]


def test_a_failed_write_leaves_the_previous_file_and_no_temporary(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    path = write_text(tmp_path / "a.txt", "first\n")

    def broken(self: Path, target: Path) -> Path:
        raise OSError("disk full")

    monkeypatch.setattr(Path, "replace", broken)
    with pytest.raises(OSError, match="disk full"):
        write_text(path, "second\n")
    monkeypatch.undo()
    assert path.read_text(encoding="utf-8") == "first\n"
    assert [p.name for p in tmp_path.iterdir()] == ["a.txt"]


def test_csv_rows_use_lf_and_empty_cells_for_none(tmp_path: Path) -> None:
    path = write_csv_rows(tmp_path / "a.csv", ["d", "x"], [{"d": "2026-01-01", "x": None}])
    assert path.read_bytes() == b"d,x\n2026-01-01,\n"


def test_parquet_round_trips_atomically(tmp_path: Path) -> None:
    df = pd.DataFrame({"x": [1.0, 2.0]}, index=pd.Index(["a", "b"], name="k"))
    path = write_parquet(tmp_path / "a.parquet", df)
    pd.testing.assert_frame_equal(pd.read_parquet(path), df)
    assert [p.name for p in tmp_path.iterdir()] == ["a.parquet"]
    assert len(sha256_file(path)) == 64
