import { sceneSky } from "@vega/ui-tokens";
import { describe, expect, it } from "vitest";
import { fogDensity, fogFactor, horizonColor, type Rgb } from "./atmosphere";

function hex(c: Rgb): string {
  const to = (v: number) => Math.round(v * 255).toString(16).padStart(2, "0").toUpperCase();
  return `#${to(c.r)}${to(c.g)}${to(c.b)}`;
}

describe("horizon haze", () => {
  it("matches the day and night tokens at the extremes", () => {
    expect(hex(horizonColor(40, { r: 0, g: 0, b: 0 }))).toBe(sceneSky.horizonDay);
    expect(hex(horizonColor(-30, { r: 0, g: 0, b: 0 }))).toBe(sceneSky.horizonNight);
  });

  it("is warm at sunrise", () => {
    const c = horizonColor(1, { r: 0, g: 0, b: 0 });
    expect(c.r).toBeGreaterThan(c.b);
  });
});

describe("fog", () => {
  it("is denser by day than by night", () => {
    expect(fogDensity(40)).toBeGreaterThan(fogDensity(-20));
  });

  // The plant spans ~3 km; the horizon ridge sits ~6.5 km from its centre.
  it("keeps the plant clear and dissolves the horizon ridge", () => {
    const d = fogDensity(40);
    expect(fogFactor(d, 1500)).toBeLessThan(0.08);
    expect(fogFactor(d, 6500)).toBeGreaterThan(0.6);
  });
});
