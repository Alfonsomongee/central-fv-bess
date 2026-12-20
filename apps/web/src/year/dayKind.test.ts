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

  it("labels stale past rows still marked today as partial instead of in progress", () => {
    expect(dayKindLabel("today", messages.es, { dateLocal: "2026-12-13", latestDate: "2026-12-20" })).toBe(
      "parcial (sin cerrar)",
    );
    expect(dayKindLabel("today", messages.en, { dateLocal: "2026-12-13", latestDate: "2026-12-20" })).toBe(
      "partial (unclosed)",
    );
    expect(dayKindLabel("today", messages.es, { dateLocal: "2026-12-20", latestDate: "2026-12-20" })).toBe(
      "hoy, en curso",
    );
    expect(dayKindLabel("today", messages.en, { dateLocal: "2026-12-20", latestDate: "2026-12-20" })).toBe(
      "today, in progress",
    );
  });

  it("never shows an unknown kind raw", () => {
    expect(dayKindLabel("toString", messages.es)).toBe("—");
    expect(dayKindLabel("forecast", messages.es)).toBe("—");
  });
});
