import { describe, expect, it } from "vitest";
import {
  CANONICAL_BASE_PATHS,
  CANONICAL_PATHS,
  canonicalPath,
  canonicalUrl,
  DEFAULT_SITE_URL,
  isCanonicalPath,
  normalizeSiteUrl,
} from "./siteConfig";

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

  it("knows the exact 10 canonical ES+EN routes and rejects unknown paths", () => {
    expect(CANONICAL_PATHS).toHaveLength(CANONICAL_BASE_PATHS.length * 2);
    for (const path of CANONICAL_PATHS) {
      expect(isCanonicalPath(path)).toBe(true);
    }
    expect(isCanonicalPath("/sala-de-control")).toBe(true);
    expect(isCanonicalPath("/no-existe")).toBe(false);
    expect(isCanonicalPath("/en/no-existe")).toBe(false);
  });
});
