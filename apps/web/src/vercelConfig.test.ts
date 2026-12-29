import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

interface VercelHeaderRule {
  readonly source: string;
  readonly headers: readonly { readonly key: string; readonly value: string }[];
}

interface VercelConfig {
  readonly trailingSlash?: boolean;
  readonly headers?: readonly VercelHeaderRule[];
  readonly rewrites?: readonly { readonly source: string; readonly destination: string }[];
}

const config = JSON.parse(
  readFileSync(new URL("../vercel.json", import.meta.url), "utf8"),
) as VercelConfig;

function headersFor(source: string): ReadonlyMap<string, string> {
  const rule = config.headers?.find((r) => r.source === source);
  expect(rule, `header rule missing for ${source}`).toBeDefined();
  return new Map((rule?.headers ?? []).map((h) => [h.key, h.value]));
}

describe("vercel.json security and caching configuration", () => {
  it("sets strict security headers globally without unsafe script directives", () => {
    const global = headersFor("/(.*)");
    const csp = global.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("https://raw.githubusercontent.com");
    expect(csp).toContain("https://apidatos.ree.es");
    expect(csp).toContain("https://*.supabase.co");

    expect(global.get("X-Content-Type-Options")).toBe("nosniff");
    expect(global.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(global.get("Permissions-Policy")).toContain("camera=()");
    expect(global.get("X-Frame-Options")).toBe("DENY");
  });

  it("caches only hashed Vite assets immutably while revalidating GLBs and JSON datasets", () => {
    expect(headersFor("/assets/(.*)\\.(js|css|woff2)").get("Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );
    expect(headersFor("/assets/(.*)\\.glb").get("Cache-Control")).toBe(
      "public, max-age=3600, must-revalidate",
    );
    expect(
      headersFor("/(runs|registry|bibliography|topology|layout|equipment|validation|references)/(.*)").get(
        "Cache-Control",
      ),
    ).toBe("public, max-age=0, must-revalidate");
    expect(headersFor("/media/(.*)").get("Cache-Control")).toBe("public, max-age=86400, must-revalidate");
  });

  it("never rewrites unknown paths to a page so real 404.html status codes work", () => {
    expect(config.trailingSlash).toBe(false);
    const catchAll = config.rewrites?.some((r) => r.source === "/(.*)" || r.source === "/:path*");
    expect(catchAll).toBe(false);
    // Only fixed paths, with neither a pattern nor a parameter, and each to the file of its page.
    expect((config.rewrites ?? []).filter((r) => !/^(\/[a-z-]+){1,2}$/.test(r.source))).toEqual([]);
    const target = new Map(config.rewrites?.map((r) => [r.source, r.destination]));
    expect(target.get("/planta")).toBe("/planta.html");
    expect(target.get("/en")).toBe("/en.html");
    expect(target.get("/sala-de-control")).toBe("/operacion.html");
    expect(target.get("/en/un-ano")).toBe("/en/historico.html");
    expect(target.has("/no-existe")).toBe(false);
  });
});
