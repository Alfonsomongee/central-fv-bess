/** `/operacion` spells every acronym out where it is first read (DESIGN §7.2). */
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { withoutScene } from "./device";
import { stubLiveRuns } from "./liveRuns";

const LANGUAGES = [
  { path: "/operacion", column: 1 },
  { path: "/en/operacion", column: 2 },
] as const;

/** Rows `| sigla | es | en | dónde |` of the glossary. */
function glossary(): string[][] {
  const design = readFileSync(new URL("../../../docs/DESIGN.md", import.meta.url), "utf8");
  const section = design.split("### 7.2")[1]?.split("\n## ")[0] ?? "";
  const rows = section.split("\n").filter((line) => line.startsWith("| "));
  return rows.slice(1).map((row) => row.split("|").slice(1, -1).map((cell) => cell.trim()));
}

for (const { path, column } of LANGUAGES) {
  for (const width of [390, 1440]) {
    test(`${path} at ${String(width)} px explains its acronyms`, async ({ page }) => {
      await withoutScene(page);
      await stubLiveRuns(page);
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await expect(page.locator('.cr-page[data-cr-status="ready"]')).toBeVisible();
      // What is on screen, in reading order; the notes under the diagram come right after it.
      const read = await page.evaluate(() => {
        const walker = document.createTreeWalker(document.querySelector(".cr-page") ?? document.body, NodeFilter.SHOW_TEXT);
        const seen: string[] = [];
        while (walker.nextNode()) {
          const parent = walker.currentNode.parentElement;
          if (parent && parent.tagName !== "title" && parent.checkVisibility()) seen.push(walker.currentNode.textContent ?? "");
        }
        return seen.join("\n");
      });
      const notes = await page.locator(".sld__terms > div").evaluateAll((divs) => divs.filter((el) => el.checkVisibility()).map((el) => el.textContent));

      const rows = glossary();
      expect(rows.length).toBeGreaterThan(5);
      for (const row of rows) {
        const [term = ""] = row;
        const words = row[column] ?? "";
        const first = new RegExp(`(?<![\\w-])${term}(?![\\w-])`).exec(read);
        if (!first) continue;
        const inFull = read.slice(Math.max(0, first.index - words.length - 2), first.index + term.length + 1).toLowerCase();
        const spelled = inFull === `${words} (${term})`.toLowerCase() || read.slice(first.index).startsWith(`${term}: ${words}`);
        expect.soft(spelled || notes.includes(`${term}${words}`), `${term}: «${inFull}»`).toBe(true);
      }
    });
  }
}
