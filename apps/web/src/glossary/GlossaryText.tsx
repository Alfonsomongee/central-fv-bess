import { useId } from "react";
import type { Locale } from "@vega/units";
import { annotateGlossary, type GlossarySegment } from "./glossary";

export interface ActiveGlossaryTerm {
  readonly id: string;
  readonly label: string;
  readonly definition: string;
}

/**
 * Renders text runs with first-occurrence inline glossary underlines (PRODUCT §5).
 * Tapping or activating a term toggles its one-line definition via `onToggle`.
 */
export function GlossaryRuns({
  text,
  locale,
  seen,
  activeId,
  onToggle,
  tabIndex,
}: {
  text: string;
  locale: Locale;
  seen: Set<string>;
  activeId: string | null;
  onToggle: (term: ActiveGlossaryTerm) => void;
  /** `-1` leaves the terms out of the tab order without hiding them. */
  tabIndex?: number | undefined;
}) {
  const segments: GlossarySegment[] = annotateGlossary(text, locale, seen);
  const parts = bindPunctuation(segments);
  return (
    <>
      {parts.map((part, idx) => {
        if (part.kind === "text") return <span key={idx}>{part.text}</span>;
        const { term } = part;
        const button = (
          <button
            type="button"
            className={activeId === term.id ? "glossary-term glossary-term--open" : "glossary-term"}
            aria-expanded={activeId === term.id}
            tabIndex={tabIndex}
            onClick={() => {
              onToggle({ id: term.id, label: term.text, definition: term.definition });
            }}
          >
            {term.text}
          </button>
        );
        if (!part.before && !part.after) return <span key={`${term.id}-${String(idx)}`}>{button}</span>;
        // Punctuation that touches a term stays on its line: no orphan "(" or ")" (PRE_LAUNCH_AUDIT 1.3).
        return (
          <span key={`${term.id}-${String(idx)}`} className="glossary-bind">
            {part.before}
            {button}
            {part.after}
          </span>
        );
      })}
    </>
  );
}

type TermSegment = Extract<GlossarySegment, { kind: "term" }>;

export type BoundPart =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "term"; readonly term: TermSegment; readonly before: string; readonly after: string };

const OPENERS = /[([«“"¿¡]+$/;
const CLOSERS = /^[)\]»”".,;:!?]+/;

/** Moves opening punctuation right before a term and closing punctuation right after it into the term. */
export function bindPunctuation(segments: readonly GlossarySegment[]): BoundPart[] {
  const out: BoundPart[] = [];
  let carry = "";
  segments.forEach((seg, i) => {
    if (seg.kind === "term") {
      const next = segments[i + 1];
      const after = next?.kind === "text" ? (CLOSERS.exec(next.text)?.[0] ?? "") : "";
      out.push({ kind: "term", term: seg, before: carry, after });
      carry = "";
      return;
    }
    let text = seg.text;
    const prev = segments[i - 1];
    if (prev?.kind === "term") text = text.replace(CLOSERS, "");
    const nextIsTerm = segments[i + 1]?.kind === "term";
    const opener = nextIsTerm ? (OPENERS.exec(text)?.[0] ?? "") : "";
    if (opener) text = text.slice(0, -opener.length);
    if (text) out.push({ kind: "text", text });
    carry = opener;
  });
  return out;
}

/** One-line definition revealed on demand beneath the paragraph or spec row. */
export function GlossaryDefinition({
  term,
  closeLabel,
  onClose,
}: {
  term: ActiveGlossaryTerm;
  closeLabel: string;
  onClose: () => void;
}) {
  const id = useId();
  return (
    <p id={id} className="glossary-def" role="note">
      <span className="glossary-def__body">
        <strong className="glossary-def__term">{term.label}:</strong> {term.definition}
      </span>
      <button type="button" className="glossary-def__close" aria-label={closeLabel} onClick={onClose}>
        ×
      </button>
    </p>
  );
}
