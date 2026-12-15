/**
 * The four labels the 3D interior of a battery block needs before it is offered (backlog T23): what the
 * cells, the power conversion, the cooling and the fire protection are. Each one must be backed by a
 * registry parameter with a source, so its text can link to it; until all four are, «Ver interior 3D» is
 * not shown instead of showing an interior with unexplained parts (rule 1 and rule 2 of CLAUDE.md).
 *
 * The fire protection has no parameter: the registry only holds a spacing that says «Sin fuente».
 * To bring the interior back, add a sourced parameter for it (see docs/OPEN_QUESTIONS.md) and put its
 * key here.
 */
import type { Registry } from "../data/registry";

export interface CutawayLabelSpec {
  readonly id: "cells" | "power-conversion" | "cooling" | "fire-protection";
  /** Registry key the label's text and link come from; `null` while there is none. */
  readonly registryKey: string | null;
}

export const CUTAWAY_LABELS: readonly CutawayLabelSpec[] = [
  { id: "cells", registryKey: "bess.chemistry_code" },
  { id: "power-conversion", registryKey: "bess.container_power_mw" },
  { id: "cooling", registryKey: "bess.cell_temp_nominal_c" },
  { id: "fire-protection", registryKey: null },
];

/** True when every label has a registry parameter that exists and states a source. */
export function cutawayLabelsSourced(registry: Registry, labels: readonly CutawayLabelSpec[] = CUTAWAY_LABELS): boolean {
  return labels.every((label) => {
    if (label.registryKey === null) return false;
    const parameter = registry.parameters[label.registryKey];
    return parameter !== undefined && parameter.source.trim() !== "" && !/^sin fuente/i.test(parameter.source.trim());
  });
}
