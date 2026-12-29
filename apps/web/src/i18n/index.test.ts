import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CANONICAL_PATHS } from "../siteConfig";
import en from "./en.json";
import es from "./es.json";
import { localeFromPath, messages, otherLocalePath, routeMeta } from "./index";
import { pageMessages } from "./pages";
import pagesEn from "./pages.en.json";
import pagesEs from "./pages.es.json";

describe("i18n", () => {
  it("has the same keys in ES and EN (texts are added in both at once)", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
    expect(Object.keys(pagesEn).sort()).toEqual(Object.keys(pagesEs).sort());
    for (const value of [...Object.values(pageMessages.es), ...Object.values(pageMessages.en)]) {
      expect(value.trim()).not.toBe("");
    }
  });

  it("keeps each text once, either with the entry or with the pages that come apart, and none unused", () => {
    expect(Object.keys(pagesEs).filter((key) => key in es)).toEqual([]);
    const src = fileURLToPath(new URL("..", import.meta.url));
    const code = readdirSync(src, { recursive: true, encoding: "utf8" })
      .filter((file) => /(?<!\.test)\.tsx?$/.test(file))
      .map((file) => readFileSync(join(src, file), "utf8"))
      .join("\n");
    const words = new Set(code.match(/\w+/g));
    expect(Object.keys(pageMessages.es).filter((key) => !words.has(key))).toEqual([]);
  });

  it("does not promise a finer resolution than the quarter-hourly run", () => {
    const all = [...Object.values(pageMessages.es), ...Object.values(pageMessages.en)].join("\n");
    expect(all).not.toMatch(/minuto a minuto|minute by minute/i);
  });

  it("says the ledger cycles are those of the optimum, not of the fixed rules", () => {
    expect(pageMessages.es.ledgerColCycles).toBe("Ciclos (óptimo, energía útil)");
    expect(pageMessages.en.ledgerColCycles).toBe("Cycles (optimum, usable energy)");
  });

  it("does not call the generation delivered, and says whose battery discharge the day total is", () => {
    // PV generation includes what goes into the battery, so it is not what the grid received.
    expect(pageMessages.es.crTodayPv).toBe("Solar producida");
    expect(pageMessages.en.crTodayPv).toBe("Solar generated");
    // The run's battery series is the optimum dispatch, not the strategy the table may highlight.
    expect(pageMessages.es.crTodayBessSub).toContain("(óptimo)");
    expect(pageMessages.en.crTodayBessSub).toContain("(optimum)");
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
      "degColSoh",
      "eventGflLabel",
      "eventGfmLabel",
      "hiwBoeBasisNominal",
      "hiwC3sAttribution",
      "hiwC3sDisclaimer",
      "hiwPvgisAttribution",
      "no",
      "plantName",
      "skillErrorWord",
      "speedFactor",
      "trendBessSoc",
      "trendPoiActual",
      "valueBess",
    ];
    const identical = (Object.keys(pageMessages.es) as Array<keyof typeof pageMessages.es>)
      .filter((k) => pageMessages.es[k] === pageMessages.en[k])
      .sort();
    expect(identical).toEqual(allowedIdentical);
    expect(pageMessages.en.hiwColVerified).toBe("Verified");
  });
});
