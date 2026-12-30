/**
 * The pictures of the cover (ADR 0049): which ones there are, in what shape and in which file each one travels.
 * `scripts/render-video.mjs --only=cover` takes them from the scene of the web and the cover plays them, so both
 * read this list; it imports nothing.
 */

export type CoverFormat = "tall" | "wide";
export const COVER_FORMATS: readonly CoverFormat[] = ["tall", "wide"];

/** Size in CSS pixels at which each format is taken, and the pixels of its frames and of its first picture. */
export const FORMAT_SIZE: Readonly<Record<CoverFormat, { readonly width: number; readonly height: number; readonly frameScale: number; readonly firstScale: number }>> = {
  tall: { width: 390, height: 440, frameScale: 2, firstScale: 3 },
  wide: { width: 1440, height: 640, frameScale: 1, firstScale: 4 / 3 },
};
export const pictureAspect = (format: CoverFormat): number => FORMAT_SIZE[format].width / FORMAT_SIZE[format].height;

/** Windows that get the wide pictures; the rest get the tall ones. */
export const WIDE_QUERY = "(min-aspect-ratio: 1/1), (min-width: 700px)";

/** The plant without a battery, its battery storing, and its battery on the quarter in which it begins to sell. */
export type Series = "base" | "hold" | "sell";

const every = (from: number, to: number, by: number): number[] => Array.from({ length: Math.floor((to - from) / by) + 1 }, (_, i) => from + i * by);

/** Quarters from the afternoon on: by the half hour, and each one at dusk, when a mix of two is no longer any hour. */
const EVENING = [...every(74, 84, 2), ...every(85, 88, 1), ...every(90, 94, 2), 95];

/** Quarters of the day of each series. While the sun is high one an hour is enough: the ones between are mixed. */
export const SERIES: Readonly<Record<Series, readonly number[]>> = {
  base: [...every(48, 72, 4), ...EVENING],
  hold: every(48, 64, 4),
  sell: [50, ...every(56, 72, 4), ...EVENING],
};

/** From coarse to fine: with the first file the whole day can already be played, and each one halves the gaps. */
export const PACKS = 3;

export function packOf(index: number, length: number): number {
  if (index % 4 === 0 || index === length - 1) return 0;
  return index % 2 === 0 ? 1 : 2;
}

export interface Frame {
  readonly series: Series;
  readonly quarter: number;
}

export function framesOf(pack: number): readonly Frame[] {
  return (Object.keys(SERIES) as Series[]).flatMap((series) => SERIES[series].flatMap((quarter, i, all) => (packOf(i, all.length) === pack ? [{ series, quarter }] : [])));
}

export const packFile = (format: CoverFormat, pack: number): string => `${format}-${String(pack)}.bin`;
export const firstFile = (format: CoverFormat): string => `${format}.webp`;
