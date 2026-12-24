import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { decodeRaster, parseRasterLayout, quarterTime, rasterDate, type YearRasterData } from "./yearRaster";
import { monthlyTotals, parseYear } from "./year";

const runs = new URL("../../public/runs/", import.meta.url);
const read = async (name: string) => JSON.parse(await readFile(new URL(name, runs), "utf8")) as Record<string, unknown>;
const published = async (): Promise<YearRasterData> => {
  const raw = gunzipSync(await readFile(new URL("year-raster.bin", runs)));
  return decodeRaster(parseRasterLayout(await read("year-raster.json")), raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
};

describe("the year by quarters (ADR 0047)", () => {
  it("holds every quarter of the published year", async () => {
    const r = await published();
    expect([r.days, r.quarters]).toEqual([365, 96]);
    expect(rasterDate(r, 0)).toBe("2025-12-01");
    expect(rasterDate(r, 364)).toBe("2026-11-30");
    // The night that the clock goes forward has an hour less, and only it.
    const missing = [...r.values.p_pv_mw].flatMap((v, i) => (Number.isNaN(v) ? [[Math.floor(i / 96), i % 96]] : []));
    expect(missing).toEqual([8, 9, 10, 11].map((q) => [118, q]));
    expect(r.longDay).toMatchObject({ day: 328, quarters: [8, 9, 10, 11] });
    expect(r.longDay?.values.price_es_eur_per_mwh[0]).toBeCloseTo(142.23, 6);
  });

  it("adds up to the energy that the year publishes", async () => {
    const r = await published();
    const year = parseYear(await read("year.json"));
    const sum = r.values.p_bess_mw.reduce((s, v) => s + (v > 0 ? v / 4 : 0), 0);
    const told = monthlyTotals(year, "bess_discharged_mwh").reduce((s, [, v]) => s + v, 0);
    expect(Math.abs(sum / told - 1)).toBeLessThan(0.002);
  });

  it("refuses another encoding or a table of another length", async () => {
    const json = await read("year-raster.json");
    expect(() => parseRasterLayout({ ...json, schema_version: 2 })).toThrow("schema");
    expect(() => parseRasterLayout({ ...json, binary: { ...(json.binary as object), dtype: "float32" } })).toThrow("encoding");
    expect(() => decodeRaster(parseRasterLayout(json), new ArrayBuffer(8))).toThrow("length");
  });

  it("names the quarters by the clock", () => {
    expect([0, 1, 47, 95].map(quarterTime)).toEqual(["00:00", "00:15", "11:45", "23:45"]);
  });
});
