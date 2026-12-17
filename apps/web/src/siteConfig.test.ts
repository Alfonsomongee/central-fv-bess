import { describe, expect, it } from "vitest";
import { canonicalPath, canonicalUrl, DEFAULT_SITE_URL, normalizeSiteUrl } from "./siteConfig";

describe("siteConfig", () => {
  it("normalizes trailing slashes and falls back to the default URL when blank", () => {
    expect(normalizeSiteUrl(undefined)).toBe(DEFAULT_SITE_URL);
    expect(normalizeSiteUrl("   ")).toBe(DEFAULT_SITE_URL);
    expect(normalizeSiteUrl("https://example.test///")).toBe("https://example.test");
  });

  it("canonicalizes legacy aliases and strips query/hash and trailing slashes", () => {
    expect(canonicalPath("/")).toBe("/");
    expect(canonicalPath("/planta/?paso=2#top")).toBe("/planta");
    expect(canonicalPath("/sala-de-control")).toBe("/operacion");
    expect(canonicalPath("/en/sala-de-control/")).toBe("/en/operacion");
    expect(canonicalPath("/un-ano")).toBe("/historico");
    expect(canonicalPath("/en/un-ano")).toBe("/en/historico");
  });

  it("builds absolute canonical URLs from a single site origin", () => {
    expect(canonicalUrl("/", "https://example.test/")).toBe("https://example.test/");
    expect(canonicalUrl("/en/planta", "https://example.test/")).toBe("https://example.test/en/planta");
    expect(canonicalUrl("/sala-de-control")).toBe(`${DEFAULT_SITE_URL}/operacion`);
  });
});
