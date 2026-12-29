import { describe, expect, it } from "vitest";
import { pageMessages } from "../i18n/pages";
import { dayKindLabel } from "./dayKind";

describe("dayKindLabel", () => {
  it("translates the three kinds of real day", () => {
    expect(["today", "observed", "scheduled"].map((k) => dayKindLabel(k, pageMessages.es))).toEqual([
      "hoy, en curso",
      "observado",
      "programado",
    ]);
    expect(["today", "observed", "scheduled"].map((k) => dayKindLabel(k, pageMessages.en))).toEqual([
      "today, in progress",
      "observed",
      "scheduled",
    ]);
  });

  it("labels stale past rows still marked today as partial instead of in progress", () => {
    expect(dayKindLabel("today", pageMessages.es, { dateLocal: "2026-12-13", latestDate: "2026-12-20" })).toBe(
      "parcial (sin cerrar)",
    );
    expect(dayKindLabel("today", pageMessages.en, { dateLocal: "2026-12-13", latestDate: "2026-12-20" })).toBe(
      "partial (unclosed)",
    );
    expect(dayKindLabel("today", pageMessages.es, { dateLocal: "2026-12-20", latestDate: "2026-12-20" })).toBe(
      "hoy, en curso",
    );
    expect(dayKindLabel("today", pageMessages.en, { dateLocal: "2026-12-20", latestDate: "2026-12-20" })).toBe(
      "today, in progress",
    );
  });

  it("never shows an unknown kind raw", () => {
    expect(dayKindLabel("toString", pageMessages.es)).toBe("—");
    expect(dayKindLabel("forecast", pageMessages.es)).toBe("—");
  });
});
