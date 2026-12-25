/**
 * The year by quarters of an hour (`runs/year-raster.json` and `.bin`, ADR 0047): a table of days by the 96
 * quarters of the local clock for each signal, as whole numbers in a gzip stream of its own.
 */
import { fetchArrayBuffer, fetchJson } from "./http";
import { isIntact } from "./run";

export const RASTER_SIGNALS = ["price_es_eur_per_mwh", "p_pv_mw", "p_bess_mw", "soc_pct", "p_pv_curtailed_mw"] as const;
export type RasterSignalKey = (typeof RASTER_SIGNALS)[number];

export interface YearRasterData {
  readonly periodStart: string;
  readonly registryHash: string;
  readonly days: number;
  readonly quarters: number;
  /** Row by row, one day after another; NaN in the hour that the clock skips in spring. */
  readonly values: Readonly<Record<RasterSignalKey, Float32Array>>;
  /** The day of 25 hours: its second pass by the same quarters, which is not in the table. */
  readonly longDay: LongDay | null;
}

export interface LongDay {
  readonly day: number;
  readonly quarters: readonly number[];
  readonly values: Readonly<Record<RasterSignalKey, readonly number[]>>;
}

interface Layout {
  readonly periodStart: string;
  readonly registryHash: string;
  readonly file: string;
  readonly sha256: string;
  readonly shape: readonly [number, number, number];
  readonly nodata: number;
  readonly signals: readonly { readonly key: string; readonly scale: number; readonly offset: number }[];
  /** Whole numbers, as in the table. */
  readonly longDay: { readonly day: number; readonly quarters: readonly number[]; readonly raw: Readonly<Record<string, unknown>> } | null;
}

type Json = Record<string, unknown>;
const isRecord = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

const isWholes = (v: unknown): v is number[] => Array.isArray(v) && v.every((n) => Number.isInteger(n));

export function parseRasterLayout(json: unknown): Layout {
  const bad = (what: string): never => {
    throw new Error(`year raster: ${what}`);
  };
  if (!isRecord(json) || json.schema_version !== 1) return bad("unsupported schema");
  const { year, binary, time, signals, registry_hash: registryHash } = json;
  if (!isRecord(year) || !isRecord(binary) || !isRecord(time) || !Array.isArray(signals) || typeof registryHash !== "string") return bad("malformed");
  const { shape, order, dtype, byte_order: endian, compression, file, raw_sha256: sha256, nodata } = binary;
  if (dtype !== "int16" || endian !== "little" || compression !== "gzip" || String(order) !== "signal,day,quarter") return bad("unknown encoding");
  if (!Array.isArray(shape) || shape.length !== 3 || !shape.every((n) => Number.isInteger(n))) return bad("malformed shape");
  if (typeof file !== "string" || typeof sha256 !== "string" || typeof nodata !== "number" || typeof year.period_start_local !== "string") return bad("malformed");
  const long = Array.isArray(time.dst_days) ? (time.dst_days as unknown[]).find((d): d is Json => isRecord(d) && isRecord(d.second_pass)) : undefined;
  return {
    periodStart: year.period_start_local,
    registryHash,
    file,
    sha256,
    shape: shape as [number, number, number],
    nodata,
    signals: signals.map((s: unknown) =>
      isRecord(s) && typeof s.key === "string" && typeof s.scale === "number" && typeof s.offset === "number"
        ? { key: s.key, scale: s.scale, offset: s.offset }
        : bad("malformed signal"),
    ),
    longDay:
      long && typeof long.day_index === "number" && isWholes(long.columns) && isRecord(long.second_pass)
        ? { day: long.day_index, quarters: long.columns, raw: long.second_pass }
        : null,
  };
}

/** Reads the whole numbers of the table. */
export function decodeRaster(layout: Layout, raw: ArrayBuffer): YearRasterData {
  const [count, days, quarters] = layout.shape;
  const cells = days * quarters;
  if (raw.byteLength !== count * cells * 2) throw new Error("year raster: wrong length");
  const view = new DataView(raw);
  const second: Partial<Record<RasterSignalKey, number[]>> = {};
  const values = Object.fromEntries(
    RASTER_SIGNALS.map((key) => {
      const at = layout.signals.findIndex((s) => s.key === key);
      const signal = layout.signals[at];
      if (!signal) throw new Error(`year raster: ${key} is missing`);
      if (layout.longDay) {
        const again = layout.longDay.raw[key];
        if (!isWholes(again) || again.length !== layout.longDay.quarters.length) throw new Error(`year raster: ${key} lacks the repeated hour`);
        second[key] = again.map((n) => signal.offset + signal.scale * n);
      }
      const out = new Float32Array(cells);
      for (let i = 0; i < cells; i++) {
        const n = view.getInt16((at * cells + i) * 2, true);
        out[i] = n === layout.nodata ? NaN : signal.offset + signal.scale * n;
      }
      return [key, out];
    }),
  ) as Record<RasterSignalKey, Float32Array>;
  const longDay = layout.longDay && { day: layout.longDay.day, quarters: layout.longDay.quarters, values: second as Record<RasterSignalKey, number[]> };
  return { periodStart: layout.periodStart, registryHash: layout.registryHash, days, quarters, values, longDay };
}

async function gunzip(data: ArrayBuffer): Promise<ArrayBuffer> {
  return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

export async function loadYearRaster(): Promise<YearRasterData> {
  const base = `${import.meta.env.BASE_URL}runs/`;
  const layout = parseRasterLayout(await fetchJson(`${base}year-raster.json`, { label: "year raster" }));
  const raw = await gunzip(await fetchArrayBuffer(`${base}${layout.file}`, { label: "year raster table" }));
  if (!(await isIntact(raw, layout.sha256))) throw new Error("year raster: other contents than published");
  return decodeRaster(layout, raw);
}

/** Local date of a row, `YYYY-MM-DD`. */
export function rasterDate(raster: Pick<YearRasterData, "periodStart">, day: number): string {
  return new Date(Date.parse(`${raster.periodStart}T00:00:00Z`) + day * 86_400_000).toISOString().slice(0, 10);
}

/** Time of the clock at which a column starts, `HH:MM`. */
export function quarterTime(quarter: number): string {
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${pad(Math.floor(quarter / 4))}:${pad((quarter % 4) * 15)}`;
}
