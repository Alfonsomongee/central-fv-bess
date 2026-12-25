/** The stage: renderer, sky, ground, field and the last pass of the picture. Knows nothing of React. */
import { AgXToneMapping, LinearSRGBColorSpace, NoToneMapping, PCFShadowMap, PerspectiveCamera, RenderPipeline, Scene, SRGBColorSpace, Vector3, WebGPURenderer, type PassNode } from "three/webgpu";
import { pass } from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import type { FieldLayout } from "../data/layout";
import { registryNumber, type Registry } from "../data/registry";
import { trackerRotationZ } from "../scene/frame";
import { trackerLevels, type StageAssets } from "./assets";
import { Energy, type EnergyState } from "./energy/Energy";
import { DAY_QUARTERS, yearGrid, YEAR_DAYS, YearField } from "./energy/YearField";
import { YearSheet } from "./energy/YearSheet";
import { RowLight, fieldGrid } from "./field/rows";
import { FarField, farFieldShare } from "./field/FarField";
import { Trackers } from "./field/Trackers";
import { Ground } from "./ground/Ground";
import { loadFlora } from "./ground/flora";
import { Meadow } from "./ground/Meadow";
import { Oaks } from "./ground/Oaks";
import { createRelief, type Relief } from "./ground/relief";
import { Surfaces } from "./ground/Surfaces";
import { BLUR, DARK_VISION, EXPOSURE, FLORA, LAMP, NIGHT, POST } from "./look";
import { detailOf, LEVELS, type StageQuality } from "./levels";
import { blurAtInfinity, lensBlur } from "./lensBlur";
import { createNoise } from "./noise";
import { SkyLight, type SkyState } from "./sky/SkyLight";
import { viewFrustum } from "./instances";
import { lampPlaces } from "./plant/dressing";
import { Lamps } from "./plant/lamps";
import { Plant } from "./plant/Plant";
import { loadStars, type Stars } from "./sky/stars";
import { Fn, float, luminance, max, mix, renderOutput, screenSize, screenUV, smoothstep, uniform, vec3, vec4, type N } from "./tsl";

export interface StageOptions {
  readonly canvas: HTMLCanvasElement;
  readonly layout: FieldLayout;
  readonly quality: StageQuality;
  readonly forceWebGL?: boolean;
  readonly registry: Registry;
  readonly assets: StageAssets;
}

const FAR_M = 60000;

/** What a rehearsal is for is compiling: it need not be seen, so it hardly paints. */
const REHEARSAL_SCALE = 0.1;

export class Stage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(38, 1, 0.3, FAR_M);
  readonly relief: Relief;
  readonly sky: SkyLight;
  readonly rows: RowLight;
  readonly trackers: Trackers;
  readonly ground: Ground;
  readonly surfaces = new Surfaces();
  readonly energy: Energy;
  readonly lamps: Lamps;
  readonly equipment: Plant;
  private readonly farField: FarField;
  private stars: Stars | null = null;
  readonly renderer: WebGPURenderer;
  private meadow: Meadow | null = null;
  private oaks: Oaks | null = null;
  private readonly layout: FieldLayout;
  private readonly quality: StageQuality;
  private scale = 1;
  private detail = detailOf("low", "low");
  private readonly pipeline: RenderPipeline;
  /** The same picture through a lens with a short depth of field, for the close shots alone. */
  private readonly closeUp: RenderPipeline;
  /** The same picture with the year on the field, made for the page that shows it. */
  private withYear: { readonly sheet: YearSheet; readonly pipeline: RenderPipeline } | null = null;
  private readonly paintYear: () => NonNullable<Stage["withYear"]>;
  private readonly scenePass: PassNode;
  private readonly focus = uniform(1);
  private readonly punch = uniform(1);
  private readonly near = uniform(1);
  private readonly blurPx = uniform(0);
  private readonly noise: ReturnType<typeof createNoise>;
  private readonly lens = uniform(1);
  private readonly dark = uniform(0);
  private readonly balance = uniform(new Vector3(1, 1, 1));
  /** 0 by day, 1 when only the moon and the stars light the scene. */
  private night = 0;
  /** Brightness that the lens seeks by day: lower with the sun on the horizon. */
  private daySky: number = EXPOSURE.skyDay;
  /** 1 with the sun on the horizon, 0 by day and at night. */
  private warm = 0;
  private readonly forward = new Vector3();
  private readonly seen = new Vector3(Infinity, 0, 0);

  static async create(options: StageOptions): Promise<Stage> {
    const renderer = new WebGPURenderer({ canvas: options.canvas, antialias: false, forceWebGL: options.forceWebGL ?? false, powerPreference: "high-performance" });
    await renderer.init();
    return new Stage(renderer, options);
  }

  private constructor(renderer: WebGPURenderer, { layout, quality, registry, assets }: StageOptions) {
    this.renderer = renderer;
    this.layout = layout;
    this.quality = quality;
    const level = LEVELS[quality];
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    this.noise = createNoise(renderer);
    this.relief = createRelief(layout, assets.terrain);
    this.sky = new SkyLight(renderer, this.noise.texture, level.sky);
    const size = {
      axisHeight: registryNumber(registry, "pv.tracker_axis_height_m"),
      moduleWidth: registryNumber(registry, "pv.module_width_m"),
      moduleLength: registryNumber(registry, "pv.module_length_m"),
      length: layout.pvBlocks[0]?.trackerLengthM ?? 0,
    };
    this.rows = new RowLight(fieldGrid(layout), size.axisHeight);
    this.energy = new Energy(new YearField(yearGrid(layout, YEAR_DAYS, DAY_QUARTERS)));
    this.lamps = new Lamps(lampPlaces(layout, this.relief));
    this.trackers = new Trackers(layout, this.relief, trackerLevels(assets, size, registry), this.sky, this.energy, size, level.trackersM);
    this.ground = new Ground(layout, registry, this.relief, this.rows, this.sky, this.lamps, this.surfaces, 44000, level.grain);
    this.farField = new FarField(layout, this.relief, this.rows, this.sky, this.energy, size.axisHeight);
    this.equipment = new Plant(layout, registry, this.relief, assets.models, this.sky, this.lamps, this.energy, level.machines);

    const light = this.sky.light;
    light.castShadow = true;
    light.shadow.mapSize.set(level.shadowPx, level.shadowPx);
    light.shadow.bias = -0.0004;
    light.shadow.normalBias = 0.05;
    this.scene.add(this.sky.dome, this.ground.group, this.trackers.group, this.farField.mesh, this.equipment.group, light, this.sky.target);
    this.scene.fogNode = this.sky.haze;

    const scenePass = pass(this.scene, this.camera, { samples: level.samples });
    this.scenePass = scenePass;
    const colour = scenePass.getTextureNode() as unknown as N;
    const glow = bloom(colour as never, POST.bloom, POST.bloomRadius, POST.bloomThreshold) as unknown as N;
    this.pipeline = new RenderPipeline(renderer);
    this.pipeline.outputColorTransform = false;
    const develop = (light: N, space: string = SRGBColorSpace): N => Fn(() => {
      const c = max(light.add(glow.rgb), 0).mul(this.lens).toVar();
      c.mulAssign(this.balance);
      const centre = screenUV.sub(0.5);
      c.mulAssign(float(1).sub(centre.dot(centre).mul(2 * POST.vignette)));
      const seen = c.dot(vec3(...DARK_VISION.weights));
      const rods = this.dark.mul(smoothstep(0.3, 0.09, seen));
      c.assign(mix(c, vec3(...DARK_VISION.tint).mul(seen), rods));
      const grey = luminance(c);
      const graded = max(mix(vec3(grey), c, POST.saturation), 0).div(0.18).pow(this.punch).mul(0.18);
      return renderOutput(vec4(graded, 1), AgXToneMapping, space);
    })();
    this.pipeline.outputNode = develop(colour.rgb);
    this.closeUp = new RenderPipeline(renderer);
    this.closeUp.outputColorTransform = false;
    this.closeUp.outputNode = develop(lensBlur(colour, { map: scenePass.getTextureNode("depth") as unknown as N, near: this.near, far: FAR_M }, this.focus, this.blurPx, screenSize));
    this.paintYear = () => {
      const sheet = new YearSheet(this.energy.year, layout, this.relief, this.rows, size.axisHeight, this.camera);
      const pipeline = new RenderPipeline(renderer);
      pipeline.outputColorTransform = false;
      pipeline.outputNode = sheet.over(develop(colour.rgb, LinearSRGBColorSpace));
      return { sheet, pipeline };
    };
  }

  /** Compiles every shader of the first picture without holding the page. */
  async prepare(): Promise<void> {
    this.expose();
    await this.scenePass.compileAsync(this.renderer);
  }

  /** The shadow of each thing and the lens of the close shots compile only when drawn: once now, and no later hour or shot stops for them. */
  rehearse(): void {
    const { scale } = this;
    this.setResolutionScale(REHEARSAL_SCALE);
    this.expose();
    this.closeUp.render();
    this.render();
    this.setResolutionScale(scale);
  }

  private expose(): void {
    this.equipment.expose();
    this.trackers.instances.expose();
    if (this.stars) this.stars.mesh.visible = true;
    this.meadow?.expose();
    this.oaks?.expose();
  }

  /** Runs as a lower level: things lose their detail nearer, and nothing is made again. */
  runAs(level: StageQuality): void {
    this.detail = detailOf(this.quality, level);
    this.applyDetail();
  }

  private applyDetail(): void {
    this.trackers.instances.detail = this.detail.trackers;
    this.equipment.setDetail(this.detail.machines);
    if (this.oaks) this.oaks.detail = this.detail.oaks;
    if (this.meadow) this.meadow.detail.value = this.detail.grass;
  }

  /** Share of the resolution at which the scene is drawn; the last pass always fills the screen. */
  setResolutionScale(scale: number): void {
    this.scale = scale;
    this.scenePass.setResolutionScale(scale);
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  /** So does the grain of the ground: the first picture is complete without it. */
  loadSurfaces(base: string): Promise<void> {
    return this.surfaces.load(this.renderer, base, "ground");
  }

  /** Grass, stones and trees, once the place can already be seen. */
  async plant(base: string): Promise<void> {
    const [flora] = await Promise.all([loadFlora(base), this.surfaces.load(this.renderer, base, "trees")]);
    this.meadow = new Meadow(this.layout, this.relief, flora, this.ground, this.sky, LEVELS[this.quality].grass);
    this.oaks = new Oaks(this.layout, this.relief, flora, this.surfaces, this.sky, LEVELS[this.quality].oaks);
    this.applyDetail();
    this.scene.add(this.meadow.group, this.oaks.group);
  }

  /** The stars arrive after the first frame: they are only seen at night. */
  async addStars(base: string): Promise<void> {
    this.stars = await loadStars(base, this.sky);
    this.scene.add(this.stars.mesh);
  }

  aimStars(date: Date, latitudeDeg: number, longitudeDeg: number): void {
    this.stars?.aim(date, latitudeDeg, longitudeDeg);
  }

  /** Tilt in degrees, positive to the west, as the engine publishes it. */
  setTilt(deg: number): void {
    const angle = trackerRotationZ(deg);
    this.trackers.tilt.value = angle;
    this.rows.state.value.z = Math.cos(angle);
    this.rows.state.value.w = Math.sin(angle);
  }

  /** `cut`: a jump to another moment, drawn whole; otherwise the clouds follow over the next frames. */
  setSky(state: SkyState, cut = true): void {
    if (!this.sky.apply(this.renderer, this.scene, this.camera, state, cut)) return;
    const night = Math.log(this.sky.state.exposure / DARK_VISION.from) / Math.log(DARK_VISION.to / DARK_VISION.from);
    this.night = Math.min(1, Math.max(0, night));
    this.dark.value = DARK_VISION.strength * this.night;
    const golden = Math.min(1, Math.max(0, (18 - (Math.asin(state.sun[1]) * 180) / Math.PI) / 15));
    this.daySky = EXPOSURE.skyDay + (EXPOSURE.skyGolden - EXPOSURE.skyDay) * golden * golden * (3 - 2 * golden);
    this.warm = golden * (1 - this.night);
    this.punch.value = POST.contrast + POST.noonContrast * (1 - golden) * (1 - this.night);
    this.balance.value.set(...POST.goldenBalance).subScalar(1).multiplyScalar(this.warm).addScalar(1);
    // A photocell: the yard lights up as the sun goes down.
    const below = (Math.asin(state.sun[1]) * 180) / Math.PI;
    this.lamps.power.value = Math.min(1, Math.max(0, (LAMP.onBelowDeg - below) / (LAMP.onBelowDeg - LAMP.fullBelowDeg)));
    // By day the pulses have to be seen against sunlit ground.
    this.energy.gain.value = 1 + 0.9 * (1 - this.night);
    const { x, y, z } = this.sky.source;
    this.rows.state.value.x = x / y;
    this.rows.state.value.y = z / y;
  }

  /** Carries on with the clouds of the last `setSky`. Returns whether they are still changing. */
  advance(): boolean {
    return this.sky.advance(this.renderer, this.scene);
  }

  /** Lens and distance in focus. */
  setLens(focalMm: number, focusM: number): void {
    this.focus.value = focusM;
    this.blurPx.value = (blurAtInfinity(focalMm, focusM) * this.renderer.domElement.width) / 2;
  }

  /** Seconds of life: the pulses advance and the grass moves. */
  tick(seconds: number): void {
    this.energy.tick(seconds);
    if (this.meadow) this.meadow.clock.value += seconds;
  }

  /** Pasture of that day of the year, and the wind in metres per second towards west and north. */
  setSeason(time: Date, wind: readonly [number, number]): void {
    const month = time.getUTCMonth() + (time.getUTCDate() - 1) / 31;
    const i = Math.floor(month);
    const at = (k: number): number => FLORA.green[k % 12] ?? 0;
    const green = at(i) + (at(i + 1) - at(i)) * (month - i);
    this.ground.green.value = green;
    if (!this.meadow) return;
    this.meadow.green = green;
    this.meadow.wind.value.set(...wind);
  }

  setEnergy(state: EnergyState): void {
    this.energy.set(state);
  }

  render(): void {
    const { camera } = this;
    camera.near = Math.min(2, Math.max(0.08, (camera.position.y - this.relief(camera.position.x, camera.position.z)) * 0.08), this.focus.value * 0.2);
    this.near.value = camera.near;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.sky.dome.position.copy(camera.position);
    camera.getWorldDirection(this.forward);
    const bright = Math.max(this.sky.brightness(this.forward), 0.004);
    if (this.stars) {
      // Starlight against the exposure of the night: gone in civil twilight.
      this.stars.power.value = NIGHT.star * this.sky.state.exposure;
      this.stars.mesh.visible = this.stars.power.value > 0.002;
    }
    this.lens.value = Math.min(1.4, Math.max(0.16, (this.daySky ** (1 - this.night) * EXPOSURE.skyNight ** this.night / bright) ** EXPOSURE.lens));
    // Bent over a mirror the lens sees the sky twice.
    const over = Math.min(1, Math.max(0, Math.log(EXPOSURE.closeM[1] / this.focus.value) / Math.log(EXPOSURE.closeM[1] / EXPOSURE.closeM[0])));
    this.lens.value *= 1 - (1 - EXPOSURE.closeStop) * over * this.warm;
    this.sky.burn.value = EXPOSURE.burn * this.warm * this.lens.value;
    const view = viewFrustum(camera);
    const share = farFieldShare(camera.position.y - this.relief(camera.position.x, camera.position.z));
    this.farField.share.value = share;
    this.trackers.instances.reach = share;
    this.trackers.update(camera, view);
    this.equipment.update(camera, view, (2 * Math.tan((camera.fov * Math.PI) / 360)) / this.renderer.domElement.height);
    this.meadow?.update(camera, view);
    this.oaks?.update(camera, view);
    this.aimShadows();
    if (this.energy.year.shown) (this.withYear ??= this.paintYear()).pipeline.render();
    else (this.blurPx.value > BLUR.fromPx ? this.closeUp : this.pipeline).render();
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
    this.sky.shadowReach.value = span * 1.4;
    Object.assign(c, { left: -span, right: span, top: span, bottom: -span, near: 1, far: 1900 });
    c.updateProjectionMatrix();
  }

  dispose(): void {
    this.trackers.dispose();
    this.equipment.dispose();
    this.ground.dispose();
    this.surfaces.dispose();
    this.meadow?.dispose();
    this.oaks?.dispose();
    this.farField.dispose();
    this.stars?.dispose();
    this.sky.dispose();
    this.noise.dispose();
    this.pipeline.dispose();
    this.closeUp.dispose();
    this.withYear?.sheet.dispose();
    this.withYear?.pipeline.dispose();
    void this.renderer.dispose();
  }
}
