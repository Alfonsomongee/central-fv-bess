"""Pins what data/legacy/ must contain.

It is regenerated with `node scripts/extract-legacy.mjs`.
"""

import json
from pathlib import Path

LEGACY = Path(__file__).resolve().parents[2] / "data" / "legacy"

# Counts observed when the v0 was extracted in the browser on 2026-12-07.
EXPECTED_COUNTS = {"equipment": 72, "glossary": 71, "scenarios": 12, "gfm_spec_ree": 21, "bess": 18}


def _manifest() -> dict[str, object]:
    data: dict[str, object] = json.loads((LEGACY / "MANIFEST.json").read_text(encoding="utf-8"))
    return data


def test_no_block_is_missing() -> None:
    assert _manifest()["missing"] == []


def test_counts_match_the_reference_extraction() -> None:
    counts = _manifest()["counts"]
    assert isinstance(counts, dict)
    for block, expected in EXPECTED_COUNTS.items():
        assert counts[block] == expected, block


def test_every_counted_block_has_its_file() -> None:
    counts = _manifest()["counts"]
    assert isinstance(counts, dict)
    for block in counts:
        assert (LEGACY / f"{block}.json").is_file(), block
