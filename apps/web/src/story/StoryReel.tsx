import { memo, useEffect, useRef, useState } from "react";
import { useRunStore } from "../data/store";
import { useMessages } from "../i18n";
import { Beat, type BeatContent } from "./Beat";
import { PlinthNotes, type PlinthNote } from "./PlinthNotes";
import { beatCount, CLOSE_CHAPTER, DEFAULT_CHAPTER, neighbourBeat, type Place } from "./story";
import { prefersReducedMotion, useStoryStore } from "./storyStore";
import { wheelStepper, type StepDirection } from "./wheel";

/** The beats of the tour in the order in which they are told: the day and then the year. */
export const REEL: readonly Place[] = Array.from({ length: CLOSE_CHAPTER - DEFAULT_CHAPTER + 1 }, (_, i) => DEFAULT_CHAPTER + i).flatMap(
  (chapter) => Array.from({ length: beatCount(chapter) }, (_, beat) => ({ chapter, beat })),
);

/** Safety net: a programmatic scroll that never reports its target stops holding the observer back. */
const SCROLL_SETTLE_MS = 1500;

const slot = (p: Place): string => `${String(p.chapter)}.${String(p.beat)}`;

export function isReelChapter(id: number): boolean {
  return id >= DEFAULT_CHAPTER && id <= CLOSE_CHAPTER;
}

/**
 * The tour written on the plinth, one beat per screen (ADR 0046). The beat that crosses the middle is the one
 * in force: entering it moves the time and the camera once, so scrolling never drives the scene frame by
 * frame. Keys, the marks of the chart and the wheel over the scene choose a beat and the plinth follows.
 */
export const StoryReel = memo(function StoryReel(content: BeatContent) {
  const t = useMessages();
  const { run, registry } = content;
  const chapter = useStoryStore((s) => s.chapter);
  const beat = useStoryStore((s) => s.beat);
  const here = slot({ chapter, beat });
  const [note, setNote] = useState<PlinthNote | null>(null);
  const reelRef = useRef<HTMLDivElement>(null);
  /** Beat now at the middle of the plinth, as the observer last saw it. */
  const atMiddle = useRef<string | null>(null);
  /** Beat a programmatic scroll is heading to: the ones crossed on the way do not count. */
  const heading = useRef<string | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** The text is on its way to the beat in force, and the reader has not taken it. */
  const sliding = useRef(false);

  useEffect(() => {
    setNote(null);
  }, [here]);

  // Scrolling picks the beat.
  useEffect(() => {
    const root = reelRef.current;
    if (!root) return undefined;
    const free = () => {
      heading.current = null;
      if (settle.current !== null) clearTimeout(settle.current);
      settle.current = null;
    };
    const take = () => {
      sliding.current = false;
      free();
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const { chapter: c, beat: b } = (entry.target as HTMLElement).dataset;
          const place = { chapter: Number(c), beat: Number(b) };
          atMiddle.current = slot(place);
          if (heading.current !== null) {
            if (slot(place) === heading.current) free();
            continue;
          }
          const story = useStoryStore.getState();
          if (slot(place) !== slot(story) && !story.playing) story.goToBeat(run, place);
        }
      },
      // A one-pixel line across the middle of the plinth.
      { root, rootMargin: "-50% 0px -50% 0px", threshold: 0 },
    );
    for (const el of root.querySelectorAll<HTMLElement>("[data-beat]")) observer.observe(el);
    const push = wheelStepper((direction) => {
      stepStory(direction);
    });
    // One notch is one beat; a beat taller than the plinth (large text, zoom) scrolls as any text does.
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      const tall = [...root.querySelectorAll<HTMLElement>("[data-beat]")].some((el) => el.offsetHeight > root.clientHeight + 2);
      if (tall) {
        take();
        return;
      }
      e.preventDefault();
      push(e);
    };
    root.addEventListener("wheel", onWheel, { passive: false });
    root.addEventListener("touchstart", take, { passive: true });
    return () => {
      observer.disconnect();
      root.removeEventListener("wheel", onWheel);
      root.removeEventListener("touchstart", take);
    };
  }, [run]);

  // The beat, wherever it was chosen from, comes into view.
  useEffect(() => {
    const root = reelRef.current;
    if (!root || !isReelChapter(chapter) || atMiddle.current === here) return;
    const section = root.querySelector<HTMLElement>(`[data-slot="${here}"]`);
    if (!section) return;
    const order = REEL.map(slot);
    const from = atMiddle.current;
    // The next one slides; a jump, the first placement and reduced motion cut.
    const smooth = from !== null && Math.abs(order.indexOf(from) - order.indexOf(here)) === 1 && !prefersReducedMotion();
    heading.current = here;
    if (settle.current !== null) clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      heading.current = null;
    }, SCROLL_SETTLE_MS);
    sliding.current = Math.abs(root.scrollTop - section.offsetTop) > 1;
    root.scrollTo({ top: section.offsetTop, behavior: smooth ? "smooth" : "auto" });
    // From a mark of the chart, the keyboard follows the reader into the text.
    if (document.activeElement instanceof HTMLElement && document.activeElement.classList.contains("ruler__mark")) {
      section.querySelector<HTMLElement>(".beat__title")?.focus({ preventScroll: true });
    }
  }, [chapter, here]);

  // The beats change height when the letters or the year arrive, when the readings take another line and when the
  // phone is turned. The text keeps its distance to the beat in force. The distance is set and not added to: the
  // browser snaps again by itself after some of those changes, and adding would count them twice.
  useEffect(() => {
    const root = reelRef.current;
    const section = root?.querySelector<HTMLElement>(`[data-slot="${here}"]`);
    if (!root || !section) return undefined;
    let top = section.offsetTop;
    let distance = root.scrollTop - top;
    const onScroll = () => {
      // The beats have moved and the browser has snapped already: what changed is their place, not the distance.
      if (section.offsetTop !== top) return;
      distance = root.scrollTop - top;
      if (Math.abs(distance) <= 1) sliding.current = false;
    };
    const observer = new ResizeObserver(() => {
      if (section.offsetTop === top) return;
      top = section.offsetTop;
      root.scrollTo({ top: top + distance, behavior: "instant" });
      // That stopped the slide to this beat, if there was one: it goes on to where the beat is now.
      if (sliding.current) root.scrollTo({ top, behavior: prefersReducedMotion() ? "instant" : "smooth" });
    });
    root.addEventListener("scroll", onScroll, { passive: true });
    for (const el of root.querySelectorAll("[data-beat]")) observer.observe(el);
    return () => {
      root.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, [here]);

  useEffect(
    () => () => {
      if (settle.current !== null) clearTimeout(settle.current);
    },
    [],
  );

  return (
    <>
      <div className="reel" ref={reelRef} aria-label={t.chapterMarks} role="region">
        {REEL.map((place) => (
          <div key={slot(place)} className="reel__slot" data-slot={slot(place)} data-chapter={place.chapter} data-beat={place.beat}>
            <Beat place={place} content={content} active={slot(place) === here} note={note} onNote={setNote} />
          </div>
        ))}
      </div>
      <PlinthNotes note={note} registry={registry} onClose={() => { setNote(null); }} />
    </>
  );
});

/** One beat forward or back from where the story is. Returns whether there was one. */
export function stepStory(direction: StepDirection): boolean {
  const story = useStoryStore.getState();
  const run = useRunStore.getState().run;
  const next = neighbourBeat(story, direction);
  if (!next || !run) return false;
  story.goToBeat(run, next);
  return true;
}
