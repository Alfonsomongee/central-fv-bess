/**
 * Real PV + BESS hybridisation projects from BOE-B notices (ADR 0036), published by
 * `vega references export` as `references/boe_projects.json`. Only rows a person verified are in
 * the file; `candidates` says how many notices were read in total.
 */
import { create } from "zustand";
import { fetchJson } from "./http";
import { registryNumber, type Registry } from "./registry";

export interface PagedFigure {
  readonly value: number;
  readonly page: number;
}

export type EnergyBasis = "util" | "nominal" | "instalada" | "comienzo_de_vida";

export interface BoeProject {
  readonly id: string;
  readonly notice: string;
  readonly published_on: string;
  readonly pdf_url: string;
  readonly province: string;
  readonly municipality: string;
  readonly bess_name: string;
  readonly pv_name: string;
  readonly pv_mw: PagedFigure;
  readonly bess_mw: PagedFigure;
  readonly bess_mwh: PagedFigure & { readonly basis: EnergyBasis };
  readonly access_mw: PagedFigure | null;
  /** Who checked the row against the PDF, and when (ISO date). */
  readonly verified_by: string;
  readonly verified_on: string;
}

export interface BoeProjects {
  readonly candidates: number;
  readonly verified: number;
  readonly projects: readonly BoeProject[];
}

/** Comparison metrics: BESS power over the grid limit, and hours at rated power. */
export interface HybridMetrics {
  readonly bessOverAccess: number;
  /** True when the notice gives no access figure and the PV installed power stands in for it. */
  readonly accessIsPvProxy: boolean;
  readonly durationH: number;
}

export class BoeProjectsFormatError extends Error {
  override name = "BoeProjectsFormatError";
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function isFigure(v: unknown): v is PagedFigure {
  return isObject(v) && typeof v.value === "number" && v.value > 0 && Number.isInteger(v.page);
}

const PDF_URL = /^https:\/\/www\.boe\.es\/boe\/dias\/\d{4}\/\d{2}\/\d{2}\/pdfs\/BOE-B-\d{4}-\d+\.pdf$/;

export function parseBoeProjects(json: unknown): BoeProjects {
  if (!isObject(json) || typeof json.candidates !== "number" || !Array.isArray(json.projects)) {
    throw new BoeProjectsFormatError("boe_projects.json: unexpected shape");
  }
  for (const p of json.projects as unknown[]) {
    const ok =
      isObject(p) &&
      typeof p.id === "string" &&
      typeof p.pdf_url === "string" &&
      PDF_URL.test(p.pdf_url) &&
      isFigure(p.pv_mw) &&
      isFigure(p.bess_mw) &&
      isFigure(p.bess_mwh) &&
      (p.access_mw === null || isFigure(p.access_mw)) &&
      typeof p.verified_by === "string" &&
      typeof p.verified_on === "string";
    if (!ok) throw new BoeProjectsFormatError("boe_projects.json: bad project");
  }
  const projects = json.projects as BoeProject[];
  if (json.verified !== projects.length) throw new BoeProjectsFormatError("boe_projects.json: count mismatch");
  return { candidates: json.candidates, verified: projects.length, projects };
}

/**
 * A hybrid cannot inject more than the access granted to the original plant; when the notice
 * does not state that figure, the installed power of the existing PV plant is the closest bound
 * it gives, and the row says so.
 */
export function projectMetrics(p: BoeProject): HybridMetrics {
  const base = p.access_mw ?? p.pv_mw;
  return {
    bessOverAccess: p.bess_mw.value / base.value,
    accessIsPvProxy: p.access_mw === null,
    durationH: p.bess_mwh.value / p.bess_mw.value,
  };
}

/** The same metrics for the fictitious plant, from the registry. */
export function plantMetrics(reg: Registry): HybridMetrics {
  const bessMw = registryNumber(reg, "bess.power_mw");
  return {
    bessOverAccess: bessMw / registryNumber(reg, "poi.access_capacity_mw"),
    accessIsPvProxy: false,
    durationH: registryNumber(reg, "bess.energy_mwh") / bessMw,
  };
}

type Status = "idle" | "loading" | "ready" | "error";

interface BoeProjectsState {
  status: Status;
  error: string | null;
  data: BoeProjects | null;
  load: () => Promise<void>;
}

export const useBoeProjects = create<BoeProjectsState>()((set, get) => ({
  status: "idle",
  error: null,
  data: null,
  load: async () => {
    if (get().status === "loading" || get().status === "ready") return;
    set({ status: "loading", error: null });
    try {
      const json = await fetchJson(`${import.meta.env.BASE_URL}references/boe_projects.json`, {
        label: "boe_projects.json",
      });
      set({ status: "ready", data: parseBoeProjects(json), error: null });
    } catch (e) {
      set({ status: "error", error: e instanceof Error ? e.message : String(e) });
    }
  },
}));
