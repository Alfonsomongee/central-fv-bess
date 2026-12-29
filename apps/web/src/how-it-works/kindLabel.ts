import type { PageMessages } from "../i18n/pages";
import type { ParameterKind } from "./howItWorks";

export function kindLabel(kind: ParameterKind, t: PageMessages): string {
  if (kind === "normative") return t.hiwKindNormative;
  if (kind === "market") return t.hiwKindMarket;
  if (kind === "design") return t.hiwKindDesign;
  return t.hiwKindIllustrative;
}
