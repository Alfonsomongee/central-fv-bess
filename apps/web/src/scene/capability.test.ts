import { describe, expect, it } from "vitest";
import {
  downgradeForFps,
  initialSceneQuality,
  isCleanRenderMode,
  parseQualityOverride,
} from "./capability";

describe("scene capability and performance tiering (PRODUCT §9, ARCHITECTURE §7.4)", () => {
  it("picks video when WebGL is unavailable, low on mobile, and high on desktop", () => {
    expect(initialSceneQuality({ webglSupported: false, isMobile: false, override: null })).toBe("video");
    expect(initialSceneQuality({ webglSupported: true, isMobile: true, override: null })).toBe("low");
    expect(initialSceneQuality({ webglSupported: true, isMobile: false, override: null })).toBe("high");
    expect(initialSceneQuality({ webglSupported: false, isMobile: true, override: "low" })).toBe("low");
  });

  it("downgrades quality below 30 fps and falls back to video below 18 fps", () => {
    expect(downgradeForFps("high", 58)).toBe("high");
    expect(downgradeForFps("high", 24)).toBe("low");
    expect(downgradeForFps("low", 24)).toBe("low");
    expect(downgradeForFps("high", 12)).toBe("video");
    expect(downgradeForFps("low", 14)).toBe("video");
  });

  it("parses quality and clean render query overrides strictly", () => {
    expect(parseQualityOverride("?quality=video")).toBe("video");
    expect(parseQualityOverride("?quality=low&cap=3")).toBe("low");
    expect(parseQualityOverride("?quality=invalid")).toBeNull();
    expect(isCleanRenderMode("?cap=2&render=clean")).toBe(true);
    expect(isCleanRenderMode("?cap=2")).toBe(false);
  });
});
