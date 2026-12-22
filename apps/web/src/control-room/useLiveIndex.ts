import { useEffect, useState } from "react";
import { isCheckDue, loadLiveIndex, type LiveIndex } from "../data/live";
import { localDate } from "../data/localDate";
import type { DayContext } from "./shownDay";

const TICK_MS = 60_000;

/**
 * The index of the real days, kept up to date while somebody is looking at the page (C6): it is
 * read again now and then, on coming back to the tab and when the local day changes. A failed
 * check keeps the last good index. `now` moves with it, so what depends on the time can expire.
 */
export function useLiveIndex(): {
  readonly live: DayContext["live"];
  readonly now: Date;
  readonly today: string;
} {
  const [live, setLive] = useState<DayContext["live"]>({ status: "loading", index: null });
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let request = new AbortController();
    let last = new Date();
    let index: LiveIndex | null = null;

    const check = (at: Date) => {
      last = at;
      request.abort();
      request = new AbortController();
      const { signal } = request;
      loadLiveIndex(undefined, signal).then(
        (answer) => {
          if (signal.aborted) return;
          index = answer;
          setLive({ status: "ready", index });
        },
        () => {
          if (!signal.aborted && index === null) setLive({ status: "error", index });
        },
      );
    };
    const look = (returned: boolean) => {
      if (document.visibilityState !== "visible") return;
      const at = new Date();
      setNow(at);
      if (isCheckDue(last, at, returned, index?.timeZone ?? "UTC")) check(at);
    };
    const tick = () => {
      look(false);
    };
    const comeBack = () => {
      look(true);
    };

    check(last);
    const timer = setInterval(tick, TICK_MS);
    document.addEventListener("visibilitychange", comeBack);
    window.addEventListener("focus", comeBack);
    return () => {
      request.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", comeBack);
      window.removeEventListener("focus", comeBack);
    };
  }, []);

  return { live, now, today: localDate(now, live.index?.timeZone ?? "UTC") };
}
