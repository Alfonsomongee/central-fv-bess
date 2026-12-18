/**
 * Realistic site terrain, compacted gravel pads & internal 6 m roads, 3D perimeter fence posts,
 * distant Extremadura horizon silhouette, full clickable 30/220 kV substation (AIS, TR-30-220,
 * GIS, MET-STATION), 220 kV evacuation towers with sagging catenary conductors, 20 PV MV stations
 * and 16 BESS MV skids (ADR 0010 & ADR 0012).
 */
import { useLoader, useThree, type ThreeEvent } from "@react-three/fiber";
import { sceneMaterial } from "@vega/ui-tokens";
import { useLayoutEffect, useMemo, useRef } from "react";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  IcosahedronGeometry,
  Matrix4,
  Mesh,
  Quaternion,
  TubeGeometry,
  Vector3,
  type InstancedMesh,
  type Material,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { FieldLayout, Point, Rect } from "../data/layout";
import { registryNumber, type Registry } from "../data/registry";
import { blockAt, blockOfInstance } from "../equipment/sheet";
import { ANTI_TILING_CACHE_KEY, patchAntiTiling } from "./antiTiling";
import { fromScene, toScene } from "./frame";
import { OAK_SHAPE, scatterOaks } from "./scenery";
import {
  bessPadRect,
  CURB,
  curbPieces,
  GROUNDING,
  groundingPositions,
  HANDHOLE,
  handholePositions,
  POLE,
  polePositions,
} from "./siteDetails";
import { evacuationConductors, sampleSpan, substationPlan, type ConductorSpan } from "./substationLayout";
import type { GroundTextureSet } from "./textures";

const ASSET_URL = `${import.meta.env.BASE_URL}assets/`;
/** Gravel margin around the BESS blocks (scene dressing, not a design figure). */
const BESS_PAD_MARGIN_M = 4;
const CLICK_MAX_DRAG_PX = 4;
const antiTilingKey = () => ANTI_TILING_CACHE_KEY;

/** Core plant glTF assets ordered largest-first so the critical-path substation begins immediately. */
export const BASE_SCENE_ASSETS = [
  "substation-ais",
  "ohl-tower-220kv",
  "tr-30-220",
  "bess-container",
  "substation-gis",
  "mv-station",
  "bess-skid",
  "meteo-station",
  "tracker-1p",
] as const;

const preloadedAssetUrls = new Set<string>();

/** Preloads all scene glTF files in a single parallel wave instead of waiting on Suspense cascades. */
export function preloadSceneAssets(includePiles: boolean): void {
  const names: readonly string[] = includePiles ? [...BASE_SCENE_ASSETS, "tracker-pile"] : BASE_SCENE_ASSETS;
  for (const name of names) {
    const url = `${ASSET_URL}${name}.glb`;
    if (preloadedAssetUrls.has(url)) continue;
    preloadedAssetUrls.add(url);
    useLoader.preload(GLTFLoader, url);
  }
}

type Pick = (equipmentId: string | null) => void;

interface Part {
  readonly geometry: BufferGeometry;
  readonly material: Material;
}

export function useAssetParts(name: string): Part[] {
  const gltf = useLoader(GLTFLoader, `${ASSET_URL}${name}.glb`);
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

function matrixAt(xEast: number, y: number, zNorth: number, rotY = 0): Matrix4 {
  const [x, z] = toScene(xEast, zNorth);
  const q = new Quaternion().setFromEuler(new Euler(0, rotY, 0));
  return new Matrix4().compose(new Vector3(x, y, z), q, new Vector3(1, 1, 1));
}

function StaticInstanced({
  parts,
  matrices,
  castShadow = true,
  receiveShadow = true,
  onPick,
}: {
  parts: Part[];
  matrices: readonly Matrix4[];
  castShadow?: boolean;
  receiveShadow?: boolean;
  onPick?: (instance: number) => void;
}) {
  const refs = useRef<(InstancedMesh | null)[]>([]);
  const dom = useThree((st) => st.gl.domElement);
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

  if (matrices.length === 0) return null;
  return (
    <>
      {parts.map((p, i) => (
        <instancedMesh
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          args={[p.geometry, p.material, matrices.length]}
          castShadow={castShadow}
          receiveShadow={receiveShadow}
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

/** Single placed glTF equipment assembly (e.g. TR-30-220, AIS-220KV, GIS-30KV, MET-STATION). */
function SingleAsset({
  name,
  at,
  equipmentId,
  onPick,
  rotY = 0,
}: {
  name: string;
  at: Point;
  equipmentId: string;
  onPick: Pick;
  rotY?: number;
}) {
  const parts = useAssetParts(name);
  const dom = useThree((st) => st.gl.domElement);
  const [sx, sz] = toScene(at[0], at[1]);
  return (
    <group
      position={[sx, 0, sz]}
      rotation={[0, rotY, 0]}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (e.delta > CLICK_MAX_DRAG_PX) return;
        e.stopPropagation();
        onPick(equipmentId);
      }}
      onPointerOver={() => {
        dom.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        dom.style.cursor = "";
      }}
    >
      {parts.map((p, i) => (
        <mesh key={i} geometry={p.geometry} material={p.material} castShadow receiveShadow />
      ))}
    </group>
  );
}

/** Gently rolling distant Extremadura horizon silhouette ring so the landscape meets the sky naturally. */
function HorizonRing({ center, radius }: { center: Point; radius: number }) {
  const geom = useMemo(() => {
    const segs = 96;
    const positions: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      // Soft deterministic Sierra de San Serván / Extremadura rolling ridges (35..115 m at ~5 km)
      const ridge =
        48 +
        28 * Math.sin(a * 3 + 0.6) +
        19 * Math.sin(a * 7 - 1.1) +
        11 * Math.cos(a * 13 + 2.2) +
        7 * Math.sin(a * 21);
      positions.push(x, -6, z, x, Math.max(18, ridge), z);
    }
    for (let i = 0; i < segs; i++) {
      const i0 = i * 2;
      indices.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }, [radius]);

  const [cx, cz] = toScene(center[0], center[1]);
  return (
    <mesh position={[cx, 0, cz]} geometry={geom}>
      <meshStandardMaterial color={sceneMaterial.horizonHill} roughness={1} metalness={0} side={DoubleSide} />
    </mesh>
  );
}

/** Instanced 3D galvanized fence posts and subtle top/mid rails along `layout.fence`. */
function PerimeterFence({ fence, registry }: { fence: Rect; registry: Registry }) {
  const height = registryNumber(registry, "asset.fence_height_m");
  const spacing = registryNumber(registry, "asset.fence_post_spacing_m");
  const postGeom = useMemo(() => {
    const g = new CylinderGeometry(0.045, 0.045, height, 6);
    g.translate(0, height / 2, 0);
    return g;
  }, [height]);

  const { postMatrices, railGeom } = useMemo(() => {
    const [x0, z0, x1, z1] = fence;
    const corners: readonly [Point, Point, Point, Point] = [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ];
    const mats: Matrix4[] = [];
    const rails: BufferGeometry[] = [];
    for (let s = 0; s < 4; s++) {
      const a = corners[s];
      const b = corners[(s + 1) % 4];
      if (!a || !b) continue;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const count = Math.max(2, Math.floor(len / spacing));
      for (let k = 0; k < count; k++) {
        const t = k / count;
        mats.push(matrixAt(a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t));
      }
      const [ax, az] = toScene(a[0], a[1]);
      const [bx, bz] = toScene(b[0], b[1]);
      for (const ry of [height * 0.52, height * 0.96]) {
        const curve = new CatmullRomCurve3([new Vector3(ax, ry, az), new Vector3(bx, ry, bz)]);
        rails.push(new TubeGeometry(curve, 1, 0.028, 4, false));
      }
    }
    // One merged mesh for all rails: 1 draw call instead of 8.
    const merged = mergeGeometries(rails);
    rails.forEach((g) => {
      g.dispose();
    });
    return { postMatrices: mats, railGeom: merged };
  }, [fence, height, spacing]);

  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    postMatrices.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [postMatrices]);

  return (
    <group>
      <instancedMesh ref={ref} args={[postGeom, undefined, postMatrices.length]} frustumCulled={false}>
        <meshStandardMaterial color={sceneMaterial.galvanisedSteel} metalness={0.75} roughness={0.45} />
      </instancedMesh>
      <mesh geometry={railGeom}>
        <meshStandardMaterial color={sceneMaterial.galvanisedSteel} metalness={0.7} roughness={0.5} />
      </mesh>
    </group>
  );
}

/** Scattered dehesa holm oaks outside the fence (scenery, not plant; see `scenery.ts`). */
function DehesaOaks({ layout }: { layout: FieldLayout }) {
  const oaks = useMemo(() => scatterOaks(layout), [layout]);
  const { trunkGeom, crownGeom } = useMemo(() => {
    const trunk = new CylinderGeometry(0.5, 0.7, 1, 6);
    trunk.translate(0, 0.5, 0);
    // Unit crown (radius 0.5) with a deterministic jitter so no two lobes read as a perfect sphere.
    const crown = new IcosahedronGeometry(0.5, 1);
    const pos = crown.getAttribute("position");
    for (let i = 0; i < pos.count; i++) {
      const k = 1 + 0.09 * Math.sin(i * 12.9898) + 0.05 * Math.cos(i * 4.1414);
      pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k);
    }
    crown.computeVertexNormals();
    crown.translate(0, 0.5, 0);
    return { trunkGeom: trunk, crownGeom: crown };
  }, []);

  const { trunkMats, crownMats } = useMemo(() => {
    const q = new Quaternion();
    const tm: Matrix4[] = [];
    const cm: Matrix4[] = [];
    for (const o of oaks) {
      const [sx, sz] = toScene(o.x, o.z);
      const trunkH = o.heightM * OAK_SHAPE.trunkRatio;
      const trunkR = o.crownM * 0.035;
      q.setFromEuler(new Euler(0, o.rotY, 0));
      tm.push(new Matrix4().compose(new Vector3(sx, 0, sz), q, new Vector3(trunkR, trunkH, trunkR)));
      const crownH = o.heightM - trunkH * 0.8;
      cm.push(
        new Matrix4().compose(new Vector3(sx, trunkH * 0.8, sz), q, new Vector3(o.crownM, crownH, o.crownM * 0.9)),
      );
    }
    return { trunkMats: tm, crownMats: cm };
  }, [oaks]);

  const trunkRef = useRef<InstancedMesh>(null);
  const crownRef = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    for (const [mesh, mats] of [
      [trunkRef.current, trunkMats],
      [crownRef.current, crownMats],
    ] as const) {
      if (!mesh) continue;
      mats.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [trunkMats, crownMats]);

  return (
    <group>
      <instancedMesh ref={trunkRef} args={[trunkGeom, undefined, trunkMats.length]}>
        <meshStandardMaterial color={sceneMaterial.oakTrunk} roughness={0.96} metalness={0} />
      </instancedMesh>
      <instancedMesh ref={crownRef} args={[crownGeom, undefined, crownMats.length]} castShadow receiveShadow>
        <meshStandardMaterial color={sceneMaterial.oakCanopy} roughness={0.96} metalness={0} envMapIntensity={0.75} />
      </instancedMesh>
    </group>
  );
}

/**
 * Curbs around the substation and BESS pads, lighting/CCTV poles at their corners and MV cable
 * handholes by every MV station and BESS skid (`siteDetails.ts`). Three draw calls in all.
 */
function SiteDetails({ layout }: { layout: FieldLayout }) {
  const yards = useMemo(() => {
    const bess = bessPadRect(layout, BESS_PAD_MARGIN_M);
    return bess ? [layout.substation, bess] : [layout.substation];
  }, [layout]);

  const curbGeom = useMemo(() => {
    const boxes = yards.flatMap(curbPieces).map((c) => {
      const [x, z] = toScene(c.center[0], c.center[1]);
      const g = c.alongX
        ? new BoxGeometry(c.lengthM, CURB.heightM, CURB.widthM)
        : new BoxGeometry(CURB.widthM, CURB.heightM, c.lengthM);
      g.translate(x, CURB.heightM / 2, z);
      return g;
    });
    return mergeGeometries(boxes);
  }, [yards]);

  const poleGeom = useMemo(() => {
    const shaft = new CylinderGeometry(POLE.radiusM * 0.7, POLE.radiusM, POLE.heightM, 8);
    shaft.translate(0, POLE.heightM / 2, 0);
    const arm = new BoxGeometry(POLE.armM, 0.06, 0.06);
    arm.translate(POLE.armM / 2, POLE.heightM - 0.15, 0);
    const lamp = new BoxGeometry(0.55, 0.1, 0.28);
    lamp.translate(POLE.armM, POLE.heightM - 0.25, 0);
    const camera = new BoxGeometry(0.32, 0.14, 0.14);
    camera.translate(-0.2, POLE.heightM - 1.4, 0);
    return mergeGeometries([shaft, arm, lamp, camera]);
  }, []);
  const poleMats = useMemo(() => polePositions(yards).map(([x, z]) => matrixAt(x, 0, z)), [yards]);

  const handholeGeom = useMemo(() => {
    const g = new BoxGeometry(HANDHOLE.sideM, HANDHOLE.heightM, HANDHOLE.sideM);
    g.translate(0, HANDHOLE.heightM / 2, 0);
    return g;
  }, []);
  const handholeMats = useMemo(() => handholePositions(layout).map(([x, z]) => matrixAt(x, 0, z)), [layout]);

  const earthPitGeom = useMemo(() => {
    const g = new BoxGeometry(GROUNDING.pitSideM, GROUNDING.pitHeightM, GROUNDING.pitSideM);
    g.translate(0, GROUNDING.pitHeightM / 2, 0);
    return g;
  }, []);
  const riserGeom = useMemo(() => {
    const rod = new CylinderGeometry(GROUNDING.riserRadiusM, GROUNDING.riserRadiusM, GROUNDING.riserHeightM, 8);
    rod.translate(0, GROUNDING.riserHeightM / 2, 0);
    const strap = new BoxGeometry(GROUNDING.strapLengthM, 0.015, 0.04);
    strap.translate(-GROUNDING.strapLengthM / 2, GROUNDING.pitHeightM + 0.04, 0);
    return mergeGeometries([rod, strap]);
  }, []);
  const groundingMats = useMemo(() => groundingPositions(layout).map(([x, z]) => matrixAt(x, 0, z)), [layout]);

  const poleRef = useRef<InstancedMesh>(null);
  const handholeRef = useRef<InstancedMesh>(null);
  const earthPitRef = useRef<InstancedMesh>(null);
  const riserRef = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    for (const [mesh, mats] of [
      [poleRef.current, poleMats],
      [handholeRef.current, handholeMats],
      [earthPitRef.current, groundingMats],
      [riserRef.current, groundingMats],
    ] as const) {
      if (!mesh) continue;
      mats.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }, [poleMats, handholeMats, groundingMats]);

  return (
    <group>
      <mesh geometry={curbGeom} castShadow receiveShadow>
        <meshStandardMaterial color={sceneMaterial.concrete} roughness={0.9} metalness={0} />
      </mesh>
      <instancedMesh ref={poleRef} args={[poleGeom, undefined, poleMats.length]} castShadow>
        <meshStandardMaterial color={sceneMaterial.galvanisedSteel} roughness={0.5} metalness={0.6} />
      </instancedMesh>
      <instancedMesh ref={handholeRef} args={[handholeGeom, undefined, handholeMats.length]} receiveShadow>
        <meshStandardMaterial color={sceneMaterial.concrete} roughness={0.92} metalness={0} />
      </instancedMesh>
      <instancedMesh ref={earthPitRef} args={[earthPitGeom, undefined, groundingMats.length]} receiveShadow>
        <meshStandardMaterial color={sceneMaterial.concrete} roughness={0.92} metalness={0} />
      </instancedMesh>
      <instancedMesh ref={riserRef} args={[riserGeom, undefined, groundingMats.length]} castShadow>
        <meshStandardMaterial color={sceneMaterial.copper} roughness={0.32} metalness={0.85} />
      </instancedMesh>
    </group>
  );
}

/** Realistic compacted gravel pads and internal 6 m road network derived from `layout.json`. */
function TerrainAndRoads({
  layout,
  registry,
  textures,
  onPick,
}: {
  layout: FieldLayout;
  registry: Registry;
  textures: GroundTextureSet | null;
  onPick: Pick;
}) {
  const roadW = registryNumber(registry, "layout.internal_road_width_m");

  const { groundRect, bessPad, roads, horizonCenter, horizonRadius } = useMemo(() => {
    const xs = [layout.fence[0], layout.fence[2], layout.substation[0], ...layout.bessBlocks.map((b) => b.rect[0])];
    const zs = [layout.fence[3], ...layout.line.map((p) => p[1])];
    const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
    const margin = span * 2.4;
    const gRect: Rect = [Math.min(...xs) - margin, Math.min(...zs) - margin, Math.max(...xs) + margin, Math.max(...zs) + margin];

    const bPad = bessPadRect(layout, BESS_PAD_MARGIN_M);

    // Derive internal E-O collector avenues (south edge of every feeder row) and main N-S spine road
    const roadRects: Rect[] = [];
    const seenZ = new Set<number>();
    const minBlockX = Math.min(...layout.pvBlocks.map((b) => b.rect[0]));
    const maxBlockX = Math.max(...layout.pvBlocks.map((b) => b.rect[2]));
    for (const b of layout.pvBlocks) {
      const rz = Math.round(b.station[1] * 10) / 10;
      if (!seenZ.has(rz)) {
        seenZ.add(rz);
        roadRects.push([minBlockX - roadW, b.station[1] - roadW / 2, maxBlockX + roadW, b.station[1] + roadW / 2]);
      }
    }
    // Central N-S access road from substation north gate up through the PV blocks
    const subCx = (layout.substation[0] + layout.substation[2]) / 2;
    roadRects.push([subCx - roadW / 2, layout.substation[3], subCx + roadW / 2, layout.fence[3] - 4]);
    // Service corridor linking substation to BESS yard
    if (bPad) {
      roadRects.push([bPad[2], layout.substation[1], layout.substation[0], layout.substation[3]]);
    }

    const hc: Point = [(layout.fence[0] + layout.fence[2]) / 2, (layout.fence[1] + layout.fence[3]) / 2];
    return { groundRect: gRect, bessPad: bPad, roads: roadRects, horizonCenter: hc, horizonRadius: span * 2.15 };
  }, [layout, roadW]);

  const renderRect = (
    rect: Rect,
    lift: number,
    isGravel: boolean,
    key: string,
    clickHandler?: (xEast: number, zNorth: number) => void,
    softEdge = false,
  ) => {
    const [x0, z0] = toScene(rect[0], rect[1]);
    const [x1, z1] = toScene(rect[2], rect[3]);
    const w = Math.abs(x1 - x0);
    const d = Math.abs(z1 - z0);
    return (
      <mesh
        key={key}
        position={[(x0 + x1) / 2, lift, (z0 + z1) / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        onClick={(e) => {
          if (!clickHandler || e.delta > CLICK_MAX_DRAG_PX) return;
          clickHandler(...fromScene(e.point.x, e.point.z));
        }}
      >
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial
          color={textures ? "#FFFFFF" : isGravel ? sceneMaterial.gravel : sceneMaterial.ground}
          map={isGravel ? textures?.gravelMap ?? null : textures?.soilMap ?? null}
          bumpMap={isGravel ? textures?.gravelBump ?? null : textures?.soilBump ?? null}
          bumpScale={isGravel ? 0.18 : 0.28}
          roughness={isGravel ? 0.95 : 0.97}
          metalness={0}
          {...(softEdge && textures ? { alphaMap: textures.padAlphaMap, transparent: true, depthWrite: false } : {})}
          polygonOffset={lift > 0}
          polygonOffsetFactor={lift > 0 ? -2 : 0}
          polygonOffsetUnits={lift > 0 ? -2 : 0}
          {...(!isGravel && textures
            ? { onBeforeCompile: patchAntiTiling, customProgramCacheKey: antiTilingKey }
            : {})}
        />
      </mesh>
    );
  };

  return (
    <group>
      {renderRect(groundRect, 0, false, "ground", (xEast, zNorth) => {
        onPick(blockAt(layout, xEast, zNorth));
      })}
      {roads.map((r, i) => renderRect(r, 0.05, true, `road-${String(i)}`))}
      {renderRect(layout.substation, 0.08, true, "substation-pad", undefined, true)}
      {bessPad &&
        renderRect(
          bessPad,
          0.08,
          true,
          "bess-pad",
          (xEast, zNorth) => {
            onPick(blockAt(layout, xEast, zNorth));
          },
          true,
        )}
      <PerimeterFence fence={layout.fence} registry={registry} />
      <SiteDetails layout={layout} />
      <DehesaOaks layout={layout} />
      <HorizonRing center={horizonCenter} radius={horizonRadius} />
    </group>
  );
}

/** Sagging 3-phase catenary conductors + earth wire connecting AIS 220 kV across all towers to POI. */
function EvacuationCatenaries({
  layout,
  registry,
  onPick,
}: {
  layout: FieldLayout;
  registry: Registry;
  onPick: Pick;
}) {
  const dom = useThree((st) => st.gl.domElement);
  const plan = useMemo(() => substationPlan(layout, registry), [layout, registry]);

  const { conductorGeom, earthGeom } = useMemo(() => {
    const cond: BufferGeometry[] = [];
    const earth: BufferGeometry[] = [];
    const wires = evacuationConductors(plan, registry);

    const addSpan = (span: ConductorSpan, radius: number, out: BufferGeometry[]) => {
      const pts = sampleSpan(span).map(([x, y, z]) => {
        const [sx, sz] = toScene(x, z);
        return new Vector3(sx, y, sz);
      });
      out.push(new TubeGeometry(new CatmullRomCurve3(pts), 12, radius, 5, false));
    };

    // Slack spans AIS south portal → tower #0, HV jumpers AIS north portal → TR-30-220 bushings,
    // main spans between consecutive 220 kV towers down to the POI, and the earth wire.
    for (const span of wires.slack) addSpan(span, 0.055, cond);
    for (const span of wires.jumpers) addSpan(span, 0.05, cond);
    for (const phase of wires.main) for (const span of phase) addSpan(span, 0.06, cond);
    for (const span of wires.earth) addSpan(span, 0.032, earth);

    // Merge every span into one mesh per material: 2 draw calls instead of one per span.
    const merge = (parts: BufferGeometry[]): BufferGeometry => {
      if (parts.length === 0) return new BufferGeometry();
      const g = mergeGeometries(parts);
      parts.forEach((p) => {
        p.dispose();
      });
      return g;
    };
    return { conductorGeom: merge(cond), earthGeom: merge(earth) };
  }, [plan, registry]);

  return (
    <group
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (e.delta > CLICK_MAX_DRAG_PX) return;
        e.stopPropagation();
        onPick("OHL-220KV");
      }}
      onPointerOver={() => {
        dom.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        dom.style.cursor = "";
      }}
    >
      <mesh geometry={conductorGeom}>
        <meshStandardMaterial color={sceneMaterial.darkMetal} metalness={0.75} roughness={0.4} />
      </mesh>
      <mesh geometry={earthGeom}>
        <meshStandardMaterial color={sceneMaterial.galvanisedSteel} metalness={0.8} roughness={0.45} />
      </mesh>
    </group>
  );
}

/** Complete Layer-1 & Layer-2 plant infrastructure: substation, OHL towers, MV stations and BESS skids. */
export function PlantInfrastructure({
  layout,
  registry,
  textures,
  onPick,
}: {
  layout: FieldLayout;
  registry: Registry;
  textures: GroundTextureSet | null;
  onPick: Pick;
}) {
  const plan = useMemo(() => substationPlan(layout, registry), [layout, registry]);
  const mvParts = useAssetParts("mv-station");
  const skidParts = useAssetParts("bess-skid");
  const towerParts = useAssetParts("ohl-tower-220kv");

  const mvMatrices = useMemo(() => layout.pvBlocks.map((b) => matrixAt(b.station[0], 0.05, b.station[1])), [layout]);
  const mvIds = useMemo(() => layout.pvBlocks.map((b) => b.id), [layout]);
  const mvCounts = useMemo(() => layout.pvBlocks.map(() => 1), [layout]);

  const skidMatrices = useMemo(() => layout.bessBlocks.map((b) => matrixAt(b.skid[0], 0.08, b.skid[1])), [layout]);
  const skidIds = useMemo(() => layout.bessBlocks.map((b) => b.id), [layout]);
  const skidCounts = useMemo(() => layout.bessBlocks.map(() => 1), [layout]);

  const towerMatrices = useMemo(() => plan.towerPoints.map(([x, z]) => matrixAt(x, 0, z)), [plan]);

  return (
    <>
      <TerrainAndRoads layout={layout} registry={registry} textures={textures} onPick={onPick} />

      {/* Substation hero equipment (AIS, main transformer, GIS, weather station) */}
      <SingleAsset name="substation-ais" at={plan.aisCenter} equipmentId="AIS-220KV" onPick={onPick} />
      <SingleAsset name="tr-30-220" at={plan.trafoCenter} equipmentId="TR-30-220" onPick={onPick} />
      <SingleAsset name="substation-gis" at={plan.gisCenter} equipmentId="GIS-30KV" onPick={onPick} />
      <SingleAsset name="meteo-station" at={plan.meteoCenter} equipmentId="MET-STATION" onPick={onPick} />

      {/* PV MV stations & BESS MV skids */}
      <StaticInstanced
        parts={mvParts}
        matrices={mvMatrices}
        onPick={(i) => {
          onPick(blockOfInstance(mvIds, mvCounts, i));
        }}
      />
      <StaticInstanced
        parts={skidParts}
        matrices={skidMatrices}
        onPick={(i) => {
          onPick(blockOfInstance(skidIds, skidCounts, i));
        }}
      />

      {/* Overhead evacuation line towers + sagging catenaries */}
      <StaticInstanced
        parts={towerParts}
        matrices={towerMatrices}
        onPick={(i) => {
          onPick(i === plan.towerPoints.length - 1 ? "POI-REE" : "OHL-220KV");
        }}
      />
      <EvacuationCatenaries layout={layout} registry={registry} onPick={onPick} />
    </>
  );
}
