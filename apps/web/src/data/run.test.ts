import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { asyncBufferFromFile } from "hyparquet";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  FLAG_SIGNALS,
  loadRunManifest,
  NUMERIC_SIGNALS,
  parseRun,
  PUBLISHED_RUN_DATE,
  publishedRunSource,
  readRunParquet,
  stepFromLocalTime,
  type RunData,
} from "./run";
import { RunFormatError } from "./runManifest";
import { clampStep, useRunStore, valueAt } from "./store";
import { queryTimeFromStep, stepFromQueryTime } from "../story/urlState";

const runsDir = new URL("../../public/runs/", import.meta.url);
const parquetPath = fileURLToPath(new URL(`${PUBLISHED_RUN_DATE}.parquet`, runsDir));
const manifestPath = fileURLToPath(new URL(`${PUBLISHED_RUN_DATE}.manifest.json`, runsDir));

let rows: Record<string, unknown>[];
let manifestJson: Record<string, unknown>;
let run: RunData;

beforeAll(async () => {
  rows = await readRunParquet(await asyncBufferFromFile(parquetPath));
  manifestJson = JSON.parse(await readFile(manifestPath, "utf8")) as Record<string, unknown>;
  run = parseRun(manifestJson, rows);
});

describe("published run", () => {
  it("matches the manifest in length, step and day", () => {
    expect(run.steps).toBe(run.manifest.steps);
    expect(run.manifest.date).toBe(PUBLISHED_RUN_DATE);
    const stepMs = run.manifest.timestep_min * 60_000;
    const first = run.timeUtc[0];
    const last = run.timeUtc[run.steps - 1];
    expect(first && last && last.getTime() - first.getTime()).toBe(stepMs * (run.steps - 1));
  });

  it("puts local midnight of the run date at step 0", () => {
    const first = run.timeUtc[0];
    if (!first) throw new Error("empty run");
    const local = new Intl.DateTimeFormat("sv-SE", {
      timeZone: run.manifest.timezone_display,
      dateStyle: "short",
      timeStyle: "short",
    }).format(first);
    expect(local).toBe(`${PUBLISHED_RUN_DATE} 00:00`);
    expect(run.localTime[0]).toBe("00:00");
  });

  it("keeps every value exactly as in the Parquet (what the UI shows is the run)", () => {
    rows.forEach((row, i) => {
      for (const s of NUMERIC_SIGNALS) expect(valueAt(run, s, i)).toBe(row[s]);
      for (const s of FLAG_SIGNALS) expect(run.flags[s][i]).toBe(row[s]);
    });
  });

  it("finds every chapter time of the manifest in the series", () => {
    for (const hhmm of Object.values(run.manifest.chapters)) {
      expect(stepFromLocalTime(run, hhmm)).toBeGreaterThanOrEqual(0);
    }
  });

  it("adds up the step revenue to the published hybrid revenue (rounded to the cent)", () => {
    const sum = run.numeric.revenue_step_eur.reduce((a, b) => a + b, 0);
    expect(Math.round(sum * 100) / 100).toBe(run.manifest.kpis.hybrid_revenue_eur);
    const lastCum = run.numeric.revenue_cum_eur[run.steps - 1] ?? Number.NaN;
    expect(lastCum).toBeCloseTo(sum, 6);
  });

  it("lists the illustrative parameters and shadow EMS comparison (ADR 0024)", () => {
    expect(run.manifest.illustrative_parameters.length).toBeGreaterThan(0);
    expect(run.manifest.ems?.strategies.fixed_rules.revenue_eur).toBeGreaterThan(0);
    expect(run.manifest.ems?.strategies.perfect_foresight.revenue_eur).toBeGreaterThanOrEqual(
      run.manifest.ems?.strategies.fixed_rules.revenue_eur ?? 0,
    );
  });
});

describe("format errors", () => {
  it("rejects a Parquet with a missing column", () => {
    const broken = rows.map((row) => {
      const copy = { ...row };
      delete copy.p_poi_mw;
      return copy;
    });
    expect(() => parseRun(manifestJson, broken)).toThrow(RunFormatError);
  });

  it("rejects a row count that differs from the manifest", () => {
    expect(() => parseRun(manifestJson, rows.slice(1))).toThrow(/rows/);
  });

  it("rejects a manifest without chapters", () => {
    const withoutChapters = { ...manifestJson };
    delete withoutChapters.chapters;
    expect(() => parseRun(withoutChapters, rows)).toThrow(/chapters/);
  });
});

describe("time store", () => {
  it("clamps and rounds the step into the series", () => {
    expect(clampStep(-3, 96)).toBe(0);
    expect(clampStep(200, 96)).toBe(95);
    expect(clampStep(10.6, 96)).toBe(11);
    expect(clampStep(5, 0)).toBe(0);
  });
});

describe("run store", () => {
  it("does not download a day that is already loaded", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const source = publishedRunSource();
    useRunStore.setState({ status: "ready", run, requested: source, shown: source, step: 0, error: null });
    await useRunStore.getState().load(source);
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("DST transition runs (92 and 100 quarters)", () => {
  function makeDstRows(startIsoUtc: string, count: number): Record<string, unknown>[] {
    const start = Date.parse(startIsoUtc);
    const fmt = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: "Europe/Madrid",
    });
    return Array.from({ length: count }, (_, i) => {
      const base = rows[i % rows.length] ?? rows[0] ?? {};
      const utc = new Date(start + i * 15 * 60_000);
      return { ...base, timestamp_utc: utc, local_time: fmt.format(utc) };
    });
  }

  it("parses and indexes 92-quarter spring DST and 100-quarter autumn DST runs", () => {
    const springRows = makeDstRows("2026-03-28T23:00:00Z", 92);
    const spring = parseRun({ ...manifestJson, date: "2026-03-29", steps: 92 }, springRows);
    expect(spring.steps).toBe(92);
    expect(stepFromLocalTime(spring, "02:00")).toBe(-1);
    expect(stepFromLocalTime(spring, "03:00")).toBe(8);
    expect(clampStep(120, spring.steps)).toBe(91);
    expect(queryTimeFromStep(spring, stepFromQueryTime(spring, "23:45"))).toBe("23:45");

    const autumnRows = makeDstRows("2026-10-24T22:00:00Z", 100);
    const autumn = parseRun({ ...manifestJson, date: "2026-10-25", steps: 100 }, autumnRows);
    expect(autumn.steps).toBe(100);
    expect(stepFromLocalTime(autumn, "02:00")).toBe(8);
    expect(clampStep(120, autumn.steps)).toBe(99);
    expect(queryTimeFromStep(autumn, 99)).toBe("23:45");
  });

  it("loadRunManifest fetches only the manifest JSON without downloading Parquet", async () => {
    const requested: string[] = [];
    const fetchMock = vi.fn((input: unknown) => {
      requested.push(typeof input === "string" ? input : input instanceof Request ? input.url : "");
      return Promise.resolve(
        new Response(JSON.stringify(manifestJson), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const mf = await loadRunManifest(PUBLISHED_RUN_DATE, "/runs-manifest-test/");
      expect(mf.run_id).toBe(manifestJson.run_id);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(requested).toEqual([`/runs-manifest-test/${PUBLISHED_RUN_DATE}.manifest.json`]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
