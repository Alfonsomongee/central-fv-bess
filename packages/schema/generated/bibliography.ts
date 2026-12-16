/* Generated from bibliography.schema.json by json-schema-to-typescript. Do not edit: run pnpm schema:gen. */

/**
 * Kind of work; decides the IEEE layout.
 */
export type ReferenceType =
  "article" | "inproceedings" | "report" | "standard" | "legislation" | "notice" | "software" | "dataset" | "web";
/**
 * Section of the bibliography in the web (Cómo está hecho).
 */
export type Group = "normativa" | "modelos" | "datos" | "mercado";
/**
 * ok: the work is identified and reachable. missing: part of the reference could not be found. secondary: the work is cited through another source.
 */
export type Status = "ok" | "missing" | "secondary";

/**
 * data/bibliography/references.yaml: a mapping from reference id to reference (ADR 0033). Ids are lower case, digits and hyphens.
 */
export interface BibliographyFile {
  [k: string]: Reference;
}
export interface Reference {
  type: ReferenceType;
  group: Group;
  /**
   * "Family, I." for people, the full name for organisations. "et al." may close a truncated list.
   *
   * @minItems 1
   */
  authors: [string, ...string[]];
  year?: number | null;
  title: string;
  /**
   * Journal, proceedings, gazette or site.
   */
  container?: string | null;
  publisher?: string | null;
  volume?: string | null;
  issue?: string | null;
  /**
   * Page range or article number, as printed.
   */
  pages?: string | null;
  doi?: string | null;
  url: string;
  /**
   * Software version, commit or document revision.
   */
  version?: string | null;
  /**
   * Date of the consolidated text that the url points to (BOE).
   */
  consolidated_on?: string | null;
  published_on?: string | null;
  accessed: string;
  archive_url?: string | null;
  license?: string | null;
  status: Status;
  /**
   * True only if the bibliographic data were checked against verified_against. It does not mean that the work supports any figure.
   */
  verified: boolean;
  verified_against: string;
  notes?: string | null;
}
