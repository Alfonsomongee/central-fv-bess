#!/usr/bin/env python
"""Vigila la rama de datos `live-runs`: antigüedad, contratos, hashes, huecos e histórico (C7).

    uv run --directory engine python ../scripts/live_watch.py \\
        --dir COPIA --out informe.md [--previous-history D]

Escribe el informe y sale con 1 si hay algo que mirar; si todo está bien no escribe nada y sale
con 0. El informe no cambia mientras el problema sea el mismo, para no repetir avisos.

`--previous-history` guarda el último histórico completo que se ha visto. Se compara con el actual
y se sustituye por él solo si no se ha perdido nada: una pérdida se sigue avisando hasta que los
datos vuelven. Para dar por buena una pérdida hay que borrar esa copia.
"""

from __future__ import annotations

import argparse
import shutil
import sys
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

from vega.sim.backfill import find_gaps
from vega.sim.history import HistoryCorruptError, read_json_object
from vega.sim.history_guard import lost_history
from vega.sim.ledger import load_daily_ledger_rows
from vega.sim.real_day import madrid_today
from vega.verify import verify_live_runs

#: `daily-run.yml` está programado cada hora, pero GitHub se salta ejecuciones. Entre el 10 y el 22
#: de diciembre de 2026 (33 publicaciones) la espera más larga fue de 21,6 h; desde el 17, de 10,1.
MAX_AGE_H = 24

#: Ayer puede faltar todavía, y cada publicación rellena sola los días recientes (ADR 0044).
CLOSED_AFTER_DAYS = 2


def _age(published: datetime, now: datetime) -> list[str]:
    if now - published <= timedelta(hours=MAX_AGE_H):
        return []
    return [
        f"La última publicación es de {published:%Y-%m-%dT%H:%M:%SZ}, hace más de {MAX_AGE_H} h."
    ]


def _gaps(history: Path, published: datetime) -> list[str]:
    """Días sin fila o sin cuartos. Los anteriores a la ADR 0044 no tienen manifiesto archivado."""
    rows = load_daily_ledger_rows(history)
    if not rows:
        return []
    gaps = find_gaps(
        history,
        start=min(date.fromisoformat(str(row["date_local"])) for row in rows),
        end=madrid_today(published) - timedelta(days=CLOSED_AFTER_DAYS),
    )
    missing = [
        (gap.day, [name for name in gap.missing if name != "manifest"])
        for gap in gaps
        if set(gap.missing) != {"manifest"}
    ]
    return [f"{day}: {', '.join(names)}" for day, names in missing]


def watch(live: Path, *, now: datetime, previous: Path | None = None) -> str:
    """Informe en Markdown; vacío si no hay nada que mirar."""
    sections: list[tuple[str, list[str]]] = []
    report = verify_live_runs(live)
    broken = [str(problem) for problem in report.problems]
    history = live / "history"
    try:
        index = read_json_object(live / "index.json") or {}
        stamp = index.get("generated_utc")
        published = datetime.fromisoformat(stamp) if isinstance(stamp, str) else None
        if published is not None:
            sections.append(("Publicación atrasada", _age(published, now)))
            sections.append(
                (
                    "Días cerrados que faltan (se rellenan con `backfill_from` en `daily-run`)",
                    _gaps(history, published),
                )
            )
        losses = lost_history(previous, history) if previous and previous.is_dir() else []
        sections.append(("Datos que estaban publicados y ya no están", losses))
        if previous and not broken and not losses:
            shutil.rmtree(previous, ignore_errors=True)
            shutil.copytree(history, previous)
    except (HistoryCorruptError, ValueError) as exc:
        if not broken:
            broken = [str(exc)]
    sections.insert(0, ("Ficheros que no cuadran", broken))
    return "\n\n".join(
        f"### {title}\n\n" + "\n".join(f"- {line}" for line in lines)
        for title, lines in sections
        if lines
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--dir", required=True, type=Path, help="copia de la rama live-runs")
    parser.add_argument("--out", required=True, type=Path, help="informe, si hay algo que decir")
    parser.add_argument("--previous-history", type=Path, help="último histórico completo visto")
    parser.add_argument("--now", type=datetime.fromisoformat, default=None, help="para las pruebas")
    args = parser.parse_args(argv)
    now = args.now or datetime.now(UTC)
    report = watch(args.dir, now=now, previous=args.previous_history)
    if not report:
        print("OK")
        return 0
    args.out.write_text(report + "\n", encoding="utf-8", newline="\n")
    print(report)
    return 1


if __name__ == "__main__":
    sys.exit(main())
