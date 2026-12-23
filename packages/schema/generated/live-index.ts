/* Generated from live-index.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * `index.json` of the live-runs branch: which real days can be opened (ADR 0014 and 0015).
 */
export interface LiveIndex {
  schema_version: 1;
  /**
   * When this publication was computed.
   */
  generated_utc: string;
  engine_version: string;
  timezone_display: string;
  runs: LiveRun[];
}
/**
 * One real day.
 */
export interface LiveRun {
  kind: "observed" | "today" | "scheduled";
  date: string;
  available: boolean;
  /**
   * Base name of the Parquet and the manifest, when available.
   */
  file?: string;
  run_id?: string;
  registry_hash?: string;
  topology_hash?: string;
  files?: RunFiles;
  /**
   * Why the day is not available.
   */
  reason?: string;
  error_type?: string;
  last_attempt?: FailedAttempt;
}
/**
 * The files of a day. Absent in files published before 2026-12-22.
 */
export interface RunFiles {
  parquet: PublishedFile;
  manifest: PublishedFile;
  context?: PublishedFile1;
}
/**
 * Lets a reader check that the files it got are the ones of this index.
 */
export interface PublishedFile {
  /**
   * Relative to the root of the branch.
   */
  path: string;
  sha256: string;
  bytes: number;
}
/**
 * Lets a reader check that the files it got are the ones of this index.
 */
export interface PublishedFile1 {
  /**
   * Relative to the root of the branch.
   */
  path: string;
  sha256: string;
  bytes: number;
}
/**
 * The last run failed and the files are those of an earlier one.
 */
export interface FailedAttempt {
  reason: string;
  error_type: string;
  failed_utc: string;
}
