import { useCallback } from "react";

/**
 * Callback ref that publishes an element's rendered height as a CSS custom property on the
 * document root, so fixed overlays can stack against bars whose height depends on wrapping
 * (topbar, HUD). Works for conditionally mounted elements (React 19 ref cleanup).
 */
export function useLiveHeightVar(cssVar: `--${string}`): (el: HTMLElement | null) => (() => void) | undefined {
  return useCallback(
    (el: HTMLElement | null) => {
      if (!el) return undefined;
      const root = document.documentElement;
      const publish = () => {
        root.style.setProperty(cssVar, `${String(Math.ceil(el.getBoundingClientRect().height))}px`);
      };
      publish();
      const ro = new ResizeObserver(publish);
      ro.observe(el);
      return () => {
        ro.disconnect();
        root.style.removeProperty(cssVar);
      };
    },
    [cssVar],
  );
}
