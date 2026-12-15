import type { Messages } from "../i18n";

const DAY_KIND_KEYS: ReadonlyMap<string, keyof Messages> = new Map([
  ["today", "dayKindToday"],
  ["observed", "dayKindObserved"],
  ["scheduled", "dayKindScheduled"],
]);

/** Kind of a ledger row in the reader's language; an unknown one is never shown raw. */
export function dayKindLabel(kind: string, t: Messages): string {
  const key = DAY_KIND_KEYS.get(kind);
  if (key !== undefined) return t[key];
  if (import.meta.env.DEV) console.warn(`ledger: unknown day_kind "${kind}"`);
  return "—";
}
