import { describe, expect, it } from "vitest";
import { advance, atRest, interrupt, lift, press, tap, TAP_MS, type Hold } from "./gesture";

const DAY = { start: 48, end: 96 };
const run = (hold: Hold, seconds: number, calm = false): Hold => {
  let h = hold;
  for (let s = 0; s < seconds; s += 0.016) h = advance(h, DAY, 0.016, calm);
  return h;
};
const storing = (): Hold => press(atRest(DAY), DAY, 1000);

describe("the gesture of the cover", () => {
  it("does nothing until it is pressed", () => {
    expect(run(atRest(DAY), 5)).toEqual(atRest(DAY));
  });

  it("stores while it is held and sells from the next quarter when it is let go", () => {
    const held = run(storing(), 3);
    expect(held.phase).toBe("storing");
    expect(held.at).toBeGreaterThan(60);
    const sold = lift(held, DAY, 4000);
    expect(sold.phase).toBe("selling");
    expect(sold.release).toBe(Math.ceil(held.at));
    const closed = run(sold, 6);
    expect(closed).toMatchObject({ phase: "closed", at: 96, release: sold.release, tries: [sold.release] });
  });

  it("never sells after a short tap: the day goes on until the next one", () => {
    const tapped = lift(storing(), DAY, 1000 + TAP_MS - 1);
    expect(tapped).toMatchObject({ phase: "storing", latched: true, release: null });
    const later = run(tapped, 2);
    expect(later.phase).toBe("storing");
    const second = press(later, DAY, 9000);
    expect(second.phase).toBe("selling");
    // The finger of that second tap goes up while it already sells.
    expect(lift(second, DAY, 9050)).toBe(second);
  });

  it("takes a double tap for one, and a tap that turns into a press for a press", () => {
    const tapped = lift(storing(), DAY, 1080);
    const again = press(run(tapped, 0.15), DAY, 1230);
    expect(again).toMatchObject({ phase: "storing", release: null });
    expect(lift(again, DAY, 1310)).toMatchObject({ phase: "storing", latched: true, release: null });
    expect(lift(run(again, 2), DAY, 3230).phase).toBe("selling");
  });

  it("can be played with taps alone, without a pointer", () => {
    const first = tap(atRest(DAY), DAY, 0);
    expect(first).toMatchObject({ phase: "storing", latched: true });
    expect(tap(run(first, 2), DAY, 3000).phase).toBe("selling");
  });

  it("waits where it was, without selling, when the system interrupts it", () => {
    const held = run(storing(), 2);
    const paused = interrupt(held);
    expect(paused).toMatchObject({ phase: "paused", at: held.at, release: null });
    expect(run(paused, 5)).toEqual(paused);
    expect(lift(paused, DAY, 9000)).toBe(paused);
    expect(press(paused, DAY, 9000)).toMatchObject({ phase: "storing", at: held.at });
    const selling = lift(held, DAY, 9000);
    expect(interrupt(selling)).toBe(selling);
  });

  it("closes the day full if nobody lets go, and lifting afterwards changes nothing", () => {
    const closed = run(storing(), 12);
    expect(closed).toMatchObject({ phase: "closed", release: 96, at: 96 });
    expect(lift(closed, DAY, 20000)).toBe(closed);
  });

  it("starts again at noon after a closed day and remembers each hour once", () => {
    const once = run(lift(run(storing(), 3), DAY, 9000), 8);
    const again = press(once, DAY, 20000);
    expect(again).toMatchObject({ phase: "storing", at: 48, release: null, tries: once.tries });
    const same = run(lift({ ...again, at: (once.release ?? 0) - 0.5 }, DAY, 30000), 8);
    expect(same.tries).toEqual(once.tries);
  });

  it("goes straight to the end of the day with reduced motion", () => {
    const sold = lift(run(storing(), 3), DAY, 9000);
    expect(advance(sold, DAY, 0.016, true).phase).toBe("closed");
  });
});
