/**
 * Interactive animated 3D cutaway of a selected 20 ft BESS enclosure (PRODUCT §3.3, ADR 0003 & ADR 0012).
 * Lifts and fades the outer steel shell smoothly over 0.85 s to reveal the 8 modular LFP battery
 * racks, overhead liquid-cooling manifolds, central PCS copper busbars and fire-suppression
 * cylinders driven by the live run's SoC, active power and cell temperature.
 */
import { useFrame, useThree } from "@react-three/fiber";
import { sceneMaterial, voltageLevel } from "@vega/ui-tokens";
import { useEffect, useMemo, useRef } from "react";
import { Color, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from "three";
import type { BessBlock } from "../data/layout";
import { registryNumber, type Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { getPlayhead, sampleSignal } from "../data/store";
import { easeOut } from "../story/playback";
import { prefersReducedMotion } from "../story/storyStore";
import { toScene } from "./frame";
import { useAssetParts } from "./SiteAndEquipment";

const OPEN_DURATION_MS = 850;
const SHELL_LIFT_M = 3.2;

export function BessCutaway({
  block,
  registry,
  run,
}: {
  block: BessBlock;
  registry: Registry;
  run: RunData;
}) {
  const invalidate = useThree((st) => st.invalidate);
  const interiorParts = useAssetParts("bess-cutaway");
  const shellParts = useAssetParts("bess-container");

  const cLen = registryNumber(registry, "bess.container_length_m");
  const cH = registryNumber(registry, "bess.container_height_m");
  const tNom = registryNumber(registry, "bess.cell_temp_nominal_c");
  const tAlarm = registryNumber(registry, "bess.cell_temp_alarm_c");

  // Match the exact container targeted by `cutawayCameraPose` (southernmost, westernmost).
  const [sx, sz] = useMemo(() => {
    const sorted = [...block.containers].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    const r = sorted[0] ?? block.rect;
    return toScene((r[0] + r[2]) / 2, (r[1] + r[3]) / 2);
  }, [block]);

  // Cloned transparent shell materials so we can fade the lifting outer enclosure smoothly.
  const shellMeshes = useMemo(
    () =>
      shellParts.map((p) => {
        const mat = p.material.clone();
        mat.transparent = true;
        mat.opacity = 1;
        mat.depthWrite = false;
        return { geometry: p.geometry, material: mat };
      }),
    [shellParts],
  );

  const rackLedMat = useMemo(() => new MeshBasicMaterial({ color: new Color(voltageLevel.control) }), []);
  const coolantGlowMat = useMemo(
    () =>
      new MeshStandardMaterial({
        color: new Color(sceneMaterial.coolant),
        emissive: new Color(voltageLevel.control),
        emissiveIntensity: 0.2,
        roughness: 0.35,
        metalness: 0.3,
      }),
    [],
  );

  useEffect(
    () => () => {
      for (const s of shellMeshes) s.material.dispose();
      rackLedMat.dispose();
      coolantGlowMat.dispose();
    },
    [shellMeshes, rackLedMat, coolantGlowMat],
  );

  const shellGroupRef = useRef<Group>(null);
  const socBarsRef = useRef<(Mesh | null)[]>([]);
  const startRef = useRef<number>(performance.now());
  const openDoneRef = useRef<boolean>(false);

  useEffect(() => {
    startRef.current = performance.now();
    openDoneRef.current = false;
    invalidate();
  }, [block.id, invalidate]);

  const rackXs = useMemo(
    () => [-cLen * 0.4, -cLen * 0.3, -cLen * 0.2, -cLen * 0.1, cLen * 0.1, cLen * 0.2, cLen * 0.3, cLen * 0.4],
    [cLen],
  );
  const maxBarH = cH - 0.62;

  useFrame(() => {
    const reduced = prefersReducedMotion();
    const t = reduced ? 1 : easeOut((performance.now() - startRef.current) / OPEN_DURATION_MS);

    if (shellGroupRef.current) {
      shellGroupRef.current.position.y = t * SHELL_LIFT_M;
    }
    const opacity = 1 - t * 0.86;
    for (const s of shellMeshes) {
      s.material.opacity = opacity;
    }
    if (t < 1) {
      invalidate();
    } else if (!openDoneRef.current) {
      openDoneRef.current = true;
    }

    // Live run state: SoC fills the 8 LFP rack bars; thermal rise modulates cooling manifold accent
    const pos = getPlayhead();
    const socFrac = Math.min(1, Math.max(0.05, sampleSignal(run, "soc_pct", pos) / 100));
    const tempC = sampleSignal(run, "bess_temp_cell_c", pos);
    const pBess = Math.abs(sampleSignal(run, "p_bess_mw", pos));
    const heatFrac = Math.min(1, Math.max(0, (tempC - tNom) / Math.max(1, tAlarm - tNom)));

    for (const bar of socBarsRef.current) {
      if (!bar) continue;
      const h = maxBarH * socFrac;
      bar.scale.set(1, h, 1);
      bar.position.y = 0.24 + h / 2;
    }

    coolantGlowMat.emissiveIntensity = 0.15 + Math.min(0.65, pBess / 140) + heatFrac * 0.25;
  });

  return (
    <group position={[sx, 0.08, sz]}>
      {/* Internal LFP racks, liquid cooling manifolds, PCS copper busbars & fire cylinders */}
      {interiorParts.map((p, i) => (
        <mesh key={`int-${String(i)}`} geometry={p.geometry} material={p.material} castShadow receiveShadow />
      ))}

      {/* 8 vertical live SoC level indicators on the front face of each LFP rack */}
      {rackXs.map((rx, i) => (
        <mesh
          key={`soc-${String(i)}`}
          ref={(el) => {
            socBarsRef.current[i] = el;
          }}
          position={[rx + 0.22, 0.8, -0.28]}
          material={rackLedMat}
        >
          <boxGeometry args={[0.045, 1, 0.035]} />
        </mesh>
      ))}

      {/* Live overhead liquid-cooling activity bar along the top manifold */}
      <mesh position={[0, cH - 0.24, 0.72]} rotation={[0, 0, Math.PI / 2]} material={coolantGlowMat}>
        <cylinderGeometry args={[0.06, 0.06, cLen * 0.86, 10]} />
      </mesh>

      {/* Lifting, fading outer container shell */}
      <group ref={shellGroupRef}>
        {shellMeshes.map((s, i) => (
          <mesh key={`shell-${String(i)}`} geometry={s.geometry} material={s.material} />
        ))}
      </group>
    </group>
  );
}
