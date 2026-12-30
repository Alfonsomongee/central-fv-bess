/** What a drawing needs to fall on whole device pixels, whatever the density of the screen. */

/** Device pixels that the box told by the browser may differ from its CSS size times the density. */
const TOLERANCE_PX = 1.5;

/** Calls `onChange` each time the density of the window changes: a move to another screen, a zoom. Returns the stop. */
export function watchDensity(onChange: () => void): () => void {
  let query: MediaQueryList;
  const listen = (): void => {
    const ratio = window.devicePixelRatio;
    query = window.matchMedia(`(min-resolution: ${String(ratio - 0.001)}dppx) and (max-resolution: ${String(ratio + 0.001)}dppx)`);
    query.addEventListener("change", changed, { once: true });
  };
  const changed = (): void => {
    listen();
    onChange();
  };
  listen();
  return () => {
    query.removeEventListener("change", changed);
  };
}

/**
 * Keeps the buffer of a canvas at the device pixels of its box, so that nothing stretches it, and calls `draw`
 * in the same frame each time the buffer changes, which empties it. Returns the stop.
 */
export function sizeCanvas(canvas: HTMLCanvasElement, draw: () => void): () => void {
  const side = (css: number, told: number | undefined): number => {
    const worked = css * window.devicePixelRatio;
    // Some browsers cannot tell the box in device pixels, and an emulated screen tells it in CSS pixels.
    return told !== undefined && Math.abs(told - worked) < TOLERANCE_PX ? told : Math.round(worked);
  };
  let drawn = false;
  const observer = new ResizeObserver((entries) => {
    const entry = entries.at(-1);
    if (!entry) return;
    // Not every browser gives it, whatever the types say.
    const box = (entry.devicePixelContentBoxSize as readonly ResizeObserverSize[] | undefined)?.[0];
    const width = side(entry.contentRect.width, box?.inlineSize);
    const height = side(entry.contentRect.height, box?.blockSize);
    // The first time always draws: what is to be drawn may be new even if the box is not.
    if (width === 0 || height === 0 || (drawn && canvas.width === width && canvas.height === height)) return;
    drawn = true;
    canvas.width = width;
    canvas.height = height;
    draw();
  });
  const observe = (): void => {
    try {
      observer.observe(canvas, { box: "device-pixel-content-box" });
    } catch {
      observer.observe(canvas);
    }
  };
  observe();
  const unwatch = watchDensity(() => {
    observer.unobserve(canvas);
    observe();
  });
  return () => {
    observer.disconnect();
    unwatch();
  };
}

/** `cssWidth` on whole device pixels, in CSS pixels, so that a line measures the same wherever it falls. */
export function snapWidth(cssWidth: number, ratio: number): number {
  return Math.max(1, Math.round(cssWidth * ratio)) / ratio;
}

/**
 * Readies an upright or level line of `cssWidth` on whole device pixels, with its dashes following the density,
 * and returns where to put its middle: on a pixel if its width is odd, on an edge between two if it is even.
 */
export function crispStroke(ctx: CanvasRenderingContext2D, cssWidth: number, ratio: number, dash: readonly number[] = []): (at: number) => number {
  const width = Math.round(snapWidth(cssWidth, ratio) * ratio);
  ctx.lineWidth = width;
  ctx.setLineDash(dash.map((d) => d * ratio));
  const half = (width % 2) / 2;
  return (at) => Math.round(at - half) + half;
}
