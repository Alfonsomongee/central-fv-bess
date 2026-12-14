import { color } from "@vega/ui-tokens";
import { describe, expect, it } from "vitest";
import { criticalHeadTags } from "./criticalStyle";

describe("critical head tags", () => {
  it("paints the dark background of the tokens before the stylesheet arrives", () => {
    const tags = criticalHeadTags();
    expect(tags).toContainEqual({ tag: "meta", attrs: { name: "color-scheme", content: "dark" }, injectTo: "head" });
    expect(tags).toContainEqual({ tag: "meta", attrs: { name: "theme-color", content: color.frame }, injectTo: "head" });
    expect(tags).toContainEqual({
      tag: "style",
      children: `html,body{background:${color.sceneBg};margin:0}`,
      injectTo: "head",
    });
  });
});
