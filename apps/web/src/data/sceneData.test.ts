import { readFile } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import { useSceneData } from "./sceneData";

const pub = new URL("../../public/", import.meta.url);

describe("useSceneData staged loading (A-14)", () => {
  it("loadRegistryOnly downloads only registry.json and load() reuses it without re-fetching", async () => {
    const [regText, layoutText, equipText] = await Promise.all([
      readFile(new URL("registry/registry.json", pub), "utf8"),
      readFile(new URL("layout/layout.json", pub), "utf8"),
      readFile(new URL("equipment/equipment.json", pub), "utf8"),
    ]);

    useSceneData.setState({
      status: "idle",
      registryStatus: "idle",
      layout: null,
      registry: null,
      equipment: null,
      error: null,
    });

    const requested: string[] = [];
    const fetchMock = vi.fn((input: unknown) => {
      const url = typeof input === "string" ? input : input instanceof Request ? input.url : "";
      requested.push(url);
      if (url.endsWith("registry/registry.json")) {
        return Promise.resolve(new Response(regText, { status: 200 }));
      }
      if (url.endsWith("layout/layout.json")) {
        return Promise.resolve(new Response(layoutText, { status: 200 }));
      }
      if (url.endsWith("equipment/equipment.json")) {
        return Promise.resolve(new Response(equipText, { status: 200 }));
      }
      return Promise.resolve(new Response(null, { status: 404 }));
    });
    vi.stubGlobal("fetch", fetchMock);
    try {
      await useSceneData.getState().loadRegistryOnly();
      expect(useSceneData.getState().registryStatus).toBe("ready");
      expect(useSceneData.getState().status).toBe("idle");
      expect(requested.some((u) => u.endsWith("registry/registry.json"))).toBe(true);
      expect(requested.some((u) => u.endsWith("layout/layout.json"))).toBe(false);
      expect(requested.some((u) => u.endsWith("equipment/equipment.json"))).toBe(false);

      requested.length = 0;
      await useSceneData.getState().load();
      expect(useSceneData.getState().status).toBe("ready");
      expect(requested.some((u) => u.endsWith("registry/registry.json"))).toBe(false);
      expect(requested.some((u) => u.endsWith("layout/layout.json"))).toBe(true);
      expect(requested.some((u) => u.endsWith("equipment/equipment.json"))).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
