import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parsePvgisInterannual, ValidationFormatError } from "./validation";

const file = (name: string) => new URL(`../../public/validation/${name}`, import.meta.url);

describe("parsePvgisInterannual", () => {
  it("reads the published PVGIS 2005-2023 artifact (B3)", async () => {
    const raw = JSON.parse(await readFile(file("pvgis_interannual.json"), "utf8")) as unknown;
    const d = parsePvgisInterannual(raw);
    const first = d.years[0]?.year ?? 0;
    expect(d.years.map((y) => y.year)).toEqual(Array.from({ length: d.years.length }, (_, i) => first + i));
    expect(d.yieldP90).toBeLessThanOrEqual(d.yieldP50);
    expect(d.yieldP50).toBeLessThanOrEqual(d.yieldP10);
    expect(d.referenceYearsBelow).toBe(d.years.filter((y) => y.ghiKwhPerM2 < d.referenceGhi).length);
  });

  it("rejects a payload without years", () => {
    expect(() => parsePvgisInterannual({ manifest: {}, stats: {}, reference_year: {}, years: [] })).toThrow(
      ValidationFormatError,
    );
  });
});
