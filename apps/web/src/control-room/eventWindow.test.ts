import { describe, expect, it } from "vitest";
import { collapsedWindowStart } from "./EventList";

describe("collapsed event window (T17)", () => {
  it("keeps the current event one row below the top of the window", () => {
    expect(collapsedWindowStart(22, 10)).toBe(9);
  });
  it("starts at the first row when the current event is among the first", () => {
    expect(collapsedWindowStart(22, 0)).toBe(0);
    expect(collapsedWindowStart(22, -1)).toBe(0);
  });
  it("never runs past the end", () => {
    expect(collapsedWindowStart(22, 21)).toBe(17);
    expect(collapsedWindowStart(7, 6)).toBe(2);
  });
});
