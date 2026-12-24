/** Turns the wheel, or two fingers on a trackpad, into single steps of the story. */

/** Travel in pixels that counts as the wish to move on. */
const TRAVEL_PX = 60;
/** A pause this long starts a new gesture. */
const PAUSE_MS = 180;
/** The inertia of a trackpad may last longer than this only if the visitor keeps pushing. */
const HOLD_MS = 1100;
const LINE_PX = 32;

export type StepDirection = 1 | -1;

export function wheelStepper(onStep: (direction: StepDirection) => void): (e: Pick<WheelEvent, "deltaY" | "deltaMode" | "timeStamp">) => void {
  let travel = 0;
  let last = -Infinity;
  let stepped = -Infinity;
  return ({ deltaY, deltaMode, timeStamp }) => {
    const fresh = timeStamp - last > PAUSE_MS;
    last = timeStamp;
    if (fresh) {
      travel = 0;
      stepped = -Infinity;
    }
    if (timeStamp - stepped < HOLD_MS) return;
    travel += deltaMode === 0 ? deltaY : deltaY * LINE_PX;
    if (Math.abs(travel) < TRAVEL_PX) return;
    onStep(travel > 0 ? 1 : -1);
    travel = 0;
    stepped = timeStamp;
  };
}
