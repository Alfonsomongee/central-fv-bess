#!/usr/bin/env python
"""Restaura y publica la rama de datos `live-runs` sin perder histórico (ADR 0025, ADR 0037).

    uv run --directory engine python ../scripts/live_runs.py restore \\
        --remote URL --dir D --work-dir W
    uv run --directory engine python ../scripts/live_runs.py publish \\
        --remote URL --dir D --work-dir W --source-sha SHA

`restore` deja en `D` la última publicación y en `W` una copia intacta y su SHA. Solo el código 2
de `git ls-remote` significa «la rama no existe»; cualquier otro fallo detiene la ejecución antes
de simular. `publish` compara lo nuevo con esa copia, no publica si falta algo y empuja con
`--force-with-lease` sobre el SHA leído, de modo que dos publicaciones simultáneas no se pisan.

El token se lee de `GH_TOKEN` y viaja en una cabecera, nunca en la URL ni en los argumentos.

Códigos de salida: 0 bien; 1 error; 3 el histórico nuevo pierde datos; 4 otra ejecución publicó
antes.
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import shutil
import subprocess
import sys
import time
from collections.abc import Callable
from pathlib import Path

from vega.artifacts import write_json, write_text
from vega.sim.history import HistoryCorruptError, read_json_object
from vega.sim.history_guard import lost_history
from vega.sim.ledger import load_daily_ledger_rows

BRANCH = "live-runs"
REF = f"refs/heads/{BRANCH}"
STATE = "state.json"
PREVIOUS = "previous"
# Los ficheros llevan su huella publicada: un `git clone` en Windows no puede cambiar sus finales de
# línea.
ATTRIBUTES = ".gitattributes"

EXIT_HISTORY_LOSS = 3
EXIT_RACE = 4

LS_REMOTE_NO_MATCH = 2
ATTEMPTS = 3
BACKOFF_S = 5.0
GIT_TIMEOUT_S = 120.0

README = """\
# live-runs

Rama de datos generada por `.github/workflows/daily-run.yml` (ADR 0014, ADR 0015, ADR 0025)
desde `main@{source_sha}`. La ejecución está programada cada hora, pero GitHub puede saltarse
ejecuciones: la hora real de esta publicación es `{generated_utc}` (`generated_utc` en
`index.json`).

Un único commit de tamaño acotado conserva los ficheros acumulados en `history/`: registro
diario, previsiones D-1 y días observados (los del mes en curso en `history/days/` y los meses
cerrados en `history/months/`, ADR 0037). Planta ficticia; meteorología y precios reales, con su
atribución en cada manifiesto. El contrato de estos ficheros está en `docs/LIVE_DATA.md` de `main`.

Datos de terceros, con su propia licencia (`docs/DATA_LICENSES.md` en `main`):
Weather data by Open-Meteo.com (https://open-meteo.com/), CC BY 4.0, modificados por este
proyecto; irradiancia de satélite de productos EUMETSAT. Precios, fuente: OMIE
(https://www.omie.es/).
"""


class LiveRunsError(RuntimeError):
    """La publicación no puede seguir; el mensaje no contiene credenciales."""

    def __init__(self, message: str, exit_code: int = 1) -> None:
        super().__init__(message)
        self.exit_code = exit_code


def git_environment() -> dict[str, str]:
    """Entorno de `git`: sin preguntas y con el token de `GH_TOKEN` en una cabecera HTTP."""
    env = dict(os.environ, GIT_TERMINAL_PROMPT="0")
    token = os.environ.get("GH_TOKEN", "")
    if token:
        basic = base64.b64encode(f"x-access-token:{token}".encode()).decode("ascii")
        env |= {
            "GIT_CONFIG_COUNT": "1",
            "GIT_CONFIG_KEY_0": "http.https://github.com/.extraheader",
            "GIT_CONFIG_VALUE_0": f"AUTHORIZATION: basic {basic}",
        }
    return env


def _git(*args: str, cwd: Path) -> subprocess.CompletedProcess[str]:
    try:
        return subprocess.run(
            ["git", "-c", "core.autocrlf=false", *args],
            cwd=cwd,
            env=git_environment(),
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=GIT_TIMEOUT_S,
        )
    except subprocess.TimeoutExpired:
        raise LiveRunsError(f"git {args[0]} took more than {GIT_TIMEOUT_S:.0f} s") from None


def _git_ok(*args: str, cwd: Path) -> str:
    result = _git(*args, cwd=cwd)
    if result.returncode != 0:
        raise LiveRunsError(f"git {args[0]} failed: {result.stderr.strip()}")
    return result.stdout.strip()


def remote_head(remote: str, cwd: Path, *, sleep: Callable[[float], None] = time.sleep) -> str:
    """SHA de la rama, o cadena vacía si no existe. Lanza si no se puede saber."""
    detail = ""
    for attempt in range(1, ATTEMPTS + 1):
        result = _git("ls-remote", "--exit-code", remote, REF, cwd=cwd)
        if result.returncode == 0:
            return result.stdout.split()[0]
        if result.returncode == LS_REMOTE_NO_MATCH:
            return ""
        detail = result.stderr.strip()
        if attempt < ATTEMPTS:
            sleep(BACKOFF_S * attempt)
    raise LiveRunsError(f"{BRANCH} cannot be read, so its history is unknown: {detail}")


def restore(
    remote: str, live: Path, work: Path, *, sleep: Callable[[float], None] = time.sleep
) -> str:
    """Copia en `live` la última publicación y devuelve su SHA (vacío si no hay ninguna)."""
    work.mkdir(parents=True, exist_ok=True)
    sha = remote_head(remote, work, sleep=sleep)
    if sha:
        previous = work / PREVIOUS
        clone = ("clone", "-q", "--depth", "1", "--branch", BRANCH, remote, PREVIOUS)
        _git_ok(*clone, cwd=work)
        # Lo que se copia es lo que se clonó, aunque la rama se haya movido desde `ls-remote`.
        sha = _git_ok("rev-parse", "HEAD", cwd=previous)
        load_daily_ledger_rows(previous / "history")
        shutil.copytree(
            previous, live, dirs_exist_ok=True, ignore=shutil.ignore_patterns(".git", "README.md")
        )
    live.mkdir(parents=True, exist_ok=True)
    write_json(work / STATE, {"sha": sha})
    return sha


def publish(
    remote: str,
    live: Path,
    work: Path,
    *,
    source_sha: str,
    sleep: Callable[[float], None] = time.sleep,
) -> str:
    """Publica `live` como único commit de la rama y devuelve su SHA."""
    state = read_json_object(work / STATE)
    if state is None:
        raise LiveRunsError("restore must run before publish: the last publication is unknown")
    expected = str(state["sha"])
    index = read_json_object(live / "index.json")
    if index is None or not any(run.get("available") for run in index.get("runs", [])):
        raise LiveRunsError("index.json has no day to publish")
    if expected:
        losses = lost_history(work / PREVIOUS / "history", live / "history")
        if losses:
            raise LiveRunsError(
                "the new history loses data, nothing published:\n  " + "\n  ".join(losses),
                EXIT_HISTORY_LOSS,
            )
    else:
        load_daily_ledger_rows(live / "history")

    generated = str(index["generated_utc"])
    write_text(live / "README.md", README.format(source_sha=source_sha, generated_utc=generated))
    write_text(live / ATTRIBUTES, "* -text\n")
    repo = work / "publish"
    _git_ok("init", "-q", "-b", BRANCH, str(repo), cwd=work)
    tree = ("--git-dir", str((repo / ".git").resolve()), "--work-tree", str(live.resolve()))
    files = [p.name for p in sorted(live.iterdir()) if p.suffix in {".json", ".parquet", ".md"}]
    _git_ok(*tree, "add", "--", ATTRIBUTES, *files, "history", cwd=live)
    _git_ok(
        *("-c", "user.name=github-actions[bot]"),
        *("-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com"),
        *(*tree, "commit", "-q", "-m", f"data: real-day runs {generated}"),
        cwd=live,
    )
    commit = _git_ok("rev-parse", "HEAD", cwd=repo)
    # Único push forzado del repositorio, y solo a esta rama de datos: condicionado al SHA leído.
    push = ("push", "-q", f"--force-with-lease={REF}:{expected}", remote, f"HEAD:{REF}")
    detail = ""
    for attempt in range(1, ATTEMPTS + 1):
        result = _git(*push, cwd=repo)
        if result.returncode == 0:
            return commit
        detail = result.stderr.strip()
        now = remote_head(remote, work, sleep=sleep)
        if now == commit:  # El push llegó y se perdió la respuesta.
            return commit
        if now != expected:
            raise LiveRunsError(
                f"another run published {now[:12]} meanwhile; this one is discarded", EXIT_RACE
            )
        if attempt < ATTEMPTS:
            sleep(BACKOFF_S * attempt)
    raise LiveRunsError(f"push failed: {detail}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    sub = parser.add_subparsers(dest="command", required=True)
    for name in ("restore", "publish"):
        command = sub.add_parser(name)
        command.add_argument("--remote", required=True, help="URL o ruta del repositorio")
        command.add_argument("--dir", required=True, type=Path, help="directorio de la publicación")
        command.add_argument("--work-dir", required=True, type=Path, help="copia previa y estado")
        if name == "publish":
            command.add_argument("--source-sha", required=True, help="commit de main que simuló")
    args = parser.parse_args(argv)
    live, work = args.dir.resolve(), args.work_dir.resolve()
    try:
        if args.command == "restore":
            sha = restore(args.remote, live, work)
            print(f"restored {sha[:12]}" if sha else f"{BRANCH} does not exist yet")
        else:
            commit = publish(args.remote, live, work, source_sha=args.source_sha)
            print(f"published {commit[:12]}")
            print(json.dumps(read_json_object(live / "index.json"), indent=2, ensure_ascii=False))
    except LiveRunsError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return exc.exit_code
    except HistoryCorruptError as exc:
        print(f"ERROR: unreadable history, nothing written: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
