import { useEffect, useRef } from "react";
import type { RunData } from "../data/run";
import { useRunStore } from "../data/store";

/**
 * Deterministic pre-rendered day video fallback (PRODUCT §9, ARCHITECTURE §7.4).
 * Syncs the video playhead directly to the active timeline step so chapters, values and sheets
 * work identically when WebGL is unavailable or too slow, with zero blank screens.
 */
export function VideoFallback({
  run,
  step,
  onFrameReady,
}: {
  run: RunData;
  step?: number;
  onFrameReady?: (() => void) | undefined;
}) {
  const storeStep = useRunStore((s) => s.step);
  const activeStep = step ?? storeStep;
  const videoRef = useRef<HTMLVideoElement>(null);
  const readyFired = useRef(false);
  const base = import.meta.env.BASE_URL;

  const markReady = () => {
    if (readyFired.current) return;
    readyFired.current = true;
    onFrameReady?.();
  };

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;
    const ratio = run.steps > 1 ? activeStep / (run.steps - 1) : 0;
    const target = Math.min(Math.max(0, ratio * v.duration), Math.max(0, v.duration - 0.05));
    if (Math.abs(v.currentTime - target) > 0.06) {
      try {
        v.currentTime = target;
      } catch {
        // Ignore seek errors before metadata is fully buffered.
      }
    }
  }, [run.steps, activeStep]);

  return (
    <video
      ref={videoRef}
      className="scene__video"
      src={`${base}media/day-fallback.mp4`}
      poster={`${base}media/day-fallback-poster.jpg`}
      muted
      playsInline
      preload="metadata"
      aria-hidden="true"
      onLoadedData={markReady}
      onLoadedMetadata={markReady}
      onError={markReady}
    />
  );
}
