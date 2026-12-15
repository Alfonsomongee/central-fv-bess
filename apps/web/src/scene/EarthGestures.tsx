/**
 * Google-Earth-style gestures on top of the orbit controls: double-click flies to the point on the
 * ground under the cursor, and the arrow keys pan. Dragging, wheel-to-cursor zoom and tilt are set up
 * on the controls themselves (PlantScene).
 */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { Raycaster, Vector2, Vector3 } from "three";
import { clampPanTarget, type PanLimits } from "./panLimits";
import { groundHit } from "./groundPoint";

const FLY_MS = 650;

interface OrbitLike {
  target: Vector3;
  update: () => void;
  listenToKeyEvents?: (el: HTMLElement) => void;
  stopListenToKeyEvents?: () => void;
}

function isOrbit(c: unknown): c is OrbitLike {
  return typeof c === "object" && c !== null && "target" in c && "update" in c;
}

export function EarthGestures({ limits, cancel }: { limits: PanLimits; cancel: { current: () => void } }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls);
  const invalidate = useThree((s) => s.invalidate);
  const flight = useRef<{ from: Vector3; delta: Vector3; start: number; applied: Vector3 } | null>(null);

  useEffect(() => {
    if (!isOrbit(controls)) return;
    const el = gl.domElement;
    if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "0");
    controls.listenToKeyEvents?.(el);
    const raycaster = new Raycaster();
    const onDouble = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect();
      const ndc = new Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -(((e.clientY - rect.top) / rect.height) * 2 - 1));
      raycaster.setFromCamera(ndc, camera);
      const o = raycaster.ray.origin;
      const d = raycaster.ray.direction;
      const hit = groundHit([o.x, o.y, o.z], [d.x, d.y, d.z]);
      if (!hit) return;
      const [x, y, z] = clampPanTarget(hit, limits);
      cancel.current();
      const from = controls.target.clone();
      flight.current = { from, delta: new Vector3(x, y, z).sub(from), start: performance.now(), applied: new Vector3() };
      invalidate();
    };
    el.addEventListener("dblclick", onDouble);
    return () => {
      el.removeEventListener("dblclick", onDouble);
      controls.stopListenToKeyEvents?.();
    };
  }, [gl, camera, controls, invalidate, limits, cancel]);

  useFrame(() => {
    const f = flight.current;
    if (!f || !isOrbit(controls)) return;
    const k = Math.min(1, (performance.now() - f.start) / FLY_MS);
    const e = 1 - Math.pow(1 - k, 3);
    const want = f.delta.clone().multiplyScalar(e);
    const step = want.clone().sub(f.applied);
    f.applied.copy(want);
    // Move camera and target together: same view, new place.
    camera.position.add(step);
    controls.target.add(step);
    controls.update();
    if (k >= 1) flight.current = null;
    else invalidate();
  });

  return null;
}
