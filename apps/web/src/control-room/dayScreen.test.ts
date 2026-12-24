import { describe, expect, it } from "vitest";
import { compassPoint } from "./AirPanel";
import { publicationAge } from "./DayScreen";
import { widestGap } from "./IntradayPanel";

describe("age of a publication", () => {
  const at = "2026-12-23T12:00:00Z";
  const after = (minutes: number) => new Date(Date.parse(at) + minutes * 60_000);

  it("goes from minutes to hours and days", () => {
    expect(publicationAge(at, after(26), "es")).toBe("hace 26 min");
    expect(publicationAge(at, after(180), "es")).toBe("hace 3 h");
    expect(publicationAge(at, after(3 * 24 * 60), "en")).toBe("3 days ago");
  });

  it("does not put a publication in the future when the visitor's clock is late", () => {
    expect(publicationAge(at, after(-5), "es")).toBe("hace 0 min");
  });

  it("says nothing of a time that cannot be read", () => {
    expect(publicationAge("not a time", after(0), "es")).toBeNull();
  });
});

describe("widest gap of the intraday auctions", () => {
  it("finds the largest one of either sign and skips the hours that an auction does not trade", () => {
    const auctions = [
      { auction: 1, price: [100, 90], minusDayAhead: [2, -3] },
      { auction: 3, price: [null, 80], minusDayAhead: [null, -13] },
    ];
    expect(widestGap(auctions)).toEqual({ auction: 3, step: 1, gap: -13 });
  });

  it("has none when no auction moved the price", () => {
    expect(widestGap([{ auction: 1, price: [null], minusDayAhead: [null] }])).toBeNull();
  });
});

describe("compass point of the wind", () => {
  it("gives the nearest of the eight, and closes the circle at north", () => {
    expect(compassPoint(0)).toBe(0);
    expect(compassPoint(359)).toBe(0);
    expect(compassPoint(50)).toBe(1);
    expect(compassPoint(180)).toBe(4);
  });
});
