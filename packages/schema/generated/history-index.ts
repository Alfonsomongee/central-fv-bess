/* Generated from history-index.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * `history/index.json`: where the quarters and the manifest of each archived day are (ADR 0044).
 */
export interface HistoryIndex {
  schema_version: 1;
  updated_utc: string;
  /**
   * Digest of every archive file, by its path relative to `history/`.
   */
  files: {
    [k: string]: ArchiveFile;
  };
  /**
   * The same for the files of `context/`. Apart, so that `files` keeps the two kinds of path it always had.
   */
  context_files?: {
    [k: string]: ArchiveFile;
  };
  /**
   * One entry per observed day, oldest first.
   */
  days: ArchivedDay[];
}
/**
 * Lets a reader check that the file it got is the one of this index.
 */
export interface ArchiveFile {
  sha256: string;
  bytes: number;
}
/**
 * One local day.
 */
export interface ArchivedDay {
  date_local: string;
  /**
   * A file of the day, or of the whole month once it is over (ADR 0037): then the day is the rows between its two local midnights.
   */
  parquet: string;
  /**
   * A manifest, or the manifests of the month by date. Null for days archived before 2026-12-22.
   */
  manifest: string | null;
  /**
   * Air and intraday prices of the day (`day-context.schema.json`). Absent in days archived before ADR 0047.
   */
  context?: string;
}
