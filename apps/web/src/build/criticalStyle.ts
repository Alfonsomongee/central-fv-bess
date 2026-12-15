/**
 * Tags written into `index.html` at build time, so the first frame is already dark: the blank page
 * before the stylesheet arrives was white. Imported by `vite.config.ts`, so it reads the tokens by
 * relative path (the config is not resolved through the workspace).
 */
import type { HtmlTagDescriptor } from "vite";
import { color } from "../../../../packages/ui-tokens/src/index";

export function criticalHeadTags(): HtmlTagDescriptor[] {
  return [
    { tag: "meta", attrs: { name: "color-scheme", content: "dark" }, injectTo: "head" },
    { tag: "meta", attrs: { name: "theme-color", content: color.frame }, injectTo: "head" },
    { tag: "style", children: `html,body{background:${color.sceneBg};margin:0}`, injectTo: "head" },
  ];
}
