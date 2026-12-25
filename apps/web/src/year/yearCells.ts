/** One quarter of the year among all: how it is chosen, moved with the keys and told. */
import { csvCredits, YEAR_SOURCES } from "../data/attribution";
import type { YearRasterData } from "../data/yearRaster";
import { quarterTime, rasterDate } from "../data/yearRaster";
import { quarterFlow, type Destination } from "./yearPaint";

export interface YearCell {
  readonly day: number;
  /** Quarter of an hour of the local clock, from midnight. */
  readonly quarter: number;
}

export interface CellReading {
  readonly date: string;
  readonly time: string;
  readonly destination: Destination;
  readonly mw: number;
  readonly price: number;
  readonly soc: number;
}

/** Values of a quarter, or null in the hour that did not exist. */
export function readCell(raster: YearRasterData, { day, quarter }: YearCell, ratedMw: number): CellReading | null {
  const i = day * raster.quarters + quarter;
  const { p_pv_mw: pv, p_bess_mw: bess, p_pv_curtailed_mw: lost, price_es_eur_per_mwh: price, soc_pct: soc } = raster.values;
  if (!Number.isFinite(pv[i])) return null;
  return {
    date: rasterDate(raster, day),
    time: quarterTime(quarter),
    ...quarterFlow(pv[i] ?? 0, bess[i] ?? 0, lost[i] ?? 0, ratedMw),
    price: price[i] ?? 0,
    soc: soc[i] ?? 0,
  };
}

/** Where a key takes the cursor, or null when it is not one of its keys. */
export function cellForKey(raster: YearRasterData, cell: YearCell, key: string): YearCell | null {
  const last = raster.days - 1;
  const dayTo = (day: number): YearCell => ({ ...cell, day: Math.min(last, Math.max(0, day)) });
  const quarterTo = (quarter: number): YearCell => ({ ...cell, quarter: Math.min(raster.quarters - 1, Math.max(0, quarter)) });
  switch (key) {
    case "ArrowRight":
      return dayTo(cell.day + 1);
    case "ArrowLeft":
      return dayTo(cell.day - 1);
    case "ArrowUp":
      return quarterTo(cell.quarter + 1);
    case "ArrowDown":
      return quarterTo(cell.quarter - 1);
    case "PageDown":
      return dayTo(sameDayOfMonth(raster, cell.day, 1));
    case "PageUp":
      return dayTo(sameDayOfMonth(raster, cell.day, -1));
    case "Home":
      return dayTo(0);
    case "End":
      return dayTo(last);
    default:
      return null;
  }
}

function sameDayOfMonth(raster: YearRasterData, day: number, months: number): number {
  const date = new Date(`${rasterDate(raster, day)}T00:00:00Z`);
  const wanted = date.getUTCDate();
  const month = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
  const length = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
  month.setUTCDate(Math.min(wanted, length));
  return Math.round((month.getTime() - Date.parse(`${raster.periodStart}T00:00:00Z`)) / 86_400_000);
}

export interface MonthStart {
  /** `YYYY-MM`. */
  readonly month: string;
  /** Row of its first day in the table. */
  readonly day: number;
}

export function monthStarts(raster: YearRasterData): MonthStart[] {
  const out: MonthStart[] = [];
  for (let day = 0; day < raster.days; day++) {
    const month = rasterDate(raster, day).slice(0, 7);
    if (out[out.length - 1]?.month !== month) out.push({ month, day });
  }
  return out;
}

export interface MonthFlow {
  readonly month: string;
  /** Megawatt hours of each way, all of them and not only the greatest of each quarter. */
  readonly gridMwh: number;
  readonly storeMwh: number;
  readonly deliverMwh: number;
  readonly lostMwh: number;
}

export function monthFlows(raster: YearRasterData): MonthFlow[] {
  const starts = monthStarts(raster);
  const { p_pv_mw: pv, p_bess_mw: bess, p_pv_curtailed_mw: curtailed } = raster.values;
  const hours = 24 / raster.quarters;
  return starts.map(({ month, day }, m) => {
    let [grid, store, deliver, lost] = [0, 0, 0, 0];
    const end = (starts[m + 1]?.day ?? raster.days) * raster.quarters;
    for (let i = day * raster.quarters; i < end; i++) {
      const [p, b, c] = [pv[i] ?? NaN, bess[i] ?? 0, curtailed[i] ?? 0];
      if (Number.isNaN(p)) continue;
      const charge = Math.max(0, -b);
      store += charge * hours;
      deliver += Math.max(0, b) * hours;
      grid += Math.max(0, p - charge) * hours;
      lost += c * hours;
    }
    return { month, gridMwh: grid, storeMwh: store, deliverMwh: deliver, lostMwh: lost };
  });
}

/**
 * Every quarter of the year, one after another: the night of 23 hours has four fewer, and the one of 25 tells the
 * same hour of the clock twice.
 */
export function rasterCsv(raster: YearRasterData): string {
  const { longDay, values } = raster;
  const keys = ["p_pv_mw", "p_bess_mw", "p_pv_curtailed_mw", "price_es_eur_per_mwh", "soc_pct"] as const;
  const row = (date: string, quarter: number, of: (key: (typeof keys)[number]) => number | undefined): string =>
    [date, quarterTime(quarter), ...keys.map((key) => String(Math.round((of(key) ?? 0) * 100) / 100))].join(",");
  const lines = [...csvCredits(YEAR_SOURCES), ["date_local", "time_local", ...keys].join(",")];
  for (let day = 0; day < raster.days; day++) {
    const date = rasterDate(raster, day);
    for (let q = 0; q < raster.quarters; q++) {
      const i = day * raster.quarters + q;
      if (!Number.isNaN(values.p_pv_mw[i])) lines.push(row(date, q, (key) => values[key][i]));
      if (longDay?.day === day && longDay.quarters[longDay.quarters.length - 1] === q) {
        longDay.quarters.forEach((again, k) => lines.push(row(date, again, (key) => longDay.values[key][k])));
      }
    }
  }
  return `${lines.join("\n")}\n`;
}
