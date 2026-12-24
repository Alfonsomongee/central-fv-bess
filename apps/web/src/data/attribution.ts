/**
 * Credits written at the top of every file the visitor downloads (ADR 0028,
 * `docs/DATA_LICENSES.md`). Third-party data keep their own licence: none of it is relicensed
 * under the repository's Apache-2.0 / CC BY 4.0.
 */
export interface DataSource {
  readonly name: string;
  readonly url: string;
  readonly provides: string;
  readonly license: string;
  /** Wording the licence asks to show with the data. */
  readonly attribution: string;
}

export const PLANT_NOTICE = "Planta Híbrida Vega del Guadiana: fictional plant; simulated results.";

export const CC_BY_URL = "https://creativecommons.org/licenses/by/4.0/";

export const OPEN_METEO: DataSource = {
  name: "Open-Meteo",
  url: "https://open-meteo.com/",
  provides: "weather input, processed by this project",
  license: `CC BY 4.0 (${CC_BY_URL}); free API, non-commercial use`,
  attribution: "Weather data by Open-Meteo.com (https://open-meteo.com/)",
};

export const OMIE: DataSource = {
  name: "OMIE",
  url: "https://www.omie.es/",
  provides: "day-ahead prices (Spain); revenues are computed from them by this project",
  license: "free use citing the source (https://www.omie.es/es/aviso-legal)",
  attribution: "Fuente: OMIE (https://www.omie.es/)",
};

/** Real days of the ledger: satellite irradiance and forecast weather (ADR 0014). */
export const LEDGER_SOURCES: readonly DataSource[] = [
  {
    ...OPEN_METEO,
    attribution: `${OPEN_METEO.attribution}; satellite irradiance from EUMETSAT products`,
  },
  OMIE,
];

/** The real year: ERA5 / IFS archive (ADR 0020), so the Copernicus acknowledgement applies. */
export const YEAR_SOURCES: readonly DataSource[] = [
  OPEN_METEO,
  {
    name: "Copernicus C3S (ERA5)",
    url: "https://cds.climate.copernicus.eu/licences/cc-by",
    provides: "reanalysis behind the weather input",
    license: "CC BY 4.0",
    attribution:
      "Contains modified Copernicus Climate Change Service information 2026. Neither the European Commission nor ECMWF is responsible for any use that may be made of the Copernicus information or data it contains.",
  },
  OMIE,
];

/** What the scene shows around the plant (`docs/DATA_LICENSES.md`). */
export const PLACE_SOURCES = {
  terrain: { attribution: "Obra derivada de MDT25 CC-BY 4.0 scne.es", url: "https://www.scne.es" },
  stars: { attribution: "Wikidata, CC0", url: "https://www.wikidata.org/wiki/Wikidata:Licensing" },
  textures: { attribution: "Poly Haven, CC0", url: "https://polyhaven.com/license" },
} as const;

/** `#` comment lines that precede the CSV header row. */
export function csvCredits(sources: readonly DataSource[]): string[] {
  return [
    `# ${PLANT_NOTICE}`,
    ...sources.map((s) => `# ${s.attribution}. Licence: ${s.license}. Use: ${s.provides}.`),
  ];
}
