/**
 * What the rows of trackers do to the light on the ground, solved in closed form. A shadow map cannot hold
 * 4.380 trackers from the first to the last without shimmering; the shadow of a strip over a plane can be
 * written down, with its width in pixels included.
 */
import { Vector4 } from "three/webgpu";
import type { FieldLayout } from "../../data/layout";
import { abs, float, floor, fract, fwidth, max, min, mix, smoothstep, uniform, type N } from "../tsl";

export interface FieldGrid {
  /** First axis of the first block, east and north, in metres. */
  readonly originE: number;
  readonly originN: number;
  readonly blockStepE: number;
  readonly blockStepN: number;
  readonly blocksE: number;
  readonly blocksN: number;
  readonly pitch: number;
  readonly rows: number;
  readonly columns: number;
  readonly length: number;
  readonly width: number;
  readonly columnStep: number;
}

/** The blocks form a regular grid; anything else is refused rather than drawn wrong. */
export function fieldGrid(layout: FieldLayout): FieldGrid {
  const first = layout.pvBlocks[0];
  if (!first) throw new Error("The layout has no PV blocks");
  const steps = (k: 0 | 1) => [...new Set(layout.pvBlocks.map((b) => Math.round(b.rect[k] * 100) / 100))].sort((a, b) => a - b);
  const east = steps(0);
  const north = steps(1);
  const step = (v: readonly number[]) => (v.length > 1 ? ((v.at(-1) ?? 0) - (v[0] ?? 0)) / (v.length - 1) : 1e6);
  return {
    originE: (east[0] ?? 0) + first.rowPitchM / 2,
    originN: north[0] ?? 0,
    blockStepE: step(east),
    blockStepN: step(north),
    blocksE: east.length,
    blocksN: north.length,
    pitch: first.rowPitchM,
    rows: first.rows,
    columns: first.columns,
    length: first.trackerLengthM,
    width: first.trackerWidthM,
    columnStep: first.trackerLengthM + first.columnGapM,
  };
}

/** Share of the interval [x-w/2, x+w/2] covered by unit pulses [0, duty) of period 1. */
const pulses = (x: N, duty: N, w: N): N => {
  const integral = (v: N): N => floor(v).mul(duty).add(min(fract(v), duty));
  return integral(x.add(w.mul(0.5))).sub(integral(x.sub(w.mul(0.5)))).div(w).clamp(0, 1);
};

export class RowLight {
  /** x: sun.x / sun.y · y: sun.z / sun.y · z: cos(tilt) · w: sin(tilt). */
  readonly state = uniform(new Vector4(0, 0, 1, 0));
  private readonly grid: FieldGrid;
  private readonly axisHeight: number;

  constructor(grid: FieldGrid, axisHeight: number) {
    this.grid = grid;
    this.axisHeight = axisHeight;
  }

  /** Share of a pixel at a height covered by strips of a half width on the rows of the field. */
  private cover(x: N, z: N, halfWidth: N, soft: N): { readonly value: N; readonly inside: N; readonly across: N } {
    const g = this.grid;
    const east = x.negate().sub(g.originE);
    const block = floor(east.add(g.pitch / 2).div(g.blockStepE)).clamp(0, g.blocksE - 1);
    const inBlock = east.sub(block.mul(g.blockStepE));
    const phase = inBlock.div(g.pitch);
    const w = max(fwidth(x).div(g.pitch), soft).clamp(0.002, 1);
    const duty = halfWidth.mul(2 / g.pitch).clamp(0, 1);
    // A pixel wider than a pitch sees the mean; the exact integral would still beat against the rows.
    const row = mix(pulses(phase.add(duty.mul(0.5)), duty, w), duty, smoothstep(0.35, 0.9, w));
    const northward = z.sub(g.originN);
    const blockN = floor(northward.div(g.blockStepN)).clamp(0, g.blocksN - 1);
    const inBlockN = northward.sub(blockN.mul(g.blockStepN));
    const wn = max(fwidth(z).div(g.columnStep), 0.002).clamp(0, 1);
    const column = pulses(inBlockN.div(g.columnStep), float(g.length / g.columnStep), wn);
    const insideE = smoothstep(-0.55, -0.45, phase).mul(smoothstep(g.rows - 0.45, g.rows - 0.55, phase));
    const lengthN = g.columns * g.columnStep;
    const insideN = smoothstep(-0.5, 0.5, inBlockN).mul(smoothstep(lengthN + 0.5, lengthN - 0.5, inBlockN));
    const inside = insideE.mul(insideN);
    return { value: row.mul(column).mul(inside), inside, across: fract(phase.add(0.5)).sub(0.5) };
  }

  /** Half width of the strips once projected along a direction of slope `lean` (x over y). */
  private halfWidth(lean: N): N {
    return abs(this.state.z.sub(this.state.w.mul(lean))).mul(this.grid.width / 2);
  }

  /** x: shade of the panels on the direct light · y: share of the sky they hide · z: inside the field. */
  at(position: N): { readonly direct: N; readonly sky: N; readonly inside: N; readonly across: N } {
    // Panel points project to the ground along the source; the scene has x to the west.
    const lean = this.state.x;
    const shadow = this.cover(position.x.add(lean.mul(this.axisHeight)), position.z.add(this.state.y.mul(this.axisHeight)), this.halfWidth(lean), float(0.02).add(abs(lean).mul(0.004)));
    const under = this.cover(position.x, position.z, float(this.grid.width * 0.5), float(0.35));
    return { direct: shadow.value, sky: under.value.mul(0.62), inside: under.inside, across: under.across };
  }

  /** For a point on the sheet of the axes seen along `view`: share of the pixel that the panels cover, and whether it is in a block. */
  panelsAlong(position: N, view: N): { readonly value: N; readonly inside: N } {
    const down = max(abs(view.y), 0.004).mul(view.y.greaterThan(0).select(1, -1));
    return this.cover(position.x, position.z, this.halfWidth(view.x.div(down)), float(0.02));
  }
}
