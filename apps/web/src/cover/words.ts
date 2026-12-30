/** What the cover says at each moment: only which text it is; the texts are in the dictionaries. */
import type { Messages } from "../i18n";
import type { Hold } from "./gesture";
import { bessMwAt, isWorthless, outcomeOf, planOf, socAt, soldUntil, type HoldDay, type Verdict } from "./holdPlans";

/** Points of charge under the highest one at which the battery already counts as full. */
const NEARLY_FULL_PCT = 0.1; // check-no-domain-literals: allow (tolerance of a comparison; it is not a value of the plant)

/** Quarters of the day after the sale that are worth a sentence: fewer go by before it can be read. */
const WORTH_SAYING = 8;

const ENDINGS = {
  kept: "coverKept",
  wasted: "coverWasted",
  early: "coverEarly",
  good: "coverGood",
  best: "coverBest",
  leftover: "coverLeftover",
} as const satisfies Record<Verdict, keyof Messages>;

const isFull = (day: HoldDay, at: number): boolean => socAt(day, planOf(day, day.end), at) >= day.fullSocPct - NEARLY_FULL_PCT;

/** The sentence over the chart. */
export function sentenceOf(day: HoldDay, hold: Hold): keyof Messages {
  if (hold.phase === "idle") return "coverIdle";
  if (hold.release !== null) {
    if (hold.phase === "closed") return ENDINGS[outcomeOf(day, hold.release).verdict];
    const sold = soldUntil(day, planOf(day, hold.release));
    if (hold.at >= sold && day.end - sold >= WORTH_SAYING) return "coverSold";
    return isWorthless(day, Math.max(hold.at, hold.release)) ? "coverSellingWorthless" : "coverSelling";
  }
  if (!isFull(day, hold.at)) return hold.latched ? "coverStoringTap" : "coverStoring";
  if (isWorthless(day, hold.at)) return "coverFull";
  // With a price worth selling at, no sun delivered means that there is none.
  const sun = planOf(day, day.end).p_pv_mw[Math.floor(hold.at) - day.start] ?? 0;
  return sun > 0 ? "coverRising" : "coverDark";
}

/** What the button says that it does. */
export function buttonOf(day: HoldDay, hold: Hold): keyof Messages {
  if (hold.phase === "idle") return "coverHold";
  if (hold.phase === "closed") return "coverAgain";
  if (hold.phase === "paused") return "coverPaused";
  if (hold.release !== null) return bessMwAt(day, planOf(day, hold.release), Math.max(hold.at, hold.release)) > 0 ? "coverSellingNow" : "coverEmpty";
  if (hold.latched) return "coverTapToSell";
  return isFull(day, hold.at) ? "coverLetGo" : "coverStoringNow";
}
