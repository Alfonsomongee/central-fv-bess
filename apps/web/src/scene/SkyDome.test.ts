import { describe, expect, it } from "vitest";
import { directionalShadowState } from "./SkyDome";

describe("directionalShadowState", () => {
  it("keeps directional shadows active during daylight without toggling castShadow", () => {
    expect(directionalShadowState(25)).toEqual({ intensity: 1, autoUpdate: true });
    expect(directionalShadowState(0.1)).toEqual({ intensity: 1, autoUpdate: true });
  });

  it("keeps shadows active in bright twilight and fades shadow updates cleanly at dusk/night", () => {
    expect(directionalShadowState(-4)).toEqual({ intensity: 1, autoUpdate: true });
    expect(directionalShadowState(-10)).toEqual({ intensity: 0, autoUpdate: false });
    expect(directionalShadowState(-18)).toEqual({ intensity: 0, autoUpdate: false });
  });
});
