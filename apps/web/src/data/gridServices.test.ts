import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { asyncBufferFromFile } from "hyparquet";
import { describe, expect, it } from "vitest";
import { readEventParquet } from "./event";
import {
  assertSameRegistry,
  DIP_ID,
  DIP_WEAK_GRID_ID,
  pairDips,
  parseDip,
  parseVoltageControl,
  pqLimits,
  revenueRange,
} from "./gridServices";
import { parseRegistry } from "./registry";

const pub = new URL("../../public/", import.meta.url);
const json = async (file: string): Promise<unknown> => JSON.parse(await readFile(new URL(file, pub), "utf8"));
const rowsOf = async (id: string) =>
  readEventParquet(await asyncBufferFromFile(fileURLToPath(new URL(`runs/${id}.parquet`, pub))));
const dip = async (id: string) => parseDip(await json(`runs/${id}.manifest.json`), await rowsOf(id));

describe("voltage dip (ADR 0030)", () => {
  it("reads both published grids, from shortly before the fault to the end of the ride-through ramp", async () => {
    const { normal, weak } = pairDips(await dip(DIP_ID), await dip(DIP_WEAK_GRID_ID));

    expect(normal.manifest.scr_ratio).toBeGreaterThan(weak.manifest.scr_ratio);
    expect(normal.t).toEqual(weak.t);
    expect(normal.t[0]).toBeLessThan(0);
    const before = normal.t.findIndex((t) => t >= 0) - 1;
    expect(normal.envelope[before]).toBeNull();
    expect(normal.p[before]).toBeCloseTo(normal.manifest.kpis.p_before_mw, 1);

    // The last point is on the flat stretch: the ramp of the profile is drawn whole.
    const profile = normal.envelope.filter((v) => v !== null);
    expect(profile.at(-1)).toBe(Math.max(...profile));
    expect(normal.t.at(-1)).toBeLessThan(normal.manifest.window_duration_s / 2);
  });

  it("shows the voltage of the fault that the manifest summarises", async () => {
    const run = await dip(DIP_WEAK_GRID_ID);
    const { time_s, clear_s } = run.manifest.fault;
    const during = run.v.filter((_, i) => (run.t[i] ?? -1) > 0.05 && (run.t[i] ?? 1) < clear_s - time_s);
    expect(Math.max(...during)).toBeCloseTo(run.manifest.kpis.v_poi_residual_pu, 2);
    // The trace keeps one step out of two, so its peak can miss the one of the manifest by a hair.
    expect(Math.max(...run.v)).toBeCloseTo(run.manifest.kpis.v_poi_max_after_clear_pu, 2);
  });

  it("does not draw two runs with a different fault or time base together", async () => {
    const normal = await dip(DIP_ID);
    const weak = await dip(DIP_WEAK_GRID_ID);
    expect(() => pairDips(normal, { ...weak, t: weak.t.slice(1) })).toThrow(/time base/);
    const longer = { ...weak.manifest, fault: { ...weak.manifest.fault, clear_s: 1.3 } };
    expect(() => pairDips(normal, { ...weak, manifest: longer })).toThrow(/fault/);
  });

  it("rejects a trace with a hole and a manifest without its figures", async () => {
    const manifest = (await json(`runs/${DIP_ID}.manifest.json`)) as Record<string, unknown>;
    const rows = await rowsOf(DIP_ID);
    expect(() => parseDip(manifest, rows.slice(1))).toThrow(/rows/);
    expect(() => parseDip(manifest, rows.map((r, i) => (i === 600 ? { ...r, v_poi_gfl_pu: null } : r)))).toThrow(
      /v_poi_gfl_pu/,
    );
    expect(() => parseDip({ ...manifest, kpis: {} }, rows)).toThrow(/kpis/);
  });
});

describe("voltage control (ADR 0031)", () => {
  it("reads twelve months that add up to the year in both modalities", async () => {
    const vc = parseVoltageControl(await json("runs/voltage_control.json"));
    for (const modality of ["tr", "fixed"] as const) {
      expect(vc.months[modality]).toHaveLength(12);
      const sum = vc.months[modality].reduce((total, m) => total + m.net_eur, 0);
      expect(Math.abs(sum - vc.totals[modality].net_eur)).toBeLessThan(0.05);
    }
    expect(vc.months.tr.map((m) => m.month)).toEqual(vc.months.fixed.map((m) => m.month));
  });

  it("gives the range of the revenue when the illustrative grid voltage moves", async () => {
    const vc = parseVoltageControl(await json("runs/voltage_control.json"));
    const range = revenueRange(vc, "tr");
    const nets = vc.sensitivity.filter((s) => s.modality === "tr").map((s) => s.net_eur);
    expect(range).toEqual({ offsetPu: 0.005, min: Math.min(...nets), max: Math.max(...nets) });
    expect(range.min).toBeLessThan(vc.totals.tr.net_eur);
    expect(range.max).toBeGreaterThan(vc.totals.tr.net_eur);
  });

  it("pairs the two ends of the reactive range at each active power", async () => {
    const vc = parseVoltageControl(await json("runs/voltage_control.json"));
    const limits = pqLimits(vc);
    expect(limits).toHaveLength(vc.pq_curve.length / 2);
    expect(limits.map((l) => l.p)).toEqual([...limits.map((l) => l.p)].sort((a, b) => a - b));
    for (const { inject, absorb } of limits) {
      expect(inject).toBeGreaterThan(vc.q_obligatory_mvar);
      expect(absorb).toBeLessThan(-vc.q_obligatory_mvar);
    }
  });

  it("rejects a year with missing months or figures", async () => {
    const raw = (await json("runs/voltage_control.json")) as { months: { tr: object[]; fixed: object[] } };
    const short = { ...raw, months: { ...raw.months, fixed: raw.months.fixed.slice(1) } };
    expect(() => parseVoltageControl(short)).toThrow(/months/);
    expect(() => parseVoltageControl({ ...raw, totals: { tr: {}, fixed: {} } })).toThrow(/totals/);
  });
});

it("refuses results computed with another registry", async () => {
  const { registryHash } = parseRegistry(await json("registry/registry.json"));
  const vc = parseVoltageControl(await json("runs/voltage_control.json"));
  expect(assertSameRegistry(vc, registryHash)).toBe(vc);
  expect(() => assertSameRegistry(vc, "another")).toThrow(/registry/);
});
