import type { Messages } from "../i18n";

const DAY_KIND_KEYS: ReadonlyMap<string, keyof Messages> = new Map([
  ["today", "dayKindToday"],
  ["observed", "dayKindObserved"],
  ["scheduled", "dayKindScheduled"],
]);

export interface DayKindContext {
  readonly dateLocal?: string | undefined;
  readonly latestDate?: string | undefined;
}

/** Kind of a ledger row in the reader's language; an unknown one is never shown raw. */
export function dayKindLabel(kind: string, t: Messages, ctx?: DayKindContext): string {
  if (kind === "today" && ctx?.dateLocal && ctx.latestDate && ctx.dateLocal < ctx.latestDate) {
    return t.dayKindPartial;
  }
  const key = DAY_KIND_KEYS.get(kind);
  return key !== undefined ? t[key] : "—";
}
