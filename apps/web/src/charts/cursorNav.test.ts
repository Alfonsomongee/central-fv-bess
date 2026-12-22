import { describe, expect, it } from "vitest";
import { coversAll, nextCursorIndex, PAGE_STEP } from "./cursorNav";

describe("keyboard cursor", () => {
  it("starts at the most recent point", () => {
    expect(nextCursorIndex(null, 365, "ArrowLeft")).toBe(364);
    expect(nextCursorIndex(null, 365, "ArrowRight")).toBe(364);
  });

  it("moves one point with the arrows and stops at the ends", () => {
    expect(nextCursorIndex(10, 365, "ArrowLeft")).toBe(9);
    expect(nextCursorIndex(10, 365, "ArrowRight")).toBe(11);
    expect(nextCursorIndex(0, 365, "ArrowLeft")).toBe(0);
    expect(nextCursorIndex(364, 365, "ArrowRight")).toBe(364);
  });

  it("jumps a page and to the ends", () => {
    expect(nextCursorIndex(100, 365, "PageUp")).toBe(100 - PAGE_STEP);
    expect(nextCursorIndex(100, 365, "PageDown")).toBe(100 + PAGE_STEP);
    expect(nextCursorIndex(100, 365, "Home")).toBe(0);
    expect(nextCursorIndex(100, 365, "End")).toBe(364);
  });

  it("ignores other keys and empty series", () => {
    expect(nextCursorIndex(5, 365, "Enter")).toBeUndefined();
    expect(nextCursorIndex(null, 0, "ArrowLeft")).toBeUndefined();
  });
});

describe("zoom state", () => {
  const xs = [0, 10, 20, 30];
  it("treats the full range as not zoomed", () => {
    expect(coversAll(0, 30, xs)).toBe(true);
    expect(coversAll(-2, 33, xs)).toBe(true);
  });
  it("treats a narrower range as zoomed", () => {
    expect(coversAll(10, 30, xs)).toBe(false);
    expect(coversAll(0, 20, xs)).toBe(false);
  });
});
