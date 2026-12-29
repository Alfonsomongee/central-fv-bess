/** Forecast against available PV energy, day by day (ADR 0043). It draws no conclusion from a short sample. */
import { formatNumber, formatQuantity, type Unit } from "@vega/units";
import { useMemo } from "react";
import { comparedDays, exclusions, loadForecastSkill, type ExclusionReason, type ForecastSkill } from "../data/forecastSkill";
import { formatDay } from "../data/localDate";
import { useRemote } from "../data/useRemote";
import { RetryNote } from "../errors/RetryNote";
import { useLocale } from "../i18n";
import { usePageMessages, type PageMessages } from "../i18n/pages";
import { ADR_SKILL_HREF } from "./adrLinks";
import { shortDay } from "./format";
import { PairedBars, type BarPair } from "../charts/PairedBars";
import { ScrollBox } from "../tables/ScrollBox";

const REASON_KEYS: Readonly<Record<ExclusionReason, keyof PageMessages>> = {
  no_snapshot: "skillReasonNoSnapshot",
  pv_model_changed: "skillReasonPvModel",
  incomplete_snapshot: "skillReasonIncomplete",
  no_quarters: "skillReasonNoQuarters",
};

export function ForecastSkillSection() {
  const t = usePageMessages();
  const skill = useRemote(loadForecastSkill);
  return (
    <section className="hiw-section" aria-labelledby="skill-title" data-forecast-skill>
      <h2 id="skill-title" className="hiw-h2">
        {t.skillTitle}
      </h2>
      <p className="hiw-p">{t.skillLead}</p>
      {skill.status === "loading" && (
        <p className="view-loading" role="status">
          {t.skillLoading}
        </p>
      )}
      {skill.status === "error" && (
        <RetryNote className="hiw-p history-panel__meta" message={t.skillError} onRetry={skill.retry} />
      )}
      {skill.status === "ready" &&
        (skill.data === null ? (
          <p className="hiw-p history-panel__meta">{t.skillUnpublished}</p>
        ) : (
          <SkillFigures skill={skill.data} />
        ))}
    </section>
  );
}

function verdict(skill: ForecastSkill, t: PageMessages): string {
  const { days_count: compared, skill_vs_persistence: gain } = skill.summary;
  if (compared === 0) return t.skillNoDays;
  if (compared < skill.min_days_count) return t.skillShortSample;
  if (gain === null) return t.skillCompared;
  return gain > 0 ? t.skillBetter : t.skillNotBetter;
}

function SkillFigures({ skill }: { readonly skill: ForecastSkill }) {
  const t = usePageMessages();
  const locale = useLocale();
  const q = (v: number, unit: Unit, digits: number) => formatQuantity(v, unit, { digits, locale });
  const signed = (v: number, unit: Unit, digits: number) =>
    formatQuantity(v, unit, { digits, locale, signDisplay: "exceptZero" });
  const count = (n: number) => formatNumber(n, { digits: 0, locale });
  const s = skill.summary;
  const days = useMemo(() => comparedDays(skill), [skill]);
  const shown = days.slice(-skill.min_days_count);
  const pairs: BarPair[] = shown.map((d) => ({
    id: d.date_local,
    tick: shortDay(d.date_local, locale),
    first: d.observed_mwh,
    second: d.forecast_mwh,
    detail: `${formatDay(d.date_local, locale)}: ${t.skillObserved} ${q(d.observed_mwh, "MWh", 1)}, ${t.skillForecast} ${q(d.forecast_mwh, "MWh", 1)}, ${t.skillErrorWord} ${signed(d.error_mwh, "MWh", 1)}`,
  }));
  const reasons = [...exclusions(skill)].map(([reason, n]) => `${t[REASON_KEYS[reason]]}: ${count(n)}`);

  return (
    <>
      <p className="hiw-p" data-testid="skill-verdict">
        {verdict(skill, t).replace("{n}", count(s.days_count)).replace("{min}", count(skill.min_days_count))}
      </p>
      {s.mae_mwh !== null && s.bias_mwh !== null && (
        <dl className="year-kpis year-kpis--3">
          <div className="year-kpi">
            <dt>{t.skillKpiMae}</dt>
            <dd>
              {q(s.mae_mwh, "MWh", 1)}
              <span className="year-kpi__sub">
                {t.skillKpiMaeSub
                  .replace("{pct}", s.mae_relative_pct === null ? "—" : q(s.mae_relative_pct, "%", 1))
                  .replace("{n}", count(s.days_count))}
              </span>
            </dd>
          </div>
          <div className="year-kpi">
            <dt>{t.skillKpiBias}</dt>
            <dd>
              {signed(s.bias_mwh, "MWh", 1)}
              <span className="year-kpi__sub">
                {(s.bias_mwh < 0 ? t.skillBiasLow : t.skillBiasHigh).replace("{n}", count(s.days_count))}
              </span>
            </dd>
          </div>
          <div className="year-kpi">
            <dt>{t.skillKpiPersistence}</dt>
            <dd>
              {s.skill_vs_persistence === null ? "—" : q(100 * s.skill_vs_persistence, "%", 0)}
              <span className="year-kpi__sub">
                {t.skillKpiPersistenceSub.replace("{n}", count(s.persistence_days_count))}
              </span>
            </dd>
          </div>
        </dl>
      )}
      {pairs.length > 0 && (
        <>
          <PairedBars
            pairs={pairs}
            format={(v) => q(v, "MWh", 1)}
            firstLabel={t.skillObserved}
            secondLabel={t.skillForecast}
            hint={t.skillBarsHint}
            label={t.skillBarsLabel.replace("{n}", count(pairs.length))}
          />
          <details className="year-more">
            <summary>{t.skillTable}</summary>
            <ScrollBox className="hiw-table-wrap" label={t.skillTable}>
              <table className="hiw-table">
                <thead>
                  <tr>
                    <th scope="col">{t.ledgerColDate}</th>
                    {[t.skillObserved, t.skillForecast, t.skillErrorWord, t.skillColNetCost].map((name) => (
                      <th key={name} scope="col" className="num-col">
                        {name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {days.toReversed().map((d) => (
                    <tr key={d.date_local}>
                      <th scope="row" className="hiw-mono">
                        {formatDay(d.date_local, locale)}
                      </th>
                      <td className="hiw-mono num-col">{q(d.observed_mwh, "MWh", 1)}</td>
                      <td className="hiw-mono num-col">{q(d.forecast_mwh, "MWh", 1)}</td>
                      <td className="hiw-mono num-col">{signed(d.error_mwh, "MWh", 1)}</td>
                      <td className="hiw-mono num-col">{d.net_cost_eur === null ? "—" : q(d.net_cost_eur, "€", 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </ScrollBox>
          </details>
        </>
      )}
      {s.net_cost_eur !== null && (
        <p className="hiw-p">
          {t.skillNetCost.replace("{cost}", q(s.net_cost_eur, "€", 0)).replace("{n}", count(s.net_cost_days_count))}
        </p>
      )}
      {reasons.length > 0 && (
        <p className="hiw-p history-panel__meta" data-testid="skill-excluded">
          {t.skillExcluded.replace("{count}", count(s.excluded_count)).replace("{reasons}", reasons.join("; "))}
        </p>
      )}
      <p className="hiw-p history-panel__meta">
        <a className="hiw-link touch-area" href={ADR_SKILL_HREF} rel="noreferrer" target="_blank">
          {t.skillMethod}
        </a>
      </p>
    </>
  );
}
