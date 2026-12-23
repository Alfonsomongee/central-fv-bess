import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { comparedDays, exclusions, loadForecastSkill, parseForecastSkill } from "./forecastSkill";

/** Written by the engine (`e2e/fixtures/make_live_archive.py`): the forecast falls a tenth short, one day has none. */
const FILE = path.join(import.meta.dirname, "../../e2e/fixtures/live-archive/forecast-skill.json");
const published = () => JSON.parse(readFileSync(FILE, "utf8")) as Record<string, unknown>;

describe("forecast skill (C1, ADR 0043)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads the file of the engine: its counts match the days it lists", () => {
    const skill = parseForecastSkill(published());
    expect(comparedDays(skill)).toHaveLength(skill.summary.days_count);
    const excluded = [...exclusions(skill).values()].reduce((sum, n) => sum + n, 0);
    expect(excluded).toBe(skill.summary.excluded_count);
    expect(skill.days).toHaveLength(skill.summary.days_count + skill.summary.excluded_count);
  });

  it("rejects a file it does not understand", () => {
    const good = published();
    const days = good.days as object[];
    for (const bad of [
      null,
      { ...good, schema_version: 2 },
      { ...good, min_days_count: "30" },
      { ...good, summary: { ...(good.summary as object), mae_mwh: "88" } },
      { ...good, days: [{ ...days[0], excluded_reason: "weather" }] },
      { ...good, days: [{ ...days[0], observed_mwh: undefined }] },
    ]) {
      expect(() => parseForecastSkill(bad)).toThrow("forecast-skill.json");
    }
  });

  it("tells a file that is not published yet from one that could not be read", async () => {
    vi.stubGlobal("fetch", () => Promise.resolve(new Response("", { status: 404 })));
    await expect(loadForecastSkill()).resolves.toBeNull();
    vi.stubGlobal("fetch", () => Promise.resolve(new Response("", { status: 403 })));
    await expect(loadForecastSkill()).rejects.toThrow("403");
  });
});
