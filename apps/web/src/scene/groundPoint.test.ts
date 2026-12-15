import { describe, expect, it } from "vitest";
import { groundHit } from "./groundPoint";

describe("ground hit (double-click to fly there)", () => {
  it("finds the point on the ground a downward ray reaches", () => {
    expect(groundHit([0, 10, 0], [1, -1, 0])).toEqual([10, 0, 0]);
  });
  it("ignores rays that point at the sky or run parallel to the ground", () => {
    expect(groundHit([0, 10, 0], [1, 0.5, 0])).toBeNull();
    expect(groundHit([0, 10, 0], [1, 0, 0])).toBeNull();
  });
});
