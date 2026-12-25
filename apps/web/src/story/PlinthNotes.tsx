import { useEffect } from "react";
import type { Registry } from "../data/registry";
import { GlossaryDefinition, type ActiveGlossaryTerm } from "../glossary/GlossaryText";
import { useMessages } from "../i18n";
import { SourcePanel } from "./SourcePanel";
import { chapterSpec } from "./story";

export type PlinthNote =
  | { readonly kind: "term"; readonly term: ActiveGlossaryTerm }
  | { readonly kind: "sources"; readonly chapter: number };

/** The definition of a term or the sources of a chapter, hung over the scene just above the plinth. */
export function PlinthNotes({ note, registry, onClose }: { note: PlinthNote | null; registry: Registry; onClose: () => void }) {
  const t = useMessages();
  useEffect(() => {
    if (!note) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => {
      window.removeEventListener("keydown", onKey, { capture: true });
    };
  }, [note, onClose]);

  if (!note) return null;
  return (
    <div className="plinth-note">
      {note.kind === "term" ? (
        <GlossaryDefinition term={note.term} closeLabel={t.glossaryClose} onClose={onClose} />
      ) : (
        <>
          <button type="button" className="plinth-note__close" aria-label={t.close} onClick={onClose}>
            ×
          </button>
          <SourcePanel spec={chapterSpec(note.chapter)} registry={registry} id="plinth-sources" />
        </>
      )}
    </div>
  );
}
