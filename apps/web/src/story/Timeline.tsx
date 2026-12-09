import type { RunData } from "../data/run";
import { useMessages } from "../i18n";
import { PLAYBACK_SPEED } from "./playback";
import { CHAPTERS, chapterStep, DEFAULT_CHAPTER, EVENT_CHAPTER, LAST_CHAPTER } from "./story";
import { useStoryStore } from "./storyStore";

/**
 * Two of the five persistent control groups (PRODUCT §3.2): previous/next chapter (`chapters`),
 * and the timeline of the day with play/pause (`timeline`).
 */
export function Timeline({
  run,
  step,
  chapter,
  showChapters = true,
}: {
  run: RunData;
  step: number;
  chapter: number;
  showChapters?: boolean;
}) {
  const t = useMessages();
  const playing = useStoryStore((s) => s.playing);
  const { goToChapter, scrubTo, play, pause } = useStoryStore.getState();
  const last = run.steps - 1;
  const marks = CHAPTERS.filter((c) => c.manifestKey !== null).map((c) => ({ id: c.id, step: chapterStep(run, c.id) }));
  const isEventChapter = chapter === EVENT_CHAPTER;
  const startLabel = run.localTime[0] ?? "";
  const endLabel = run.localTime[last] ?? "";
  return (
    <div className="timeline">
      {showChapters && (
        <div className="timeline__group" data-control="chapters">
          <button
            type="button"
            className="timeline__button"
            aria-label={t.previousChapter}
            disabled={chapter <= DEFAULT_CHAPTER}
            onClick={() => {
              goToChapter(run, Math.max(DEFAULT_CHAPTER, chapter - 1));
            }}
          >
            ◀
          </button>
          <button
            type="button"
            className="timeline__button"
            aria-label={t.nextChapter}
            disabled={chapter >= LAST_CHAPTER}
            onClick={() => {
              goToChapter(run, chapter + 1);
            }}
          >
            ▶
          </button>
        </div>
      )}
      <div className="timeline__group timeline__group--grow" data-control="timeline">
        <span className="timeline__bound" aria-hidden="true">
          {startLabel}
        </span>
        <div className={showChapters ? "timeline__track" : "timeline__track timeline__track--plain"}>
          <input
            className="timeline__range"
            type="range"
            min={0}
            max={last}
            step={1}
            value={step}
            aria-label={t.timeline}
            aria-valuetext={run.localTime[step]}
            onChange={(e) => {
              scrubTo(run, Number(e.currentTarget.value));
            }}
          />
          {showChapters && (
            <ol
              className={isEventChapter ? "timeline__marks timeline__marks--event" : "timeline__marks"}
              aria-label={t.chapterMarks}
            >
              {marks.map((m) => (
                <li
                  key={m.id}
                  className={!isEventChapter && m.id === chapter ? "timeline__mark timeline__mark--current" : "timeline__mark"}
                  style={{ left: `${String((m.step / last) * 100)}%` }}
                >
                  {m.id}
                </li>
              ))}
            </ol>
          )}
        </div>
        <span className="timeline__bound" aria-hidden="true">
          {endLabel}
        </span>
        <button
          type="button"
          className="timeline__button timeline__play"
          aria-pressed={playing}
          onClick={() => {
            if (playing) pause();
            else play(run);
          }}
        >
          {playing ? t.pause : t.play}
          <span className="timeline__speed">{t.speedFactor.replace("{speed}", String(PLAYBACK_SPEED))}</span>
        </button>
      </div>
    </div>
  );
}
