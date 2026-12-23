/**
 * Plan placement of substation equipment, weather station and 220 kV evacuation line towers
 * derived strictly from `layout.json` and `registry.json` (ADR 0010 & ADR 0012).
 * Coordinates are returned in plan metres `(xEastM, zNorthM)`; callers convert with `toScene`.
 */
import type { FieldLayout, Point, Rect } from "../data/layout";
import { registryNumber, type Registry } from "../data/registry";

export interface SubstationPlan {
  readonly aisCenter: Point;
  readonly aisRect: Rect;
  readonly trafoCenter: Point;
  readonly trafoRect: Rect;
  readonly gisCenter: Point;
  readonly gisRect: Rect;
  readonly meteoCenter: Point;
  readonly meteoRect: Rect;
  readonly poiCenter: Point;
  readonly poiRect: Rect;
  readonly towerPoints: readonly Point[];
  readonly ohlRect: Rect;
}

function rectFromCenter(cx: number, cz: number, w: number, d: number): Rect {
  return [cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2];
}

export function substationPlan(layout: FieldLayout, registry: Registry): SubstationPlan {
  const [sx0, sz0, sx1, sz1] = layout.substation;
  const cx = (sx0 + sx1) / 2;
  const subW = sx1 - sx0;

  const aisW = registryNumber(registry, "asset.ais_yard_width_m");
  const aisD = registryNumber(registry, "asset.ais_yard_depth_m");
  const trL = registryNumber(registry, "asset.main_trafo_length_m");
  const trW = registryNumber(registry, "asset.main_trafo_width_m");
  const gisL = registryNumber(registry, "asset.gis_building_length_m");
  const gisW = registryNumber(registry, "asset.gis_building_width_m");
  const metB = registryNumber(registry, "asset.meteo_base_m");
  const spanM = registryNumber(registry, "asset.ohl_tower_span_m");
  const towerArm = registryNumber(registry, "asset.ohl_tower_arm_span_m");

  // South half: 220 kV AIS switchyard aligned with the evacuation line (x = cx).
  const aisCenter: Point = [cx, sz0 + aisD / 2 + 5];
  // Center bay: 150 MVA main transformer immediately north of AIS, bushings facing south.
  const trafoCenter: Point = [cx, sz0 + aisD + 14 + trW / 2];
  // North-east bay: GIS 30 kV and control building receiving PV (north) and BESS (west) feeders.
  const gisCenter: Point = [cx + subW * 0.24, sz1 - gisW / 2 - 5];
  // North-west corner: unobstructed weather station next to the control building.
  const meteoCenter: Point = [sx0 + 14, sz1 - 12];

  // Evacuation line runs south from substation south edge (z = sz0) to POI at origin (0, 0).
  const startPt = layout.line[0] ?? [cx, sz0];
  const endPt = layout.line[layout.line.length - 1] ?? [0, 0];
  const lineLen = Math.hypot(endPt[0] - startPt[0], endPt[1] - startPt[1]);
  const spans = Math.max(2, Math.round(lineLen / spanM));
  const towerPoints: Point[] = [];
  for (let i = 0; i <= spans; i++) {
    // First tower stands 14 m south of substation fence so the slack span drops cleanly to AIS gantry.
    const t = i === 0 ? 14 / Math.max(lineLen, 1) : i / spans;
    towerPoints.push([
      startPt[0] + (endPt[0] - startPt[0]) * t,
      startPt[1] + (endPt[1] - startPt[1]) * t,
    ]);
  }

  const poiCenter: Point = [endPt[0], endPt[1]];
  const ohlRect: Rect = [
    Math.min(startPt[0], endPt[0]) - towerArm * 0.6,
    Math.min(startPt[1], endPt[1]),
    Math.max(startPt[0], endPt[0]) + towerArm * 0.6,
    Math.max(startPt[1], endPt[1]),
  ];

  return {
    aisCenter,
    aisRect: rectFromCenter(aisCenter[0], aisCenter[1], aisW, aisD),
    trafoCenter,
    trafoRect: rectFromCenter(trafoCenter[0], trafoCenter[1], trL, trW),
    gisCenter,
    gisRect: rectFromCenter(gisCenter[0], gisCenter[1], gisL, gisW),
    meteoCenter,
    meteoRect: rectFromCenter(meteoCenter[0], meteoCenter[1], metB + 2, metB + 2),
    poiCenter,
    poiRect: rectFromCenter(poiCenter[0], poiCenter[1], 18, 18),
    towerPoints,
    ohlRect,
  };
}

/** Plan point with height: `[xEastM, yUpM, zNorthM]`. */
export type PlanPoint3 = readonly [number, number, number];

/** One conductor span from `a` to `b` with a parabolic sag at mid-span (metres). */
export interface ConductorSpan {
  readonly a: PlanPoint3;
  readonly b: PlanPoint3;
  readonly sagM: number;
}

/** 220 kV conductors of the evacuation line, per phase, in plan coordinates (ADR 0012). */
export interface EvacuationConductors {
  /** TR-30-220 220 kV bushing → AIS north portal, one per phase. */
  readonly jumpers: readonly ConductorSpan[];
  /** AIS south portal → first tower, one per phase. */
  readonly slack: readonly ConductorSpan[];
  /** Through the switchgear of the yard, from the north portal to the south one, one per phase. */
  readonly bay: readonly (readonly PlanPoint3[])[];
  /** Tower-to-tower spans towards the POI, `main[phase][span]`. */
  readonly main: readonly (readonly ConductorSpan[])[];
  /** Earth wire on the tower peaks. */
  readonly earth: readonly ConductorSpan[];
  /** Height of the AIS portal conductors (the busbar across the yard runs at this height). */
  readonly aisConductorY: number;
}

/**
 * Way of each phase through the apparatus of `substation-ais.glb`: metres north of the centre of the yard and
 * height. It goes in and out of the breaker; the arrangement of the bay is illustrative (ADR 0003).
 */
const BAY_PATH: readonly (readonly [north: number, y: number])[] = [
  [10.2, 5.17], [6.35, 5.12], [3.65, 5.12], [1.56, 6.86], [1.2, 6.86], [1.2, 4.72], [0.86, 4.72], [-1.2, 5.12], [-4.15, 5.12], [-6.85, 5.12], [-10.3, 5.17],
];

/**
 * Attachment points of every 220 kV conductor, shared by the catenaries the scene draws and the
 * power flow that travels along them, so both follow the same wires.
 */
export function evacuationConductors(plan: SubstationPlan, registry: Registry): EvacuationConductors {
  const towerH = registryNumber(registry, "asset.ohl_tower_height_m");
  const armSpan = registryNumber(registry, "asset.ohl_tower_arm_span_m");
  const aisW = registryNumber(registry, "asset.ais_yard_width_m");
  const aisD = registryNumber(registry, "asset.ais_yard_depth_m");
  const aisH = registryNumber(registry, "asset.ais_gantry_height_m");
  const trL = registryNumber(registry, "asset.main_trafo_length_m");
  const trW = registryNumber(registry, "asset.main_trafo_width_m");
  const trH = registryNumber(registry, "asset.main_trafo_height_m");

  // 3 phase attachment offsets on each tower (lower-west, lower-east, upper-west matching ohl-tower-220kv.glb)
  const lowerY = towerH * 0.66 - 2.35;
  const upperY = towerH * 0.82 - 2.35;
  const phaseOffsets: readonly [number, number][] = [
    [-(armSpan / 2 - 0.18), lowerY],
    [armSpan / 2 - 0.18, lowerY],
    [-(armSpan * 0.44 - 0.18), upperY],
  ];
  const aisPhaseXs = [-aisW * 0.24, aisW * 0.24, 0];
  const trXs = [-trL * 0.54 * 0.32, trL * 0.54 * 0.32, 0];
  const aisSouthZ = plan.aisCenter[1] - aisD / 2 + 0.65;
  const aisNorthZ = plan.aisCenter[1] + aisD / 2 - 0.65;
  const aisY = aisH * 0.68 - 1.4;
  const towers = plan.towerPoints;
  const first = towers[0];

  const jumpers: ConductorSpan[] = [];
  const slack: ConductorSpan[] = [];
  const bay: PlanPoint3[][] = [];
  const main: ConductorSpan[][] = [];
  for (let ph = 0; ph < 3; ph++) {
    const [ox, oy] = phaseOffsets[ph] ?? [0, upperY];
    const aisX = plan.aisCenter[0] + (aisPhaseXs[ph] ?? 0);
    jumpers.push({
      a: [plan.trafoCenter[0] + (trXs[ph] ?? 0), trH - 0.1, plan.trafoCenter[1] - trW * 0.52 * 0.47],
      b: [aisX, aisY, aisNorthZ],
      sagM: 0.75,
    });
    bay.push([[aisX, aisY, aisNorthZ], ...BAY_PATH.map(([n, y]): PlanPoint3 => [aisX, y, plan.aisCenter[1] + n]), [aisX, aisY, aisSouthZ]]);
    if (first) slack.push({ a: [aisX, aisY, aisSouthZ], b: [first[0] + ox, oy, first[1]], sagM: 1.4 });
    const spans: ConductorSpan[] = [];
    for (let i = 0; i < towers.length - 1; i++) {
      const tA = towers[i];
      const tB = towers[i + 1];
      if (!tA || !tB) continue;
      spans.push({ a: [tA[0] + ox, oy, tA[1]], b: [tB[0] + ox, oy, tB[1]], sagM: 7.5 });
    }
    main.push(spans);
  }
  const earth: ConductorSpan[] = [];
  for (let i = 0; i < towers.length - 1; i++) {
    const tA = towers[i];
    const tB = towers[i + 1];
    if (!tA || !tB) continue;
    earth.push({ a: [tA[0], towerH - 0.15, tA[1]], b: [tB[0], towerH - 0.15, tB[1]], sagM: 5.2 });
  }
  return { jumpers, slack, bay, main, earth, aisConductorY: aisY };
}

/** Points along a sagging span, `steps + 1` of them, ends included. */
export function sampleSpan(span: ConductorSpan, steps = 10): PlanPoint3[] {
  const pts: PlanPoint3[] = [];
  for (let s = 0; s <= steps; s++) {
    const u = s / steps;
    pts.push([
      span.a[0] + (span.b[0] - span.a[0]) * u,
      span.a[1] + (span.b[1] - span.a[1]) * u - 4 * span.sagM * u * (1 - u),
      span.a[2] + (span.b[2] - span.a[2]) * u,
    ]);
  }
  return pts;
}
