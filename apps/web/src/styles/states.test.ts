import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dir = fileURLToPath(new URL(".", import.meta.url));
const sheets = readdirSync(dir)
  .filter((file) => file.endsWith(".css"))
  .map((file) => ({ file, css: readFileSync(`${dir}/${file}`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "") }));

/** Every rule with its selector and, when it sits in an at-rule, the prelude of the at-rule. */
function rules(css: string): { at: string; selector: string; body: string }[] {
  const out: { at: string; selector: string; body: string }[] = [];
  const open: string[] = [];
  let text = "";
  for (const char of css) {
    if (char === "{") {
      open.push(text.trim());
      text = "";
    } else if (char === "}") {
      const selector = open.pop() ?? "";
      if (!selector.startsWith("@")) out.push({ at: open.join(" "), selector, body: text });
      text = "";
    } else text += char;
  }
  return out;
}

const all = sheets.flatMap(({ file, css }) => rules(css).map((rule) => ({ file, ...rule })));

describe("states of a control (DESIGN §4.1)", () => {
  it("hovers only where something can hover", () => {
    const loose = all.filter((rule) => rule.selector.includes(":hover") && !rule.at.includes("(hover: hover)"));
    expect(loose.map((rule) => `${rule.file}: ${rule.selector}`)).toEqual([]);
  });

  it("marks the chosen item of a group with one width", () => {
    const marks = sheets.flatMap(({ file, css }) =>
      [...css.matchAll(/box-shadow:\s*inset[^;]*var\(--color-text\)/g)].map((found) => `${file}: ${found[0]}`),
    );
    expect(marks.length).toBeGreaterThan(0);
    expect(marks.filter((mark) => !mark.includes("var(--mark-w)"))).toEqual([]);
  });

  it("draws every focus ring with the width of the token", () => {
    const rings = all
      .filter((rule) => rule.selector.includes(":focus") && !rule.at.includes("forced-colors"))
      .flatMap((rule) =>
        [...rule.body.matchAll(/(?:^|;)\s*outline:\s*([^;]+)/g)].map((found) => ({ file: rule.file, value: (found[1] ?? "").trim() })),
      )
      .filter((ring) => ring.value !== "none");
    expect(rings.length).toBeGreaterThan(0);
    expect(rings.filter((ring) => !ring.value.startsWith("var(--focus-w) solid")).map((ring) => `${ring.file}: ${ring.value}`)).toEqual([]);
  });

  it("does not veil a control that cannot be chosen", () => {
    const veiled = all.filter((rule) => rule.selector.includes(":disabled") && /(?:^|;)\s*opacity:/.test(rule.body));
    expect(veiled.map((rule) => `${rule.file}: ${rule.selector}`)).toEqual([]);
  });
});
