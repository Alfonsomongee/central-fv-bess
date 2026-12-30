import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { framesOf, PACKS, SERIES, type Series } from "./frameList";
import { around, openPack } from "./frames";
import { bessMwAt, parseHoldPlans, planOf } from "./holdPlans";

const day = parseHoldPlans(JSON.parse(await readFile(new URL("../../public/runs/2026-05-26.hold-plans.json", import.meta.url), "utf8")));

describe("the pictures of the cover", () => {
  it("go in one file each, and the first file already has both ends of every series", () => {
    const all = Array.from({ length: PACKS }, (_, i) => framesOf(i)).flat();
    for (const series of Object.keys(SERIES) as Series[]) {
      const quarters = all.filter((f) => f.series === series).map((f) => f.quarter);
      expect([...quarters].sort((a, b) => a - b)).toEqual(SERIES[series]);
      const first = framesOf(0).filter((f) => f.series === series).map((f) => f.quarter);
      expect(first).toContain(SERIES[series][0]);
      expect(first).toContain(SERIES[series].at(-1));
    }
  });

  it("cover what the battery of the published day can do", () => {
    const never = planOf(day, day.end);
    const [firstBase, lastBase] = [SERIES.base[0], SERIES.base.at(-1)];
    expect([firstBase, lastBase]).toEqual([day.start, day.end - 1]);
    // It is storing in every picture of the series, and in none after it.
    const storing = Array.from({ length: day.end - day.start }, (_, i) => day.start + i).filter((q) => bessMwAt(day, never, q) < 0);
    expect(SERIES.hold[0]).toBe(storing[0]);
    expect((SERIES.hold.at(-1) ?? 0) - (storing.at(-1) ?? 0)).toBeLessThanOrEqual(4);
    for (const q of SERIES.sell) expect(bessMwAt(day, planOf(day, q), q), String(q)).toBeGreaterThan(0);
  });

  it("are found around any moment, with the share of the second", () => {
    expect(around([], 50)).toBeNull();
    expect(around([48, 52], 40)).toEqual({ before: 48, after: 48, share: 0 });
    expect(around([48, 52], 48)).toMatchObject({ before: 48, share: 0 });
    expect(around([48, 52], 51)).toEqual({ before: 48, after: 52, share: 0.75 });
    expect(around([48, 52], 60)).toEqual({ before: 52, after: 52, share: 0 });
  });

  it("come out of their file as they went in", async () => {
    const index = new TextEncoder().encode(JSON.stringify([["base", 48, 3], ["sell", 80, 2]]));
    const file = new Uint8Array(4 + index.length + 5);
    new DataView(file.buffer).setUint32(0, index.length, true);
    file.set(index, 4);
    file.set([1, 2, 3, 4, 5], 4 + index.length);
    const [one, two] = openPack(file.buffer);
    expect([one?.series, one?.quarter, two?.series, two?.quarter]).toEqual(["base", 48, "sell", 80]);
    expect([...new Uint8Array(await (one?.blob ?? new Blob()).arrayBuffer())]).toEqual([1, 2, 3]);
    expect([...new Uint8Array(await (two?.blob ?? new Blob()).arrayBuffer())]).toEqual([4, 5]);
  });
});
