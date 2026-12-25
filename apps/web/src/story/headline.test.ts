import { describe, expect, it } from "vitest";
import { plinthPaint } from "./Plinth";
import { CHAPTERS, headlineName, neighbourBeat, type Place } from "./story";

describe("what each beat paints", () => {
  it("names a figure in every beat that has one, and another one without the battery", () => {
    expect(headlineName(1, false, 0)).toBe("poiExport");
    expect(headlineName(3, false, 2)).toBe("export");
    expect(headlineName(2, true, 2)).toBe("cfCurtailed");
    expect(headlineName(2, false, 2)).toBe("curtailed");
    expect(headlineName(1, false, 9)).toBeNull();
    for (const c of CHAPTERS) {
      const name = headlineName(c.id, false, 0);
      if (name !== null) expect(Object.keys(c.values), c.slug).toContain(name);
    }
  });

  it("gives each chapter the pigment of who produces its figure, and red only to the beat of the sun that is lost", () => {
    const paints: string[] = [];
    for (let p: Place | null = { chapter: 1, beat: 0 }; p; p = neighbourBeat(p, 1)) paints.push(plinthPaint(p.chapter, p.beat));
    expect(paints.slice(0, 9)).toEqual(["sun", "sun", "sun", "battery", "battery", "lost", "night", "night", "night"]);
    expect(new Set(paints.slice(9))).toEqual(new Set(["bare"]));
  });
});
