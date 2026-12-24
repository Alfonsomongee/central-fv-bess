import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { decodeRaster, parseRasterLayout } from "../data/yearRaster";
import { parseYear } from "../data/year";
import { cellForKey, monthFlows, monthStarts, rasterCsv, readCell } from "./yearCells";

const runs = new URL("../../public/runs/", import.meta.url);
const json = async (name: string) => JSON.parse(await readFile(new URL(name, runs), "utf8")) as unknown;
const raster = decodeRaster(parseRasterLayout(await json("year-raster.json")), new Uint8Array(gunzipSync(await readFile(new URL("year-raster.bin", runs)))).buffer);

describe("one quarter of the year", () => {
  it("moves with the keys and stops at the ends", () => {
    const at = { day: 31, quarter: 0 };
    expect(cellForKey(raster, at, "ArrowRight")).toEqual({ day: 32, quarter: 0 });
    expect(cellForKey(raster, at, "ArrowDown")).toEqual(at);
    expect(cellForKey(raster, at, "Home")?.day).toBe(0);
    expect(cellForKey(raster, at, "End")?.day).toBe(364);
    expect(cellForKey(raster, at, "a")).toBeNull();
    // From the 31st of January a month later is the last day of February.
    const january31 = { day: 61, quarter: 5 };
    expect(readCell(raster, january31, 120)?.date).toBe("2026-01-31");
    const next = cellForKey(raster, january31, "PageDown");
    expect(next && readCell(raster, next, 120)?.date).toBe("2026-02-28");
  });

  it("says that the hour which the clock skipped did not exist", () => {
    expect(readCell(raster, { day: 118, quarter: 9 }, 120)).toBeNull();
    expect(readCell(raster, { day: 118, quarter: 12 }, 120)?.time).toBe("03:00");
  });

  it("tells the months apart and adds each way up to the year", async () => {
    expect(monthStarts(raster).map((m) => m.month)).toHaveLength(12);
    expect(monthStarts(raster)[1]).toEqual({ month: "2026-01", day: 31 });
    const { kpis } = parseYear(await json("year.json"));
    const sum = (key: "deliverMwh" | "lostMwh") => monthFlows(raster).reduce((s, m) => s + m[key], 0);
    expect(Math.abs(sum("deliverMwh") / (kpis.bess_discharged_gwh * 1000) - 1)).toBeLessThan(0.002);
    expect(Math.abs(sum("lostMwh") / kpis.pv_curtailed_mwh - 1)).toBeLessThan(0.002);
  });

  it("gives every quarter away", () => {
    const lines = rasterCsv(raster).trimEnd().split("\n");
    expect(lines).toHaveLength(1 + 365 * 96);
    expect(lines[1]).toMatch(/^2025-12-01,00:00,/);
  });
});
