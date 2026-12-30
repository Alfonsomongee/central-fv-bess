import { describe, expect, it } from "vitest";
import { stackDots } from "./stackDots";

describe("stackDots", () => {
  it("keeps on the axis the dots that have room", () => {
    expect(stackDots([0, 11, 40], 11)).toEqual([0, 0, 0]);
  });

  it("stacks the ones that would cover each other, even across what were two columns", () => {
    expect(stackDots([14, 16, 17], 11)).toEqual([0, 1, 2]);
    expect(stackDots([14, 16, 25], 11)).toEqual([0, 1, 0]);
  });
});
