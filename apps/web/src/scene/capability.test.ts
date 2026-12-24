import { describe, expect, it } from "vitest";
import { initialSceneQuality, isCleanRenderMode, parseQualityOverride } from "./capability";

const desktop = { graphics: "ANGLE (Intel, Intel(R) Graphics Direct3D11)", isMobile: false, memoryGb: 8, override: null };

describe("where the scene starts (PRODUCT §9)", () => {
  it("draws on any graphics card, with more on one that has memory of its own", () => {
    expect(initialSceneQuality(desktop)).toBe("high");
    expect(initialSceneQuality({ ...desktop, graphics: "ANGLE (NVIDIA, NVIDIA GeForce RTX 4070)" })).toBe("ultra");
    expect(initialSceneQuality({ ...desktop, graphics: "" })).toBe("high");
  });

  it("shows the video without WebGL2 or when the processor would have to draw", () => {
    expect(initialSceneQuality({ ...desktop, graphics: null })).toBe("video");
    expect(initialSceneQuality({ ...desktop, graphics: "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))" })).toBe("video");
    expect(initialSceneQuality({ ...desktop, graphics: "Microsoft Basic Render Driver" })).toBe("video");
  });

  it("starts lower on a phone, and lowest on one with little memory", () => {
    const phone = { ...desktop, graphics: "Adreno (TM) 640", isMobile: true };
    expect(initialSceneQuality(phone)).toBe("medium");
    expect(initialSceneQuality({ ...phone, memoryGb: 2 })).toBe("low");
    expect(initialSceneQuality({ ...phone, memoryGb: null })).toBe("medium");
  });

  it("obeys the level of the address, and only a valid one", () => {
    expect(initialSceneQuality({ ...desktop, graphics: null, override: "low" })).toBe("low");
    expect(parseQualityOverride("?quality=video")).toBe("video");
    expect(parseQualityOverride("?quality=ultra&cap=3")).toBe("ultra");
    expect(parseQualityOverride("?quality=invalid")).toBeNull();
  });

  it("knows the clean render of the videos", () => {
    expect(isCleanRenderMode("?cap=2&render=clean")).toBe(true);
    expect(isCleanRenderMode("?cap=2")).toBe(false);
  });
});
