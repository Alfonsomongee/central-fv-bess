import { useEffect, type RefObject } from "react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** Focusable descendants of a container, in DOM order. */
export function focusableIn(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.hasAttribute("inert"));
}

/** Next element for Tab / Shift+Tab inside a trap: wraps at both ends. */
export function nextInTrap(items: readonly HTMLElement[], current: Element | null, backwards: boolean): HTMLElement | null {
  if (items.length === 0) return null;
  const i = current ? items.indexOf(current as HTMLElement) : -1;
  if (backwards) return i <= 0 ? (items[items.length - 1] ?? null) : null;
  return i === items.length - 1 || i < 0 ? (items[0] ?? null) : null;
}

/**
 * Focus management of a panel (DESIGN §8, PRODUCT §3.4): focus moves into it when it opens and
 * back to what had it when it closes. With `trap`, Tab cycles inside (modal dialog).
 * `initial` is focused on open, else the panel itself (it needs `tabIndex={-1}`).
 */
export function useDialogFocus(
  ref: RefObject<HTMLElement | null>,
  { trap = false, initial }: { trap?: boolean; initial?: RefObject<HTMLElement | null> } = {},
): void {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    (initial?.current ?? root).focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (!trap || e.key !== "Tab") return;
      const target = nextInTrap(focusableIn(root), document.activeElement, e.shiftKey);
      if (target) {
        e.preventDefault();
        target.focus();
      }
    };
    root.addEventListener("keydown", onKey);
    return () => {
      root.removeEventListener("keydown", onKey);
      // Give focus back only if it is still inside the closing panel (or lost to <body>).
      const active = document.activeElement;
      const lost = active === null || active === document.body || root.contains(active);
      if (lost && opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [ref, trap, initial]);
}
