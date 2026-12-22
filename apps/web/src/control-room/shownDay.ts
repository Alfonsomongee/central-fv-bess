/** Which day the control room shows, from the link, the index of the real days and the archive. */
import { archivedRunSource, type ArchiveIndex } from "../data/archive";
import { isRealDayKind, liveRunSource, pickPreferredRealDay, usableRealDay, type DaySource, type LiveIndex } from "../data/live";
import { isCalendarDate } from "../data/localDate";
import { PUBLISHED_RUN_DATE, publishedRunSource, type RunSource } from "../data/run";

type DateChoice = `${number}-${number}-${number}`;
/** What the link or the person asks for: one of the four days, or a date. */
export type DayChoice = DaySource | DateChoice;
export type ShownDay = DaySource | "archived";

/** Why a date cannot be opened. */
export type DayNotice =
  | "invalid_date"
  | "future_date"
  | "not_archived"
  | "no_manifest"
  | "archive_unreachable";

/** Why the tour's day stands in for the real day asked for. */
export type DayFallback = "live_unreachable" | "day_unavailable";

export type DayView =
  | { readonly state: "waiting"; readonly needsArchive: boolean }
  | { readonly state: "run"; readonly day: ShownDay; readonly source: RunSource; readonly fallback: DayFallback | null }
  | { readonly state: "notice"; readonly notice: DayNotice };

export interface DayContext {
  readonly choice: DayChoice | null;
  readonly live: { readonly status: "loading" | "ready" | "error"; readonly index: LiveIndex | null };
  readonly archive: { readonly status: "idle" | "error" | "ready"; readonly index: ArchiveIndex | null };
  readonly registryHash: string | null;
  readonly topologyHash: string | null;
  /** Local date of the plant now. */
  readonly today: string;
}

const DATE_LIKE = /^\d+-\d+-\d+$/;

export function isDateChoice(choice: string | null): choice is DateChoice {
  return choice !== null && DATE_LIKE.test(choice);
}

/** `?day=` of `/operacion`; `null` when it is missing or says nothing. */
export function parseDayChoice(search: string): DayChoice | null {
  const day = new URLSearchParams(search).get("day");
  if (day === "extreme" || isRealDayKind(day) || isDateChoice(day)) return day;
  return null;
}

/** Which day a loaded run is. */
export function dayOf(source: RunSource): ShownDay {
  const [place, name = null] = source.slot.split("/");
  if (place === "archive") return "archived";
  return isRealDayKind(name) ? name : "extreme";
}

const WAITING: DayView = { state: "waiting", needsArchive: false };

function tourDay(fallback: DayFallback | null): DayView {
  return { state: "run", day: "extreme", source: publishedRunSource(), fallback };
}

function archivedDay(date: DateChoice, { archive, today }: DayContext): DayView {
  if (archive.status === "error") return { state: "notice", notice: "archive_unreachable" };
  if (archive.index === null) return { state: "waiting", needsArchive: true };
  const source = archivedRunSource(archive.index, date);
  if (typeof source !== "string") return { state: "run", day: "archived", source, fallback: null };
  return { state: "notice", notice: source === "not_archived" && date > today ? "future_date" : source };
}

export function resolveDay(context: DayContext): DayView {
  const { choice, live, registryHash, topologyHash } = context;
  if (choice === "extreme" || choice === PUBLISHED_RUN_DATE) return tourDay(null);
  if (isDateChoice(choice) && !isCalendarDate(choice)) return { state: "notice", notice: "invalid_date" };
  if (live.status === "loading") return WAITING;
  const { index } = live;
  if (index === null) return isDateChoice(choice) ? archivedDay(choice, context) : tourDay("live_unreachable");
  if (registryHash === null || topologyHash === null) return WAITING;

  const kind = isDateChoice(choice)
    ? (index.runs.find((r) => r.available && r.date === choice)?.kind ?? null)
    : (choice ?? pickPreferredRealDay(index, registryHash, topologyHash));
  const entry = kind === null ? null : usableRealDay(index, kind, registryHash, topologyHash);
  if (entry !== null) return { state: "run", day: entry.kind, source: liveRunSource(entry, index), fallback: null };
  if (isDateChoice(choice)) return archivedDay(choice, context);
  return tourDay(choice === null ? null : "day_unavailable");
}
