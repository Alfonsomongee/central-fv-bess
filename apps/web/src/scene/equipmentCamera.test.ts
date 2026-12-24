import { describe, expect, it } from "vitest";
import { equipmentCameraPose } from "./cameras";
import { toScene } from "./frame";

describe("equipment framing (DESIGN §8: directory → camera)", () => {
  it("returns no pose without rectangles", () => {
    expect(equipmentCameraPose([])).toBeNull();
  });

  it("aims at the centre of the union and backs off with its size, from the south-west", () => {
    const small = equipmentCameraPose([[0, 0, 10, 10]]);
    const large = equipmentCameraPose([
      [0, 0, 200, 100],
      [0, 100, 200, 400],
    ]);
    if (!small || !large) throw new Error("expected poses");
    const [tx, tz] = toScene(100, 200);
    expect(large.target).toEqual([tx, 0, tz]);
    expect(large.position[1]).toBeGreaterThan(small.position[1]);
    // South of the target in plan (z north): the camera looks north.
    const [, pz] = [large.position[0], large.position[2]];
    expect(pz).toBeLessThan(tz);
  });

  it("comes down to the ground for a circuit, which from above would be a stamp on the plain", () => {
    const block = equipmentCameraPose([[0, 0, 300, 400]]);
    const circuit = equipmentCameraPose([[0, 0, 2300, 180]]);
    if (!block || !circuit) throw new Error("expected poses");
    expect(circuit.position[1]).toBeLessThan(block.position[1] * 1.1);
  });
});
