import { describe, expect, it } from "vitest";
import { color, cssVariables, fontSize, GRID_PX, space } from "./index";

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

describe("ui-tokens", () => {
  it("uses the DESIGN §3 type scale exactly", () => {
    expect(Object.values(fontSize)).toEqual([12, 13, 15, 18, 24]);
  });

  it("keeps every spacing value on the 8 px grid (DESIGN §4)", () => {
    for (const v of Object.values(space)) expect(v % GRID_PX).toBe(0);
  });

  it("meets WCAG contrast on the darkest backgrounds (DESIGN §2.1)", () => {
    // Text over the scene sits on a dark veil; the worst case is the scene background.
    expect(contrast(color.textPrimary, color.sceneBg)).toBeGreaterThanOrEqual(7);
    expect(contrast(color.textSecondary, color.sceneBg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(color.textPrimary, color.controlRoomBg)).toBeGreaterThanOrEqual(7);
  });

  it("exposes CSS variables with px units", () => {
    const vars = cssVariables();
    expect(vars["--fs-md"]).toBe("15px");
    expect(vars["--topbar-h"]).toBe("40px");
  });
});
