/**
 * The yards seen from above, painted once from the layout: what stands on the gravel darkens it at its foot,
 * the machines rest on concrete, the trenches have lids, and lorries have left their tracks.
 */
import { CanvasTexture, LinearMipmapLinearFilter } from "three/webgpu";
import type { FieldLayout, Point, Rect } from "../../data/layout";
import type { Registry } from "../../data/registry";
import { flowRoutes, LANE_WIDTH_M } from "../../scene/flowRoutes";
import { substationPlan } from "../../scene/substationLayout";
import { YARD } from "../look";

export interface YardMap {
  /** R: how much each point is closed in by what stands on it · G: concrete · B: wear of the wheels. */
  readonly map: CanvasTexture;
  /** Plan metres that it covers: east and north. */
  readonly area: Rect;
}

const grow = (r: Rect, by: number): Rect => [r[0] - by, r[1] - by, r[2] + by, r[3] + by];

export function yardArea(layout: FieldLayout): Rect {
  const all = [layout.substation, ...layout.bessBlocks.map((b) => b.rect)];
  return grow([Math.min(...all.map((r) => r[0])), Math.min(...all.map((r) => r[1])), Math.max(...all.map((r) => r[2])), Math.max(...all.map((r) => r[3]))], YARD.marginM);
}

export function paintYard(layout: FieldLayout, registry: Registry): YardMap {
  const area = yardArea(layout);
  const width = 2048;
  const scale = width / (area[2] - area[0]);
  const height = Math.round((area[3] - area[1]) * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D canvas");
  const X = (e: number): number => (e - area[0]) * scale;
  const Y = (n: number): number => height - (n - area[1]) * scale;
  const fill = (r: Rect, style: string): void => {
    ctx.fillStyle = style;
    ctx.fillRect(X(r[0]), Y(r[3]), (r[2] - r[0]) * scale, (r[3] - r[1]) * scale);
  };
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = "lighter";

  const plan = substationPlan(layout, registry);
  const boxes = layout.bessBlocks.flatMap((b) => b.containers);
  const skids = layout.bessBlocks.map((b): Rect => [b.skid[0] - 1.7, b.skid[1] - 1.1, b.skid[0] + 1.7, b.skid[1] + 1.1]);

  // Wheels: lorries go round each aisle, always along the same two lines.
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const drive = (points: readonly Point[], alpha: number): void => {
    for (const side of [-0.95, 0.95]) {
      ctx.strokeStyle = `rgba(0,0,255,${String(alpha)})`;
      ctx.lineWidth = 0.42 * scale;
      ctx.beginPath();
      points.forEach(([e, n], i) => {
        const [pe, pn] = points[Math.max(0, i - 1)] ?? [e, n];
        const [qe, qn] = points[Math.min(points.length - 1, i + 1)] ?? [e, n];
        const l = Math.hypot(qe - pe, qn - pn) || 1;
        const at = [X(e - ((qn - pn) / l) * side), Y(n + ((qe - pe) / l) * side)] as const;
        if (i === 0) ctx.moveTo(...at);
        else ctx.lineTo(...at);
      });
      ctx.stroke();
    }
  };
  const easts = [...new Set(layout.bessBlocks.map((b) => b.rect[0]))].sort((a, b) => a - b);
  const norths = [...new Set(layout.bessBlocks.map((b) => b.rect[1]))].sort((a, b) => a - b);
  const s = layout.substation;
  const west = Math.min(...easts) - 3;
  for (const n of norths) for (const wander of [0, 0.7]) drive([[west, n - 5 + wander], [s[0] - 1, n - 4.6 - wander], [s[0] + 12, n - 4.4 + wander]], 0.34);
  for (const e of easts.slice(1)) drive([[e - 5, s[1] + 4], [e - 4.6, s[3] - 3]], 0.26);
  const gate = 17;
  drive([[gate, area[1]], [gate, s[1] + 5], [gate + 4, s[1] + 26], [gate + 1, plan.trafoCenter[1] + 2], [s[0] + 24, plan.trafoCenter[1] + 6], [s[0] + 4, plan.trafoCenter[1] - 2]], 0.5);
  drive([[gate, s[1] + 5], [gate + 18, s[1] + 12], [gate + 30, s[3] - 30], [gate + 28, s[3] - 4]], 0.32);

  // Concrete under the machines and over the trenches, with its joints.
  const slab = "#00ff00";
  for (const r of boxes) fill(grow(r, 0.55), slab);
  for (const r of skids) fill(grow(r, 0.7), slab);
  fill(grow(plan.trafoRect, 1.8), slab);
  fill(grow(plan.gisRect, 1.4), slab);
  fill(grow(plan.meteoRect, 0.5), slab);
  const routes = flowRoutes(layout, plan, registry);
  ctx.lineCap = "butt";
  ctx.lineJoin = "miter";
  for (const route of [...routes.bess, ...routes.link, ...routes.pv]) {
    ctx.beginPath();
    route.forEach(([e, , n], i) => {
      if (i === 0) ctx.moveTo(X(e), Y(n));
      else ctx.lineTo(X(e), Y(n));
    });
    ctx.globalCompositeOperation = "lighten";
    ctx.strokeStyle = "#00d800";
    ctx.lineWidth = LANE_WIDTH_M * 0.9 * scale;
    ctx.stroke();
    ctx.globalCompositeOperation = "multiply";
    ctx.strokeStyle = "#ff60ff";
    ctx.setLineDash([1, YARD.lidM * scale - 1]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Shade at the foot: a wide soft one for the bulk and a narrow one for the crack underneath.
  ctx.globalCompositeOperation = "lighter";
  const foot = (r: Rect, reachM: number, alpha: number): void => {
    ctx.save();
    ctx.shadowColor = `rgba(255,0,0,${String(alpha)})`;
    ctx.shadowBlur = reachM * scale * 1.6;
    // Only the shadow falls on the picture: what throws it stays out of the canvas.
    ctx.shadowOffsetX = width * 2;
    ctx.fillStyle = "#000";
    ctx.fillRect(X(r[0]) - width * 2, Y(r[3]), (r[2] - r[0]) * scale, (r[3] - r[1]) * scale);
    ctx.restore();
  };
  for (const [list, reach] of [[boxes, 1.7], [skids, 1.2], [[plan.trafoRect], 2.6], [[plan.gisRect], 2.8]] as const) {
    for (const r of list) {
      foot(r, reach, 0.62);
      foot(r, reach * 0.22, 0.5);
    }
  }
  const map = new CanvasTexture(canvas);
  map.minFilter = LinearMipmapLinearFilter;
  map.anisotropy = 8;
  return { map, area };
}
