import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseRegistry, registryNumber } from "../data/registry";
import { parseRun, readRunParquet, stepFromLocalTime } from "../data/run";
import { parseTopology } from "../data/topology";
import { pageMessages } from "../i18n/pages";
import { deriveRunEvents, eventText } from "./events";
import { buildSingleLineSnapshot, flowDirection } from "./singleLine";
import { buildTrendsData } from "./trends";

const manifestRaw = JSON.parse(
  await readFile(new URL("../../public/runs/2026-05-26.manifest.json", import.meta.url), "utf8"),
) as unknown;
const parquetBuf = await readFile(new URL("../../public/runs/2026-05-26.parquet", import.meta.url));
const rows = await readRunParquet(parquetBuf.buffer.slice(parquetBuf.byteOffset, parquetBuf.byteOffset + parquetBuf.byteLength));
const run = parseRun(manifestRaw, rows);

const registry = parseRegistry(
  JSON.parse(await readFile(new URL("../../public/registry/registry.json", import.meta.url), "utf8")) as unknown,
);
const topology = parseTopology(
  JSON.parse(await readFile(new URL("../../public/topology/topology.json", import.meta.url), "utf8")) as unknown,
);

describe("control room single-line model", () => {
  it("conserves plant power split across the 4 PV and 4 BESS feeders at midday (14:00) and evening (22:00)", () => {
    const midday = stepFromLocalTime(run, "14:00");
    const snapMid = buildSingleLineSnapshot(topology, registry, run, midday);
    expect(snapMid.pvBranches).toHaveLength(4);
    expect(snapMid.bessBranches).toHaveLength(4);
    const sumPv = snapMid.pvBranches.reduce((s, b) => s + b.pMw, 0);
    const sumBess = snapMid.bessBranches.reduce((s, b) => s + b.pMw, 0);
    expect(sumPv).toBeCloseTo(snapMid.pPvMw, 9);
    expect(sumBess).toBeCloseTo(snapMid.pBessMw, 9);
    // At 14:00 BESS is charging (p_bess_mw < 0 -> flow down into battery).
    expect(snapMid.pBessMw).toBeLessThan(0);
    expect(snapMid.bessBranches.every((b) => b.flow === "down")).toBe(true);

    const evening = stepFromLocalTime(run, "22:00");
    const snapEve = buildSingleLineSnapshot(topology, registry, run, evening);
    // At 22:00 BESS is discharging (p_bess_mw > 0 -> flow up toward grid).
    expect(snapEve.pBessMw).toBeGreaterThan(0);
    expect(snapEve.bessBranches.every((b) => b.flow === "up")).toBe(true);
    expect(snapEve.poiFlow).toBe("up");
  });

  it("maps sign convention to flow arrows (CLAUDE.md rule 4)", () => {
    expect(flowDirection(10)).toBe("up");
    expect(flowDirection(-10)).toBe("down");
    expect(flowDirection(0)).toBe("zero");
  });
});

describe("control room day events (ISA-18.2)", () => {
  it("derives sorted chronological events covering PV, negative price, market curtailment, and BESS cycle", () => {
    const events = deriveRunEvents(run, registry);
    expect(events.length).toBeGreaterThanOrEqual(8);
    // Chronologically ordered
    for (let i = 1; i < events.length; i++) {
      const prev = events[i - 1];
      const cur = events[i];
      if (!prev || !cur) continue;
      expect(cur.step).toBeGreaterThanOrEqual(prev.step);
    }
    const codes = new Set(events.map((e) => e.code));
    expect(codes.has("PV_GEN_START")).toBe(true);
    expect(codes.has("MKT_PRICE_NONPOS")).toBe(true);
    expect(codes.has("PV_CURT_MKT_ON")).toBe(true);
    expect(codes.has("BESS_CHG_START")).toBe(true);
    expect(codes.has("BESS_DIS_START")).toBe(true);
    expect(codes.has("POI_PEAK")).toBe(true);
    // Every event has its text in both languages, with every value in place, and priority in 1..4
    for (const ev of events) {
      expect([1, 2, 3, 4]).toContain(ev.priority);
      for (const locale of ["es", "en"] as const) {
        const text = eventText(ev, pageMessages[locale], locale);
        expect(text.length).toBeGreaterThan(5);
        expect(text).not.toMatch(/[{}]/);
      }
    }
  });

  /** The published day with another state of charge: `at` maps the step to the percentage. */
  const withSoc = (at: (step: number) => number) => {
    const soc = Float64Array.from({ length: run.steps }, (_, i) => at(i));
    return deriveRunEvents({ ...run, numeric: { ...run.numeric, soc_pct: soc } }, registry);
  };
  const stepsOf = (events: ReturnType<typeof deriveRunEvents>, code: string) =>
    events.filter((e) => e.code === code).map((e) => e.step);
  const socMin = registryNumber(registry, "bess.soc_min_pct");
  const socMax = registryNumber(registry, "bess.soc_max_pct");

  it("a day that starts at a limit has not reached it (A18)", () => {
    expect(stepsOf(withSoc(() => socMin), "BESS_SOC_MIN")).toEqual([]);
    expect(stepsOf(withSoc(() => socMax), "BESS_SOC_MAX")).toEqual([]);
  });

  it("says when the battery comes back to the limit it started from", () => {
    const events = withSoc((i) => (i < 10 ? socMin : i < 40 ? socMax : socMin));
    expect(stepsOf(events, "BESS_SOC_MAX")).toEqual([10]);
    expect(stepsOf(events, "BESS_SOC_MIN")).toEqual([40]);
  });
});

describe("control room trends", () => {
  it("builds aligned series of length 96 with registry limits", () => {
    const trends = buildTrendsData(run, registry);
    expect(trends.x).toHaveLength(run.steps);
    expect(trends.poiMw).toHaveLength(run.steps);
    expect(trends.poiLimitMw).toHaveLength(run.steps);
    expect(trends.pvActualMw).toHaveLength(run.steps);
    expect(trends.bessMw).toHaveLength(run.steps);
    expect(trends.socPct).toHaveLength(run.steps);
    expect(trends.priceEurPerMwh).toHaveLength(run.steps);
    expect(trends.poiLimitMw[0]).toBe(trends.accessLimitMw);
  });
});
