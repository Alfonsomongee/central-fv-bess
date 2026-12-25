/**
 * The year painted on the field. From west to east the field has as many rows as the year has days, and from
 * south to north each row has as many eighths of a tracker as the day has quarters of an hour: the plant is, to
 * the module, a table of its own year. This paints one on the other. It is a representation: no tracker does
 * at an hour what its colour says of another.
 */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, SRGBColorSpace, UnsignedByteType } from "three/webgpu";
import type { FieldLayout } from "../../data/layout";
import { YEAR_FIELD } from "../look";
import { Fn, If, abs, dFdx, dFdy, float, floor, log2, max, mix, smoothstep, texture, uniform, vec2, vec4, type N } from "../tsl";

/** A year of 365 days and a day of 24 hours by quarters: the calendar, not the plant. */
export const YEAR_DAYS = 365;
export const DAY_QUARTERS = 96;

export interface YearGrid {
  readonly days: number;
  readonly quarters: number;
  /** West and south edge of the field, in plan metres (x east, y north). */
  readonly origin: readonly [number, number];
  /** From one block to the next, eastwards and northwards. */
  readonly block: readonly [number, number];
  readonly rowsPerBlock: number;
  readonly rowPitchM: number;
  readonly columnsPerBlock: number;
  readonly columnPitchM: number;
  readonly trackerLengthM: number;
  readonly quartersPerTracker: number;
}

const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.05;

/** How the field holds a table of `days` by `quarters`, or null when it has another shape. */
export function yearGrid(layout: FieldLayout, days: number, quarters: number): YearGrid | null {
  const blocks = layout.pvBlocks;
  const one = blocks[0];
  if (!one) return null;
  const starts = (axis: 0 | 1): number[] => [...new Set(blocks.map((b) => Math.round(b.rect[axis] * 100) / 100))].sort((a, b) => a - b);
  const [wests, souths] = [starts(0), starts(1)];
  const step = (list: readonly number[]): number => (list.length > 1 ? (list[1] ?? 0) - (list[0] ?? 0) : 0);
  const block: readonly [number, number] = [step(wests), step(souths)];
  const even = (list: readonly number[], by: number): boolean => list.every((v, i) => near(v, (list[0] ?? 0) + i * by));
  const trackers = souths.length * one.columns;
  const alike = blocks.every((b) => b.rows === one.rows && b.columns === one.columns && near(b.rowPitchM, one.rowPitchM));
  if (!alike || blocks.length !== wests.length * souths.length || !even(wests, block[0]) || !even(souths, block[1])) return null;
  if (wests.length * one.rows !== days || quarters % trackers !== 0) return null;
  return {
    days,
    quarters,
    origin: [wests[0] ?? 0, souths[0] ?? 0],
    block,
    rowsPerBlock: one.rows,
    rowPitchM: one.rowPitchM,
    columnsPerBlock: one.columns,
    columnPitchM: one.trackerLengthM + one.columnGapM,
    trackerLengthM: one.trackerLengthM,
    quartersPerTracker: quarters / trackers,
  };
}

const clampTo = (v: number, most: number): number => Math.min(most, Math.max(0, v));

/** Day and quarter that a point of the plan stands for, or null outside the field. */
export function cellAt(g: YearGrid, east: number, north: number): readonly [day: number, quarter: number] | null {
  const e = east - g.origin[0];
  const n = north - g.origin[1];
  const [i, j] = [Math.floor(e / g.block[0]), Math.floor(n / g.block[1])];
  const row = Math.floor((e - i * g.block[0]) / g.rowPitchM);
  const inBlock = n - j * g.block[1];
  const column = Math.floor(inBlock / g.columnPitchM);
  const day = i * g.rowsPerBlock + clampTo(row, g.rowsPerBlock - 1);
  const trackers = g.quarters / g.quartersPerTracker / g.columnsPerBlock;
  if (e < 0 || n < 0 || day >= g.days || j >= trackers) return null;
  const c = clampTo(column, g.columnsPerBlock - 1);
  const part = clampTo(Math.floor(((inBlock - c * g.columnPitchM) / g.trackerLengthM) * g.quartersPerTracker), g.quartersPerTracker - 1);
  return [day, (j * g.columnsPerBlock + c) * g.quartersPerTracker + part];
}

export interface YearFieldState {
  /** 0 is the plant as it is; 1, the year on it. */
  readonly strength: number;
  /** Days already painted, from the west. */
  readonly until: number;
  /** Day pointed at, or null. */
  readonly day: number | null;
}

export const NO_YEAR: YearFieldState = { strength: 0, until: 0, day: null };

export class YearField {
  readonly grid: YearGrid | null;
  private readonly map: DataTexture;
  private readonly strength = uniform(0);
  private readonly until = uniform(0);
  private readonly day = uniform(-1);

  constructor(grid: YearGrid | null) {
    this.grid = grid;
    const t = new DataTexture(new Uint8Array((grid ? grid.days * grid.quarters : 1) * 4), grid?.days ?? 1, grid?.quarters ?? 1, RGBAFormat, UnsignedByteType);
    t.colorSpace = SRGBColorSpace;
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    this.map = t;
  }

  /** Colour and coverage of each quarter: rows of the picture are quarters, columns are days. */
  paint(pixels: Uint8Array): void {
    this.map.image.data?.set(pixels);
    this.map.needsUpdate = true;
  }

  /** Whether there is anything of the year to draw. */
  get shown(): boolean {
    return this.strength.value > 0;
  }

  set(s: YearFieldState): void {
    this.strength.value = this.grid ? s.strength : 0;
    this.until.value = s.until;
    this.day.value = s.day ?? -1;
  }

  /** Colour at a point of the field, with its coverage; nothing where the year is not on it. */
  at(position: N): N {
    const g = this.grid;
    if (!g) return vec4(0, 0, 0, 0);
    return Fn(() => {
      const out = vec4(0, 0, 0, 0).toVar();
      const plan = vec2(position.x.negate().sub(g.origin[0]), position.z.sub(g.origin[1]));
      const metre = max(max(abs(dFdx(plan)).length(), abs(dFdy(plan)).length()), 0.001).toVar();
      If(this.strength.greaterThan(0.001), () => {
        const block = floor(plan.div(vec2(...g.block))).toVar();
        const inside = plan.sub(block.mul(vec2(...g.block))).toVar();
        const row = floor(inside.x.div(g.rowPitchM)).clamp(0, g.rowsPerBlock - 1);
        const column = floor(inside.y.div(g.columnPitchM)).clamp(0, g.columnsPerBlock - 1).toVar();
        const part = floor(inside.y.sub(column.mul(g.columnPitchM)).div(g.trackerLengthM).mul(g.quartersPerTracker)).clamp(0, g.quartersPerTracker - 1);
        const day = block.x.mul(g.rowsPerBlock).add(row).toVar();
        const quarter = block.y.mul(g.columnsPerBlock).add(column).mul(g.quartersPerTracker).add(part);
        const uv = vec2(day.add(0.5).div(g.days), quarter.add(0.5).div(g.quarters));
        const colour = texture(this.map, uv).level(log2(metre.div(g.rowPitchM)).clamp(0, 4)).toVar();
        const painted = smoothstep(0, YEAR_FIELD.frontDays, this.until.sub(day));
        // The day pointed at keeps its light between two dark rows; the others step back a little.
        const away = abs(day.sub(this.day)).toVar();
        const beside = smoothstep(0.4, 0.6, away).mul(smoothstep(YEAR_FIELD.edgeDays + 0.6, YEAR_FIELD.edgeDays + 0.4, away));
        const light = mix(mix(float(1), float(YEAR_FIELD.rest), smoothstep(0.4, 0.6, away)), float(YEAR_FIELD.edge), beside);
        const rest = mix(float(1), light, smoothstep(-1, 0, this.day));
        out.assign(vec4(colour.rgb.mul(rest), colour.a.mul(this.strength).mul(painted)));
      });
      return out;
    })();
  }

  dispose(): void {
    this.map.dispose();
  }
}
