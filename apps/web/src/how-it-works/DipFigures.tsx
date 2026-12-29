/** Response of the battery to a voltage dip on two grids (ADR 0030): three charts on one clock, and its figures. */
import { color } from "@vega/ui-tokens";
import { formatNumber, formatQuantity, type Unit } from "@vega/units";
import { useMemo } from "react";
import { LineChart, type ChartLine } from "../charts/LineChart";
import type { DipPair, DipRun } from "../data/gridServices";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { ScrollBox } from "../tables/ScrollBox";
import { Limits } from "./Limits";

const SYNC_KEY = "vega-dip";

export function DipFigures({ dips: { normal, weak } }: { readonly dips: DipPair }) {
  const t = usePageMessages();
  const locale = useLocale();
  const x = useMemo(
    () => ({
      values: normal.t,
      label: t.gsDipAxis,
      digits: 1,
      read: (s: number) => formatQuantity(s, "s", { digits: 3, locale, signDisplay: "exceptZero" }),
    }),
    [normal, t, locale],
  );
  const lines = useMemo(() => {
    const pair = (of: (run: DipRun) => readonly number[]): ChartLine[] => [
      { label: t.gsDipNormal, values: of(normal), stroke: color.textPrimary, line: "solid" },
      { label: t.gsDipWeak, values: of(weak), stroke: color.textSecondary, line: "dashed" },
    ];
    const profile: ChartLine = {
      label: t.gsDipEnvelope,
      values: normal.envelope,
      stroke: color.controlRoomNormal,
      line: "dotted",
    };
    return {
      v: [...pair((run) => run.v), profile],
      p: pair((run) => run.p),
      q: pair((run) => run.q),
    };
  }, [normal, weak, t]);

  const chart = { x, height: 170, hint: t.gsDipHint, locale, syncKey: SYNC_KEY } as const;
  const { fault } = normal.manifest;
  const words = {
    duration: formatQuantity((fault.clear_s - fault.time_s) * 1000, "ms", { digits: 0, locale }),
    power: formatQuantity(normal.manifest.kpis.p_before_mw, "MW", { digits: 0, locale }),
    scr: formatNumber(normal.manifest.scr_ratio, { digits: 1, locale }),
    scrWeak: formatNumber(weak.manifest.scr_ratio, { digits: 1, locale }),
  };
  const lead = t.gsDipLead
    .replace("{duration}", words.duration)
    .replace("{power}", words.power)
    .replace("{scrWeak}", words.scrWeak)
    .replace("{scr}", words.scr);

  return (
    <>
      <p className="hiw-p">{lead}</p>
      <LineChart {...chart} title={t.gsDipVoltage} unit="pu" digits={3} axisDigits={1} lines={lines.v} />
      <p className="hiw-note">{t.gsDipEnvelopeNote}</p>
      <LineChart {...chart} title={t.gsDipActive} unit="MW" digits={1} lines={lines.p} />
      <LineChart {...chart} title={t.gsDipReactive} unit="Mvar" digits={1} lines={lines.q} />
      <DipTable normal={normal} weak={weak} />
      <Limits
        items={[
          t.gsDipLimitRms,
          t.gsDipLimitProtections,
          t.gsDipLimitTest,
          t.gsDipLimitOvervoltage,
          t.gsDipLimitBalanced,
          t.gsDipLimitGfm,
        ]}
      />
    </>
  );
}

function DipTable({ normal, weak }: DipPair) {
  const t = usePageMessages();
  const locale = useLocale();
  type Kpis = DipRun["manifest"]["kpis"];
  type Checks = DipRun["manifest"]["validation_checks"];
  const limit = (of: (checks: Checks) => boolean, inside = t.gsCheckInside, outside = t.gsCheckOutside) =>
    of(normal.manifest.validation_checks) && of(weak.manifest.validation_checks) ? inside : outside;
  const rows: readonly {
    readonly label: string;
    readonly value: (k: Kpis) => number | null;
    readonly unit: Unit;
    readonly digits: number;
    readonly check: string;
  }[] = [
    {
      label: t.gsDipResidual,
      value: (k) => k.v_poi_residual_pu,
      unit: "pu",
      digits: 3,
      check: limit((c) => c.inside_ride_through_profile, t.gsCheckProfile, t.gsCheckOutsideProfile),
    },
    {
      label: t.gsDipIq,
      value: (k) => k.iq_during_fault_mean_pu,
      unit: "pu",
      digits: 3,
      check: limit((c) => c.settled_inside_band),
    },
    {
      label: t.gsDipResponse,
      value: (k) => k.iq_response_time_ms,
      unit: "ms",
      digits: 1,
      check: limit((c) => c.response_time_within_limit),
    },
    { label: t.gsDipCurrent, value: (k) => k.i_max_pu, unit: "pu", digits: 3, check: limit((c) => c.current_within_limit) },
    {
      label: t.gsDipRecovery,
      value: (k) => k.p_recovery_after_voltage_s,
      unit: "s",
      digits: 3,
      check: limit((c) => c.active_power_recovery_within_limit),
    },
    { label: t.gsDipOvervoltage, value: (k) => k.v_poi_max_after_clear_pu, unit: "pu", digits: 3, check: t.gsCheckNotValidated },
    { label: t.gsDipOvervoltageTime, value: (k) => k.v_poi_above_v_max_ms, unit: "ms", digits: 0, check: t.gsCheckNotValidated },
  ];
  const cell = (value: number | null, unit: Unit, digits: number) =>
    value === null ? "—" : formatQuantity(value, unit, { digits, locale });
  return (
    <ScrollBox className="hiw-table-wrap" label={t.gsDipTableLabel}>
      <table className="hiw-table">
        <thead>
          <tr>
            <th scope="col">{t.gsColQuantity}</th>
            <th scope="col">{t.gsDipNormal}</th>
            <th scope="col">{t.gsDipWeak}</th>
            <th scope="col">{t.gsColCheck}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row">{row.label}</th>
              <td className="hiw-mono">{cell(row.value(normal.manifest.kpis), row.unit, row.digits)}</td>
              <td className="hiw-mono">{cell(row.value(weak.manifest.kpis), row.unit, row.digits)}</td>
              <td>{row.check}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollBox>
  );
}
