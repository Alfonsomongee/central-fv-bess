import { describe, expect, it } from "vitest";
import { wheelStepper, type StepDirection } from "./wheel";

function run(events: readonly (readonly [time: number, delta: number])[]): StepDirection[] {
  const steps: StepDirection[] = [];
  const push = wheelStepper((d) => steps.push(d));
  for (const [timeStamp, deltaY] of events) push({ deltaY, deltaMode: 0, timeStamp });
  return steps;
}

describe("wheel over the scene", () => {
  it("takes one step per notch of a mouse wheel", () => {
    expect(run([[0, 100], [600, 100], [1200, -100]])).toEqual([1, 1, -1]);
  });

  it("takes a single step from one push of a trackpad with its inertia", () => {
    expect(run(Array.from({ length: 60 }, (_, i) => [i * 16, 40 * 0.94 ** i] as const))).toEqual([1]);
  });

  it("goes on while the visitor keeps scrolling", () => {
    expect(run(Array.from({ length: 160 }, (_, i) => [i * 16, 12] as const)).length).toBeGreaterThanOrEqual(2);
  });

  it("ignores a touch too short to be meant", () => {
    expect(run([[0, 12], [400, 12], [800, 12]])).toEqual([]);
  });
});
