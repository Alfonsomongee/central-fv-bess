import { useLoader } from "@react-three/fiber";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BASE_SCENE_ASSETS, preloadSceneAssets } from "./SiteAndEquipment";

describe("preloadSceneAssets", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("preloads the 9 base GLBs in parallel (substation-ais first) without tracker-pile on mobile, then adds tracker-pile on desktop without duplicating", () => {
    const preloaded: string[] = [];
    const spy = vi.spyOn(useLoader, "preload").mockImplementation((_loader, input) => {
      if (typeof input === "string") preloaded.push(input);
    });

    preloadSceneAssets(false);
    expect(spy).toHaveBeenCalledTimes(BASE_SCENE_ASSETS.length);
    expect(spy.mock.calls[0]?.[0]).toBe(GLTFLoader);
    expect(preloaded[0]).toMatch(/\/assets\/substation-ais\.glb$/);
    expect(preloaded.some((u) => u.endsWith("/tracker-pile.glb"))).toBe(false);
    for (const name of BASE_SCENE_ASSETS) {
      expect(preloaded.some((u) => u.endsWith(`/assets/${name}.glb`))).toBe(true);
    }

    preloaded.length = 0;
    preloadSceneAssets(true);
    expect(preloaded).toHaveLength(1);
    expect(preloaded[0]).toMatch(/\/assets\/tracker-pile\.glb$/);

    preloaded.length = 0;
    preloadSceneAssets(true);
    expect(preloaded).toHaveLength(0);
  });
});
