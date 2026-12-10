import { describe, expect, it } from "vitest";
import type { GlossarySegment } from "./glossary";
import { bindPunctuation } from "./GlossaryText";

const term = (text: string): GlossarySegment => ({ kind: "term", id: text.toLowerCase(), text, definition: "d" });

describe("glossary punctuation binding (no orphan parenthesis)", () => {
  it("keeps an opening parenthesis and the closing one with the term", () => {
    const parts = bindPunctuation([{ kind: "text", text: "sin batería (" }, term("contrafactual"), { kind: "text", text: ")." }]);
    expect(parts).toEqual([
      { kind: "text", text: "sin batería " },
      { kind: "term", term: term("contrafactual"), before: "(", after: ")." },
    ]);
  });

  it("leaves plain text and spaced terms untouched", () => {
    const parts = bindPunctuation([{ kind: "text", text: "el " }, term("BESS"), { kind: "text", text: " en " }, term("GFM")]);
    expect(parts).toEqual([
      { kind: "text", text: "el " },
      { kind: "term", term: term("BESS"), before: "", after: "" },
      { kind: "text", text: " en " },
      { kind: "term", term: term("GFM"), before: "", after: "" },
    ]);
  });

  it("binds a comma between two terms to the first one", () => {
    const parts = bindPunctuation([term("RMS"), { kind: "text", text: ", sin " }, term("EMT"), { kind: "text", text: ")" }]);
    expect(parts.map((p) => (p.kind === "term" ? `${p.before}[${p.term.text}]${p.after}` : p.text))).toEqual([
      "[RMS],",
      " sin ",
      "[EMT])",
    ]);
  });
});
