import { readFileSync } from "node:fs";
import { color } from "@vega/ui-tokens";
import { describe, expect, it } from "vitest";

// The favicon is a static file served before the app loads, so its colours are copied from the
// tokens; this test keeps them in step (no colour literals outside @vega/ui-tokens).
const svg = readFileSync(new URL("../public/favicon.svg", import.meta.url), "utf8");
const appleTouchIcon = readFileSync(new URL("../public/apple-touch-icon.png", import.meta.url));
const static404 = readFileSync(new URL("../public/404.html", import.meta.url), "utf8");

describe("favicon", () => {
  it("only uses design-token colours", () => {
    const used = svg.match(/#[0-9A-Fa-f]{6}\b/g) ?? [];
    expect(used.length).toBeGreaterThan(0);
    const tokens = new Set<string>(Object.values(color).map((v) => v.toUpperCase()));
    for (const hex of used) expect(tokens, hex).toContain(hex.toUpperCase());
  });

  it("ships a valid 180x180 apple-touch-icon PNG", () => {
    expect(appleTouchIcon.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    expect(appleTouchIcon.readUInt32BE(16)).toBe(180);
    expect(appleTouchIcon.readUInt32BE(20)).toBe(180);
  });

  it("declares token theme-color and apple-touch-icon in static 404.html", () => {
    expect(static404).toContain(`<meta name="theme-color" content="${color.bg}" />`);
    expect(static404).toContain('<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />');
  });
});
