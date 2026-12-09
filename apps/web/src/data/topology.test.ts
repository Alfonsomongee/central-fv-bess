import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { parseTopology, TopologyFormatError } from "./topology";

const raw = JSON.parse(
  await readFile(new URL("../../public/topology/topology.json", import.meta.url), "utf8"),
) as Record<string, unknown>;
const topo = parseTopology(raw);

describe("published topology", () => {
  it("matches the topology_hash and registry_hash of the published run manifest", async () => {
    const manifest = JSON.parse(
      await readFile(new URL("../../public/runs/2026-05-26.manifest.json", import.meta.url), "utf8"),
    ) as { topology_hash: string; registry_hash: string };
    expect(topo.topologyHash).toBe(manifest.topology_hash);
    expect(topo.registryHash).toBe(manifest.registry_hash);
  });

  it("includes POI, main transformer, GIS sections, 4 PV feeders and 4 BESS feeders", () => {
    expect(topo.buses.some((b) => b.id === topo.poiBus)).toBe(true);
    expect(topo.injections.filter((i) => i.kind === "pv")).toHaveLength(4);
    expect(topo.injections.filter((i) => i.kind === "bess")).toHaveLength(4);
    expect(topo.switches.length).toBeGreaterThanOrEqual(12);
    expect(topo.transformers.some((tr) => tr.hasOltc)).toBe(true);
  });

  it("rejects empty buses", () => {
    expect(() => parseTopology({ ...raw, buses: [] })).toThrow(TopologyFormatError);
  });
});
