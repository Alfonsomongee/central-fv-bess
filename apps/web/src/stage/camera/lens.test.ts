import { describe, expect, it } from "vitest";
import { focalLikePicture, verticalFovDeg } from "./lens";

const tan = (deg: number): number => Math.tan((deg * Math.PI) / 360);

describe("the lens that takes the place of a picture", () => {
  it.each([
    [0.72, 0.72],
    [0.72, 0.95],
    [0.72, 0.6],
    [2.25, 2.25],
    [2.25, 2.9],
    [2.25, 1.6],
  ])("shows at the edges what a picture of %s shows when it covers a window of %s", (picture, window) => {
    const seen = tan(verticalFovDeg(focalLikePicture(24, picture, window), window));
    // A wider window cuts the picture above and below; a narrower one, at its sides.
    const expected = tan(verticalFovDeg(24, picture)) * Math.min(1, picture / window);
    expect(seen).toBeCloseTo(expected, 9);
  });
});
