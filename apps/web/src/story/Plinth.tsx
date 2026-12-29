import { useState } from "react";
import type { Pigment } from "@vega/ui-tokens";
import { useMessages } from "../i18n";
import { Beat, type BeatContent } from "./Beat";
import { PlinthNotes, type PlinthNote } from "./PlinthNotes";
import { StoryReel, stepStory } from "./StoryReel";
import { StoryValues } from "./StoryValues";
import { BALANCE_CHAPTER, CLOSE_CHAPTER, counterfactualBeat, EVENT_CHAPTER, hasCounterfactual, neighbourBeat } from "./story";
import { useStoryStore } from "./storyStore";

/** Pigment of the plinth: the one of who leads the beat. The balance and the year leave the wall bare. */
export function plinthPaint(chapter: number, beat: number): Pigment | "bare" {
  if (hasCounterfactual(chapter) && beat === counterfactualBeat(chapter)) return "lost";
  if (chapter === 1) return "sun";
  // What the annex paints large is what the battery gives.
  if (chapter === 2 || chapter === EVENT_CHAPTER) return "battery";
  if (chapter === 3) return "night";
  return "bare";
}

/** The annex is one beat outside the reel: its terms and its sources open over the scene, as in the tour. */
function AnnexBeat({ content }: { content: BeatContent }) {
  const [note, setNote] = useState<PlinthNote | null>(null);
  return (
    <>
      <Beat place={{ chapter: EVENT_CHAPTER, beat: 0 }} content={content} active note={note} onNote={setNote} />
      <PlinthNotes note={note} registry={content.registry} onClose={() => { setNote(null); }} />
    </>
  );
}

/** The painted foot of the screen, where the tour is written: the beat, the readings of the instant and the way on. */
export function Plinth(content: BeatContent) {
  const t = useMessages();
  const chapter = useStoryStore((s) => s.chapter);
  const beat = useStoryStore((s) => s.beat);
  const paint = plinthPaint(chapter, beat);
  const more = neighbourBeat({ chapter, beat }, 1) !== null && chapter !== EVENT_CHAPTER;
  // The balance and the year speak of whole periods: the readings of an instant add nothing to them.
  const instant = chapter < BALANCE_CHAPTER;
  return (
    <div className="plinth" data-paint={paint} data-instant={instant || undefined}>
      {chapter === EVENT_CHAPTER ? (
        <AnnexBeat content={content} />
      ) : (
        <StoryReel {...content} />
      )}
      {chapter !== EVENT_CHAPTER && (
        <div className="plinth__side">
          {instant && <StoryValues run={content.run} registry={content.registry} />}
          {more && chapter < CLOSE_CHAPTER && (
            <button
              type="button"
              className="plinth__next"
              data-control="next"
              onClick={() => {
                stepStory(1);
              }}
            >
              {t.storyNext}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
