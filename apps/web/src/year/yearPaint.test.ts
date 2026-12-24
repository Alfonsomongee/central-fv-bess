import { color } from "@vega/ui-tokens";
import { describe, expect, it } from "vitest";
import type { YearRasterData } from "../data/yearRaster";
import { paintYear, quarterFlow } from "./yearPaint";

describe("where the energy of a quarter goes", () => {
  it("names the greatest of the four ways", () => {
    expect(quarterFlow(100, 0, 20, 120)).toEqual({ destination: "grid", mw: 100 });
    // Half of the sun is stored: the grid gets what is left.
    expect(quarterFlow(100, -60, 0, 120)).toEqual({ destination: "store", mw: 60 });
    expect(quarterFlow(0, 96, 0, 120)).toEqual({ destination: "deliver", mw: 96 });
    expect(quarterFlow(30, -20, 90, 120)).toEqual({ destination: "lost", mw: 90 });
  });

  it("leaves the auxiliaries of the night at rest", () => {
    expect(quarterFlow(-0.3, 0, 0, 120).destination).toBe("rest");
  });

  it("paints days across and quarters up, and leaves clear the hour that did not exist", () => {
    const at = (...v: number[]) => Float32Array.from(v);
    const raster: YearRasterData = {
      periodStart: "2026-01-01",
      registryHash: "r",
      days: 2,
      quarters: 2,
      longDay: null,
      values: { p_pv_mw: at(0, 120, 0, NaN), p_bess_mw: at(0, 0, 120, NaN), p_pv_curtailed_mw: at(0, 0, 0, NaN), soc_pct: at(0, 0, 0, 0), price_es_eur_per_mwh: at(0, 0, 0, 0) },
    };
    const px = paintYear(raster, 120);
    const pixel = (day: number, quarter: number) => {
      const i = (quarter * 2 + day) * 4;
      return `#${[...px.slice(i, i + 3)].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}/${String(px[i + 3])}`;
    };
    expect(pixel(0, 0)).toBe(`${color.bg}/255`);
    expect(pixel(0, 1)).toBe(`${color.sun}/255`);
    expect(pixel(1, 0)).toBe(`${color.battery}/255`);
    expect(pixel(1, 1)).toBe("#000000/0");
  });
});
