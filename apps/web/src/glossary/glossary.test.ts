import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseEquipment } from "../data/equipment";
import { chapterTexts } from "../story/story";
import { annotateGlossary, GLOSSARY_TERMS } from "./glossary";

const pub = new URL("../../public/", import.meta.url);
const catalogue = parseEquipment(JSON.parse(await readFile(new URL("equipment/equipment.json", pub), "utf8")) as unknown);

describe("inline technical glossary (PRODUCT §5)", () => {
  it("defines every term in both ES and EN with concise single-line definitions", () => {
    expect(GLOSSARY_TERMS.length).toBeGreaterThanOrEqual(15);
    const ids = new Set<string>();
    for (const term of GLOSSARY_TERMS) {
      expect(ids.has(term.id), `duplicate id ${term.id}`).toBe(false);
      ids.add(term.id);
      for (const locale of ["es", "en"] as const) {
        expect(term[locale].matches.length, `${term.id}.${locale}`).toBeGreaterThanOrEqual(1);
        expect(term[locale].def.trim()).not.toBe("");
        expect(term[locale].def).not.toContain("\n");
      }
    }
  });

  it("underlines each term only on its first appearance within a scope", () => {
    const seen = new Set<string>();
    const first = annotateGlossary("Los seguidores giran. Otros seguidores esperan.", "es", seen);
    const termHits = first.filter((s) => s.kind === "term");
    expect(termHits).toHaveLength(1);
    expect(termHits[0]?.kind === "term" && termHits[0].id).toBe("tracker");

    // Reusing the same seen set skips already-explained terms in following runs.
    const second = annotateGlossary("Los seguidores siguen girando.", "es", seen);
    expect(second.filter((s) => s.kind === "term")).toHaveLength(0);
  });

  it("prefers longer multi-word phrases and respects case for short acronyms", () => {
    const seen = new Set<string>();
    const segs = annotateGlossary("Un campo de seguidores solares.", "es", seen);
    const hit = segs.find((s) => s.kind === "term");
    expect(hit?.kind === "term" && hit.text).toBe("seguidores solares");

    const acLower = annotateGlossary("The ac word should not match, only AC power.", "en", new Set<string>());
    const acHits = acLower.filter((s) => s.kind === "term");
    expect(acHits).toHaveLength(1);
    expect(acHits[0]?.kind === "term" && acHits[0].text).toBe("AC");
  });

  it("matches real technical terms in story chapters and equipment roles in both languages", () => {
    for (const locale of ["es", "en"] as const) {
      let chapterMatches = 0;
      for (const ch of chapterTexts[locale]) {
        const segs = annotateGlossary(ch.body, locale, new Set<string>());
        chapterMatches += segs.filter((s) => s.kind === "term").length;
      }
      expect(chapterMatches, `chapter matches in ${locale}`).toBeGreaterThanOrEqual(6);

      let equipmentMatches = 0;
      for (const eq of catalogue.byId.values()) {
        const segs = annotateGlossary(eq.role[locale], locale, new Set<string>());
        equipmentMatches += segs.filter((s) => s.kind === "term").length;
      }
      expect(equipmentMatches, `equipment role matches in ${locale}`).toBeGreaterThanOrEqual(10);
    }
  });
});
