import { describe, expect, it } from "vitest";
import { bessState, pvUnusedMw } from "./plantState";

describe("context of the main-view values (DESIGN §4)", () => {
  it("reads the BESS state with the project sign convention (p > 0 discharges)", () => {
    expect(bessState(12.5)).toBe("discharge");
    expect(bessState(-40)).toBe("charge");
    expect(bessState(0.01)).toBe("idle");
    expect(bessState(-0.01)).toBe("idle");
    expect(bessState(-0.3), "small, but it is printed").toBe("charge");
  });

  it("reports PV left unused only when it is more than rounding noise", () => {
    expect(pvUnusedMw(90, 110)).toBe(20);
    expect(pvUnusedMw(90, 90.01)).toBe(0);
    expect(pvUnusedMw(0, 0)).toBe(0);
  });
});
