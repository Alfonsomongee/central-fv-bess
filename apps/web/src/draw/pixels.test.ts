import { afterEach, describe, expect, it, vi } from "vitest";
import { crispStroke, sizeCanvas, watchDensity } from "./pixels";

interface Query {
  readonly media: string;
  listener: (() => void) | null;
}

/** A window whose density can be changed by hand, with the queries it was asked for. */
function fakeWindow(ratio: number) {
  const queries: Query[] = [];
  const window = {
    devicePixelRatio: ratio,
    matchMedia: (media: string) => {
      const query: Query = { media, listener: null };
      queries.push(query);
      return {
        addEventListener: (_: string, l: () => void) => {
          query.listener = l;
        },
        removeEventListener: (_: string, l: () => void) => {
          if (query.listener === l) query.listener = null;
        },
      };
    },
  };
  vi.stubGlobal("window", window);
  const change = (to: number): void => {
    window.devicePixelRatio = to;
    const armed = queries.at(-1);
    armed?.listener?.();
  };
  return { queries, change };
}

let observed: ((entry: unknown) => void) | null = null;
let observations = 0;

class FakeObserver {
  constructor(callback: (entries: unknown[]) => void) {
    observed = (entry) => {
      callback([entry]);
    };
  }
  observe(): void {
    observations++;
  }
  unobserve(): void {}
  disconnect(): void {
    observed = null;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  observed = null;
  observations = 0;
});

describe("watchDensity", () => {
  it("tells of each change of density and listens to the new one", () => {
    const { queries, change } = fakeWindow(1);
    const onChange = vi.fn();
    watchDensity(onChange);
    expect(queries[0]?.media).toContain("0.999dppx");
    change(2);
    change(1.5);
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(queries.at(-1)?.media).toContain("1.499dppx");
  });

  it("stops listening when asked", () => {
    const { queries, change } = fakeWindow(1);
    const onChange = vi.fn();
    watchDensity(onChange)();
    expect(queries.at(-1)?.listener).toBeNull();
    change(2);
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("sizeCanvas", () => {
  const canvas = () => ({ width: 300, height: 150 }) as HTMLCanvasElement;
  const entry = (width: number, height: number, device?: readonly [number, number]) => ({
    contentRect: { width, height },
    ...(device ? { devicePixelContentBoxSize: [{ inlineSize: device[0], blockSize: device[1] }] } : {}),
  });

  it("takes the device pixels of the box when they agree with its size", () => {
    fakeWindow(1.25);
    vi.stubGlobal("ResizeObserver", FakeObserver);
    const el = canvas();
    const draw = vi.fn();
    sizeCanvas(el, draw);
    observed?.(entry(333.5, 101, [417, 126]));
    expect([el.width, el.height]).toEqual([417, 126]);
    observed?.(entry(333.5, 101, [417, 126]));
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it("draws the first time even if the buffer already has the size of the box", () => {
    fakeWindow(1);
    vi.stubGlobal("ResizeObserver", FakeObserver);
    const draw = vi.fn();
    sizeCanvas(canvas(), draw);
    observed?.(entry(300, 150));
    observed?.(entry(300, 150));
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it("works the size out from the density when the box is told in CSS pixels, as an emulated one is", () => {
    fakeWindow(2);
    vi.stubGlobal("ResizeObserver", FakeObserver);
    const el = canvas();
    sizeCanvas(el, () => undefined);
    observed?.(entry(333, 101, [333, 101]));
    expect([el.width, el.height]).toEqual([666, 202]);
    observed?.(entry(333.4, 101));
    expect([el.width, el.height]).toEqual([667, 202]);
  });

  it("asks for the box again when the density changes, and lets go of everything at the end", () => {
    const { change } = fakeWindow(1);
    vi.stubGlobal("ResizeObserver", FakeObserver);
    const stop = sizeCanvas(canvas(), () => undefined);
    change(2);
    expect(observations).toBe(2);
    stop();
    expect(observed).toBeNull();
  });
});

describe("crispStroke", () => {
  const context = () => {
    const ctx = { lineWidth: 0, dash: [] as number[], setLineDash: (d: number[]) => (ctx.dash = d) };
    return ctx;
  };

  it("puts an odd width on the middle of a pixel and an even one on an edge", () => {
    const one = context();
    expect(crispStroke(one as unknown as CanvasRenderingContext2D, 1, 1)(10)).toBe(10.5);
    expect(one.lineWidth).toBe(1);
    const two = context();
    expect(crispStroke(two as unknown as CanvasRenderingContext2D, 1, 2)(10.3)).toBe(10);
    expect(two.lineWidth).toBe(2);
  });

  it("never goes under a device pixel and scales the dashes with the density", () => {
    const ctx = context();
    crispStroke(ctx as unknown as CanvasRenderingContext2D, 1, 0.5);
    expect(ctx.lineWidth).toBe(1);
    crispStroke(ctx as unknown as CanvasRenderingContext2D, 1.5, 2, [4, 4]);
    expect(ctx.lineWidth).toBe(3);
    expect(ctx.dash).toEqual([8, 8]);
  });
});
