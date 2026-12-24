import type { PickBox } from "../pick";

/** Air that a flight leaves over what stands below, and how far around a piece it already leaves it. */
const OVER_M = 7;
const AROUND_M = 6;

/** Lowest height at which a flight may cross each point of the plant. */
export function clearance(boxes: readonly PickBox[], ground: (x: number, z: number) => number, trackerAxisM: number): (x: number, z: number) => number {
  return (x, z) => {
    const over = boxes.reduce(
      (top, b) => (x > b.min[0] - AROUND_M && x < b.max[0] + AROUND_M && z > b.min[2] - AROUND_M && z < b.max[2] + AROUND_M ? Math.max(top, b.max[1]) : top),
      ground(x, z) + trackerAxisM * 2,
    );
    return over + OVER_M;
  };
}
