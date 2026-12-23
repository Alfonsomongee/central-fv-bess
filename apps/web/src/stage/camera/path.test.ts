import { describe, expect, it } from "vitest";
import { clearingLift, Flight, flightSeconds, still, toPose, type Pose } from "./path";
import { verticalFovDeg } from "./lens";

const A = toPose({ position: [0, 10, 0], target: [0, 0, 100], focalMm: 28 });
const B = toPose({ position: [400, 30, 900], target: [380, 2, 1000], focalMm: 50 });

describe("flights of the camera", () => {
  it("start and end where they should, at rest", () => {
    const f = new Flight(still(A), B, 4, { lift: 60 });
    f.at(0).forEach((m, i) => {
      expect(m[0]).toBeCloseTo(A[i] ?? 0, 6);
      expect(m[1]).toBeCloseTo(0, 6);
      expect(m[2]).toBeCloseTo(0, 6);
    });
    f.at(4).forEach((m, i) => {
      expect(m[0]).toBeCloseTo(B[i] ?? 0, 6);
      expect(m[1]).toBeCloseTo(0, 6);
      expect(m[2]).toBeCloseTo(0, 5);
    });
  });

  it("have velocity and acceleration that match the position they give", () => {
    const f = new Flight(still(A), B, 4, { lift: 60 });
    const h = 1e-3;
    for (const t of [0.4, 1.3, 2, 3.1]) {
      const [before, now, after] = [f.at(t - h), f.at(t), f.at(t + h)];
      now.forEach((m, i) => {
        const p = [before[i]?.[0] ?? 0, m[0], after[i]?.[0] ?? 0] as const;
        expect(m[1]).toBeCloseTo((p[2] - p[0]) / (2 * h), 2);
        expect(m[2]).toBeCloseTo((p[2] - 2 * p[1] + p[0]) / (h * h), 0);
      });
    }
  });

  it("take over from another flight without a jolt", () => {
    const first = new Flight(still(A), B, 4, { lift: 60 });
    const state = first.at(1.7);
    const second = new Flight(state, A, 3);
    second.at(0).forEach((m, i) => {
      for (const k of [0, 1, 2] as const) expect(m[k]).toBeCloseTo(state[i]?.[k] ?? 0, 6);
    });
  });

  it("rise over what stands in the way", () => {
    const wall = (x: number): number => (x > 180 && x < 220 ? 45 : 0);
    const lift = clearingLift(still(A), B, 4, wall);
    const f = new Flight(still(A), B, 4, { lift });
    for (let t = 0; t <= 4; t += 0.05) {
      const [x, y] = f.at(t).map((m) => m[0]);
      expect(y ?? 0).toBeGreaterThan(wall(x ?? 0) - 1);
    }
    expect(clearingLift(still(A), B, 4, () => 0)).toBe(0);
  });

  it("take between two and five seconds", () => {
    const near: Pose = [...A];
    expect(flightSeconds(still(A), near)).toBeLessThan(2);
    expect(flightSeconds(still(A), toPose({ position: [2000, 900, 4000], target: [0, 0, 0], focalMm: 28 }))).toBeLessThanOrEqual(5.2);
  });
});

describe("lens", () => {
  it("gives the angle of a full-frame camera and opens on narrow screens", () => {
    expect(verticalFovDeg(28, 16 / 9)).toBeCloseTo(39.76, 2);
    expect(verticalFovDeg(28, 0.46)).toBeGreaterThan(60);
  });
});
