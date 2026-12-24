import { describe, expect, it, vi } from "vitest";
import {
  isCheckDue,
  liveRunSource,
  nowPosition,
  observedUntil,
  parseLiveIndex,
  pickPreferredRealDay,
  publicationTime,
  usableRealDay,
} from "./live";
import type { RunData } from "./run";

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

const FILES = {
  parquet: { path: "observed.parquet", sha256: "a".repeat(64), bytes: 1 },
  manifest: { path: "observed.manifest.json", sha256: "b".repeat(64), bytes: 1 },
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

  it("puts the version of the publication in the address of the files (A12)", () => {
    const idx = parseLiveIndex(INDEX);
    const entry = usableRealDay(idx, "observed", "r1", "t1");
    if (!entry) throw new Error("observed day missing");
    expect(liveRunSource(entry, idx, "https://x/")).toEqual({
      slot: "live/observed",
      publishedUtc: "2026-12-10T14:41:36Z",
      manifest: { url: "https://x/observed.manifest.json?v=2026-12-10T14%3A41%3A36Z" },
      parquet: { url: "https://x/observed.parquet?v=2026-12-10T14%3A41%3A36Z" },
    });
  });

  it("asks for the digests when the publication has them", () => {
    const [parquet, manifest] = ["a".repeat(64), "b".repeat(64)];
    const files = {
      parquet: { path: "observed.parquet", sha256: parquet, bytes: 1 },
      manifest: { path: "observed.manifest.json", sha256: manifest, bytes: 1 },
    };
    const idx = parseLiveIndex({ ...INDEX, runs: [{ ...INDEX.runs[0], files }] });
    const entry = usableRealDay(idx, "observed", "r1", "t1");
    if (!entry) throw new Error("observed day missing");
    expect(liveRunSource(entry, idx, "https://x/")).toMatchObject({
      manifest: { url: "https://x/observed.manifest.json?v=bbbbbbbbbbbb", sha256: manifest },
      parquet: { url: "https://x/observed.parquet?v=aaaaaaaaaaaa", sha256: parquet },
    });
    const broken = { ...files, parquet: { ...files.parquet, sha256: "x" } };
    expect(() => parseLiveIndex({ ...INDEX, runs: [{ ...INDEX.runs[0], files: broken }] })).toThrow();
  });

  it("offers the air of the day only when its name and digest can be trusted", () => {
    const sourceWith = (context: unknown) => {
      const idx = parseLiveIndex({ ...INDEX, runs: [{ ...INDEX.runs[0], files: { ...FILES, context } }] });
      const entry = usableRealDay(idx, "observed", "r1", "t1");
      return entry && liveRunSource(entry, idx, "https://x/");
    };
    const sha256 = "c".repeat(64);
    expect(sourceWith({ path: "observed.context.json", sha256, bytes: 1 })).toMatchObject({
      context: { url: "https://x/observed.context.json?v=cccccccccccc", sha256 },
    });
    expect(sourceWith({ path: "../secret.json", sha256, bytes: 1 })).not.toHaveProperty("context");
    expect(sourceWith({ path: "observed.context.json", sha256: "x", bytes: 1 })).not.toHaveProperty("context");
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

describe("when to look for a new publication (C6)", () => {
  const at = (hhmm: string) => new Date(`2026-12-22T${hhmm}:00Z`);
  const due = (last: string, now: string, returned = false) => isCheckDue(at(last), at(now), returned, "Europe/Madrid");

  it("every ten minutes while somebody is looking", () => {
    expect(due("12:00", "12:09")).toBe(false);
    expect(due("12:00", "12:10")).toBe(true);
  });

  it("on coming back to the tab, unless it was just checked", () => {
    expect(due("12:00", "12:01", true)).toBe(true);
    expect(isCheckDue(at("12:00"), new Date("2026-12-22T12:00:30Z"), true, "Europe/Madrid")).toBe(false);
  });

  it("as soon as the local day changes, one hour before the UTC one in winter", () => {
    expect(due("22:58", "22:59")).toBe(false);
    expect(due("22:59", "23:00")).toBe(true);
    expect(due("23:59", "23:59")).toBe(false);
  });
});

describe("time of the publication", () => {
  it("names the day when it is not today", () => {
    const now = new Date("2026-12-22T23:30:00Z"); // 00:30 of the 23rd in Madrid.
    const at = (iso: string) => publicationTime(iso, now, "Europe/Madrid", "es");
    expect(at("2026-12-22T16:58:11Z")).toEqual({ time: "17:58", day: "22/12" });
    expect(at("2026-12-22T23:05:00Z")).toEqual({ time: "00:05", day: null });
    expect(at("not a date")).toBeNull();
  });
});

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

it("an address declared but left empty means the published one", async () => {
  vi.stubEnv("VITE_LIVE_RUNS_URL", "");
  vi.resetModules();
  const live = await import("./live");
  expect(live.LIVE_RUNS_BASE_URL).toMatch(/^https:\/\/.+\/live-runs\/$/);
  vi.unstubAllEnvs();
});
