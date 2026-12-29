/**
 * Single source of truth for the paths of the site and its public URL (canonical, Open Graph, Twitter
 * Cards). `App.tsx` and `scripts/gen-sitemap.mjs` read both from here; the URL can be overridden at
 * build time with `VITE_SITE_URL`.
 */
export const DEFAULT_SITE_URL = "https://web-ekwi.vercel.app";

export const CANONICAL_BASE_PATHS = [
  "/",
  "/planta",
  "/operacion",
  "/como-esta-hecho",
  "/historico",
] as const;

export type BasePath = (typeof CANONICAL_BASE_PATHS)[number];

/** Path of the English page: `/en/...` mirrors every Spanish one (PRODUCT §4). */
export const inEnglish = (path: string): string => (path === "/" ? "/en" : `/en${path}`);

export const CANONICAL_PATHS: readonly string[] = CANONICAL_BASE_PATHS.flatMap((path) => [path, inEnglish(path)]);

const ALIASES: readonly (readonly [string, BasePath])[] = [
  ["/sala-de-control", "/operacion"],
  ["/un-ano", "/historico"],
];

const ALIAS_TARGETS: Readonly<Record<string, string>> = Object.fromEntries(
  ALIASES.flatMap(([alias, base]) => [
    [alias, base],
    [inEnglish(alias), inEnglish(base)],
  ]),
);

/** HTML file that the build writes for one of `CANONICAL_PATHS` (`src/build/routeHtml.tsx`). */
export const htmlFileOf = (path: string): string => (path === "/" ? "index.html" : `${path.slice(1)}.html`);

/** Every path the site answers, in both languages, with the area it opens (PRODUCT §4). */
export const ROUTES: readonly { readonly path: string; readonly base: BasePath }[] = [
  ...CANONICAL_BASE_PATHS.map((base) => [base, base] as const),
  ...ALIASES,
].flatMap(([path, base]) => [
  { path, base },
  { path: inEnglish(path), base },
]);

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

/** Spanish page behind a path, in either language and by any of its names, or `null` when it is not of the site. */
export function basePath(pathname: string): BasePath | null {
  const path = canonicalPath(pathname);
  return CANONICAL_BASE_PATHS.find((base) => path === base || path === inEnglish(base)) ?? null;
}

/** True when `pathname` (after alias resolution) is one of the indexed canonical routes. */
export function isCanonicalPath(pathname: string): boolean {
  return basePath(pathname) !== null;
}

/** Builds the absolute canonical URL for a route path. */
export function canonicalUrl(pathname: string, siteUrl: string = getSiteUrl()): string {
  const base = normalizeSiteUrl(siteUrl);
  const path = canonicalPath(pathname);
  return path === "/" ? `${base}/` : `${base}${path}`;
}
