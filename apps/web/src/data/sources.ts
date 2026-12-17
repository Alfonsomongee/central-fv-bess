/**
 * Bibliography and figure trace published by the engine (ADR 0033, phase 2.4):
 * `bibliography/bibliography.json` (`vega bibliography export`) and `runs/trace.json`
 * (`vega trace export`). Both are read lazily, only when a source panel or the bibliography opens.
 */
import { create } from "zustand";
import { fetchJson } from "./http";

export type ReferenceParts = readonly [before: string, italic: string, after: string];

export interface BibReference {
  readonly id: string;
  readonly group: "normativa" | "modelos" | "datos" | "mercado";
  readonly status: "ok" | "missing" | "secondary";
  readonly verified: boolean;
  readonly url: string;
  readonly archive_url: string | null;
  readonly es: ReferenceParts;
  readonly en: ReferenceParts;
  readonly cited_by: readonly string[];
}

export interface Coverage {
  readonly parameters: number;
  readonly sourced: number;
  readonly sourced_cited: number;
  readonly sourced_verified: number;
  readonly illustrative: number;
  readonly illustrative_explained: number;
  readonly references: number;
  readonly references_verified: number;
}

export interface Bibliography {
  readonly registryHash: string;
  readonly coverage: Coverage;
  readonly references: readonly BibReference[];
  readonly byId: ReadonlyMap<string, BibReference>;
}

export interface TraceCode {
  readonly name: string;
  readonly path: string;
  readonly url: string;
}

export interface FigureTrace {
  readonly run: string;
  readonly code: readonly TraceCode[];
  readonly parameter_prefixes: readonly string[];
  readonly cites: readonly string[];
}

export interface Trace {
  readonly commit: string;
  readonly runs: Readonly<Record<string, { readonly artifact: string; readonly registry_hash: string | null }>>;
  readonly figures: Readonly<Record<string, FigureTrace>>;
}

export class SourcesFormatError extends Error {
  override name = "SourcesFormatError";
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

export function parseBibliography(json: unknown): Bibliography {
  if (!isObject(json) || typeof json.registry_hash !== "string" || !Array.isArray(json.references) || !isObject(json.coverage)) {
    throw new SourcesFormatError("bibliography.json: unexpected shape");
  }
  for (const r of json.references as unknown[]) {
    const ok =
      isObject(r) &&
      typeof r.id === "string" &&
      typeof r.url === "string" &&
      Array.isArray(r.es) &&
      r.es.length === 3 &&
      Array.isArray(r.en) &&
      r.en.length === 3;
    if (!ok) throw new SourcesFormatError("bibliography.json: bad reference");
  }
  const references = json.references as BibReference[];
  return {
    registryHash: json.registry_hash,
    coverage: json.coverage as unknown as Coverage,
    references,
    byId: new Map(references.map((r) => [r.id, r])),
  };
}

export function parseTrace(json: unknown): Trace {
  if (!isObject(json) || typeof json.commit !== "string" || !/^[0-9a-f]{40}$/.test(json.commit)) {
    throw new SourcesFormatError("trace.json: commit missing");
  }
  if (!isObject(json.figures) || !isObject(json.runs)) throw new SourcesFormatError("trace.json: figures missing");
  const figures = json.figures as Record<string, FigureTrace>;
  for (const [id, f] of Object.entries(figures)) {
    for (const c of f.code) {
      if (!c.url.includes(`/blob/${json.commit}/`)) throw new SourcesFormatError(`trace.json: ${id} is not pinned`);
    }
  }
  return { commit: json.commit, runs: json.runs as Trace["runs"], figures };
}

/** Works matching a free-text query on id, formatted text or citing registry key. */
export function filterReferences(refs: readonly BibReference[], query: string, locale: "es" | "en"): BibReference[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...refs];
  return refs.filter((r) =>
    [r.id, r[locale].join(""), ...r.cited_by].some((s) => s.toLowerCase().includes(q)),
  );
}

type Status = "idle" | "loading" | "ready" | "error";

interface SourcesState {
  status: Status;
  error: string | null;
  bibliography: Bibliography | null;
  trace: Trace | null;
  load: () => Promise<void>;
}

export const useSources = create<SourcesState>()((set, get) => ({
  status: "idle",
  error: null,
  bibliography: null,
  trace: null,
  load: async () => {
    if (get().status === "loading" || get().status === "ready") return;
    set({ status: "loading", error: null });
    try {
      const [bib, trace] = await Promise.all([
        fetchJson(`${import.meta.env.BASE_URL}bibliography/bibliography.json`, { label: "bibliography/bibliography.json" }),
        fetchJson(`${import.meta.env.BASE_URL}runs/trace.json`, { label: "runs/trace.json" }),
      ]);
      set({ status: "ready", bibliography: parseBibliography(bib), trace: parseTrace(trace), error: null });
    } catch (e) {
      set({ status: "error", error: e instanceof Error ? e.message : String(e) });
    }
  },
}));
