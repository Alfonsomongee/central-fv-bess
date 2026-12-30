import { describe, expect, it } from "vitest";
import {
  alarm,
  color,
  cssVariables,
  fontSize,
  fontStretch,
  fontWeight,
  GRID_PX,
  inkOn,
  lettering,
  lineHeight,
  mix,
  pigment,
  space,
  strokeWidth,
  voltageLevel,
  wallSize,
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

describe("ui-tokens", () => {
  it("uses five sizes, none below 13 px (DESIGN §3)", () => {
    expect(Object.values(fontSize)).toEqual([13, 16, 20, 28, 44]);
    expect(wallSize.min).toBeGreaterThan(fontSize.display);
  });

  it("has three weights and three widths, and one line height for each role (DESIGN §3)", () => {
    expect(Object.values(fontWeight)).toEqual([400, 500, 640]);
    expect(Object.values(fontStretch)).toEqual([62, 90, 100]);
    expect(Object.keys(lineHeight)).toEqual(["wall", "data", "title", "label", "compact", "text"]);
    const vars = cssVariables();
    expect(vars["--fw-strong"]).toBe("640");
    expect(vars["--lh-text"]).toBe("1.5");
    for (const name of Object.keys(lettering)) expect(vars).toHaveProperty([`--fs-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`]);
  });

  it("keeps every spacing value on the 8 px grid (DESIGN §4)", () => {
    for (const v of Object.values(space)) expect(v % GRID_PX).toBe(0);
  });

  it("draws lines in four widths, the grid on a whole pixel (DESIGN §3)", () => {
    expect(Object.values(strokeWidth)).toEqual([1, 1.5, 2, 4]);
    expect(cssVariables()["--stroke-main"]).toBe("2px");
  });

  it("derives the strokes from the neutrals instead of choosing them", () => {
    expect(color.line).toBe(mix(color.textPrimary, color.surface, 0.28));
    expect(mix("#000000", "#FFFFFF", 0.5)).toBe("#808080");
  });

  it("meets WCAG contrast on every surface (DESIGN §2.1)", () => {
    for (const surface of [color.bg, color.surface, color.raised]) {
      expect(contrast(color.textPrimary, surface)).toBeGreaterThanOrEqual(7);
      expect(contrast(color.textSecondary, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(color.controlRoomNormal, surface)).toBeGreaterThanOrEqual(3);
      expect(contrast(color.sunEdge, surface)).toBeGreaterThanOrEqual(3);
      expect(contrast(color.line, surface)).toBeGreaterThanOrEqual(1.4);
    }
  });

  it("is read on every pigment of the plinth, main and secondary text (WCAG 1.4.3)", () => {
    for (const [name, ink] of Object.entries(inkOn)) {
      const ground = pigment[name as keyof typeof pigment];
      expect(contrast(ink.text, ground), name).toBeGreaterThanOrEqual(4.5);
      expect(contrast(ink.soft, ground), name).toBeGreaterThanOrEqual(4.5);
    }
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

  it.each(Object.entries(CVD))("keeps voltage-level colours apart with %s vision (ADR 0009)", (_, m) => {
    const levels = Object.entries(voltageLevel).map(([k, hex]) => [k, oklab(mul(m, linearRgb(hex)))] as const);
    for (const [i, [ka, a]] of levels.entries()) {
      for (const [kb, b] of levels.slice(i + 1)) {
        const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        expect(d, `${ka} vs ${kb}`).toBeGreaterThanOrEqual(MIN_VOLTAGE_DELTA_OKLAB);
      }
    }
  });

  it.each(Object.entries(CVD))("keeps the pigments of the charts apart with %s vision", (_, m) => {
    const entities = [color.sun, color.battery, color.lost].map((hex) => oklab(mul(m, linearRgb(hex))));
    for (const [i, a] of entities.entries()) {
      for (const b of entities.slice(i + 1)) expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeGreaterThanOrEqual(0.15);
    }
  });

  it("publishes every token that the styles use, with units", () => {
    const vars = cssVariables();
    expect(vars["--fs-md"]).toBe("16px");
    expect(vars["--fs-wall"]).toMatch(/^clamp\(64px, .*vw, 148px\)$/);
    expect(vars["--topbar-h"]).toBe("44px");
    expect(vars["--color-battery"]).toBe(color.battery);
    for (const name of Object.keys(pigment)) expect(vars[`--ink-on-${name}`]).toBe(inkOn[name as keyof typeof pigment].text);
  });
});
