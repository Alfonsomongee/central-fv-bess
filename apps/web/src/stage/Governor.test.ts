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

  it("does not take a pause of the page for a slow frame", () => {
    const g = new Governor({ budgetMs: 16.7, least: 0.5 });
    feed(g, 4000, 50);
    expect(g.scale).toBe(1);
  });
});
