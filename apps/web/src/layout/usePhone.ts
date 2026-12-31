import { useSyncExternalStore } from "react";

const PHONE_QUERY = "(max-width: 767px)";
/** A window too low to put the plinth under the scene: stage.css sets them side by side. */
const LOW_QUERY = "(min-width: 560px) and (max-height: 560px)";

/** A chart too short for two hour labels side by side: a tablet or less, or a phone on its side (DESIGN §4). */
const NARROW_AXIS_QUERY = `(max-width: 900px), ${LOW_QUERY}`;

const matches = (query: string) => (): boolean => window.matchMedia(query).matches;

const subscribe =
  (query: string) =>
  (onChange: () => void): (() => void) => {
    const mq = window.matchMedia(query);
    mq.addEventListener("change", onChange);
    return () => {
      mq.removeEventListener("change", onChange);
    };
  };

const phone = { subscribe: subscribe(PHONE_QUERY), matches: matches(PHONE_QUERY) };
const smallStage = { subscribe: subscribe(`${PHONE_QUERY}, ${LOW_QUERY}`), matches: matches(`${PHONE_QUERY}, ${LOW_QUERY}`) };
const narrowAxis = { subscribe: subscribe(NARROW_AXIS_QUERY), matches: matches(NARROW_AXIS_QUERY) };

/** True on a phone-width viewport (the `<= 767px` breakpoint of global.css); follows rotation and resizing. */
export function usePhone(): boolean {
  return useSyncExternalStore(phone.subscribe, phone.matches, () => false);
}

/** True where the stage has no room for a panel beside the plinth: on a phone, upright or on its side. */
export function useSmallStage(): boolean {
  return useSyncExternalStore(smallStage.subscribe, smallStage.matches, () => false);
}

/** True where the hour under the needle would run into its neighbour unless that one gives way. */
export function useNarrowAxis(): boolean {
  return useSyncExternalStore(narrowAxis.subscribe, narrowAxis.matches, () => false);
}
