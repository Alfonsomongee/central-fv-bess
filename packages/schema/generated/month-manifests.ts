/* Generated from month-manifests.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * `history/months/<month>.manifests.json`: the manifests of a month that is over.
 */
export interface MonthManifests {
  schema_version: 1;
  month: string;
  /**
   * Manifest of each day, by local date.
   */
  days: {
    /**
     * Same contract as run-manifest.schema.json.
     */
    [k: string]: {
      [k: string]: unknown;
    };
  };
}
