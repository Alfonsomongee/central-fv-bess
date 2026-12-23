/* Generated from year-raster.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * `runs/year-raster.json`: how to read `runs/year-raster.bin`, the published year by quarters of an hour (ADR 0047).
 */
export interface YearRaster {
  schema_version: 1;
  fictional_plant_disclaimer: string;
  engine_version: string;
  registry_hash: string;
  /**
   * The daily table that these quarters add up to.
   */
  year: {
    file: string;
    /**
     * Of its `dates` and `days`, as compact JSON.
     */
    table_sha256: string;
    period_start_local: string;
    period_end_local: string;
  };
  /**
   * The file is a gzip stream of its own, whatever the server does.
   */
  binary: {
    file: string;
    compression: "gzip";
    /**
     * Of the bytes once decompressed.
     */
    raw_sha256: string;
    raw_bytes: number;
    dtype: "int16";
    byte_order: "little";
    nodata: -32768;
    /**
     * From the slowest index to the fastest.
     *
     * @minItems 3
     * @maxItems 3
     */
    order: ["signal" | "day" | "quarter", "signal" | "day" | "quarter", "signal" | "day" | "quarter"];
    /**
     * @minItems 3
     * @maxItems 3
     */
    shape: [number, number, number];
  };
  time: {
    timezone: string;
    quarter_min: 15;
    /**
     * What a column is.
     */
    columns: string;
    dst_days: DstDay[];
  };
  /**
   * In the order of the first index.
   *
   * @minItems 1
   */
  signals: [RasterSignal, ...RasterSignal[]];
}
/**
 * A day whose clock changes.
 */
export interface DstDay {
  date_local: string;
  day_index: number;
  quarters: 92 | 100;
  /**
   * Columns of 02:00 to 02:45.
   *
   * @minItems 1
   */
  columns: [number, ...number[]];
  /**
   * Day of 100 quarters: the raster has the first 02:00 to 02:45 and this has the second one, by signal and quantised the same way. Null in the day of 92, whose columns are `nodata`.
   */
  second_pass: {
    /**
     * @minItems 1
     */
    [k: string]: [number, ...number[]];
  } | null;
}
/**
 * value = offset + scale * integer.
 */
export interface RasterSignal {
  key: string;
  unit: string;
  description: string;
  scale: number;
  offset: number;
  /**
   * Of the year, before quantising.
   */
  min: number;
  /**
   * Of the year, before quantising.
   */
  max: number;
  /**
   * Largest quantisation error found; never above half a `scale`.
   */
  max_error: number;
}
