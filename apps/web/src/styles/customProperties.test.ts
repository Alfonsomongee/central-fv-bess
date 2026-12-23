import { readdirSync, readFileSync } from "node:fs";
import { cssVariables } from "@vega/ui-tokens";
import { describe, expect, it } from "vitest";

const SRC = "src";

const read = (extension: RegExp): string =>
  readdirSync(SRC, { recursive: true, encoding: "utf8" })
    .filter((file) => extension.test(file) && !file.includes(".test."))
    .map((file) => readFileSync(`${SRC}/${file}`, "utf8"))
    .join("\n");

describe("custom properties", () => {
  // A declaration that names a property nobody defines is dropped whole and without a warning.
  it("every property the styles use comes from the tokens, a style sheet or a component", () => {
    const css = read(/\.css$/);
    const used = new Set([...css.matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
    const defined = new Set([
      ...Object.keys(cssVariables()),
      ...[...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]),
      ...[...read(/\.tsx?$/).matchAll(/["'`](--[\w-]+)["'`]/g)].map((m) => m[1]),
    ]);
    expect(used.size).toBeGreaterThan(0);
    expect([...used].filter((name) => !defined.has(name))).toEqual([]);
  });
});
