import { formatNumber, formatQuantity } from "@vega/units";
import type { ReactNode } from "react";
import { registryNumber, type Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { valueAt } from "../data/store";
import { useLocale, useMessages } from "../i18n";
import { counterfactualActive, useStoryStore } from "./storyStore";

/** Below this magnitude (MW) a power is read as zero: rounding noise of the dispatch. */
const POWER_DEADBAND_MW = 0.05;

export type BessState = "charge" | "discharge" | "idle";

/** Sign convention (CLAUDE.md rule 4): `p_bess_mw > 0` discharges. */
export function bessState(pBessMw: number): BessState {
  if (pBessMw > POWER_DEADBAND_MW) return "discharge";
  if (pBessMw < -POWER_DEADBAND_MW) return "charge";
  return "idle";
}

/** Context shown next to the PV value: the AC power available when part of it is not used. */
export function pvUnusedMw(pPvMw: number, pAvailableMw: number): number {
  const unused = pAvailableMw - pPvMw;
  return unused > POWER_DEADBAND_MW ? unused : 0;
}

/** Thin SoC range bar (DESIGN §4: a range, not a gauge): 0–100 % with the operating window marked. */
function SocBar({ soc, min, max }: { soc: number; min: number; max: number }) {
  const clamp = (v: number) => Math.min(100, Math.max(0, v));
  return (
    <span className="values__range" aria-hidden="true">
      <span className="values__range-window" style={{ left: `${String(clamp(min))}%`, width: `${String(clamp(max) - clamp(min))}%` }} />
      <span className="values__range-fill" style={{ width: `${String(clamp(soc))}%` }} />
    </span>
  );
}

/**
 * The five values of the main view (PRODUCT §3.6, §5), at the current time step. Each carries its
 * context (DESIGN §4): PV against the AC power available when some is curtailed, the battery with
 * its state and its SoC inside the operating window, the POI against its access limit and, when the
 * plant imports, what that import is. On the «Sin batería» side of the comparator (PRODUCT §5) PV and
 * POI come from the counterfactual series, the battery reads as stopped, and every changed row
 * says «contrafactual» so a cropped screenshot cannot pass it off as plant operation.
 */
export function StoryValues({ run, registry, step }: { run: RunData; registry: Registry; step: number }) {
  const t = useMessages();
  const locale = useLocale();
  const cf = useStoryStore(counterfactualActive);
  const q = (v: number, unit: Parameters<typeof formatQuantity>[1], digits = 0) =>
    formatQuantity(v, unit, { digits, locale });
  const limit = registryNumber(registry, "poi.access_capacity_mw");
  const socMin = registryNumber(registry, "bess.soc_min_pct");
  const socMax = registryNumber(registry, "bess.soc_max_pct");

  const pPv = valueAt(run, cf ? "pv_only_p_pv_mw" : "p_pv_mw", step);
  const unused = pvUnusedMw(pPv, valueAt(run, "p_pv_ac_available_mw", step));
  const pBess = valueAt(run, "p_bess_mw", step);
  const soc = valueAt(run, "soc_pct", step);
  const state = bessState(pBess);
  const pPoi = valueAt(run, cf ? "pv_only_p_poi_mw" : "p_poi_mw", step);
  const tagCf = (ctx: string | undefined) =>
    cf ? (ctx === undefined ? t.valueCounterfactual : `${ctx} · ${t.valueCounterfactual}`) : ctx;
  const stateLabel = { charge: t.valueBessCharging, discharge: t.valueBessDischarging, idle: t.valueBessIdle }[state];

  const rows: { label: string; value: ReactNode; context?: ReactNode }[] = [
    {
      label: t.valuePv,
      value: q(pPv, "MW", 1),
      context: tagCf(unused > 0 ? t.valuePvUnused.replace("{mw}", q(unused, "MW", 1)) : undefined),
    },
    cf
      ? { label: t.valueBess, value: t.valueBessOffline, context: t.valueCounterfactual }
      : {
          label: t.valueBess,
          value: (
            <>
              {q(pBess, "MW", 1)} · {q(soc, "%", 0)} <SocBar soc={soc} min={socMin} max={socMax} />
            </>
          ),
          context: stateLabel,
        },
    {
      label: t.valuePoi,
      value: `${formatNumber(pPoi, { digits: 1, locale })} / ${q(limit, "MW", 0)}`,
      // The counterfactual has no BESS auxiliaries: a small import there is the plant's own losses
      // (no-load losses of the transformers that stay energised).
      context: tagCf(pPoi < -POWER_DEADBAND_MW ? (cf ? t.valuePoiImportLosses : t.valuePoiImport) : undefined),
    },
    {
      label: t.valuePrice,
      value: formatQuantity(valueAt(run, "price_es_eur_per_mwh", step), "€/MWh", { digits: 2, locale }),
    },
    { label: t.valueTime, value: run.localTime[step] ?? "" },
  ];
  return (
    <dl className="values" aria-label={t.valuesLabel}>
      {rows.map(({ label, value, context }) => (
        <div className="values__item" key={label}>
          <dt className="values__label">{label}</dt>
          <dd className="values__value">
            {value}
            {context !== undefined && <span className="values__context">{context}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
