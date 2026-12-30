import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dir = fileURLToPath(new URL(".", import.meta.url));
const css = readdirSync(dir)
  .filter((file) => file.endsWith(".css"))
  .map((file) => readFileSync(`${dir}/${file}`, "utf8").replace(/\/\*[\s\S]*?\*\//g, ""))
  .join("\n");

/** The breakpoints of DESIGN §4, each written with the side of the line it is read from. */
const documented = [
  "max-width: 359px",
  "max-width: 389px",
  "max-width: 559px",
  "min-width: 560px",
  "max-width: 767px",
  "min-width: 768px",
  "max-width: 900px",
  "min-width: 900px",
  "max-width: 1100px",
  "max-width: 1180px",
  "max-height: 560px",
  "min-height: 561px",
  "max-height: 600px",
  "min-height: 800px",
  "min-height: 960px",
];

describe("breakpoints (DESIGN §4)", () => {
  it("uses only the documented ones", () => {
    const used = new Set([...css.matchAll(/@media[^{]*/g)].flatMap((found) => found[0].match(/(?:min|max)-(?:width|height): \d+px/g) ?? []));
    expect([...used].filter((query) => !documented.includes(query))).toEqual([]);
    expect(documented.filter((query) => !used.has(query))).toEqual([]);
  });
});
