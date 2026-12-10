import { describe, expect, it } from "vitest";
import { nextInTrap } from "./useDialogFocus";

const els = ["a", "b", "c"].map((id) => ({ id }) as unknown as HTMLElement);

describe("focus trap order", () => {
  it("wraps from the last element to the first on Tab", () => {
    expect(nextInTrap(els, els[2] ?? null, false)).toBe(els[0]);
  });
  it("wraps from the first element to the last on Shift+Tab", () => {
    expect(nextInTrap(els, els[0] ?? null, true)).toBe(els[2]);
  });
  it("lets the browser move focus inside the trap", () => {
    expect(nextInTrap(els, els[1] ?? null, false)).toBeNull();
    expect(nextInTrap(els, els[1] ?? null, true)).toBeNull();
  });
  it("pulls focus in when it is outside", () => {
    expect(nextInTrap(els, null, false)).toBe(els[0]);
    expect(nextInTrap([], null, false)).toBeNull();
  });
});
