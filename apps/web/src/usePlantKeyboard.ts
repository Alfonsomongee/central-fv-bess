import { useEffect } from "react";
import type { RunData } from "./data/run";
import { nextChapterId, previousChapterId } from "./story/story";
import { stepStory } from "./story/StoryReel";
import { useStoryStore } from "./story/storyStore";

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
}

/**
 * Esc closes what is open (PRODUCT §3.4); ← → move between beats and Re Pág / Av Pág between chapters
 * (PRODUCT §5), except while a control that uses them has focus. Without a run there is no tour to move.
 */
export function usePlantKeyboard(run: RunData | null, directoryOpen: boolean, closeDirectory: () => void): void {
  useEffect(() => {
    if (!run) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "Escape") {
        if (directoryOpen) {
          closeDirectory();
          return;
        }
        const { cutawayBlockId: cut, setCutawayBlockId: setCut, equipment, setEquipment: select } = useStoryStore.getState();
        if (cut !== null) {
          setCut(null);
          return;
        }
        if (equipment !== null) select(null);
        return;
      }
      if (isTyping(e.target)) return;
      // The arrows move the camera while the scene has the focus.
      const onScene = e.target instanceof HTMLCanvasElement;
      const { chapter: c, goToChapter } = useStoryStore.getState();
      if (e.key === "ArrowRight" && !onScene) stepStory(1);
      else if (e.key === "ArrowLeft" && !onScene) stepStory(-1);
      else if (e.key === "PageDown") goToChapter(run, nextChapterId(c));
      else if (e.key === "PageUp") goToChapter(run, previousChapterId(c));
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [run, directoryOpen, closeDirectory]);
}
