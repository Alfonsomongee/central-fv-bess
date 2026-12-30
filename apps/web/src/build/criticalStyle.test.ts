import { color, cssVariables } from "@vega/ui-tokens";
import { describe, expect, it } from "vitest";
import { DEFAULT_SITE_URL } from "../siteConfig";
import { holdPlansUrl } from "../cover/holdPlans";
import { criticalHeadTags, fontPreloadTags } from "./criticalStyle";

describe("critical head tags", () => {
  it("paints the wall and injects canonical and social URLs from the site config", () => {
    const tags = criticalHeadTags();
    expect(tags).toContainEqual({ tag: "meta", attrs: { name: "color-scheme", content: "light" }, injectTo: "head" });
    expect(tags).toContainEqual({ tag: "meta", attrs: { name: "theme-color", content: color.bg }, injectTo: "head" });
    expect(tags).toContainEqual({ tag: "meta", attrs: { property: "og:url", content: `${DEFAULT_SITE_URL}/` }, injectTo: "head" });
    expect(tags).toContainEqual({
      tag: "meta",
      attrs: { property: "og:image", content: `${DEFAULT_SITE_URL}/og.png` },
      injectTo: "head",
    });
    expect(tags).toContainEqual({
      tag: "meta",
      attrs: { name: "twitter:image", content: `${DEFAULT_SITE_URL}/og.png` },
      injectTo: "head",
    });
    expect(tags).toContainEqual({
      tag: "link",
      attrs: { rel: "canonical", href: `${DEFAULT_SITE_URL}/` },
      injectTo: "head",
    });
    expect(tags).toContainEqual({
      tag: "link",
      attrs: { rel: "alternate", hreflang: "es", href: `${DEFAULT_SITE_URL}/` },
      injectTo: "head",
    });
    expect(tags).toContainEqual({
      tag: "link",
      attrs: { rel: "alternate", hreflang: "en", href: `${DEFAULT_SITE_URL}/en` },
      injectTo: "head",
    });
    expect(tags).toContainEqual({
      tag: "link",
      attrs: { rel: "alternate", hreflang: "x-default", href: `${DEFAULT_SITE_URL}/` },
      injectTo: "head",
    });
    const tokens = Object.entries(cssVariables())
      .map(([name, value]) => `${name}:${value};`)
      .join("");
    expect(tags).toContainEqual({
      tag: "style",
      children: `:root{${tokens}}html,body{background:${color.bg};margin:0}`,
      injectTo: "head",
    });
  });

  it("only writes pages of the site", () => {
    expect(() => criticalHeadTags(DEFAULT_SITE_URL, [], "/no-existe")).toThrow(RangeError);
  });

  it("uses an overridden site URL cleanly without double slashes", () => {
    const tags = criticalHeadTags("https://example.test/");
    expect(tags).toContainEqual({ tag: "meta", attrs: { property: "og:url", content: "https://example.test/" }, injectTo: "head" });
    expect(tags).toContainEqual({
      tag: "meta",
      attrs: { property: "og:image", content: "https://example.test/og.png" },
      injectTo: "head",
    });
    expect(tags).toContainEqual({
      tag: "link",
      attrs: { rel: "canonical", href: "https://example.test/" },
      injectTo: "head",
    });
    expect(tags).toContainEqual({
      tag: "link",
      attrs: { rel: "alternate", hreflang: "en", href: "https://example.test/en" },
      injectTo: "head",
    });
  });

  it("emits font preload tags with anonymous crossorigin so @font-face reuses them", () => {
    const preload = fontPreloadTags(["assets/archivo-latin-wdth-normal-abc123.woff2"]);
    expect(preload).toEqual([
      {
        tag: "link",
        attrs: {
          rel: "preload",
          as: "font",
          type: "font/woff2",
          href: "/assets/archivo-latin-wdth-normal-abc123.woff2",
          crossorigin: "",
        },
        injectTo: "head",
      },
    ]);
    // The data of the cover comes with its code; no other page asks for it.
    const asked = (path: string) => criticalHeadTags(DEFAULT_SITE_URL, [], path).filter((t) => t.attrs?.["as"] === "fetch").map((t) => t.attrs?.["href"]);
    expect(asked("/")).toEqual([holdPlansUrl()]);
    expect(asked("/en")).toEqual([holdPlansUrl()]);
    expect(asked("/planta")).toEqual([]);
    const tags = criticalHeadTags(DEFAULT_SITE_URL, ["assets/archivo-test.woff2"]);
    expect(tags[0]).toEqual({
      tag: "link",
      attrs: {
        rel: "preload",
        as: "font",
        type: "font/woff2",
        href: "/assets/archivo-test.woff2",
        crossorigin: "",
      },
      injectTo: "head",
    });
  });
});
