/**
 * Deterministic procedural PBR textures and sky PMREM environment generator (ADR 0012).
 * Zero external image fetches, zero randomness (fixed PRNG seed for visual-test determinism),
 * and full mipmaps + anisotropy to eliminate distant solar-panel moiré.
 */
import { sceneSoil } from "@vega/ui-tokens";
import {
  CanvasTexture,
  ClampToEdgeWrapping,
  EquirectangularReflectionMapping,
  LinearMipmapLinearFilter,
  PMREMGenerator,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from "three";

/** Fast deterministic PRNG (Mulberry32) so procedural textures render identically across runs. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  return ctx ? [canvas, ctx] : null;
}

function configureRepeat(
  tex: CanvasTexture,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  maxAniso: number,
  anisoCap: number,
): CanvasTexture {
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.minFilter = LinearMipmapLinearFilter;
  tex.anisotropy = Math.min(anisoCap, maxAniso);
  if (isColor) tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export interface GroundTextureSet {
  readonly soilMap: CanvasTexture;
  readonly soilBump: CanvasTexture;
  readonly gravelMap: CanvasTexture;
  readonly gravelBump: CanvasTexture;
  readonly padAlphaMap: CanvasTexture;
  readonly solarCellMap: CanvasTexture;
  readonly dispose: () => void;
}

/**
 * Generates deterministic Extremadura dry-grassland soil, compacted gravel, and monocrystalline
 * TOPCon solar-cell grid textures sized for the scene's metric UVs.
 */
export function createSceneTextures(maxAniso: number, quality: "high" | "low" = "high"): GroundTextureSet | null {
  const high = quality === "high";
  const size = high ? 512 : 256;
  const scale = size / 512;
  const padSize = high ? 256 : 128;
  const tuftCount = high ? 220 : 80;
  const soilGrainCount = high ? 4500 : 1125;
  const gravelGrainCount = high ? 6500 : 1625;
  const anisoCap = high ? 8 : 2;

  const soilPair = makeCanvas(size);
  const soilBumpPair = makeCanvas(size);
  const gravelPair = makeCanvas(size);
  const gravelBumpPair = makeCanvas(size);
  const padAlphaPair = makeCanvas(padSize);
  const cellPair = makeCanvas(size);
  if (!soilPair || !soilBumpPair || !gravelPair || !gravelBumpPair || !padAlphaPair || !cellPair) return null;

  // 1. Extremadura dry spring grassland / ochre soil. Only fine and mid-scale grain lives in the
  // tile: broad patches repeat visibly at 90x90, so large-scale variation comes from the
  // anti-tiling shader (antiTiling.ts) instead.
  {
    const [, ctx] = soilPair;
    const [, bCtx] = soilBumpPair;
    const rand = mulberry32(20260526);
    ctx.fillStyle = sceneSoil.base;
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);

    // Small, low-contrast tufts and bare spots (wrapped across tile seams; off-canvas wraps skipped)
    const tones = [sceneSoil.dark, sceneSoil.light, sceneSoil.olive];
    for (let i = 0; i < tuftCount; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = (4 + rand() * 16) * scale;
      const tone = tones[Math.floor(rand() * tones.length)] ?? sceneSoil.base;
      const alpha = 0.06 + rand() * 0.08;
      for (const ox of [-size, 0, size]) {
        const cx = x + ox;
        if (cx + r < 0 || cx - r > size) continue;
        for (const oy of [-size, 0, size]) {
          const cy = y + oy;
          if (cy + r < 0 || cy - r > size) continue;
          const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
          g.addColorStop(0, tone);
          g.addColorStop(1, "rgba(135,123,98,0)");
          ctx.globalAlpha = alpha;
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;

    // Fine pebble & dry-grass micro-grain
    for (let i = 0; i < soilGrainCount; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const s = (1 + rand() * 2.5) * scale;
      const v = Math.floor(95 + rand() * 65);
      ctx.fillStyle = `rgba(${String(v + 24)},${String(v + 16)},${String(v - 6)},0.22)`;
      ctx.fillRect(x, y, s, s);
      const bv = Math.floor(90 + rand() * 80);
      bCtx.fillStyle = `rgb(${String(bv)},${String(bv)},${String(bv)})`;
      bCtx.fillRect(x, y, s, s);
    }
  }

  // 2. Compacted Extremadura granite substation & road gravel (warm tone integrated with ochre soil)
  {
    const [, ctx] = gravelPair;
    const [, bCtx] = gravelBumpPair;
    const rand = mulberry32(30220150);
    ctx.fillStyle = "#8F8778";
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < gravelGrainCount; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const w = (1.5 + rand() * 3.5) * scale;
      const h = (1.2 + rand() * 3.0) * scale;
      const lum = Math.floor(114 + rand() * 54);
      ctx.fillStyle = `rgb(${String(lum + 7)},${String(lum + 2)},${String(lum - 7)})`;
      ctx.fillRect(x, y, w, h);
      const b = Math.floor(70 + rand() * 120);
      bCtx.fillStyle = `rgb(${String(b)},${String(b)},${String(b)})`;
      bCtx.fillRect(x, y, w, h);
    }
  }

  // 2b. Soft organic feathered perimeter mask so gravel pads grade naturally into surrounding soil
  {
    const [, ctx] = padAlphaPair;
    const rand = mulberry32(990142);
    const img = ctx.createImageData(padSize, padSize);
    const edge = 0.055;
    for (let y = 0; y < padSize; y++) {
      const v = y / (padSize - 1);
      const dy = Math.min(v, 1 - v);
      for (let x = 0; x < padSize; x++) {
        const u = x / (padSize - 1);
        const dx = Math.min(u, 1 - u);
        const d = Math.min(dx, dy);
        let a = 1;
        if (d < edge) {
          const t = d / edge;
          const jitter = (rand() - 0.5) * 0.22;
          const s = Math.min(1, Math.max(0, t + jitter));
          a = s * s * (3 - 2 * s);
        }
        const val = Math.round(a * 255);
        const o = (y * padSize + x) * 4;
        img.data[o] = val;
        img.data[o + 1] = val;
        img.data[o + 2] = val;
        img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  // 3. Monocrystalline TOPCon bifacial solar module grid (1 tile = 1 module width 1.30 m × 2.38 m)
  // Includes the crisp aluminium module-to-module seam so a low-poly 1-slab tracker renders every
  // module border and cell row at locked 60 fps with zero aliasing.
  {
    const [, ctx] = cellPair;
    ctx.fillStyle = "#1B2636";
    ctx.fillRect(0, 0, size, size);

    const cols = 6;
    const rows = 12;
    const cw = size / cols;
    const ch = size / rows;
    const inset = 2 * scale;
    const busbarW = Math.max(1, scale);

    const rand = mulberry32(660245);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const delta = Math.floor((rand() - 0.5) * 10);
        ctx.fillStyle = `rgb(${String(26 + delta)},${String(39 + delta)},${String(58 + delta)})`;
        ctx.fillRect(c * cw + inset, r * ch + inset, cw - inset * 2, ch - inset * 2);
        ctx.fillStyle = "rgba(182,196,214,0.16)";
        for (let b = 1; b <= 3; b++) {
          const bx = c * cw + (b * cw) / 4;
          ctx.fillRect(bx, r * ch + inset, busbarW, ch - inset * 2);
        }
      }
    }
    ctx.strokeStyle = "rgba(176,188,200,0.34)";
    ctx.lineWidth = Math.max(1, 2 * scale);
    for (let c = 0; c <= cols; c++) {
      ctx.beginPath();
      ctx.moveTo(c * cw, 0);
      ctx.lineTo(c * cw, size);
      ctx.stroke();
    }
    for (let r = 0; r <= rows; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * ch);
      ctx.lineTo(size, r * ch);
      ctx.stroke();
    }
    // Crisp aluminium module frame perimeter + dark gap seam along V (tracker length axis)
    const frameH = 10 * scale;
    const frameW = 8 * scale;
    const gapH = 3 * scale;
    ctx.fillStyle = "#9EA5AC";
    ctx.fillRect(0, 0, size, frameH);
    ctx.fillRect(0, size - frameH, size, frameH);
    ctx.fillRect(0, 0, frameW, size);
    ctx.fillRect(size - frameW, 0, frameW, size);
    ctx.fillStyle = "#10141A";
    ctx.fillRect(0, 0, size, gapH);
    ctx.fillRect(0, size - gapH, size, gapH);
  }

  const soilMap = configureRepeat(new CanvasTexture(soilPair[0]), 90, 90, true, maxAniso, anisoCap);
  const soilBump = configureRepeat(new CanvasTexture(soilBumpPair[0]), 90, 90, false, maxAniso, anisoCap);
  const gravelMap = configureRepeat(new CanvasTexture(gravelPair[0]), 18, 18, true, maxAniso, anisoCap);
  const gravelBump = configureRepeat(new CanvasTexture(gravelBumpPair[0]), 18, 18, false, maxAniso, anisoCap);
  const padAlphaMap = new CanvasTexture(padAlphaPair[0]);
  padAlphaMap.wrapS = ClampToEdgeWrapping;
  padAlphaMap.wrapT = ClampToEdgeWrapping;
  padAlphaMap.needsUpdate = true;
  // Metric UVs: u spans module_length_m (~2.38 m), v spans module_width_m (~1.30 m).
  const solarCellMap = configureRepeat(new CanvasTexture(cellPair[0]), 1 / 2.38, 1 / 1.3, true, maxAniso, anisoCap);

  return {
    soilMap,
    soilBump,
    gravelMap,
    gravelBump,
    padAlphaMap,
    solarCellMap,
    dispose: () => {
      soilMap.dispose();
      soilBump.dispose();
      gravelMap.dispose();
      gravelBump.dispose();
      padAlphaMap.dispose();
      solarCellMap.dispose();
    },
  };
}

/**
 * Synthesizes a physical equirectangular sky reflection map (PMREM) for the current solar
 * elevation so solar glass and galvanised steel pick up realistic horizon/zenith reflections.
 */
export function buildSkyEnvironment(
  pmrem: PMREMGenerator,
  elDeg: number,
  azDeg: number,
  quality: "high" | "low" = "high",
): Texture | null {
  if (typeof document === "undefined") return null;
  const w = quality === "high" ? 256 : 128;
  const h = quality === "high" ? 128 : 64;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const day = Math.min(1, Math.max(0, elDeg / 25));
  const twilight = Math.min(1, Math.max(0, (elDeg + 12) / 14)) * (1 - day * 0.7);

  // Vertical sky + ground gradient matching the GLSL atmospheric SkyDome
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  if (elDeg <= -10) {
    grad.addColorStop(0.0, "#0E1624");
    grad.addColorStop(0.46, "#1E2A3B");
    grad.addColorStop(0.52, "#242B35");
    grad.addColorStop(1.0, "#1D1B18");
  } else if (elDeg < 14) {
    const zR = Math.round(24 + 54 * day + 20 * twilight);
    const zG = Math.round(42 + 86 * day + 20 * twilight);
    const zB = Math.round(70 + 106 * day + 26 * twilight);
    const hR = Math.round(115 + 115 * twilight + 72 * day);
    const hG = Math.round(108 + 70 * twilight + 94 * day);
    const hB = Math.round(116 + 22 * twilight + 106 * day);
    grad.addColorStop(0.0, `rgb(${String(zR)},${String(zG)},${String(zB)})`);
    grad.addColorStop(0.45, `rgb(${String(Math.min(255, hR))},${String(Math.min(255, hG))},${String(Math.min(255, hB))})`);
    grad.addColorStop(0.52, "#7C725D");
    grad.addColorStop(1.0, "#4B4437");
  } else {
    grad.addColorStop(0.0, "#3D6A9E");
    grad.addColorStop(0.36, "#88ACC9");
    grad.addColorStop(0.49, "#C8D1D6");
    grad.addColorStop(0.53, "#877B62");
    grad.addColorStop(1.0, "#5A5243");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Add subtle specular solar aureole into the reflection map when sun is near/above horizon
  if (elDeg > -4) {
    const u = (((azDeg % 360) + 360) % 360) / 360;
    const v = 0.5 - Math.max(-5, elDeg) / 180;
    const sx = u * w;
    const sy = v * h;
    const r = (elDeg < 10 ? 34 : 22) * (w / 256);
    const sg = ctx.createRadialGradient(sx, sy, 1, sx, sy, r);
    sg.addColorStop(0, elDeg < 12 ? "rgba(255,222,168,0.95)" : "rgba(255,250,240,0.9)");
    sg.addColorStop(0.35, elDeg < 12 ? "rgba(245,176,108,0.45)" : "rgba(235,242,250,0.3)");
    sg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h * 0.52);
  }

  const equirect = new CanvasTexture(canvas);
  equirect.mapping = EquirectangularReflectionMapping;
  equirect.colorSpace = SRGBColorSpace;
  equirect.needsUpdate = true;

  const rt = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  return rt.texture;
}
