/**
 * Going from one page to another: the scene stays in its place while the rest changes, and the focus goes to
 * the title of the page that arrives, as it would in a page loaded anew.
 */
import { createElement, lazy, useEffect, useRef, type ComponentType, type ReactElement } from "react";
import { flushSync } from "react-dom";
import type { AroundNavHandler } from "wouter";
import { canonicalPath } from "./siteConfig";
import { prefersReducedMotion } from "./story/storyStore";

/** How long a click may wait for the code of the next page before the notice of waiting is shown. */
const PATIENCE_MS = 300;

export interface Page {
  /** Brings the code of the page. */
  readonly load: () => Promise<unknown>;
  readonly element: ReactElement;
}

/** A page whose code comes apart. Once it is here it draws at once, without the notice of waiting. */
export function pageOf(load: () => Promise<ComponentType>): Page {
  let ready: ComponentType | null = null;
  const bring = async (): Promise<ComponentType> => (ready ??= await load());
  const Later = lazy(async () => ({ default: await bring() }));
  const Now = (): ReactElement => createElement(ready ?? Later);
  return { load: bring, element: createElement(Now) };
}

/**
 * Wraps each navigation: with the code already here, the browser fades one page into the other. Without the
 * API, with reduced motion or inside the same page, it just goes.
 */
export function turnPages(keyOf: (path: string) => string | null, load: (path: string) => Promise<unknown>): AroundNavHandler {
  let turn = 0;
  return (navigate, to, options) => {
    const mine = ++turn;
    const go = (): void => {
      navigate(to, options);
    };
    const next = keyOf(canonicalPath(to));
    if (next === null || next === keyOf(canonicalPath(window.location.pathname)) || prefersReducedMotion() || !("startViewTransition" in document)) {
      go();
      return;
    }
    const from = window.location.href;
    const late = new Promise<"late">((resolve) => {
      setTimeout(resolve, PATIENCE_MS, "late");
    });
    // A page that does not arrive tells it itself, with its way to try again.
    void Promise.race([load(canonicalPath(to)), late])
      .catch(() => "late")
      .then((arrival) => {
        // Somebody has gone elsewhere in the meantime.
        if (window.location.href !== from || mine !== turn) return;
        if (arrival === "late") {
          go();
          return;
        }
        document.startViewTransition(() => {
          flushSync(go);
        });
      });
  };
}

/** After a change of page, the focus and the scroll start again at its title. */
export function useFocusOnArrival(page: string | null): void {
  const shown = useRef(page);
  useEffect(() => {
    if (shown.current === page) return undefined;
    shown.current = page;
    window.scrollTo(0, 0);
    let frame = 0;
    let tries = 0;
    const look = (): void => {
      // The title of a page that is still waiting goes away with the wait, and the focus with it.
      const title = document.querySelector<HTMLElement>("h1:not([data-waiting])");
      if (title) {
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
      } else if (tries++ < 120) frame = requestAnimationFrame(look);
    };
    frame = requestAnimationFrame(look);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [page]);
}
