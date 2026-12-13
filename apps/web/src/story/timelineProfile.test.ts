import { describe, expect, it } from "vitest";
import {
  areaPath,
  fractionOf,
  hourTicks,
  linePath,
  nearestIndex,
  nonPositiveIntervals,
  seriesMax,
  seriesRange,
  stepLinePath,
} from "./timelineProfile";

describe("timeline ruler geometry", () => {
  it("closes the area under a non-negative series and clamps negatives to the baseline", () => {
    expect(areaPath([0, 5, 10, -1], 10, 20)).toBe("M0 20L0 20L1 10L2 0L3 20L3 20Z");
    expect(areaPath([], 10, 20)).toBe("");
  });

  it("holds each sample flat until the next one in the stepped price line", () => {
    expect(stepLinePath([0, 10, 5], 0, 10, 10)).toBe("M0 10L1 10L1 0L2 0L2 5");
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
