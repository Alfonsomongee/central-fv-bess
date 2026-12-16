/** Registry published by `vega registry export` (apps/web/public/registry/registry.json). */

export interface RegistryParameter {
  readonly value: number | string | boolean;
  readonly unit: string;
  readonly kind: "normative" | "market" | "design" | "illustrative";
  readonly verified: boolean;
  readonly source: string;
  readonly source_url: string | null;
  readonly decided_in: string | null;
  /** Bibliography ids (ADR 0033); absent in registries exported before it. */
  readonly cites?: readonly string[];
  readonly locator?: string | null;
  readonly rationale?: string | null;
}

export interface Registry {
  readonly registryHash: string;
  readonly parameters: Readonly<Record<string, RegistryParameter>>;
}

export class RegistryFormatError extends Error {
  override name = "RegistryFormatError";
}

export function parseRegistry(json: unknown): Registry {
  if (typeof json !== "object" || json === null) throw new RegistryFormatError("registry must be an object");
  const d = json as Record<string, unknown>;
  if (typeof d.registry_hash !== "string") throw new RegistryFormatError("registry_hash missing");
  const params = d.parameters;
  if (typeof params !== "object" || params === null) throw new RegistryFormatError("parameters missing");
  return { registryHash: d.registry_hash, parameters: params as Record<string, RegistryParameter> };
}

/** Numeric value of a registry key; throws if it is missing or not a number. */
export function registryNumber(reg: Registry, key: string): number {
  const v = reg.parameters[key]?.value;
  if (typeof v !== "number") throw new RegistryFormatError(`registry ${key} is not a number`);
  return v;
}

export async function loadRegistry(url = `${import.meta.env.BASE_URL}registry/registry.json`): Promise<Registry> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`registry: HTTP ${String(res.status)}`);
  return parseRegistry(await res.json());
}
