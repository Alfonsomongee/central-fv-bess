import { describe, expect, it } from "vitest";
import { parseDaySource, parseLiveIndex, runLocation, usableRealDay } from "./live";
import { PUBLISHED_RUN_DATE } from "./run";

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
    expect(() => parseLiveIndex({ ...INDEX, runs: [{ ...INDEX.runs[0], kind: "today" }] })).toThrow();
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
    expect(parseDaySource("?day=today")).toBe("extreme");
    expect(parseDaySource("")).toBe("extreme");
  });
});
