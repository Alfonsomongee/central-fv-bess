import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const DIR = "src/styles";

/**
 * What a declaration of type may say (DESIGN §3): a token, or one of the few values that are worked out from
 * something else, such as a figure that has to fit the width of the plinth.
 */
const ALLOWED: Record<string, RegExp> = {
  font: /^inherit$/,
  "font-size": /^(var\(--(fs-[\w-]+|sld-fs(-md)?|clock-size)\)|inherit|calc\(var\(--clock-size\) \* 0\.72\)|min\(.+\))$/,
  "font-weight": /^var\(--fw-(regular|medium|strong)\)$/,
  "font-stretch": /^var\(--stretch-(wall|narrow|text)\)$/,
  // The last three centre a line in a band of fixed height.
  "line-height": /^(var\(--lh-(wall|data|title|label|compact|text)\)|inherit|var\(--clock-size\)|20px|22px)$/,
  "letter-spacing": /^var\(--ls-(wall|title)\)$/,
};

const sheets = readdirSync(DIR)
  .filter((file) => file.endsWith(".css"))
  .map((file) => ({ file, css: readFileSync(`${DIR}/${file}`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "") }));

describe("type scale", () => {
  it.each(Object.entries(ALLOWED))("every %s comes from the tokens", (property, allowed) => {
    const declarations = sheets.flatMap(({ file, css }) =>
      [...css.matchAll(new RegExp(`(?<![-\\w])${property}:\\s*([^;{}]+)`, "g"))].map((m) => ({ file, value: (m[1] ?? "").trim() })),
    );
    expect(declarations.length).toBeGreaterThan(0);
    expect(declarations.filter(({ value }) => !allowed.test(value))).toEqual([]);
  });
});
