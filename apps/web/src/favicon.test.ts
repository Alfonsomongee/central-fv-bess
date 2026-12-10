import { readFileSync } from "node:fs";
import { color } from "@vega/ui-tokens";
import { describe, expect, it } from "vitest";

// The favicon is a static file served before the app loads, so its colours are copied from the
// tokens; this test keeps them in step (no colour literals outside @vega/ui-tokens).
const svg = readFileSync(new URL("../public/favicon.svg", import.meta.url), "utf8");

describe("favicon", () => {
  it("only uses design-token colours", () => {
    const used = svg.match(/#[0-9A-Fa-f]{6}\b/g) ?? [];
    expect(used.length).toBeGreaterThan(0);
    const tokens = new Set<string>(Object.values(color).map((v) => v.toUpperCase()));
    for (const hex of used) expect(tokens, hex).toContain(hex.toUpperCase());
  });
});
