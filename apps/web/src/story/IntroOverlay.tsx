import { useEffect } from "react";
import { useLocation } from "wouter";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { useRunStore } from "../data/store";
import { useLocale, useMessages } from "../i18n";
import { StoryPanel } from "./StoryPanel";
import { sunriseStep } from "./story";
import { prefersReducedMotion, useStoryStore } from "./storyStore";

/** Length of the intro before it hands over to the plant (PRODUCT §4: ≈ 20 s, skippable). */
export const INTRO_MS = 20_000;
/** The intro starts this many quarters before sunrise, so the flight sees the sun come up. */
const INTRO_LEAD_STEPS = 4;

/** `/`: the plant at sunrise, chapter 0 text and one way in (PRODUCT §4, §6 chapter 0). */
export function IntroOverlay({ run, registry }: { run: RunData; registry: Registry }) {
  const t = useMessages();
  const locale = useLocale();
  const [, navigate] = useLocation();
  const plantPath = locale === "en" ? "/en/planta" : "/planta";

  useEffect(() => {
    useRunStore.getState().setStep(Math.max(0, sunriseStep(run) - INTRO_LEAD_STEPS));
    if (prefersReducedMotion()) return;
    useStoryStore.getState().play(run);
    const timer = setTimeout(() => {
      navigate(`${plantPath}?cap=1`);
    }, INTRO_MS);
    return () => {
      clearTimeout(timer);
      useStoryStore.getState().pause();
    };
  }, [run, navigate, plantPath]);

  return (
    <div className="intro">
      <StoryPanel chapter={0} run={run} registry={registry} />
      <a
        className="intro__enter"
        href={`${plantPath}?cap=1`}
        onClick={(e) => {
          e.preventDefault();
          navigate(`${plantPath}?cap=1`);
        }}
      >
        {t.introEnter}
      </a>
    </div>
  );
}
