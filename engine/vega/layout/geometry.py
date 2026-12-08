"""Field layout of the plant in scene coordinates (ADR 0010).

Coordinates in metres: x east, z north, origin at the POI. Every dimension comes from
data/registry/ (pv.*, bess.*, grid.*, layout.*) or from vega.pv.layout.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from typing import Any

from vega import __version__
from vega.pv.layout import compute_pv_layout
from vega.registry.check import REPO_ROOT, Registry

DEFAULT_LAYOUT_JSON_PATH = REPO_ROOT / "apps" / "web" / "public" / "layout" / "layout.json"
LAYOUT_SCHEMA_VERSION = "1"


def _num(reg: Registry, key: str) -> float:
    val = reg.parameters[key].value
    if not isinstance(val, int | float) or isinstance(val, bool):
        raise TypeError(f"Registry parameter {key!r} must be numeric, got {type(val).__name__}")
    return float(val)


def _int(reg: Registry, key: str) -> int:
    val = _num(reg, key)
    if not val.is_integer():
        raise ValueError(f"Registry parameter {key!r} must be an integer, got {val}")
    return int(val)


@dataclass(frozen=True)
class Rect:
    """Axis-aligned rectangle in plan (x east, z north), metres."""

    x_min_m: float
    z_min_m: float
    x_max_m: float
    z_max_m: float

    @property
    def centre(self) -> tuple[float, float]:
        return ((self.x_min_m + self.x_max_m) / 2.0, (self.z_min_m + self.z_max_m) / 2.0)

    def overlaps(self, other: Rect) -> bool:
        """True if the interiors intersect (touching edges do not count)."""
        return (
            self.x_min_m < other.x_max_m
            and other.x_min_m < self.x_max_m
            and self.z_min_m < other.z_max_m
            and other.z_min_m < self.z_max_m
        )

    def contains(self, other: Rect) -> bool:
        return (
            self.x_min_m <= other.x_min_m
            and other.x_max_m <= self.x_max_m
            and self.z_min_m <= other.z_min_m
            and other.z_max_m <= self.z_max_m
        )

    def contains_point(self, x_m: float, z_m: float) -> bool:
        return self.x_min_m <= x_m <= self.x_max_m and self.z_min_m <= z_m <= self.z_max_m

    def as_list(self) -> list[float]:
        return [self.x_min_m, self.z_min_m, self.x_max_m, self.z_max_m]


@dataclass(frozen=True)
class PVBlock:
    """One MV station with its trackers: `rows` trackers east-west in `columns` north-south."""

    id: str
    feeder: int
    rect: Rect
    rows: int
    columns: int
    row_pitch_m: float
    tracker_length_m: float
    tracker_width_m: float
    column_gap_m: float
    station_x_m: float
    station_z_m: float

    def tracker_footprints(self) -> list[Rect]:
        """Plan footprint of every tracker with the modules flat (0° tilt)."""
        out: list[Rect] = []
        for c in range(self.columns):
            z0 = self.rect.z_min_m + c * (self.tracker_length_m + self.column_gap_m)
            for r in range(self.rows):
                xc = self.rect.x_min_m + (r + 0.5) * self.row_pitch_m
                half = self.tracker_width_m / 2.0
                out.append(Rect(xc - half, z0, xc + half, z0 + self.tracker_length_m))
        return out


@dataclass(frozen=True)
class BessBlock:
    """Containers in 2 x 2 around the MV skid (ADR 0010)."""

    id: str
    feeder: int
    rect: Rect
    containers: tuple[Rect, ...]
    skid_x_m: float
    skid_z_m: float


@dataclass(frozen=True)
class FieldLayout:
    pv_blocks: tuple[PVBlock, ...]
    bess_blocks: tuple[BessBlock, ...]
    fence: Rect
    substation: Rect
    line_points_m: tuple[tuple[float, float], ...]

    def _route_km(self, x_m: float, z_m: float) -> float:
        """Distance along orthogonal roads from the substation centre."""
        sx, sz = self.substation.centre
        return (abs(x_m - sx) + abs(z_m - sz)) / 1000.0

    def pv_feeder_route_km(self) -> dict[int, float]:
        """Route length from the substation to the farthest station of each PV feeder."""
        out: dict[int, float] = {}
        for b in self.pv_blocks:
            d = self._route_km(b.station_x_m, b.station_z_m)
            out[b.feeder] = max(out.get(b.feeder, 0.0), d)
        return out

    def bess_feeder_route_km(self) -> dict[int, float]:
        """Route length from the substation to the farthest skid of each BESS feeder."""
        out: dict[int, float] = {}
        for b in self.bess_blocks:
            d = self._route_km(b.skid_x_m, b.skid_z_m)
            out[b.feeder] = max(out.get(b.feeder, 0.0), d)
        return out


def compute_field_layout(reg: Registry) -> FieldLayout:
    """Place PV blocks, the substation, the BESS yard and the line (ADR 0010)."""
    pv = compute_pv_layout(reg)
    columns = _int(reg, "layout.block_tracker_columns_count")
    blocks_ew = _int(reg, "layout.blocks_east_west_count")
    if pv.mv_station_count % blocks_ew != 0:
        raise ValueError("mv_station_count is not divisible by layout.blocks_east_west_count")
    blocks_ns = pv.mv_station_count // blocks_ew
    if blocks_ns != pv.mv_feeder_count or blocks_ew != pv.mv_stations_per_feeder:
        raise ValueError("ADR 0010 needs one feeder per east-west row of blocks")
    trackers_per_block = pv.tracker_count // pv.mv_station_count
    if trackers_per_block % columns != 0:
        raise ValueError(f"{trackers_per_block} trackers per block do not fit {columns} columns")
    rows = trackers_per_block // columns

    col_gap = _num(reg, "layout.tracker_column_gap_m")
    road = _num(reg, "layout.internal_road_width_m")
    setback = _num(reg, "layout.fence_setback_m")
    sub_w = _num(reg, "layout.substation_width_m")
    sub_d = _num(reg, "layout.substation_depth_m")
    line_m = _num(reg, "grid.evacuation_line_length_km") * 1000.0
    tracker_w = _num(reg, "pv.module_length_m")  # 1P: the module length spans east-west

    block_w = rows * pv.row_pitch_m
    block_d = columns * pv.tracker_length_m + (columns - 1) * col_gap
    field_w = blocks_ew * block_w + (blocks_ew - 1) * road

    # The line runs straight north from the POI to the substation; the field fence starts one
    # road width north of the substation.
    substation = Rect(-sub_w / 2.0, line_m, sub_w / 2.0, line_m + sub_d)
    fence_z_min = substation.z_max_m + road
    x0 = -field_w / 2.0
    z0 = fence_z_min + setback

    pv_blocks: list[PVBlock] = []
    for j in range(blocks_ns):
        for i in range(blocks_ew):
            bx = x0 + i * (block_w + road)
            bz = z0 + j * (block_d + road)
            pv_blocks.append(
                PVBlock(
                    id=f"PV-B{j * blocks_ew + i + 1:02d}",
                    feeder=j + 1,
                    rect=Rect(bx, bz, bx + block_w, bz + block_d),
                    rows=rows,
                    columns=columns,
                    row_pitch_m=pv.row_pitch_m,
                    tracker_length_m=pv.tracker_length_m,
                    tracker_width_m=tracker_w,
                    column_gap_m=col_gap,
                    station_x_m=bx + block_w / 2.0,
                    station_z_m=bz - road / 2.0,
                )
            )
    field_d = blocks_ns * block_d + (blocks_ns - 1) * road
    fence = Rect(x0 - setback, fence_z_min, x0 + field_w + setback, z0 + field_d + setback)

    bess_blocks = _bess_yard(reg, substation, road)
    line = ((0.0, line_m), (0.0, 0.0))
    return FieldLayout(tuple(pv_blocks), bess_blocks, fence, substation, line)


def _bess_yard(reg: Registry, substation: Rect, road_m: float) -> tuple[BessBlock, ...]:
    """BESS yard west of the substation: one east-west row of blocks per feeder."""
    feeders = _int(reg, "bess.mv_feeder_count")
    per_feeder = _int(reg, "bess.blocks_per_feeder_count")
    if _int(reg, "bess.containers_per_block_count") != 4:
        raise ValueError("ADR 0010 places the containers of a BESS block in 2 x 2")
    c_len = _num(reg, "bess.container_length_m")
    c_wid = _num(reg, "bess.container_width_m")
    c_gap = _num(reg, "layout.bess_container_gap_m")
    b_gap = _num(reg, "layout.bess_block_gap_m")

    blk_w = 2 * c_len + c_gap
    blk_d = 2 * c_wid + c_gap
    east = substation.x_min_m - road_m
    north = substation.z_max_m
    out: list[BessBlock] = []
    for f in range(feeders):
        for k in range(per_feeder):
            x1 = east - k * (blk_w + b_gap)
            z1 = north - f * (blk_d + b_gap)
            rect = Rect(x1 - blk_w, z1 - blk_d, x1, z1)
            containers = tuple(
                Rect(
                    rect.x_min_m + a * (c_len + c_gap),
                    rect.z_min_m + b * (c_wid + c_gap),
                    rect.x_min_m + a * (c_len + c_gap) + c_len,
                    rect.z_min_m + b * (c_wid + c_gap) + c_wid,
                )
                for b in range(2)
                for a in range(2)
            )
            cx, cz = rect.centre
            out.append(
                BessBlock(
                    id=f"BESS-B{f * per_feeder + k + 1:02d}",
                    feeder=f + 1,
                    rect=rect,
                    containers=containers,
                    skid_x_m=cx,
                    skid_z_m=cz,
                )
            )
    return tuple(out)


def _r(v: float) -> float:
    """Millimetre precision keeps the JSON stable across platforms."""
    return round(v, 3)


def layout_to_json(field: FieldLayout, reg: Registry) -> dict[str, Any]:
    """Document written to apps/web/public/layout/layout.json (ADR 0010 §6)."""
    geometry: dict[str, Any] = {
        "units": {"length": "m", "x": "east", "z": "north", "origin": "POI"},
        "fence": [_r(v) for v in field.fence.as_list()],
        "substation": [_r(v) for v in field.substation.as_list()],
        "line": [[_r(x), _r(z)] for x, z in field.line_points_m],
        "pv_blocks": [
            {
                "id": b.id,
                "feeder": b.feeder,
                "rect": [_r(v) for v in b.rect.as_list()],
                "rows": b.rows,
                "columns": b.columns,
                "row_pitch_m": _r(b.row_pitch_m),
                "tracker_length_m": _r(b.tracker_length_m),
                "tracker_width_m": _r(b.tracker_width_m),
                "column_gap_m": _r(b.column_gap_m),
                "station": [_r(b.station_x_m), _r(b.station_z_m)],
            }
            for b in field.pv_blocks
        ],
        "bess_blocks": [
            {
                "id": b.id,
                "feeder": b.feeder,
                "rect": [_r(v) for v in b.rect.as_list()],
                "containers": [[_r(v) for v in c.as_list()] for c in b.containers],
                "skid": [_r(b.skid_x_m), _r(b.skid_z_m)],
            }
            for b in field.bess_blocks
        ],
        "feeder_route_km": {
            "pv": {str(k): _r(v) for k, v in sorted(field.pv_feeder_route_km().items())},
            "bess": {str(k): _r(v) for k, v in sorted(field.bess_feeder_route_km().items())},
        },
    }
    canonical = json.dumps(geometry, sort_keys=True, separators=(",", ":"))
    return {
        "schema_version": LAYOUT_SCHEMA_VERSION,
        "engine_version": __version__,
        "registry_hash": reg.registry_hash,
        "layout_hash": hashlib.sha256(canonical.encode("utf-8")).hexdigest(),
        **geometry,
    }
