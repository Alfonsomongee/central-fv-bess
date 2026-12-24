/**
 * Everything that comes from above: sky, sun, moon, clouds, the haze of the distance, and the light that
 * they give to the ground. One state per instant feeds them all, so they can never disagree.
 */
import { BackSide, Color, DirectionalLight, Mesh, MeshBasicNodeMaterial, Object3D, PMREMGenerator, Scene, SphereGeometry, Vector3, type PerspectiveCamera, type CubeRenderTarget, type Texture, type WebGPURenderer } from "three/webgpu";
import { Fn, acos, cameraPosition, cameraViewMatrix, dot, exp, float, max, mix, normalize, output, positionWorld, smoothstep, sqrt, texture, uniform, vec3, vec4, vector, type N } from "../tsl";
import { CLOUDS, NIGHT, SOIL, HAZE } from "../look";
import { Clouds, type LayerName } from "./clouds";
import { CloudMaps } from "./cloudVolume";
import { lightAt, moonBrightness, type LightState } from "./light";
import { MIE_SCALE_KM, RAYLEIGH, buildTables, luminance, skyRadiance, type AtmosphereTables, type Vec3 } from "./model";
import { SkyView } from "./skyView";

export interface SkyState {
  /** Unit vectors of the scene (+X west, +Y up, +Z north). */
  readonly sun: Vec3;
  readonly moon: Vec3;
  /** Illuminated fraction of the moon. */
  readonly moonLit: number;
  /** Covered fraction of each layer, 0 to 1. */
  readonly cover: Readonly<Record<LayerName, number>>;
  /** Kilometres that the clouds have drifted, towards west and north. */
  readonly drift: readonly [number, number];
  readonly aod: number;
}

const SUN_RADIUS = 0.00465;
const CLOUD_HEIGHT_KM: Readonly<Record<LayerName, number>> = { low: (CLOUDS.low.baseKm + CLOUDS.low.topKm) / 2, mid: CLOUDS.mid.topKm, high: CLOUDS.high.heightKm };

export class SkyLight {
  readonly clouds = new Clouds();
  private readonly maps: CloudMaps;
  readonly view = cameraViewMatrix;
  readonly noise: Texture;
  readonly light = new DirectionalLight(0xffffff, 1);
  readonly target = new Object3D();
  /** Metres that the shadow map covers around the camera. */
  readonly shadowReach = uniform(100);
  readonly dome: Mesh;
  readonly dust = uniform(1);
  readonly exposure = uniform(1);
  /** Burns in a sky brighter than film can hold, keeping its colour; the photograph does it, not the mirrors. */
  readonly burn = uniform(0);
  /** Direction towards the source that casts the shadows. */
  readonly source = new Vector3(0, 1, 0);
  state: LightState;
  private readonly sunDisc = uniform(new Vector3());
  private readonly moonDisc = uniform(new Vector3());
  private readonly airglow = uniform(new Vector3());
  private readonly beta = uniform(new Vector3());
  private readonly sunlight = uniform(new Vector3());
  private readonly groundGlow = uniform(new Color());
  private readonly skyView: SkyView;
  private tables: AtmosphereTables;
  private environment: CubeRenderTarget | null = null;
  private readonly pmrem: PMREMGenerator;
  private readonly environmentScene = new Scene();
  private lastKey = "";
  private sunVector: Vec3 = [0, 1, 0];
  private moonVector: Vec3 = [0, -1, 0];
  private moonPower = 0;
  private toSettle = 0;
  /** Light of the sky on the scale of the picture, now and when the reflections were taken. */
  private lit = 1;
  private environmentLit = 1;

  constructor(renderer: WebGPURenderer, noise: Texture, quality: "high" | "low") {
    this.noise = noise;
    this.tables = buildTables(0.1);
    this.skyView = new SkyView(this.tables);
    this.maps = new CloudMaps(renderer, this.clouds, noise, CLOUDS.map[quality]);
    this.pmrem = new PMREMGenerator(renderer);
    this.state = lightAt(this.tables, [0, 1, 0], [0, -1, 0], 0, 0);
    this.light.target = this.target;

    const material = new MeshBasicNodeMaterial({ side: BackSide, depthWrite: false, fog: false });
    material.colorNode = vector(this.picture());
    this.dome = new Mesh(new SphereGeometry(1, 48, 32), material);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = 10;
    this.dome.scale.setScalar(52000);

    const surroundings = new MeshBasicNodeMaterial({ side: BackSide, fog: false });
    surroundings.colorNode = vector(
      Fn(() => {
      const dir = normalize(positionWorld);
      const up = this.reflected(normalize(vec3(dir.x, max(dir.y, 0.004), dir.z)));
      return mix(this.groundGlow, up, smoothstep(-0.03, 0.02, dir.y));
    })(),
    );
    this.environmentScene.add(new Mesh(new SphereGeometry(50, 32, 24), surroundings));
  }

  /** Clear sky and clouds as a mirror sees them. */
  reflected(dir: N): N {
    return this.behindClouds(this.maps.along(dir), this.skyView.radiance(dir).add(this.airglow));
  }

  private behindClouds(clouds: N, clear: N): N {
    const cloud = clouds.toVar();
    return clear.mul(cloud.a).add(cloud.rgb);
  }

  /** Share of the light of the stars that the clouds let through. */
  clear(dir: N): N {
    return this.maps.along(dir).a.pow(6);
  }

  /** Aerial perspective: air dims what is far, more in blue, and adds the light of the sky behind it. */
  throughAir(colour: N, position: N): N {
    const ray = position.sub(cameraPosition).toVar();
    const whole = ray.length().mul(0.001).toVar();
    const dir = ray.div(whole.mul(1000).add(1e-4));
    // The first kilometres keep their contrast, as a photographer's filter does; the sierras stay in their air.
    const km = whole.mul(whole).div(whole.add(HAZE.clearKm));
    // Mean density of the aerosol along the ray, from its mean height.
    const height = position.y.add(cameraPosition.y).mul(0.0005);
    const through = exp(this.beta.mul(km).mul(exp(height.div(-MIE_SCALE_KM))).negate());
    const behind = this.skyView.radiance(normalize(vec3(dir.x, max(dir.y, 0.006), dir.z)));
    return colour.mul(through).add(behind.add(this.airglow).mul(through.oneMinus()));
  }

  readonly haze: N = Fn(() => vec4(this.throughAir(output.rgb, positionWorld), output.a))();

  /** Light that a matt surface of a normal gives back per unit of reflectance, without shadows. */
  diffuse(normal: N): N {
    const direct = this.sunlight.mul(max(normal.dot(this.clouds.source), 0)).mul(1 / Math.PI);
    return direct.add(this.clouds.ambient.mul(normal.y.mul(0.42).add(0.58)).mul(1 / Math.PI));
  }

  /** Direct light that the clouds leave at a point of the ground. */
  shadow(position: N): N {
    return this.maps.shadow(position);
  }

  /** `cut` draws the clouds of the new instant at once; otherwise they follow strip by strip in `advance`. */
  apply(renderer: WebGPURenderer, scene: Scene, camera: PerspectiveCamera, s: SkyState, cut: boolean): boolean {
    if (Math.abs(s.aod - this.tables.aod) > 0.004) {
      this.tables = buildTables(s.aod);
      this.skyView.setTables(this.tables);
    }
    this.dome.position.copy(camera.position);
    const key = [...s.sun, ...s.moon, s.moonLit, ...Object.values(s.cover), ...s.drift, s.aod].map((v) => v.toFixed(5)).join();
    if (key === this.lastKey) return false;
    this.lastKey = key;

    const overall = 1 - (1 - s.cover.low) * (1 - 0.8 * s.cover.mid) * (1 - 0.3 * s.cover.high);
    this.state = lightAt(this.tables, s.sun, s.moon, s.moonLit, overall * 0.35);
    const { exposure, sun, moon, ambient } = this.state;
    this.exposure.value = exposure;
    this.skyView.sunDirection.value.set(...s.sun);
    this.skyView.moonDirection.value.set(...s.moon);
    this.sunVector = s.sun;
    this.moonVector = s.moon;
    this.moonPower = NIGHT.fullMoon * moonBrightness(s.moonLit);
    this.skyView.sunIrradiance.value.setScalar(exposure);
    this.skyView.moonIrradiance.value.setScalar(this.moonPower * exposure);
    this.airglow.value.set(...NIGHT.airglow).multiplyScalar(exposure);
    this.sunDisc.value.set(...sun).multiplyScalar(exposure / (Math.PI * SUN_RADIUS ** 2) / 90);
    this.moonDisc.value.set(...moon).multiplyScalar(exposure / (Math.PI * SUN_RADIUS ** 2));
    this.beta.value.set(...RAYLEIGH).addScalar(this.tables.mieExtinction);

    // One source casts shadows. They swap while both are far weaker than the twilight.
    const sunRules = s.sun[1] > -0.012 || s.moon[1] < 0;
    const [dir, power] = sunRules ? [s.sun, sun] : [s.moon, moon];
    this.source.set(dir[0], Math.max(dir[1], 0.02), dir[2]).normalize();
    this.light.color.setRGB(power[0], power[1], power[2]);
    this.light.intensity = exposure;
    this.sunlight.value.set(...power).multiplyScalar(exposure);
    this.clouds.source.value.copy(this.source);
    this.clouds.ambient.value.set(...ambient).multiplyScalar(exposure);
    for (const layer of this.clouds.layers) {
      layer.cover.value = s.cover[layer.name];
      const speed = CLOUDS[layer.name].drift;
      layer.drift.value.set(-s.drift[0] * speed, -s.drift[1] * speed);
      layer.light.value.set(...this.state.at(CLOUD_HEIGHT_KM[layer.name])).multiplyScalar(exposure);
    }
    const up = Math.max(0, dir[1]);
    this.clouds.bounce.value.set(...SOIL.dryGrass).multiply(this.sunlight.value.clone().multiplyScalar(up).add(this.clouds.ambient.value));
    // What stands on the ground is lit from below by it, less the part that lies in the shade of the rows.
    this.groundGlow.value.setRGB(...this.clouds.bounce.value.toArray()).multiplyScalar(0.7 / Math.PI);
    this.clouds.air.value = 0.014 + 0.12 * s.aod;
    this.skyView.render(renderer);
    this.lit = exposure * luminance(ambient);
    if (cut) {
      this.maps.drawAll(renderer, this.lit);
      this.toSettle = 0;
    } else {
      this.toSettle = this.maps.stripsToSettle;
    }
    this.maps.expose(this.lit);
    if (cut) this.refreshEnvironment(scene);
    // The reflections keep the light they were taken with until the next ones. The exposure alone would not do:
    // at dusk it goes up ten times in a quarter of an hour because the sky goes down as much.
    scene.environmentIntensity = this.lit / this.environmentLit;
    return true;
  }

  /** One more strip of the clouds. Returns whether there is still something to draw. */
  advance(renderer: WebGPURenderer, scene: Scene): boolean {
    if (this.toSettle === 0) return false;
    this.toSettle -= 1;
    if (this.maps.step(renderer, this.lit)) this.refreshEnvironment(scene);
    this.maps.expose(this.lit);
    return this.toSettle > 0;
  }

  /** Mean brightness of the sky that the camera faces, on the scale of the picture. */
  brightness(forward: Vector3): number {
    const flat = Math.hypot(forward.x, forward.z) || 1;
    let sum = 0;
    let n = 0;
    for (const turn of [-0.3, 0, 0.3]) {
      for (const up of [0.05, 0.22]) {
        const c = Math.cos(turn);
        const t = Math.sin(turn);
        const x = (forward.x * c - forward.z * t) / flat;
        const z = (forward.x * t + forward.z * c) / flat;
        const k = Math.sqrt(1 - up * up);
        const dir: Vec3 = [x * k, up, z * k];
        const l = luminance(skyRadiance(this.tables, dir, this.sunVector, 8)) + this.moonPower * luminance(skyRadiance(this.tables, dir, this.moonVector, 8));
        sum += Math.log(l * this.state.exposure + 1e-4);
        n += 1;
      }
    }
    return Math.exp(sum / n);
  }

  dispose(): void {
    this.skyView.dispose();
    this.maps.dispose();
    this.pmrem.dispose();
    this.environment?.dispose();
    (this.dome.material as MeshBasicNodeMaterial).dispose();
    this.dome.geometry.dispose();
  }

  private refreshEnvironment(scene: Scene): void {
    const next = this.pmrem.fromScene(this.environmentScene, 0, 0.1, 100, { size: 64, renderTarget: this.environment });
    this.environment = next;
    scene.environment = next.texture;
    this.environmentLit = this.lit;
    scene.environmentIntensity = 1;
  }

  private picture(): N {
    return Fn(() => {
      const dir = normalize(positionWorld.sub(cameraPosition)).toVar();
      const clear = this.skyView.radiance(dir).add(this.airglow).toVar();
      const toSun = this.skyView.sunDirection;
      const angle = acos(dot(dir, toSun).clamp(-1, 1));
      const rim = sqrt(max(float(1).sub(angle.div(SUN_RADIUS).pow(2)), 0));
      clear.addAssign(this.sunDisc.mul(smoothstep(SUN_RADIUS * 1.06, SUN_RADIUS * 0.94, angle)).mul(rim.mul(0.6).add(0.4)));
      // The moon is a sphere lit by the sun of the scene, so its phase and its tilt come out by themselves.
      const toMoon = this.skyView.moonDirection;
      const off = acos(dot(dir, toMoon).clamp(-1, 1)).div(SUN_RADIUS);
      const side = normalize(dir.sub(toMoon.mul(dot(dir, toMoon)))).mul(off.min(1));
      const normal = side.sub(toMoon.mul(sqrt(max(off.mul(off).oneMinus(), 0))));
      const maria = texture(this.noise, side.xy.mul(0.11).add(0.31)).r;
      const face = smoothstep(-0.02, 0.12, dot(normal, toSun)).mul(maria.mul(0.9).add(0.45));
      clear.addAssign(this.moonDisc.mul(face).mul(smoothstep(1.05, 0.97, off)));
      const clouds = this.maps.detailed(dir).toVar();
      const seen = this.behindClouds(clouds, clear).toVar();
      // The glare of the lens, brightest where the sun is: without it the disc would float in an even glow.
      const glare = this.sunlight.mul(exp(angle.div(-0.03)).mul(3.2).add(exp(angle.div(-0.11)).mul(0.75))).mul(clouds.a);
      return seen.div(seen.dot(vec3(0.2126, 0.7152, 0.0722)).mul(this.burn).mul(smoothstep(0, 0.14, dir.y)).add(1)).add(glare);
    })();
  }
}
