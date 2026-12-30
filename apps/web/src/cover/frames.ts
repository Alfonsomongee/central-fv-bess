/**
 * Plays the pictures of the cover on a canvas. They arrive in files from coarse to fine: at any moment the two
 * nearest ones that are here are drawn, one fading into the other, so the day goes on whatever the connection.
 */
import { ASSET_WAIT_MS, fetchArrayBuffer } from "../data/http";
import { packFile, PACKS, type CoverFormat, type Series } from "./frameList";

const MEDIA = "/media/cover/";
/** Decoded pictures that are kept: those around the hour that is shown. */
const KEPT = 26;
/** Quarters ahead of the clock that are decoded before they are needed. */
const AHEAD = [1, 2.5];
/** Under this share a picture that fades is not worth drawing. */
const FAINT = 0.02;

type Entry = readonly [series: Series, quarter: number, bytes: number];

/** A file of pictures: the length of its index, the index and the pictures one after another. */
export function openPack(buffer: ArrayBuffer): { readonly series: Series; readonly quarter: number; readonly blob: Blob }[] {
  const size = new DataView(buffer).getUint32(0, true);
  const index = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size))) as Entry[];
  let from = 4 + size;
  return index.map(([series, quarter, bytes]) => {
    const blob = new Blob([new Uint8Array(buffer, from, bytes)], { type: "image/webp" });
    from += bytes;
    return { series, quarter, blob };
  });
}

/** The two quarters of a sorted list around a moment, and how far it is from the first to the second. */
export function around(quarters: readonly number[], at: number): { readonly before: number; readonly after: number; readonly share: number } | null {
  const [first] = quarters;
  if (first === undefined) return null;
  let before = first;
  for (const q of quarters) {
    if (q > at) return at <= before ? { before, after: before, share: 0 } : { before, after: q, share: (at - before) / (q - before) };
    before = q;
  }
  return { before, after: before, share: 0 };
}

export interface Shown {
  readonly at: number;
  /** How much of the battery storing, and of the battery selling, is over the plant without one: from 0 to 1. */
  readonly hold: number;
  readonly sell: number;
}

export class FrameReel {
  private readonly quarters: Record<Series, number[]> = { base: [], hold: [], sell: [] };
  private readonly blobs = new Map<string, Blob>();
  /** Null while it is being decoded. The last ones used are at the end. */
  private readonly bitmaps = new Map<string, ImageBitmap | null>();
  private readonly gone = new AbortController();
  /** Without fades the nearest picture stands alone. */
  private readonly calm: boolean;
  private readonly onPicture: () => void;

  constructor(calm: boolean, onPicture: () => void) {
    this.calm = calm;
    this.onPicture = onPicture;
  }

  /** Asks for the files one by one. One that fails leaves the gaps as they are. */
  async load(format: CoverFormat, packs = PACKS): Promise<void> {
    for (let i = 0; i < packs && !this.gone.signal.aborted; i++) {
      try {
        const buffer = await fetchArrayBuffer(MEDIA + packFile(format, i), { timeoutMs: ASSET_WAIT_MS, signal: this.gone.signal });
        for (const { series, quarter, blob } of openPack(buffer)) {
          this.blobs.set(`${series}-${String(quarter)}`, blob);
          this.quarters[series].push(quarter);
        }
        for (const list of Object.values(this.quarters)) list.sort((a, b) => a - b);
        this.onPicture();
      } catch {
        // The pictures of the other files are enough to go on.
      }
    }
  }

  close(): void {
    this.gone.abort();
    for (const b of this.bitmaps.values()) b?.close();
    this.bitmaps.clear();
    this.blobs.clear();
  }

  private bitmap(series: Series, quarter: number): ImageBitmap | null {
    const key = `${series}-${String(quarter)}`;
    const known = this.bitmaps.get(key);
    if (known !== undefined) {
      this.bitmaps.delete(key);
      this.bitmaps.set(key, known);
      return known;
    }
    const blob = this.blobs.get(key);
    if (!blob) return null;
    this.bitmaps.set(key, null);
    createImageBitmap(blob).then(
      (b) => {
        if (this.gone.signal.aborted) {
          b.close();
          return;
        }
        this.bitmaps.set(key, b);
        for (const [old, picture] of this.bitmaps) {
          if (this.bitmaps.size <= KEPT) break;
          picture?.close();
          this.bitmaps.delete(old);
        }
        this.onPicture();
      },
      () => undefined,
    );
    return null;
  }

  /** Draws a series over what there is. False if none of its two pictures is ready. */
  private paint(ctx: CanvasRenderingContext2D, series: Series, at: number, alpha: number): boolean {
    const pair = around(this.quarters[series], at);
    if (!pair) return false;
    const share = this.calm ? 0 : pair.share;
    const nearest = this.calm && pair.share > 0.5 ? pair.after : pair.before;
    const under = this.bitmap(series, nearest);
    const over = share > FAINT ? this.bitmap(series, pair.after) : null;
    const { width, height } = ctx.canvas;
    // The pictures are smaller than the canvas on a dense screen: they are enlarged once, and as well as the browser can.
    ctx.imageSmoothingQuality = "high";
    const put = (picture: ImageBitmap, opacity: number): void => {
      // Covers the canvas, as `object-fit: cover` does with the first picture.
      const k = Math.max(width / picture.width, height / picture.height);
      const [w, h] = [picture.width * k, picture.height * k];
      ctx.globalAlpha = opacity;
      ctx.drawImage(picture, (width - w) / 2, (height - h) / 2, w, h);
    };
    if (under) put(under, alpha);
    if (over) put(over, under ? alpha * share : alpha);
    ctx.globalAlpha = 1;
    return under !== null || over !== null;
  }

  /** Draws the plant of a moment. While its pictures are not ready, the canvas stays as it was. */
  draw(ctx: CanvasRenderingContext2D, { at, hold, sell }: Shown): boolean {
    const drawn = this.paint(ctx, "base", at, 1);
    if (drawn && hold > FAINT) this.paint(ctx, "hold", at, hold);
    if (drawn && sell > FAINT) this.paint(ctx, "sell", at, sell);
    for (const series of ["base", "hold", "sell"] as const) {
      for (const ahead of AHEAD) {
        const next = around(this.quarters[series], at + ahead);
        if (next) this.bitmap(series, next.after);
      }
    }
    return drawn;
  }
}
