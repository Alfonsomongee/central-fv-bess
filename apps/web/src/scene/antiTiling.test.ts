import { MeshStandardMaterial, ShaderLib } from "three";
import { describe, expect, it } from "vitest";
import { patchAntiTiling } from "./antiTiling";

describe("patchAntiTiling", () => {
  it("replaces the map lookup of the standard material with two blended samples", () => {
    const shader = { fragmentShader: ShaderLib.standard.fragmentShader };
    patchAntiTiling(shader);
    expect(shader.fragmentShader).not.toContain("#include <map_fragment>");
    expect(shader.fragmentShader).toContain("float vegaNoise(vec2 p)");
    expect(shader.fragmentShader.match(/texture2D\( map,/g)).toHaveLength(2);
  });

  it("leaves an unexpected shader untouched", () => {
    const shader = { fragmentShader: "void main() {}" };
    patchAntiTiling(shader);
    expect(shader.fragmentShader).toBe("void main() {}");
  });

  it("is usable as a material hook", () => {
    const m = new MeshStandardMaterial();
    m.onBeforeCompile = patchAntiTiling;
    expect(typeof m.onBeforeCompile).toBe("function");
  });
});

describe("cloud shadows on the ground", () => {
  it("binds the shared cloud uniform", async () => {
    const { cloudUniform } = await import("./clouds");
    const shader = { fragmentShader: ShaderLib.standard.fragmentShader, uniforms: {} as Record<string, { value: unknown }> };
    patchAntiTiling(shader);
    expect(shader.fragmentShader).toContain("uniform vec4 vegaCloud;");
    expect(shader.uniforms.vegaCloud).toBe(cloudUniform);
  });
});
