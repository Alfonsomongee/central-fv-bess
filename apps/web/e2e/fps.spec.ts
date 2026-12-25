import { expect, test, type Page } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { stubLiveRuns } from "./liveRuns";

/**
 * Local desktop GPU benchmark (PRODUCT §12 target: 60 fps on reference desktop).
 * Run with `pnpm --filter @vega/web test:fps` (headed Chromium on desktop GPU).
 * Intentionally excluded from CI, where software WebGL (SwiftShader) is not representative.
 */
test.use({ reducedMotion: "no-preference" });

interface FrameSummary {
  frames: number;
  durationMs: number;
  avgFps: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
  droppedOver33Ms: number;
}

interface FlightSummary extends FrameSummary {
  transition: string;
}

function summarizeDeltas(deltas: number[], durationMs: number): FrameSummary {
  const sorted = [...deltas].sort((a, b) => a - b);
  const pick = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  const frames = deltas.length;
  return {
    frames,
    durationMs: Number(durationMs.toFixed(1)),
    avgFps: Number((durationMs > 0 ? (frames * 1000) / durationMs : 0).toFixed(1)),
    p50Ms: Number(pick(0.5).toFixed(2)),
    p95Ms: Number(pick(0.95).toFixed(2)),
    maxMs: Number((sorted.at(-1) ?? 0).toFixed(2)),
    droppedOver33Ms: deltas.filter((d) => d > 33.34).length,
  };
}

async function sampleFrames(page: Page, durationMs: number): Promise<FrameSummary> {
  const raw = await page.evaluate(
    (ms) =>
      new Promise<{ deltas: number[]; elapsed: number }>((resolve) => {
        const deltas: number[] = [];
        let start = 0;
        let prev = 0;
        const tick = (now: number) => {
          if (start === 0) {
            start = now;
            prev = now;
          } else {
            deltas.push(now - prev);
            prev = now;
          }
          if (now - start >= ms) {
            resolve({ deltas, elapsed: now - start });
          } else {
            requestAnimationFrame(tick);
          }
        };
        requestAnimationFrame(tick);
      }),
    durationMs,
  );
  return summarizeDeltas(raw.deltas, raw.elapsed);
}

/** The plant with its trees and its ground: before that, slow frames are those of its arrival. */
async function openPlant(page: Page): Promise<void> {
  await page.goto("/planta?paso=1", { waitUntil: "domcontentloaded" });
  await expect(page.locator('.scene[data-frame-ready="true"]')).toBeVisible();
  await expect(page.locator(".scene canvas[data-furnished]")).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(500);
}

async function readWebGLRenderer(page: Page): Promise<string> {
  return page.evaluate(() => {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return "unavailable";
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    return renderer;
  });
}

test("measures desktop FPS during x600 playback and chapter camera flights", async ({ page }) => {
  test.setTimeout(180_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });

  // 1. x600 playback starting at step 1 (morning) (trackers moving, sun rising).
  await stubLiveRuns(page);
  await openPlant(page);

  const renderer = await readWebGLRenderer(page);
  const range = page.locator(".timeline__range");
  const startStep = Number(await range.inputValue());

  await page.locator(".timeline__play").click();
  await expect(page.locator(".timeline__play")).toHaveAttribute("aria-pressed", "true");
  const playback = await sampleFrames(page, 4000);
  const endStep = Number(await range.inputValue());
  await page.locator(".timeline__play").click();

  expect(endStep, "playback should advance run steps").toBeGreaterThan(startStep);

  // 2. Camera flights across chapters 1 -> 2 -> 3 -> 4 -> closing.
  await openPlant(page);

  const flights: FlightSummary[] = [];
  for (let from = 1; from <= 4; from += 1) {
    const sampling = sampleFrames(page, 2500);
    await page.keyboard.press("PageDown");
    const summary = await sampling;
    flights.push({ transition: `${String(from)}->${String(from + 1)}`, ...summary });
    await page.waitForTimeout(200);
  }

  const totalFlightFrames = flights.reduce((acc, f) => acc + f.frames, 0);
  const totalFlightMs = flights.reduce((acc, f) => acc + f.durationMs, 0);
  const flightsAvgFps = Number(((totalFlightFrames * 1000) / totalFlightMs).toFixed(1));
  const flightsWorstMaxMs = Number(Math.max(...flights.map((f) => f.maxMs)).toFixed(2));
  const flightsWorstP95Ms = Number(Math.max(...flights.map((f) => f.p95Ms)).toFixed(2));

  const report = {
    measuredAt: new Date().toISOString(),
    viewport: "1280x720",
    renderer,
    level: await page.locator(".scene canvas").getAttribute("data-level"),
    playbackX600: { ...playback, stepsElapsed: endStep - startStep },
    cameraFlights: {
      avgFps: flightsAvgFps,
      worstP95Ms: flightsWorstP95Ms,
      worstMaxMs: flightsWorstMaxMs,
      transitions: flights,
    },
  };

  const outDir = path.join(import.meta.dirname, "../test-results");
  await mkdir(outDir, { recursive: true });
  await writeFile(path.join(outDir, "fps-report.json"), `${JSON.stringify(report, null, 2)}\n`, "utf8");
  console.log("FPS_REPORT:", JSON.stringify(report, null, 2));

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(playback.avgFps, "desktop playback FPS").toBeGreaterThanOrEqual(55);
  expect(flightsAvgFps, "desktop camera flight FPS").toBeGreaterThanOrEqual(55);
});
