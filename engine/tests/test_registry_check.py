"""Tests for vega.registry: one valid registry plus one fixture per rule."""

from pathlib import Path
from textwrap import dedent

import pint
import pytest

from vega.cli import main
from vega.registry.check import load_registry, registry_hash
from vega.registry.units import DIMENSIONLESS, SUFFIX_UNITS, expected_unit

VALID = """\
bess.container_power_mw:
  value: 1.5
  unit: MW
  kind: design
  source: ADR 0001
  decided_in: ADR-0001
  typical_range: [1.0, 2.0]
  verified: false
bess.chemistry_name:
  value: LFP
  unit: "1"
  kind: illustrative
  source: Sin fuente; valor plausible.
  rationale: Sin ficha pública de la clase de producto.
  verified: false
bess.rte_pct:
  value: 88
  unit: "%"
  kind: market
  source: Ficha pública
  source_url: https://example.org/datasheet.pdf
  cites: [faiman2008]
  locator: Tabla 2
  verified: true
  verified_on: 2026-12-01
  verified_by: source-verifier
"""


@pytest.fixture
def dirs(tmp_path: Path) -> tuple[Path, Path]:
    reg = tmp_path / "registry"
    adr = tmp_path / "adr"
    reg.mkdir()
    adr.mkdir()
    (adr / "0001-planta.md").write_text("# ADR 0001\n", encoding="utf-8")
    return reg, adr


def _write(reg: Path, name: str, text: str) -> None:
    (reg / name).write_text(dedent(text), encoding="utf-8")


def _messages(reg: Path, adr: Path) -> list[str]:
    return [i.message for i in load_registry(reg, adr).issues]


def test_valid_registry(dirs: tuple[Path, Path]) -> None:
    reg, adr = dirs
    _write(reg, "bess.yaml", VALID)
    result = load_registry(reg, adr)
    assert result.issues == []
    assert result.files == {
        "bess.yaml": ["bess.container_power_mw", "bess.chemistry_name", "bess.rte_pct"]
    }
    assert len(result.registry_hash) == 64


def test_missing_dir_and_empty_dir(tmp_path: Path) -> None:
    assert _messages(tmp_path / "nope", tmp_path) == ["registry directory does not exist"]
    assert _messages(tmp_path, tmp_path) == ["no *.yaml files"]


def _one(reg: Path, adr: Path, body: str, key: str = "bess.container_power_mw") -> list[str]:
    (reg / "bess.yaml").write_text(f"{key}:\n{body}", encoding="utf-8")
    return _messages(reg, adr)


BASE = """\
  value: 1.5
  unit: MW
  kind: design
  source: ADR 0001
  decided_in: ADR-0001
  verified: false
"""


def test_unit_must_match_suffix(dirs: tuple[Path, Path]) -> None:
    msgs = _one(*dirs, BASE.replace("unit: MW", "unit: kW"))
    assert any("does not match the key suffix" in m for m in msgs)


def test_unknown_suffix(dirs: tuple[Path, Path]) -> None:
    msgs = _one(*dirs, BASE, key="bess.container_power")
    assert any("no known unit suffix" in m for m in msgs)


def test_key_prefix_and_pattern(dirs: tuple[Path, Path]) -> None:
    assert any("must start with 'bess.'" in m for m in _one(*dirs, BASE, key="pv.dc_mw"))
    assert any("dotted lower snake case" in m for m in _one(*dirs, BASE, key="bess.Power_mw"))


def test_schema_errors(dirs: tuple[Path, Path]) -> None:
    msgs = _one(*dirs, BASE + "  colour: red\n")
    assert any("colour" in m for m in msgs)
    msgs = _one(*dirs, BASE.replace("  source: ADR 0001\n", ""))
    assert any("source" in m for m in msgs)
    msgs = _one(*dirs, BASE.replace("kind: design", "kind: guess"))
    assert any("kind" in m for m in msgs)


def test_verified_requires_provenance(dirs: tuple[Path, Path]) -> None:
    msgs = _one(*dirs, BASE.replace("verified: false", "verified: true"))
    assert any("requires source_url, verified_on, verified_by" in m for m in msgs)


def test_verified_fields_without_verified(dirs: tuple[Path, Path]) -> None:
    msgs = _one(*dirs, BASE + "  verified_by: someone\n")
    assert any("verified is false" in m for m in msgs)


def test_normative_needs_url_and_locator(dirs: tuple[Path, Path]) -> None:
    body = BASE.replace("kind: design", "kind: normative")
    assert any("requires source_url" in m for m in _one(*dirs, body))
    body = body.replace("verified: false", "verified: true") + (
        "  source_url: https://example.org/norma\n"
        "  verified_on: 2026-12-01\n"
        "  verified_by: source-verifier\n"
    )
    assert any("exact locator" in m for m in _one(*dirs, body))


def test_illustrative_cannot_be_verified(dirs: tuple[Path, Path]) -> None:
    body = BASE.replace("kind: design", "kind: illustrative").replace(
        "verified: false", "verified: true"
    ) + (
        "  source_url: https://example.org/x\n"
        "  verified_on: 2026-12-01\n"
        "  verified_by: source-verifier\n"
    )
    assert any("cannot be verified" in m for m in _one(*dirs, body))


def test_design_needs_adr_or_url(dirs: tuple[Path, Path]) -> None:
    msgs = _one(*dirs, BASE.replace("  decided_in: ADR-0001\n", ""))
    assert any("decided_in or source_url" in m for m in msgs)


def test_decided_in_must_exist(dirs: tuple[Path, Path]) -> None:
    msgs = _one(*dirs, BASE.replace("ADR-0001", "ADR-0099"))
    assert any("ADR-0099 does not match" in m for m in msgs)


def test_typical_range(dirs: tuple[Path, Path]) -> None:
    assert any("greater than max" in m for m in _one(*dirs, BASE + "  typical_range: [3, 1]\n"))
    body = BASE.replace("value: 1.5", "value: LFP") + "  typical_range: [1, 3]\n"
    assert any("non-numeric" in m for m in _one(*dirs, body))


def test_duplicate_keys(dirs: tuple[Path, Path]) -> None:
    reg, adr = dirs
    _write(
        reg, "bess.yaml", "bess.container_power_mw:\n" + BASE + "bess.container_power_mw:\n" + BASE
    )
    assert any("duplicate key" in m for m in _messages(reg, adr))


def test_hash_ignores_line_endings(dirs: tuple[Path, Path]) -> None:
    reg, _ = dirs
    path = reg / "bess.yaml"
    path.write_bytes(VALID.encode())
    lf = registry_hash([path], reg)
    path.write_bytes(VALID.replace("\n", "\r\n").encode())
    assert registry_hash([path], reg) == lf


def test_expected_unit_prefers_longer_suffix() -> None:
    assert expected_unit("market.price_eur_per_mwh") == "€/MWh"
    assert expected_unit("bess.energy_mwh") == "MWh"
    assert expected_unit("ppc.ramp_mw_per_min") == "MW/min"
    assert expected_unit("site.name") is None or expected_unit("site.name") == DIMENSIONLESS


@pytest.mark.parametrize("unit", sorted(set(SUFFIX_UNITS.values())))
def test_units_parse_with_pint(unit: str) -> None:
    ureg = pint.UnitRegistry()
    ureg.define("pu = [] = per_unit")
    ureg.define("euro = [currency] = € = EUR")
    text = unit.replace("°C", "degC").replace("°", "degree").replace("%", "percent")
    text = text.replace("m²", "m**2").replace("Mvarh", "(MVA*h)").replace("Mvar", "MVA")
    text = text.replace("Wp", "W")
    ureg.Quantity(1, text)


def test_cli_registry_check(dirs: tuple[Path, Path], capsys: pytest.CaptureFixture[str]) -> None:
    reg, adr = dirs
    _write(reg, "bess.yaml", VALID)
    code = main(["registry", "check", "--dir", str(reg), "--adr-dir", str(adr), "--illustrative"])
    out = capsys.readouterr().out
    assert code == 0
    assert "bess.yaml: 3 parameters" in out
    assert "bess.chemistry_name" in out
    assert "OK: 3 parameters, 1 verified, 1 illustrative" in out

    _write(reg, "bess.yaml", VALID.replace("unit: MW", "unit: kW"))
    assert main(["registry", "check", "--dir", str(reg), "--adr-dir", str(adr)]) == 1


def test_published_registry_json_matches_a_fresh_export() -> None:
    """apps/web/public/registry/registry.json is what the web and asset generators read (W2-5)."""
    import json

    from vega.defaults import DEFAULT_REGISTRY_JSON_PATH
    from vega.registry.export import registry_to_json

    reg = load_registry()
    assert reg.ok
    saved = json.loads(DEFAULT_REGISTRY_JSON_PATH.read_text(encoding="utf-8"))
    assert saved == registry_to_json(reg)


def test_hash_ignores_provenance(dirs: tuple[Path, Path]) -> None:
    """ADR 0033: source, locator and the rest of the metadata do not change the hash."""
    reg, _ = dirs
    path = reg / "bess.yaml"
    path.write_text(VALID, encoding="utf-8")
    before = registry_hash([path], reg)
    path.write_text(
        VALID.replace("source: Ficha pública", "source: Ficha pública, página 2").replace(
            "  verified: false\nbess.chemistry",
            "  rationale: Elegido así.\n  verified: false\nbess.chemistry",
        ),
        encoding="utf-8",
    )
    assert registry_hash([path], reg) == before


def test_hash_tracks_value_and_unit(dirs: tuple[Path, Path]) -> None:
    reg, _ = dirs
    path = reg / "bess.yaml"
    path.write_text(VALID, encoding="utf-8")
    before = registry_hash([path], reg)
    path.write_text(VALID.replace("value: 1.5", "value: 1.6"), encoding="utf-8")
    assert registry_hash([path], reg) != before
    path.write_text(VALID.replace("unit: MW", "unit: kW"), encoding="utf-8")
    assert registry_hash([path], reg) != before
    path.write_text(VALID.replace("value: 88", "value: '88'"), encoding="utf-8")
    assert registry_hash([path], reg) != before


def test_hash_ignores_key_order(dirs: tuple[Path, Path]) -> None:
    reg, _ = dirs
    path = reg / "bess.yaml"
    path.write_text(VALID, encoding="utf-8")
    before = registry_hash([path], reg)
    blocks = VALID.split("bess.")[1:]
    path.write_text("".join("bess." + b for b in reversed(blocks)), encoding="utf-8")
    assert registry_hash([path], reg) == before


def test_market_needs_cites_and_locator(dirs: tuple[Path, Path]) -> None:
    """ADR 0033: normative and market values name the work and where in it."""
    msgs = _one(*dirs, BASE.replace("kind: design", "kind: market"))
    assert any("requires cites" in m for m in msgs)
    assert any("requires locator" in m for m in msgs)


def test_illustrative_needs_rationale(dirs: tuple[Path, Path]) -> None:
    msgs = _one(*dirs, BASE.replace("kind: design", "kind: illustrative"))
    assert any("requires rationale" in m for m in msgs)


def test_cites_must_exist(dirs: tuple[Path, Path]) -> None:
    body = BASE + "  cites: [no-such-work]\n"
    assert any("not in data/bibliography" in m for m in _one(*dirs, body))


def test_consolidated_norm_needs_consolidated_url(dirs: tuple[Path, Path]) -> None:
    body = BASE.replace("kind: design", "kind: normative") + (
        "  source_url: https://www.boe.es/eli/es/rd/2020/12/29/1183\n"
        "  cites: [boe-a-2020-17278]\n"
        "  locator: Artículo 27\n"
    )
    msgs = _one(*dirs, body)
    assert any("consolidated text" in m for m in msgs)
    fixed = body.replace(
        "https://www.boe.es/eli/es/rd/2020/12/29/1183",
        "https://www.boe.es/buscar/act.php?id=BOE-A-2020-17278#a2-9",
    )
    assert not any("consolidated text" in m for m in _one(*dirs, fixed))
