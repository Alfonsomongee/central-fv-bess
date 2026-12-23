/**
 * Cable routes the power-flow layer travels along (ADR 0012, PRE_LAUNCH_AUDIT 3D flows).
 *
 * - **30 kV collectors are buried**: each circuit runs in its own lane of a trench on the road
 *   shoulder, never across the tracker rows. PV circuits run along the north shoulder of their
 *   row avenue and down the east shoulder of the central N-S road; BESS circuits run along their
 *   skid row and the inside of the substation's west and north fences. Every circuit ends on the
 *   north face of GIS-30KV (cable basement). Lanes are ordered so no two circuits cross.
 * - **30 kV link** GIS-30KV → TR-30-220, buried.
 * - **220 kV** along the three phase conductors: TR-30-220 → AIS → towers → POI.
 *
 * Plan coordinates `[xEastM, yUpM, zNorthM]`; the scene converts them with `toScene`.
 */
import type { FieldLayout } from "../data/layout";
import { registryNumber, type Registry } from "../data/registry";
import { evacuationConductors, sampleSpan, type PlanPoint3, type SubstationPlan } from "./substationLayout";

/** Width of one buried circuit lane and distance between lane centres (m). */
export const LANE_WIDTH_M = 1.0;
export const LANE_PITCH_M = 1.4;
/** Height of the buried-cable trace above the ground plane (pads sit at 0.08 m). */
export const TRENCH_Y_M = 0.14;

export interface FlowRoutes {
  /** 8 PV circuits (west and east branch of each of the 4 feeders), field → GIS. */
  readonly pv: readonly PlanPoint3[][];
  /** 4 BESS circuits, skids → GIS (positive power flows this way: discharge). */
  readonly bess: readonly PlanPoint3[][];
  /** Buried 30 kV link GIS → TR-30-220. */
  readonly link: readonly PlanPoint3[][];
  /** 220 kV phase conductors TR-30-220 → AIS → towers → POI. */
  readonly hv: readonly PlanPoint3[][];
}

const g = (x: number, z: number): PlanPoint3 => [x, TRENCH_Y_M, z];

export function flowRoutes(layout: FieldLayout, plan: SubstationPlan, registry: Registry): FlowRoutes {
  const roadW = registryNumber(registry, "layout.internal_road_width_m");
  const gisL = registryNumber(registry, "asset.gis_building_length_m");
  const gisW = registryNumber(registry, "asset.gis_building_width_m");
  const trW = registryNumber(registry, "asset.main_trafo_width_m");
  const [sx0, , , sz1] = layout.substation;
  const subCx = (layout.substation[0] + layout.substation[2]) / 2;
  const gisNorthZ = plan.gisCenter[1] + gisW / 2;
  const gisSouthZ = plan.gisCenter[1] - gisW / 2;
  const gisWestX = plan.gisCenter[0] - gisL / 2;
  const gisEastX = plan.gisCenter[0] + gisL / 2;

  // --- PV: 4 feeders × (west, east) branches.
  const feeders = new Map<number, number[]>();
  const rowZ = new Map<number, number>();
  for (const b of layout.pvBlocks) {
    const xs = feeders.get(b.feeder) ?? [];
    xs.push(b.station[0]);
    feeders.set(b.feeder, xs);
    rowZ.set(b.feeder, b.station[1]);
  }
  // Rows from south to north. Lane order on the east shoulder of the N-S road, west to east:
  // W1 W2 … Wn En … E2 E1. A branch entering at row k then only meets lanes of rows south of it,
  // which have not started yet, so no circuit crosses another.
  const rows = [...feeders.keys()].sort((a, b) => (rowZ.get(a) ?? 0) - (rowZ.get(b) ?? 0));
  const laneOrder = [...rows.map((f) => ({ f, side: "west" as const })), ...[...rows].reverse().map((f) => ({ f, side: "east" as const }))];
  const laneX0 = subCx + roadW / 2 + LANE_PITCH_M;
  const pv: PlanPoint3[][] = [];
  // Lanes turn east north of the substation fence (eastern lanes higher) and drop into the
  // eastern half of the GIS north face, terminations increasing eastwards: no crossings.
  const pvTermX0 = plan.gisCenter[0] + LANE_PITCH_M / 2;
  laneOrder.forEach(({ f, side }, i) => {
    const xs = feeders.get(f) ?? [];
    const z = (rowZ.get(f) ?? 0) + roadW / 2 + LANE_PITCH_M;
    const xField = side === "west" ? Math.min(...xs) : Math.max(...xs);
    const xLane = laneX0 + i * LANE_PITCH_M;
    const zTurn = sz1 + LANE_PITCH_M + i * LANE_PITCH_M * 0.75;
    const xTerm = Math.min(gisEastX - LANE_WIDTH_M, pvTermX0 + i * LANE_PITCH_M);
    pv.push([g(xField, z), g(xLane, z), g(xLane, zTurn), g(xTerm, zTurn), g(xTerm, gisNorthZ)]);
  });

  // --- BESS: one circuit per skid row, west fence then north fence (inside) to the GIS.
  // Each row's trench runs along the aisle south of its containers (not under them).
  const bessRows = new Map<number, { z: number; xWest: number }>();
  for (const b of layout.bessBlocks) {
    const cur = bessRows.get(b.feeder);
    bessRows.set(b.feeder, {
      z: Math.min(cur?.z ?? Infinity, b.rect[1]),
      xWest: Math.min(cur?.xWest ?? Infinity, b.skid[0]),
    });
  }
  // North row first: its lane is the westmost and highest, so southern rows pass inside it.
  const bessOrder = [...bessRows.values()].sort((a, b) => b.z - a.z);
  const bess: PlanPoint3[][] = bessOrder.map((r, k) => {
    const zRow = r.z - LANE_PITCH_M;
    const xLane = sx0 + LANE_PITCH_M + k * LANE_PITCH_M;
    const zTurn = sz1 - LANE_PITCH_M * 0.75 - k * LANE_PITCH_M * 0.75;
    const xTerm = Math.max(gisWestX + LANE_WIDTH_M, plan.gisCenter[0] - LANE_PITCH_M / 2 - k * LANE_PITCH_M);
    return [g(r.xWest, zRow), g(xLane, zRow), g(xLane, zTurn), g(xTerm, zTurn), g(xTerm, gisNorthZ)];
  });

  // --- 30 kV link: GIS south face → north side of TR-30-220 (LV bushings).
  const trNorthZ = plan.trafoCenter[1] + trW / 2;
  const linkX = plan.gisCenter[0] - gisL / 4;
  const link: PlanPoint3[][] = [
    [
      g(linkX, gisSouthZ),
      g(linkX, (gisSouthZ + trNorthZ) / 2),
      g(plan.trafoCenter[0] + LANE_PITCH_M * 2, (gisSouthZ + trNorthZ) / 2),
      g(plan.trafoCenter[0] + LANE_PITCH_M * 2, trNorthZ),
    ],
  ];

  // --- 220 kV: jumper TR → AIS north portal, the apparatus of the yard, slack span, line spans.
  const wires = evacuationConductors(plan, registry);
  const hv: PlanPoint3[][] = [];
  for (let ph = 0; ph < 3; ph++) {
    const jumper = wires.jumpers[ph];
    const slack = wires.slack[ph];
    if (!jumper || !slack) continue;
    const pts: PlanPoint3[] = [...sampleSpan(jumper, 8)];
    pts.push(...(wires.bay[ph] ?? []), ...sampleSpan(slack, 8));
    for (const span of wires.main[ph] ?? []) pts.push(...sampleSpan(span, 12).slice(1));
    hv.push(pts);
  }
  return { pv, bess, link, hv };
}

/** Cumulative length (m) at every vertex of a polyline. */
export function arcLengths(points: readonly PlanPoint3[]): number[] {
  const out = [0];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    out.push((out[i - 1] ?? 0) + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]));
  }
  return out;
}
