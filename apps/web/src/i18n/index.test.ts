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
