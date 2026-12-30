import { describe, expect, it } from "vitest";
import {
  areaPath,
  tuckUnder,
  profileSummary,
  fractionOf,
  hourTicks,
  linePath,
  nearestIndex,
  nonPositiveIntervals,
  seriesMax,
  seriesRange,
  stepLinePath,
  ticksClearOfNeedle,
} from "./timelineProfile";

describe("timeline ruler geometry", () => {
  it("closes the area under a non-negative series and clamps negatives to the baseline", () => {
    expect(areaPath([0, 5, 10, -1], 10, 20)).toBe("M0 20L0 20L1 10L2 0L3 20L3 20Z");
    expect(areaPath([], 10, 20)).toBe("");
  });

  it("holds each sample flat until the next one in the stepped price line", () => {
    // The axis ends at the last sample: the last two share the last step, so both are flat strokes.
    expect(stepLinePath([0, 10, 5], 0, 10, 10)).toBe("M0 10L1 10L1 0L1.5 0L1.5 5L2 5");
    expect(stepLinePath([10], 0, 10, 10)).toBe("M0 0");
  });

  it("draws a continuous line and survives a flat series", () => {
    expect(linePath([1, 2], 1, 2, 4)).toBe("M0 4L1 0");
    expect(linePath([3, 3], 3, 3, 4)).toBe("M0 4L1 4");
  });

  it("finds the runs of non-positive values, including one that reaches the end", () => {
    expect(nonPositiveIntervals([5, 0, -1, 3, -2, -2])).toEqual([
      { start: 1, end: 2 },
      { start: 4, end: 5 },
    ]);
    expect(nonPositiveIntervals([1, 2, Number.NaN])).toEqual([]);
  });

  it("ticks whole hours that are multiples of the step and closes the day on the right edge", () => {
    const lt = ["00:00", "00:15", "05:45", "06:00", "11:00", "12:00", "18:00", "23:45"];
    expect(hourTicks(lt, 6)).toEqual([
      { index: 0, label: "00" },
      { index: 3, label: "06" },
      { index: 5, label: "12" },
      { index: 6, label: "18" },
      { index: 7, label: "24" },
    ]);
  });

  it("measures series and positions on the ruler", () => {
    expect(seriesMax([1, Number.NaN, 4, -9])).toBe(4);
    expect(seriesRange([3, -2, Number.POSITIVE_INFINITY, 7])).toEqual({ min: -2, max: 7 });
    expect(seriesRange([])).toEqual({ min: 0, max: 0 });
    expect(nearestIndex([0, 0.5, 1, 1.5], 1.1)).toBe(2);
    expect(fractionOf(48, 97)).toBe(0.5);
    expect(fractionOf(5, 1)).toBe(0);
  });
});

describe("generated summary of the two lanes (T14)", () => {
  const localTime = ["00:00", "00:15", "00:30", "00:45", "01:00", "01:15"];
  const input = {
    localTime,
    timestepMin: 15,
    price: [10, -2, -1, 0, 30, 5],
    pBessMw: [0, -50, -40, 0, 60, 20],
    pvToGridMw: [0, 0, 0, 0, 0, 1],
  };

  it("reports the price range and the time at or below zero with its first and last quarter", () => {
    const s = profileSummary(input);
    expect(s.priceMin).toBe(-2);
    expect(s.priceMax).toBe(30);
    expect(s.nonPositiveHours).toBeCloseTo(0.75, 6);
    expect(s.nonPositiveFrom).toBe("00:15");
    expect(s.nonPositiveTo).toBe("00:45");
  });

  it("reports when and how much the battery stores and delivers", () => {
    const s = profileSummary(input);
    expect(s.storeMaxMw).toBe(50);
    expect(s.storeFrom).toBe("00:15");
    expect(s.storeTo).toBe("00:30");
    expect(s.deliverMaxMw).toBe(60);
    expect(s.deliverFrom).toBe("01:00");
    expect(s.deliverTo).toBe("01:15");
  });

  it("leaves the intervals empty when the battery never moves or the price is never ≤ 0", () => {
    const s = profileSummary({ ...input, price: [5, 6, 7, 8, 9, 10], pBessMw: [0, 0, 0, 0, 0, 0] });
    expect(s.nonPositiveFrom).toBeNull();
    expect(s.nonPositiveHours).toBe(0);
    expect(s.storeFrom).toBeNull();
    expect(s.deliverFrom).toBeNull();
  });
});

describe("axis labels and the needle's hour (T14)", () => {
  const ticks = [0, 24, 48, 72, 96].map((index) => ({ index }));

  it("drops the tick the needle is on or next to, and keeps the rest", () => {
    expect(ticksClearOfNeedle(ticks, 97, 96, 0.08).map((t) => t.index)).toEqual([0, 24, 48, 72]);
    expect(ticksClearOfNeedle(ticks, 97, 47, 0.08).map((t) => t.index)).toEqual([0, 24, 72, 96]);
  });

  it("keeps every tick when the needle is between them", () => {
    expect(ticksClearOfNeedle(ticks, 97, 36, 0.08)).toHaveLength(5);
  });
});

describe("DST transition timelines (92 and 100 quarters)", () => {
  function dstLocalTimes(startIsoUtc: string, count: number): string[] {
    const start = Date.parse(startIsoUtc);
    const fmt = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: "Europe/Madrid",
    });
    return Array.from({ length: count }, (_, i) => fmt.format(new Date(start + i * 900_000)));
  }

  it("produces unique hour ticks and bounded geometry for 92-quarter and 100-quarter runs", () => {
    for (const [startIso, count] of [
      ["2026-03-28T23:00:00Z", 92],
      ["2026-10-24T22:00:00Z", 100],
    ] as const) {
      const lt = dstLocalTimes(startIso, count);
      const ticks = hourTicks(lt, 2);
      const labels = ticks.map((t) => t.label);
      expect(new Set(labels).size).toBe(labels.length);
      expect(labels.at(-1)).toBe("24");
      expect(fractionOf(count - 1, count)).toBe(1);

      const values = Array.from({ length: count }, (_, i) => Math.sin((i / count) * Math.PI) * 50);
      expect(areaPath(values, 60, 20)).not.toContain("NaN");
      expect(stepLinePath(values, -10, 60, 20)).not.toContain("NaN");
    }
  });
});

describe("tuckUnder", () => {
  it("keeps what shows above the layer on top and sinks the rest below its edge", () => {
    // Over the upper layer: untouched. Level with it or under it: a margin below, never under zero.
    expect(tuckUnder([10, 6, 3, 0], [6, 6, 8, 0], 1)).toEqual([10, 5, 3, 0]);
  });
});
