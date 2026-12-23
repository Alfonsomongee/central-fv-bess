/** Work that can wait until the browser has nothing better to do, such as reading ahead what comes next. */

/** Without `requestIdleCallback` (Safari) a short wait leaves the first frames alone. */
const FALLBACK_DELAY_MS = 500;

function savesData(): boolean {
  const { connection } = navigator as Navigator & { readonly connection?: { readonly saveData?: boolean } };
  return connection?.saveData === true;
}

/** Runs `task` once the browser is idle, unless the reader asks to save data. Returns how to cancel it. */
export function whenIdle(task: () => void): () => void {
  if (savesData()) return () => undefined;
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(task);
    return () => {
      cancelIdleCallback(id);
    };
  }
  const id = setTimeout(task, FALLBACK_DELAY_MS);
  return () => {
    clearTimeout(id);
  };
}
