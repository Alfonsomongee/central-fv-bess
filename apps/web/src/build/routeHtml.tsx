/**
 * One HTML file for each page: whoever does not run the JavaScript, or has not run it yet, finds the language,
 * the name, the address and the first words of the page that was asked for. Imported by `vite.config.ts`.
 */
import { renderToStaticMarkup } from "react-dom/server";
import type { HtmlTagDescriptor, Plugin } from "vite";
import { messages, routeMeta } from "../i18n";
import { CANONICAL_PATHS, canonicalPath, htmlFileOf, inEnglish, isCanonicalPath } from "../siteConfig";
import { WaitingPage } from "../WaitingPage";
import { criticalHeadTags } from "./criticalStyle";

/** Where `index.html` leaves room for what depends on the page. */
const HEAD = "<!-- route head -->";
const SHELL = "<!-- route shell -->";
const LANG = /<html lang="[^"]*">/;

interface RouteHtmlOptions {
  readonly siteUrl: string;
  /** Font files of the build: the development server has none. */
  readonly fontPaths?: readonly string[];
}

const escapeText = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeAttribute = (text: string): string => escapeText(text).replace(/"/g, "&quot;");

function renderTag({ tag, attrs = {}, children }: HtmlTagDescriptor): string {
  const open = Object.entries(attrs)
    .map(([name, value]) => ` ${name}="${escapeAttribute(String(value))}"`)
    .join("");
  if (typeof children !== "string") return `<${tag}${open}>`;
  // A style sheet is not text: it holds no entities.
  return `<${tag}${open}>${tag === "style" ? children : escapeText(children)}</${tag}>`;
}

/** The bar as it is drawn before the code: the name of the plant and that it is fictional. */
function Shell({ path }: { readonly path: string }) {
  const { locale } = routeMeta(path);
  const t = messages[locale];
  return (
    <WaitingPage
      path={path}
      bar={
        <header className="topbar">
          <div className="topbar__brand">
            <a className="topbar__name" href={locale === "en" ? inEnglish("/") : "/"}>
              {t.plantName}
            </a>
            <span className="topbar__disclaimer">{t.fictionalPlant}</span>
          </div>
        </header>
      }
    />
  );
}

/** `index.html` with the head and the first words of `path`. */
export function routeHtml(template: string, path: string, { siteUrl, fontPaths = [] }: RouteHtmlOptions): string {
  const fill = (html: string, place: string | RegExp, text: string): string => {
    if (html.search(place) < 0) throw new Error(`index.html has no ${String(place)}`);
    return html.replace(place, () => text);
  };
  const head = criticalHeadTags(siteUrl, fontPaths, path).map(renderTag).join("\n    ");
  return fill(
    fill(fill(template, LANG, `<html lang="${routeMeta(path).locale}">`), HEAD, head),
    SHELL,
    renderToStaticMarkup(<Shell path={path} />),
  );
}

/** Writes the page of each route. The development server fills in the one that is asked for. */
export function routeHtmlPlugin(siteUrl: string): Plugin {
  return {
    name: "vega-route-html",
    enforce: "post",
    transformIndexHtml: {
      order: "post",
      handler(html, { server, originalUrl = "/" }) {
        if (!server) return undefined;
        return routeHtml(html, isCanonicalPath(originalUrl) ? canonicalPath(originalUrl) : "/", { siteUrl });
      },
    },
    generateBundle(_options, bundle) {
      const home = bundle["index.html"];
      if (home?.type !== "asset") throw new Error("the build has no index.html");
      const template = typeof home.source === "string" ? home.source : new TextDecoder().decode(home.source);
      const fontPaths = Object.keys(bundle).filter((name) => /^assets\/archivo-.*\.woff2$/.test(name));
      for (const path of CANONICAL_PATHS) {
        const source = routeHtml(template, path, { siteUrl, fontPaths });
        if (path === "/") home.source = source;
        else this.emitFile({ type: "asset", fileName: htmlFileOf(path), source });
      }
    },
  };
}
