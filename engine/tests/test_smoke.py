import pytest

import vega
from vega.cli import main


def test_package_exposes_version() -> None:
    assert vega.__version__


def test_cli_prints_version(capsys: pytest.CaptureFixture[str]) -> None:
    with pytest.raises(SystemExit) as exc:
        main(["--version"])
    assert exc.value.code == 0
    assert capsys.readouterr().out.strip() == f"vega {vega.__version__}"


def test_cli_without_arguments_succeeds() -> None:
    assert main([]) == 0
