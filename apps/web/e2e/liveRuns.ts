import type { Page, Route } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

// Real-day runs (ADR 0014) come from the live-runs data branch, which changes every day: the
// suite never reaches it. By default no real day is available; one test serves the published
// run under the observed name to exercise the day selector.
export const PUBLIC_RUNS = path.join(import.meta.dirname, "..", "public", "runs");
export const PUBLISHED = "2026-05-26";

/** What the engine writes in `history/` when no day has closed yet. */
function emptyHistory(updatedUtc: string): Readonly<Record<string, object>> {
  const common = { schema_version: 1, updated_utc: updatedUtc };
  return {
    "history/index.json": { ...common, files: {}, days: [] },
    "history/daily-ledger.json": { ...common, columns: [], rows: [] },
    "history/forecast-skill.json": {
      ...common,
      engine_version: "test",
      min_days_count: 30,
      summary: {
        days_count: 0,
        excluded_count: 0,
        bias_mwh: null,
        mae_mwh: null,
        rmse_mwh: null,
        mae_relative_pct: null,
        persistence_days_count: 0,
        hourly_rmse_mw: null,
        persistence_hourly_rmse_mw: null,
        skill_vs_persistence: null,
        net_cost_eur: null,
        net_cost_days_count: 0,
      },
      days: [],
    },
  };
}

const liveFile = (route: Route): string => new URL(route.request().url()).pathname.split("/live-runs/")[1] ?? "";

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
    const name = liveFile(route);
    if (name === "index.json") return route.fulfill({ json: index });
    const history = emptyHistory("2026-12-10T07:05:00Z")[name];
    if (history) return route.fulfill({ json: history });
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
 * Peninsular demand of REData for the published day (`demanda-tiempo-real`), synthetic: the
 * suite never reaches the network and no REE data is stored in the repo. Real up to 16:30 local,
 * forecast all day, one sample every 5 minutes.
 */
export async function stubRedata(page: Page): Promise<void> {
  const dayStartUtc = Date.parse(`${PUBLISHED}T00:00:00+02:00`);
  const samples = (until: number) =>
    Array.from({ length: until }, (_, k) => ({
      datetime: new Date(dayStartUtc + k * 300_000).toISOString().replace("Z", "+00:00"),
      value: 30_000 + 8_000 * Math.sin((k / 288) * Math.PI),
      percentage: 0.25,
    }));
  const answer = {
    data: { type: "Demanda" },
    included: [
      { type: "Real", attributes: { title: "Real", values: samples(198) } },
      { type: "Prevista", attributes: { title: "Prevista", values: samples(288) } },
    ],
  };
  await page.route("**/apidatos.ree.es/**", (route) => route.fulfill({ json: answer }));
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
    const name = liveFile(route);
    if (name === "index.json") return route.fulfill({ json: index });
    const history = emptyHistory("2026-05-26T10:25:00Z")[name];
    if (history) return route.fulfill({ json: history });
    if (name === "today.manifest.json") {
      return route.fulfill({ json: { ...manifest, real_day_kind: "today", observed_until_utc: observedUntilUtc } });
    }
    if (name === "today.parquet") return route.fulfill({ path: path.join(PUBLIC_RUNS, `${PUBLISHED}.parquet`) });
    return route.fulfill({ status: 404 });
  });
}

type RealDay = "observed" | "today" | "scheduled";

interface Publication {
  readonly generatedUtc: string;
  readonly day: RealDay;
  readonly date: string;
  /** Changes to the manifest of the published run. */
  readonly manifest?: Record<string, unknown>;
  /** Publishes the air of the day and its auctions (ADR 0047) beside the run. */
  readonly context?: boolean;
}

/** Air and intraday auctions of a day as the engine writes them, with made-up values. */
function dayContext(date: string): object {
  const start = Date.parse(`${date}T00:00:00Z`);
  const timestamps_utc = Array.from({ length: 24 }, (_, h) => new Date(start + h * 3_600_000).toISOString());
  const signal = (value: number) => ({ values: timestamps_utc.map(() => value) });
  const source = { attribution: "Test", url: "https://example.org/" };
  return {
    schema_version: 1,
    date_local: date,
    weather: {
      available: true,
      timestamps_utc,
      forecast_from_utc: null,
      source,
      signals: {
        cloud_cover_low_pct: signal(10),
        cloud_cover_mid_pct: signal(20),
        cloud_cover_high_pct: signal(30),
        wind_speed_m_per_s: signal(3),
        wind_direction_deg: signal(270),
        visibility_m: signal(20_000),
      },
    },
    air_quality: {
      available: true,
      timestamps_utc,
      forecast_from_utc: null,
      source,
      signals: { aerosol_optical_depth_ratio: signal(0.1), dust_ug_per_m3: signal(5) },
    },
    intraday: {
      available: true,
      source,
      auctions: [
        {
          available: true,
          auction: 1,
          price_es_eur_per_mwh: Array.from({ length: 96 }, () => 40),
          minus_day_ahead_eur_per_mwh: Array.from({ length: 96 }, () => 1),
        },
      ],
    },
  };
}

const ARCHIVE = path.join(import.meta.dirname, "fixtures", "live-archive");

const digest = (body: Buffer) => ({
  sha256: createHash("sha256").update(body).digest("hex"),
  bytes: body.length,
});
const asJson = (value: unknown) => Buffer.from(JSON.stringify(value));

/**
 * A `live-runs` branch in memory (ADR 0014, 0044): the test publishes in it, the page reads it and
 * `requested` keeps which files it asked for. The days carry the hashes of today's registry.
 */
export class LiveBranch {
  readonly files = new Map<string, Buffer>();
  readonly requested: string[] = [];
  /** Set to make every request fail, as when the network goes down. */
  down = false;
  private readonly published = JSON.parse(
    readFileSync(path.join(PUBLIC_RUNS, `${PUBLISHED}.manifest.json`), "utf8"),
  ) as Record<string, unknown>;

  static async serve(page: Page): Promise<LiveBranch> {
    const branch = new LiveBranch();
    await page.route("**/live-runs/**", (route) => {
      const file = liveFile(route);
      branch.requested.push(file);
      if (branch.down) return route.abort();
      const body = branch.files.get(file);
      return body ? route.fulfill({ body }) : route.fulfill({ status: 404 });
    });
    return branch;
  }

  /** Publishes one real day, with the digests of its files as the engine does since ADR 0044. */
  publish({ generatedUtc, day, date, manifest = {}, context = false }: Publication): void {
    const parquet = readFileSync(path.join(PUBLIC_RUNS, `${PUBLISHED}.parquet`));
    const record = asJson({ ...this.published, date, real_day_kind: day, ...manifest });
    const air = asJson(dayContext(date));
    if (context) this.files.set(`${day}.context.json`, air);
    this.files.set(`${day}.parquet`, parquet);
    this.files.set(`${day}.manifest.json`, record);
    this.files.set(
      "index.json",
      asJson({
        schema_version: 1,
        generated_utc: generatedUtc,
        engine_version: "test",
        timezone_display: "Europe/Madrid",
        runs: [
          {
            kind: day,
            date,
            available: true,
            file: day,
            run_id: `test-${generatedUtc}`,
            registry_hash: this.published.registry_hash,
            topology_hash: this.published.topology_hash,
            files: {
              parquet: { path: `${day}.parquet`, ...digest(parquet) },
              manifest: { path: `${day}.manifest.json`, ...digest(record) },
              ...(context ? { context: { path: `${day}.context.json`, ...digest(air) } } : {}),
            },
          },
        ],
      }),
    );
  }

  /** Serves the history that the engine wrote (`fixtures/make_live_archive.py`). */
  publishArchive(change: (index: ArchiveIndexFile) => void = () => undefined): void {
    const index = JSON.parse(readFileSync(path.join(ARCHIVE, "index.json"), "utf8")) as ArchiveIndexFile;
    const { registry_hash, topology_hash } = this.published;
    for (const [file, entry] of Object.entries(index.files)) {
      let body = readFileSync(path.join(ARCHIVE, file));
      if (file.endsWith(".json")) {
        const record = JSON.parse(body.toString("utf8")) as { days?: Record<string, object> };
        const current = { registry_hash, topology_hash };
        const days = Object.entries(record.days ?? {}).map(([date, day]) => [date, { ...day, ...current }]);
        body = asJson(record.days ? { ...record, days: Object.fromEntries(days) as object } : { ...record, ...current });
      }
      Object.assign(entry, digest(body));
      this.files.set(`history/${file}`, body);
    }
    change(index);
    this.files.set("history/index.json", asJson(index));
    this.files.set("history/forecast-skill.json", readFileSync(path.join(ARCHIVE, "forecast-skill.json")));
    const ledger = JSON.parse(readFileSync(path.join(ARCHIVE, "daily-ledger.json"), "utf8")) as { rows: object[] };
    this.files.set(
      "history/daily-ledger.json",
      asJson({ ...ledger, rows: ledger.rows.map((row) => ({ ...row, registry_hash })) }),
    );
  }
}

interface ArchiveIndexFile {
  files: Record<string, ReturnType<typeof digest>>;
  days: { date_local: string; parquet: string; manifest: string | null }[];
}
