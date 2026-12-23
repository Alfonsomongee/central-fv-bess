/**
 * Keeps the pace of the picture: when frames arrive late the scene is drawn with fewer pixels, and with all
 * of them again when the camera rests. It never changes what is in the picture, so nothing flickers.
 */
export interface Pace {
  /** Milliseconds of a frame that is on time. */
  readonly budgetMs: number;
  readonly least: number;
}

const SAMPLES = 14;
/** Seconds before trying again a resolution that was too much. */
const PATIENCE = 12;

export class Governor {
  scale = 1;
  private readonly pace: Pace;
  private readonly window: number[] = [];
  private ceiling = 1;
  private sinceDrop = Infinity;

  constructor(pace: Pace) {
    this.pace = pace;
  }

  /** Takes the time since the previous frame of a movement. Returns whether the scale changed. */
  frame(ms: number): boolean {
    this.sinceDrop += ms / 1000;
    if (this.sinceDrop > PATIENCE) this.ceiling = 1;
    // A pause of the page is not a slow frame.
    if (ms > 250) return false;
    this.window.push(ms);
    if (this.window.length < SAMPLES) return false;
    const mean = this.window.reduce((a, b) => a + b, 0) / this.window.length;
    const sorted = [...this.window].sort((a, b) => a - b);
    const typical = sorted[Math.floor(sorted.length * 0.7)] ?? mean;
    this.window.length = 0;
    const before = this.scale;
    if (typical > this.pace.budgetMs * 1.12) {
      this.ceiling = Math.max(this.pace.least, this.scale - 0.04);
      this.sinceDrop = 0;
      // The cost follows the number of pixels, the square of the scale.
      const wanted = this.scale * Math.max(0.72, Math.sqrt(this.pace.budgetMs / typical));
      this.scale = Math.max(this.pace.least, wanted);
    } else if (typical < this.pace.budgetMs * 1.03 && this.scale < this.ceiling) {
      this.scale = Math.min(this.ceiling, this.scale + 0.06);
    }
    this.scale = Math.round(this.scale * 50) / 50;
    return this.scale !== before;
  }

  /** Forgets the frames before a stop. */
  rest(): void {
    this.window.length = 0;
  }
}
