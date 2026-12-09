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
}: {
  text: string;
  locale: Locale;
  seen: Set<string>;
  activeId: string | null;
  onToggle: (term: ActiveGlossaryTerm) => void;
}) {
  const segments: GlossarySegment[] = annotateGlossary(text, locale, seen);
  return (
    <>
      {segments.map((seg, idx) => {
        if (seg.kind === "text") {
          const nextIsTerm = segments[idx + 1]?.kind === "term";
          // Keep opening parenthesis/quote bound to an immediately following glossary button.
          const content = nextIsTerm && /[([«“"]$/.test(seg.text) ? `${seg.text}\u2060` : seg.text;
          return <span key={idx}>{content}</span>;
        }
        return (
          <button
            key={`${seg.id}-${String(idx)}`}
            type="button"
            className={activeId === seg.id ? "glossary-term glossary-term--open" : "glossary-term"}
            aria-expanded={activeId === seg.id}
            onClick={() => {
              onToggle({ id: seg.id, label: seg.text, definition: seg.definition });
            }}
          >
            {seg.text}
          </button>
        );
      })}
    </>
  );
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
