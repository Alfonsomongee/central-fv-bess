import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseRegistry } from "../data/registry";
import { CUTAWAY_LABELS, cutawayLabelsSourced } from "./cutawayLabels";

async function registry() {
  return parseRegistry(JSON.parse(await readFile(new URL("../../public/registry/registry.json", import.meta.url), "utf8")) as unknown);
}

describe("cutaway labels (T23)", () => {
  it("names the four parts the interior shows", () => {
    expect(CUTAWAY_LABELS.map((l) => l.id)).toEqual(["cells", "power-conversion", "cooling", "fire-protection"]);
  });

  it("every label that has a key points at a parameter of the published registry that states a source", async () => {
    const reg = await registry();
    for (const label of CUTAWAY_LABELS.filter((l) => l.registryKey !== null)) {
      const p = reg.parameters[label.registryKey as string];
      expect(p, label.id).toBeDefined();
      expect(p?.source.trim().length, label.id).toBeGreaterThan(0);
    }
  });

  it("hides the interior while the fire protection has no sourced parameter", async () => {
    expect(cutawayLabelsSourced(await registry())).toBe(false);
  });

  it("offers it once all four have one", async () => {
    const reg = await registry();
    const labels = CUTAWAY_LABELS.map((l) => (l.registryKey === null ? { ...l, registryKey: "bess.container_energy_mwh" } : l));
    expect(cutawayLabelsSourced(reg, labels)).toBe(true);
  });

  it("does not count a parameter whose source says «Sin fuente»", async () => {
    const reg = await registry();
    const unsourced = Object.entries(reg.parameters).find(([, p]) => /^sin fuente/i.test(p.source.trim()));
    expect(unsourced).toBeDefined();
    const labels = CUTAWAY_LABELS.map((l) => ({ ...l, registryKey: unsourced?.[0] ?? null }));
    expect(cutawayLabelsSourced(reg, labels)).toBe(false);
  });
});
