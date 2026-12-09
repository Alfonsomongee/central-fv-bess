/**
 * Inline technical glossary (PRODUCT §5): underlines technical terms on their first
 * appearance in prose so readers can tap/focus for a one-line definition, with no
 * separate glossary button.
 */
import type { Locale } from "@vega/units";
import rawTerms from "./terms.json";

export interface GlossaryLocaleEntry {
  readonly matches: readonly string[];
  readonly def: string;
}

export interface GlossaryEntry {
  readonly id: string;
  readonly es: GlossaryLocaleEntry;
  readonly en: GlossaryLocaleEntry;
}

export const GLOSSARY_TERMS: readonly GlossaryEntry[] = rawTerms.terms;

export type GlossarySegment =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "term"; readonly id: string; readonly text: string; readonly definition: string };

interface CompiledPattern {
  readonly regex: RegExp;
  readonly byLower: ReadonlyMap<string, { readonly id: string; readonly definition: string }>;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function compileLocale(locale: Locale): CompiledPattern {
  const entries: { phrase: string; id: string; definition: string }[] = [];
  for (const entry of GLOSSARY_TERMS) {
    const loc = entry[locale];
    for (const phrase of loc.matches) {
      entries.push({ phrase, id: entry.id, definition: loc.def });
    }
  }
  // Longest phrases first so "seguidores solares" wins over "seguidores".
  entries.sort((a, b) => b.phrase.length - a.phrase.length);

  const byLower = new Map<string, { readonly id: string; readonly definition: string }>();
  const alts: string[] = [];
  for (const item of entries) {
    const lower = item.phrase.toLocaleLowerCase(locale);
    if (!byLower.has(lower)) {
      byLower.set(lower, { id: item.id, definition: item.definition });
      alts.push(escapeRegex(item.phrase));
    }
  }
  // Unicode letter/number boundaries work with Spanish accents and dots (e.g. "P.O. 7.4").
  const regex = new RegExp(`(?<![\\p{L}\\p{N}])(?:${alts.join("|")})(?![\\p{L}\\p{N}])`, "giu");
  return { regex, byLower };
}

const COMPILED: Record<Locale, CompiledPattern> = {
  es: compileLocale("es"),
  en: compileLocale("en"),
};

/**
 * Splits `text` into plain runs and first-occurrence glossary terms.
 * Pass the same `seen` set across consecutive text runs in a panel/chapter so each term is
 * underlined at most once (PRODUCT §5).
 */
export function annotateGlossary(text: string, locale: Locale, seen: Set<string>): GlossarySegment[] {
  if (!text) return [];
  const { regex, byLower } = COMPILED[locale];
  regex.lastIndex = 0;

  const out: GlossarySegment[] = [];
  let cursor = 0;

  for (const m of text.matchAll(regex)) {
    const matched = m[0];
    const start = m.index;
    const hit = byLower.get(matched.toLocaleLowerCase(locale));
    if (!hit || seen.has(hit.id)) continue;

    // Preserve exact capitalization check for all-caps acronyms like "AC" so ordinary words don't collide.
    if (matched.length <= 3 && matched !== matched.toUpperCase() && hit.id === "ac") continue;

    seen.add(hit.id);
    if (start > cursor) {
      out.push({ kind: "text", text: text.slice(cursor, start) });
    }
    out.push({ kind: "term", id: hit.id, text: matched, definition: hit.definition });
    cursor = start + matched.length;
  }

  if (cursor < text.length) {
    out.push({ kind: "text", text: text.slice(cursor) });
  }
  return out;
}
