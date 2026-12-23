import { describe, expect, it } from "vitest";
import { PLANET_RADIUS, VIEW_HEIGHT, buildTables, luminance, skyIrradiance, skyRadiance, sourceVisibility, type Vec3 } from "./model";

const at = (elDeg: number): Vec3 => {
  const e = (elDeg * Math.PI) / 180;
  return [Math.cos(e), Math.sin(e), 0];
};
const tables = buildTables(0.1);
const eye = PLANET_RADIUS + VIEW_HEIGHT;
const ZENITH: Vec3 = [0, 1, 0];

describe("physical sky", () => {
  it("agrees with Beer-Lambert for the vertical column", () => {
    const t = sourceVisibility(tables, PLANET_RADIUS + 0.001, 1);
    const tau = 13.558e-3 * 8 + 0.1 + 1.881e-3 * 15;
    expect(t[1]).toBeCloseTo(Math.exp(-tau), 2);
  });
  it("is blue at noon and keeps a blue zenith after sunset", () => {
    for (const el of [60, -5]) {
      const [r, , b] = skyRadiance(tables, ZENITH, at(el));
      expect(b).toBeGreaterThan(r * 1.5);
    }
  });
  it("reddens the direct sun as it sets", () => {
    const ratio = (el: number) => {
      const [r, , b] = sourceVisibility(tables, eye, at(el)[1]);
      return r / b;
    };
    expect(ratio(2)).toBeGreaterThan(ratio(10));
    expect(ratio(10)).toBeGreaterThan(ratio(60));
  });
  it("darkens continuously through twilight", () => {
    const lum = [10, 4, 0, -3, -6, -9, -12, -15].map((el) => luminance(skyIrradiance(tables, at(el))));
    for (let i = 1; i < lum.length; i++) expect(lum[i]).toBeLessThan(lum[i - 1] ?? 0);
    expect(lum.every((l) => Number.isFinite(l) && l >= 0)).toBe(true);
  });
  it("gives a diffuse share of clear noon light in the measured range", () => {
    const diffuse = luminance(skyIrradiance(tables, at(60)));
    const direct = luminance(sourceVisibility(tables, eye, at(60)[1])) * at(60)[1];
    expect(diffuse / (diffuse + direct)).toBeGreaterThan(0.07);
    expect(diffuse / (diffuse + direct)).toBeLessThan(0.25);
  });
});
