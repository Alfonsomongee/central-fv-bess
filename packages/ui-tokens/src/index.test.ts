import { describe, expect, it } from "vitest";
import {
  alarm,
  color,
  cssVariables,
  fontSize,
  GRID_PX,
  layout,
  mix,
  sceneMaterial,
  sceneSky,
  sceneSoil,
  space,
  voltageLevel,
} from "./index";

/** WCAG relative luminance of an sRGB hex colour. */
function luminance(hex: string): number {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

type Vec3 = readonly [number, number, number];
type Mat3 = readonly [Vec3, Vec3, Vec3];

function linearRgb(hex: string): Vec3 {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return [r, g, b];
}

function mul(m: Mat3, v: Vec3): Vec3 {
  const row = (r: Vec3) => Math.min(1, Math.max(0, r[0] * v[0] + r[1] * v[1] + r[2] * v[2]));
  return [row(m[0]), row(m[1]), row(m[2])];
}

/** OKLab (Ottosson 2020) from linear sRGB; Euclidean distance approximates perceived difference. */
function oklab(v: Vec3): Vec3 {
  const [l, m, s] = mul(
    [
      [0.4122214708, 0.5363325363, 0.0514459929],
      [0.2119034982, 0.6806995451, 0.1073969566],
      [0.0883024619, 0.2817188376, 0.6299787005],
    ],
    v,
  ).map(Math.cbrt) as [number, number, number];
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Colour-vision deficiency simulation, Machado, Oliveira and Fernandes (2009), severity 1.0. */
const CVD: Record<string, Mat3> = {
  normal: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

/** Minimum OKLab distance between any two voltage colours (ADR 0009). */
const MIN_VOLTAGE_DELTA_OKLAB = 0.1;

function compositeOver(rgba: string, bgHex: string): string {
  const m = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(rgba);
  if (!m) throw new Error(`unexpected rgba: ${rgba}`);
  const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const a = Number(m[4]);
  const [br, bg, bb] = [1, 3, 5].map((i) => parseInt(bgHex.slice(i, i + 2), 16)) as [number, number, number];
  const mix = (fg: number, bgc: number) =>
    Math.round(fg * a + bgc * (1 - a))
      .toString(16)
      .padStart(2, "0");
  return `#${mix(r, br)}${mix(g, bg)}${mix(b, bb)}`;
}

describe("ui-tokens", () => {
  it("uses the five sizes of ADR 0034 exactly", () => {
    expect(Object.values(fontSize)).toEqual([12, 15, 18, 24, 32]);
  });

  it("keeps every spacing value on the 8 px grid (DESIGN §4)", () => {
    for (const v of Object.values(space)) expect(v % GRID_PX).toBe(0);
  });

  it("has five neutrals, with visible steps between surfaces (ADR 0034)", () => {
    expect(contrast(color.bg, color.surface)).toBeGreaterThanOrEqual(1.1);
    expect(contrast(color.surface, color.raised)).toBeGreaterThanOrEqual(1.1);
    const neutrals = [color.bg, color.surface, color.raised, color.textSecondary, color.textPrimary];
    expect(new Set(neutrals).size).toBe(5);
  });

  it("derives the stroke greys from the neutrals instead of choosing them", () => {
    expect(color.line).toBe(mix(color.textPrimary, color.surface, 0.24));
    expect(color.controlRoomNormal).toBe(mix(color.textSecondary, color.surface, 0.68));
    expect(mix("#000000", "#FFFFFF", 0.5)).toBe("#808080");
  });

  it("meets WCAG contrast on every surface and on the veil over bright sunlit surfaces (DESIGN §2.1)", () => {
    // Text over the scene sits on a dark veil; check it over sunlit gravel and containers too.
    const veilOverSunlit = compositeOver(color.veil, "#D8D7D5");
    expect(contrast(color.textPrimary, veilOverSunlit)).toBeGreaterThanOrEqual(7);
    expect(contrast(color.textSecondary, veilOverSunlit)).toBeGreaterThanOrEqual(7);
    for (const surface of [color.bg, color.surface, color.raised]) {
      expect(contrast(color.textPrimary, surface)).toBeGreaterThanOrEqual(7);
      expect(contrast(color.textSecondary, surface)).toBeGreaterThanOrEqual(7);
      expect(contrast(color.controlRoomNormal, surface)).toBeGreaterThanOrEqual(3);
      expect(contrast(color.line, surface)).toBeGreaterThanOrEqual(1.5);
    }
    expect(contrast(color.controlRoomNormal, color.surface)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps ISA-18.2 alarm colours at WCAG AA contrast in the control room (DESIGN §2.1)", () => {
    for (const hex of Object.values(alarm)) {
      expect(contrast(hex, color.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(hex, color.raised)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps voltage-level colours visible on the scene and in the control room (WCAG 1.4.11, ADR 0009)", () => {
    for (const hex of Object.values(voltageLevel)) {
      for (const surface of [color.bg, color.surface, color.raised]) {
        expect(contrast(hex, surface)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("keeps the scene free of pure colours (ADR 0034: HSL saturation <= 0.6 or chroma <= 0.35)", () => {
    for (const [name, hex] of Object.entries({ ...sceneMaterial, ...sceneSky, ...sceneSoil })) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const l = (max + min) / 2;
      const chroma = max - min;
      const sat = chroma === 0 ? 0 : chroma / (1 - Math.abs(2 * l - 1));
      expect(sat > 0.6 && chroma > 0.35, name).toBe(false);
    }
  });

  it.each(Object.entries(CVD))("keeps voltage-level colours apart with %s vision (ADR 0009)", (_, m) => {
    const levels = Object.entries(voltageLevel).map(([k, hex]) => [k, oklab(mul(m, linearRgb(hex)))] as const);
    for (const [i, [ka, a]] of levels.entries()) {
      for (const [kb, b] of levels.slice(i + 1)) {
        const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        expect(d, `${ka} vs ${kb}`).toBeGreaterThanOrEqual(MIN_VOLTAGE_DELTA_OKLAB);
      }
    }
  });

  it("exposes CSS variables with px units", () => {
    const vars = cssVariables();
    expect(vars["--fs-md"]).toBe("15px");
    expect(vars["--fs-display"]).toBe("32px");
    expect(vars["--measure-reading"]).toBe("56ch");
    expect(Object.keys(vars).some((k) => k.startsWith("--fs-sm"))).toBe(false);
    expect(vars["--topbar-h"]).toBe("44px");
  });
});

describe("battery accent (ADR 0032, DESIGN §2.4)", () => {
  it("is the agreed green, legible on the bezel and apart from the grey sun", () => {
    expect(color.battery).toBe("#88C888");
    expect(contrast(color.battery, color.bg)).toBeGreaterThanOrEqual(3);
    expect(contrast(color.battery, color.surface)).toBeGreaterThanOrEqual(3);
    // The sun is grey: the accent must differ in hue, not only in lightness.
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.battery.slice(i, i + 2), 16));
    expect(g).toBeGreaterThan(Math.max(r ?? 0, b ?? 0) + 20);
  });

  it("is published as a CSS variable", () => {
    expect(cssVariables()["--color-battery"]).toBe(color.battery);
  });
});

describe("tour text column (T15)", () => {
  it("is 400 px wide, 360 px on narrower screens, and published as CSS variables", () => {
    expect(layout.storyPanelPx).toBe(400);
    expect(layout.storyPanelCompactPx).toBe(360);
    expect(layout.storyPanelCompactBelowPx).toBe(1366);
    expect(cssVariables()["--story-w"]).toBe("400px");
    expect(cssVariables()["--story-w-compact"]).toBe("360px");
  });
});
