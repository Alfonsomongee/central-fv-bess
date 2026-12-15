import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

// Real-day runs (ADR 0014) come from the live-runs data branch, which changes every day: the
// suite never reaches it. By default no real day is available; one test serves the published
// run under the observed name to exercise the day selector.
export const PUBLIC_RUNS = path.join(import.meta.dirname, "..", "public", "runs");
export const PUBLISHED = "2026-05-26";

export async function stubLiveRuns(page: Page, serveObserved = false): Promise<void> {
  const manifest = JSON.parse(readFileSync(path.join(PUBLIC_RUNS, `${PUBLISHED}.manifest.json`), "utf8")) as {
    registry_hash: string;
    topology_hash: string;
  };
  const index = {
    schema_version: 1,
    generated_utc: "2026-12-10T13:20:00Z",
    engine_version: "test",
    timezone_display: "Europe/Madrid",
    runs: [
      serveObserved
        ? {
            kind: "observed",
            date: "2026-12-09",
            available: true,
            file: "observed",
            run_id: "test-observed",
            registry_hash: manifest.registry_hash,
            topology_hash: manifest.topology_hash,
          }
        : { kind: "observed", date: "2026-12-09", available: false, reason: "test" },
      { kind: "scheduled", date: "2026-12-11", available: false, reason: "test" },
    ],
  };
  await page.route("**/live-runs/**", async (route) => {
    const name = new URL(route.request().url()).pathname.split("/").pop() ?? "";
    if (name === "index.json") return route.fulfill({ json: index });
    if (name === "daily-ledger.json") {
      return route.fulfill({ json: { schema_version: 1, updated_utc: "2026-12-10T07:05:00Z", columns: [], rows: [] } });
    }
    if (serveObserved && name === "observed.manifest.json") {
      return route.fulfill({ path: path.join(PUBLIC_RUNS, `${PUBLISHED}.manifest.json`) });
    }
    if (serveObserved && name === "observed.parquet") {
      return route.fulfill({ path: path.join(PUBLIC_RUNS, `${PUBLISHED}.parquet`) });
    }
    return route.fulfill({ status: 404 });
  });
}

/**
 * `/` in live mode (ADR 0015) without the network: the published run is served as today's run,
 * and the page clock is pinned inside that day so the capture is deterministic.
 */
export async function stubTodayRun(page: Page, nowUtc: string, observedUntilUtc: string): Promise<void> {
  const manifest = JSON.parse(readFileSync(path.join(PUBLIC_RUNS, `${PUBLISHED}.manifest.json`), "utf8")) as Record<
    string,
    unknown
  > & { registry_hash: string; topology_hash: string };
  const index = {
    schema_version: 1,
    generated_utc: "2026-05-26T10:25:00Z",
    engine_version: "test",
    timezone_display: "Europe/Madrid",
    runs: [
      {
        kind: "today",
        date: PUBLISHED,
        available: true,
        file: "today",
        run_id: "test-today",
        registry_hash: manifest.registry_hash,
        topology_hash: manifest.topology_hash,
      },
    ],
  };
  await page.clock.setFixedTime(new Date(nowUtc));
  await page.route("**/live-runs/**", async (route) => {
    const name = new URL(route.request().url()).pathname.split("/").pop() ?? "";
    if (name === "index.json") return route.fulfill({ json: index });
    if (name === "daily-ledger.json") {
      return route.fulfill({ json: { schema_version: 1, updated_utc: "2026-05-26T10:25:00Z", columns: [], rows: [] } });
    }
    if (name === "today.manifest.json") {
      return route.fulfill({ json: { ...manifest, real_day_kind: "today", observed_until_utc: observedUntilUtc } });
    }
    if (name === "today.parquet") return route.fulfill({ path: path.join(PUBLIC_RUNS, `${PUBLISHED}.parquet`) });
    return route.fulfill({ status: 404 });
  });
}
