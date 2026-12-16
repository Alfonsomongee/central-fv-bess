/** Keyboard reading of a chart: which data index the arrow keys move the cursor to. */

/** Days a Page Up / Page Down jump moves the cursor (about a month of daily points). */
export const PAGE_STEP = 30;

/**
 * Next cursor index for a key, or `undefined` if the key does not move the cursor.
 * With no cursor yet, any movement starts at the last point (the most recent day).
 */
export function nextCursorIndex(current: number | null, length: number, key: string): number | undefined {
  if (length <= 0) return undefined;
  const last = length - 1;
  const from = current ?? last;
  const clamp = (i: number) => Math.min(last, Math.max(0, i));
  switch (key) {
    case "ArrowLeft":
      return current === null ? last : clamp(from - 1);
    case "ArrowRight":
      return current === null ? last : clamp(from + 1);
    case "PageUp":
      return clamp(from - PAGE_STEP);
    case "PageDown":
      return clamp(from + PAGE_STEP);
    case "Home":
      return 0;
    case "End":
      return last;
    default:
      return undefined;
  }
}

/** Whether an x range covers the whole series, so the view is not zoomed (half a step of slack). */
export function coversAll(min: number, max: number, xs: readonly number[]): boolean {
  const first = xs[0];
  const last = xs[xs.length - 1];
  if (first === undefined || last === undefined) return true;
  const slack = xs.length > 1 ? (last - first) / (xs.length - 1) / 2 : 0;
  return min <= first + slack && max >= last - slack;
}
