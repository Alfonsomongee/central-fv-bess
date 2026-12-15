/**
 * Live 3D power-flow layer, coloured with the ADR 0009 voltage-level palette (mv30, hv220; amber
 * dc1500 only as the curtailment cue):
 * - 30 kV collectors drawn where they are: buried, one lane per circuit along the road shoulders
 *   into the GIS cable basement (`flowRoutes.ts`), never floating over the tracker rows.
 * - 220 kV along the three phase conductors of the evacuation line.
 * - Power travels as discrete chevron packets in the direction of active power. Speed and packet
 *   length grow with the circuit's loading (P / rated); with no power the route stays as a faint
 *   static trace (DESIGN §5: process animation proportional to the real magnitude).
 * - Architectural SoC telemetry strips across all 64 BESS containers.
 * - Synchronized Chapter 6 RMS disturbance wavefront and GFM vs GFL surge response (ADR 0012).
 */
import { useFrame, useThree } from "@react-three/fiber";
import { color, voltageLevel } from "@vega/ui-tokens";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  DoubleSide,
  Euler,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  ShaderMaterial,
  TubeGeometry,
  Vector3,
  type InstancedMesh,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useEventStore } from "../data/event";
import type { FieldLayout } from "../data/layout";
import { registryNumber, type Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { getPlayhead, sampleSignal } from "../data/store";
import { flowsVisible } from "../story/story";
import { tourFlowClasses } from "./tourFlows";
import { counterfactualActive, prefersReducedMotion, useStoryStore } from "../story/storyStore";
import { arcLengths, flowRoutes, LANE_WIDTH_M } from "./flowRoutes";
import { toScene } from "./frame";
import { substationPlan, type PlanPoint3 } from "./substationLayout";

// `position` is the route's centre line; `aOffset` goes from it to the lane edge or tube wall.
// Far from the camera the offset is stretched so the route never gets thinner than uMinPx
// pixels (a 1 m trench is sub-pixel from the chapter cameras); close up it keeps its real width.
const FLOW_VERT = /* glsl */ `
uniform float uPxScale;
uniform float uMinPx;
attribute vec3 aOffset;
attribute float aArc;
attribute float aAcross;
varying float vArc;
varying float vAcross;
varying float vWiden;
void main() {
  vec4 centre = modelViewMatrix * vec4(position, 1.0);
  float halfW = max(length(aOffset), 1e-4);
  float widen = max(1.0, uMinPx * uPxScale * max(-centre.z, 0.0) / halfW);
  vArc = aArc;
  vAcross = aAcross;
  vWiden = widen;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position + aOffset * widen, 1.0);
}
`;

const FLOW_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uAltColor;
uniform float uAltMix;
uniform float uOffset;
uniform float uSpacing;
uniform float uDuty;
uniform float uDir;
uniform float uActivity;
uniform float uChevron;
uniform float uTrace;
uniform float uAmbient;
varying float vArc;
varying float vAcross;
varying float vWiden;

void main() {
  // 0 on the lane's centre line, 1 on its edges (tubes keep vAcross = 0.5: no chevron, no edge).
  float across = abs(vAcross * 2.0 - 1.0);
  float s = (vArc - uOffset) / uSpacing;
  // Chevron: the centre of each packet leads in the direction of power.
  float g = fract(s + uDir * across * uChevron);
  float w = fwidth(s);
  float packet = smoothstep(-w, w, g) * (1.0 - smoothstep(uDuty - w, uDuty + w, g));
  // Far away, packets are smaller than a pixel: show their average instead of shimmering.
  packet = mix(packet, uDuty, smoothstep(0.2, 0.45, w));
  float flowing = smoothstep(0.004, 0.03, uActivity);

  float edge = 1.0 - smoothstep(1.0 - 2.0 * fwidth(across), 1.0, across);
  float light = 0.55 + 0.45 * uAmbient;
  // The idle route keeps its contrast at night: a cable with no power still reads as a cable.
  float trace = uTrace;
  // A route stretched to its minimum on-screen width is drawn lighter, as a hint of where it runs.
  float farFade = mix(1.0, 0.75, smoothstep(1.0, 6.0, vWiden));
  float alpha = edge * farFade * clamp(trace + packet * flowing * (0.45 + 0.5 * uActivity) * light, 0.0, 0.95);

  vec3 traceCol = mix(uColor, uAltColor, uAltMix) * 0.85;
  vec3 col = mix(traceCol, uColor * (1.0 + 0.2 * uActivity * uAmbient), packet * flowing);
  gl_FragColor = vec4(col, alpha);
}
`;

/** Sun elevations (deg) between which the flow layer fades from its night to its day intensity. */
const AMBIENT_NIGHT_ELEVATION_DEG = -6;
const AMBIENT_DAY_ELEVATION_DEG = 10;

function ambientFromElevation(elevationDeg: number): number {
  const x = (elevationDeg - AMBIENT_NIGHT_ELEVATION_DEG) / (AMBIENT_DAY_ELEVATION_DEG - AMBIENT_NIGHT_ELEVATION_DEG);
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
}

/**
 * Visual scale of packet motion (scene metres per second at full loading). Speed is proportional
 * to P / rated inside each class; the 220 kV line is ~2 km long, so its scale is twice the 30 kV
 * one to keep a similar crossing time. These are presentation constants, not plant data.
 */
const MV_SPEED_M_S = 30;
const HV_SPEED_M_S = 60;

interface FlowLook {
  readonly minPx: number;
  readonly hex: string;
  readonly spacingM: number;
  readonly chevron: number;
  readonly trace: number;
  readonly altHex?: string;
}

function createFlowMaterial(look: FlowLook): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: FLOW_VERT,
    fragmentShader: FLOW_FRAG,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    uniforms: {
      uColor: { value: new Color(look.hex) },
      uAltColor: { value: new Color(look.altHex ?? look.hex) },
      uAltMix: { value: 0 },
      uOffset: { value: 0 },
      uSpacing: { value: look.spacingM },
      uDuty: { value: 0.2 },
      uDir: { value: 1 },
      uActivity: { value: 0 },
      uChevron: { value: look.chevron },
      uTrace: { value: look.trace },
      uAmbient: { value: 1 },
      uPxScale: { value: 0.001 },
      uMinPx: { value: look.minPx },
    },
  });
}

function toSceneVec(p: PlanPoint3): Vector3 {
  const [sx, sz] = toScene(p[0], p[2]);
  return new Vector3(sx, p[1], sz);
}

/** Flat strip on the ground along a polyline, mitred at corners, with arc length per vertex. */
function ribbonGeometry(route: readonly PlanPoint3[], width: number): BufferGeometry {
  const pts = route.map(toSceneVec);
  const arc = arcLengths(route);
  const n = pts.length;
  const pos = new Float32Array(n * 2 * 3);
  const off = new Float32Array(n * 2 * 3);
  const aArc = new Float32Array(n * 2);
  const aAcross = new Float32Array(n * 2);
  const half = width / 2;
  const dir = (a: Vector3, b: Vector3) => new Vector3(b.x - a.x, 0, b.z - a.z).normalize();
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    if (!p) continue;
    const prev = pts[i - 1];
    const next = pts[i + 1];
    const dIn = prev ? dir(prev, p) : null;
    const dOut = next ? dir(p, next) : null;
    const d = dIn && dOut ? dIn.clone().add(dOut).normalize() : (dIn ?? dOut ?? new Vector3(1, 0, 0));
    // Left normal in the ground plane, lengthened at a corner so the strip keeps its width.
    const nrm = new Vector3(-d.z, 0, d.x);
    const ref = dOut ?? dIn ?? d;
    const cos = Math.max(0.35, Math.abs(nrm.x * -ref.z + nrm.z * ref.x));
    nrm.multiplyScalar(half / cos);
    pos.set([p.x, p.y, p.z, p.x, p.y, p.z], i * 6);
    off.set([nrm.x, 0, nrm.z, -nrm.x, 0, -nrm.z], i * 6);
    aArc[i * 2] = arc[i] ?? 0;
    aArc[i * 2 + 1] = arc[i] ?? 0;
    aAcross[i * 2] = 0;
    aAcross[i * 2 + 1] = 1;
  }
  const index: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2;
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("aOffset", new BufferAttribute(off, 3));
  g.setAttribute("aArc", new BufferAttribute(aArc, 1));
  g.setAttribute("aAcross", new BufferAttribute(aAcross, 1));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/** Sleeve around an overhead conductor, with arc length per vertex (no chevron on a tube). */
function sleeveGeometry(route: readonly PlanPoint3[], radius: number): BufferGeometry {
  const curve = new CatmullRomCurve3(route.map(toSceneVec));
  const tube = new TubeGeometry(curve, Math.max(16, route.length * 3), radius, 6, false);
  const length = curve.getLength();
  const uv = tube.getAttribute("uv");
  const position = tube.getAttribute("position");
  const normal = tube.getAttribute("normal");
  const count = uv.count;
  const aArc = new Float32Array(count);
  const centre = new Float32Array(count * 3);
  const off = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    aArc[i] = uv.getX(i) * length;
    const ox = normal.getX(i) * radius;
    const oy = normal.getY(i) * radius;
    const oz = normal.getZ(i) * radius;
    off.set([ox, oy, oz], i * 3);
    centre.set([position.getX(i) - ox, position.getY(i) - oy, position.getZ(i) - oz], i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(centre, 3));
  g.setAttribute("aOffset", new BufferAttribute(off, 3));
  g.setAttribute("aArc", new BufferAttribute(aArc, 1));
  g.setAttribute("aAcross", new BufferAttribute(new Float32Array(count).fill(0.5), 1));
  g.setIndex(tube.getIndex());
  g.computeBoundingSphere();
  tube.dispose();
  return g;
}

function merged(parts: BufferGeometry[]): BufferGeometry {
  if (parts.length === 0) return new BufferGeometry();
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
}

/**
 * 64 thin architectural SoC level bars along the upper front fascia of each BESS container. On the
 * «Sin batería» side of the comparator (`stopped`) the battery is out of the dispatch and has no SoC
 * to show, so the bars are hidden rather than left reading the hybrid run.
 */
function BessSocStrips({
  layout,
  registry,
  run,
  hiddenBlockId,
  stopped,
}: {
  layout: FieldLayout;
  registry: Registry;
  run: RunData;
  hiddenBlockId: string | null;
  stopped: boolean;
}) {
  const cLen = registryNumber(registry, "bess.container_length_m");
  const cWid = registryNumber(registry, "bess.container_width_m");
  const cH = registryNumber(registry, "bess.container_height_m");

  const barMaxW = cLen * 0.82;
  const barGeom = useMemo(() => {
    const g = new BoxGeometry(1, 0.085, 0.05);
    // Anchor at left edge (-X in local container coords) so X-scale grows smoothly left-to-right.
    g.translate(0.5, 0, 0);
    return g;
  }, []);
  const trackGeom = useMemo(() => new BoxGeometry(barMaxW, 0.11, 0.03), [barMaxW]);

  const containers = useMemo(
    () =>
      layout.bessBlocks.flatMap((b) =>
        b.containers.map((r, idx) => ({
          blockId: b.id,
          isFirst: idx === 0,
          cx: (r[0] + r[2]) / 2,
          cz: (r[1] + r[3]) / 2,
        })),
      ),
    [layout],
  );

  const trackRef = useRef<InstancedMesh>(null);
  const fillRef = useRef<InstancedMesh>(null);
  const lastSocRef = useRef(Number.NaN);
  const scratchMat = useMemo(() => new Matrix4(), []);
  const scratchPos = useMemo(() => new Vector3(), []);
  const scratchQuat = useMemo(() => new Quaternion().setFromEuler(new Euler(0, 0, 0)), []);
  const scratchScale = useMemo(() => new Vector3(1, 1, 1), []);

  const updateStrips = (socPct: number) => {
    const fillFrac = Math.min(1, Math.max(0.03, socPct / 100));
    const fill = fillRef.current;
    const track = trackRef.current;
    if (!fill || !track) return;
    const yPos = 0.08 + cH - 0.24;
    for (let i = 0; i < containers.length; i++) {
      const c = containers[i];
      if (!c) continue;
      const hidden = stopped || (hiddenBlockId !== null && c.blockId === hiddenBlockId && c.isFirst);
      const [sx, sz] = toScene(c.cx, c.cz - cWid / 2 - 0.025);
      if (hidden) {
        scratchScale.set(0, 0, 0);
        scratchPos.set(sx, yPos, sz);
        scratchMat.compose(scratchPos, scratchQuat, scratchScale);
        track.setMatrixAt(i, scratchMat);
        fill.setMatrixAt(i, scratchMat);
      } else {
        scratchScale.set(1, 1, 1);
        scratchPos.set(sx, yPos, sz);
        scratchMat.compose(scratchPos, scratchQuat, scratchScale);
        track.setMatrixAt(i, scratchMat);

        scratchScale.set(barMaxW * fillFrac, 1, 1);
        scratchPos.set(sx - barMaxW / 2, yPos, sz - 0.015);
        scratchMat.compose(scratchPos, scratchQuat, scratchScale);
        fill.setMatrixAt(i, scratchMat);
      }
    }
    track.instanceMatrix.needsUpdate = true;
    fill.instanceMatrix.needsUpdate = true;
    lastSocRef.current = socPct;
  };

  useLayoutEffect(() => {
    updateStrips(sampleSignal(run, "soc_pct", getPlayhead()));
  }, [containers, hiddenBlockId, stopped, run, cH, cWid, barMaxW]);

  useFrame(() => {
    const soc = sampleSignal(run, "soc_pct", getPlayhead());
    if (Math.abs(soc - lastSocRef.current) > 0.05) {
      updateStrips(soc);
    }
  });

  return (
    <group>
      <instancedMesh ref={trackRef} args={[trackGeom, undefined, containers.length]} frustumCulled={false}>
        <meshBasicMaterial color={color.controlRoomBg} />
      </instancedMesh>
      <instancedMesh ref={fillRef} args={[barGeom, undefined, containers.length]} frustumCulled={false}>
        <meshBasicMaterial color={voltageLevel.control} />
      </instancedMesh>
    </group>
  );
}

export function EnergyFlows({
  layout,
  registry,
  run,
  isEventChapter,
  cutawayBlockId,
}: {
  layout: FieldLayout;
  registry: Registry;
  run: RunData;
  isEventChapter: boolean;
  cutawayBlockId: string | null;
}) {
  const invalidate = useThree((st) => st.invalidate);
  const event = useEventStore((s) => s.event);
  const eventMode = useEventStore((s) => s.mode);
  const eventCursorIdx = useEventStore((s) => s.cursorIdx);
  const eventPlaying = useEventStore((s) => s.playing);
  const storyPlaying = useStoryStore((s) => s.playing);
  const enteredChapter = useStoryStore((s) => s.enteredChapter);
  // «Sin batería» side of the chapter comparator (PRODUCT §5): counterfactual flows, BESS idle.
  const counterfactual = useStoryStore(counterfactualActive);
  // PRODUCT §3.3 / DESIGN §2.3: the electrical layer is contextual, not always on.
  const visible = flowsVisible(enteredChapter, storyPlaying);
  // The tour draws one accent stroke along the route of the step; only the annex keeps the voltage palette (T20).
  const tourMode = !isEventChapter;
  const tourClasses = tourFlowClasses(enteredChapter);
  const shown = (cls: "pv" | "bess" | "link" | "hv") => !tourMode || tourClasses.includes(cls);

  const plan = useMemo(() => substationPlan(layout, registry), [layout, registry]);
  const pvAcRated = registryNumber(registry, "pv.ac_power_mw");
  const bessRated = registryNumber(registry, "bess.power_mw");
  const poiRated = registryNumber(registry, "poi.access_capacity_mw");

  // Merged per class: 4 draw calls for the whole electrical layer.
  const { pvGeom, bessGeom, linkGeom, hvGeom, lineStartZ, lineEndZ } = useMemo(() => {
    const routes = flowRoutes(layout, plan, registry);
    return {
      pvGeom: merged(routes.pv.map((r) => ribbonGeometry(r, LANE_WIDTH_M))),
      bessGeom: merged(routes.bess.map((r) => ribbonGeometry(r, LANE_WIDTH_M))),
      linkGeom: merged(routes.link.map((r) => ribbonGeometry(r, LANE_WIDTH_M * 1.6))),
      // Sleeve a little wider than the conductor so the packets read from the chapter cameras.
      hvGeom: merged(routes.hv.map((r) => sleeveGeometry(r, 0.2))),
      lineStartZ: plan.aisCenter[1],
      lineEndZ: plan.poiCenter[1],
    };
  }, [layout, plan, registry]);
  useEffect(
    () => () => {
      for (const g of [pvGeom, bessGeom, linkGeom, hvGeom]) g.dispose();
    },
    [pvGeom, bessGeom, linkGeom, hvGeom],
  );

  const pvMat = useMemo(
    () => createFlowMaterial({ minPx: 1.3, hex: voltageLevel.mv30, spacingM: 22, chevron: 0.22, trace: 0.34, altHex: voltageLevel.dc1500 }),
    [],
  );
  const bessMat = useMemo(() => createFlowMaterial({ minPx: 1.3, hex: voltageLevel.mv30, spacingM: 14, chevron: 0.22, trace: 0.34 }), []);
  const linkMat = useMemo(() => createFlowMaterial({ minPx: 1.3, hex: voltageLevel.mv30, spacingM: 9, chevron: 0.22, trace: 0.34 }), []);
  const hvMat = useMemo(() => createFlowMaterial({ minPx: 1.1, hex: voltageLevel.hv220, spacingM: 40, chevron: 0, trace: 0.24 }), []);
  const waveMat = useMemo(
    () =>
      new MeshBasicMaterial({
        color: new Color(voltageLevel.hv220),
        transparent: true,
        opacity: 0,
        side: DoubleSide,
        depthWrite: false,
      }),
    [],
  );
  const waveRef = useRef<Mesh>(null);
  const surgeRingRef = useRef<Mesh>(null);
  const surgeRingMat = useMemo(
    () =>
      new MeshBasicMaterial({
        color: new Color(voltageLevel.control),
        transparent: true,
        opacity: 0,
        side: DoubleSide,
        depthWrite: false,
      }),
    [],
  );

  useEffect(
    () => () => {
      pvMat.dispose();
      bessMat.dispose();
      linkMat.dispose();
      hvMat.dispose();
      waveMat.dispose();
      surgeRingMat.dispose();
    },
    [pvMat, bessMat, linkMat, hvMat, waveMat, surgeRingMat],
  );

  // Colour of the strokes: the battery accent in the tour, the voltage palette in the annex.
  useEffect(() => {
    const accent = new Color(color.battery);
    for (const [mat, hex] of [
      [pvMat, voltageLevel.mv30],
      [bessMat, voltageLevel.mv30],
      [linkMat, voltageLevel.mv30],
      [hvMat, voltageLevel.hv220],
    ] as const) {
      const u = mat.uniforms.uColor;
      if (u) (u.value as Color).set(tourMode ? accent : new Color(hex));
    }
    invalidate();
  }, [tourMode, pvMat, bessMat, linkMat, hvMat, invalidate]);

  // Trigger a frame whenever the layer toggles, the comparator side changes or the Chapter 6 event
  // cursor/mode changes.
  useEffect(() => {
    invalidate();
  }, [visible, counterfactual, isEventChapter, eventMode, eventCursorIdx, eventPlaying, enteredChapter, invalidate]);

  // Distance (m) the packets of each class have travelled; the sign follows the power.
  const offsetRef = useRef({ pv: 0, bess: 0, link: 0, hv: 0 });

  useFrame((state, delta) => {
    if (!visible) return;
    // World metres per pixel at unit distance, for the minimum on-screen width of the routes.
    const cam = state.camera as { fov?: number };
    const pxScale = (2 * Math.tan(((cam.fov ?? 45) * Math.PI) / 360)) / Math.max(1, state.size.height);
    const reduced = prefersReducedMotion();
    const dt = reduced ? 0 : Math.min(delta, 0.05);
    const pos = getPlayhead();

    let pPv = sampleSignal(run, counterfactual ? "pv_only_p_pv_mw" : "p_pv_mw", pos);
    let pCurt = sampleSignal(run, counterfactual ? "pv_only_p_pv_curtailed_mw" : "p_pv_curtailed_market_mw", pos);
    let pBess = counterfactual ? 0 : sampleSignal(run, "p_bess_mw", pos);
    let pPoi = sampleSignal(run, counterfactual ? "pv_only_p_poi_mw" : "p_poi_mw", pos);

    // On Chapter 6, drive BESS & HV evacuation flows directly from the ANDES RMS event trace!
    let eventWaveActive = false;
    let waveProgress = 0;
    let gfmSurgeFrac = 0;

    if (isEventChapter && event) {
      const idx = Math.min(Math.max(0, eventCursorIdx), event.steps - 1);
      const tSec = event.numeric.t_s[idx] ?? 0;
      const tripSec = event.manifest.contingency_time_s;
      const bessSig = eventMode === "gfm" ? event.numeric.p_bess_gfm_mw : event.numeric.p_bess_gfl_mw;
      const pEvBess = bessSig[idx] ?? event.manifest.kpis.bess_initial_power_mw;

      pPv = 0;
      pCurt = 0;
      pBess = pEvBess;
      pPoi = pEvBess;

      if (tSec >= tripSec) {
        const dtTrip = tSec - tripSec;
        // Disturbance wave races north along the 2 km 220 kV line from POI to AIS/TR over 0..2.4 s
        if (dtTrip <= 2.4) {
          eventWaveActive = true;
          waveProgress = Math.min(1, dtTrip / 1.4);
        }
        const deltaMw = Math.max(0, pEvBess - event.manifest.kpis.bess_initial_power_mw);
        gfmSurgeFrac = Math.min(1, deltaMw / Math.max(1, event.manifest.kpis.p_bess_gfm_delta_mw));
      }
    }

    // Loading of each circuit class (P / rated) and the sense of active power along its route.
    const pvFrac = Math.min(1, Math.max(0, pPv / Math.max(1, pvAcRated)));
    const curtFrac = Math.min(1, Math.max(0, pCurt / Math.max(1, pvAcRated)));
    const bessFrac = Math.min(1, Math.abs(pBess) / Math.max(1, bessRated) + gfmSurgeFrac * 0.35);
    const poiFrac = Math.min(1, Math.abs(pPoi) / Math.max(1, poiRated) + gfmSurgeFrac * 0.3);
    const classes = [
      // Routes run field → GIS, skids → GIS (discharge), GIS → TR and TR → POI (export).
      { key: "pv", mat: pvMat, frac: pvFrac, dir: 1, speed: MV_SPEED_M_S },
      { key: "bess", mat: bessMat, frac: bessFrac, dir: pBess >= 0 ? 1 : -1, speed: MV_SPEED_M_S },
      { key: "link", mat: linkMat, frac: poiFrac, dir: pPoi >= 0 ? 1 : -1, speed: MV_SPEED_M_S },
      { key: "hv", mat: hvMat, frac: poiFrac, dir: pPoi >= 0 ? 1 : -1, speed: HV_SPEED_M_S },
    ] as const;

    const ambient = ambientFromElevation(sampleSignal(run, "solar_elevation_deg", pos));
    const offsets = offsetRef.current;
    for (const c of classes) {
      offsets[c.key] = (offsets[c.key] + dt * c.dir * c.speed * c.frac) % 1e5;
      const u = c.mat.uniforms;
      if (u.uOffset) u.uOffset.value = offsets[c.key];
      if (u.uDir) u.uDir.value = c.dir;
      if (u.uActivity) u.uActivity.value = c.frac;
      // Longer packets at higher loading: denser energy, same spacing.
      if (u.uDuty) u.uDuty.value = 0.14 + 0.3 * c.frac;
      if (u.uAmbient) u.uAmbient.value = ambient;
      if (u.uPxScale) u.uPxScale.value = pxScale;
    }
    // Market curtailment tints the idle part of the PV routes amber (capacity not delivered); the tour keeps one colour.
    if (pvMat.uniforms.uAltMix) pvMat.uniforms.uAltMix.value = tourMode ? 0 : Math.min(1, curtFrac * 2.5);

    // Animate Chapter 6 grid disturbance wavefront traveling north from POI into AIS/TR
    if (waveRef.current) {
      if (eventWaveActive) {
        const zWave = lineEndZ + (lineStartZ - lineEndZ) * waveProgress;
        const [wx, wz] = toScene(plan.aisCenter[0], zWave);
        waveRef.current.position.set(wx, 12, wz);
        const s = 1 + waveProgress * 1.4;
        waveRef.current.scale.set(s, s, s);
        waveMat.opacity = Math.sin(waveProgress * Math.PI) * 0.72;
        waveRef.current.visible = true;
      } else {
        waveRef.current.visible = false;
        waveMat.opacity = 0;
      }
    }

    // Subtle expanding GFM inertial-support pulse around TR-30-220 proportional to BESS surge MW
    if (surgeRingRef.current) {
      if (isEventChapter && gfmSurgeFrac > 0.08) {
        const [tx, tz] = toScene(plan.trafoCenter[0], plan.trafoCenter[1]);
        surgeRingRef.current.position.set(tx, 0.25, tz);
        const radius = 14 + gfmSurgeFrac * 42;
        surgeRingRef.current.scale.set(radius, radius, 1);
        surgeRingMat.opacity = gfmSurgeFrac * 0.55;
        surgeRingRef.current.visible = true;
      } else {
        surgeRingRef.current.visible = false;
        surgeRingMat.opacity = 0;
      }
    }

    // frameloop="demand": the day's playback and camera moves already request frames (PlayheadDriver,
    // OrbitControls), so pulses advance only then. The slow-motion event drives its own frames.
    // At rest nothing here asks for another frame (PRE_LAUNCH_AUDIT 1.2).
    if (!reduced && isEventChapter && eventPlaying) {
      invalidate();
    }
  });

  return (
    <group>
      <BessSocStrips layout={layout} registry={registry} run={run} hiddenBlockId={cutawayBlockId} stopped={counterfactual} />
      <group visible={visible}>
      <mesh geometry={pvGeom} material={pvMat} renderOrder={2} frustumCulled={false} visible={shown("pv")} />
      <mesh geometry={bessGeom} material={bessMat} renderOrder={2} frustumCulled={false} visible={shown("bess")} />
      <mesh geometry={linkGeom} material={linkMat} renderOrder={2} frustumCulled={false} visible={shown("link")} />
      <mesh geometry={hvGeom} material={hvMat} renderOrder={2} frustumCulled={false} visible={shown("hv")} />

      {/* Chapter 6 RMS disturbance wavefront traveling north along the evacuation line */}
      <mesh ref={waveRef} visible={false} material={waveMat} renderOrder={3}>
        <ringGeometry args={[8, 12.5, 32]} />
      </mesh>
      {/* Chapter 6 GFM inertial surge halo around TR-30-220 (visible in GFM, silent in GFL) */}
      <mesh ref={surgeRingRef} visible={false} rotation={[-Math.PI / 2, 0, 0]} material={surgeRingMat} renderOrder={3}>
        <ringGeometry args={[0.88, 1.0, 40]} />
      </mesh>
      </group>
    </group>
  );
}
