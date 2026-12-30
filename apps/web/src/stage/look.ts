/**
 * Purely visual parameters of the scene: how the place looks, never how the plant behaves. None of them is
 * shown as a figure. Dimensions of the plant come from the layout and the registry; colours of the
 * interface from `@vega/ui-tokens`. Reflectances are linear RGB.
 */
export const CLOUDS = {
  /** Light scattered many times inside a thick cloud, over what the three lobes of the march add up to. */
  multiple: 2.3,
  /** Cumulus: `gatherKm` is the size of the groups, `billowKm` that of the repeating volume. */
  low: { baseKm: 1.15, topKm: 2.75, gatherKm: 44, billowKm: 5.2, extinction: 26, reachKm: 11, drift: 1 },
  /** Altocumulus. */
  mid: { baseKm: 4, topKm: 4.55, gatherKm: 72, billowKm: 4.4, extinction: 7, reachKm: 9, drift: 1.6 },
  /** Cirrus: a sheet of ice fibres, thin enough to let the sun through. */
  high: { heightKm: 9.5, thickness: 0.75, drift: 2.6 },
  /** Rows of the map of the sky drawn each frame while it changes. */
  map: { high: { width: 4096, height: 512, strips: 8, steps: 44 }, low: { width: 2048, height: 256, strips: 8, steps: 22 } },
} as const;

/** Chroma that two narrow bands of the sky model lose against the broad primaries of a screen. */
export const SKY_CHROMA = 1.5;

export const EXPOSURE = {
  /** Mid grey of the picture at noon. */
  key: 0.2,
  /** Below 1 the night stays darker than the day, as the eye remembers it. */
  adaptation: 0.9,
  /** How much the lens closes when it looks at a bright sky, 0 to 1. */
  lens: 0.72,
  /** Brightness that the lens seeks for the sky it faces, by day and by moonlight. */
  skyDay: 0.25,
  /** The same with the sun on the horizon: underexposed, so that the colour of the sky survives. */
  skyGolden: 0.07,
  skyNight: 0.06,
  /** How much the brightest part of a low sun's sky is held back. */
  burn: 0.62,
  /** Against a low sun, share of the light that a shot from a hand away keeps, and the metres over which it eases. */
  closeStop: 0.4,
  closeM: [0.6, 40],
} as const;

/** Irradiances with the sun above the atmosphere = 1. */
export const NIGHT = {
  /** Full moon over sun, both outside the atmosphere. */
  fullMoon: 2.5e-6,
  /** Airglow and starlight of a rural sky. */
  airglow: [0.55e-9, 0.75e-9, 1.25e-9],
  /** Radiance of the disc in which a star of magnitude 0 is drawn. */
  star: 9e-6,
} as const;

/**
 * Purkinje shift: in the dark the eye loses colour and sees blue-greens brighter. It is why moonlight looks
 * blue although it is as neutral as sunlight, and it applies only to what is dark: lamps keep their colour.
 */
export const DARK_VISION = {
  weights: [0.06, 0.52, 0.72],
  tint: [0.36, 0.62, 1.12],
  /** Exposure at which it starts and at which it is complete: from civil twilight to moonlight. */
  from: 2.5e4,
  to: 9e5,
  strength: 0.86,
} as const;

/** Distance under which the haze is held back. */
export const HAZE = { clearKm: 2.4 } as const;

export const RELIEF = {
  /** Height of the gentle waves of the ground that the rows follow, in metres. */
  amplitudeM: 5.2,
} as const;

export const SOIL = {
  earth: [0.2, 0.14, 0.094],
  earthPale: [0.31, 0.232, 0.16],
  dryGrass: [0.29, 0.235, 0.125],
  greenGrass: [0.075, 0.1, 0.034],
  gravel: [0.275, 0.255, 0.225],
  scrub: [0.045, 0.052, 0.027],
  rock: [0.225, 0.2, 0.175],
} as const;

/** Swells of the pasture too low for the relief, seen only when the light grazes them: period and height in metres. */
export const SWELL = [[83, 0.75], [27, 0.26]] as const;

/** Photographed surfaces: metres that one copy covers and how much their grain stands out. */
export const SURFACE = {
  earth: { periodM: 2.48, height: 0.85 },
  dry_grass: { periodM: 2, height: 0.8 },
  gravel: { periodM: 2, height: 0.95 },
  /** Metres at which the grain melts into the plain colour, high and low quality. */
  reachM: { high: 320, low: 60 },
} as const;

/** Grass and stones around the camera, and the holm oaks of the open country. */
export const FLORA = {
  /** Side of a cell with one tuft; radius of the meadow; height of the camera from which none is drawn. */
  grass: { cellM: 0.47, radiusM: 42, fineM: 9, ceilingM: 34, bendM: 0.17 },
  stones: { cellM: 2.1, radiusM: 60, fineM: 12, size: 0.42 },
  oaks: { cellM: 27, reachM: 3400, clearM: 26, corridorM: 34, treesM: [75, 260], cardM: 900 },
  /** The sun bleaches a photographed leaf; a holm oak is darker and more olive. */
  leaf: [0.6, 0.66, 0.46],
  /** Months of the pasture: 0 is August, 1 is the green after the rains. January first. */
  green: [0.72, 0.85, 1, 0.92, 0.42, 0.1, 0.02, 0, 0.04, 0.28, 0.58, 0.68],
} as const;

/** Gravel yards: margin that the painted plan covers, and length of a trench lid. */
export const YARD = { marginM: 14, lidM: 1.2, concrete: [0.36, 0.345, 0.315], wheel: [0.2, 0.175, 0.145] } as const;

export const GLASS = {
  cell: [0.0065, 0.0095, 0.02],
  gap: [0.03, 0.034, 0.042],
  frame: [0.42, 0.43, 0.44],
  back: [0.5, 0.53, 0.58],
  /** Share of the light of the ground that reaches the back of a module over its own shade. */
  under: 1.3,
  /** Share of the surroundings that the glass mirrors on top of the sky: in front of a row there is the shade of the next. */
  around: 0.6,
  dust: [0.42, 0.33, 0.22],
  dustCover: 0.035,
  /** Reflectance of the coated glass seen head-on. */
  f0: 0.025,
  /** Tilt of each module inside its clamps, in radians: what breaks the mirror of a row. */
  moduleTilt: 0.0045,
  /** Pointing error of each tracker, in radians. */
  trackerTilt: 0.008,
} as const;

/** `noonContrast`: what a high sun adds, for its shadows are short and the haze is bright. `goldenBalance`: white balance with the sun on the horizon; it takes out the olive that AgX leaves in deep oranges. */
export const POST = { goldenBalance: [1.1, 0.9, 1.16], bloom: 0.09, bloomRadius: 0.65, bloomThreshold: 1.1, saturation: 1.26, contrast: 1.3, noonContrast: 0.35, vignette: 0.16 } as const;

/** Yard luminaires: neutral white, so that gold stays the colour of the energy. */
export const LAMP = { colour: [1, 0.96, 0.88], intensity: 620, reachM: 34, heightM: 8, everyM: 32, onBelowDeg: -1.5, fullBelowDeg: -4 } as const;

/** The lens of the close shots: f-number, samples of the disc, largest radius in pixels, and light that a point may spread. */
export const BLUR = { fNumber: 5.6, taps: 44, mostPx: 15, fromPx: 0.7, brightest: 6 } as const;

/** Dust on a module seen from a hand away: drops of a muddy rain that dried, and grains that catch the sun. */
export const GRIME = { reachM: 2.2, dropM: 0.042, grainM: 0.0022, veil: 0.3, dull: 0.8, glow: 0.5 } as const;

interface Paint {
  readonly colour: readonly [number, number, number];
  readonly metalness: number;
  readonly roughness: number;
  /** How much dust it takes. */
  readonly dust: number;
  /** Own light, on the scale of the picture. */
  readonly glow: number;
}
const paint = (colour: readonly [number, number, number], metalness: number, roughness: number, dust = 1, glow = 0): Paint => ({ colour, metalness, roughness, dust, glow });

/** By the material names of the models. Colours are linear reflectances. */
export const PAINT = {
  "module-glass": paint([0.007, 0.01, 0.02], 0, 0.18, 0.5),
  "module-back": paint([0.17, 0.18, 0.19], 0, 0.6, 0.3),
  "module-frame": paint([0.42, 0.43, 0.44], 0.75, 0.42, 0.4),
  "galvanised-steel": paint([0.46, 0.46, 0.455], 0.45, 0.5, 0.5),
  "painted-steel": paint([0.64, 0.63, 0.59], 0, 0.42),
  "painted-dark": paint([0.17, 0.19, 0.19], 0, 0.45),
  "dark-metal": paint([0.055, 0.058, 0.062], 0.35, 0.5, 0.7),
  concrete: paint([0.4, 0.375, 0.33], 0, 0.9),
  porcelain: paint([0.23, 0.095, 0.055], 0, 0.22, 0.4),
  copper: paint([0.62, 0.31, 0.17], 0.9, 0.38, 0.6),
  rubber: paint([0.022, 0.022, 0.024], 0, 0.75, 0.8),
  "window-glass": paint([0.02, 0.026, 0.03], 0, 0.08, 0.2, 1.3),
  lamp: paint([0.8, 0.8, 0.78], 0, 0.4, 0, 9),
  "pilot-green": paint([0.08, 0.8, 0.28], 0, 0.4, 0, 3),
  "pilot-amber": paint([1, 0.5, 0.06], 0, 0.4, 0, 3),
  label: paint([0.78, 0.77, 0.73], 0, 0.55, 0.6),
} as const satisfies Record<string, Paint>;
export type PaintName = keyof typeof PAINT;

/** Energy drawn as stored sunlight. The colour never changes: what changes is how many pulses pass. */
export const ENERGY = {
  colour: [1, 0.66, 0.2],
  /** Metres between two pulses at rated power. */
  spacingM: { row: 26, trench: 30, line: 58 },
  /** Metres per second of the pulses. */
  speedM: { row: 9, trench: 24, line: 46 },
  /** Lids over a trench: half their width, their length and the joint that lets the light out, in metres. */
  trench: { halfM: 0.45, lidM: 1.2, jointM: 0.03 },
  /** What is left of a pulse on a row seen from afar. */
  glimmer: 0.1,
  /** Red oxide over the modules whose energy nobody takes. About half as light as the pigment of the interface: in full sun it is seen as that one. */
  lost: [0.2, 0.018, 0.007],
  /** The same paint on the back of a module, which is in the shade: this much lighter, so that it is seen as the same red. */
  lostBack: 5,
  /** The part of the line of a container that is empty. */
  rail: [0.16, 0.165, 0.18],
  gain: { row: 1.1, trench: 0.75, line: 4.6, store: 3.2 },
} as const;

/** The year painted on the field: days over which its front fades in, light left to the days not pointed at and
 * to the dark rows beside the one that is, how much of its colour the ground between two rows takes, and how long
 * the year takes to be painted. */
export const YEAR_FIELD = { frontDays: 9, rest: 0.78, edge: 0.08, edgeDays: 2, between: 0.8, revealSeconds: 4.5 } as const;

/** Air of a day whose weather layers are not published: a light westerly and the usual haze of the region. */
export const AIR = { windKmPerHour: [-14, 5], aod: 0.11,
  /** How much faster the wind goes at the height of the clouds than at 10 m, the only one published. */
  aloft: 2.4 } as const;

/** What the scene does by itself while someone looks at it, before it comes to rest. */
export const LIFE = {
  /** Seconds that the pulses go on after the last thing that happened. */
  seconds: 26,
  coverSeconds: 120,
  /** Seconds that they take to stop. */
  fade: 3,
  /** Frames per second when nothing but the pulses moves. */
  framesPerSecond: 30,
} as const;

/** Outline of the selected equipment. */
export const SELECTION = { colour: [0.95, 0.93, 0.88], edge: [0.02, 0.025, 0.07], halfPx: 3.4, aroundM: 1.6, liftM: 0.3 } as const;

/** Opening of a container: how high its shell goes, how much of it is left to see and how long it takes. */
export const OPENING = { liftM: 3.1, ghost: 0.16, seconds: 1.1 } as const;
