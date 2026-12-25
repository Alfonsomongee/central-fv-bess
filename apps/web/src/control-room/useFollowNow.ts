import { useCallback, useEffect, useRef, useState } from "react";
import { nowPosition } from "../data/live";
import type { RunData } from "../data/run";
import { setPlayheadImmediate, subscribePlayhead } from "../data/store";
import { useStoryStore } from "../story/storyStore";
import { parseStoryQuery } from "../story/urlState";

/**
 * Today's plant goes with the clock (ADR 0015) until somebody takes the time, by dragging it or playing the
 * day; `follow` gives it back. A link with a time opens at that time and does not follow.
 */
export function useFollowNow(run: RunData | null, now: Date) {
  const position = run ? nowPosition(run, now) : null;
  const [following, setFollowing] = useState(() => parseStoryQuery(window.location.search).t === null);
  const placing = useRef(false);

  useEffect(() => {
    if (!following || !run || position === null) return undefined;
    placing.current = true;
    useStoryStore.getState().scrubTo(run, Math.floor(position));
    setPlayheadImmediate(position, run.steps);
    placing.current = false;
    return subscribePlayhead(() => {
      if (!placing.current) setFollowing(false);
    });
  }, [following, run, position]);

  const follow = useCallback(() => {
    setFollowing(true);
  }, []);
  return { nowStep: position === null ? null : Math.floor(position), following: following && position !== null, follow };
}
