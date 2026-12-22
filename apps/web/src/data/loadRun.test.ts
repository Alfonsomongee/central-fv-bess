import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadRun, RunIntegrityError, takeDay, type RunSource } from "./run";
import { RunFormatError } from "./runManifest";
import { useRunStore } from "./store";

const runsDir = new URL("../../public/runs/", import.meta.url);
const parquet = readFileSync(fileURLToPath(new URL("2026-05-26.parquet", runsDir)));
const manifest = readFileSync(fileURLToPath(new URL("2026-05-26.manifest.json", runsDir)));
const sha256 = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");

/** The same day an hour later: other bytes, another digest. */
const laterManifest = Buffer.from(manifest.toString("utf8").replace('"run_id": "', '"run_id": "later-'));

const source = (manifestBytes: Uint8Array, day = "today"): RunSource => ({
  slot: `live/${day}`,
  manifest: { url: `https://live/${day}.manifest.json?v=${sha256(manifestBytes).slice(0, 12)}`, sha256: sha256(manifestBytes) },
  parquet: { url: `https://live/${day}.parquet?v=${sha256(parquet).slice(0, 12)}`, sha256: sha256(parquet) },
});

/** Serves the two files; `manifests` are answered in order and the last one repeats. */
function serve(...manifests: (Uint8Array | number)[]) {
  const calls: { url: string; cache: RequestCache | undefined }[] = [];
  let next = 0;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    calls.push({ url, cache: init?.cache });
    if (url.includes(".parquet")) return Promise.resolve(new Response(new Uint8Array(parquet)));
    const body = manifests[Math.min(next++, manifests.length - 1)];
    return Promise.resolve(
      typeof body === "number" ? new Response("", { status: body }) : new Response(new Uint8Array(body ?? [])),
    );
  });
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  useRunStore.setState({ status: "idle", run: null, error: null, requested: null, shown: null, step: 0 });
});

describe("loading the two files of a day together (A12)", () => {
  it("accepts them when both match the digests of the index", async () => {
    const calls = serve(manifest);
    const run = await loadRun(source(manifest));
    expect(run.steps).toBe(96);
    expect(calls).toHaveLength(2);
  });

  it("asks again without cache when a file belongs to another publication", async () => {
    const calls = serve(manifest, laterManifest);
    const run = await loadRun(source(laterManifest));
    expect(run.manifest.run_id).toMatch(/^later-/);
    expect(calls.map((c) => c.cache)).toEqual([undefined, undefined, "reload", "reload"]);
  });

  it("refuses the mix when the second answer does not match either", async () => {
    const calls = serve(manifest);
    await expect(loadRun(source(laterManifest))).rejects.toBeInstanceOf(RunIntegrityError);
    expect(calls).toHaveLength(4);
  });

  it("still loads a publication without digests", async () => {
    serve(manifest);
    const run = await loadRun({ slot: "live/today", manifest: { url: "https://live/m.json" }, parquet: { url: "https://live/p.parquet" } });
    expect(run.steps).toBe(96);
  });

  it("reports a manifest that is not JSON as a format error", async () => {
    serve(Buffer.from("<html>"));
    await expect(
      loadRun({ slot: "live/today", manifest: { url: "https://live/m.json" }, parquet: { url: "https://live/p.parquet" } }),
    ).rejects.toBeInstanceOf(RunFormatError);
  });

  const archived = (body: unknown): RunSource => {
    serve(Buffer.from(JSON.stringify(body)));
    return { slot: "archive/2026-05-26", manifest: { url: "https://live/m.json" }, parquet: { url: "https://live/p.parquet" }, localDay: "2026-05-26" };
  };
  const manifestJson = JSON.parse(manifest.toString("utf8")) as Record<string, unknown>;

  it("opens an archived day from its own manifest or from the one of its month (ADR 0044)", async () => {
    const month = { schema_version: 1, month: "2026-05", days: { "2026-05-25": {}, "2026-05-26": manifestJson } };
    for (const body of [manifestJson, month]) {
      const run = await loadRun(archived(body));
      expect(run.manifest.date).toBe("2026-05-26");
      expect(run.steps).toBe(96);
    }
  });

  it("says which day is missing instead of showing another one", async () => {
    await expect(loadRun(archived({ schema_version: 1, month: "2026-05", days: {} }))).rejects.toThrow(/2026-05-26/);
    await expect(loadRun(archived({ ...manifestJson, date: "2026-05-25" }))).rejects.toThrow(/2026-05-26/);
  });
});

describe("a day inside the quarters of a month (ADR 0037)", () => {
  const quarters = (startUtc: string, count: number) =>
    Array.from({ length: count }, (_, i) => ({ timestamp_utc: new Date(Date.parse(startUtc) + i * 15 * 60_000) }));

  it("takes the rows between its two local midnights, also when the clock changes", () => {
    const manifestOf = (date: string) => ({ date, timezone_display: "Europe/Madrid" });
    const october = quarters("2026-10-23T22:00:00Z", 96 + 100 + 96);
    const day = takeDay("2026-10-25", { days: { "2026-10-25": manifestOf("2026-10-25") } }, october);
    expect(day.rows).toHaveLength(100);
    expect(day.rows[0]?.timestamp_utc).toEqual(new Date("2026-10-24T22:00:00Z"));
    expect(day.rows[99]?.timestamp_utc).toEqual(new Date("2026-10-25T22:45:00Z"));
  });
});

describe("a new publication of the day on screen (C6)", () => {
  const { load, setStep } = useRunStore.getState();

  it("replaces the run in one step and keeps the chosen hour", async () => {
    serve(manifest, laterManifest);
    await load(source(manifest));
    setStep(40);
    const seen: string[] = [];
    const stop = useRunStore.subscribe((s) => seen.push(`${s.status} ${s.run?.manifest.run_id.slice(0, 5) ?? "none"} ${String(s.step)}`));
    await load(source(laterManifest));
    stop();
    expect(seen.every((s) => s.startsWith("ready"))).toBe(true);
    expect(useRunStore.getState().run?.manifest.run_id).toMatch(/^later-/);
    expect(useRunStore.getState().step).toBe(40);
  });

  it("keeps the day on screen when the new one cannot be read, and tries again when asked", async () => {
    serve(manifest, 404);
    await load(source(manifest));
    await load(source(laterManifest));
    expect(useRunStore.getState().status).toBe("ready");
    expect(useRunStore.getState().run?.manifest.run_id).not.toMatch(/^later-/);
    serve(laterManifest);
    await load(source(laterManifest));
    expect(useRunStore.getState().run?.manifest.run_id).toMatch(/^later-/);
  });

  it("does not download again what a later publication leaves as it was", async () => {
    serve(manifest);
    await load({ ...source(manifest), publishedUtc: "2026-05-26T10:25:00Z" });
    const calls = serve(manifest);
    await load({ ...source(manifest), publishedUtc: "2026-05-26T11:25:00Z" });
    expect(calls).toHaveLength(0);
    expect(useRunStore.getState().shown?.publishedUtc).toBe("2026-05-26T11:25:00Z");
  });

  it("another day waits as before: it is loading until it arrives", async () => {
    serve(manifest);
    await load(source(manifest));
    const pending = load(source(manifest, "observed"));
    expect(useRunStore.getState().status).toBe("loading");
    await pending;
    expect(useRunStore.getState().status).toBe("ready");
  });
});
