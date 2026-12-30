import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { bessMwAt, clockOf, HoldPlansError, isWorthless, outcomeOf, parseHoldPlans, planOf, priceAt, releaseFromClock, socAt, soldUntil } from "./holdPlans";

const json = JSON.parse(await readFile(new URL("../../public/runs/2026-05-26.hold-plans.json", import.meta.url), "utf8")) as Record<string, unknown>;
const day = parseHoldPlans(json);
const at = (clock: string): number => releaseFromClock(day, clock) ?? Number.NaN;

describe("the plans of the cover", () => {
  it("has one plan for each quarter from noon to midnight", () => {
    expect([clockOf(day, day.start), clockOf(day, day.end)]).toEqual(["12:00", "24:00"]);
    expect(day.plans.size).toBe(day.end - day.start + 1);
  });

  it("reads the charge between two quarters, from what the battery had at noon", () => {
    const plan = planOf(day, day.end);
    expect(socAt(day, plan, day.start)).toBe(day.startSocPct);
    expect(socAt(day, plan, day.start + 1)).toBeCloseTo(plan.soc_pct[0] ?? 0, 9);
    expect(socAt(day, plan, day.start + 0.5)).toBeCloseTo((day.startSocPct + (plan.soc_pct[0] ?? 0)) / 2, 9);
    expect(socAt(day, plan, day.end)).toBe(plan.soc_pct.at(-1));
  });

  it("follows the battery of the chosen plan: it charges before the release and sells after it", () => {
    const release = at("20:45");
    const plan = planOf(day, release);
    expect(bessMwAt(day, plan, day.start)).toBeLessThan(0);
    expect(bessMwAt(day, plan, release - 0.1)).toBe(0);
    expect(bessMwAt(day, plan, release)).toBeGreaterThan(0);
    expect(soldUntil(day, plan)).toBeGreaterThan(release);
    expect(soldUntil(day, planOf(day, day.end))).toBe(day.end);
  });

  it("knows when the sun is worth nothing", () => {
    expect(priceAt(day, day.start)).toBeLessThanOrEqual(0);
    expect(isWorthless(day, day.start)).toBe(true);
    expect(isWorthless(day, at("21:00"))).toBe(false);
  });

  it("tells each ending by what the figures say", () => {
    const verdict = (clock: string) => outcomeOf(day, at(clock)).verdict;
    expect(verdict("24:00")).toBe("kept");
    expect(verdict("14:00")).toBe("wasted");
    expect(verdict("18:00")).toBe("early");
    expect(verdict("20:00")).toBe("good");
    expect(verdict("23:00")).toBe("leftover");
    const releases = [...day.plans.keys()];
    const best = releases.filter((r) => outcomeOf(day, r).verdict === "best");
    expect(best).toHaveLength(1);
    expect(outcomeOf(day, best[0] ?? 0).withEur).toBe(day.bestEur);
    for (const r of releases) expect(outcomeOf(day, r).withEur).toBeLessThanOrEqual(day.bestEur);
  });

  it("opens only the hours that have a plan", () => {
    expect(at("20:45")).toBe(83);
    for (const wrong of [null, "", "11:45", "20:50", "24:15", "8:00", "ayer"]) expect(releaseFromClock(day, wrong)).toBeNull();
  });

  it("refuses a file that it cannot tell whole", () => {
    expect(() => parseHoldPlans({ ...json, schema_version: 2 })).toThrow(HoldPlansError);
    expect(() => parseHoldPlans({ ...json, price_es_eur_per_mwh: [0] })).toThrow(HoldPlansError);
    expect(() => parseHoldPlans({ ...json, plans: (json.plans as unknown[]).slice(0, -1) })).toThrow(HoldPlansError);
  });
});
