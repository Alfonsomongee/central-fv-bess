import type { Messages } from "../i18n";
import type { ParameterKind } from "./howItWorks";

export function kindLabel(kind: ParameterKind, t: Messages): string {
  if (kind === "normative") return t.hiwKindNormative;
  if (kind === "market") return t.hiwKindMarket;
  if (kind === "design") return t.hiwKindDesign;
  return t.hiwKindIllustrative;
}
