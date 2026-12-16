# ruff: noqa: E501  (Markdown table printing)
"""Weekly volume of BOE items about batteries / PV plants in the Radar Normativo history.

Usage: python scripts/audit/radar_volume.py <radar-normativo checkout> [--sample 50]
Classifier under test: a title keyword rule. Prints weekly counts and a reproducible sample
(seed 15) for hand labelling: half rule-positives, half rule-negatives with an energy prefilter
score > 0, so precision and recall can be estimated.
"""

import json
import random
import re
import sys
from collections import Counter
from datetime import date
from pathlib import Path

RULE = re.compile(r"almacenamiento|bater[ií]a|fotovoltaic|\bsolar\b|hibrida|\bBESS\b", re.I)
root = Path(sys.argv[1])
items = [
    json.loads(line)
    for f in sorted((root / "data").rglob("*.jsonl"))
    for line in f.open(encoding="utf-8")
]
weeks = Counter()
pos_by_sec = Counter()
weeks_pub = Counter()
for d in items:
    wk = date.fromisoformat(d["fecha"]).isocalendar()[:2]
    weeks[wk] += 0
    if RULE.search(d["titulo"]):
        weeks[wk] += 1
        pos_by_sec[d["seccion"]] += 1
        if d.get("estado") == "published":
            weeks_pub[wk] += 1
days = sorted({d["fecha"] for d in items})
print(f"items {len(items)}, days {len(days)} ({days[0]} .. {days[-1]})")
print("| semana ISO | títulos que cumplen la regla | de ellos publicados por el radar |")
print("|---|---|---|")
for wk in sorted(weeks):
    print(f"| {wk[0]}-W{wk[1]:02d} | {weeks[wk]} | {weeks_pub[wk]} |")
print("by section:", dict(pos_by_sec))
pos = [d for d in items if RULE.search(d["titulo"])]
neg = [
    d
    for d in items
    if not RULE.search(d["titulo"]) and (d.get("prefilter") or {}).get("score", 0) > 0
]
rng = random.Random(15)
sample = rng.sample(pos, 25) + rng.sample(neg, 25)
for i, d in enumerate(sample):
    print(
        f"{i:02d} {'P' if i < 25 else 'N'} {d['seccion']} {d['id'].split(':')[1]} {d['titulo'][:170]}"
    )
print("rule positives", len(pos), "energy negatives", len(neg))
