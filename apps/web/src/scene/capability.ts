/**
 * What this device can draw (PRODUCT §9): one of the four levels of the stage, or the recorded video, so nobody
 * ever sees a blank screen or a "use a desktop" warning. It is only where the visit starts: from there the
 * governor of the stage comes down a level when the frames arrive late.
 */
import { useState } from "react";
import { LEVEL_NAMES, type StageQuality } from "../stage/levels";

export type SceneQuality = StageQuality | "video";

export const SCENE_QUALITIES: readonly SceneQuality[] = [...LEVEL_NAMES, "video"];

/** Optional query override (`?quality=ultra|high|medium|low|video`) for testing and diagnostics. */
export function parseQualityOverride(search: string): SceneQuality | null {
  const raw = new URLSearchParams(search).get("quality");
  return SCENE_QUALITIES.find((q) => q === raw) ?? null;
}

/** True when `?render=clean` is active (used by `pnpm render:video` to capture bare 3D frames). */
export function isCleanRenderMode(search: string): boolean {
  return new URLSearchParams(search).get("render") === "clean";
}

/** Name of the graphics processor as the browser tells it, "" if it keeps it, or null without WebGL2. */
export function graphicsName(): string | null {
  if (typeof document === "undefined") return "";
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return null;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name: unknown = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "";
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return typeof name === "string" ? name : "";
  } catch {
    return null;
  }
}

export function isMobileDevice(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 767px)").matches || window.matchMedia("(pointer: coarse)").matches;
}

/** The processor draws, without a graphics card: a picture takes seconds. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|basic render|software/i;
/** Cards with memory of their own, and chips that draw like them. */
const STRONG = /geforce rtx|quadro rtx|radeon (rx|pro)|apple m\d/i;
/** Gibibytes under which a phone starts at the last level. */
const SCARCE_MEMORY = 3;

/** Where the visit starts, before any frame has been timed. */
export function initialSceneQuality(device: {
  /** Read only when the address does not decide: the answer costs a graphics context. */
  readonly graphics: () => string | null;
  readonly isMobile: boolean;
  readonly memoryGb: number | null;
  readonly override: SceneQuality | null;
}): SceneQuality {
  const { isMobile, memoryGb, override } = device;
  if (override !== null) return override;
  const graphics = device.graphics();
  if (graphics === null || SOFTWARE.test(graphics)) return "video";
  if (isMobile) return memoryGb !== null && memoryGb <= SCARCE_MEMORY ? "low" : "medium";
  return STRONG.test(graphics) ? "ultra" : "high";
}

function measure(): SceneQuality {
  if (typeof window === "undefined") return "high";
  const memory = "deviceMemory" in navigator ? navigator.deviceMemory : null;
  return initialSceneQuality({
    graphics: graphicsName,
    isMobile: isMobileDevice(),
    memoryGb: typeof memory === "number" ? memory : null,
    override: parseQualityOverride(window.location.search),
  });
}

let settled: SceneQuality | null = null;

/** Why the scene leaves its place to the video: its pace, or a graphics device that went away twice. */
export type GiveUp = "slow" | "lost";

/** The scene was too much for this machine, and the visit goes on with the video. */
export const sceneGivenUp = (): boolean => settled === "video";

/** The level of this visit, the same on every page, and how to leave the scene for the video. */
export function useSceneQuality(): { readonly quality: SceneQuality; readonly forceVideo: (reason: GiveUp) => void } {
  const [quality, setQuality] = useState<SceneQuality>(() => (settled ??= measure()));
  return {
    quality,
    forceVideo: (reason) => {
      // Whoever asked for a level by hand keeps it, however slow it is.
      if (reason === "slow" && parseQualityOverride(window.location.search) !== null) return;
      settled = "video";
      setQuality("video");
    },
  };
}
