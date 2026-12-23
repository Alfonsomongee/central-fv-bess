/**
 * Purely visual parameters of the scene: how the place looks, never how the plant behaves. None of them is
 * shown as a figure. Dimensions of the plant come from the layout and the registry; colours of the
 * interface from `@vega/ui-tokens`. Reflectances are linear RGB.
 */
export const CLOUD_LAYERS = {
  /** Cumulus: billows of a few kilometres. */
  low: { heightKm: 1.6, periodKm: 21, stretch: 1, opacity: 5.5, softness: 0.2, drift: 1 },
  /** Altocumulus: ripples of a few hundred metres. */
  mid: { heightKm: 4.2, periodKm: 26, stretch: 1.6, opacity: 2.2, softness: 0.3, drift: 1.6 },
  /** Cirrus: long fibres, thin enough to let the sun through. */
  high: { heightKm: 9.5, periodKm: 90, stretch: 5, opacity: 0.6, softness: 0.55, drift: 2.6 },
} as const;

/** Chroma that two narrow bands of the sky model lose against the broad primaries of a screen. */
export const SKY_CHROMA = 1.3;

export const EXPOSURE = {
  /** Mid grey of the picture at noon. */
  key: 0.2,
  /** Below 1 the night stays darker than the day, as the eye remembers it. */
  adaptation: 0.87,
  /** How much the lens closes when it looks at a bright sky, 0 to 1. */
  lens: 0.62,
} as const;

/** Irradiances with the sun above the atmosphere = 1. */
export const NIGHT = {
  /** Full moon over sun, both outside the atmosphere. */
  fullMoon: 2.5e-6,
  /** Airglow and starlight of a rural sky. */
  airglow: [0.55e-9, 0.75e-9, 1.25e-9],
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

export const RELIEF = {
  /** Height of the gentle waves of the ground that the rows follow, in metres. */
  amplitudeM: 5.2,
} as const;

export const SOIL = {
  earth: [0.3, 0.185, 0.1],
  earthPale: [0.43, 0.31, 0.19],
  dryGrass: [0.43, 0.335, 0.165],
  greenGrass: [0.105, 0.135, 0.04],
  gravel: [0.36, 0.315, 0.255],
  scrub: [0.06, 0.066, 0.032],
} as const;

export const GLASS = {
  cell: [0.0065, 0.0095, 0.02],
  gap: [0.03, 0.034, 0.042],
  frame: [0.42, 0.43, 0.44],
  back: [0.16, 0.17, 0.18],
  dust: [0.42, 0.33, 0.22],
  dustCover: 0.035,
  /** Reflectance of the coated glass seen head-on. */
  f0: 0.025,
  /** Tilt of each module inside its clamps, in radians: what breaks the mirror of a row. */
  moduleTilt: 0.0045,
  /** Pointing error of each tracker, in radians. */
  trackerTilt: 0.008,
} as const;

export const POST = { samples: 4, bloom: 0.09, bloomRadius: 0.65, bloomThreshold: 1.1, saturation: 1.2, contrast: 1.22, vignette: 0.16 } as const;
