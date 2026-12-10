/**
 * Live 3D electrical power-flow layer encoded strictly with the colour-blind-safe ADR 0009
 * voltage-level palette (mv30 #82B3E5, hv220 #C68F8A, dc1500 #E9BB7C, control #83E5EB):
 * - PV collector feeders flowing into GIS-30KV (with amber curtailment cue when market-curtailed)
 * - Bidirectional BESS collector feeders (GIS → BESS when charging; BESS → GIS when discharging)
 * - Overhead evacuation flow along the sagging HV catenary to the POI
 * - Architectural SoC telemetry strips across all 64 BESS containers
 * - Synchronized Chapter 6 RMS disturbance wavefront and GFM vs GFL surge response (ADR 0012).
 */
import { useFrame, useThree } from "@react-three/fiber";
import { color, voltageLevel } from "@vega/ui-tokens";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  BoxGeometry,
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
import { useEventStore } from "../data/event";
import type { FieldLayout, Point } from "../data/layout";
import { registryNumber, type Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { getPlayhead, sampleSignal } from "../data/store";
import { flowsVisible } from "../story/story";
import { counterfactualActive, prefersReducedMotion, useStoryStore } from "../story/storyStore";
import { toScene } from "./frame";
import { substationPlan } from "./substationLayout";

const FLOW_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FLOW_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform vec3 uSecondaryColor;
uniform float uSecondaryMix;
uniform float uPhase;
uniform float uActivity;
uniform float uPulses;
uniform float uAmbient;
varying vec2 vUv;

void main() {
  // Smooth travelling directional wavelets along the tube's longitudinal coordinate vUv.x
  float wave = fract(vUv.x * uPulses - uPhase);
  float pulse = smoothstep(0.0, 0.22, wave) * (1.0 - smoothstep(0.32, 0.62, wave));
  float baseLine = (0.16 + 0.3 * uActivity) * (0.55 + 0.45 * uAmbient);
  float alpha = clamp((baseLine + pulse * 0.72 * uActivity) * smoothstep(0.0, 0.04, uActivity + 0.03), 0.0, 0.94);

  vec3 col = mix(uColor, uSecondaryColor, uSecondaryMix * smoothstep(0.3, 0.7, sin(vUv.x * 24.0) * 0.5 + 0.5));
  // Pulses lift the luminance of the voltage-level colour itself (no white "neon" mix), scaled by
  // the ambient light so the layer does not glow over a night scene (PRE_LAUNCH_AUDIT 1.2).
  col *= 1.0 + pulse * 0.28 * uActivity * uAmbient;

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

function createFlowMaterial(hex: string, pulses: number, secondaryHex: string = hex): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: FLOW_VERT,
    fragmentShader: FLOW_FRAG,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uColor: { value: new Color(hex) },
      uSecondaryColor: { value: new Color(secondaryHex) },
      uSecondaryMix: { value: 0 },
      uPhase: { value: 0.35 },
      uActivity: { value: 0 },
      uPulses: { value: pulses },
      uAmbient: { value: 1 },
    },
  });
}

function makePathTube(points: readonly [number, number, number][], radius: number, segments = 40): BufferGeometry {
  const vecs = points.map(([xEast, y, zNorth]) => {
    const [sx, sz] = toScene(xEast, zNorth);
    return new Vector3(sx, y, sz);
  });
  return new TubeGeometry(new CatmullRomCurve3(vecs), segments, radius, 6, false);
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

  const plan = useMemo(() => substationPlan(layout, registry), [layout, registry]);
  const pvAcRated = registryNumber(registry, "pv.ac_power_mw");
  const bessRated = registryNumber(registry, "bess.power_mw");
  const poiRated = registryNumber(registry, "poi.access_capacity_mw");
  const towerH = registryNumber(registry, "asset.ohl_tower_height_m");
  const aisH = registryNumber(registry, "asset.ais_gantry_height_m");

  // Build physical 3D collector & evacuation tube geometries from layout.json + substationPlan
  const { pvGeoms, bessGeoms, hvTieGeom, ohlFlowGeom, lineStartZ, lineEndZ } = useMemo(() => {
    const subCx = (layout.substation[0] + layout.substation[2]) / 2;
    const gisX = plan.gisCenter[0];
    const gisZ = plan.gisCenter[1];
    const yMv = 0.42;

    // 4 PV MV collector feeders (each row runs east-west along its road into central spine -> GIS)
    const pvFeeders = new Map<number, Point[]>();
    for (const b of layout.pvBlocks) {
      const list = pvFeeders.get(b.feeder) ?? [];
      list.push(b.station);
      pvFeeders.set(b.feeder, list);
    }
    const pvTubes: BufferGeometry[] = [];
    for (const stations of pvFeeders.values()) {
      const sorted = [...stations].sort((a, b) => a[0] - b[0]);
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      if (!first || !last) continue;
      const zRow = first[1];
      // West branch -> spine -> GIS
      pvTubes.push(
        makePathTube(
          [
            [first[0], yMv, zRow],
            [subCx - 1.5, yMv, zRow],
            [subCx - 1.5, yMv, gisZ + 6],
            [gisX - 4, yMv + 0.4, gisZ],
          ],
          0.34,
          44,
        ),
      );
      // East branch -> spine -> GIS
      pvTubes.push(
        makePathTube(
          [
            [last[0], yMv, zRow],
            [subCx + 1.5, yMv, zRow],
            [subCx + 1.5, yMv, gisZ + 6],
            [gisX + 4, yMv + 0.4, gisZ],
          ],
          0.34,
          44,
        ),
      );
    }

    // 4 BESS MV collector feeders (each row links its 4 BESS skids eastward into GIS-30KV)
    const bessFeeders = new Map<number, Point[]>();
    for (const b of layout.bessBlocks) {
      const list = bessFeeders.get(b.feeder) ?? [];
      list.push(b.skid);
      bessFeeders.set(b.feeder, list);
    }
    const bessTubes: BufferGeometry[] = [];
    const subWestEdge = layout.substation[0] - 2;
    for (const skids of bessFeeders.values()) {
      const sorted = [...skids].sort((a, b) => a[0] - b[0]);
      const westMost = sorted[0];
      if (!westMost) continue;
      const zRow = westMost[1];
      bessTubes.push(
        makePathTube(
          [
            [westMost[0], yMv, zRow],
            [subWestEdge, yMv, zRow],
            [subWestEdge + 12, yMv, gisZ],
            [gisX - 6, yMv + 0.4, gisZ],
          ],
          0.3,
          32,
        ),
      );
    }

    // Internal substation tie: GIS-30KV -> TR-30-220 -> AIS-220KV
    const tie = makePathTube(
      [
        [gisX, 1.8, gisZ],
        [plan.trafoCenter[0] + 6, 2.2, plan.trafoCenter[1] + 2],
        [plan.trafoCenter[0], 4.2, plan.trafoCenter[1]],
        [plan.aisCenter[0], aisH * 0.56, plan.aisCenter[1]],
      ],
      0.38,
      24,
    );

    // Overhead HV evacuation flow ribbon following the sagging center catenary from AIS to POI
    const condY = towerH * 0.82 - 2.35;
    const ohlPts: [number, number, number][] = [
      [plan.aisCenter[0], aisH * 0.68 - 1.4, plan.aisCenter[1] - 12],
    ];
    for (let i = 0; i < plan.towerPoints.length; i++) {
      const t = plan.towerPoints[i];
      if (!t) continue;
      ohlPts.push([t[0], condY, t[1]]);
      const next = plan.towerPoints[i + 1];
      if (next) {
        // Mid-span sag point
        ohlPts.push([(t[0] + next[0]) / 2, condY - 7.5, (t[1] + next[1]) / 2]);
      }
    }
    const ohl = makePathTube(ohlPts, 0.44, 72);

    const startZ = plan.aisCenter[1];
    const endZ = plan.poiCenter[1];
    return { pvGeoms: pvTubes, bessGeoms: bessTubes, hvTieGeom: tie, ohlFlowGeom: ohl, lineStartZ: startZ, lineEndZ: endZ };
  }, [layout, plan, towerH, aisH]);

  const pvMat = useMemo(() => createFlowMaterial(voltageLevel.mv30, 14, voltageLevel.dc1500), []);
  const bessMat = useMemo(() => createFlowMaterial(voltageLevel.mv30, 8), []);
  const hvMat = useMemo(() => createFlowMaterial(voltageLevel.hv220, 26), []);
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
      hvMat.dispose();
      waveMat.dispose();
      surgeRingMat.dispose();
    },
    [pvMat, bessMat, hvMat, waveMat, surgeRingMat],
  );

  // Trigger a frame whenever the layer toggles, the comparator side changes or the Chapter 6 event
  // cursor/mode changes.
  useEffect(() => {
    invalidate();
  }, [visible, counterfactual, isEventChapter, eventMode, eventCursorIdx, eventPlaying, invalidate]);

  const phasePvRef = useRef(0.35);
  const phaseBessRef = useRef(0.35);
  const phaseHvRef = useRef(0.35);

  useFrame((_, delta) => {
    if (!visible) return;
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

    const pvFrac = Math.min(1, Math.max(0, pPv / Math.max(1, pvAcRated)));
    const curtFrac = Math.min(1, Math.max(0, pCurt / Math.max(1, pvAcRated * 0.35)));
    const bessFrac = Math.min(1, Math.abs(pBess) / Math.max(1, bessRated));
    const bessDir = pBess >= 0 ? 1 : -1; // +1 discharge (BESS -> GIS); -1 charge (GIS -> BESS)
    const poiFrac = Math.min(1, Math.abs(pPoi) / Math.max(1, poiRated));
    const poiDir = pPoi >= 0 ? 1 : -1;

    if (!reduced) {
      phasePvRef.current = (phasePvRef.current + dt * (0.4 + 1.5 * pvFrac)) % 1000;
      phaseBessRef.current = (phaseBessRef.current + dt * bessDir * (0.4 + 1.8 * bessFrac)) % 1000;
      phaseHvRef.current = (phaseHvRef.current + dt * poiDir * (0.4 + 1.8 * poiFrac)) % 1000;
    }

    const ambient = ambientFromElevation(sampleSignal(run, "solar_elevation_deg", pos));
    for (const mat of [pvMat, bessMat, hvMat]) {
      if (mat.uniforms.uAmbient) mat.uniforms.uAmbient.value = ambient;
    }

    if (pvMat.uniforms.uActivity) pvMat.uniforms.uActivity.value = pvFrac;
    if (pvMat.uniforms.uSecondaryMix) pvMat.uniforms.uSecondaryMix.value = curtFrac;
    if (pvMat.uniforms.uPhase) pvMat.uniforms.uPhase.value = reduced ? 0.35 : phasePvRef.current;

    if (bessMat.uniforms.uActivity) bessMat.uniforms.uActivity.value = Math.min(1, bessFrac + gfmSurgeFrac * 0.35);
    if (bessMat.uniforms.uPhase) bessMat.uniforms.uPhase.value = reduced ? 0.35 : phaseBessRef.current;

    if (hvMat.uniforms.uActivity) hvMat.uniforms.uActivity.value = Math.min(1, poiFrac + gfmSurgeFrac * 0.3);
    if (hvMat.uniforms.uPhase) hvMat.uniforms.uPhase.value = reduced ? 0.35 : phaseHvRef.current;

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
      {pvGeoms.map((g, i) => (
        <mesh key={`pv-flow-${String(i)}`} geometry={g} material={pvMat} renderOrder={2} />
      ))}
      {bessGeoms.map((g, i) => (
        <mesh key={`bess-flow-${String(i)}`} geometry={g} material={bessMat} renderOrder={2} />
      ))}
      <mesh geometry={hvTieGeom} material={bessMat} renderOrder={2} />
      <mesh geometry={ohlFlowGeom} material={hvMat} renderOrder={2} />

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
