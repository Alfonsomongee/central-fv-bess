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

/**
 * Five sizes, no intermediate ones (DESIGN §3, ADR 0034): labels 12, reading text 15, section
 * titles 18, page titles 24 and the one hero figure of a view at 32.
 */
export const fontSize = {
  xs: 12,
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

/** Hex `#RRGGBB` of `a` over `b` with weight `t` of `a`: derived greys, never chosen by hand. */
export function mix(a: string, b: string, t: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  const out = [0, 1, 2].map((i) => Math.round(ch(a, i) * t + ch(b, i) * (1 - t)));
  return `#${out.map((v) => v.toString(16).padStart(2, "0").toUpperCase()).join("")}`;
}

/**
 * The five neutrals of the interface (ADR 0034). Surfaces are told apart by luminance, not by
 * borders, so each step is clearly visible; text sits at AAA on all three.
 */
const neutral = {
  /** Bezel (top and bottom bars), fields and selector tracks. */
  bg: "#15191C",
  /** Tour panel and the background of the reading and control-room pages. */
  surface: "#1E2328",
  /** Pressed option, control-room panels, table header band. */
  raised: "#2A3036",
  /** Labels, units and secondary text. */
  textSecondary: "#BCC3CA",
  /** Text and readings. */
  textPrimary: "#ECEEF0",
} as const;

/**
 * Interface colours: the five neutrals, the «battery» accent and greys derived from them.
 * Colour is earned by an abnormal state or by information that needs it (DESIGN §2.1).
 */
export const color = {
  ...neutral,
  /** Hairlines, axes and tick marks: a mix of text and surface, not a grey of its own. */
  line: mix(neutral.textPrimary, neutral.surface, 0.24),
  /** ISA-101 normal-state equipment and the sun lane: a mix of secondary text and surface. */
  controlRoomNormal: mix(neutral.textSecondary, neutral.surface, 0.68),
  /** Delicate gridlines inside trend plots (ISA-101 restraint). */
  trendGrid: "rgba(236, 238, 240, 0.06)",
  /** Ultra-subtle vertical area fill under primary trend curves (ISA-101 neutral). */
  trendFill: "rgba(236, 238, 240, 0.055)",
  /** Neutral shading of PV energy not delivered (curtailed or clipped) in the trends: ISA-101 grey, not an alarm. */
  trendShade: "rgba(138, 146, 154, 0.22)",
  /**
   * «Battery» accent, only in the tour (ADR 0032, DESIGN §2.4): what the battery does in the chart
   * and in the 3D flow. Never alone: the lane has a label and the side of zero gives the sense.
   */
  battery: "#88C888",
  /** Dark veil behind text over the scene: `bg` with transparency, not a card (DESIGN §0). */
  veil: "rgba(21, 25, 28, 0.87)",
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
 * (DESIGN §2.2, ADR 0009). Desaturated, at least 3:1 against `bg` and `surface` (WCAG 1.4.11) and kept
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
  /** Tint over the procedural cell texture: light, so the glass shows the sky it reflects (tone A). */
  moduleGlassTint: "#E4E8EE",
  /** Anodised aluminium PV module frame. */
  moduleFrame: "#B6B9BC",
  /** Hot-dip galvanised steel (torque tube, piles, lattice towers, gantries). */
  galvanisedSteel: "#BDC0C2",
  /** Painted container shell and MV enclosures. */
  containerShell: "#ECEBE9",
  /** Dry grassland soil of the Vega del Guadiana in late spring. */
  ground: "#9F8A64",
  /** Gravel pads (substation, BESS yard) and compacted internal roads: warm Extremadura granite. */
  gravel: "#AB997C",
  /** Precast concrete plinths, blast walls and GIS building facade. */
  concrete: "#B9B7B4",
  /** Industrial painted steel for power transformer tank and cooling radiators. */
  transformerTank: "#797D82",
  /** Brown glazed HV/MV porcelain bushings and insulator strings. */
  porcelain: "#7E665A",
  /** Dark painted steel for HVAC louvers, cabinets, switchgear and conductors. */
  darkMetal: "#44484B",
  /** Internal copper busbars inside the BESS cutaway PCS bay. */
  copper: "#9B7F6A",
  /** Liquid-cooling manifold piping inside the BESS cutaway. */
  coolant: "#7E98A4",
  /** Internal LFP battery rack cabinets in the BESS cutaway. */
  rackBody: "#51555A",
  /** Holm oak canopy of the surrounding dehesa: dusty olive integrated with dry soil. */
  oakCanopy: "#76786B",
  /** Holm oak bark. */
  oakTrunk: "#6C665D",
  /** Muted distant Extremadura hill silhouette along the horizon. */
  horizonHill: "#777976",
} as const;

/**
 * Desaturated sky and horizon tones by solar elevation (DESIGN §2.3, §6).
 * Kept neutral and restrained so the sky never competes with the plant or UI.
 */
export const sceneSky = {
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
  dark: "#907D5A",
  light: "#AD966C",
  olive: "#8B7D5C",
} as const;

/** UI motion (DESIGN §5): 120–200 ms, ease-out, only for state or view changes. */
export const motion = {
  baseMs: 160,
  /** Wait before saying that something is loading, so that a quick load says nothing. */
  noticeDelayMs: 400,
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
  /**
   * Width of paragraphs on the reading pages, in `ch` (ADR 0034). `ch` is the width of «0», wider
   * than the average letter of Spanish prose: 56ch gives lines of about 66 characters.
   */
  readingMeasureCh: 56,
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
    "--fs-md": `${String(fontSize.md)}px`,
    "--fs-lg": `${String(fontSize.lg)}px`,
    "--fs-xl": `${String(fontSize.xl)}px`,
    "--fs-display": `${String(fontSize.display)}px`,
    "--space-1": `${String(space[1])}px`,
    "--space-2": `${String(space[2])}px`,
    "--space-3": `${String(space[3])}px`,
    "--space-4": `${String(space[4])}px`,
    "--space-6": `${String(space[6])}px`,
    "--space-8": `${String(space[8])}px`,
    "--measure-story": `${String(layout.textMeasureChDesktop)}ch`,
    "--measure-story-mobile": `${String(layout.textMeasureChMobile)}ch`,
    "--measure-reading": `${String(layout.readingMeasureCh)}ch`,
    "--color-text": color.textPrimary,
    "--color-text-secondary": color.textSecondary,
    "--color-line": color.line,
    "--color-veil": color.veil,
    "--color-bg": color.bg,
    "--color-surface": color.surface,
    "--color-raised": color.raised,
    "--color-battery": color.battery,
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
    "--motion-notice-delay": `${String(motion.noticeDelayMs)}ms`,
    "--easing": motion.easing,
  };
}
