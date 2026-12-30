import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { messages } from "../i18n";
import { advance, atRest, closedAt, interrupt, lift, press, type Hold } from "./gesture";
import { parseHoldPlans, releaseFromClock } from "./holdPlans";
import { buttonOf, sentenceOf } from "./words";

const day = parseHoldPlans(JSON.parse(await readFile(new URL("../../public/runs/2026-05-26.hold-plans.json", import.meta.url), "utf8")));
const at = (clock: string): number => releaseFromClock(day, clock) ?? Number.NaN;
const holding = (clock: string): Hold => ({ ...press(atRest(day), day, 0), at: at(clock) });
const said = (hold: Hold): readonly string[] => [sentenceOf(day, hold), buttonOf(day, hold)];

describe("what the cover says", () => {
  it("follows the battery while it stores", () => {
    expect(said(atRest(day))).toEqual(["coverIdle", "coverHold"]);
    expect(said(holding("13:00"))).toEqual(["coverStoring", "coverStoringNow"]);
    expect(said({ ...holding("13:00"), latched: true })).toEqual(["coverStoringTap", "coverTapToSell"]);
    expect(said(holding("16:00"))).toEqual(["coverFull", "coverLetGo"]);
    expect(said(holding("20:00"))).toEqual(["coverRising", "coverLetGo"]);
    expect(said(holding("23:00"))).toEqual(["coverDark", "coverLetGo"]);
    expect(said(interrupt(holding("13:00")))).toEqual(["coverStoring", "coverPaused"]);
  });

  it("says when it sells, when nobody pays for it and when it has nothing left", () => {
    expect(said(lift(holding("20:45"), day, 5000))).toEqual(["coverSelling", "coverSellingNow"]);
    expect(sentenceOf(day, lift(holding("14:00"), day, 5000))).toBe("coverSellingWorthless");
    const sold = advance(lift(holding("18:00"), day, 5000), day, 2.2, false);
    expect(sold.phase).toBe("selling");
    expect(said(sold)).toEqual(["coverSold", "coverEmpty"]);
    // The price rises while it sells.
    const rising = lift(holding("18:15"), day, 5000);
    expect(sentenceOf(day, rising)).toBe("coverSellingWorthless");
    expect(sentenceOf(day, { ...rising, at: at("19:30") })).toBe("coverSelling");
  });

  it("has a sentence for every hour at which the day can end, in both languages", () => {
    for (const release of day.plans.keys()) {
      const key = sentenceOf(day, closedAt(atRest(day), day, release));
      for (const t of [messages.es, messages.en]) expect(t[key], String(release)).toBeTruthy();
    }
  });
});
