/**
 * Bi-scale anti-tiling for the ground (DESIGN §6). The soil tile repeats 90x90 across the
 * site; seen from the story cameras that repetition reads as a regular mottle. The patch
 * samples the map a second time, rotated and at a coarser scale, blends both with a
 * low-frequency value noise and adds a gentle broad tone variation. Cost: one extra texture
 * fetch and two noise evaluations per ground fragment.
 */
import type { WebGLProgramParametersWithUniforms } from "three";
import { cloudUniform } from "./clouds";

/** Cache key so three.js compiles the patched program once and never shares it. */
export const ANTI_TILING_CACHE_KEY = "vega-ground-anti-tiling-v2";

const NOISE_GLSL = /* glsl */ `
uniform vec4 vegaCloud; // clouds.ts: drift xy, cover, shadow strength
float vegaHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 19.19);
  return fract(p.x * p.y);
}
float vegaNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(vegaHash(i), vegaHash(i + vec2(1.0, 0.0)), u.x),
             mix(vegaHash(i + vec2(0.0, 1.0)), vegaHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
`;

// vMapUv runs 0..repeat across the ground, so one unit is one tile.
const MAP_GLSL = /* glsl */ `
#ifdef USE_MAP
  vec4 tileA = texture2D( map, vMapUv );
  vec2 uvB = mat2( 0.8, -0.6, 0.6, 0.8 ) * vMapUv * 0.43 + vec2( 0.31, 0.17 );
  vec4 tileB = texture2D( map, uvB );
  float blendN = vegaNoise( vMapUv * 0.21 ) * 0.65 + vegaNoise( vMapUv * 0.73 ) * 0.35;
  vec4 sampledDiffuseColor = mix( tileA, tileB, smoothstep( 0.32, 0.68, blendN ) );
  float broad = vegaNoise( vMapUv * 0.045 + vec2( 7.3, 2.9 ) );
  sampledDiffuseColor.rgb *= mix( 0.9, 1.07, broad );
  diffuseColor *= sampledDiffuseColor;
  // Drifting cloud shadows (ADR 0017): zero on a clear day, patchy under broken cloud.
  float cloudN = vegaNoise( vMapUv * 0.085 + vegaCloud.xy ) * 0.62 + vegaNoise( vMapUv * 0.21 + vegaCloud.xy * 1.3 ) * 0.38;
  float cloudEdge = 1.0 - vegaCloud.z * 0.8;
  float cloudShade = smoothstep( cloudEdge - 0.06, cloudEdge + 0.1, cloudN );
  diffuseColor.rgb *= 1.0 - 0.42 * vegaCloud.w * cloudShade;
#endif
`;

/** Injects the anti-tiling map lookup into a MeshStandardMaterial program. */
export function patchAntiTiling(
  shader: Pick<WebGLProgramParametersWithUniforms, "fragmentShader"> & Partial<Pick<WebGLProgramParametersWithUniforms, "uniforms">>,
): void {
  const { fragmentShader } = shader;
  if (!fragmentShader.includes("#include <map_fragment>") || !fragmentShader.includes("#include <common>")) {
    return;
  }
  shader.fragmentShader = fragmentShader
    .replace("#include <common>", `#include <common>\n${NOISE_GLSL}`)
    .replace("#include <map_fragment>", MAP_GLSL);
  if (shader.uniforms) shader.uniforms.vegaCloud = cloudUniform;
}
