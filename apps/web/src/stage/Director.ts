/**
 * Runs the stage: one canvas for the whole visit, moved from page to page, that draws only while something
 * changes. The page says what instant and what shot it wants; the director decides when to draw.
 */
import { Raycaster, Vector2, Vector3 } from "three/webgpu";
import type { BessBlock, FieldLayout, Rect } from "../data/layout";
import { registryNumber, type Registry } from "../data/registry";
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
  private drawnAt = 0;
  private crisp = true;
  private lost = false;
  /** Nothing is drawn until the shaders of the first picture are ready. */
  private preparing = true;
  private readonly observer: ResizeObserver;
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
    this.preparing = true;
    this.rig.controls.enabled = !events.fixed;
    this.canvas.style.touchAction = events.fixed ? "pan-y" : "none";
    host.prepend(this.canvas);
    this.observer.observe(host);
    this.fit();
    this.dirty = true;
  }

  detach(): void {
    cancelAnimationFrame(this.handle);
    this.handle = 0;
    this.observer.disconnect();
    this.canvas.remove();
    this.events = null;
    this.view = null;
  }

  /** Compiles what the first picture needs and draws it. */
  async start(): Promise<void> {
    this.look();
    // While shaders compile the renderer points at the target of the scene: nothing else may draw.
    await this.stage.prepare();
    this.preparing = false;
    if (!this.events) return;
    this.draw(0);
    this.events.onReady();
    this.live();
    void this.furnish();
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
    } catch {
      this.finish();
      return;
    }
    this.preparing = true;
    await stage.prepare();
    this.preparing = false;
    redraw();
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
    this.lifeLeft = this.calm.matches ? 0 : Math.max(this.lifeLeft, seconds);
    this.wake();
  }

  /** `seconds` is what the flight takes; without it, what its length asks for. */
  show(shot: Shot, fly: boolean, seconds?: number): void {
    if (fly) this.rig.fly(shot, seconds);
    else this.rig.cut(this.calm.matches ? { from: shot.from } : shot);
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
    if (this.handle !== 0 || this.lost || this.preparing || !this.events) return;
    this.last = 0;
    this.handle = requestAnimationFrame(this.frame);
  }

  private readonly frame = (now: number): void => {
    this.handle = 0;
    if (!this.events || this.preparing) return;
    const elapsed = this.last === 0 ? 0 : now - this.last;
    const moving = this.rig.moving || this.dirty || this.opening;
    // Faster screens than sixty frames per second gain nothing here, and the pulses alone need fewer.
    const pace = moving ? 1000 / 75 : 1000 / LIFE.framesPerSecond - 4;
    if (this.last !== 0 && now - this.drawnAt < pace) {
      this.handle = requestAnimationFrame(this.frame);
      return;
    }
    const more = this.draw(Math.min(elapsed, 60) / 1000);
    if (this.last !== 0 && moving) this.keepPace(elapsed);
    this.last = now;
    this.drawnAt = now;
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
