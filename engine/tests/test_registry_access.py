"""Typed reads of the registry: a wrong key or type says which one, instead of failing later."""

from __future__ import annotations

from pathlib import Path

import pytest

from vega.defaults import DEFAULT_ADR_DIR, DEFAULT_REGISTRY_DIR
from vega.registry.check import Registry, load_registry

ENTRY = """\
t.{key}:
  value: {value}
  unit: "{unit}"
  kind: illustrative
  source: Synthetic.
  rationale: Synthetic value of a test.
  verified: false
"""


@pytest.fixture
def reg(tmp_path: Path) -> Registry:
    entries = [
        ("power_mw", "96", "MW"),
        ("loss_pct", "2.5", "%"),
        ("mode_code", "huld_csi", "-"),
        ("enabled_flag", "true", "-"),
    ]
    text = "".join(ENTRY.format(key=k, value=v, unit=u) for k, v, u in entries)
    (tmp_path / "t.yaml").write_text(text, encoding="utf-8")
    loaded = load_registry(tmp_path, DEFAULT_ADR_DIR)
    assert set(loaded.parameters) == {f"t.{k}" for k, _, _ in entries}
    return loaded


def test_each_type_is_read_as_what_it_is(reg: Registry) -> None:
    assert reg.number("t.power_mw") == 96.0
    assert isinstance(reg.number("t.power_mw"), float)
    assert reg.integer("t.power_mw") == 96
    assert reg.fraction("t.loss_pct") == 0.025
    assert reg.text("t.mode_code") == "huld_csi"
    assert reg.flag("t.enabled_flag") is True


@pytest.mark.parametrize(
    ("method", "key", "expected"),
    [
        ("number", "t.mode_code", r"t\.mode_code must be a number.*'huld_csi' \(str, unit '-'\)"),
        ("number", "t.enabled_flag", r"t\.enabled_flag must be a number.*True \(bool, unit '-'\)"),
        ("integer", "t.loss_pct", r"t\.loss_pct must be a whole number.*2\.5 \(float, unit '%'\)"),
        ("text", "t.power_mw", r"t\.power_mw must be a text.*96\.0 \(float, unit 'MW'\)"),
        ("flag", "t.power_mw", r"t\.power_mw must be true or false.*96\.0 \(float, unit 'MW'\)"),
        ("fraction", "t.power_mw", r"t\.power_mw must be a percentage.*96\.0 \(float, unit 'MW'\)"),
    ],
)
def test_a_wrong_type_names_the_key_the_value_and_the_unit(
    reg: Registry, method: str, key: str, expected: str
) -> None:
    with pytest.raises(TypeError, match=expected):
        getattr(reg, method)(key)


def test_a_missing_key_names_itself(reg: Registry) -> None:
    with pytest.raises(KeyError, match=r"t\.absent_mw"):
        reg.number("t.absent_mw")


def test_a_file_changed_between_two_loads_is_read_again(tmp_path: Path) -> None:
    """The YAML is parsed once per content, never per path."""
    path = tmp_path / "t.yaml"
    path.write_text(ENTRY.format(key="power_mw", value="96", unit="MW"), encoding="utf-8")
    first = load_registry(tmp_path, DEFAULT_ADR_DIR)
    path.write_text(ENTRY.format(key="power_mw", value="97", unit="MW"), encoding="utf-8")
    second = load_registry(tmp_path, DEFAULT_ADR_DIR)
    assert (first.number("t.power_mw"), second.number("t.power_mw")) == (96.0, 97.0)
    assert first.registry_hash != second.registry_hash


def test_two_registries_do_not_share_their_parameters() -> None:
    first, second = (load_registry(DEFAULT_REGISTRY_DIR, DEFAULT_ADR_DIR) for _ in range(2))
    key = "bess.power_mw"
    first.parameters[key] = first.parameters[key].model_copy(update={"value": 1})
    assert second.number(key) != 1.0
