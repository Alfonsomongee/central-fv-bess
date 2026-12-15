import { describe, expect, it } from "vitest";
import { localeFromPath, messages, otherLocalePath } from "./index";

describe("i18n", () => {
  it("has the same keys in ES and EN (texts are added in both at once)", () => {
    expect(Object.keys(messages.en).sort()).toEqual(Object.keys(messages.es).sort());
    for (const value of [...Object.values(messages.es), ...Object.values(messages.en)]) {
      expect(value.trim()).not.toBe("");
    }
  });

  it("does not promise a finer resolution than the quarter-hourly run", () => {
    const all = [...Object.values(messages.es), ...Object.values(messages.en)].join("\n");
    expect(all).not.toMatch(/minuto a minuto|minute by minute/i);
  });

  it("says the ledger cycles are those of the optimum, not of the fixed rules", () => {
    expect(messages.es.ledgerColCycles).toBe("Ciclos (óptimo)");
    expect(messages.en.ledgerColCycles).toBe("Cycles (optimum)");
  });

  it("does not call the generation delivered, and says whose battery discharge the day total is", () => {
    // PV generation includes what goes into the battery, so it is not what the grid received.
    expect(messages.es.crTodayPv).toBe("Solar producida");
    expect(messages.en.crTodayPv).toBe("Solar generated");
    // The run's battery series is the optimum dispatch, not the strategy the table may highlight.
    expect(messages.es.crTodayBess).toBe("Descarga de la batería (óptimo)");
    expect(messages.en.crTodayBess).toBe("Battery discharge (optimum)");
  });

  it("takes the time step of the subtitle from the run, with no figure written in the text", () => {
    for (const text of [messages.es.crSubtitle, messages.en.crSubtitle]) {
      expect(text).toContain("{minutes}");
      expect(text).not.toMatch(/\d/);
    }
  });

  it("reads the locale from the /en prefix only", () => {
    expect(localeFromPath("/en")).toBe("en");
    expect(localeFromPath("/en/planta")).toBe("en");
    expect(localeFromPath("/planta")).toBe("es");
    expect(localeFromPath("/entrada")).toBe("es");
  });

  it("switches language keeping the page", () => {
    expect(otherLocalePath("/planta", "es")).toBe("/en/planta");
    expect(otherLocalePath("/en/planta", "en")).toBe("/planta");
    expect(otherLocalePath("/", "es")).toBe("/en");
    expect(otherLocalePath("/en", "en")).toBe("/");
  });
});
