/**
 * The plant at real scale (W2-6): ground, PV field, BESS yard, substation pad, fence and line,
 * placed from layout.json; trackers and sun driven by the run at the current step.
 */
import { Line, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { color, sceneMaterial } from "@vega/ui-tokens";
import { useLayoutEffect, useMemo, useRef } from "react";
import { Euler, Matrix4, Mesh, Object3D, Quaternion, Vector3, type BufferGeometry, type InstancedMesh, type Material } from "three";
import { trackerCentres, type FieldLayout, type Rect } from "../data/layout";
import { registryNumber, type Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { valueAt } from "../data/store";
import { sunDirection, toScene, trackerRotationZ } from "./frame";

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
function Instanced({ parts, matrices }: { parts: Part[]; matrices: readonly Matrix4[] }) {
  const refs = useRef<(InstancedMesh | null)[]>([]);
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

function Field({ layout, registry, trackerAngleDeg }: { layout: FieldLayout; registry: Registry; trackerAngleDeg: number }) {
  const trackerParts = useAssetParts("tracker-1p");
  const pileParts = useAssetParts("tracker-pile");
  const axisHeight = registryNumber(registry, "pv.tracker_axis_height_m");
  const pileSpacing = registryNumber(registry, "asset.pile_spacing_m");

  const centres = useMemo(() => layout.pvBlocks.flatMap((b) => trackerCentres(b).map((c) => ({ c, len: b.trackerLengthM }))), [layout]);
  const trackers = useMemo(
    () => centres.map(({ c }) => matrixAt(c[0], axisHeight, c[1], trackerRotationZ(trackerAngleDeg))),
    [centres, axisHeight, trackerAngleDeg],
  );
  const piles = useMemo(() => {
    const out: Matrix4[] = [];
    for (const { c, len } of centres) {
      const n = Math.max(2, Math.round(len / pileSpacing) + 1);
      for (let k = 0; k < n; k++) out.push(matrixAt(c[0], 0, c[1] - len / 2 + (k * len) / (n - 1)));
    }
    return out;
  }, [centres, pileSpacing]);

  return (
    <>
      <Instanced parts={trackerParts} matrices={trackers} />
      <Instanced parts={pileParts} matrices={piles} />
    </>
  );
}

function BessYard({ layout }: { layout: FieldLayout }) {
  const parts = useAssetParts("bess-container");
  const matrices = useMemo(
    () =>
      layout.bessBlocks.flatMap((b) =>
        b.containers.map((r) => matrixAt((r[0] + r[2]) / 2, 0, (r[1] + r[3]) / 2)),
      ),
    [layout],
  );
  return <Instanced parts={parts} matrices={matrices} />;
}

/** Flat rectangle on the ground (x east, z north rect). */
function Pad({ rect, fill, lift }: { rect: Rect; fill: string; lift: number }) {
  const [x0, z0] = toScene(rect[0], rect[1]);
  const [x1, z1] = toScene(rect[2], rect[3]);
  return (
    <mesh position={[(x0 + x1) / 2, lift, (z0 + z1) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[Math.abs(x1 - x0), Math.abs(z1 - z0)]} />
      <meshStandardMaterial color={fill} roughness={1} />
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
function Site({ layout }: { layout: FieldLayout }) {
  const xs = [layout.fence[0], layout.fence[2], layout.substation[0], ...layout.bessBlocks.map((b) => b.rect[0])];
  const zs = [layout.fence[3], ...layout.line.map((p) => p[1])];
  // Wide enough that the ground reaches the horizon from the overview camera.
  const margin = (Math.max(...xs) - Math.min(...xs)) * 4;
  const ground: Rect = [Math.min(...xs) - margin, Math.min(...zs) - margin, Math.max(...xs) + margin, Math.max(...zs) + margin];
  const line = layout.line.map(([e, n]): [number, number, number] => {
    const [x, z] = toScene(e, n);
    return [x, 0.05, z];
  });
  return (
    <>
      <Pad rect={ground} fill={sceneMaterial.ground} lift={0} />
      <Pad rect={layout.substation} fill={sceneMaterial.gravel} lift={0.02} />
      <Line points={outline(layout.fence, 0.05)} color={color.line} lineWidth={1} />
      <Line points={line} color={color.line} lineWidth={1} />
    </>
  );
}

function Sun({ run, step, target }: { run: RunData; step: number; target: Vector3 }) {
  const az = valueAt(run, "solar_azimuth_deg", step);
  const el = valueAt(run, "solar_elevation_deg", step);
  const dir = new Vector3(...sunDirection(az, el));
  const day = Math.max(0, dir.dot(UP));
  const pos = target.clone().add(dir.multiplyScalar(5000));
  const sun = useMemo(() => new Object3D(), []);
  sun.position.copy(target);
  return (
    <>
      <hemisphereLight args={[color.textPrimary, sceneMaterial.ground, 0.25 + 0.6 * day]} />
      <directionalLight position={pos} target={sun} intensity={day > 0 ? 0.6 + 2.4 * day : 0} />
      <primitive object={sun} />
    </>
  );
}

export function PlantScene({ layout, registry, run, step }: { layout: FieldLayout; registry: Registry; run: RunData; step: number }) {
  const [cx0, cz0] = toScene((layout.fence[0] + layout.fence[2]) / 2, (layout.fence[1] + layout.fence[3]) / 2);
  const target = useMemo(() => new Vector3(cx0, 0, cz0), [cx0, cz0]);
  const width = Math.abs(layout.fence[2] - layout.fence[0]);
  // Overview from the south-east, high enough to read the rows (PRODUCT §6, chapter 0).
  const cam: [number, number, number] = [cx0 - width * 0.45, width * 0.35, layout.substation[1] - width * 0.15];
  return (
    <Canvas camera={{ position: cam, fov: 40, near: 1, far: width * 10 }} dpr={[1, 2]}>
      <color attach="background" args={[color.sceneBg]} />
      <Sun run={run} step={step} target={target} />
      <Site layout={layout} />
      <Field layout={layout} registry={registry} trackerAngleDeg={valueAt(run, "tracker_angle_deg", step)} />
      <BessYard layout={layout} />
      <OrbitControls target={target} maxPolarAngle={Math.PI / 2 - 0.05} minDistance={20} maxDistance={width * 3} />
    </Canvas>
  );
}
