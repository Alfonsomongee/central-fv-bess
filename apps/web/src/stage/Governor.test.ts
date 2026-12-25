import { describe, expect, it } from "vitest";
import { Governor } from "./Governor";

const feed = (g: Governor, ms: number, n: number): void => {
  for (let i = 0; i < n; i++) g.frame(ms);
};

describe("Governor", () => {
  it("keeps the whole resolution while frames arrive on time", () => {
    const g = new Governor({ budgetMs: 16.7, least: 0.5 });
    feed(g, 16.7, 200);
    expect(g.scale).toBe(1);
  });

  it("drops the resolution when frames are late, never under its floor", () => {
    const g = new Governor({ budgetMs: 16.7, least: 0.5 });
    feed(g, 33, 14);
    expect(g.scale).toBeLessThan(0.8);
    // A picture so dear that even its floor is late, though each cut helps.
    for (let i = 0; i < 400; i++) g.frame(120 * g.scale ** 2);
    expect(g.scale).toBe(0.5);
  });

  it("keeps every pixel when the browser itself halves the frames", () => {
    const g = new Governor({ budgetMs: 16.7, least: 0.5 });
    feed(g, 33.3, 28);
    expect(g.scale).toBe(1);
    feed(g, 33.3, 600);
    expect(g.scale).toBe(1);
  });

  it("does not go straight back to a resolution that was too much", () => {
    const g = new Governor({ budgetMs: 16.7, least: 0.5 });
    feed(g, 33, 14);
    const dropped = g.scale;
    feed(g, 16.7, 300);
    expect(g.scale).toBeLessThan(1);
    expect(g.scale).toBeGreaterThanOrEqual(dropped);
    feed(g, 16.7, 1200);
    expect(g.scale).toBe(1);
  });

  it("says when the scene asks for too much, and not for a browser that saves battery", () => {
    const slow = new Governor({ budgetMs: 16.7, least: 0.5 });
    for (let i = 0; i < 400; i++) slow.frame(120 * slow.scale ** 2);
    expect(slow.heavy).toBe(true);
    slow.retry({ budgetMs: 22, least: 0.5 });
    expect(slow.heavy).toBe(false);
    const saver = new Governor({ budgetMs: 16.7, least: 0.5 });
    feed(saver, 33.3, 600);
    expect(saver.heavy).toBe(false);
    const busy = new Governor({ budgetMs: 16.7, least: 0.5 });
    feed(busy, 60, 600);
    expect(busy.heavy).toBe(true);
  });

  it("does not take a pause of the page for a slow frame", () => {
    const g = new Governor({ budgetMs: 16.7, least: 0.5 });
    feed(g, 4000, 50);
    expect(g.scale).toBe(1);
  });

  it("keeps every pixel on the screens whose refresh does not fit the budget", () => {
    // Hertz of the screen and refreshes that each frame takes.
    for (const [hz, each] of [[60, 1], [75, 1], [90, 1], [90, 2], [100, 1], [100, 2], [120, 2], [144, 2], [165, 2], [240, 3]] as const) {
      const g = new Governor({ budgetMs: 1000 / 60, least: 0.55 });
      for (let i = 0; i < 300; i++) {
        for (let r = 0; r < each; r++) g.refresh(1000 / hz);
        g.frame((1000 / hz) * each);
      }
      expect(g.scale, `${String(hz)} Hz`).toBe(1);
    }
  });

  it("still gives pixels up when a fast screen gets half the frames that it should", () => {
    const g = new Governor({ budgetMs: 1000 / 60, least: 0.55 });
    for (let i = 0; i < 14; i++) {
      for (let r = 0; r < 4; r++) g.refresh(1000 / 120);
      g.frame(1000 / 30);
    }
    expect(g.scale).toBeLessThan(0.85);
  });

  it("sees the frames that miss their refresh now and then, but not a single stumble", () => {
    const uneven = new Governor({ budgetMs: 1000 / 60, least: 0.55 });
    for (let i = 0; i < 60; i += 1) uneven.frame(i % 4 === 0 ? 1000 / 30 : 1000 / 60);
    expect(uneven.scale).toBeLessThan(1);
    const stumble = new Governor({ budgetMs: 1000 / 60, least: 0.55 });
    for (let i = 0; i < 56; i += 1) stumble.frame(i % 14 === 5 ? 110 : 1000 / 60);
    expect(stumble.scale).toBe(1);
  });
});
