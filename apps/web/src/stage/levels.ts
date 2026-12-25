/**
 * The four levels of quality. What a level fixes when the stage is made (samples, maps, shaders) stays for the
 * visit; how far each thing keeps its detail can come down while the scene runs, without a cut in the picture.
 */
export const LEVEL_NAMES = ["ultra", "high", "medium", "low"] as const;
export type StageQuality = (typeof LEVEL_NAMES)[number];

export interface Level {
  /** Samples per pixel at the edges. */
  readonly samples: number;
  /** Most pixels of the screen drawn for each one of the page. */
  readonly pixelRatio: number;
  /** Metres at which a tracker changes to its second and third model. */
  readonly trackersM: readonly [number, number];
  /** Share of the reference distances at which the other machines change model. */
  readonly machines: number;
  readonly oaks: number;
  readonly grass: number;
  /** Map of the clouds. */
  readonly sky: "high" | "low";
  readonly shadowPx: number;
  /** Grain of the ground seen from near. */
  readonly grain: boolean;
  /** Time of a frame that the governor keeps, and the least share of the resolution that it may use. */
  readonly budgetMs: number;
  readonly least: number;
}

export const LEVELS: Readonly<Record<StageQuality, Level>> = {
  ultra: { samples: 4, pixelRatio: 2, trackersM: [110, 640], machines: 1.5, oaks: 1, grass: 1.3, sky: "high", shadowPx: 4096, grain: true, budgetMs: 1000 / 60, least: 0.55 },
  high: { samples: 4, pixelRatio: 1.5, trackersM: [70, 420], machines: 1, oaks: 1, grass: 1, sky: "high", shadowPx: 2048, grain: true, budgetMs: 1000 / 60, least: 0.55 },
  medium: { samples: 4, pixelRatio: 1.5, trackersM: [46, 300], machines: 0.65, oaks: 0.65, grass: 0.75, sky: "low", shadowPx: 2048, grain: true, budgetMs: 1000 / 45, least: 0.5 },
  low: { samples: 0, pixelRatio: 1, trackersM: [28, 190], machines: 0.4, oaks: 0.4, grass: 0.55, sky: "low", shadowPx: 1536, grain: false, budgetMs: 1000 / 45, least: 0.5 },
};

/** The level under one, or null at the last. */
export function levelBelow(level: StageQuality): StageQuality | null {
  return LEVEL_NAMES[LEVEL_NAMES.indexOf(level) + 1] ?? null;
}

/** What a stage made at one level keeps of each distance to run as a lower one. */
export function detailOf(made: StageQuality, runs: StageQuality): { readonly trackers: number; readonly machines: number; readonly oaks: number; readonly grass: number } {
  const [a, b] = [LEVELS[made], LEVELS[runs]];
  return { trackers: b.trackersM[0] / a.trackersM[0], machines: b.machines / a.machines, oaks: b.oaks / a.oaks, grass: b.grass / a.grass };
}
