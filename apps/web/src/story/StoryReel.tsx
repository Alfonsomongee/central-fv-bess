import { memo, useEffect, useRef } from "react";
import type { EventData } from "../data/event";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import type { YearData } from "../data/year";
import { useMessages } from "../i18n";
import { CLOSE_CHAPTER, DEFAULT_CHAPTER } from "./story";
import { StoryPanel } from "./StoryPanel";
import { prefersReducedMotion, useStoryStore } from "./storyStore";

/** The chapters that scroll, one screen each (ADR 0041): the four steps of the day and the closing. */
export const REEL_CHAPTERS: readonly number[] = Array.from(
  { length: CLOSE_CHAPTER - DEFAULT_CHAPTER + 1 },
  (_, i) => DEFAULT_CHAPTER + i,
);

/** Safety net: a programmatic scroll that never reports its target stops holding the observer back. */
const SCROLL_SETTLE_MS = 1500;

export function isReelChapter(id: number): boolean {
  return id >= DEFAULT_CHAPTER && id <= CLOSE_CHAPTER;
}

/**
 * The tour as a column of sections, one per chapter (ADR 0041). The section that crosses the middle
 * of the column is the active chapter: entering it moves time and camera once, as the old buttons
 * did, so scrolling never drives the scene frame by frame. Keys, the ruler marks and the closing's
 * buttons still call `goToChapter`; the column then scrolls to that section.
 */
export const StoryReel = memo(function StoryReel({
  run,
  registry,
  event,
  year,
  yearStatus,
  directoryCount,
  onOpenDirectory,
  hidden = false,
}: {
  run: RunData;
  registry: Registry;
  event: EventData | null;
  year: YearData | null;
  yearStatus: "idle" | "loading" | "ready" | "error";
  directoryCount: number | null;
  onOpenDirectory: () => void;
  /** Hides the reel without unmounting it while a side panel is open so focus triggers stay connected. */
  hidden?: boolean;
}) {
  const t = useMessages();
  const chapter = useStoryStore((s) => s.chapter);
  const reelRef = useRef<HTMLDivElement>(null);
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;
  /** Chapter of the section now at the middle of the column, as the observer last saw it. */
  const atMiddle = useRef<number | null>(null);
  /** Chapter a programmatic scroll is heading to: sections crossed on the way do not count. */
  const heading = useRef<number | null>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Scrolling picks the chapter.
  useEffect(() => {
    const root = reelRef.current;
    if (!root) return undefined;
    const cancelSettle = () => {
      heading.current = null;
      if (settleTimer.current !== null) {
        clearTimeout(settleTimer.current);
        settleTimer.current = null;
      }
    };
    const observer = new IntersectionObserver(
      (entries) => {
        if (hiddenRef.current) return;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = Number((entry.target as HTMLElement).dataset.chapter);
          atMiddle.current = id;
          if (heading.current !== null) {
            if (id === heading.current) cancelSettle();
            continue;
          }
          const store = useStoryStore.getState();
          if (id !== store.chapter && !store.playing) store.goToChapter(run, id);
        }
      },
      // A one-pixel line across the middle of the column.
      { root, rootMargin: "-50% 0px -50% 0px", threshold: 0 },
    );
    for (const el of root.querySelectorAll<HTMLElement>("[data-chapter]")) observer.observe(el);
    root.addEventListener("wheel", cancelSettle, { passive: true });
    root.addEventListener("touchstart", cancelSettle, { passive: true });
    return () => {
      observer.disconnect();
      root.removeEventListener("wheel", cancelSettle);
      root.removeEventListener("touchstart", cancelSettle);
    };
  }, [run]);

  // The chapter, wherever it was chosen from, brings its section into view.
  useEffect(() => {
    const root = reelRef.current;
    if (!root || hidden || !isReelChapter(chapter) || atMiddle.current === chapter) return;
    const section = root.querySelector<HTMLElement>(`[data-chapter="${String(chapter)}"]`);
    if (!section) return;
    const from = atMiddle.current;
    // One step away flies; a jump, the first placement and reduced motion cut.
    const smooth = from !== null && Math.abs(from - chapter) === 1 && !prefersReducedMotion();
    heading.current = chapter;
    if (settleTimer.current !== null) clearTimeout(settleTimer.current);
    settleTimer.current = setTimeout(() => {
      heading.current = null;
    }, SCROLL_SETTLE_MS);
    root.scrollTo({ top: section.offsetTop, behavior: smooth ? "smooth" : "auto" });
    // From a ruler mark, the keyboard follows the reader into the section (ADR 0041 §6).
    if (document.activeElement instanceof HTMLElement && document.activeElement.classList.contains("ruler__mark")) {
      section.querySelector<HTMLElement>(".story__title")?.focus({ preventScroll: true });
    }
  }, [chapter, hidden]);

  useEffect(
    () => () => {
      if (settleTimer.current !== null) clearTimeout(settleTimer.current);
    },
    [],
  );

  return (
    <div
      className={hidden ? "story-reel story-reel--hidden" : "story story--tour story-reel"}
      ref={reelRef}
      aria-label={t.chapterMarks}
      aria-hidden={hidden || undefined}
      inert={hidden || undefined}
      role="region"
    >
      {REEL_CHAPTERS.map((id) => (
        <div key={id} className="story-reel__slot" data-chapter={id}>
          <StoryPanel
            variant="section"
            active={!hidden && id === chapter}
            chapter={id}
            run={run}
            registry={registry}
            event={event}
            year={year}
            yearStatus={yearStatus}
            directoryCount={directoryCount}
            onOpenDirectory={onOpenDirectory}
          />
        </div>
      ))}
    </div>
  );
});
