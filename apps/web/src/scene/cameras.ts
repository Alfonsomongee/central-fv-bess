/**
 * Cinematic camera framings of the chapters and BESS cutaway (PRODUCT §5, ADR 0012).
 * Built strictly from `layout.json`, so framings follow the plant if the layout changes.
 */
import type { BessBlock, FieldLayout, Rect } from "../data/layout";
import type { CameraPreset } from "../story/story";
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

export function cameraPose(preset: CameraPreset, layout: FieldLayout): CameraPose {
  if (preset === "field") {
    // Low grazing sunrise view along a front PV block so backtracking shadows, reflective solar
    // glass, MV station and the physical morning horizon all read together.
    const block = [...layout.pvBlocks].sort((a, b) => b.rect[3] - a.rect[3])[0];
    if (!block) throw new RangeError("layout has no PV blocks");
    const [cx, cz] = centre(block.rect);
    return { target: at(cx, 0, cz), position: at(cx + 46, 17, cz - 92) };
  }

  if (preset === "bess") {
    // South-west 3/4 view across the BESS yard looking north-east so the 64 containers, 16 MV
    // skids, TR-30-220, AIS 220 kV gantries and background PV field compose one clear frame.
    const yard = union(layout.bessBlocks.map((b) => b.rect));
    const [cx, cz] = centre(yard);
    const span = Math.max(yard[2] - yard[0], yard[3] - yard[1]);
    return { target: at(cx, 0, cz), position: at(cx - span * 0.78, 28, cz - span * 0.88) };
  }

  if (preset === "event") {
    // Chapter 6 RMS event framing: BESS yard, TR-30-220, AIS 220 kV and first evacuation towers
    // centered cleanly between left narrative panel and right EventChartPanel.
    const [sx, sz] = centre(layout.substation);
    const yard = union(layout.bessBlocks.map((b) => b.rect));
    const [bx, bz] = centre(yard);
    const tx = sx * 0.56 + bx * 0.44;
    const tz = (sz + bz) * 0.5 - 12;
    return { target: at(tx, 0, tz), position: at(tx - 92, 44, tz - 168) };
  }

  if (preset === "substation") {
    // Substation, main transformer and the start of the 220 kV line, from the south-west.
    const [sx, sz] = centre(layout.substation);
    return { target: at(sx, 0, sz), position: at(sx - 96, 46, sz - 128) };
  }

  if (preset === "plant") {
    // Whole plant, for the balance and the closing: the target is the middle of the fence and the view
    // gives the text panel no extra room, because the camera shifts the projection by itself (viewOffset).
    const [fx, fz] = centre(layout.fence);
    const span = Math.max(layout.fence[2] - layout.fence[0], layout.fence[3] - layout.fence[1]);
    return { target: at(fx, 0, fz), position: at(fx + span * 0.62, span * 0.3, fz - span * 0.62) };
  }

  // Heroic architectural 3/4 overview from south-east: low grazing elevation removes empty
  // foreground dirt and shifts substation, BESS yard and diagonal PV rows into the right two-thirds
  // clear of the left editorial veil.
  const [sx, sz] = centre(layout.substation);
  return {
    target: at(sx - 135, 0, sz + 145),
    position: at(sx + 215, 76, sz - 150),
  };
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

/** Height above the ground (m) of the subject label of each framing, over the equipment it names. */
const SUBJECT_LABEL_HEIGHT_M: Readonly<Partial<Record<CameraPreset, number>>> = { field: 7, bess: 9, substation: 16 };

/** Scene point where the subject label of a framing is anchored: its target, raised; null for wide shots. */
export function subjectAnchor(preset: CameraPreset, layout: FieldLayout): Vec3 | null {
  const height = SUBJECT_LABEL_HEIGHT_M[preset];
  if (height === undefined) return null;
  const { target } = cameraPose(preset, layout);
  return [target[0], target[1] + height, target[2]];
}
