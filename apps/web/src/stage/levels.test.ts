import { describe, expect, it } from "vitest";
import { detailOf, LEVEL_NAMES, LEVELS, levelBelow } from "./levels";

describe("levels of quality", () => {
  it("asks for less at each step down, in everything", () => {
    LEVEL_NAMES.slice(1).forEach((name, i) => {
      const [above, here] = [LEVELS[LEVEL_NAMES[i] ?? "ultra"], LEVELS[name]];
      for (const key of ["samples", "pixelRatio", "machines", "oaks", "grass", "shadowPx"] as const) expect(here[key], `${name}.${key}`).toBeLessThanOrEqual(above[key]);
      expect(here.trackersM[0]).toBeLessThan(above.trackersM[0]);
    });
  });

  it("comes down one by one and ends at the last", () => {
    expect(levelBelow("ultra")).toBe("high");
    expect(levelBelow("medium")).toBe("low");
    expect(levelBelow("low")).toBeNull();
  });

  it("changes nothing at its own level and shortens every distance at a lower one", () => {
    expect(Object.values(detailOf("high", "high"))).toEqual([1, 1, 1, 1]);
    for (const share of Object.values(detailOf("high", "low"))) expect(share).toBeLessThan(1);
  });
});
