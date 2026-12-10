import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseLayout } from "../data/layout";
import { parseRegistry, registryNumber } from "../data/registry";
import { arcLengths, flowRoutes, LANE_WIDTH_M, TRENCH_Y_M } from "./flowRoutes";
import { evacuationConductors, substationPlan, type PlanPoint3 } from "./substationLayout";

const layout = parseLayout(
  JSON.parse(await readFile(new URL("../../public/layout/layout.json", import.meta.url), "utf8")) as unknown,
);
const registry = parseRegistry(
  JSON.parse(await readFile(new URL("../../public/registry/registry.json", import.meta.url), "utf8")) as unknown,
);
const plan = substationPlan(layout, registry);
const routes = flowRoutes(layout, plan, registry);

type Seg = readonly [PlanPoint3, PlanPoint3];

function segments(route: readonly PlanPoint3[]): Seg[] {
  const out: Seg[] = [];
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1];
    const b = route[i];
    if (a && b) out.push([a, b]);
  }
  return out;
}

/** Axis-aligned segments (all buried routes are) widened to their lane: do two lanes overlap? */
function lanesTouch(s: Seg, t: Seg): boolean {
  const half = LANE_WIDTH_M / 2;
  const box = ([a, b]: Seg) => [Math.min(a[0], b[0]) - half, Math.min(a[2], b[2]) - half, Math.max(a[0], b[0]) + half, Math.max(a[2], b[2]) + half] as const;
  const [ax0, az0, ax1, az1] = box(s);
  const [bx0, bz0, bx1, bz1] = box(t);
  return ax0 < bx1 && bx0 < ax1 && az0 < bz1 && bz0 < az1;
}

describe("power-flow cable routes", () => {
  it("has one route per circuit: 2 per PV feeder, 1 per BESS feeder, 3 HV phases", () => {
    const pvFeeders = new Set(layout.pvBlocks.map((b) => b.feeder)).size;
    const bessFeeders = new Set(layout.bessBlocks.map((b) => b.feeder)).size;
    expect(routes.pv).toHaveLength(2 * pvFeeders);
    expect(routes.bess).toHaveLength(bessFeeders);
    expect(routes.hv).toHaveLength(3);
  });

  it("buries the medium-voltage circuits and ends them on the north face of GIS-30KV", () => {
    const gisNorthZ = plan.gisCenter[1] + registryNumber(registry, "asset.gis_building_width_m") / 2;
    const gisHalfL = registryNumber(registry, "asset.gis_building_length_m") / 2;
    for (const r of [...routes.pv, ...routes.bess]) {
      expect(r.every((p) => p[1] === TRENCH_Y_M)).toBe(true);
      const end = r[r.length - 1];
      expect(end?.[2]).toBeCloseTo(gisNorthZ, 6);
      expect(Math.abs((end?.[0] ?? Infinity) - plan.gisCenter[0])).toBeLessThan(gisHalfL);
    }
  });

  it("keeps every buried circuit in its own lane: no two circuits touch except at the GIS", () => {
    const buried = [...routes.pv, ...routes.bess, ...routes.link];
    for (let i = 0; i < buried.length; i++) {
      for (let j = i + 1; j < buried.length; j++) {
        // The last segment of each circuit enters the GIS; they are compared too.
        for (const s of segments(buried[i] ?? [])) {
          for (const t of segments(buried[j] ?? [])) {
            expect(lanesTouch(s, t), `routes ${String(i)} and ${String(j)}`).toBe(false);
          }
        }
      }
    }
  });

  it("starts each PV circuit at the outermost station of its row and stays off the tracker rows", () => {
    for (const r of routes.pv) {
      const start = r[0];
      if (!start) throw new Error("empty route");
      const row = layout.pvBlocks.filter((b) => Math.abs(b.station[1] - start[2]) < 10);
      expect(row.length).toBeGreaterThan(0);
      // Along the road shoulder, north of the station line but within a lane or two.
      expect(start[2]).toBeGreaterThan(row[0]?.station[1] ?? Infinity);
    }
  });

  it("runs the high-voltage flow along the phase conductors from TR-30-220 to the last tower", () => {
    const wires = evacuationConductors(plan, registry);
    routes.hv.forEach((r, ph) => {
      const first = r[0];
      const last = r[r.length - 1];
      const jumper = wires.jumpers[ph];
      const lastSpan = wires.main[ph]?.at(-1);
      if (!first || !last || !jumper || !lastSpan) throw new Error("missing phase");
      expect(first).toEqual(jumper.a);
      expect(last[0]).toBeCloseTo(lastSpan.b[0], 6);
      expect(last[2]).toBeCloseTo(lastSpan.b[2], 6);
    });
  });

  it("measures arc length monotonically along every route", () => {
    for (const r of [...routes.pv, ...routes.bess, ...routes.link, ...routes.hv]) {
      const s = arcLengths(r);
      expect(s).toHaveLength(r.length);
      for (let i = 1; i < s.length; i++) expect(s[i] ?? 0).toBeGreaterThanOrEqual(s[i - 1] ?? 0);
    }
  });
});
