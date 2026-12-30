import { useEffect } from "react";
import { useEventStore } from "./data/event";
import { publishedRunSource } from "./data/run";
import { useSceneData } from "./data/sceneData";
import { useRunStore } from "./data/store";
import { useYearStore } from "./data/yearStore";
import { BALANCE_CHAPTER, CLOSE_CHAPTER, EVENT_CHAPTER } from "./story/story";
import { useStoryStore } from "./story/storyStore";

/** The files behind the scene and the tour: each one is asked for when the story gets to what it tells. The cover needs none of them until its scene is `wanted`. */
export function usePlantData(intro: boolean, wanted: boolean) {
  const runStatus = useRunStore((s) => s.status);
  const run = useRunStore((s) => s.run);
  const loadRun = useRunStore((s) => s.load);
  const sceneStatus = useSceneData((s) => s.status);
  const layout = useSceneData((s) => s.layout);
  const registry = useSceneData((s) => s.registry);
  const catalogue = useSceneData((s) => s.equipment);
  const loadScene = useSceneData((s) => s.load);
  const eventStatus = useEventStore((s) => s.status);
  const event = useEventStore((s) => s.event);
  const loadEvent = useEventStore((s) => s.load);
  const year = useYearStore((s) => s.year);
  const yearStatus = useYearStore((s) => s.status);
  const loadYear = useYearStore((s) => s.load);
  const chapter = useStoryStore((s) => s.chapter);

  useEffect(() => {
    if (!wanted) return;
    void loadScene();
    void loadRun(publishedRunSource());
  }, [wanted, loadScene, loadRun]);

  useEffect(() => {
    if (!intro && chapter === EVENT_CHAPTER) void loadEvent();
  }, [intro, chapter, loadEvent]);

  useEffect(() => {
    // The closing is a section of the scrolling column (ADR 0041): read the year once the balance is in view,
    // never when jumping directly to the grid annex.
    if (!intro && chapter >= BALANCE_CHAPTER && chapter <= CLOSE_CHAPTER) void loadYear();
  }, [intro, chapter, loadYear]);

  return { runStatus, run, loadRun, sceneStatus, layout, registry, catalogue, loadScene, eventStatus, event, loadEvent, year, yearStatus, loadYear };
}
