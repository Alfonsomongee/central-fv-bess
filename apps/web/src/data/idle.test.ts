import { afterEach, describe, expect, it, vi } from "vitest";
import { whenIdle } from "./idle";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("whenIdle", () => {
  it("waits for the browser to be idle and can be cancelled", () => {
    const queue = new Map<number, () => void>();
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("requestIdleCallback", (task: () => void) => {
      queue.set(queue.size + 1, task);
      return queue.size;
    });
    vi.stubGlobal("cancelIdleCallback", (id: number) => queue.delete(id));
    const task = vi.fn();
    whenIdle(task);
    expect(task).not.toHaveBeenCalled();
    queue.get(1)?.();
    expect(task).toHaveBeenCalledOnce();
    whenIdle(task)();
    expect([...queue.keys()]).toEqual([1]);
  });

  it("uses a timer in the browsers without requestIdleCallback", () => {
    vi.useFakeTimers();
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("requestIdleCallback", undefined);
    const task = vi.fn();
    whenIdle(task)();
    whenIdle(task);
    expect(task).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(task).toHaveBeenCalledOnce();
  });

  it("does nothing when the reader asks to save data", () => {
    vi.useFakeTimers();
    vi.stubGlobal("navigator", { connection: { saveData: true } });
    vi.stubGlobal("requestIdleCallback", undefined);
    const task = vi.fn();
    whenIdle(task);
    vi.runAllTimers();
    expect(task).not.toHaveBeenCalled();
  });
});
