import { describe, expect, it } from "vitest";
import {
  alignToRun,
  demandUrl,
  formatRedataTimestamp,
  lastRealStep,
  parseDemandSamples,
  parseGridDemand,
  plantShareAt,
} from "./redata";
import type { RunData } from "./run";

/** Synthetic answer with the shape of `demanda-tiempo-real` (no REE data is stored in the repo). */
function answer(series: Record<string, { datetime: string; value: number }[]>): unknown {
  return {
    data: { type: "Demanda" },
    included: Object.entries(series).map(([type, values]) => ({
      type,
      attributes: { title: type, values: values.map((v) => ({ ...v, percentage: 0.25 })) },
    })),
  };
}

const five = (startIso: string, n: number, value: (k: number) => number) =>
  Array.from({ length: n }, (_, k) => ({
    datetime: new Date(Date.parse(startIso) + k * 300_000).toISOString().replace("Z", "+00:00"),
    value: value(k),
  }));

const t0 = Date.parse("2026-12-11T23:00:00Z"); // 00:00 in Madrid (CET)
const timeUtc = Array.from({ length: 4 }, (_, i) => new Date(t0 + i * 900_000));
const run = {
  manifest: { date: "2026-12-12" },
  steps: 4,
  timeUtc,
  numeric: { p_poi_mw: Float64Array.from([0, 30, 60, -5]) },
} as unknown as RunData;

describe("REData peninsular demand", () => {
  it("asks for one local day", () => {
    const url = new URL(demandUrl("2026-12-12"));
    expect(url.host).toBe("apidatos.ree.es");
    expect(url.searchParams.get("start_date")).toBe("2026-12-12T00:00");
    expect(url.searchParams.get("end_date")).toBe("2026-12-12T23:59");
  });

  it("rejects an error answer", () => {
    expect(() => parseDemandSamples({ errors: [{ status: "502" }] })).toThrow();
    expect(() => parseDemandSamples(answer({}))).toThrow();
  });

  it("averages the 5-min samples of a step and leaves incomplete steps empty", () => {
    const json = answer({
      // Real demand published only for the first 5 samples: step 1 is incomplete.
      Real: five("2026-12-11T23:00:00Z", 5, (k) => 30_000 + 300 * k),
      Prevista: five("2026-12-11T23:00:00Z", 12, () => 31_000),
      "Programada total": five("2026-12-11T23:00:00Z", 12, () => 1),
    });
    const s = parseDemandSamples(json);
    const real = alignToRun(s.realMw, timeUtc);
    expect(real[0]).toBeCloseTo(30_300, 6);
    expect(real[1]).toBeNull();
    expect(alignToRun(s.forecastMw, timeUtc)).toEqual([31_000, 31_000, 31_000, 31_000]);
    expect(alignToRun(s.scheduledMw, timeUtc)).toEqual([null, null, null, null]);
  });

  it("reads local-time instants (+01:00) as the same UTC step", () => {
    const local = answer({
      Real: [0, 1, 2].map((k) => ({ datetime: `2026-12-12T00:${String(5 * k).padStart(2, "0")}:00.000+01:00`, value: 30_000 })),
    });
    expect(alignToRun(parseDemandSamples(local).realMw, timeUtc)[0]).toBe(30_000);
  });

  it("computes the plant share and the last real step", () => {
    const json = answer({
      Real: five("2026-12-11T23:00:00Z", 6, () => 30_000),
      Prevista: five("2026-12-11T23:00:00Z", 12, () => 31_000),
    });
    const d = parseGridDemand(json, run, new Date(0));
    expect(lastRealStep(d)).toBe(1);
    expect(plantShareAt(run, d, 1)).toBeCloseTo(0.1, 9);
    expect(plantShareAt(run, d, 2)).toBeNull();
    expect(d.date).toBe("2026-12-12");
  });

  it("refuses an answer with nothing inside the run's day", () => {
    const json = answer({ Real: five("2026-12-10T00:00:00Z", 12, () => 30_000) });
    expect(() => parseGridDemand(json, run, new Date(0))).toThrow();
  });

  it("formats date and 24h time in Europe/Madrid including UTC midnight rollover", () => {
    const utc = new Date("2026-12-12T23:30:00Z"); // 2026-12-13 00:30 CET
    const esText = formatRedataTimestamp(utc, "Europe/Madrid", "es");
    const enText = formatRedataTimestamp(utc, "Europe/Madrid", "en");
    expect(esText).toContain("13/12/2026");
    expect(esText).toContain("00:30");
    expect(enText).toContain("13/12/2026");
    expect(enText).toContain("00:30");
  });

  it("aligns 5-minute samples across 92-quarter and 100-quarter DST runs", () => {
    const springStart = "2026-03-28T23:00:00Z";
    const springUtc = Array.from({ length: 92 }, (_, i) => new Date(Date.parse(springStart) + i * 900_000));
    const springSamples = parseDemandSamples({ included: [{ type: "Real", attributes: { values: five(springStart, 92 * 3, () => 25_000) } }] }).realMw;
    const alignedSpring = alignToRun(springSamples, springUtc);
    expect(alignedSpring).toHaveLength(92);
    expect(alignedSpring.every((v) => v === 25_000)).toBe(true);

    const autumnStart = "2026-10-24T22:00:00Z";
    const autumnUtc = Array.from({ length: 100 }, (_, i) => new Date(Date.parse(autumnStart) + i * 900_000));
    const autumnSamples = parseDemandSamples({ included: [{ type: "Real", attributes: { values: five(autumnStart, 100 * 3, () => 26_000) } }] }).realMw;
    const alignedAutumn = alignToRun(autumnSamples, autumnUtc);
    expect(alignedAutumn).toHaveLength(100);
    expect(alignedAutumn.every((v) => v === 26_000)).toBe(true);
  });
});
