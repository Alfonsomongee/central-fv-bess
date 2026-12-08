/**
 * Inputs of the generators: the published registry and layout, both written by the engine
 * (`vega registry export`, `vega layout export`). Every dimension comes from there (ADR 0003).
 */
import { readFile } from "node:fs/promises";

export const REPO_ROOT = new URL("../../", import.meta.url);

interface RegistryParameter {
  readonly value: number | string | boolean;
  readonly unit: string;
  readonly kind: string;
}

export interface Inputs {
  readonly registryHash: string;
  readonly num: (key: string) => number;
  /** Tracker length derived by vega.pv.layout (layout.json). */
  readonly trackerLengthM: number;
}

export async function loadInputs(): Promise<Inputs> {
  const registry = JSON.parse(
    await readFile(new URL("apps/web/public/registry/registry.json", REPO_ROOT), "utf8"),
  ) as { registry_hash: string; parameters: Record<string, RegistryParameter> };
  const layout = JSON.parse(
    await readFile(new URL("apps/web/public/layout/layout.json", REPO_ROOT), "utf8"),
  ) as { registry_hash: string; pv_blocks: { tracker_length_m: number }[] };
  if (layout.registry_hash !== registry.registry_hash) {
    throw new Error("layout.json and registry.json come from different registries: re-export both");
  }
  const first = layout.pv_blocks[0];
  if (!first) throw new Error("layout.json has no PV blocks");
  return {
    registryHash: registry.registry_hash,
    trackerLengthM: first.tracker_length_m,
    num: (key) => {
      const v = registry.parameters[key]?.value;
      if (typeof v !== "number") throw new Error(`registry ${key} is not a number`);
      return v;
    },
  };
}
