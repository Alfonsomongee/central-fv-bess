/** Potential income of the voltage control and the reactive power the plant can give (ADR 0031). */
import { color } from "@vega/ui-tokens";
import { formatQuantity, type Unit } from "@vega/units";
import type { VoltageControl } from "@vega/schema/voltage-control";
import { useMemo } from "react";
import { LineChart, type ChartLine } from "../charts/LineChart";
import { PairedBars, type BarPair } from "../charts/PairedBars";
import { pqLimits, revenueRange } from "../data/gridServices";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { ScrollBox } from "../tables/ScrollBox";
import { Limits } from "./Limits";

export function VoltageControlFigures({ control }: { readonly control: VoltageControl }) {
  const t = usePageMessages();
  const locale = useLocale();
  const eur = (v: number) => formatQuantity(v, "€", { digits: 0, locale });
  const tr = revenueRange(control, "tr");
  const fixed = revenueRange(control, "fixed");
  const lead = Object.entries({
    tr: eur(control.totals.tr.net_eur),
    fixed: eur(control.totals.fixed.net_eur),
    offset: formatQuantity(tr.offsetPu, "pu", { digits: 3, locale }),
    trMin: eur(tr.min),
    trMax: eur(tr.max),
    fixedMin: eur(fixed.min),
    fixedMax: eur(fixed.max),
  }).reduce((text, [name, value]) => text.replace(`{${name}}`, value), t.gsVcLead);

  return (
    <>
      <p className="grid-services__label figure--illustrative">{t.gsVcLabel}</p>
      <p className="hiw-p">{lead}</p>
      <MonthlyIncome control={control} />
      <h4 className="grid-services__h4">{t.gsPqHeading}</h4>
      <ReactiveRange control={control} />
      <Limits
        items={[
          t.gsVcLimitSetpoint,
          t.gsVcLimitRules,
          t.gsVcLimitPerfect,
          t.gsVcLimitCost,
          t.gsVcLimitDispatch,
        ]}
      />
    </>
  );
}

function MonthlyIncome({ control: { months, totals } }: { readonly control: VoltageControl }) {
  const t = usePageMessages();
  const locale = useLocale();
  const eur = (v: number) => formatQuantity(v, "€", { digits: 0, locale });
  const monthName = (month: string, form: "short" | "long") =>
    new Intl.DateTimeFormat(locale, { month: form, timeZone: "UTC", ...(form === "long" ? { year: "numeric" } : {}) }).format(
      new Date(`${month}-01T00:00:00Z`),
    );
  const pairs = months.tr.flatMap((tr, i): BarPair[] => {
    const fixed = months.fixed[i];
    if (!fixed) return [];
    return [
      {
        id: tr.month,
        tick: monthName(tr.month, "short"),
        first: tr.net_eur,
        second: fixed.net_eur,
        detail: `${monthName(tr.month, "long")}, ${t.gsVcTr} ${eur(tr.net_eur)}, ${t.gsVcFixed} ${eur(fixed.net_eur)}`,
      },
    ];
  });
  // Two decimals: the terms of a row add up to its income on screen.
  const exact = (v: number) => formatQuantity(v, "€", { digits: 2, locale });
  const columns = [t.gsVcColVariable, t.gsVcColFixedTerm, t.gsVcColLosses, t.gsVcColNet];
  const cells = (m: VoltageControl["totals"]["tr"]) => [m.variable_eur, m.fixed_eur, -m.loss_cost_eur, m.net_eur];
  return (
    <>
      <PairedBars pairs={pairs} format={eur} firstLabel={t.gsVcTr} secondLabel={t.gsVcFixed} hint={t.yearBarsHint} label={t.gsVcChart} />
      <details className="year-more">
        <summary>{t.gsVcTable}</summary>
        {([["tr", t.gsVcTr], ["fixed", t.gsVcFixed]] as const).map(([modality, name]) => (
          <ScrollBox key={modality} className="hiw-table-wrap" label={name}>
            <table className="hiw-table">
              <caption className="grid-services__caption">{name}</caption>
              <thead>
                <tr>
                  <th scope="col">{t.gsVcColMonth}</th>
                  {columns.map((column) => (
                    <th key={column} scope="col">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {months[modality].map((m) => (
                  <Row key={m.month} name={monthName(m.month, "long")} cells={cells(m).map(exact)} />
                ))}
                <Row name={t.gsVcYear} cells={cells(totals[modality]).map(exact)} />
              </tbody>
            </table>
          </ScrollBox>
        ))}
      </details>
    </>
  );
}

function ReactiveRange({ control }: { readonly control: VoltageControl }) {
  const t = usePageMessages();
  const locale = useLocale();
  const mandatory = control.q_obligatory_mvar;
  const limits = useMemo(() => pqLimits(control), [control]);
  const q = (v: number, unit: Unit = "Mvar") => formatQuantity(v, unit, { digits: 1, locale });
  const x = useMemo(
    () => ({
      values: limits.map((l) => l.p),
      label: t.gsPqAxis,
      digits: 0,
      read: (p: number) => `${t.gsPqActive} ${formatQuantity(p, "MW", { digits: 0, locale })}`,
    }),
    [limits, t, locale],
  );
  const lines = useMemo<ChartLine[]>(
    () => [
      { label: t.gsPqInject, values: limits.map((l) => l.inject), stroke: color.textPrimary, line: "solid" },
      { label: t.gsPqAbsorb, values: limits.map((l) => l.absorb), stroke: color.textSecondary, line: "solid" },
    ],
    [limits, t],
  );
  const levels = useMemo(
    () => ({ label: t.gsPqMandatory, values: [mandatory, -mandatory], stroke: color.controlRoomNormal }),
    [mandatory, t],
  );
  return (
    <>
      <p className="hiw-p">{t.gsPqLead.replace("{q}", formatQuantity(mandatory, "Mvar", { digits: 0, locale }))}</p>
      <LineChart title={t.gsPqChart} unit="Mvar" digits={1} x={x} lines={lines} levels={levels} height={220} hint={t.gsPqHint} locale={locale} />
      <details className="year-more">
        <summary>{t.gsPqTable}</summary>
        <ScrollBox className="hiw-table-wrap" label={t.gsPqTable}>
          <table className="hiw-table">
            <thead>
              <tr>
                <th scope="col">{t.gsPqActive}</th>
                <th scope="col">{t.gsPqInject}</th>
                <th scope="col">{t.gsPqAbsorb}</th>
              </tr>
            </thead>
            <tbody>
              {limits.map((l) => (
                <Row key={l.p} name={q(l.p, "MW")} cells={[q(l.inject), q(l.absorb)]} />
              ))}
            </tbody>
          </table>
        </ScrollBox>
      </details>
    </>
  );
}

function Row({ name, cells }: { readonly name: string; readonly cells: readonly string[] }) {
  return (
    <tr>
      <th scope="row">{name}</th>
      {cells.map((cell, i) => (
        <td key={i} className="hiw-mono">
          {cell}
        </td>
      ))}
    </tr>
  );
}
