/**
 * Civil-works details that make the yards read as built (DESIGN §6, PRE_LAUNCH_AUDIT 2.1):
 * precast curbs around the gravel pads, lighting/CCTV poles at the yard corners and MV cable
 * handholes beside each MV station and BESS skid.
 *
 * Like the oaks in `scenery.ts`, none of this is selectable equipment and no size reaches the user
 * as a figure, so the shapes live here instead of in the registry (ADR 0012 covers equipment).
 * Placement is derived from `layout.json` only, so it follows any change of the layout.
 */
import type { FieldLayout, Point, Rect } from "../data/layout";

/** Precast concrete curb around a gravel pad. */
export const CURB = { widthM: 0.15, heightM: 0.2 } as const;

/** Galvanised lighting/CCTV pole with a short arm, a luminaire and a camera housing. */
export const POLE = {
  heightM: 8,
  radiusM: 0.07,
  armM: 1.2,
  insetM: 1.5,
} as const;

/** Precast MV cable handhole (arqueta) with a cast lid, nearly flush with the ground. */
export const HANDHOLE = { sideM: 1.1, heightM: 0.12, offsetM: 3.5 } as const;

/** Earthing inspection pit and copper grounding riser beside substation corners and BESS skids. */
export const GROUNDING = {
  pitSideM: 0.45,
  pitHeightM: 0.14,
  riserRadiusM: 0.024,
  riserHeightM: 0.62,
  strapLengthM: 0.24,
  substationInsetM: 2.8,
  skidOffsetX: 2.4,
  skidOffsetZ: 2.0,
} as const;

/** One straight curb piece: centre (layout x east, z north), length along x or z, axis. */
export interface CurbPiece {
  readonly center: Point;
  readonly lengthM: number;
  readonly alongX: boolean;
}

/** The four curb pieces around `rect`, sitting just outside its edge. */
export function curbPieces(rect: Rect): CurbPiece[] {
  const [x0, z0, x1, z1] = rect;
  const h = CURB.widthM / 2;
  const w = x1 - x0 + CURB.widthM * 2;
  const d = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  return [
    { center: [cx, z0 - h], lengthM: w, alongX: true },
    { center: [cx, z1 + h], lengthM: w, alongX: true },
    { center: [x0 - h, cz], lengthM: d, alongX: false },
    { center: [x1 + h, cz], lengthM: d, alongX: false },
  ];
}

/** Pole positions at the corners of each yard, inset so they stand on the gravel. */
export function polePositions(rects: readonly Rect[]): Point[] {
  const i = POLE.insetM;
  return rects.flatMap(([x0, z0, x1, z1]) => [
    [x0 + i, z0 + i],
    [x1 - i, z0 + i],
    [x0 + i, z1 - i],
    [x1 - i, z1 - i],
  ]);
}

/** One handhole south of every PV MV station and BESS skid, where the MV cables leave. */
export function handholePositions(layout: FieldLayout): Point[] {
  const off = HANDHOLE.offsetM;
  return [
    ...layout.pvBlocks.map((b): Point => [b.station[0], b.station[1] - off]),
    ...layout.bessBlocks.map((b): Point => [b.skid[0], b.skid[1] - off]),
  ];
}

/** Earth-pit + copper grounding riser positions inside the substation corners and by each BESS skid. */
export function groundingPositions(layout: FieldLayout): Point[] {
  const [x0, z0, x1, z1] = layout.substation;
  const ins = GROUNDING.substationInsetM;
  const subPoints: Point[] = [
    [x0 + ins, z0 + ins],
    [x1 - ins, z0 + ins],
    [x0 + ins, z1 - ins],
    [x1 - ins, z1 - ins],
  ];
  const bessPoints: Point[] = layout.bessBlocks.map((b): Point => [
    b.skid[0] + GROUNDING.skidOffsetX,
    b.skid[1] - GROUNDING.skidOffsetZ,
  ]);
  return [...subPoints, ...bessPoints];
}

/** BESS yard pad: the BESS blocks plus a margin, as drawn by the terrain. */
export function bessPadRect(layout: FieldLayout, marginM: number): Rect | null {
  if (layout.bessBlocks.length === 0) return null;
  return [
    Math.min(...layout.bessBlocks.map((b) => b.rect[0])) - marginM,
    Math.min(...layout.bessBlocks.map((b) => b.rect[1])) - marginM,
    Math.max(...layout.bessBlocks.map((b) => b.rect[2])) + marginM,
    Math.max(...layout.bessBlocks.map((b) => b.rect[3])) + marginM,
  ];
}
