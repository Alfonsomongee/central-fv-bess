import { describe, expect, it } from "vitest";
import { CANONICAL_PATHS } from "../siteConfig";
import { localeFromPath, messages, otherLocalePath, routeMeta } from "./index";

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
    expect(messages.es.ledgerColCycles).toBe("Ciclos (óptimo, energía útil)");
    expect(messages.en.ledgerColCycles).toBe("Cycles (optimum, usable energy)");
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
    expect(otherLocalePath("/en//evil.com", "en")).toBe("/evil.com");
    expect(otherLocalePath("//evil.com", "es")).toBe("/en/evil.com");
  });

  it("provides unique route titles, non-empty descriptions and bidirectional hreflangs", () => {
    const titles = new Set<string>();
    for (const path of CANONICAL_PATHS) {
      const meta = routeMeta(path, "https://example.test");
      expect(meta.isKnown).toBe(true);
      expect(meta.title.trim()).not.toBe("");
      expect(meta.description.trim()).not.toBe("");
      titles.add(meta.title);
      expect(meta.canonicalUrl).not.toBeNull();
      expect(meta.alternates).not.toBeNull();
      expect(meta.ogLocale).toBe(meta.locale === "en" ? "en_GB" : "es_ES");
      expect(meta.ogLocaleAlternate).toBe(meta.locale === "en" ? "es_ES" : "en_GB");
    }
    expect(titles.size).toBe(CANONICAL_PATHS.length);

    const aliasMeta = routeMeta("/sala-de-control", "https://example.test");
    const canonMeta = routeMeta("/operacion", "https://example.test");
    expect(aliasMeta).toEqual(canonMeta);
    expect(aliasMeta.alternates).toEqual({
      es: "https://example.test/operacion",
      en: "https://example.test/en/operacion",
      "x-default": "https://example.test/operacion",
    });

    const missingEs = routeMeta("/no-existe", "https://example.test");
    const missingEn = routeMeta("/en/nope", "https://example.test");
    expect(missingEs.isKnown).toBe(false);
    expect(missingEs.canonicalUrl).toBeNull();
    expect(missingEs.alternates).toBeNull();
    expect(missingEs.title).toBe(messages.es.metaNotFoundTitle);
    expect(missingEn.title).toBe(messages.en.metaNotFoundTitle);
    expect(missingEn.ogLocale).toBe("en_GB");
  });

  it("keeps no unexpected identical strings between ES and EN (A-26)", () => {
    const allowedIdentical = [
      "crReactivePoi",
      "crVoltagePoi",
      "degColSoh",
      "eventGflLabel",
      "eventGfmLabel",
      "hiwBoeBasisNominal",
      "hiwC3sAttribution",
      "hiwC3sDisclaimer",
      "hiwPvgisAttribution",
      "no",
      "plantName",
      "plantNameShort",
      "skillErrorWord",
      "speedFactor",
      "trendBessSoc",
      "trendPoiActual",
      "valueBess",
    ];
    const identical = (Object.keys(messages.es) as Array<keyof typeof messages.es>)
      .filter((k) => messages.es[k] === messages.en[k])
      .sort();
    expect(identical).toEqual(allowedIdentical);
    expect(messages.en.hiwColVerified).toBe("Verified");
  });
});
