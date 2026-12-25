/**
 * Keeps the pace of the picture: when frames arrive late the scene is drawn with fewer pixels, and with all
 * of them again when the camera rests. It never changes what is in the picture, so nothing flickers.
 * A browser that saves battery delivers half the frames whatever the picture costs: fewer pixels would only
 * blur it, so if halving them gains nothing the scale goes back.
 */
export interface Pace {
  /** Milliseconds of a frame that is on time. */
  readonly budgetMs: number;
  readonly least: number;
}

const SAMPLES = 14;
/** Seconds before trying again a resolution that was too much. */
const PATIENCE = 12;
/** The same once the pixels turned out not to be the cause. */
const ACQUITTED = 30;
/** Share of the pixels under which their cost must have shown, and what the frame must have gained by then. */
const PROOF = 0.56;
const GAIN = 0.92;
/** Milliseconds from which the page was stopped, and not slow. */
const PAUSE = 1200;
/**
 * Times the budget from which the scene asks for too much: with the least resolution, and when the pixels are not
 * the cause. A browser that saves battery doubles the time of every frame, and that is not a reason to come down.
 */
const HEAVY = { floor: 1.3, acquitted: 2.5 } as const;

/** Refreshes of the screen that are looked at to know its pace, and the one that is taken: the late ones are longer. */
const REFRESHES = 24;
const QUICK = 0.25;
/**
 * A screen of 90 or 100 Hz cannot show a frame every 16.7 ms: only every 11 or 22, or every 10 or 20. Up to this
 * many times the budget, the next refresh after it is on time too.
 */
const NEXT_REFRESH = 1.35;

export class Governor {
  scale = 1;
  private readonly refreshes: number[] = [];
  private pace: Pace;
  private readonly window: number[] = [];
  private ceiling = 1;
  private sinceDrop = Infinity;
  /** Scale and typical frame when the descent began. */
  private start: readonly [number, number] | null = null;
  private acquitted = 0;
  /** Frames are late and fewer pixels do not help, or there are none left to give. */
  heavy = false;

  constructor(pace: Pace) {
    this.pace = pace;
  }

  /** Takes the time between two refreshes of the screen, whether or not something was drawn in them. */
  refresh(ms: number): void {
    this.refreshes.push(ms);
    if (this.refreshes.length > REFRESHES) this.refreshes.shift();
  }

  /** Longest frame that this screen can show and still be on time. */
  private get onTimeMs(): number {
    const { budgetMs } = this.pace;
    if (this.refreshes.length < REFRESHES) return budgetMs;
    const refresh = [...this.refreshes].sort((a, b) => a - b)[Math.floor(REFRESHES * QUICK)] ?? budgetMs;
    const next = Math.ceil(budgetMs / refresh - 0.1) * refresh;
    return next <= budgetMs * NEXT_REFRESH ? Math.max(budgetMs, next) : budgetMs;
  }

  /** Takes the time since the previous frame of a movement. Returns whether the scale changed. */
  frame(ms: number): boolean {
    this.sinceDrop += ms / 1000;
    if (this.sinceDrop > PATIENCE) this.ceiling = 1;
    this.acquitted -= ms / 1000;
    // A pause of the page is not a slow frame.
    if (ms > PAUSE) return false;
    this.window.push(ms);
    if (this.window.length < SAMPLES) return false;
    const onTime = this.onTimeMs;
    const sorted = [...this.window].sort((a, b) => a - b);
    // A screen shows a late frame at its next refresh: a movement that stumbles has most of its frames on time.
    // The mean tells it, without the longest one, which can be anything.
    const mean = sorted.slice(0, -1).reduce((a, b) => a + b, 0) / (sorted.length - 1);
    const typical = Math.max(mean, sorted[Math.floor(sorted.length * 0.7)] ?? mean);
    this.window.length = 0;
    if (this.acquitted > 0) {
      this.heavy = typical > onTime * HEAVY.acquitted;
      return false;
    }
    this.heavy = this.scale === this.pace.least && typical > onTime * HEAVY.floor;
    const before = this.scale;
    if (typical > onTime * 1.12) {
      this.start ??= [this.scale, typical];
      const [from, slow] = this.start;
      if ((this.scale / from) ** 2 <= PROOF && typical > slow * GAIN) {
        this.start = null;
        this.acquitted = ACQUITTED;
        this.ceiling = 1;
        this.scale = 1;
        return true;
      }
      this.ceiling = Math.max(this.pace.least, this.scale - 0.04);
      this.sinceDrop = 0;
      // The cost follows the number of pixels, the square of the scale.
      const wanted = this.scale * Math.max(0.7, Math.sqrt(onTime / typical));
      this.scale = Math.max(this.pace.least, wanted);
    } else {
      this.start = null;
    }
    if (typical < onTime * 1.03 && this.scale < this.ceiling) {
      this.scale = Math.min(this.ceiling, this.scale + 0.06);
    }
    this.scale = Math.round(this.scale * 50) / 50;
    return this.scale !== before;
  }

  /** Starts again with what a lighter scene can keep. */
  retry(pace: Pace): void {
    this.pace = pace;
    this.heavy = false;
    this.acquitted = 0;
    this.start = null;
    this.window.length = 0;
  }

  /** Forgets the frames before a stop. */
  rest(): void {
    this.window.length = 0;
  }
}
