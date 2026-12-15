import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { applyFreeArea, freeAreaCentre, type FreeAreaInsets } from "./viewOffset";

/** Camera as the scene builds it (fov 42) looking at a ground point from a 3/4 elevation. */
function cameraAt(width: number, height: number, target: Vector3): PerspectiveCamera {
  const camera = new PerspectiveCamera(42, width / height, 0.5, 5000);
  camera.position.set(target.x - 90, 60, target.z - 120);
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
  return camera;
}

/** Pixel where `point` lands on a `width` x `height` canvas, after the camera's own projection matrix. */
function project(camera: PerspectiveCamera, point: Vector3, width: number, height: number): { x: number; y: number } {
  const ndc = point.clone().project(camera);
  return { x: ((ndc.x + 1) / 2) * width, y: ((1 - ndc.y) / 2) * height };
}

const VIEWPORTS = [
  { width: 1440, height: 900, insets: { left: 400, top: 44, right: 0, bottom: 112 } },
  { width: 1280, height: 720, insets: { left: 360, top: 44, right: 0, bottom: 112 } },
] as const;

describe("free area of the main view (T15)", () => {
  it("is the viewport minus what the chrome covers", () => {
    const insets: FreeAreaInsets = { left: 400, top: 44, right: 0, bottom: 112 };
    expect(freeAreaCentre(1440, 900, insets)).toEqual({ x: 920, y: 416 });
    expect(freeAreaCentre(1440, 900, { left: 0, top: 0, right: 0, bottom: 0 })).toEqual({ x: 720, y: 450 });
  });

  for (const v of VIEWPORTS) {
    it(`projects the step's target within 40 px of the free area's centre at ${String(v.width)}x${String(v.height)}`, () => {
      const target = new Vector3(35, 0, -20);
      const camera = cameraAt(v.width, v.height, target);
      const before = project(camera, target, v.width, v.height);
      // Without the offset the target sits in the middle of the canvas, behind the text panel.
      expect(before.x).toBeCloseTo(v.width / 2, 3);

      applyFreeArea(camera, v.width, v.height, v.insets);
      const after = project(camera, target, v.width, v.height);
      const centre = freeAreaCentre(v.width, v.height, v.insets);
      expect(Math.hypot(after.x - centre.x, after.y - centre.y)).toBeLessThanOrEqual(40);
      expect(after.x).toBeGreaterThan(v.insets.left);
    });
  }

  it("is undone by clearing the offset when no chrome covers the scene (intro)", () => {
    const target = new Vector3(0, 0, 0);
    const camera = cameraAt(1440, 900, target);
    applyFreeArea(camera, 1440, 900, { left: 400, top: 44, right: 0, bottom: 112 });
    applyFreeArea(camera, 1440, 900, { left: 0, top: 0, right: 0, bottom: 0 });
    const p = project(camera, target, 1440, 900);
    expect(p.x).toBeCloseTo(720, 3);
    expect(p.y).toBeCloseTo(450, 3);
  });
});
