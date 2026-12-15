/**
 * Design tokens (docs/DESIGN.md). The only place where colours, type and spacing are defined;
 * components read them from here (.claude/rules/web.md).
 *
 * Voltage-level colours (DESIGN §2.2) are fixed in ADR 0009 and checked for colour blindness
 * in index.test.ts.
 */

/** Base grid unit in px (DESIGN §4). Every spacing value is a multiple of it. */
export const GRID_PX = 8;

/** Spacing scale in px, all multiples of GRID_PX. */
export const space = {
  1: GRID_PX,
  2: GRID_PX * 2,
  3: GRID_PX * 3,
  4: GRID_PX * 4,
  6: GRID_PX * 6,
  8: GRID_PX * 8,
} as const;

/** Short modular type scale in px (DESIGN §3). No intermediate sizes. */
export const fontSize = {
  xs: 12,
  sm: 13,
  md: 15,
  lg: 18,
  xl: 24,
  display: 32,
} as const;

/**
 * Self-hosted Archivo variable (OFL), loaded by `@vega/ui-tokens/fonts.css` (DESIGN §3, ADR 0021).
 * One family: `data` is the same face, set semi-expanded with tabular figures by CSS.
 */
export const fontFamily = {
  sans: '"Archivo Variable", system-ui, sans-serif',
  data: '"Archivo Variable", system-ui, sans-serif',
} as const;

/** Width is the hierarchy (ADR 0021): readings semi-expanded, text normal, labels condensed. */
export const fontStretch = {
  label: 87.5,
  text: 100,
  data: 112.5,
} as const;

export const fontWeight = {
  regular: 400,
  medium: 500,
  semibold: 600,
} as const;

/**
 * Neutral palette. Colour is earned by an abnormal state or by information that needs it
 * (DESIGN §2.1); everything else is grey of different luminance.
 */
export const color = {
  /** Control-room background, "#1E2226 orientativo" in DESIGN §2.1. */
  controlRoomBg: "#1E2226",
  /** Slightly lifted neutral panel surface inside the ISA-101 control room. */
  controlRoomSurface: "#252A30",
  /** Normal-state equipment and process lines in ISA-101 neutral grey. */
  controlRoomNormal: "#8A929A",
  /** Scene clear colour before the sky is drawn. */
  sceneBg: "#2A2F33",
  /** Primary text on the scene veil and on dark backgrounds (WCAG AAA on `veil`). */
  textPrimary: "#ECEEF0",
  /** Secondary text (labels, units) on dark backgrounds (WCAG AAA >= 7:1 on `veil` and control room). */
  textSecondary: "#BCC3CA",
  /** Hairlines (1 px) instead of boxes (DESIGN §4). */
  line: "#4A5157",
  /** Delicate gridlines inside trend plots (ISA-101 restraint). */
  trendGrid: "rgba(236, 238, 240, 0.06)",
  /** Ultra-subtle vertical area fill under primary trend curves (ISA-101 neutral). */
  trendFill: "rgba(236, 238, 240, 0.055)",
  /** Neutral shading of PV energy not delivered (curtailed or clipped) in the trends: ISA-101 grey, not an alarm. */
  trendShade: "rgba(138, 146, 154, 0.22)",
  /** Opaque graphite of the bezel: top bar and bottom bar (DESIGN §4, ADR 0021). */
  frame: "#15191C",
  /** Chapter slab, one luminance step above the frame. */
  slab: "#1B2024",
  /** Selector track and pressed state, one step above the slab. */
  raised: "#272D32",
  /**
   * «Battery» accent, only in the tour (ADR 0032, DESIGN §2.4): what the battery does in the chart
   * and in the 3D flow. Never alone: the lane has a label and the side of zero gives the sense.
   */
  battery: "#88C888",
  /** Soft dark veil behind text over the scene: not a card (DESIGN §0). High enough opacity for WCAG AA/AAA over sunlit gravel. */
  veil: "rgba(16, 18, 20, 0.84)",
} as const;

/**
 * Alarm priorities (ISA-18.2, DESIGN §2.1): red, amber, yellow, cyan/blue.
 * Used exclusively in the control room for abnormal states or regime events, always paired with
 * a redundant text/shape marker (P1–P4) so colour is never the sole cue.
 */
export const alarm = {
  /** Priority 1 — critical / thermal or trip alarm (red). */
  p1: "#F07B74",
  /** Priority 2 — high / active plant limit (amber). */
  p2: "#E8AA5E",
  /** Priority 3 — medium / market or curtailment regime (yellow). */
  p3: "#DFCB6B",
  /** Priority 4 — diagnostic / operational transition (cyan/blue). */
  p4: "#75C6DB",
} as const;

export type AlarmPriority = 1 | 2 | 3 | 4;

/**
 * One colour per voltage level for the 3D layers, the single-line diagram and the legend
 * (DESIGN §2.2, ADR 0009). Desaturated, at least 3:1 against `sceneBg` (WCAG 1.4.11) and kept
 * apart under simulated protanopia, deuteranopia and tritanopia. Colour is never the only cue:
 * every use also carries the level's name or line pattern.
 */
export const voltageLevel = {
  /** DC 1500 V: strings, combiner boxes, DC side of inverters and PCS. */
  dc1500: "#E9BB7C",
  /** LV AC (690/800 V): inverter and PCS output. */
  lvAc: "#828037",
  /** MV 30 kV: collector system, switchgear, skids. */
  mv30: "#82B3E5",
  /** HV 220 kV: main transformer HV side, AIS, line, POI. */
  hv220: "#C68F8A",
  /** Control and communications: PPC, EMS, BMS, fibre. */
  control: "#83E5EB",
} as const;

export type VoltageLevel = keyof typeof voltageLevel;

/**
 * Base colours of the scene materials (DESIGN §2.3), used by the 3D asset generators
 * (assets-src). Orientative and desaturated; pending a measured reference (OPEN_QUESTIONS).
 */
export const sceneMaterial = {
  /** Solar glass with anti-reflective coating over dark cells. */
  moduleGlass: "#232E3B",
  /** Anodised aluminium PV module frame. */
  moduleFrame: "#9EA5AC",
  /** Hot-dip galvanised steel (torque tube, piles, lattice towers, gantries). */
  galvanisedSteel: "#A6ACB0",
  /** Painted container shell and MV enclosures. */
  containerShell: "#D7D5CE",
  /** Dry grassland soil of the Vega del Guadiana in late spring. */
  ground: "#877B62",
  /** Gravel pads (substation, BESS yard) and compacted internal roads: warm Extremadura granite. */
  gravel: "#91897A",
  /** Precast concrete plinths, blast walls and GIS building facade. */
  concrete: "#A8A59E",
  /** Industrial painted steel for power transformer tank and cooling radiators. */
  transformerTank: "#687078",
  /** Brown glazed HV/MV porcelain bushings and insulator strings. */
  porcelain: "#7E5643",
  /** Dark painted steel for HVAC louvers, cabinets, switchgear and conductors. */
  darkMetal: "#3A4046",
  /** Internal copper busbars inside the BESS cutaway PCS bay. */
  copper: "#9E6E4B",
  /** Liquid-cooling manifold piping inside the BESS cutaway. */
  coolant: "#5B8FA8",
  /** Internal LFP battery rack cabinets in the BESS cutaway. */
  rackBody: "#454C54",
  /** Muted distant Extremadura hill silhouette along the horizon. */
  /** Holm oak canopy of the surrounding dehesa: dusty olive integrated with dry soil. */
  oakCanopy: "#6D705B",
  /** Holm oak bark. */
  oakTrunk: "#665C4E",
  horizonHill: "#6A6D68",
} as const;

/**
 * Desaturated sky and horizon tones by solar elevation (DESIGN §2.3, §6).
 * Kept neutral and restrained so the sky never competes with the plant or UI.
 */
export const sceneSky = {
  /** Deep night (elevation <= -12 deg), lifted slightly so the plant silhouette stays readable. */
  night: "#1B222C",
  /** Civil and nautical twilight (-12 deg < elevation <= 0 deg). */
  twilight: "#272E3A",
  /** Dry Extremadura clear-sky horizon during daylight. */
  day: "#9DA7B2",
  /** Grazing warm residual light tint during twilight and sunrise. */
  warmHorizon: "#DFC4A4",
  /** Cool sky hemisphere tint at night so plant geometry remains legible. */
  nightHemisphere: "#90A0B8",
  /** Clear daytime sky hemisphere tint (ambient fill from above). */
  dayHemisphere: "#DCE6F2",
  /** Horizon haze at deep night; shared by the sky dome and the scene fog. */
  horizonNight: "#1D2838",
  /** Horizon haze during twilight; shared by the sky dome and the scene fog. */
  horizonTwilight: "#AE917C",
  /** Horizon haze in clear daylight; shared by the sky dome and the scene fog. */
  horizonDay: "#C2CDD7",
} as const;

/**
 * Dry-grassland soil palette for the procedural ground texture (DESIGN §2.3): base tone and
 * the low-contrast variations used for grain. Large-scale variation is added in the shader.
 */
export const sceneSoil = {
  base: sceneMaterial.ground,
  dark: "#7A7058",
  light: "#93866A",
  olive: "#76705A",
} as const;

/** UI motion (DESIGN §5): 120–200 ms, ease-out, only for state or view changes. */
export const motion = {
  fastMs: 120,
  baseMs: 160,
  slowMs: 200,
  easing: "cubic-bezier(0.2, 0, 0, 1)",
} as const;

/** Layout constants of the main view (PRODUCT §5). */
export const layout = {
  /** Thin top bar height. */
  topBarPx: 44,
  /** Width of the tour's text column, from the top bar to the bottom bar (T15). */
  storyPanelPx: 400,
  /** Same column below `storyPanelCompactBelowPx` of viewport width. */
  storyPanelCompactPx: 360,
  storyPanelCompactBelowPx: 1366,
  /** Max characters per line of chapter text (DESIGN §0). */
  textMeasureChMobile: 38,
  textMeasureChDesktop: 46,
} as const;

/** CSS custom properties derived from the tokens, to be set once on :root. */
export function cssVariables(): Record<string, string> {
  return {
    "--font-sans": fontFamily.sans,
    "--font-data": fontFamily.data,
    "--stretch-label": `${String(fontStretch.label)}%`,
    "--stretch-text": `${String(fontStretch.text)}%`,
    "--stretch-data": `${String(fontStretch.data)}%`,
    "--fs-xs": `${String(fontSize.xs)}px`,
    "--fs-sm": `${String(fontSize.sm)}px`,
    "--fs-md": `${String(fontSize.md)}px`,
    "--fs-lg": `${String(fontSize.lg)}px`,
    "--fs-xl": `${String(fontSize.xl)}px`,
    "--fs-display": `${String(fontSize.display)}px`,
    "--space-1": `${String(space[1])}px`,
    "--space-2": `${String(space[2])}px`,
    "--space-3": `${String(space[3])}px`,
    "--space-4": `${String(space[4])}px`,
    "--color-text": color.textPrimary,
    "--color-text-secondary": color.textSecondary,
    "--color-line": color.line,
    "--color-veil": color.veil,
    "--color-frame": color.frame,
    "--color-slab": color.slab,
    "--color-raised": color.raised,
    "--color-scene-bg": color.sceneBg,
    "--color-battery": color.battery,
    "--color-control-bg": color.controlRoomBg,
    "--color-control-surface": color.controlRoomSurface,
    "--color-control-normal": color.controlRoomNormal,
    "--color-alarm-p1": alarm.p1,
    "--color-alarm-p2": alarm.p2,
    "--color-alarm-p3": alarm.p3,
    "--color-alarm-p4": alarm.p4,
    "--color-vl-dc1500": voltageLevel.dc1500,
    "--color-vl-lv-ac": voltageLevel.lvAc,
    "--color-vl-mv30": voltageLevel.mv30,
    "--color-vl-hv220": voltageLevel.hv220,
    "--color-vl-control": voltageLevel.control,
    "--topbar-h": `${String(layout.topBarPx)}px`,
    "--story-w": `${String(layout.storyPanelPx)}px`,
    "--story-w-compact": `${String(layout.storyPanelCompactPx)}px`,
    "--motion-base": `${String(motion.baseMs)}ms`,
    "--easing": motion.easing,
  };
}
