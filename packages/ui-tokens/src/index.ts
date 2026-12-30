/**
 * Design tokens (docs/DESIGN.md, ADR 0046). The only place where colours, type and spacing of the
 * interface are defined; components read them from here (.claude/rules/web.md).
 *
 * The direction is «Cal y zócalo»: the lime-washed walls of the villages of Extremadura and the plinth
 * painted along their foot. Each pigment is an entity of the plant and means the same everywhere, in
 * the scene, the charts and the walls: ochre is the sun, indigo the battery, red oxide what is lost.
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
 * Margin from the edge of the window to what is read: the bar, the headings and the content share it, so there is one
 * left axis at each width (DESIGN §3). `wide` from 768 px, a tablet upwards.
 */
export const gutter = { phone: space[2], wide: space[3] } as const;

/** The swatch of a key: a square for an area, a stroke of this length for a line (DESIGN §4). */
export const swatch = { areaPx: 12, linePx: 16 } as const;

/** Labels 13, reading text 16, section titles 20, page titles 28 and the figure of a panel at 44. */
export const fontSize = {
  xs: 13,
  md: 16,
  lg: 20,
  xl: 28,
  display: 44,
} as const;

/**
 * Lettering painted on the wall: the figure of a chapter and the amounts of the cover. It follows the
 * width of the window between these two sizes in px.
 */
export const wallSize = { min: 64, max: 148 } as const;

/**
 * Lettering with its own steps, outside the five sizes of the scale (DESIGN §3): what is painted on the wall
 * and follows the window, and the figures of the cover, of the film and of the plinth, each with its range.
 */
export const lettering = {
  /** Title of a reading page and the figure that leads a panel. */
  wallTitle: "clamp(44px, 6.4vw, 92px)",
  /** Amounts in euros under the year, and in the panel of the plant, which has less room. */
  wallAmount: "clamp(34px, 5.4vw, 84px)",
  wallAmountPhone: "clamp(26px, 8.6vw, 40px)",
  panelAmount: "clamp(34px, 4.4vw, 64px)",
  /** A figure that has to share its line: the charge on the button and an amount in a narrow column. */
  compactFigure: "34px",
  /** The sentence of the cover. */
  coverHeadline: "24px",
  /** The hour painted on the cover: short window, narrow phone, phone and desk. */
  clockShort: "40px",
  clockNarrow: "44px",
  clock: "52px",
  clockWide: "72px",
  /** The recorded film, which is watched from further away. */
  filmFigure: "clamp(56px, 10.4dvh, 116px)",
  filmFigureNarrow: "72px",
  filmText: "clamp(16px, 2.5dvh, 28px)",
  /** Most that the figure of a chapter and the amounts of its bands grow to where the plinth is short. */
  chapterCapShort: "56px",
  /** Running text on a phone where the height is counted: the plinth of a chapter and the sections of Today. */
  compactText: "15px",
  bandCap: "96px",
} as const;

/** Self-hosted Archivo variable (OFL), loaded by `@vega/ui-tokens/fonts.css` (DESIGN §3, ADR 0021). */
export const fontFamily = {
  sans: '"Archivo Variable", system-ui, sans-serif',
  data: '"Archivo Variable", system-ui, sans-serif',
} as const;

/**
 * Width carries the hierarchy: what is painted on the wall, titles and labels of charts, and what is read.
 * Below 90 % the words of a 13 px label run together on a screen at 1x.
 */
export const fontStretch = {
  wall: 62,
  narrow: 90,
  text: 100,
} as const;

/** Three weights: what is read, what is picked out in it, and titles and lettering. */
export const fontWeight = { regular: 400, medium: 500, strong: 640 } as const;

/**
 * One line height for each role: lettering, a figure on its own line, a title, a label, running text, and running
 * text in a box whose height is fixed, which is the plinth of a phone.
 */
export const lineHeight = { wall: 0.92, data: 1, title: 1.12, label: 1.2, compact: 1.34, text: 1.5 } as const;

/** Tracking closes only what is large; labels, figures and text are set as the font is drawn. */
export const tracking = { wall: "-0.012em", title: "-0.01em" } as const;

/** Hex `#RRGGBB` of `a` over `b` with weight `t` of `a`: derived tones, never chosen by hand. */
export function mix(a: string, b: string, t: number): string {
  const ch = (hex: string, i: number) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
  const out = [0, 1, 2].map((i) => Math.round(ch(a, i) * t + ch(b, i) * (1 - t)));
  return `#${out.map((v) => v.toString(16).padStart(2, "0").toUpperCase()).join("")}`;
}

/** The wall and the ink. Surfaces are told apart by luminance, not by borders. */
const neutral = {
  /** Lime wash: the page and the bars. */
  bg: "#F2F4F1",
  /** Freshly limed: panels over the page. */
  surface: "#FAFBF9",
  /** Lime in the shade: a chosen option, the band of a table header. */
  raised: "#E1E5E2",
  /** Labels, units and secondary text. */
  textSecondary: "#4C5468",
  /** Text and readings: ink with some of the indigo in it. */
  textPrimary: "#1B2140",
} as const;

/** The pigments, one per entity. */
export const pigment = {
  /** Ochre: the sun and what it gives. */
  sun: "#D9A032",
  /** Indigo: the battery, storing or delivering. */
  battery: "#2B4BA0",
  /** Indigo of the night, when the battery is the only thing awake. */
  night: "#1B2A5E",
  /** Red oxide: what is lost. */
  lost: "#A63A24",
  /** Granite of the doorsteps: the grid. */
  grid: "#5C6675",
} as const;

export type Pigment = keyof typeof pigment;

export const color = {
  ...neutral,
  ...pigment,
  /** A control that cannot be chosen: paler than a label and still read on any wall. */
  disabled: mix(neutral.textSecondary, neutral.bg, 0.74),
  /** Edge of an ochre shape over lime, where ochre alone is too light to be told from the wall. */
  sunEdge: "#8F6410",
  /** Hairlines, axes and tick marks. */
  line: mix(neutral.textPrimary, neutral.surface, 0.28),
  /** ISA-101 equipment in its normal state. */
  controlRoomNormal: mix(neutral.textSecondary, neutral.surface, 0.86),
  /** Lines of the grid inside a chart. */
  trendGrid: mix(neutral.textPrimary, neutral.surface, 0.09),
  /** Area under the main curve of a chart. */
  trendFill: mix(neutral.textPrimary, neutral.surface, 0.07),
  /** Areas under the curves of the sun and of the battery, and between what was available and what was not taken. */
  sunWash: mix(pigment.sun, neutral.surface, 0.42),
  batteryWash: mix(pigment.battery, neutral.surface, 0.2),
  lostWash: mix(pigment.lost, neutral.surface, 0.5),
} as const;

/** Ink that is read on each pigment: main text and secondary text. */
export const inkOn: Readonly<Record<Pigment, { readonly text: string; readonly soft: string }>> = {
  sun: { text: neutral.textPrimary, soft: mix(neutral.textPrimary, pigment.sun, 0.84) },
  battery: { text: neutral.bg, soft: mix(neutral.bg, pigment.battery, 0.8) },
  night: { text: neutral.bg, soft: mix(neutral.bg, pigment.night, 0.74) },
  lost: { text: neutral.bg, soft: mix(neutral.bg, pigment.lost, 0.86) },
  grid: { text: neutral.bg, soft: mix(neutral.bg, pigment.grid, 0.9) },
};

/**
 * Alarm priorities (ISA-18.2, DESIGN §2.1). Used only in the control room, always with a text or
 * shape marker (P1–P4) so that colour is never the only cue.
 */
export const alarm = {
  /** Priority 1: critical, thermal or trip alarm. */
  p1: "#B3261E",
  /** Priority 2: high, active plant limit. */
  p2: "#8F5200",
  /** Priority 3: medium, market or curtailment regime. */
  p3: "#665A00",
  /** Priority 4: diagnostic, operational transition. */
  p4: "#0B6377",
} as const;

export type AlarmPriority = 1 | 2 | 3 | 4;

/**
 * One colour per voltage level for the single-line diagram and its legend (DESIGN §2.2, ADR 0009). At
 * least 3:1 against every surface (WCAG 1.4.11) and kept apart under simulated protanopia,
 * deuteranopia and tritanopia. Every use also carries the name of the level or its line pattern.
 */
export const voltageLevel = {
  /** DC 1500 V: strings, combiner boxes, DC side of inverters and PCS. */
  dc1500: "#783400",
  /** LV AC (690/800 V): inverter and PCS output. */
  lvAc: "#8F813E",
  /** MV 30 kV: collector system, switchgear, skids. */
  mv30: "#5C5CB0",
  /** HV 220 kV: main transformer HV side, AIS, line, POI. */
  hv220: "#A34360",
  /** Control and communications: PPC, EMS, BMS, fibre. */
  control: "#368BA6",
} as const;

export type VoltageLevel = keyof typeof voltageLevel;

/**
 * Widths of the lines of charts and diagrams, in CSS px (DESIGN §3): grid, connections, zero, threshold and
 * cursor lines; the series that accompany, their limits and the outline of a symbol of the diagram; the series
 * that the chart is about; and the busbars of the diagram. The drawing rounds each to whole device pixels.
 */
export const strokeWidth = { grid: 1, series: 1.5, main: 2, bus: 4 } as const;

/**
 * States of a control (DESIGN §4.1): one focus ring, and one mark under or beside the chosen item of a group.
 * Both widths are whole device pixels at the usual densities.
 */
export const state = { focusPx: 2, markPx: 4 } as const;

/** Motion of the interface (DESIGN §5): only for changes of state or of view. */
export const motion = {
  baseMs: 160,
  /** The plinth changes pigment while the camera flies. */
  paintMs: 700,
  /** Wait before saying that something is loading, so that a quick load says nothing. */
  noticeDelayMs: 400,
  easing: "cubic-bezier(0.2, 0, 0, 1)",
} as const;

/** Layout constants of the main view (PRODUCT §5). */
export const layout = {
  topBarPx: 44,
  /** The day chart between the scene and the plinth. */
  chartPx: 124,
  /** The painted plinth of the tour; the one of the cover also takes the place of the chart. */
  plinthPx: 200,
  /** Width of the panel that opens beside the scene. */
  sidePanelPx: 400,
  /** Longest line of a chapter text, in `ch`. */
  textMeasureCh: 58,
  /** Width of paragraphs on the reading pages, in `ch` (ADR 0034). */
  readingMeasureCh: 60,
} as const;

/** CSS custom properties derived from the tokens, to be set once on :root. */
export function cssVariables(): Record<string, string> {
  const px = (v: number) => `${String(v)}px`;
  return {
    "--font-sans": fontFamily.sans,
    "--font-data": fontFamily.data,
    "--stretch-wall": `${String(fontStretch.wall)}%`,
    "--stretch-narrow": `${String(fontStretch.narrow)}%`,
    "--stretch-text": `${String(fontStretch.text)}%`,
    "--fw-regular": String(fontWeight.regular),
    "--fw-medium": String(fontWeight.medium),
    "--fw-strong": String(fontWeight.strong),
    "--lh-wall": String(lineHeight.wall),
    "--lh-data": String(lineHeight.data),
    "--lh-title": String(lineHeight.title),
    "--lh-label": String(lineHeight.label),
    "--lh-compact": String(lineHeight.compact),
    "--lh-text": String(lineHeight.text),
    "--ls-wall": tracking.wall,
    "--ls-title": tracking.title,
    "--fs-xs": px(fontSize.xs),
    "--fs-md": px(fontSize.md),
    "--fs-lg": px(fontSize.lg),
    "--fs-xl": px(fontSize.xl),
    "--fs-display": px(fontSize.display),
    "--fs-wall": `clamp(${px(wallSize.min)}, 9.4vw, ${px(wallSize.max)})`,
    ...Object.fromEntries(Object.entries(lettering).map(([name, size]) => [`--fs-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`, size])),
    "--space-1": px(space[1]),
    "--space-2": px(space[2]),
    "--space-3": px(space[3]),
    "--space-4": px(space[4]),
    "--space-6": px(space[6]),
    "--space-8": px(space[8]),
    "--gutter-phone": px(gutter.phone),
    "--gutter-wide": px(gutter.wide),
    "--swatch-area": px(swatch.areaPx),
    "--swatch-line": px(swatch.linePx),
    "--stroke-grid": px(strokeWidth.grid),
    "--stroke-series": px(strokeWidth.series),
    "--stroke-main": px(strokeWidth.main),
    "--stroke-bus": px(strokeWidth.bus),
    "--measure-story": `${String(layout.textMeasureCh)}ch`,
    "--measure-reading": `${String(layout.readingMeasureCh)}ch`,
    "--color-text": color.textPrimary,
    "--color-text-secondary": color.textSecondary,
    "--color-line": color.line,
    "--color-hairline": mix(neutral.textPrimary, neutral.surface, 0.14),
    "--color-disabled": color.disabled,
    "--focus-w": px(state.focusPx),
    "--mark-w": px(state.markPx),
    "--color-bg": color.bg,
    "--color-surface": color.surface,
    "--color-raised": color.raised,
    "--color-sun": color.sun,
    "--color-sun-edge": color.sunEdge,
    "--color-battery": color.battery,
    "--color-night": color.night,
    "--color-lost": color.lost,
    "--color-grid": color.grid,
    ...Object.fromEntries(
      Object.entries(inkOn).flatMap(([name, ink]) => [
        [`--ink-on-${name}`, ink.text],
        [`--ink-soft-on-${name}`, ink.soft],
      ]),
    ),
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
    "--topbar-h": px(layout.topBarPx),
    "--chart-h": px(layout.chartPx),
    "--plinth-h": px(layout.plinthPx),
    "--side-w": px(layout.sidePanelPx),
    "--motion-base": `${String(motion.baseMs)}ms`,
    "--motion-paint": `${String(motion.paintMs)}ms`,
    "--motion-notice-delay": `${String(motion.noticeDelayMs)}ms`,
    "--easing": motion.easing,
  };
}
