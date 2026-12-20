import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Router } from "wouter";
import { TopBar } from "./TopBar";

const renderTopBar = (path: string): string =>
  renderToStaticMarkup(
    <Router ssrPath={path}>
      <TopBar />
    </Router>,
  );

describe("TopBar", () => {
  it("keeps the transparent tour header on / and /en without marking El día / The day active", () => {
    for (const [path, label] of [
      ["/", "El día"],
      ["/en", "The day"],
    ] as const) {
      const html = renderTopBar(path);
      expect(html).toContain('class="topbar topbar--tour"');
      expect(html).toContain(`class="topbar__tab"`);
      expect(html).not.toContain("topbar__tab--active");
      expect(html).not.toContain('aria-current="page"');
      expect(html).toContain(`>${label}</a>`);
    }
  });

  it("marks El día / The day active on /planta and /en/planta", () => {
    for (const [path, label] of [
      ["/planta", "El día"],
      ["/en/planta", "The day"],
    ] as const) {
      const html = renderTopBar(path);
      expect(html).toContain('class="topbar topbar--tour"');
      expect(html).toContain(`class="topbar__tab topbar__tab--active"`);
      expect(html).toContain('aria-current="page"');
      expect(html).toContain(`>${label}</a>`);
    }
  });
});
