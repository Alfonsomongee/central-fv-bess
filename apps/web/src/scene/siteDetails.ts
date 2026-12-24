/** Handholes of the medium-voltage cables and pad of the battery yard, placed from `layout.json`. */
import type { FieldLayout, Point, Rect } from "../data/layout";

/** Precast MV cable handhole (arqueta) with a cast lid, nearly flush with the ground. */
export const HANDHOLE = { sideM: 1.1, heightM: 0.12, offsetM: 3.5 } as const;

/** One handhole south of every PV MV station and BESS skid, where the MV cables leave. */
export function handholePositions(layout: FieldLayout): Point[] {
  const off = HANDHOLE.offsetM;
  return [
    ...layout.pvBlocks.map((b): Point => [b.station[0], b.station[1] - off]),
    ...layout.bessBlocks.map((b): Point => [b.skid[0], b.skid[1] - off]),
  ];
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
