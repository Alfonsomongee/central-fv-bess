/** Who moves the camera: the flights of the film while they last, and the visitor's hand as soon as it touches. */
import { MOUSE, TOUCH, type PerspectiveCamera } from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { clampPanTarget, type PanLimits } from "../../scene/panLimits";
import { applyFreeArea, NO_INSETS, type FreeAreaInsets } from "../../scene/viewOffset";
import { verticalFovDeg } from "./lens";
import { clearingLift, Flight, flightSeconds, still, toPose, type Framing, type Motion, type Pose, type Vec3 } from "./path";

export interface Shot {
  readonly from: Framing;
  /** Where the camera drifts while the shot is told; without it the shot is still. */
  readonly to?: Framing;
  readonly seconds?: number;
}

const EYE_M = 1.1;
/** Speed of the drift at its start, as a multiple of its mean: it eases to a stop. */
const DRIFT_START = 1.6;

export interface RigOptions {
  readonly camera: PerspectiveCamera;
  readonly element: HTMLElement;
  readonly limits: PanLimits;
  readonly farthestM: number;
  readonly ground: (x: number, z: number) => number;
  /** Lowest height at which a flight may cross a point. */
  readonly floor: (x: number, z: number) => number;
  readonly onMove: () => void;
}

export class Rig {
  readonly controls: OrbitControls;
  private readonly o: RigOptions;
  private state: readonly Motion[] = still([0, 10, 0, 0, 0, 1, Math.log(28)]);
  private legs: { readonly flight: Flight; readonly shot: Shot | null }[] = [];
  private clock = 0;
  private size: readonly [number, number] = [1, 1];
  private insets: FreeAreaInsets = NO_INSETS;
  private touched = false;
  /** The camera still slides after the last push of the hand. */
  private coasting = false;

  constructor(options: RigOptions) {
    this.o = options;
    const c = new OrbitControls(options.camera, options.element);
    this.controls = c;
    Object.assign(c, { enableDamping: true, dampingFactor: 0.09, maxPolarAngle: Math.PI / 2 - 0.02, minDistance: 3, maxDistance: options.farthestM, zoomToCursor: true, screenSpacePanning: false, keyPanSpeed: 24 });
    c.mouseButtons = { LEFT: MOUSE.PAN, MIDDLE: MOUSE.ROTATE, RIGHT: MOUSE.ROTATE };
    c.touches = { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_ROTATE };
    c.addEventListener("start", () => {
      this.take();
    });
    c.addEventListener("change", () => {
      const [x, y, z] = clampPanTarget([c.target.x, c.target.y, c.target.z], options.limits);
      c.target.set(x, y, z);
      if (!this.touched) return;
      this.coasting = true;
      options.onMove();
    });
    options.element.addEventListener("keydown", (e) => {
      if (e.key.startsWith("Arrow")) this.take();
    }, { capture: true });
  }

  /** Whether the visitor has the camera in hand. */
  get taken(): boolean {
    return this.touched;
  }

  /** Whether the next picture will be seen from another place. */
  get moving(): boolean {
    return this.legs.length > 0 || this.coasting;
  }

  /** Focal length in millimetres, and metres from the camera to what it looks at. */
  get lens(): readonly [number, number] {
    return [Math.exp(this.state[6]?.[0] ?? Math.log(28)), this.o.camera.position.distanceTo(this.controls.target)];
  }

  /** Puts the camera at a framing, with no way in between. */
  cut(shot: Shot): void {
    this.legs = [];
    this.touched = false;
    this.state = still(this.stand(shot.from));
    this.place();
    if (shot.to) this.drift(shot);
    this.o.onMove();
  }

  /** Flies to a shot from wherever the camera is and however it is moving. */
  fly(shot: Shot, seconds?: number): void {
    if (this.touched) this.state = still(this.pose());
    this.touched = false;
    const to = this.stand(shot.from);
    const time = seconds ?? flightSeconds(this.state, to);
    const leaving = shot.to ? this.leaving(shot) : undefined;
    const options = leaving ? { leaving } : {};
    this.legs = [{ flight: new Flight(this.state, to, time, { ...options, lift: clearingLift(this.state, to, time, this.o.floor, options) }), shot: shot.to ? shot : null }];
    this.clock = 0;
    this.o.onMove();
  }

  /** Stops where it is. */
  rest(): void {
    this.legs = [];
    this.state = still(this.pose());
  }

  /** Moves the camera and what it looks at together, for a double click on the ground. */
  goTo(point: Vec3): void {
    const now = this.pose();
    const [x, y, z] = clampPanTarget([point[0], point[1], point[2]], this.o.limits);
    const d = [x - now[3], y - now[4], z - now[5]] as const;
    const { ground } = this.o;
    const [px, pz] = [now[0] + d[0], now[2] + d[2]];
    this.fly({ from: { position: [px, now[1] + d[1] - ground(px, pz), pz], target: [x, y - ground(x, z), z], focalMm: Math.exp(now[6]) } }, 1.1);
  }

  /** The heights of a framing are over the ground of each point. */
  private stand(f: Framing): Pose {
    const { ground } = this.o;
    const [x, y, z] = f.position;
    const [tx, ty, tz] = f.target;
    return toPose({ ...f, position: [x, y + ground(x, z), z], target: [tx, ty + ground(tx, tz), tz] });
  }

  /** The visitor takes the camera. */
  private take(): void {
    this.legs = [];
    this.touched = true;
  }

  private leaving(shot: Shot): Pose {
    const a = this.stand(shot.from);
    const b = shot.to ? this.stand(shot.to) : a;
    const k = DRIFT_START / (shot.seconds ?? 12);
    return a.map((v, i) => ((b[i] ?? v) - v) * k) as unknown as Pose;
  }

  private drift(shot: Shot): void {
    if (!shot.to) return;
    this.legs = [{ flight: new Flight(this.state, this.stand(shot.to), shot.seconds ?? 12), shot: null }];
    this.clock = 0;
  }

  /** Returns whether the camera moved. */
  update(seconds: number): boolean {
    const leg = this.legs[0];
    if (!leg) {
      this.coasting = this.touched && this.controls.update(seconds);
      if (this.coasting) this.keepOverGround();
      return this.coasting;
    }
    this.clock += seconds;
    this.state = leg.flight.at(Math.min(this.clock, leg.flight.seconds));
    this.place();
    if (this.clock >= leg.flight.seconds) {
      const over = this.clock - leg.flight.seconds;
      this.legs = [];
      if (leg.shot) {
        this.drift(leg.shot);
        this.clock = over;
      }
    }
    return true;
  }

  resize(width: number, height: number): void {
    this.size = [width, height];
    this.project();
  }

  setInsets(insets: FreeAreaInsets): void {
    this.insets = insets;
    this.project();
  }

  private pose(): Pose {
    const p = this.o.camera.position;
    const t = this.controls.target;
    return [p.x, p.y, p.z, t.x, t.y, t.z, this.state[6]?.[0] ?? Math.log(28)];
  }

  private place(): void {
    const [x = 0, y = 0, z = 0, tx = 0, ty = 0, tz = 0] = this.state.map((m) => m[0]);
    const { camera } = this.o;
    camera.position.set(x, Math.max(y, this.o.ground(x, z) + 0.35), z);
    this.controls.target.set(tx, ty, tz);
    camera.lookAt(tx, ty, tz);
    this.project();
  }

  private keepOverGround(): void {
    const { camera } = this.o;
    const least = this.o.ground(camera.position.x, camera.position.z) + EYE_M;
    if (camera.position.y < least) camera.position.y = least;
  }

  private project(): void {
    const { camera } = this.o;
    const [w, h] = this.size;
    camera.aspect = w / h;
    camera.fov = verticalFovDeg(Math.exp(this.state[6]?.[0] ?? Math.log(28)), camera.aspect);
    applyFreeArea(camera, w, h, this.insets);
  }

  dispose(): void {
    this.controls.dispose();
  }
}

