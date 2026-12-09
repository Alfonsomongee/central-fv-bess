/**
 * The plant at real scale (W2-6): ground, PV field, BESS yard, substation pad, fence and line,
 * placed from layout.json; trackers and sun driven by the run at the current step.
 */
import { Line, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { color, sceneMaterial, sceneSky } from "@vega/ui-tokens";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  Color,
  DirectionalLight,
  Euler,
  Fog,
  HemisphereLight,
  Matrix4,
  Mesh,
  Object3D,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type InstancedMesh,
  type Material,
} from "three";
import { trackerCentres, type FieldLayout, type Rect } from "../data/layout";
import { registryNumber, type Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { getPlayhead, sampleAzimuthDeg, sampleSignal, subscribePlayhead } from "../data/store";
import { blockAt, blockOfInstance } from "../equipment/sheet";
import { CHAPTER_TRANSITION_MS, easeOut } from "../story/playback";
import type { CameraPose } from "./cameras";
import { fromScene, sunDirection, toScene, trackerRotationZ } from "./frame";

const ASSET_URL = `${import.meta.env.BASE_URL}assets/`;

interface Part {
  readonly geometry: BufferGeometry;
  readonly material: Material;
}

/** Geometry and material of every mesh of a parametric asset (ADR 0003). */
function useAssetParts(name: string): Part[] {
  const gltf = useGLTF(`${ASSET_URL}${name}.glb`, false);
  return useMemo(() => {
    const parts: Part[] = [];
    gltf.scene.traverse((o) => {
      if (o instanceof Mesh) {
        const mesh = o as Mesh<BufferGeometry, Material>;
        parts.push({ geometry: mesh.geometry, material: mesh.material });
      }
    });
    return parts;
  }, [gltf]);
}

/** One InstancedMesh per part, all sharing the same instance matrices. */
/** Pointer travel (px) above which a press is an orbit drag, not a click on equipment. */
const CLICK_MAX_DRAG_PX = 4;

function Instanced({
  parts,
  matrices,
  onPick,
}: {
  parts: Part[];
  matrices: readonly Matrix4[];
  onPick?: (instance: number) => void;
}) {
  const refs = useRef<(InstancedMesh | null)[]>([]);
  const dom = useThree((st) => st.gl.domElement);
  // Matrices written by hand do not trigger a frame on their own (matters with frameloop="demand").
  const invalidate = useThree((st) => st.invalidate);
  useLayoutEffect(() => {
    for (const mesh of refs.current) {
      if (!mesh) continue;
      matrices.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    invalidate();
  }, [matrices, invalidate]);
  return (
    <>
      {parts.map((p, i) => (
        <instancedMesh
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          args={[p.geometry, p.material, matrices.length]}
          frustumCulled={false}
          {...(onPick && {
            onClick: (e: ThreeEvent<MouseEvent>) => {
              if (e.delta > CLICK_MAX_DRAG_PX || e.instanceId === undefined) return;
              e.stopPropagation();
              onPick(e.instanceId);
            },
            onPointerOver: () => {
              dom.style.cursor = "pointer";
            },
            onPointerOut: () => {
              dom.style.cursor = "";
            },
          })}
        />
      ))}
    </>
  );
}

const UP = new Vector3(0, 1, 0);

function matrixAt(xEast: number, y: number, zNorth: number, rotZ = 0): Matrix4 {
  const [x, z] = toScene(xEast, zNorth);
  const q = new Quaternion().setFromEuler(new Euler(0, 0, rotZ));
  return new Matrix4().compose(new Vector3(x, y, z), q, new Vector3(1, 1, 1));
}

type Pick = (equipmentId: string | null) => void;

function Field({
  layout,
  registry,
  run,
  showPiles,
  onPick,
}: {
  layout: FieldLayout;
  registry: Registry;
  run: RunData;
  showPiles: boolean;
  onPick: Pick;
}) {
  const trackerParts = useAssetParts("tracker-1p");
  const pileParts = useAssetParts("tracker-pile");
  const axisHeight = registryNumber(registry, "pv.tracker_axis_height_m");
  const pileSpacing = registryNumber(registry, "asset.pile_spacing_m");
  const dom = useThree((st) => st.gl.domElement);
  const invalidate = useThree((st) => st.invalidate);

  const centres = useMemo(
    () =>
      layout.pvBlocks.flatMap((b) =>
        trackerCentres(b).map((c) => {
          const [sx, sz] = toScene(c[0], c[1]);
          return { c, sx, sz, len: b.trackerLengthM };
        }),
      ),
    [layout],
  );
  const trackerRefs = useRef<(InstancedMesh | null)[]>([]);
  const lastAngleRef = useRef<number>(Number.NaN);

  const initTrackerMatrices = (angleDeg: number) => {
    const rotZ = trackerRotationZ(angleDeg);
    const cos = Math.cos(rotZ);
    const sin = Math.sin(rotZ);
    for (const mesh of trackerRefs.current) {
      if (!mesh) continue;
      const arr = mesh.instanceMatrix.array;
      for (let i = 0; i < centres.length; i++) {
        const pt = centres[i];
        if (!pt) continue;
        const o = i * 16;
        arr[o + 0] = cos;
        arr[o + 1] = sin;
        arr[o + 2] = 0;
        arr[o + 3] = 0;
        arr[o + 4] = -sin;
        arr[o + 5] = cos;
        arr[o + 6] = 0;
        arr[o + 7] = 0;
        arr[o + 8] = 0;
        arr[o + 9] = 0;
        arr[o + 10] = 1;
        arr[o + 11] = 0;
        arr[o + 12] = pt.sx;
        arr[o + 13] = axisHeight;
        arr[o + 14] = pt.sz;
        arr[o + 15] = 1;
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    lastAngleRef.current = angleDeg;
  };

  const updateTrackerRotation = (angleDeg: number) => {
    const rotZ = trackerRotationZ(angleDeg);
    const cos = Math.cos(rotZ);
    const sin = Math.sin(rotZ);
    for (const mesh of trackerRefs.current) {
      if (!mesh) continue;
      const arr = mesh.instanceMatrix.array;
      for (let i = 0; i < centres.length; i++) {
        const o = i * 16;
        arr[o + 0] = cos;
        arr[o + 1] = sin;
        arr[o + 4] = -sin;
        arr[o + 5] = cos;
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
    lastAngleRef.current = angleDeg;
  };

  useLayoutEffect(() => {
    initTrackerMatrices(sampleSignal(run, "tracker_angle_deg", getPlayhead()));
    invalidate();
  }, [centres, axisHeight, run, trackerParts, invalidate]);

  useFrame(() => {
    const angleDeg = sampleSignal(run, "tracker_angle_deg", getPlayhead());
    if (Math.abs(angleDeg - lastAngleRef.current) > 1e-4) {
      updateTrackerRotation(angleDeg);
    }
  });

  const piles = useMemo(() => {
    if (!showPiles) return [];
    const out: Matrix4[] = [];
    for (const { c, len } of centres) {
      const n = Math.max(2, Math.round(len / pileSpacing) + 1);
      for (let k = 0; k < n; k++) out.push(matrixAt(c[0], 0, c[1] - len / 2 + (k * len) / (n - 1)));
    }
    return out;
  }, [centres, pileSpacing, showPiles]);

  const blockIds = useMemo(() => layout.pvBlocks.map((b) => b.id), [layout]);
  const counts = useMemo(() => layout.pvBlocks.map((b) => b.rows * b.columns), [layout]);
  return (
    <>
      {trackerParts.map((p, i) => (
        <instancedMesh
          key={i}
          ref={(el) => {
            trackerRefs.current[i] = el;
          }}
          args={[p.geometry, p.material, centres.length]}
          frustumCulled={false}
          onClick={(e: ThreeEvent<MouseEvent>) => {
            if (e.delta > CLICK_MAX_DRAG_PX || e.instanceId === undefined) return;
            e.stopPropagation();
            onPick(blockOfInstance(blockIds, counts, e.instanceId));
          }}
          onPointerOver={() => {
            dom.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            dom.style.cursor = "";
          }}
        />
      ))}
      {showPiles && piles.length > 0 && <Instanced parts={pileParts} matrices={piles} />}
    </>
  );
}

function BessYard({ layout, onPick }: { layout: FieldLayout; onPick: Pick }) {
  const parts = useAssetParts("bess-container");
  const matrices = useMemo(
    () =>
      layout.bessBlocks.flatMap((b) =>
        b.containers.map((r) => matrixAt((r[0] + r[2]) / 2, 0, (r[1] + r[3]) / 2)),
      ),
    [layout],
  );
  const blockIds = layout.bessBlocks.map((b) => b.id);
  const counts = layout.bessBlocks.map((b) => b.containers.length);
  return (
    <Instanced
      parts={parts}
      matrices={matrices}
      onPick={(i) => {
        onPick(blockOfInstance(blockIds, counts, i));
      }}
    />
  );
}

/** Outline of the selected equipment's blocks along the ground perimeter. */
function Highlight({ rects, lift }: { rects: readonly Rect[]; lift: number }) {
  return (
    <>
      {rects.map((r, i) => (
        <Line key={i} points={outline(r, lift)} color={color.textPrimary} lineWidth={2} />
      ))}
    </>
  );
}

/** Flat rectangle on the ground (x east, z north rect). */
function Pad({
  rect,
  fill,
  lift,
  onClick,
}: {
  rect: Rect;
  fill: string;
  lift: number;
  /** Plan point (x east, z north) of a click that was not an orbit drag. */
  onClick?: (xEastM: number, zNorthM: number) => void;
}) {
  const [x0, z0] = toScene(rect[0], rect[1]);
  const [x1, z1] = toScene(rect[2], rect[3]);
  return (
    <mesh
      position={[(x0 + x1) / 2, lift, (z0 + z1) / 2]}
      rotation={[-Math.PI / 2, 0, 0]}
      onClick={(e) => {
        if (!onClick || e.delta > CLICK_MAX_DRAG_PX) return;
        onClick(...fromScene(e.point.x, e.point.z));
      }}
    >
      <planeGeometry args={[Math.abs(x1 - x0), Math.abs(z1 - z0)]} />
      <meshStandardMaterial
        color={fill}
        roughness={1}
        polygonOffset={lift > 0}
        polygonOffsetFactor={lift > 0 ? -2 : 0}
        polygonOffsetUnits={lift > 0 ? -2 : 0}
      />
    </mesh>
  );
}

function outline(rect: Rect, lift: number): [number, number, number][] {
  const corners: [number, number][] = [
    [rect[0], rect[1]],
    [rect[2], rect[1]],
    [rect[2], rect[3]],
    [rect[0], rect[3]],
    [rect[0], rect[1]],
  ];
  return corners.map(([e, n]) => {
    const [x, z] = toScene(e, n);
    return [x, lift, z];
  });
}

/** Everything that is not equipment: ground, gravel pads, fence and evacuation line. */
function Site({ layout, onPick }: { layout: FieldLayout; onPick: Pick }) {
  const xs = [layout.fence[0], layout.fence[2], layout.substation[0], ...layout.bessBlocks.map((b) => b.rect[0])];
  const zs = [layout.fence[3], ...layout.line.map((p) => p[1])];
  // Wide enough that the ground reaches the horizon from the overview camera.
  const margin = (Math.max(...xs) - Math.min(...xs)) * 4;
  const ground: Rect = [Math.min(...xs) - margin, Math.min(...zs) - margin, Math.max(...xs) + margin, Math.max(...zs) + margin];
  // Gravel pad matching the exact BESS block union from layout.json (verified non-overlapping by the engine).
  const bessPad: Rect | null =
    layout.bessBlocks.length > 0
      ? [
          Math.min(...layout.bessBlocks.map((b) => b.rect[0])),
          Math.min(...layout.bessBlocks.map((b) => b.rect[1])),
          Math.max(...layout.bessBlocks.map((b) => b.rect[2])),
          Math.max(...layout.bessBlocks.map((b) => b.rect[3])),
        ]
      : null;
  const line = layout.line.map(([e, n]): [number, number, number] => {
    const [x, z] = toScene(e, n);
    return [x, 0.12, z];
  });
  return (
    <>
      <Pad
        rect={ground}
        fill={sceneMaterial.ground}
        lift={0}
        onClick={(xEast, zNorth) => {
          onPick(blockAt(layout, xEast, zNorth));
        }}
      />
      <Pad rect={layout.substation} fill={sceneMaterial.gravel} lift={0.08} />
      {bessPad && (
        <Pad
          rect={bessPad}
          fill={sceneMaterial.gravel}
          lift={0.08}
          onClick={(xEast, zNorth) => {
            onPick(blockAt(layout, xEast, zNorth));
          }}
        />
      )}
      <Line points={outline(layout.fence, 0.12)} color={color.line} lineWidth={1} />
      <Line points={line} color={color.line} lineWidth={1} />
    </>
  );
}

const SKY_NIGHT = new Color(sceneSky.night);
const SKY_TWILIGHT = new Color(sceneSky.twilight);
const SKY_DAY = new Color(sceneSky.day);
const LIGHT_DAY = new Color(color.textPrimary);
const LIGHT_WARM = new Color(sceneSky.warmHorizon);
const LIGHT_NIGHT = new Color(sceneSky.nightHemisphere);
const SCRATCH_SKY = new Color();
const SCRATCH_SUN = new Color();
const SCRATCH_HEMI = new Color();
const SCRATCH_DIR = new Vector3();

/** Writes desaturated sky/horizon tone driven strictly by solar elevation into `out` (DESIGN §6). */
function writeSkyColor(elDeg: number, out: Color): Color {
  if (elDeg <= -12) return out.copy(SKY_NIGHT);
  if (elDeg <= 0) return out.copy(SKY_NIGHT).lerp(SKY_TWILIGHT, (elDeg + 12) / 12);
  if (elDeg < 20) return out.copy(SKY_TWILIGHT).lerp(SKY_DAY, elDeg / 20);
  return out.copy(SKY_DAY);
}

/** Smooth 60 fps sun, hemisphere fill, sky clear colour and fog driven by fractional playhead. */
function SunAndSky({ run, target, width }: { run: RunData; target: Vector3; width: number }) {
  const scene = useThree((st) => st.scene);
  const invalidate = useThree((st) => st.invalidate);
  const hemiRef = useRef<HemisphereLight>(null);
  const dirRef = useRef<DirectionalLight>(null);
  const sunTarget = useMemo(() => new Object3D(), []);
  const bgColor = useMemo(() => new Color(sceneSky.day), []);
  const fogObj = useMemo(() => new Fog(sceneSky.day, width * 1.1, width * 3.8), [width]);
  const lastPosRef = useRef(Number.NaN);

  sunTarget.position.copy(target);

  const applyAt = (pos: number) => {
    const az = sampleAzimuthDeg(run, pos);
    const el = sampleSignal(run, "solar_elevation_deg", pos);
    writeSkyColor(el, SCRATCH_SKY);
    bgColor.copy(SCRATCH_SKY);
    fogObj.color.copy(SCRATCH_SKY);
    scene.background = bgColor;
    scene.fog = fogObj;

    const hemi = hemiRef.current;
    const dir = dirRef.current;
    if (!hemi || !dir) return;

    if (el > 0) {
      const [dx, dy, dz] = sunDirection(az, el);
      SCRATCH_DIR.set(dx, dy, dz);
      const day = Math.max(0, SCRATCH_DIR.dot(UP));
      const warmth = Math.max(0, 1 - el / 18);
      SCRATCH_SUN.copy(LIGHT_DAY).lerp(LIGHT_WARM, warmth * 0.7);
      hemi.color.copy(LIGHT_DAY);
      hemi.intensity = 0.45 + 0.5 * day;
      dir.color.copy(SCRATCH_SUN);
      dir.intensity = 1.1 + 1.9 * day;
      dir.position.copy(target).addScaledVector(SCRATCH_DIR, 5000);
    } else if (el > -12) {
      const twilight = (el + 12) / 12;
      const [dx, dy, dz] = sunDirection(az, 6);
      SCRATCH_DIR.set(dx, dy, dz);
      SCRATCH_HEMI.copy(LIGHT_NIGHT).lerp(LIGHT_WARM, twilight * 0.65);
      hemi.color.copy(SCRATCH_HEMI);
      hemi.intensity = 0.48 + 0.25 * twilight;
      dir.color.copy(LIGHT_WARM);
      dir.intensity = 0.75 * twilight;
      dir.position.copy(target).addScaledVector(SCRATCH_DIR, 5000);
    } else {
      const [dx, dy, dz] = sunDirection(215, 32);
      SCRATCH_DIR.set(dx, dy, dz);
      hemi.color.copy(LIGHT_NIGHT);
      hemi.intensity = 0.85;
      dir.color.copy(LIGHT_NIGHT);
      dir.intensity = 0.65;
      dir.position.copy(target).addScaledVector(SCRATCH_DIR, 5000);
    }
    lastPosRef.current = pos;
  };

  useLayoutEffect(() => {
    applyAt(getPlayhead());
    invalidate();
    return () => {
      scene.fog = null;
    };
  }, [run, target, width, scene, fogObj, invalidate]);

  useFrame(() => {
    const pos = getPlayhead();
    if (Math.abs(pos - lastPosRef.current) > 1e-5) {
      applyAt(pos);
    }
  });

  return (
    <>
      <hemisphereLight ref={hemiRef} args={[color.textPrimary, sceneMaterial.ground, 0.8]} />
      <directionalLight ref={dirRef} color={color.textPrimary} target={sunTarget} intensity={2.0} />
      <primitive object={sunTarget} />
    </>
  );
}

/** Triggers on-demand WebGL frames whenever the fractional playhead moves (0 % idle GPU). */
function PlayheadDriver() {
  const invalidate = useThree((st) => st.invalidate);
  useEffect(
    () =>
      subscribePlayhead(() => {
        invalidate();
      }),
    [invalidate],
  );
  return null;
}

interface OrbitLike {
  readonly target: Vector3;
  update: () => void;
}

function isOrbit(c: unknown): c is OrbitLike {
  return typeof c === "object" && c !== null && "target" in c && c.target instanceof Vector3 && "update" in c;
}

/**
 * Moves camera and orbit target along a smooth elevated Bezier arc to a chapter's framing
 * (PRODUCT §5: ≤ 1.5 s, eased, no bounce; DESIGN §5: smooth curves).
 * A new `entry` starts a flight; `fly: false` cuts (first view, prefers-reduced-motion). Any
 * user drag cancels the flight immediately so OrbitControls stays free.
 */
function CameraRig({
  pose,
  entry,
  fly,
  autoRotate,
  cancel,
}: {
  pose: CameraPose;
  entry: number;
  fly: boolean;
  autoRotate: boolean;
  cancel: { current: () => void };
}) {
  const camera = useThree((st) => st.camera);
  const controls = useThree((st) => st.controls);
  const invalidate = useThree((st) => st.invalidate);
  const flight = useRef<{
    p0: Vector3;
    pMid: Vector3;
    p1: Vector3;
    t0: Vector3;
    t1: Vector3;
    start: number;
  } | null>(null);
  cancel.current = () => {
    flight.current = null;
  };
  useEffect(() => {
    if (!isOrbit(controls)) return;
    const p1 = new Vector3(...pose.position);
    const t1 = new Vector3(...pose.target);
    if (!fly) {
      flight.current = null;
      camera.position.copy(p1);
      controls.target.copy(t1);
      controls.update();
      invalidate();
      return;
    }
    const p0 = camera.position.clone();
    const dist = p0.distanceTo(p1);
    const arcLift = Math.min(180, dist * 0.16);
    const pMid = p0.clone().lerp(p1, 0.5);
    pMid.y = Math.max(p0.y, p1.y, pMid.y) + arcLift;
    flight.current = { p0, pMid, p1, t0: controls.target.clone(), t1, start: performance.now() };
    invalidate();
    // pose is derived from the entry; only a new entry starts a flight.
  }, [entry, controls, invalidate]);
  useEffect(() => {
    if (autoRotate) invalidate();
  }, [autoRotate, invalidate]);
  useFrame(() => {
    if (autoRotate) invalidate();
    const f = flight.current;
    if (!f || !isOrbit(controls)) return;
    const k = easeOut((performance.now() - f.start) / CHAPTER_TRANSITION_MS);
    const u = 1 - k;
    // Quadratic Bezier: B(k) = (1-k)^2 p0 + 2(1-k)k pMid + k^2 p1.
    camera.position.set(
      u * u * f.p0.x + 2 * u * k * f.pMid.x + k * k * f.p1.x,
      u * u * f.p0.y + 2 * u * k * f.pMid.y + k * k * f.p1.y,
      u * u * f.p0.z + 2 * u * k * f.pMid.z + k * k * f.p1.z,
    );
    controls.target.lerpVectors(f.t0, f.t1, k);
    controls.update();
    if (k >= 1) flight.current = null;
    else invalidate();
  });
  return null;
}

/**
 * Fires once the glTF assets inside Suspense have mounted and two WebGL frames have been
 * rendered, so instanced matrices, step-driven sun/trackers and CameraRig are on screen.
 */
const READY_FRAMES = 2;

function FrameReadySignal({ readyKey, onReady }: { readyKey: string; onReady: () => void }) {
  const invalidate = useThree((st) => st.invalidate);
  const frames = useRef(0);
  const fired = useRef(false);
  useEffect(() => {
    frames.current = 0;
    fired.current = false;
    invalidate();
  }, [readyKey, invalidate]);
  useFrame(() => {
    if (fired.current) return;
    frames.current += 1;
    if (frames.current < READY_FRAMES) {
      invalidate();
    } else {
      fired.current = true;
      onReady();
    }
  });
  return null;
}

export interface SceneCamera {
  readonly pose: CameraPose;
  /** Changes on every chapter entry (story store `chapterEntry`). */
  readonly entry: number;
  readonly fly: boolean;
  /** Slow orbit of the intro (off with prefers-reduced-motion). */
  readonly autoRotate: boolean;
}

export function PlantScene({
  layout,
  registry,
  run,
  camera,
  selection,
  onPick,
  readyKey,
  quality = "high",
  onFrameReady,
  onContextLost,
}: {
  layout: FieldLayout;
  registry: Registry;
  run: RunData;
  camera: SceneCamera;
  /** Plan rectangles of the selected equipment, outlined in the scene. */
  selection: readonly Rect[];
  /** Click on a block (its equipment id) or on empty ground (null). */
  onPick: Pick;
  /** Changes when switching quality tier so frame readiness is re-signalled. */
  readyKey: string;
  /** Reduced LOD on mobile / slow GPUs omits sub-pixel tracker piles and locks DPR to 1. */
  quality?: "high" | "low";
  /** Called after the glTF assets have loaded and the first frames have rendered. */
  onFrameReady?: () => void;
  /** Called only on genuine unexpected WebGL context loss (never on intentional React unmount). */
  onContextLost?: () => void;
}) {
  const [cx0, cz0] = toScene((layout.fence[0] + layout.fence[2]) / 2, (layout.fence[1] + layout.fence[3]) / 2);
  const target = useMemo(() => new Vector3(cx0, 0, cz0), [cx0, cz0]);
  const width = Math.abs(layout.fence[2] - layout.fence[0]);
  const cancelFlight = useRef<() => void>(() => undefined);
  // Initial framing only: later poses are flown by CameraRig, not re-applied as props.
  const initialTarget = useRef<[number, number, number]>([...camera.pose.target]).current;
  const onContextLostRef = useRef(onContextLost);
  onContextLostRef.current = onContextLost;
  const unmountedRef = useRef(false);
  const detachContextLostRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      // Mark unmounting BEFORE R3F calls gl.forceContextLoss() during Canvas cleanup.
      unmountedRef.current = true;
      detachContextLostRef.current?.();
      detachContextLostRef.current = null;
    };
  }, []);

  return (
    <Canvas
      frameloop="demand"
      camera={{ position: [...camera.pose.position], fov: 40, near: 1, far: width * 10 }}
      dpr={quality === "low" ? 1 : [1, 2]}
      onCreated={({ gl }) => {
        const el = gl.domElement;
        const handleLost = (e: Event) => {
          if (unmountedRef.current) return;
          e.preventDefault();
          onContextLostRef.current?.();
        };
        el.addEventListener("webglcontextlost", handleLost);
        detachContextLostRef.current = () => {
          el.removeEventListener("webglcontextlost", handleLost);
        };
      }}
    >
      <PlayheadDriver />
      <SunAndSky run={run} target={target} width={width} />
      <Site layout={layout} onPick={onPick} />
      <Suspense fallback={null}>
        <Field
          layout={layout}
          registry={registry}
          run={run}
          showPiles={quality === "high"}
          onPick={onPick}
        />
        <BessYard layout={layout} onPick={onPick} />
        {onFrameReady && <FrameReadySignal readyKey={readyKey} onReady={onFrameReady} />}
      </Suspense>
      <Highlight rects={selection} lift={0.15} />
      <OrbitControls
        makeDefault
        target={initialTarget}
        maxPolarAngle={Math.PI / 2 - 0.05}
        minDistance={20}
        maxDistance={width * 3}
        autoRotate={camera.autoRotate}
        autoRotateSpeed={0.3}
        onStart={() => {
          cancelFlight.current();
        }}
      />
      <CameraRig pose={camera.pose} entry={camera.entry} fly={camera.fly} autoRotate={camera.autoRotate} cancel={cancelFlight} />
    </Canvas>
  );
}
