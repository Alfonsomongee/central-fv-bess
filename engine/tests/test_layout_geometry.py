"""Field layout geometry (ADR 0010, VALIDATION §2.6): counts, overlaps, fence, POI and feeders."""

from __future__ import annotations

import json

import pytest

from vega.assets import load_equipment
from vega.defaults import DEFAULT_LAYOUT_JSON_PATH
from vega.layout import FieldLayout, Rect, compute_field_layout, layout_to_json
from vega.pv import compute_pv_layout
from vega.registry.check import Registry, load_registry
from vega.topology import load_topology


@pytest.fixture(scope="module")
def reg() -> Registry:
    result = load_registry()
    assert result.ok
    return result


@pytest.fixture(scope="module")
def field(reg: Registry) -> FieldLayout:
    return compute_field_layout(reg)


def _overlapping_pairs(rects: list[tuple[str, Rect]]) -> list[tuple[str, str]]:
    """Sweep along x: pairs of rectangles whose interiors intersect."""
    ordered = sorted(rects, key=lambda r: r[1].x_min_m)
    active: list[tuple[str, Rect]] = []
    hits: list[tuple[str, str]] = []
    for name, r in ordered:
        active = [(n, a) for n, a in active if a.x_max_m > r.x_min_m]
        hits.extend((n, name) for n, a in active if a.overlaps(r))
        active.append((name, r))
    return hits


def test_tracker_and_block_counts_match_the_pv_layout(reg: Registry, field: FieldLayout) -> None:
    pv = compute_pv_layout(reg)
    assert len(field.pv_blocks) == pv.mv_station_count
    assert sum(len(b.tracker_footprints()) for b in field.pv_blocks) == pv.tracker_count
    assert len(field.bess_blocks) == reg.number("bess.block_count")
    containers = sum(len(b.containers) for b in field.bess_blocks)
    assert containers == reg.number("bess.container_count")


def test_nothing_overlaps(field: FieldLayout) -> None:
    rects: list[tuple[str, Rect]] = [("substation", field.substation)]
    for b in field.pv_blocks:
        rects += [(f"{b.id}/t{i}", r) for i, r in enumerate(b.tracker_footprints())]
    for bb in field.bess_blocks:
        rects += [(f"{bb.id}/c{i}", r) for i, r in enumerate(bb.containers)]
    assert _overlapping_pairs(rects) == []
    blocks = [(b.id, b.rect) for b in field.pv_blocks] + [(b.id, b.rect) for b in field.bess_blocks]
    assert _overlapping_pairs([*blocks, ("substation", field.substation)]) == []


def test_pv_field_is_inside_its_fence_and_the_rest_outside(field: FieldLayout) -> None:
    for b in field.pv_blocks:
        assert field.fence.contains(b.rect), b.id
        assert b.rect.contains_point(b.station_x_m, b.station_z_m) or field.fence.contains_point(
            b.station_x_m, b.station_z_m
        ), b.id
    assert not field.fence.overlaps(field.substation)
    for bb in field.bess_blocks:
        assert not field.fence.overlaps(bb.rect), bb.id


def test_poi_is_the_origin_and_the_line_has_its_registry_length(
    reg: Registry, field: FieldLayout
) -> None:
    assert field.line_points_m[-1] == (0.0, 0.0)
    length_m = sum(
        ((x1 - x0) ** 2 + (z1 - z0) ** 2) ** 0.5
        for (x0, z0), (x1, z1) in zip(field.line_points_m, field.line_points_m[1:], strict=False)
    )
    assert length_m == pytest.approx(reg.number("grid.evacuation_line_length_km") * 1000.0)
    # +Z is north: the plant lies north of the POI.
    assert field.substation.z_min_m > 0.0
    assert all(b.rect.z_min_m > field.substation.z_max_m for b in field.pv_blocks)


def test_pv_feeder_length_lies_within_the_route_range(reg: Registry, field: FieldLayout) -> None:
    routes = field.pv_feeder_route_km()
    assert len(routes) == reg.number("pv.mv_feeder_count")
    lumped = reg.number("substation.mv_pv_feeder_length_km")
    assert min(routes.values()) <= lumped <= max(routes.values()), routes


def test_ids_match_the_equipment_catalogue(reg: Registry, field: FieldLayout) -> None:
    topo = load_topology(registry=reg).topology
    assert topo is not None
    catalogue = load_equipment(reg, topo).catalogue
    assert catalogue is not None
    ids = {eq.id for eq in catalogue.equipment}
    parents = {eq.id: (eq.parent.root if eq.parent else None) for eq in catalogue.equipment}
    for b in field.pv_blocks:
        assert b.id in ids
        assert parents[b.id] == f"PV-C{b.feeder}"
    for bb in field.bess_blocks:
        assert bb.id in ids
        assert parents[bb.id] == f"BESS-C{bb.feeder}"


def test_published_layout_json_matches_a_fresh_export(reg: Registry, field: FieldLayout) -> None:
    saved = json.loads(DEFAULT_LAYOUT_JSON_PATH.read_text(encoding="utf-8"))
    fresh = layout_to_json(field, reg)
    # A release does not remake what it does not change: the file keeps the engine that made it.
    assert saved == {**fresh, "engine_version": saved["engine_version"]}
