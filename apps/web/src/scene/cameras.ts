/**
 * Camera framings of a chosen piece of equipment and of the BESS cutaway (PRODUCT §5, ADR 0012); the shots of the
 * tour are in stage/camera/film.ts.
 * Built strictly from `layout.json`, so framings follow the plant if the layout changes.
 */
import type { BessBlock, Rect } from "../data/layout";
import { toScene } from "./frame";

export type Vec3 = readonly [number, number, number];

export interface CameraPose {
  readonly position: Vec3;
  readonly target: Vec3;
}

const centre = (r: Rect): [number, number] => [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];

/** Scene point from plan metres (x east, z north) and height. */
function at(xEast: number, y: number, zNorth: number): Vec3 {
  const [x, z] = toScene(xEast, zNorth);
  return [x, y, z];
}

function union(rects: readonly Rect[]): Rect {
  return [
    Math.min(...rects.map((r) => r[0])),
    Math.min(...rects.map((r) => r[1])),
    Math.max(...rects.map((r) => r[2])),
    Math.max(...rects.map((r) => r[3])),
  ];
}

/** Close-up engineering cutaway framing on the front-south container of a selected BESS block. */
export function cutawayCameraPose(block: BessBlock): CameraPose {
  // Choose the southernmost, westernmost container so the open front (-Z) faces the camera cleanly.
  const sorted = [...block.containers].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const c = sorted[0] ?? block.rect;
  const [cx, cz] = centre(c);
  return {
    target: at(cx, 1.45, cz),
    position: at(cx - 5.2, 3.2, cz - 7.8),
  };
}

/** Shortest framed span (m), so a single container or trafo is not filmed from a few metres. */
const MIN_FRAMED_SPAN_M = 60;

/**
 * Framing of an equipment chosen from the directory or a shared link (DESIGN §8): a south-west
 * 3/4 view of the union of its plan rectangles, pulled back in proportion to its size.
 */
export function equipmentCameraPose(rects: readonly Rect[]): CameraPose | null {
  if (rects.length === 0) return null;
  const box = union(rects);
  const [cx, cz] = centre(box);
  const span = Math.max(MIN_FRAMED_SPAN_M, box[2] - box[0], box[3] - box[1]);
  return { target: at(cx, 0, cz), position: at(cx - span * 0.7, span * 0.55, cz - span * 0.95) };
}
