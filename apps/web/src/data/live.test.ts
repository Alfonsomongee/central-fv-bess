import { describe, expect, it } from "vitest";
import {
  hasExplicitDayParam,
  nowPosition,
  observedUntil,
  parseDaySource,
  parseLiveIndex,
  pickPreferredRealDay,
  runLocation,
  usableRealDay,
} from "./live";
import { PUBLISHED_RUN_DATE, type RunData } from "./run";

const INDEX = {
  schema_version: 1,
  generated_utc: "2026-12-10T14:41:36Z",
  engine_version: "0.1.0",
  timezone_display: "Europe/Madrid",
  runs: [
    {
      kind: "observed",
      date: "2026-12-09",
      available: true,
      file: "observed",
      run_id: "vega-observed-2026-12-09",
      registry_hash: "r1",
      topology_hash: "t1",
    },
    { kind: "scheduled", date: "2026-12-11", available: false, reason: "OMIE has not published it yet" },
  ],
};

describe("live index (ADR 0014)", () => {
  it("parses available and missing days", () => {
    const idx = parseLiveIndex(INDEX);
    expect(idx.generatedUtc).toBe("2026-12-10T14:41:36Z");
    expect(idx.runs[0]).toEqual({
      kind: "observed",
      date: "2026-12-09",
      available: true,
      file: "observed",
      registryHash: "r1",
      topologyHash: "t1",
    });
    expect(idx.runs[1]).toEqual({
      kind: "scheduled",
      date: "2026-12-11",
      available: false,
      reason: "OMIE has not published it yet",
    });
  });

  it("refuses what it does not understand", () => {
    expect(() => parseLiveIndex({ ...INDEX, schema_version: 2 })).toThrow();
    expect(() => parseLiveIndex({ ...INDEX, runs: [{ ...INDEX.runs[0], file: "../x" }] })).toThrow();
    expect(() => parseLiveIndex({ ...INDEX, runs: [{ ...INDEX.runs[0], date: "9/12" }] })).toThrow();
    expect(() => parseLiveIndex({ ...INDEX, runs: [{ ...INDEX.runs[0], kind: "now" }] })).toThrow();
  });

  it("offers a real day only when it was computed with the loaded registry and topology", () => {
    const idx = parseLiveIndex(INDEX);
    expect(usableRealDay(idx, "observed", "r1", "t1")?.file).toBe("observed");
    expect(usableRealDay(idx, "observed", "r2", "t1")).toBeNull();
    expect(usableRealDay(idx, "observed", "r1", "t2")).toBeNull();
    expect(usableRealDay(idx, "observed", null, "t1")).toBeNull();
    expect(usableRealDay(idx, "scheduled", "r1", "t1")).toBeNull();
    expect(usableRealDay(null, "observed", "r1", "t1")).toBeNull();
  });

  it("falls back to the published day", () => {
    const idx = parseLiveIndex(INDEX);
    expect(runLocation("extreme", null)).toEqual({ id: PUBLISHED_RUN_DATE });
    expect(runLocation("observed", null)).toEqual({ id: PUBLISHED_RUN_DATE });
    expect(runLocation("observed", usableRealDay(idx, "observed", "r1", "t1"), "https://x/")).toEqual({
      id: "observed",
      baseUrl: "https://x/",
    });
  });

  it("reads the day from the URL", () => {
    expect(parseDaySource("?t=14:00&day=observed")).toBe("observed");
    expect(parseDaySource("?day=scheduled")).toBe("scheduled");
    expect(parseDaySource("?day=today")).toBe("today");
    expect(parseDaySource("?day=now")).toBe("extreme");
    expect(parseDaySource("")).toBe("extreme");
  });

  it("accepts today's run (ADR 0015) and prefers today -> observed -> scheduled (ADR 0026)", () => {
    const idx = parseLiveIndex({
      ...INDEX,
      runs: [...INDEX.runs, { ...INDEX.runs[0], kind: "today", date: "2026-12-10", file: "today" }],
    });
    expect(usableRealDay(idx, "today", "r1", "t1")?.file).toBe("today");
    expect(pickPreferredRealDay(idx, "r1", "t1")).toBe("today");
    expect(pickPreferredRealDay(parseLiveIndex(INDEX), "r1", "t1")).toBe("observed");
    expect(pickPreferredRealDay(idx, "wrong", "t1")).toBeNull();
    expect(hasExplicitDayParam("?day=extreme")).toBe(true);
    expect(hasExplicitDayParam("?day=today")).toBe(true);
    expect(hasExplicitDayParam("?day=invalido")).toBe(false);
    expect(hasExplicitDayParam("?t=14:00")).toBe(false);
  });
});

/** Synthetic run of `steps` 15-minute quarters from `startIsoUtc`. */
function dstRun(startIsoUtc: string, steps: number): RunData {
  const start = Date.parse(startIsoUtc);
  const timeUtc = Array.from({ length: steps }, (_, i) => new Date(start + i * 15 * 60_000));
  return { steps, timeUtc, manifest: {} } as unknown as RunData;
}

/** A 96-step run of local 2026-12-10 (Madrid, UTC+1): 23:00 UTC on the 9th to 23:00 on the 10th. */
function dayRun(observedUntilUtc?: string): RunData {
  const start = Date.parse("2026-12-09T23:00:00Z");
  const timeUtc = Array.from({ length: 96 }, (_, i) => new Date(start + i * 15 * 60_000));
  return {
    steps: 96,
    timeUtc,
    manifest: { ...(observedUntilUtc ? { observed_until_utc: observedUntilUtc } : {}) },
  } as unknown as RunData;
}

describe("today's run at the real time (ADR 0015)", () => {
  it("places now as a fractional step inside the day", () => {
    const run = dayRun();
    expect(nowPosition(run, new Date("2026-12-09T23:00:00Z"))).toBe(0);
    expect(nowPosition(run, new Date("2026-12-10T12:07:30Z"))).toBeCloseTo(52.5, 6);
    // The playhead stops at the last step (clampPlayhead): the last quarter reads as its start.
    expect(nowPosition(run, new Date("2026-12-10T22:59:00Z"))).toBe(95);
  });

  it("never shows another day as now", () => {
    const run = dayRun();
    expect(nowPosition(run, new Date("2026-12-09T22:59:59Z"))).toBeNull();
    expect(nowPosition(run, new Date("2026-12-10T23:00:00Z"))).toBeNull();
  });

  it("reads where satellite observation ends", () => {
    expect(observedUntil(dayRun("2026-12-10T15:00:00Z"))?.toISOString()).toBe("2026-12-10T15:00:00.000Z");
    expect(observedUntil(dayRun())).toBeNull();
    expect(observedUntil(dayRun("not a date"))).toBeNull();
  });

  it("handles 92-quarter spring DST and 100-quarter autumn DST days without out-of-range positions", () => {
    const spring = dstRun("2026-03-28T23:00:00Z", 92);
    expect(nowPosition(spring, new Date("2026-03-29T21:45:00Z"))).toBe(91);
    expect(nowPosition(spring, new Date("2026-03-29T22:00:00Z"))).toBeNull();

    const autumn = dstRun("2026-10-24T22:00:00Z", 100);
    expect(nowPosition(autumn, new Date("2026-10-25T22:45:00Z"))).toBe(99);
    expect(nowPosition(autumn, new Date("2026-10-25T23:00:00Z"))).toBeNull();
  });
});
