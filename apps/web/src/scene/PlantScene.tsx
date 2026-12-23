/**
 * Real-scale 3D digital twin scene (ADR 0003, ADR 0010, ADR 0012):
 * physical atmospheric sky + PMREM reflections, target-tracking dynamic shadows, Extremadura
 * terrain & road network, full clickable 30/220 kV substation & OHL catenaries, 4.380 1P trackers
 * with TOPCon cell textures and 64 detailed BESS containers with 16 MV skids.
 */
import { Line, OrbitControls } from "@react-three/drei";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { color, sceneMaterial } from "@vega/ui-tokens";
import {
  memo,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ACESFilmicToneMapping,
  Euler,
  Matrix4,
  MeshStandardMaterial,
  MOUSE,
  PerspectiveCamera,
  Quaternion,
  TOUCH,
  Vector3,
  type InstancedMesh,
} from "three";
import { trackerCentres, type FieldLayout, type Rect } from "../data/layout";
import { registryNumber, type Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { getPlayhead, sampleSignal, subscribePlayhead } from "../data/store";
import { blockOfInstance } from "../equipment/sheet";
import { CHAPTER_TRANSITION_MS, easeOut } from "../story/playback";
import type { CameraPose, Vec3 } from "./cameras";
import { clampPanTarget, panLimits } from "./panLimits";
import { EarthGestures } from "./EarthGestures";
import { applyFreeArea, type FreeAreaInsets } from "./viewOffset";
import { toScene, trackerRotationZ } from "./frame";
import { BessCutaway } from "./BessCutaway";
import { EnergyFlows } from "./EnergyFlows";
import { PlantInfrastructure, preloadSceneAssets, useAssetParts } from "./SiteAndEquipment";
import { SceneCanvas } from "./SceneCanvas";
import { SkyAndLighting } from "./SkyDome";
import { createSceneTextures, type GroundTextureSet } from "./textures";

export { preloadSceneAssets };

const CLICK_MAX_DRAG_PX = 4;
const MOUSE_BUTTONS = { LEFT: MOUSE.PAN, MIDDLE: MOUSE.ROTATE, RIGHT: MOUSE.ROTATE };
const TOUCHES = { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_ROTATE };

type Pick = (equipmentId: string | null) => void;

function matrixAt(xEast: number, y: number, zNorth: number, rotZ = 0): Matrix4 {
  const [x, z] = toScene(xEast, zNorth);
  const q = new Quaternion().setFromEuler(new Euler(0, 0, rotZ));
  return new Matrix4().compose(new Vector3(x, y, z), q, new Vector3(1, 1, 1));
}

interface TrackerCentre {
  readonly c: readonly [number, number];
  readonly sx: number;
  readonly sz: number;
  readonly len: number;
}

function TrackerPiles({ centres, pileSpacing }: { centres: readonly TrackerCentre[]; pileSpacing: number }) {
  const pileParts = useAssetParts("tracker-pile");
  const invalidate = useThree((st) => st.invalidate);
  const pileRefs = useRef<(InstancedMesh | null)[]>([]);

  const piles = useMemo(() => {
    const out: Matrix4[] = [];
    for (const { c, len } of centres) {
      const n = Math.max(2, Math.round(len / pileSpacing) + 1);
      for (let k = 0; k < n; k++) out.push(matrixAt(c[0], 0, c[1] - len / 2 + (k * len) / (n - 1)));
    }
    return out;
  }, [centres, pileSpacing]);

  useLayoutEffect(() => {
    if (piles.length === 0) return;
    for (const mesh of pileRefs.current) {
      if (!mesh) continue;
      piles.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    invalidate();
  }, [piles, invalidate]);

  if (piles.length === 0) return null;
  return (
    <>
      {pileParts.map((p, i) => (
        <instancedMesh
          key={`pile-${String(i)}`}
          ref={(el) => {
            pileRefs.current[i] = el;
          }}
          args={[p.geometry, p.material, piles.length]}
          frustumCulled={false}
        />
      ))}
    </>
  );
}

function Field({
  layout,
  registry,
  run,
  showPiles,
  textures,
  onPick,
}: {
  layout: FieldLayout;
  registry: Registry;
  run: RunData;
  showPiles: boolean;
  textures: GroundTextureSet | null;
  onPick: Pick;
}) {
  const trackerParts = useAssetParts("tracker-1p");
  const axisHeight = registryNumber(registry, "pv.tracker_axis_height_m");
  const pileSpacing = registryNumber(registry, "asset.pile_spacing_m");
  const dom = useThree((st) => st.gl.domElement);
  const invalidate = useThree((st) => st.invalidate);

  // Attach procedural TOPCon cell-grid albedo texture to the module-glass material once.
  const styledTrackerParts = useMemo(
    () =>
      trackerParts.map((p) => {
        if (textures && p.material instanceof MeshStandardMaterial && p.material.name === "module-glass") {
          const mat = p.material.clone();
          mat.map = textures.solarCellMap;
          // Tone A (DESIGN §6): the glass reflects the sky instead of reading as a dark blue block.
          mat.color.set(sceneMaterial.moduleGlassTint);
          mat.roughness = 0.3;
          mat.metalness = 0.12;
          mat.envMapIntensity = 1.8;
          mat.needsUpdate = true;
          return { geometry: p.geometry, material: mat };
        }
        return p;
      }),
    [trackerParts, textures],
  );

  useEffect(() => {
    return () => {
      for (let i = 0; i < styledTrackerParts.length; i++) {
        const s = styledTrackerParts[i];
        const o = trackerParts[i];
        if (s && o && s.material !== o.material) s.material.dispose();
      }
    };
  }, [styledTrackerParts, trackerParts]);

  const centres = useMemo<TrackerCentre[]>(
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
  }, [centres, axisHeight, run, styledTrackerParts, invalidate]);

  useFrame(() => {
    const angleDeg = sampleSignal(run, "tracker_angle_deg", getPlayhead());
    if (Math.abs(angleDeg - lastAngleRef.current) > 1e-4) {
      updateTrackerRotation(angleDeg);
    }
  });

  const blockIds = useMemo(() => layout.pvBlocks.map((b) => b.id), [layout]);
  const counts = useMemo(() => layout.pvBlocks.map((b) => b.rows * b.columns), [layout]);

  return (
    <>
      {styledTrackerParts.map((p, i) => (
        <instancedMesh
          key={i}
          ref={(el) => {
            trackerRefs.current[i] = el;
          }}
          args={[p.geometry, p.material, centres.length]}
          castShadow={i === 0}
          receiveShadow={i === 0}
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
      {showPiles && <TrackerPiles centres={centres} pileSpacing={pileSpacing} />}
    </>
  );
}

function BessYard({
  layout,
  cutawayBlockId,
  onPick,
}: {
  layout: FieldLayout;
  cutawayBlockId: string | null;
  onPick: Pick;
}) {
  const parts = useAssetParts("bess-container");
  const dom = useThree((st) => st.gl.domElement);
  const invalidate = useThree((st) => st.invalidate);
  const refs = useRef<(InstancedMesh | null)[]>([]);

  const matrices = useMemo(
    () =>
      layout.bessBlocks.flatMap((b) =>
        b.containers.map((r, idx) => {
          // Hide the front-south container of the block currently open in 3D cutaway mode.
          if (cutawayBlockId !== null && b.id === cutawayBlockId && idx === 0) {
            return new Matrix4().makeScale(0, 0, 0);
          }
          return matrixAt((r[0] + r[2]) / 2, 0.08, (r[1] + r[3]) / 2);
        }),
      ),
    [layout, cutawayBlockId],
  );
  const blockIds = useMemo(() => layout.bessBlocks.map((b) => b.id), [layout]);
  const counts = useMemo(() => layout.bessBlocks.map((b) => b.containers.length), [layout]);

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
          castShadow
          receiveShadow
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
    </>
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

/** Creates and disposes deterministic procedural PBR textures bound to the active WebGLRenderer. */
function SceneContent({
  layout,
  registry,
  run,
  selection,
  isEventChapter,
  cutawayBlockId,
  onPick,
  readyKey,
  quality,
  onFrameReady,
}: {
  layout: FieldLayout;
  registry: Registry;
  run: RunData;
  selection: readonly Rect[];
  isEventChapter: boolean;
  cutawayBlockId: string | null;
  onPick: Pick;
  readyKey: string;
  quality: "high" | "low";
  onFrameReady?: (() => void) | undefined;
}) {
  const gl = useThree((st) => st.gl);
  const width = Math.abs(layout.fence[2] - layout.fence[0]);

  const textures = useMemo(() => createSceneTextures(gl.capabilities.getMaxAnisotropy(), quality), [gl, quality]);
  useEffect(() => () => textures?.dispose(), [textures]);

  const cutawayBlock = useMemo(
    () => (cutawayBlockId ? layout.bessBlocks.find((b) => b.id === cutawayBlockId) ?? null : null),
    [layout, cutawayBlockId],
  );

  return (
    <>
      <PlayheadDriver />
      <SkyAndLighting run={run} layout={layout} width={width} quality={quality} />
      <Suspense fallback={null}>
        <ShownOnceCompiled readyKey={readyKey} onReady={onFrameReady}>
          <PlantInfrastructure layout={layout} registry={registry} textures={textures} onPick={onPick} />
          <Field
            layout={layout}
            registry={registry}
            run={run}
            showPiles={quality === "high"}
            textures={textures}
            onPick={onPick}
          />
          <BessYard layout={layout} cutawayBlockId={cutawayBlockId} onPick={onPick} />
          <EnergyFlows
            layout={layout}
            registry={registry}
            run={run}
            isEventChapter={isEventChapter}
            cutawayBlockId={cutawayBlockId}
          />
        </ShownOnceCompiled>
      </Suspense>
      {cutawayBlock && (
        <Suspense fallback={null}>
          <BessCutaway block={cutawayBlock} registry={registry} run={run} />
        </Suspense>
      )}
      <Highlight rects={selection} lift={0.18} />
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
 */
/** Establishing shot of the intro: from far and high down to the overview, then the slow orbit. */
const INTRO_FLIGHT_MS = 6500;
const INTRO_FLIGHT_PULLBACK = 2.1;
const INTRO_FLIGHT_LIFT_M = 260;

function easeInOutCubic(x: number): number {
  const k = Math.min(1, Math.max(0, x));
  return k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
}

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
    durationMs: number;
    ease: (x: number) => number;
  } | null>(null);
  const established = useRef(false);
  cancel.current = () => {
    flight.current = null;
  };
  useEffect(() => {
    if (!isOrbit(controls)) return;
    const p1 = new Vector3(...pose.position);
    const t1 = new Vector3(...pose.target);
    if (!established.current && autoRotate) {
      // First intro frame: start pulled back along the view direction and lifted, and descend.
      established.current = true;
      const p0 = t1.clone().add(p1.clone().sub(t1).multiplyScalar(INTRO_FLIGHT_PULLBACK));
      p0.y += INTRO_FLIGHT_LIFT_M;
      const pMid = p0.clone().lerp(p1, 0.55);
      camera.position.copy(p0);
      controls.target.copy(t1);
      controls.update();
      flight.current = { p0, pMid, p1, t0: t1.clone(), t1, start: performance.now(), durationMs: INTRO_FLIGHT_MS, ease: easeInOutCubic };
      invalidate();
      return;
    }
    established.current = true;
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
    const arcLift = Math.min(160, dist * 0.16);
    const pMid = p0.clone().lerp(p1, 0.5);
    pMid.y = Math.max(p0.y, p1.y, pMid.y) + arcLift;
    flight.current = {
      p0,
      pMid,
      p1,
      t0: controls.target.clone(),
      t1,
      start: performance.now(),
      durationMs: CHAPTER_TRANSITION_MS,
      ease: easeOut,
    };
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
    const k = f.ease((performance.now() - f.start) / f.durationMs);
    const u = 1 - k;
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

/** Shifts the projection so the step's target lands in the middle of what the text and bars leave free. */
function FreeAreaOffset({ insets }: { insets: FreeAreaInsets }) {
  const camera = useThree((st) => st.camera);
  const size = useThree((st) => st.size);
  const invalidate = useThree((st) => st.invalidate);
  useEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    applyFreeArea(camera, size.width, size.height, insets);
    invalidate();
  }, [camera, size.width, size.height, insets, invalidate]);
  return null;
}

/**
 * The one label of the scene: the name of the equipment the step looks at, with no figures. A plain DOM
 * element next to the canvas, placed every frame by projecting its anchor with the camera (view offset
 * included), so it follows the flights and the orbit without a second React root.
 */
function SubjectLabel({ point, text }: { point: Vec3; text: string }) {
  const gl = useThree((st) => st.gl);
  const camera = useThree((st) => st.camera);
  const size = useThree((st) => st.size);
  const invalidate = useThree((st) => st.invalidate);
  const element = useRef<HTMLSpanElement | null>(null);
  const anchor = useMemo(() => new Vector3(...point), [point[0], point[1], point[2]]);
  useEffect(() => {
    const host = gl.domElement.parentElement;
    if (!host) return undefined;
    const el = document.createElement("span");
    el.className = "scene-label";
    el.setAttribute("data-testid", "subject-label");
    el.style.visibility = "hidden";
    host.appendChild(el);
    element.current = el;
    invalidate();
    return () => {
      host.removeChild(el);
      element.current = null;
    };
  }, [gl, invalidate]);
  useEffect(() => {
    if (element.current) element.current.textContent = text;
    invalidate();
  }, [text, invalidate]);
  const projected = useRef(new Vector3());
  useFrame(() => {
    const el = element.current;
    if (!el) return;
    projected.current.copy(anchor).project(camera);
    const behind = projected.current.z > 1;
    el.style.visibility = behind ? "hidden" : "visible";
    const x = ((projected.current.x + 1) / 2) * size.width;
    const y = ((1 - projected.current.y) / 2) * size.height;
    el.style.transform = `translate(${String(Math.round(x))}px, ${String(Math.round(y))}px) translate(-50%, -100%)`;
  });
  return null;
}

const READY_FRAMES = 2;

/**
 * Shows its children once their shaders are compiled, and says when they have been drawn. The graphics driver
 * compiles on its own threads: drawing the plant at once would hold the whole page until it finished.
 */
function ShownOnceCompiled({
  readyKey,
  onReady,
  children,
}: {
  readonly readyKey: string;
  readonly onReady: (() => void) | undefined;
  readonly children: ReactNode;
}) {
  const gl = useThree((st) => st.gl);
  const scene = useThree((st) => st.scene);
  const camera = useThree((st) => st.camera);
  const invalidate = useThree((st) => st.invalidate);
  const [compiled, setCompiled] = useState(false);
  const stage = useRef<"compile" | "compiling" | "draw" | "done">("compile");
  const framesLeft = useRef(READY_FRAMES);
  const current = useRef(0);
  useEffect(() => {
    stage.current = "compile";
    invalidate();
    return () => {
      current.current += 1;
    };
  }, [readyKey, invalidate]);
  useFrame(() => {
    if (stage.current === "compile") {
      stage.current = "compiling";
      const asked = current.current;
      // From a frame, once the sky has set the reflections and the sun: a shader depends on both. It covers the
      // equipment out of view too, so that no flight between steps stops to compile it.
      void gl.compileAsync(scene, camera).then(() => {
        if (asked !== current.current) return;
        setCompiled(true);
        stage.current = "draw";
        framesLeft.current = READY_FRAMES;
        invalidate();
      });
    } else if (stage.current === "draw") {
      framesLeft.current -= 1;
      if (framesLeft.current > 0) {
        invalidate();
      } else {
        stage.current = "done";
        onReady?.();
      }
    }
  });
  return <group visible={compiled}>{children}</group>;
}

export interface SceneCamera {
  readonly pose: CameraPose;
  /** Changes on every chapter entry or cutaway focus toggle. */
  readonly entry: number;
  readonly fly: boolean;
  /** Slow orbit of the intro (off with prefers-reduced-motion). */
  readonly autoRotate: boolean;
  /** Pixels the chrome covers; the projection is shifted so the target falls on the free area's centre. */
  readonly insets: FreeAreaInsets;
  /** Name of the equipment the step looks at and where to anchor it; null for the wide shots. */
  readonly subject: { readonly point: Vec3; readonly text: string } | null;
}

export const PlantScene = memo(function PlantScene({
  layout,
  registry,
  run,
  camera,
  selection,
  isEventChapter = false,
  cutawayBlockId = null,
  onPick,
  keyboardLabel,
  readyKey,
  quality = "high",
  onFrameReady,
  onContextLost,
}: {
  layout: FieldLayout;
  registry: Registry;
  run: RunData;
  camera: SceneCamera;
  selection: readonly Rect[];
  isEventChapter?: boolean;
  cutawayBlockId?: string | null;
  onPick: Pick;
  /** Name of the scene for the keyboard; null on the cover, where the camera moves by itself. */
  keyboardLabel: string | null;
  readyKey: string;
  quality?: "high" | "low";
  onFrameReady?: () => void;
  onContextLost?: () => void;
}) {
  preloadSceneAssets(quality === "high");
  const width = Math.abs(layout.fence[2] - layout.fence[0]);
  const cancelFlight = useRef<() => void>(() => undefined);
  const initialTarget = useRef<[number, number, number]>([...camera.pose.target]).current;
  const limits = useMemo(() => panLimits(layout.fence), [layout.fence]);
  const onContextLostRef = useRef(onContextLost);
  onContextLostRef.current = onContextLost;
  const unmountedRef = useRef(false);
  const detachContextLostRef = useRef<(() => void) | null>(null);
  const handleControlsChange = useCallback(
    (e?: { target?: unknown }) => {
      const controls = e?.target as { target?: Vector3 } | undefined;
      if (!controls?.target) return;
      const t = controls.target;
      const [x, y, z] = clampPanTarget([t.x, t.y, t.z], limits);
      if (x !== t.x || y !== t.y || z !== t.z) t.set(x, y, z);
    },
    [limits],
  );
  const handleControlsStart = useCallback(() => {
    cancelFlight.current();
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      detachContextLostRef.current?.();
      detachContextLostRef.current = null;
    };
  }, []);

  return (
    <SceneCanvas
      frameloop="demand"
      shadows="percentage"
      gl={{ antialias: true, toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.12 }}
      camera={{ position: [...camera.pose.position], fov: 42, near: 0.5, far: width * 10 }}
      dpr={quality === "low" ? 1 : [1, 1.5]}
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
      <SceneContent
        layout={layout}
        registry={registry}
        run={run}
        selection={selection}
        isEventChapter={isEventChapter}
        cutawayBlockId={cutawayBlockId}
        onPick={onPick}
        readyKey={readyKey}
        quality={quality}
        onFrameReady={onFrameReady}
      />
      <OrbitControls
        makeDefault
        target={initialTarget}
        maxPolarAngle={Math.PI / 2 - 0.03}
        // Like Google Earth: left-drag grabs the ground, right-drag (or Ctrl/Shift + drag) tilts and turns, the wheel zooms
        // toward the cursor, double-click flies there, arrow keys pan. Touch: one finger pans, two zoom and turn.
        screenSpacePanning={false}
        zoomToCursor
        panSpeed={1.4}
        keyPanSpeed={14}
        mouseButtons={MOUSE_BUTTONS}
        touches={TOUCHES}
        onChange={handleControlsChange}
        minDistance={6}
        maxDistance={width * 2.8}
        autoRotate={camera.autoRotate}
        autoRotateSpeed={0.28}
        onStart={handleControlsStart}
      />
      <EarthGestures limits={limits} cancel={cancelFlight} keyboardLabel={keyboardLabel} />
      <FreeAreaOffset insets={camera.insets} />
      {camera.subject && <SubjectLabel point={camera.subject.point} text={camera.subject.text} />}
      <CameraRig pose={camera.pose} entry={camera.entry} fly={camera.fly} autoRotate={camera.autoRotate} cancel={cancelFlight} />
    </SceneCanvas>
  );
});
