/**
 * The two reels of the web (docs/GUION_PLANOS.md): the opening of the cover, from the dust of one module to the
 * whole plant, and the film of the day. A cue ties together a shot, the hours that pass while it lasts and
 * its caption; the figures of the captions are values of the chapters, so they come from the run.
 */
import type { Pigment } from "@vega/ui-tokens";
import type { RunData } from "../data/run";
import type { Film, FilmShot } from "../stage/camera/film";
import { chapterStep, sunriseStep } from "../story/story";

export type CaptionKey = "dust" | "wake" | "rows" | "field" | "store" | "levels" | "lost" | "without" | "dusk" | "night" | "transformer" | "line" | "money";

export interface Cue {
  readonly caption: CaptionKey;
  readonly shot: FilmShot;
  /** Seconds that the camera takes to fly here from the shot before; 0 is a cut. */
  readonly flight: number;
  /** The camera goes on with the shot of the cue before. */
  readonly holds?: boolean;
  /** Seconds that the cue lasts, flight included. */
  readonly seconds: number;
  /** Steps of the run, with fractions, at which it starts and ends. */
  readonly time: readonly [number, number];
  /** Chapter whose values the caption reads. */
  readonly chapter: number;
  /** Value of that chapter painted in large. */
  readonly figure: string;
  readonly paint: Pigment | "bare";
  /** The scene shows the counterfactual plant without its battery. */
  readonly without?: boolean;
  /** Waits here, if needed, until the trees and the grass have arrived. */
  readonly waits?: boolean;
}

export type ReelName = "opening" | "film";

/** Quarters after sunrise at which the cover rests: the sun clears the horizon and rakes the rows. */
const REST_STEPS = 3;

export function coverStep(run: RunData): number {
  return Math.min(run.steps - 1, sunriseStep(run) + REST_STEPS);
}

const of = (film: Film, chapter: number, beat = 0): FilmShot => {
  const shot = film.chapters[chapter]?.[beat];
  if (!shot) throw new RangeError(`the film has no shot ${String(chapter)}.${String(beat)}`);
  return shot;
};

export function openingCues(film: Film, run: RunData): readonly Cue[] {
  const rest = coverStep(run);
  const [dust, wake] = film.opening;
  if (!dust || !wake) throw new RangeError("the film has no opening");
  return [
    { caption: "dust", shot: dust, flight: 0, seconds: 6, time: [rest - 1.4, rest - 1.05], chapter: 0, figure: "soiling", paint: "sun", waits: true },
    { caption: "wake", shot: wake, flight: 13, seconds: 13, time: [rest - 1.05, rest], chapter: 0, figure: "pvDc", paint: "sun" },
  ];
}

export function filmCues(film: Film, run: RunData): readonly Cue[] {
  const [dust, wake] = openingCues(film, run);
  if (!dust || !wake) throw new RangeError("the film has no opening");
  const [morning, noon, night, close] = [1, 2, 3, 4].map((c) => chapterStep(run, c)) as [number, number, number, number];
  return [
    dust,
    { ...wake, seconds: 14 },
    { caption: "rows", shot: of(film, 1), flight: 0, seconds: 5.5, time: [morning - 2, morning - 0.8], chapter: 1, figure: "tilt", paint: "sun" },
    { caption: "field", shot: of(film, 1, 1), flight: 0, seconds: 5.5, time: [morning - 0.6, morning], chapter: 1, figure: "poiExport", paint: "sun" },
    { caption: "store", shot: of(film, 2), flight: 0, seconds: 6, time: [noon - 1, noon], chapter: 2, figure: "charge", paint: "battery" },
    { caption: "levels", shot: of(film, 2, 1), flight: 3.6, seconds: 7, time: [noon, noon], chapter: 2, figure: "soc", paint: "battery" },
    { caption: "lost", shot: of(film, 2, 2), flight: 0, seconds: 5, time: [noon, noon], chapter: 2, figure: "curtailed", paint: "lost" },
    { caption: "without", shot: of(film, 2, 2), flight: 0, holds: true, seconds: 5, time: [noon, noon], chapter: 2, figure: "cfCurtailed", paint: "lost", without: true },
    { caption: "dusk", shot: of(film, 4), flight: 0, seconds: 8, time: [night - 9, night], chapter: 3, figure: "price", paint: "night" },
    { caption: "night", shot: of(film, 3), flight: 0, seconds: 5.5, time: [night, night], chapter: 3, figure: "discharge", paint: "night" },
    { caption: "transformer", shot: of(film, 3, 1), flight: 3.4, seconds: 6.5, time: [night, night], chapter: 3, figure: "hvVoltage", paint: "night" },
    { caption: "line", shot: of(film, 3, 2), flight: 3.4, seconds: 7, time: [night, night], chapter: 3, figure: "export", paint: "night" },
    { caption: "money", shot: of(film, 5), flight: 0, seconds: 7, time: [close, close], chapter: 4, figure: "gain", paint: "bare" },
  ];
}

export const reelSeconds = (cues: readonly Cue[]): number => cues.reduce((sum, c) => sum + c.seconds, 0);

/** Where the clock of the run is `spent` seconds into a cue. */
export function cueStep(cue: Cue, spent: number): number {
  const [from, to] = cue.time;
  return from + (to - from) * Math.min(1, Math.max(0, spent / cue.seconds));
}
