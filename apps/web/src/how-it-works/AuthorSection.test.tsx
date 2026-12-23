import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Router } from "wouter";
import { AuthorSection } from "./AuthorSection";

const citation = readFileSync(new URL("../../../../CITATION.cff", import.meta.url), "utf8");
const field = (name: string): string => new RegExp(`^[\\s-]*${name}: "?([^"\\n]+)"?$`, "m").exec(citation)?.[1] ?? "";

describe("who made it and why", () => {
  it.each(["/como-esta-hecho", "/en/como-esta-hecho"])("%s says what CITATION.cff says", (path) => {
    const html = renderToStaticMarkup(
      <Router ssrPath={path}>
        <AuthorSection />
      </Router>,
    );
    expect(field("given-names")).not.toBe("");
    expect(html).toContain(`${field("given-names")} ${field("family-names")}`);
    expect(html).toContain(`href="https://doi.org/${field("doi")}"`);
    expect(html).toContain(`href="${field("repository-code")}"`);
    expect(html, "no address of a person").not.toMatch(/mailto:|@/);
  });
});
