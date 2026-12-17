import { describe, expect, it } from "vitest";
import { messages } from "../i18n";
import { dayKindLabel } from "./dayKind";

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
    expect(dayKindLabel("toString", messages.es)).toBe("—");
    expect(dayKindLabel("forecast", messages.es)).toBe("—");
  });
});
