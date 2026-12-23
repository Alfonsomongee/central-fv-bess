/**
 * Startup rendering capability detection and 2-second frame-rate probe (ARCHITECTURE §7.4,
 * PRODUCT §9): chooses high-quality 3D, reduced-quality 3D, or deterministic pre-rendered video
 * fallback so no device ever sees a blank screen or a "use a desktop" warning.
 */
import { useEffect, useState } from "react";
import { prefersReducedMotion } from "../story/storyStore";

export type SceneQuality = "high" | "low" | "video";

export const PROBE_DURATION_MS = 2000;
export const FPS_LOW_THRESHOLD = 30;
export const FPS_VIDEO_THRESHOLD = 18;

/** Optional query override (`?quality=high|low|video`) for testing and diagnostics. */
export function parseQualityOverride(search: string): SceneQuality | null {
  const raw = new URLSearchParams(search).get("quality");
  if (raw === "high" || raw === "low" || raw === "video") return raw;
  return null;
}

/** True when `?render=clean` is active (used by `pnpm render:video` to capture bare 3D frames). */
export function isCleanRenderMode(search: string): boolean {
  return new URLSearchParams(search).get("render") === "clean";
}

/** Checks whether WebGL2 or WebGL1 can create a rendering context on this device. */
export function detectWebGLSupport(): boolean {
  if (typeof document === "undefined") return true;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return false;
    const lose = gl.getExtension("WEBGL_lose_context");
    lose?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function isMobileDevice(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 767px)").matches || window.matchMedia("(pointer: coarse)").matches;
}

/** Initial quality tier before the 2-second frame-rate probe completes. */
export function initialSceneQuality(opts: {
  readonly webglSupported: boolean;
  readonly isMobile: boolean;
  readonly override: SceneQuality | null;
}): SceneQuality {
  if (opts.override !== null) return opts.override;
  if (!opts.webglSupported) return "video";
  if (opts.isMobile) return "low";
  return "high";
}

/** Quality downgrade rule applied after the 2-second startup probe (PRODUCT §9). */
export function downgradeForFps(current: SceneQuality, avgFps: number): SceneQuality {
  if (!Number.isFinite(avgFps) || avgFps <= 0) return current;
  if (avgFps < FPS_VIDEO_THRESHOLD) return "video";
  if (avgFps < FPS_LOW_THRESHOLD && current === "high") return "low";
  return current;
}

/**
 * Resolves the rendering quality tier on mount and runs a 2-second rAF probe once the scene's
 * first WebGL frames are ready (skipped under `prefers-reduced-motion`, desktop or explicit
 * `?quality=` override) so initial glTF/shader compilation stutter never triggers a false fallback.
 */
export function useSceneQuality(probeReady = true): {
  readonly quality: SceneQuality;
  readonly forceVideo: () => void;
} {
  const [override] = useState<SceneQuality | null>(() =>
    typeof window === "undefined" ? null : parseQualityOverride(window.location.search),
  );
  const [quality, setQuality] = useState<SceneQuality>(() =>
    initialSceneQuality({
      webglSupported: detectWebGLSupport(),
      isMobile: isMobileDevice(),
      override,
    }),
  );

  useEffect(() => {
    if (!probeReady || override !== null || quality === "video" || prefersReducedMotion()) return;
    if (!isMobileDevice()) return;
    let raf = 0;
    let frames = 0;
    let start = 0;
    const tick = (now: number) => {
      if (start === 0) start = now;
      else frames += 1;
      const elapsed = now - start;
      if (elapsed >= PROBE_DURATION_MS) {
        const avgFps = frames > 0 ? (frames * 1000) / elapsed : 0;
        setQuality((cur) => downgradeForFps(cur, avgFps));
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
    };
  }, [probeReady, override, quality]);

  return {
    quality,
    forceVideo: () => {
      setQuality("video");
    },
  };
}
