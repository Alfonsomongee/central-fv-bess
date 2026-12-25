import type { Page } from "@playwright/test";

const UNMASKED_RENDERER = 0x9246;

/** Gives the browser the graphics card of `name`, as far as the page can ask: the real one still draws. */
export async function graphicsCard(page: Page, name: string): Promise<void> {
  await page.addInitScript(
    ({ name: card, key }) => {
      const ask = Reflect.get(WebGL2RenderingContext.prototype, "getParameter") as (name: GLenum) => unknown;
      WebGL2RenderingContext.prototype.getParameter = function (this: WebGL2RenderingContext, asked: GLenum): unknown {
        return asked === key ? card : ask.call(this, asked);
      };
    },
    { name, key: UNMASKED_RENDERER },
  );
}

/**
 * A computer without a graphics card, which is given the recorded picture and no scene. CI is one; with this
 * the tests of texts, data and keyboard see the same page on any machine, with its addresses untouched.
 */
export const withoutScene = (page: Page): Promise<void> => graphicsCard(page, "SwiftShader");

/** A browser that has no WebGPU, like most phones: the stage falls back to WebGL 2. */
export async function withoutWebGPU(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "gpu", { get: () => undefined, configurable: true });
  });
}

/** A browser that can draw nothing in three dimensions. */
export async function withoutAnyGraphics(page: Page): Promise<void> {
  await withoutWebGPU(page);
  await page.addInitScript(() => {
    const original = Reflect.get(HTMLCanvasElement.prototype, "getContext") as (...args: unknown[]) => unknown;
    Reflect.set(HTMLCanvasElement.prototype, "getContext", function (this: HTMLCanvasElement, ...args: unknown[]) {
      return args[0] === "2d" ? original.apply(this, args) : null;
    });
  });
}

/** A phone with little memory, whichever machine runs the test: it starts at the last level, and may leave it. */
export async function smallPhone(page: Page): Promise<void> {
  await page.setViewportSize({ width: 390, height: 844 });
  await withoutWebGPU(page);
  await graphicsCard(page, "Adreno");
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "deviceMemory", { value: 2 });
  });
}

/** Counts what the page sends to WebGL 2 from its first line on. */
export async function countDraws(page: Page): Promise<() => Promise<number>> {
  await page.addInitScript(() => {
    const w = Object.assign(window, { draws: 0 });
    const proto = WebGL2RenderingContext.prototype;
    for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced", "clear", "clearBufferfv"]) {
      const original = Reflect.get(proto, name) as (...args: unknown[]) => unknown;
      Reflect.set(proto, name, function (this: unknown, ...args: unknown[]) {
        w.draws += 1;
        return original.apply(this, args);
      });
    }
  });
  return () => page.evaluate(() => (window as unknown as { draws: number }).draws);
}

/** Takes the graphics device away from the scene, as a driver that restarts does. */
export async function loseDevice(page: Page): Promise<void> {
  await page.locator(".scene canvas").evaluate((canvas: HTMLCanvasElement) => {
    canvas.dataset.lost = "true";
    const gl = canvas.getContext("webgl2");
    const extension = gl?.getExtension("WEBGL_lose_context");
    if (!extension) throw new Error("the scene is not drawn with WebGL 2");
    extension.loseContext();
  });
}
