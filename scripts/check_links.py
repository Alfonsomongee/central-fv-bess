"""Check that the sources of the bibliography and the registry still answer (ADR 0033, phase 2.3).

Collects every url of data/bibliography/references.yaml and every source_url of the
registry-format directories. For each url:
- respects robots.txt (a disallowed url is reported as `robots`, not fetched);
- waits at least one second between requests to the same host, and never retries;
- tries HEAD and falls back to GET when the server refuses HEAD.

Writes a Markdown report to stdout and exits 1 if any url is broken (status >= 400 other than
401/403/429, or a network error). 401/403/429 usually mean bot protection: reported, not failed.
Standard library only.

    python scripts/check_links.py [--out report.md]
"""

from __future__ import annotations

import argparse
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCES = [
    ROOT / "data" / "bibliography" / "references.yaml",
    *sorted((ROOT / "data" / "registry").glob("*.yaml")),
    *sorted((ROOT / "data" / "regulation").glob("*.yaml")),
    *sorted((ROOT / "data" / "dynamics").glob("*.yaml")),
]
USER_AGENT = "vega-link-check/1.0"
SOFT = {401, 403, 429}
TIMEOUT_S = 30


@dataclass(frozen=True)
class Result:
    url: str
    status: str
    files: tuple[str, ...]

    @property
    def broken(self) -> bool:
        if self.status in ("robots",):
            return False
        if self.status.isdigit():
            code = int(self.status)
            return code >= 400 and code not in SOFT
        return True


def collect_urls() -> dict[str, set[str]]:
    """url -> files that use it. A plain line scan, so the script needs no YAML parser."""
    found: dict[str, set[str]] = {}
    for path in SOURCES:
        for line in path.read_text(encoding="utf-8").splitlines():
            stripped = line.strip()
            for field in ("url:", "source_url:", "archive_url:"):
                if stripped.startswith(field):
                    value = stripped[len(field) :].strip().strip('"')
                    if value.startswith("http"):
                        url = value.split("#", 1)[0]
                        found.setdefault(url, set()).add(path.relative_to(ROOT).as_posix())
    return found


_robots: dict[str, urllib.robotparser.RobotFileParser | None] = {}
_last: dict[str, float] = {}


def _polite(host: str) -> None:
    wait = 1.0 - (time.monotonic() - _last.get(host, 0.0))
    if wait > 0:
        time.sleep(wait)
    _last[host] = time.monotonic()


def allowed(url: str) -> bool:
    parts = urllib.parse.urlsplit(url)
    base = f"{parts.scheme}://{parts.netloc}"
    if base not in _robots:
        rp = urllib.robotparser.RobotFileParser(base + "/robots.txt")
        try:
            _polite(parts.netloc)
            rp.read()
            _robots[base] = rp
        except (urllib.error.URLError, OSError, ValueError):
            _robots[base] = None  # no readable robots.txt: allowed
    rp = _robots[base]
    return True if rp is None else rp.can_fetch(USER_AGENT, url)


def probe(url: str) -> str:
    if not allowed(url):
        return "robots"
    host = urllib.parse.urlsplit(url).netloc
    for method in ("HEAD", "GET"):
        _polite(host)
        req = urllib.request.Request(url, method=method, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT_S) as resp:
                return str(resp.status)
        except urllib.error.HTTPError as exc:
            if method == "HEAD" and exc.code in (403, 405, 501):
                continue
            return str(exc.code)
        except (urllib.error.URLError, OSError) as exc:
            return f"error: {type(exc).__name__}"
    return "error: no answer"


def report(results: list[Result]) -> str:
    broken = [r for r in results if r.broken]
    soft = [r for r in results if not r.broken and r.status not in ("200",)]
    lines = [
        "# Comprobación semanal de enlaces de fuentes",
        "",
        f"{len(results)} URL comprobadas: {len(broken)} rotas, {len(soft)} con aviso.",
        "",
    ]
    for title, rows in (("Rotas", broken), ("Aviso (bloqueo de bots, robots.txt u otro 2xx/3xx)", soft)):
        if rows:
            lines += [f"## {title}", "", "| Estado | URL | Ficheros |", "|---|---|---|"]
            lines += [f"| {r.status} | {r.url} | {', '.join(r.files)} |" for r in rows]
            lines.append("")
    return "\n".join(lines)


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, help="also write the report to this file")
    args = parser.parse_args(argv)
    urls = collect_urls()
    results = [Result(u, probe(u), tuple(sorted(files))) for u, files in sorted(urls.items())]
    text = report(results)
    print(text)
    if args.out:
        args.out.write_text(text + "\n", encoding="utf-8")
    return 1 if any(r.broken for r in results) else 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
