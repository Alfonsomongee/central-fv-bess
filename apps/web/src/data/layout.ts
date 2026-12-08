/**
 * Field layout written by `vega layout export` (ADR 0010). Coordinates in metres with x east,
 * z north and the POI at the origin; the scene converts them with `toScene` (scene/frame.ts).
 */

/** [x_min, z_min, x_max, z_max] in metres. */
export type Rect = readonly [number, number, number, number];
export type Point = readonly [number, number];

export interface PVBlock {
  readonly id: string;
  readonly feeder: number;
  readonly rect: Rect;
  readonly rows: number;
  readonly columns: number;
  readonly rowPitchM: number;
  readonly trackerLengthM: number;
  readonly trackerWidthM: number;
  readonly columnGapM: number;
  readonly station: Point;
}

export interface BessBlock {
  readonly id: string;
  readonly feeder: number;
  readonly rect: Rect;
  readonly containers: readonly Rect[];
  readonly skid: Point;
}

export interface FieldLayout {
  readonly layoutHash: string;
  readonly registryHash: string;
  readonly fence: Rect;
  readonly substation: Rect;
  readonly line: readonly Point[];
  readonly pvBlocks: readonly PVBlock[];
  readonly bessBlocks: readonly BessBlock[];
}

export class LayoutFormatError extends Error {
  override name = "LayoutFormatError";
}

function obj(v: unknown, where: string): Record<string, unknown> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) {
    throw new LayoutFormatError(`${where} must be an object`);
  }
  return v as Record<string, unknown>;
}

function num(v: unknown, where: string): number {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new LayoutFormatError(`${where} must be a number`);
  return v;
}

function str(v: unknown, where: string): string {
  if (typeof v !== "string") throw new LayoutFormatError(`${where} must be a string`);
  return v;
}

function tuple(v: unknown, n: number, where: string): number[] {
  if (!Array.isArray(v) || v.length !== n) throw new LayoutFormatError(`${where} must have ${String(n)} numbers`);
  return v.map((x, i) => num(x, `${where}[${String(i)}]`));
}

const rect = (v: unknown, where: string) => tuple(v, 4, where) as unknown as Rect;
const point = (v: unknown, where: string) => tuple(v, 2, where) as unknown as Point;

function list(v: unknown, where: string): unknown[] {
  if (!Array.isArray(v)) throw new LayoutFormatError(`${where} must be a list`);
  return v;
}

export function parseLayout(json: unknown): FieldLayout {
  const d = obj(json, "layout");
  const pvBlocks = list(d.pv_blocks, "pv_blocks").map((raw, i): PVBlock => {
    const b = obj(raw, `pv_blocks[${String(i)}]`);
    return {
      id: str(b.id, "pv_blocks.id"),
      feeder: num(b.feeder, "pv_blocks.feeder"),
      rect: rect(b.rect, "pv_blocks.rect"),
      rows: num(b.rows, "pv_blocks.rows"),
      columns: num(b.columns, "pv_blocks.columns"),
      rowPitchM: num(b.row_pitch_m, "pv_blocks.row_pitch_m"),
      trackerLengthM: num(b.tracker_length_m, "pv_blocks.tracker_length_m"),
      trackerWidthM: num(b.tracker_width_m, "pv_blocks.tracker_width_m"),
      columnGapM: num(b.column_gap_m, "pv_blocks.column_gap_m"),
      station: point(b.station, "pv_blocks.station"),
    };
  });
  if (pvBlocks.length === 0) throw new LayoutFormatError("layout has no PV blocks");
  const bessBlocks = list(d.bess_blocks, "bess_blocks").map((raw, i): BessBlock => {
    const b = obj(raw, `bess_blocks[${String(i)}]`);
    return {
      id: str(b.id, "bess_blocks.id"),
      feeder: num(b.feeder, "bess_blocks.feeder"),
      rect: rect(b.rect, "bess_blocks.rect"),
      containers: list(b.containers, "bess_blocks.containers").map((c) => rect(c, "container")),
      skid: point(b.skid, "bess_blocks.skid"),
    };
  });
  return {
    layoutHash: str(d.layout_hash, "layout_hash"),
    registryHash: str(d.registry_hash, "registry_hash"),
    fence: rect(d.fence, "fence"),
    substation: rect(d.substation, "substation"),
    line: list(d.line, "line").map((p) => point(p, "line")),
    pvBlocks,
    bessBlocks,
  };
}

/** Plan centre (x east, z north) of every tracker of a block, as vega.layout places them. */
export function trackerCentres(b: PVBlock): Point[] {
  const out: Point[] = [];
  for (let c = 0; c < b.columns; c++) {
    const z = b.rect[1] + c * (b.trackerLengthM + b.columnGapM) + b.trackerLengthM / 2;
    for (let r = 0; r < b.rows; r++) out.push([b.rect[0] + (r + 0.5) * b.rowPitchM, z]);
  }
  return out;
}

export async function loadLayout(url = `${import.meta.env.BASE_URL}layout/layout.json`): Promise<FieldLayout> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`layout: HTTP ${String(res.status)}`);
  return parseLayout(await res.json());
}
