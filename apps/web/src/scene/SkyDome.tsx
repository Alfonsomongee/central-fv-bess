/**
 * Physical atmospheric sky dome (Rayleigh/Mie GLSL gradient + solar disc + subtle starfield),
 * dynamic PMREM sky reflections (IBL), target-tracking real-time shadows and dusk/night
 * substation utility floodlighting (DESIGN §6, ADR 0012).
 */
import { useFrame, useThree } from "@react-three/fiber";
import { color, sceneMaterial, sceneSky } from "@vega/ui-tokens";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  BackSide,
  Color,
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  Object3D,
  PMREMGenerator,
  PointLight,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  type Texture,
} from "three";
import type { FieldLayout } from "../data/layout";
import { stepFromLocalTime, type RunData } from "../data/run";
import { getPlayhead, sampleAzimuthDeg, sampleSignal } from "../data/store";
import { fogDensity, horizonColor, type Rgb } from "./atmosphere";
import { sunDirection, toScene } from "./frame";
import { applyCloudUniform, cloudCover, cloudUniform, coverAt, directSunFactor } from "./clouds";
import { buildSkyEnvironment } from "./textures";

const UP = new Vector3(0, 1, 0);
const LIGHT_DAY = new Color(color.textPrimary);
const LIGHT_WARM = new Color(sceneSky.warmHorizon);
const LIGHT_NIGHT = new Color(sceneSky.nightHemisphere);
const HEMI_DAY = new Color(sceneSky.dayHemisphere);
const SCRATCH_HORIZON: Rgb = { r: 0, g: 0, b: 0 };
const SCRATCH_SUN = new Color();
const SCRATCH_HEMI = new Color();
const SCRATCH_DIR = new Vector3();
const SCRATCH_TARGET = new Vector3();

const SKY_VERT = /* glsl */ `
varying vec3 vWorldDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FRAG = /* glsl */ `
uniform vec3 uSunDir;
uniform float uSunEl;
uniform vec3 uHorizon; // shared with the scene fog (atmosphere.ts)
uniform vec4 uCloud; // clouds.ts: drift xy, cover, shadow strength
varying vec3 vWorldDir;

float cHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 19.19);
  return fract(p.x * p.y);
}
float cNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(cHash(i), cHash(i + vec2(1.0, 0.0)), u.x), mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float cFbm(vec2 p) {
  return cNoise(p) * 0.5 + cNoise(p * 2.03 + 3.1) * 0.3 + cNoise(p * 4.1 + 7.7) * 0.2;
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec3 dir = normalize(vWorldDir);
  float h = clamp(dir.y, -0.2, 1.0);
  float hPos = max(h, 0.0);

  // Smooth elevation factors: deep night (<= -10°), twilight (-10..12°), clear day (>= 15°)
  float day = smoothstep(-2.0, 22.0, uSunEl);
  float twilight = smoothstep(-13.0, 2.0, uSunEl) * (1.0 - smoothstep(4.0, 24.0, uSunEl));
  float night = 1.0 - smoothstep(-12.0, 2.0, uSunEl);

  // Deep slate-blue Extremadura zenith with clean restrained horizon (zero muddy wash, zero neon)
  vec3 zenithNight = vec3(0.055, 0.082, 0.135);
  vec3 zenithTwil  = vec3(0.085, 0.145, 0.255);
  vec3 zenithDay   = vec3(0.155, 0.305, 0.515);

  vec3 zenith = zenithNight * night + zenithTwil * twilight + zenithDay * day;
  vec3 horiz  = uHorizon;

  // Sharper Rayleigh vertical falloff keeps deep slate zenith visible while hugging warmth to the horizon
  float grad = pow(1.0 - hPos, 3.6);
  vec3 col = mix(zenith, horiz, grad);

  // Subtle ground bounce below horizon
  vec3 groundTint = mix(vec3(0.10, 0.11, 0.12), vec3(0.45, 0.41, 0.34), day + twilight * 0.35);
  col = mix(groundTint, col, smoothstep(-0.08, 0.02, h));

  // Mie forward scattering aureole and solar disc
  float cosSun = max(dot(dir, normalize(uSunDir)), 0.0);
  float sunVis = smoothstep(-3.0, 2.0, uSunEl);
  float warmPhase = 1.0 - smoothstep(2.0, 24.0, uSunEl);
  vec3 mieColor = mix(vec3(0.98, 0.96, 0.92), vec3(0.95, 0.64, 0.38), warmPhase);
  float mieGlow = pow(cosSun, 7.0) * (0.28 + 0.55 * warmPhase) * smoothstep(-0.05, 0.35, h) * sunVis;
  float mieCore = pow(cosSun, 140.0) * 0.75 * sunVis;
  float sunDisc = smoothstep(0.99945, 0.99985, cosSun) * smoothstep(-0.5, 1.5, uSunEl) * 1.9;
  float cover = uCloud.z;
  col += mieColor * (mieGlow * (1.0 - 0.6 * cover) + (mieCore + sunDisc) * (1.0 - 0.9 * cover));

  // Overcast flattens and greys the sky; the same field drifts as the ground shadows do.
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(lum) * vec3(0.97, 0.99, 1.03), 0.55 * cover);
  if (cover > 0.001 && h > 0.0) {
    vec2 cuv = dir.xz / (dir.y + 0.12) * 1.6 + uCloud.xy * 0.08;
    float n = cFbm(cuv);
    float edge = 1.0 - cover * 0.85;
    float m = smoothstep(edge - 0.08, edge + 0.14, n) * smoothstep(0.0, 0.12, h);
    vec3 lit = mix(vec3(0.78, 0.80, 0.84), vec3(1.0, 0.97, 0.93), clamp(day + twilight * 0.6, 0.0, 1.0));
    vec3 base = mix(lit, lit * 0.62, cover);
    vec3 cloudCol = base * (0.35 + 0.65 * (day + twilight * 0.5)) + mieColor * pow(cosSun, 6.0) * 0.25 * sunVis;
    col = mix(col, cloudCol, m * 0.92);
  }

  // Subtle warm horizon belt on the solar azimuth during dawn/dusk
  float azMatch = pow(max(dot(normalize(vec2(dir.x, dir.z)), normalize(vec2(uSunDir.x, uSunDir.z))), 0.0), 3.0);
  col += vec3(0.42, 0.24, 0.12) * azMatch * pow(1.0 - hPos, 6.0) * twilight * smoothstep(-0.03, 0.04, h);

  // Restrained deterministic starfield on deep night sky (high elevation only)
  if (night > 0.25 && h > 0.08) {
    vec2 starUv = floor(vec2(atan(dir.z, dir.x) * 180.0, asin(clamp(dir.y, -1.0, 1.0)) * 180.0));
    float s = hash21(starUv);
    if (s > 0.9965) {
      float mag = (s - 0.9965) / 0.0035;
      col += vec3(0.75, 0.82, 0.92) * mag * night * smoothstep(0.08, 0.35, h) * 0.55;
    }
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

interface OrbitControlsLike {
  readonly target: Vector3;
}

function hasTarget(c: unknown): c is OrbitControlsLike {
  return typeof c === "object" && c !== null && "target" in c && c.target instanceof Vector3;
}

/**
 * Shadow intensity and auto-update cadence by solar elevation. Keeping `castShadow = true`
 * permanently on the directional light and modulating `shadow.intensity` prevents Three.js from
 * mutating `NUM_DIR_LIGHT_SHADOWS` and recompiling all PBR shaders at twilight/night boundaries.
 */
export function directionalShadowState(elDeg: number): { readonly intensity: number; readonly autoUpdate: boolean } {
  if (elDeg > 0) return { intensity: 1, autoUpdate: true };
  if (elDeg > -12) {
    const t = (elDeg + 12) / 12;
    const on = t > 0.35;
    return { intensity: on ? 1 : 0, autoUpdate: on };
  }
  return { intensity: 0, autoUpdate: false };
}

export function SkyAndLighting({
  run,
  layout,
  width,
  quality,
}: {
  run: RunData;
  layout: FieldLayout;
  width: number;
  quality: "high" | "low";
}) {
  const gl = useThree((st) => st.gl);
  const scene = useThree((st) => st.scene);
  const camera = useThree((st) => st.camera);
  const controls = useThree((st) => st.controls);
  const invalidate = useThree((st) => st.invalidate);

  const hemiRef = useRef<HemisphereLight>(null);
  const dirRef = useRef<DirectionalLight>(null);
  const subLightRef = useRef<PointLight>(null);
  const bessLightRef = useRef<PointLight>(null);
  const sunTarget = useMemo(() => new Object3D(), []);
  const fogObj = useMemo(() => new FogExp2(sceneSky.horizonDay, fogDensity(90)), []);
  const coverSeries = useMemo(() => cloudCover(run), [run]);
  const skyMat = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: BackSide,
        depthWrite: false,
        uniforms: {
          uSunDir: { value: new Vector3(0.4, 0.6, -0.5) },
          uSunEl: { value: 30 },
          uHorizon: { value: new Vector3() },
          uCloud: cloudUniform,
        },
      }),
    [],
  );

  const pmremRef = useRef<PMREMGenerator | null>(null);
  const envCacheRef = useRef<Partial<Record<"night" | "twilight" | "day", Texture>>>({});
  const lastEnvBucketRef = useRef<"night" | "twilight" | "day" | null>(null);
  const lastPosRef = useRef<number>(Number.NaN);
  const lastTargetSnapRef = useRef<string>("");
  const runRef = useRef(run);
  runRef.current = run;

  const [subX, subZ] = toScene(
    (layout.substation[0] + layout.substation[2]) / 2,
    (layout.substation[1] + layout.substation[3]) / 2,
  );
  const [bessX, bessZ] = useMemo(() => {
    const xs = layout.bessBlocks.flatMap((b) => [b.rect[0], b.rect[2]]);
    const zs = layout.bessBlocks.flatMap((b) => [b.rect[1], b.rect[3]]);
    return toScene((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2);
  }, [layout]);

  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    pmrem.compileEquirectangularShader();
    pmremRef.current = pmrem;
    if (quality === "high") {
      // Prewarm night IBL on desktop so stepping into twilight/night never stalls mid-flight.
      const nightEnv = buildSkyEnvironment(pmrem, -18, 0, quality);
      if (nightEnv) envCacheRef.current.night = nightEnv;
      const currentRun = runRef.current;
      const initEl = sampleSignal(currentRun, "solar_elevation_deg", getPlayhead());
      // Only prewarm twilight when not starting in twilight (intro sunrise / step 3 keep live solar azimuth).
      if (initEl <= -8 || initEl >= 14) {
        const eveningHhmm = currentRun.manifest.chapters["4_evening_discharge_local"];
        const eveningIdx = eveningHhmm ? stepFromLocalTime(currentRun, eveningHhmm) : -1;
        const sampleIdx = eveningIdx >= 0 ? eveningIdx : Math.max(0, currentRun.steps - 1);
        const eveningAz = sampleAzimuthDeg(currentRun, sampleIdx);
        const twilightEnv = buildSkyEnvironment(pmrem, 4, eveningAz, quality);
        if (twilightEnv) envCacheRef.current.twilight = twilightEnv;
      }
    }
    return () => {
      for (const tex of Object.values(envCacheRef.current)) tex.dispose();
      envCacheRef.current = {};
      lastEnvBucketRef.current = null;
      pmrem.dispose();
      pmremRef.current = null;
      scene.environment = null;
      scene.fog = null;
    };
  }, [gl, scene, quality]);

  const updateEnvironment = (elDeg: number, azDeg: number) => {
    const pmrem = pmremRef.current;
    if (!pmrem) return;
    const bucket: "night" | "twilight" | "day" = elDeg <= -8 ? "night" : elDeg < 14 ? "twilight" : "day";
    if (bucket === lastEnvBucketRef.current) {
      scene.environmentIntensity = elDeg <= -8 ? 0.5 : elDeg < 12 ? 0.72 : 0.85;
      return;
    }
    let tex = envCacheRef.current[bucket];
    if (!tex) {
      const sampleEl = bucket === "night" ? -18 : bucket === "twilight" ? 4 : 38;
      tex = buildSkyEnvironment(pmrem, sampleEl, azDeg, quality) ?? undefined;
      if (tex) envCacheRef.current[bucket] = tex;
    }
    if (!tex) return;
    scene.environment = tex;
    scene.environmentIntensity = elDeg <= -8 ? 0.5 : elDeg < 12 ? 0.72 : 0.85;
    lastEnvBucketRef.current = bucket;
  };

  const applyAt = (pos: number, forceShadowUpdate: boolean) => {
    const az = sampleAzimuthDeg(run, pos);
    const el = sampleSignal(run, "solar_elevation_deg", pos);
    const cover = coverAt(coverSeries, pos);
    applyCloudUniform(pos, cover, el);
    const sunFactor = directSunFactor(cover);

    const [dx, dy, dz] = sunDirection(az, Math.max(el, -12));
    SCRATCH_DIR.set(dx, dy, dz).normalize();
    (skyMat.uniforms.uSunDir?.value as Vector3 | undefined)?.copy(SCRATCH_DIR);
    if (skyMat.uniforms.uSunEl) skyMat.uniforms.uSunEl.value = el;

    // Horizon haze: the sky gradient and the fog share one colour, so distant terrain and
    // the horizon ridge dissolve into the sky instead of reading as a band.
    const hz = horizonColor(el, SCRATCH_HORIZON);
    (skyMat.uniforms.uHorizon?.value as Vector3 | undefined)?.set(hz.r, hz.g, hz.b);
    fogObj.color.setRGB(hz.r, hz.g, hz.b, SRGBColorSpace);
    fogObj.density = fogDensity(el);
    scene.fog = fogObj;

    updateEnvironment(el, az);

    // Focus shadow frustum around active OrbitControls target (snapped to texel grid to prevent shimmer)
    if (hasTarget(controls)) SCRATCH_TARGET.copy(controls.target);
    else SCRATCH_TARGET.set(subX, 0, subZ);

    const camDist = camera.position.distanceTo(SCRATCH_TARGET);
    const halfSpan = Math.min(340, Math.max(48, camDist * 0.62));
    const snapStep = Math.max(2, halfSpan / 16);
    const snapX = Math.round(SCRATCH_TARGET.x / snapStep) * snapStep;
    const snapZ = Math.round(SCRATCH_TARGET.z / snapStep) * snapStep;
    const snapKey = `${String(snapX)}:${String(snapZ)}:${String(Math.round(halfSpan / 15))}`;

    const hemi = hemiRef.current;
    const dir = dirRef.current;
    if (hemi && dir) {
      if (forceShadowUpdate || snapKey !== lastTargetSnapRef.current || Math.abs(pos - lastPosRef.current) > 1e-4) {
        sunTarget.position.set(snapX, 0, snapZ);
        sunTarget.updateMatrixWorld();

        const sc = dir.shadow.camera;
        if (Math.abs(sc.right - halfSpan) > 8) {
          sc.left = -halfSpan;
          sc.right = halfSpan;
          sc.top = halfSpan;
          sc.bottom = -halfSpan;
          sc.near = 10;
          sc.far = 2600;
          sc.updateProjectionMatrix();
        }
        lastTargetSnapRef.current = snapKey;
      }

      const sh = directionalShadowState(el);
      dir.shadow.intensity = sh.intensity;
      // Allocate the shadow map once on cold night loads, then skip shadow renders at night.
      dir.shadow.autoUpdate = sh.autoUpdate || dir.shadow.map === null;

      if (el > 0) {
        const sunElev = Math.max(0, SCRATCH_DIR.dot(UP));
        const warmth = Math.max(0, 1 - el / 22);
        SCRATCH_SUN.copy(LIGHT_DAY).lerp(LIGHT_WARM, warmth * 0.55);
        hemi.color.copy(HEMI_DAY);
        // Under cloud the beam weakens and the sky fill takes over (diffuse light).
        hemi.intensity = (0.38 + 0.34 * sunElev) * (1 + 0.55 * cover);
        dir.color.copy(SCRATCH_SUN);
        dir.intensity = (1.55 + 1.65 * sunElev) * sunFactor;
        // Clamp minimum shadow light elevation to 7° so grazing sunrise shadows stay crisp without z-fighting
        const shadowEl = Math.max(el, 7);
        const [sx, sy, sz] = sunDirection(az, shadowEl);
        dir.position.set(snapX + sx * 900, sy * 900, snapZ + sz * 900);
      } else if (el > -12) {
        const t = (el + 12) / 12;
        const [sx, sy, sz] = sunDirection(az, 10);
        SCRATCH_HEMI.copy(LIGHT_NIGHT).lerp(LIGHT_WARM, t * 0.55);
        hemi.color.copy(SCRATCH_HEMI);
        hemi.intensity = 0.48 + 0.22 * t;
        dir.color.copy(LIGHT_WARM);
        dir.intensity = 0.55 * t;
        dir.position.set(snapX + sx * 900, sy * 900, snapZ + sz * 900);
      } else {
        const [mx, my, mz] = sunDirection(215, 34);
        hemi.color.copy(LIGHT_NIGHT);
        hemi.intensity = 0.72;
        dir.color.copy(LIGHT_NIGHT);
        dir.intensity = 0.52;
        dir.position.set(snapX + mx * 900, my * 900, snapZ + mz * 900);
      }
    }

    // Subtle warm utility floodlighting on substation & BESS yard at dusk/night (el < 3°)
    const nightWork = Math.min(1, Math.max(0, (3 - el) / 8));
    if (subLightRef.current) subLightRef.current.intensity = nightWork * 950;
    if (bessLightRef.current) bessLightRef.current.intensity = nightWork * 820;

    lastPosRef.current = pos;
  };

  useLayoutEffect(() => {
    applyAt(getPlayhead(), true);
    invalidate();
  }, [run, layout, width, quality, invalidate]);

  useFrame(() => {
    const pos = getPlayhead();
    applyAt(pos, false);
  });

  const shadowMapSize = quality === "high" ? 1536 : 1024;
  return (
    <>
      <mesh position={[subX, 0, subZ]} material={skyMat} frustumCulled={false} renderOrder={-10}>
        <sphereGeometry args={[width * 4.4, 32, 20]} />
      </mesh>
      <hemisphereLight ref={hemiRef} args={[sceneSky.dayHemisphere, sceneMaterial.ground, 0.72]} />
      <directionalLight
        ref={dirRef}
        color={color.textPrimary}
        target={sunTarget}
        intensity={2.2}
        castShadow
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-bias={-0.00035}
        shadow-normalBias={0.04}
      />
      <primitive object={sunTarget} />
      {/* Warm substation and BESS yard utility floodlights active only during twilight/night */}
      <pointLight
        ref={subLightRef}
        position={[subX, 24, subZ + 6]}
        color={sceneSky.warmHorizon}
        intensity={0}
        distance={220}
        decay={1.7}
      />
      <pointLight
        ref={bessLightRef}
        position={[bessX, 20, bessZ]}
        color={sceneSky.warmHorizon}
        intensity={0}
        distance={210}
        decay={1.7}
      />
    </>
  );
}
