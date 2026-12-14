import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "../i18n";
import { dayKindLabel } from "./dayKind";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("dayKindLabel", () => {
  it("translates the three kinds of real day", () => {
    expect(["today", "observed", "scheduled"].map((k) => dayKindLabel(k, messages.es))).toEqual([
      "hoy, en curso",
      "observado",
      "programado",
    ]);
    expect(["today", "observed", "scheduled"].map((k) => dayKindLabel(k, messages.en))).toEqual([
      "today, in progress",
      "observed",
      "scheduled",
    ]);
  });

  it("never shows an unknown kind raw", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(dayKindLabel("toString", messages.es)).toBe("—");
    expect(dayKindLabel("forecast", messages.es)).toBe("—");
    expect(warn).toHaveBeenCalled();
  });
});
