/**
 * Camera framings of the chapters (PRODUCT §5: each chapter moves the camera for the user).
 * Built from layout.json, so they follow the plant if the layout changes. Distances are
 * framing choices of the view, not plant data.
 */
import type { FieldLayout, Rect } from "../data/layout";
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
  const fenceW = layout.fence[2] - layout.fence[0];
  if (preset === "field") {
    // The northernmost PV block, seen from the south along the tracker axes,
    // so the tilt of the rows reads in profile against the open horizon.
    const block = [...layout.pvBlocks].sort((a, b) => b.rect[3] - a.rect[3])[0];
    if (!block) throw new RangeError("layout has no PV blocks");
    const [cx, cz] = centre(block.rect);
    const span = block.rect[2] - block.rect[0];
    return { target: at(cx, 0, cz), position: at(cx + span * 0.15, span * 0.12, cz - span * 0.35) };
  }
  if (preset === "bess") {
    const yard = union(layout.bessBlocks.map((b) => b.rect));
    const [cx, cz] = centre(yard);
    const span = Math.max(yard[2] - yard[0], yard[3] - yard[1]);
    return { target: at(cx, 0, cz), position: at(cx - span * 0.9, span * 0.7, cz - span * 1.3) };
  }
  // Overview from the south-east, high enough to read the rows (PRODUCT §6, chapter 0).
  const [cx, cz] = centre(layout.fence);
  return {
    target: at(cx, 0, cz),
    position: at(cx + fenceW * 0.45, fenceW * 0.35, layout.substation[1] - fenceW * 0.15),
  };
}
