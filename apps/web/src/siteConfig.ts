/**
 * Single source of truth for the public site URL (canonical, Open Graph, Twitter Cards).
 * Overridable at build time via `VITE_SITE_URL` without touching source literals.
 */
export const DEFAULT_SITE_URL = "https://web-ekwi.vercel.app";

export const CANONICAL_BASE_PATHS = [
  "/",
  "/planta",
  "/operacion",
  "/historico",
  "/como-esta-hecho",
] as const;

export const CANONICAL_PATHS: readonly string[] = [
  ...CANONICAL_BASE_PATHS,
  ...CANONICAL_BASE_PATHS.map((path) => (path === "/" ? "/en" : `/en${path}`)),
];

const ALIAS_TARGETS: Readonly<Record<string, string>> = {
  "/sala-de-control": "/operacion",
  "/en/sala-de-control": "/en/operacion",
  "/un-ano": "/historico",
  "/en/un-ano": "/en/historico",
};

/** Trims whitespace and trailing slashes, falling back to `DEFAULT_SITE_URL`. */
export function normalizeSiteUrl(raw?: string): string {
  const cleaned = (raw ?? "").trim().replace(/\/+$/, "");
  return cleaned === "" ? DEFAULT_SITE_URL : cleaned;
}

/** Resolves the configured site URL from `VITE_SITE_URL` (browser or Node build) or the default. */
export function getSiteUrl(): string {
  const metaEnv = (import.meta as { readonly env?: { readonly VITE_SITE_URL?: string } }).env;
  const fromMeta = metaEnv?.VITE_SITE_URL;
  const fromProc = typeof process !== "undefined" ? process.env.VITE_SITE_URL : undefined;
  return normalizeSiteUrl(fromMeta ?? fromProc);
}

/** Normalizes a route pathname: strips query/hash, trailing slash (except `/`), and legacy aliases. */
export function canonicalPath(pathname: string): string {
  const rawPath = pathname.split(/[?#]/, 1)[0] ?? "/";
  const withLeadingSlash = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  const trimmed = withLeadingSlash.length > 1 ? withLeadingSlash.replace(/\/+$/, "") : withLeadingSlash;
  const normalized = trimmed === "" ? "/" : trimmed;
  return ALIAS_TARGETS[normalized] ?? normalized;
}

/** True when `pathname` (after alias resolution) is one of the indexed canonical routes. */
export function isCanonicalPath(pathname: string): boolean {
  return CANONICAL_PATHS.includes(canonicalPath(pathname));
}

/** Builds the absolute canonical URL for a route path. */
export function canonicalUrl(pathname: string, siteUrl: string = getSiteUrl()): string {
  const base = normalizeSiteUrl(siteUrl);
  const path = canonicalPath(pathname);
  return path === "/" ? `${base}/` : `${base}${path}`;
}
