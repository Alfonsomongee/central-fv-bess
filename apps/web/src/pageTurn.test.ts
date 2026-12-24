import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { turnPages } from "./pageTurn";

const keys: Readonly<Record<string, string>> = { "/": "plant", "/planta": "plant", "/historico": "year" };
const keyOf = (path: string): string | null => keys[path] ?? null;

function site({ still = false, api = true } = {}) {
  const location = { pathname: "/planta", href: "https://x.test/planta" };
  const start = vi.fn((update: () => void) => {
    update();
  });
  vi.stubGlobal("window", { location, matchMedia: () => ({ matches: still }) });
  vi.stubGlobal("document", api ? { startViewTransition: start } : {});
  return { location, start };
}

describe("going from one page to another", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("goes at once inside a page, with reduced motion and without the API", () => {
    for (const [to, options] of [["/?cine=1", {}], ["/historico", { still: true }], ["/historico", { api: false }], ["/nowhere", {}]] as const) {
      const { start } = site(options);
      const navigate = vi.fn();
      turnPages(keyOf, () => Promise.resolve())(navigate, to);
      expect(navigate).toHaveBeenCalledExactlyOnceWith(to, undefined);
      expect(start).not.toHaveBeenCalled();
    }
  });

  it("waits for the code of the other page and then turns", async () => {
    const { start } = site();
    const navigate = vi.fn();
    turnPages(keyOf, () => Promise.resolve())(navigate, "/historico?dia=1");
    expect(navigate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(0);
    expect(start).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledOnce();
  });

  it("goes without turning when the code is late or fails", async () => {
    for (const load of [() => new Promise(() => undefined), () => Promise.reject(new Error("offline"))]) {
      const { start } = site();
      const navigate = vi.fn();
      turnPages(keyOf, load)(navigate, "/historico");
      await vi.advanceTimersByTimeAsync(1000);
      expect(navigate).toHaveBeenCalledOnce();
      expect(start).not.toHaveBeenCalled();
    }
  });

  it("forgets a click when somebody has gone elsewhere meanwhile", async () => {
    const { location } = site();
    const navigate = vi.fn();
    turnPages(keyOf, () => Promise.resolve())(navigate, "/historico");
    location.href = "https://x.test/";
    await vi.advanceTimersByTimeAsync(1000);
    expect(navigate).not.toHaveBeenCalled();
  });
});
