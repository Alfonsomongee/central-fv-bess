/** The stage: renderer, sky, ground, field and the last pass of the picture. Knows nothing of React. */
import { AgXToneMapping, NoToneMapping, PCFShadowMap, PerspectiveCamera, RenderPipeline, Scene, SRGBColorSpace, Vector3, WebGPURenderer, type Node } from "three/webgpu";
import { pass } from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import type { FieldLayout } from "../data/layout";
import { RowLight, fieldGrid } from "./field/rows";
import { Trackers, type TrackerLevels } from "./field/Trackers";
import { Ground } from "./ground/Ground";
import { createRelief, type Relief } from "./ground/relief";
import { DARK_VISION, EXPOSURE, POST } from "./look";
import { createNoise } from "./noise";
import { SkyLight, type SkyState } from "./sky/SkyLight";
import { Fn, float, luminance, max, mix, renderOutput, screenUV, smoothstep, uniform, vec3, vec4, type N } from "./tsl";

export interface StageOptions {
  readonly canvas: HTMLCanvasElement;
  readonly layout: FieldLayout;
  readonly quality: "high" | "low";
  readonly forceWebGL?: boolean;
  readonly trackers: TrackerLevels;
  readonly size: { readonly axisHeight: number; readonly moduleWidth: number; readonly moduleLength: number };
}

const FAR_M = 60000;

export class Stage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(38, 1, 0.3, FAR_M);
  readonly relief: Relief;
  readonly sky: SkyLight;
  readonly rows: RowLight;
  readonly trackers: Trackers;
  readonly ground: Ground;
  readonly renderer: WebGPURenderer;
  private readonly pipeline: RenderPipeline;
  private readonly noise: ReturnType<typeof createNoise>;
  private readonly lens = uniform(1);
  private readonly dark = uniform(0);
  private readonly forward = new Vector3();
  private readonly seen = new Vector3(Infinity, 0, 0);

  static async create(options: StageOptions): Promise<Stage> {
    const renderer = new WebGPURenderer({ canvas: options.canvas, antialias: false, forceWebGL: options.forceWebGL ?? false, powerPreference: "high-performance" });
    await renderer.init();
    return new Stage(renderer, options);
  }

  private constructor(renderer: WebGPURenderer, { layout, quality, trackers, size }: StageOptions) {
    this.renderer = renderer;
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    this.noise = createNoise(renderer);
    this.relief = createRelief(layout);
    this.sky = new SkyLight(renderer, this.noise.texture);
    this.rows = new RowLight(fieldGrid(layout), size.axisHeight);
    this.trackers = new Trackers(layout, this.relief, trackers, this.sky, size, quality);
    this.ground = new Ground(layout, this.relief, this.rows, this.sky, 45000);

    const light = this.sky.light;
    light.castShadow = true;
    light.shadow.mapSize.set(2048, 2048);
    light.shadow.bias = -0.0004;
    light.shadow.normalBias = 0.05;
    this.scene.add(this.sky.dome, this.ground.mesh, this.trackers.group, light, this.sky.target);
    this.scene.fogNode = this.sky.haze as unknown as Node;

    const scenePass = pass(this.scene, this.camera, { samples: quality === "high" ? POST.samples : 0 });
    const colour = scenePass.getTextureNode() as unknown as N;
    const glow = bloom(colour as never, POST.bloom, POST.bloomRadius, POST.bloomThreshold) as unknown as N;
    this.pipeline = new RenderPipeline(renderer);
    this.pipeline.outputColorTransform = false;
    this.pipeline.outputNode = Fn(() => {
      const c = max(colour.rgb.add(glow.rgb), 0).mul(this.lens).toVar();
      const centre = screenUV.sub(0.5);
      c.mulAssign(float(1).sub(centre.dot(centre).mul(2 * POST.vignette)));
      const seen = c.dot(vec3(...DARK_VISION.weights));
      const rods = this.dark.mul(smoothstep(0.9, 0.16, seen));
      c.assign(mix(c, vec3(...DARK_VISION.tint).mul(seen), rods));
      const grey = luminance(c);
      const graded = max(mix(vec3(grey), c, POST.saturation), 0).div(0.18).pow(POST.contrast).mul(0.18);
      return renderOutput(vec4(graded, 1), AgXToneMapping, SRGBColorSpace);
    })() as unknown as Node;
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** Tilt in degrees, positive to the west, as the engine publishes it. */
  setTilt(deg: number): void {
    const angle = (-deg * Math.PI) / 180;
    this.trackers.tilt.value = angle;
    this.rows.state.value.z = Math.cos(angle);
    this.rows.state.value.w = Math.sin(angle);
  }

  setSky(state: SkyState): void {
    this.sky.apply(this.renderer, this.scene, this.camera, state);
    const night = Math.log(this.sky.state.exposure / DARK_VISION.from) / Math.log(DARK_VISION.to / DARK_VISION.from);
    this.dark.value = DARK_VISION.strength * Math.min(1, Math.max(0, night));
    const { x, y, z } = this.sky.source;
    this.rows.state.value.x = x / y;
    this.rows.state.value.y = z / y;
  }

  render(): void {
    const { camera } = this;
    camera.near = Math.min(2, Math.max(0.08, (camera.position.y - this.relief(camera.position.x, camera.position.z)) * 0.08));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.sky.dome.position.copy(camera.position);
    camera.getWorldDirection(this.forward);
    const bright = Math.max(this.sky.brightness(this.forward), 0.02);
    this.lens.value = Math.min(1.5, Math.max(0.16, (0.2 / bright) ** EXPOSURE.lens));
    this.trackers.update(camera);
    this.aimShadows();
    this.pipeline.render();
  }

  /** One sharp shadow map around what the camera has near; the rows shade the rest in closed form. */
  private aimShadows(): void {
    const { light, target, source } = this.sky;
    const ahead = this.seen.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const height = Math.max(4, this.camera.position.y);
    const span = Math.min(420, Math.max(26, height * 2.4));
    const texel = (2 * span) / light.shadow.mapSize.x;
    const cx = Math.round((this.camera.position.x + ahead.x * span * 0.75) / (texel * 8)) * texel * 8;
    const cz = Math.round((this.camera.position.z + ahead.z * span * 0.75) / (texel * 8)) * texel * 8;
    target.position.set(cx, this.relief(cx, cz), cz);
    target.updateMatrixWorld();
    light.position.copy(target.position).addScaledVector(source, 900);
    const c = light.shadow.camera;
    Object.assign(c, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 1900 });
    c.updateProjectionMatrix();
  }

  dispose(): void {
    this.trackers.dispose();
    this.ground.dispose();
    this.sky.dispose();
    this.noise.dispose();
    this.pipeline.dispose();
    this.renderer.dispose();
  }
}
