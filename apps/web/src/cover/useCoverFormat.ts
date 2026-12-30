import { useSyncExternalStore } from "react";
import { WIDE_QUERY, type CoverFormat } from "./frameList";

const query = (): MediaQueryList => window.matchMedia(WIDE_QUERY);
const subscribe = (onChange: () => void): (() => void) => {
  const mq = query();
  mq.addEventListener("change", onChange);
  return () => {
    mq.removeEventListener("change", onChange);
  };
};

/** Which of the two pictures of the cover this window gets: the same question that the HTML asks for the first one. */
export const useCoverFormat = (): CoverFormat => useSyncExternalStore(subscribe, () => (query().matches ? "wide" : "tall"), () => "tall");
