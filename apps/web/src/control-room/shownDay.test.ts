import { describe, expect, it } from "vitest";
import { parseArchiveIndex } from "../data/archive";
import { parseLiveIndex } from "../data/live";
import { publishedRunSource } from "../data/run";
import { parseDayChoice, resolveDay, type DayContext } from "./shownDay";

const run = (kind: string, date: string) => ({
  kind,
  date,
  available: true,
  file: kind,
  run_id: "x",
  registry_hash: "r1",
  topology_hash: "t1",
});
const live = parseLiveIndex({
  schema_version: 1,
  generated_utc: "2026-12-22T16:58:11Z",
  engine_version: "0.1.0",
  timezone_display: "Europe/Madrid",
  runs: [run("observed", "2026-12-21"), run("today", "2026-12-22"), run("scheduled", "2026-12-23")],
});
const archive = parseArchiveIndex({
  schema_version: 1,
  updated_utc: "2026-12-22T16:58:11Z",
  files: {},
  days: [
    { date_local: "2026-12-12", parquet: "days/2026-12-12.parquet", manifest: null },
    { date_local: "2026-12-20", parquet: "days/2026-12-20.parquet", manifest: "days/2026-12-20.manifest.json" },
  ],
});
const context = (over: Partial<DayContext>): DayContext => ({
  choice: null,
  live: { status: "ready", index: live },
  archive: { status: "ready", index: archive },
  registryHash: "r1",
  topologyHash: "t1",
  today: "2026-12-22",
  ...over,
});

describe("the day asked for in the link", () => {
  it("reads the four days, a date, and nothing else", () => {
    expect(parseDayChoice("?day=extreme")).toBe("extreme");
    expect(parseDayChoice("?t=14:00&day=observed")).toBe("observed");
    expect(parseDayChoice("?day=2026-12-20")).toBe("2026-12-20");
    expect(parseDayChoice("?day=2026-02-30")).toBe("2026-02-30");
    expect(parseDayChoice("?day=invalido")).toBeNull();
    expect(parseDayChoice("?t=14:00")).toBeNull();
  });
});

describe("the day on screen", () => {
  it("without a choice is the most recent real day (ADR 0026)", () => {
    expect(resolveDay(context({}))).toMatchObject({ state: "run", day: "today", source: { slot: "live/today" } });
  });

  it("waits for the index and the hashes before choosing", () => {
    expect(resolveDay(context({ live: { status: "loading", index: null } })).state).toBe("waiting");
    expect(resolveDay(context({ registryHash: null })).state).toBe("waiting");
  });

  it("the tour's day needs neither", () => {
    const view = resolveDay(context({ choice: "extreme", live: { status: "loading", index: null }, registryHash: null }));
    expect(view).toEqual({ state: "run", day: "extreme", source: publishedRunSource(), fallback: null });
  });

  it("says why it falls back to the tour's day", () => {
    const failed = { status: "error", index: null } as const;
    expect(resolveDay(context({ live: failed }))).toMatchObject({ day: "extreme", fallback: "live_unreachable" });
    expect(resolveDay(context({ choice: "today", live: failed }))).toMatchObject({ day: "extreme", fallback: "live_unreachable" });
    expect(resolveDay(context({ choice: "today", registryHash: "r2" }))).toMatchObject({ day: "extreme", fallback: "day_unavailable" });
  });
});

describe("a date of the archive (C3)", () => {
  it("opens the archived day", () => {
    expect(resolveDay(context({ choice: "2026-12-20" }))).toMatchObject({
      state: "run",
      day: "archived",
      source: { slot: "archive/2026-12-20", localDay: "2026-12-20" },
    });
  });

  it("is the same day as the tab that already has it", () => {
    expect(resolveDay(context({ choice: "2026-12-21" }))).toMatchObject({ state: "run", day: "observed" });
    expect(resolveDay(context({ choice: "2026-12-22" }))).toMatchObject({ state: "run", day: "today" });
    expect(resolveDay(context({ choice: "2026-05-26" }))).toMatchObject({ state: "run", day: "extreme", fallback: null });
  });

  it("asks for the archive only when no tab has the day", () => {
    const idle = { status: "idle", index: null } as const;
    expect(resolveDay(context({ choice: "2026-12-20", archive: idle }))).toEqual({ state: "waiting", needsArchive: true });
    expect(resolveDay(context({ choice: "2026-12-21", archive: idle })).state).toBe("run");
    expect(resolveDay(context({ choice: "2026-12-20", live: { status: "loading", index: null }, archive: idle }))).toEqual({
      state: "waiting",
      needsArchive: false,
    });
  });

  it("explains each reason why a date cannot be opened", () => {
    const notice = (choice: DayContext["choice"], over: Partial<DayContext> = {}) => {
      const view = resolveDay(context({ choice, ...over }));
      return view.state === "notice" ? view.notice : view.state;
    };
    expect(notice("2026-02-30")).toBe("invalid_date");
    expect(notice("2026-12-24")).toBe("future_date");
    expect(notice("2026-12-01")).toBe("not_archived");
    expect(notice("2026-12-12")).toBe("no_manifest");
    expect(notice("2026-12-20", { archive: { status: "error", index: null } })).toBe("archive_unreachable");
  });

  it("still opens it when the index of the real days cannot be read", () => {
    expect(resolveDay(context({ choice: "2026-12-20", live: { status: "error", index: null } }))).toMatchObject({ day: "archived" });
  });
});
