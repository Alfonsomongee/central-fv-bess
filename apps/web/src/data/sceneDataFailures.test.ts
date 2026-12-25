import { beforeEach, describe, expect, it, vi } from "vitest";

const files = vi.hoisted(() => ({ layout: vi.fn(), registry: vi.fn(), equipment: vi.fn() }));
vi.mock("./layout", () => ({ loadLayout: files.layout }));
vi.mock("./registry", () => ({ loadRegistry: files.registry }));
vi.mock("./equipment", () => ({ loadEquipment: files.equipment }));

const { useSceneData } = await import("./sceneData");
const at = (registryHash: string) => ({ registryHash });

describe("data of the scene", () => {
  beforeEach(() => {
    useSceneData.setState(useSceneData.getInitialState(), true);
    files.layout.mockResolvedValue(at("a"));
    files.registry.mockResolvedValue(at("a"));
    files.equipment.mockResolvedValue(at("a"));
  });

  it("is ready when the three files agree", async () => {
    await useSceneData.getState().load();
    expect(useSceneData.getState()).toMatchObject({ status: "ready", registryStatus: "ready", layout: at("a") });
  });

  it("keeps the registry when the plan of the plant fails, and reads it again on request", async () => {
    files.layout.mockRejectedValueOnce(new Error("offline"));
    await useSceneData.getState().load();
    expect(useSceneData.getState()).toMatchObject({ status: "error", registryStatus: "ready", registry: at("a"), layout: null });
    await useSceneData.getState().load();
    expect(useSceneData.getState().status).toBe("ready");
  });

  it("says that the registry failed when it did", async () => {
    files.registry.mockRejectedValueOnce(new Error("offline"));
    await useSceneData.getState().load();
    expect(useSceneData.getState()).toMatchObject({ status: "error", registryStatus: "error", registry: null });
  });

  it("does not draw a plan from another registry", async () => {
    files.layout.mockResolvedValueOnce(at("b"));
    await useSceneData.getState().load();
    expect(useSceneData.getState()).toMatchObject({ status: "error", layout: null });
  });
});
