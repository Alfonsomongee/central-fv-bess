/**
 * Runs the stage: one canvas for the whole visit, moved from page to page, that draws only while something
 * changes. The page says what instant and what shot it wants; the director decides when to draw.
 */
import { Raycaster, Vector2, Vector3 } from "three/webgpu";
import type { BessBlock, FieldLayout, Rect } from "../data/layout";
import { registryNumber, type Registry } from "../data/registry";
import { watchDensity } from "../draw/pixels";
import { fromScene } from "../scene/frame";
import { panLimits } from "../scene/panLimits";
import { loadInterior, loadStageAssets } from "./assets";
import { Rig, type Shot } from "./camera/Rig";
import { clearance } from "./camera/clearance";
import type { Vec3 } from "./camera/path";
import { Governor } from "./Governor";
import { levelBelow, LEVELS, type StageQuality } from "./levels";
import { LIFE } from "./look";
import { hitGround, pickAt, pickBoxes, type PickBox } from "./pick";
import { Stage } from "./Stage";
import { NO_YEAR } from "./energy/YearField";
import type { StageView } from "./view";

export interface DirectorEvents {
  readonly onReady: () => void;
  /** The stars, the grass and the trees are in place, or will not come. */
  readonly onFurnished: () => void;
  readonly onPick: (id: string | null) => void;
  /** The wheel over the scene, while the visitor has not taken the camera; false leaves it to the zoom. */
  readonly onScroll: (e: WheelEvent) => boolean;
  /** The graphics device went away: whoever holds the scene may ask for another director. */
  readonly onLost: () => void;
  /** Not even the last level keeps a pace worth watching. */
  readonly onSlow: () => void;
  /** Metres of the plan (east, north) under the pointer, or null when it leaves the ground or the scene. */
  readonly onHover?: (point: readonly [number, number] | null) => void;
  /** The scene is a picture inside a page that scrolls: neither the wheel nor a finger moves its camera. */
  readonly fixed?: boolean;
}

/** A jump of the clock longer than this between two frames is a cut. */
const CUT_MINUTES = 40;
/** Pixels that a finger may move and still be a tap. */
const TAP_PX = 6;
/** Least time between two pictures of a movement: faster screens than sixty frames per second gain nothing. */
const MOVING_MS = 1000 / 75;
/** A refresh can come this much before its time. */
const SLACK_MS = 4;

/** The visitor has stopped the scene; it holds for every page of the visit. */
let stilled = false;

export class Director {
  readonly canvas: HTMLCanvasElement;
  /** Level it was made for, and the one it runs at. */
  readonly quality: StageQuality;
  private level: StageQuality;
  readonly stage: Stage;
  readonly rig: Rig;
  private readonly layout: FieldLayout;
  private readonly boxes: readonly PickBox[];
  private readonly governor: Governor;
  private readonly calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  private events: DirectorEvents | null = null;
  private view: (() => StageView) | null = null;
  private dirty = true;
  private shown: Date | null = null;
  private opening = false;
  private lifeLeft = 0;
  private handle = 0;
  private last = 0;
  private refreshedAt = 0;
  private crisp = true;
  private lost = false;
  /** Nothing is drawn until the first picture of this page is ready, nor while shaders compile. */
  private started = false;
  private compiling = 0;
  private compiled: Promise<void> = Promise.resolve();
  /** Pages that have had the canvas: what one of them left half done does not go on in the next. */
  private visit = 0;
  private readonly observer: ResizeObserver;
  private unwatchDensity: (() => void) | null = null;
  private down: readonly [number, number] | null = null;

  static async create(options: { readonly layout: FieldLayout; readonly registry: Registry; readonly quality: StageQuality; readonly forceWebGL: boolean }): Promise<Director> {
    const canvas = document.createElement("canvas");
    const assets = await loadStageAssets();
    const stage = await Stage.create({ canvas, layout: options.layout, registry: options.registry, quality: options.quality, assets, forceWebGL: options.forceWebGL });
    return new Director(canvas, stage, options.layout, options.registry, options.quality);
  }

  private constructor(canvas: HTMLCanvasElement, stage: Stage, layout: FieldLayout, registry: Registry, quality: StageQuality) {
    this.canvas = canvas;
    this.stage = stage;
    this.layout = layout;
    this.quality = quality;
    this.level = quality;
    canvas.dataset.level = quality;
    this.boxes = pickBoxes(layout, registry, stage.relief);
    this.governor = new Governor(LEVELS[quality]);
    this.rig = new Rig({
      camera: stage.camera,
      element: canvas,
      limits: panLimits(layout.fence),
      farthestM: Math.abs(layout.fence[2] - layout.fence[0]) * 2.6,
      ground: stage.relief,
      floor: clearance(this.boxes, stage.relief, registryNumber(registry, "pv.tracker_axis_height_m")),
      onMove: () => {
        this.live();
      },
    });
    this.observer = new ResizeObserver(() => {
      this.fit();
    });
    stage.renderer.onDeviceLost = () => {
      this.lose();
    };
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.lose();
    });
    this.listen();
  }

  /** Puts the canvas in a page. */
  attach(host: HTMLElement, events: DirectorEvents, view: () => StageView): void {
    this.events = events;
    this.view = view;
    this.visit += 1;
    this.started = false;
    this.rig.controls.enabled = !events.fixed;
    this.canvas.style.touchAction = events.fixed ? "pan-y" : "none";
    host.prepend(this.canvas);
    this.observer.observe(host);
    // The host keeps its size when only the density of the screen changes.
    this.unwatchDensity = watchDensity(() => {
      this.fit();
    });
    this.fit();
    this.dirty = true;
  }

  detach(): void {
    cancelAnimationFrame(this.handle);
    this.handle = 0;
    this.observer.disconnect();
    this.unwatchDensity?.();
    this.unwatchDensity = null;
    this.canvas.remove();
    this.events = null;
    this.view = null;
  }

  /** Compiles what the first picture needs and draws it. */
  async start(): Promise<void> {
    const { visit } = this;
    this.look();
    await this.prepare();
    if (visit !== this.visit || !this.events) return;
    this.started = true;
    this.draw(0);
    this.events.onReady();
    this.live();
    void this.furnish();
  }

  /** While shaders compile the renderer points at the target of the scene: nothing else may draw, nor compile. */
  private async prepare(): Promise<void> {
    this.compiling += 1;
    this.compiled = this.compiled.catch(() => undefined).then(() => this.stage.prepare());
    try {
      await this.compiled;
    } finally {
      this.compiling -= 1;
    }
  }

  private get preparing(): boolean {
    return !this.started || this.compiling > 0;
  }

  /** What the first picture does without: stars, the grain of the ground, and then grass and trees. */
  private async furnish(): Promise<void> {
    if (this.furnishing !== "not yet") {
      if (this.furnishing === "done") this.events?.onFurnished();
      return;
    }
    this.furnishing = "under way";
    const base = import.meta.env.BASE_URL;
    const { stage } = this;
    const redraw = () => {
      this.dirty = true;
      this.wake();
    };
    // A picture that lacks one of them is still a complete picture.
    await Promise.allSettled([stage.addStars(`${base}place/`).then(redraw), stage.loadSurfaces(base).then(redraw)]);
    try {
      await stage.plant(base);
      await this.prepare();
      if (this.events) stage.rehearse();
      redraw();
    } catch {
      this.finish();
      return;
    }
    this.finish();
  }

  private finish(): void {
    this.furnishing = "done";
    this.canvas.dataset.furnished = "true";
    this.events?.onFurnished();
  }
  private furnishing: "not yet" | "under way" | "done" = "not yet";

  /** The instant changed: look at the page again on the next frame. */
  refresh(): void {
    this.dirty = true;
    this.wake();
  }

  /** Something happened: the pulses run for a while. */
  live(seconds: number = LIFE.seconds): void {
    this.lifeLeft = this.quiet ? 0 : Math.max(this.lifeLeft, seconds);
    this.wake();
  }

  /** Nothing moves unless the visitor moves it. */
  private get quiet(): boolean {
    return stilled || this.calm.matches;
  }

  get still(): boolean {
    return stilled;
  }

  /** Stops what moves by itself, or lets it go on. */
  set still(on: boolean) {
    stilled = on;
    if (on) {
      this.lifeLeft = 0;
      this.rig.rest();
    } else this.live(LIFE.coverSeconds);
    this.wake();
  }

  /** Covered by the page: nothing is drawn until it is seen again, and then what it shows by that time. */
  set asleep(on: boolean) {
    this.sleeping = on;
    if (on) {
      cancelAnimationFrame(this.handle);
      this.handle = 0;
    } else this.refresh();
  }
  private sleeping = false;

  /** `seconds` is what the flight takes; without it, what its length asks for. */
  show(shot: Shot, fly: boolean, seconds?: number): void {
    // Without the drift, the framing in which it ends.
    const told = this.quiet ? { from: shot.to ?? shot.from } : shot;
    if (fly) this.rig.fly(told, seconds);
    else this.rig.cut(told);
  }

  select(rects: readonly Rect[]): void {
    this.stage.equipment.selection.set(rects);
    this.wake();
  }

  async open(block: BessBlock | null): Promise<void> {
    this.wanted = block;
    const interior = block ? await loadInterior() : null;
    // Another container may have been asked for meanwhile.
    if (this.wanted !== block) return;
    this.stage.equipment.open(block, interior);
    this.opening = block !== null;
    this.wake();
  }
  private wanted: BessBlock | null = null;

  dispose(): void {
    this.detach();
    this.rig.dispose();
    this.stage.dispose();
  }

  private lose(): void {
    if (this.lost) return;
    this.lost = true;
    cancelAnimationFrame(this.handle);
    this.events?.onLost();
  }

  get isLost(): boolean {
    return this.lost;
  }

  private wake(): void {
    if (this.handle !== 0 || this.lost || this.preparing || this.sleeping || !this.events) return;
    this.last = 0;
    this.handle = requestAnimationFrame(this.frame);
  }

  private readonly frame = (now: number): void => {
    this.handle = 0;
    if (!this.events || this.preparing) return;
    if (this.last !== 0) this.governor.refresh(now - this.refreshedAt);
    this.refreshedAt = now;
    const elapsed = this.last === 0 ? 0 : now - this.last;
    const moving = this.rig.moving || this.dirty || this.opening;
    // The pulses alone need fewer pictures than a flight.
    const pace = (moving ? MOVING_MS : 1000 / LIFE.framesPerSecond) - SLACK_MS;
    if (this.last !== 0 && elapsed < pace) {
      this.handle = requestAnimationFrame(this.frame);
      return;
    }
    const more = this.draw(Math.min(elapsed, 60) / 1000);
    if (this.last !== 0 && moving) this.keepPace(elapsed);
    this.last = now;
    if (more) {
      this.handle = requestAnimationFrame(this.frame);
      return;
    }
    this.governor.rest();
    // At rest, one last picture with all its pixels.
    if (!this.crisp) {
      this.stage.setResolutionScale(1);
      this.stage.render();
      this.stage.setResolutionScale(this.governor.scale);
      this.crisp = true;
    }
  };

  private keepPace(ms: number): void {
    if (this.governor.frame(ms)) this.stage.setResolutionScale(this.governor.scale);
    // While the place arrives, slow frames are its own.
    if (!this.governor.heavy || this.furnishing !== "done") return;
    const lower = levelBelow(this.level);
    if (lower === null) {
      this.events?.onSlow();
      return;
    }
    this.level = lower;
    this.canvas.dataset.level = lower;
    this.stage.runAs(lower);
    this.governor.retry(LEVELS[lower]);
    this.fit();
  }

  /** Draws one picture. Returns whether the next one will be different. */
  private draw(seconds: number): boolean {
    const moved = this.rig.update(seconds);
    this.look();
    const clouds = this.stage.advance();
    if (this.opening) this.opening = this.stage.equipment.advance(seconds, this.calm.matches);
    this.lifeLeft = Math.max(0, this.lifeLeft - seconds);
    this.stage.setLens(...this.rig.lens);
    this.stage.tick(seconds * Math.min(1, this.lifeLeft / LIFE.fade));
    this.stage.render();
    this.crisp = this.governor.scale === 1;
    return moved || clouds || this.opening || this.dirty || this.lifeLeft > 0;
  }

  /** Takes the instant that the page shows. */
  private look(): void {
    if (!this.dirty || !this.view) return;
    this.dirty = false;
    const v = this.view();
    const cut = this.shown === null || Math.abs(v.time.getTime() - this.shown.getTime()) > CUT_MINUTES * 60000;
    this.shown = v.time;
    this.stage.setTilt(v.tiltDeg);
    this.stage.setSky(v.sky, cut);
    this.stage.setEnergy(v.energy);
    this.stage.energy.afar.value = v.lostFromAfar === true ? 1 : 0;
    this.stage.energy.year.set(v.year ?? NO_YEAR);
    this.stage.setSeason(v.time, v.wind);
    this.stage.aimStars(v.time, ...v.place);
  }

  private fit(): void {
    const host = this.canvas.parentElement;
    if (!host) return;
    const { clientWidth: w, clientHeight: h } = host;
    if (w === 0 || h === 0) return;
    const ratio = Math.min(window.devicePixelRatio, LEVELS[this.level].pixelRatio);
    this.stage.resize(w, h, ratio);
    this.canvas.style.width = `${String(w)}px`;
    this.canvas.style.height = `${String(h)}px`;
    this.rig.resize(w, h);
    this.wake();
  }

  private ray(e: MouseEvent): { readonly o: Vec3; readonly d: Vec3 } {
    const r = this.canvas.getBoundingClientRect();
    const caster = new Raycaster();
    caster.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.stage.camera);
    const list = (v: Vector3): Vec3 => [v.x, v.y, v.z];
    return { o: list(caster.ray.origin), d: list(caster.ray.direction) };
  }

  private listen(): void {
    const { canvas } = this;
    canvas.addEventListener("pointerdown", (e) => {
      this.down = e.isPrimary ? [e.clientX, e.clientY] : null;
    });
    // Until the visitor takes the camera the wheel tells the story; then it moves the camera, as in any map.
    canvas.addEventListener("wheel", (e) => {
      if (e.ctrlKey || this.events?.fixed || this.rig.taken || !this.events?.onScroll(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    }, { capture: true, passive: false });
    canvas.addEventListener("click", (e) => {
      if (this.down && Math.hypot(e.clientX - this.down[0], e.clientY - this.down[1]) > TAP_PX) return;
      const { o, d } = this.ray(e);
      this.events?.onPick(pickAt(o, d, this.boxes, this.layout, this.stage.relief));
    });
    const hover = (e: PointerEvent): void => {
      if (!this.events?.onHover) return;
      const { o, d } = this.ray(e);
      const point = hitGround(o, d, this.stage.relief);
      this.events.onHover(point ? fromScene(point[0], point[2]) : null);
    };
    canvas.addEventListener("pointermove", hover);
    canvas.addEventListener("pointerdown", hover);
    canvas.addEventListener("pointerleave", () => {
      this.events?.onHover?.(null);
    });
    canvas.addEventListener("dblclick", (e) => {
      if (this.events?.fixed) return;
      const { o, d } = this.ray(e);
      const point = hitGround(o, d, this.stage.relief);
      if (point) this.rig.goTo(point);
    });
  }
}

/** The scene has been left for the video: its memory goes back to a machine that is short of it. */
export function dismissDirector(): void {
  director?.dispose();
  director = null;
}

let director: Director | null = null;
let making: Promise<Director> | null = null;

/** The director of this visit. A change of quality, or a lost device, makes a new one. */
export async function theDirector(options: Parameters<typeof Director.create>[0]): Promise<Director> {
  if (making) await making.catch(() => undefined);
  if (director && director.quality === options.quality && !director.isLost) return director;
  director?.dispose();
  director = null;
  making = Director.create(options);
  try {
    director = await making;
    return director;
  } finally {
    making = null;
  }
}
