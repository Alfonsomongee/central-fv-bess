import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { runCycles, usableCycles } from "./cycles";
import { parseRegistry } from "./registry";

const PUBLIC = path.join(import.meta.dirname, "..", "..", "public");
const read = (file: string) => JSON.parse(readFileSync(path.join(PUBLIC, file), "utf8")) as unknown;

const registry = parseRegistry(read("registry/registry.json"));

describe("usableCycles", () => {
  it("gives the figure of the engine on the reference day (A2)", () => {
    const { kpis } = read("runs/2026-05-26.manifest.json") as {
      kpis: { bess_discharged_mwh: number; bess_equivalent_cycles_usable: number };
    };
    expect(usableCycles(kpis.bess_discharged_mwh, registry)).toBeCloseTo(kpis.bess_equivalent_cycles_usable, 4);
  });
});

describe("runCycles (A2)", () => {
  it("reads the figure of the run, and works it out for a run published before it existed", () => {
    const kpis = { bess_discharged_mwh: 324.202, bess_equivalent_cycles: 0.8443 };
    expect(runCycles({ ...kpis, bess_equivalent_cycles_usable: 0.9381 }, registry)).toBe(0.9381);
    expect(runCycles(kpis, registry)).toBeCloseTo(0.9381, 4);
    expect(runCycles({}, registry)).toBeNull();
  });
});
