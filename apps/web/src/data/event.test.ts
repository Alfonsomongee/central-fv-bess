import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { asyncBufferFromFile } from "hyparquet";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { loadEventManifest, parseEvent, PUBLISHED_EVENT_ID, readEventParquet } from "./event";
import { parseRegistry } from "./registry";

const pub = new URL("../../public/", import.meta.url);
let cachedEventMfRaw: unknown = null;

beforeAll(async () => {
  cachedEventMfRaw = JSON.parse(await readFile(new URL(`runs/${PUBLISHED_EVENT_ID}.manifest.json`, pub), "utf8"));
});

describe("published RMS dynamic event (ADR 0011)", () => {
  it("loads event-gfm-vs-gfl parquet and manifest matching registry_hash", async () => {
    const [mfRaw, rows, regRaw] = await Promise.all([
      readFile(new URL(`runs/${PUBLISHED_EVENT_ID}.manifest.json`, pub), "utf8").then((s) => JSON.parse(s) as unknown),
      readEventParquet(await asyncBufferFromFile(fileURLToPath(new URL(`runs/${PUBLISHED_EVENT_ID}.parquet`, pub)))),
      readFile(new URL("registry/registry.json", pub), "utf8").then((s) => JSON.parse(s) as unknown),
    ]);
    const ev = parseEvent(mfRaw, rows);
    const reg = parseRegistry(regRaw);

    expect(ev.manifest.registry_hash).toBe(reg.registryHash);
    expect(ev.steps).toBe(ev.manifest.steps);
    expect(ev.manifest.validation_checks.step_halving_pass).toBe(true);
    expect(ev.manifest.kpis.f_nadir_gfm_hz).toBeGreaterThan(ev.manifest.kpis.f_nadir_gfl_hz);
    expect(ev.manifest.kpis.p_bess_gfm_delta_mw).toBeGreaterThan(ev.manifest.kpis.p_bess_gfl_delta_mw);
  });

  it("loadEventManifest fetches only the manifest JSON without downloading Parquet", async () => {
    const requested: string[] = [];
    const fetchMock = vi.fn((input: unknown) => {
      requested.push(typeof input === "string" ? input : input instanceof Request ? input.url : "");
      return Promise.resolve(
        new Response(JSON.stringify(cachedEventMfRaw), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      const mf = await loadEventManifest(PUBLISHED_EVENT_ID);
      expect(mf.event_id).toBe(PUBLISHED_EVENT_ID);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(requested[0]).toContain(`${PUBLISHED_EVENT_ID}.manifest.json`);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
