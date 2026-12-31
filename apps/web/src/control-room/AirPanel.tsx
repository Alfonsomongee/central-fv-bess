/**
 * The air that the scene of a real day shows: clouds at three heights, wind and dust, hour by hour. All of it
 * comes from a weather model, and none of it takes part in the output of the plant (ADR 0047).
 */
import { color, strokeWidth } from "@vega/ui-tokens";
import { formatNumber, formatQuantity } from "@vega/units";
import { atTime, type PublishedAir } from "../data/dayAir";
import { formatLocalTime } from "../data/live";
import type { RunData } from "../data/run";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { HourTable } from "./HourTable";
import { PhoneFold } from "./PhoneFold";

const LAYERS = ["cloud_cover_high_pct", "cloud_cover_mid_pct", "cloud_cover_low_pct"] as const;
const LANE = 26;
const GAP = 4;
const WIND = 44;
const WIDTH = 960;
/** Eight points of the compass, from north and clockwise. */
export const compassPoint = (fromDeg: number): number => Math.round((((fromDeg % 360) + 360) % 360) / 45) % 8;

export function AirPanel({ run, air, step }: { readonly run: RunData; readonly air: PublishedAir; readonly step: number }) {
  const t = usePageMessages();
  const locale = useLocale();
  const { weather, aerosol } = air;
  const at = run.timeUtc[step]?.getTime() ?? 0;
  const zone = run.manifest.timezone_display;
  const points = t.airCompass.split(" ");
  const names = { cloud_cover_high_pct: t.airHigh, cloud_cover_mid_pct: t.airMid, cloud_cover_low_pct: t.airLow } as const;
  const start = run.timeUtc[0]?.getTime() ?? 0;
  const span = run.steps * run.manifest.timestep_min * 60_000;
  const xOf = (ms: number) => ((ms - start) / span) * WIDTH;
  const height = LAYERS.length * (LANE + GAP) + WIND;
  const forecastFrom = weather?.forecastFrom ?? aerosol?.forecastFrom ?? null;
  const forecastTime = forecastFrom === null || forecastFrom <= start ? null : formatLocalTime(new Date(forecastFrom), zone, locale);
  // The direction of the nearest hour: between 350° and 10° a mean would point the other way.
  const fromAt = (ms: number): number => {
    if (!weather) return 0;
    const nearest = weather.times.reduce((best, time, i) => (Math.abs(time - ms) < Math.abs((weather.times[best] ?? 0) - ms) ? i : best), 0);
    return weather.values.wind_direction_deg[nearest] ?? 0;
  };
  const dust = aerosol ? atTime(aerosol.times, aerosol.values.dust_ug_per_m3, at) : null;
  const windAt = weather ? atTime(weather.times, weather.values.wind_speed_m_per_s, at) : null;
  const visibleAt = weather ? atTime(weather.times, weather.values.visibility_m, at) : null;

  return (
    <section className="hiw-section" aria-labelledby="air-title">
      <h2 id="air-title" className="hiw-h2">
        {t.airTitle}
      </h2>
      <p className="hiw-p">
        {t.airLead} {forecastTime !== null && t.airForecastFrom.replace("{time}", forecastTime)}
        {forecastFrom !== null && forecastFrom <= start && t.airForecastAll}
      </p>
      <dl className="year-kpis year-kpis--3">
        {weather && (
          <div className="year-kpi">
            <dt>{t.airClouds.replace("{time}", run.localTime[step] ?? "")}</dt>
            <dd>
              {formatQuantity(Math.max(...LAYERS.map((k) => atTime(weather.times, weather.values[k], at))), "%", { digits: 0, locale })}
              <span className="year-kpi__sub">
                {LAYERS.map((k) => `${names[k]} ${formatQuantity(atTime(weather.times, weather.values[k], at), "%", { digits: 0, locale })}`).join(", ")}
              </span>
            </dd>
          </div>
        )}
        {windAt !== null && (
          <div className="year-kpi">
            <dt>{t.airWind}</dt>
            <dd>
              {formatQuantity(windAt, "m/s", { digits: 1, locale })}
              <span className="year-kpi__sub">
                {t.airWindFrom.replace("{point}", points[compassPoint(fromAt(at))] ?? "")}
                {visibleAt !== null && `, ${t.airVisibility.replace("{km}", formatQuantity(visibleAt / 1000, "km", { digits: 0, locale }))}`}
              </span>
            </dd>
          </div>
        )}
        {aerosol && dust !== null && (
          <div className="year-kpi">
            <dt>{t.airDust}</dt>
            <dd>
              {formatQuantity(dust, "µg/m³", { digits: 0, locale })}
              <span className="year-kpi__sub">
                {t.airDepth.replace("{depth}", formatNumber(atTime(aerosol.times, aerosol.values.aerosol_optical_depth_ratio, at), { digits: 2, locale }))}
              </span>
            </dd>
          </div>
        )}
      </dl>
      {weather && (
        <PhoneFold summary={t.airMore}>
          <figure className="air">
            <figcaption className="year-chart__title">{t.airFigure}</figcaption>
            <div className="air__plot">
              <ul className="air__names" aria-hidden="true">
                {LAYERS.map((k) => (
                  <li key={k}>{names[k]}</li>
                ))}
                <li>{t.airWindShort}</li>
              </ul>
              <svg className="air__svg" viewBox={`0 0 ${String(WIDTH)} ${String(height)}`} preserveAspectRatio="none" role="img" aria-label={t.airFigureLabel}>
                {LAYERS.map((k, lane) => (
                  <g key={k} transform={`translate(0 ${String(lane * (LANE + GAP))})`}>
                    <rect width={WIDTH} height={LANE} fill={color.raised} />
                    {weather.times.slice(0, -1).map((time, i) => {
                      const x0 = xOf(time);
                      const x1 = xOf(weather.times[i + 1] ?? time);
                      const cover = ((weather.values[k][i] ?? 0) + (weather.values[k][i + 1] ?? 0)) / 200;
                      // The height of the bar is the share of the sky that the layer covers.
                      return <rect key={time} x={x0} width={x1 - x0 + 0.5} y={LANE * (1 - cover)} height={LANE * cover} fill={color.grid} />;
                    })}
                  </g>
                ))}
                <line x1={xOf(at)} x2={xOf(at)} y1={0} y2={height} stroke={color.textPrimary} strokeWidth={strokeWidth.main} vectorEffect="non-scaling-stroke" />
              </svg>
              {/* Arrows out of the stretched drawing, so that they keep their shape. */}
              <div className="air__winds" aria-hidden="true">
                {weather.times.map((time, i) =>
                  i % 3 === 1 ? (
                    <span key={time} className="air__wind" style={{ left: `${((xOf(time) / WIDTH) * 100).toFixed(2)}%` }}>
                      <svg viewBox="-8 -8 16 16" width="16" height="16">
                        <path d="M0 7V-6M-4-2L0-6.5L4-2" transform={`rotate(${String((weather.values.wind_direction_deg[i] ?? 0) + 180)})`} fill="none" stroke={color.textPrimary} strokeWidth={strokeWidth.series} />
                      </svg>
                      {formatNumber(weather.values.wind_speed_m_per_s[i] ?? 0, { digits: 0, locale })}
                      <span className="air__hour">{formatLocalTime(new Date(time), zone, locale)}</span>
                    </span>
                  ) : null,
                )}
              </div>
            </div>
          </figure>
          <HourTable
            run={run}
            title={t.airTable}
            columns={[
              ...LAYERS.map((k) => ({ label: names[k], unit: "%" as const, digits: 0, value: (s: number) => atTime(weather.times, weather.values[k], run.timeUtc[s]?.getTime() ?? 0) })),
              { label: t.airWind, unit: "m/s", digits: 1, value: (s: number) => atTime(weather.times, weather.values.wind_speed_m_per_s, run.timeUtc[s]?.getTime() ?? 0) },
              { label: t.airVisibilityShort, unit: "km" as const, digits: 0, value: (s: number) => atTime(weather.times, weather.values.visibility_m, run.timeUtc[s]?.getTime() ?? 0) / 1000 },
              ...(aerosol ? [{ label: t.airDust, unit: "µg/m³" as const, digits: 0, value: (s: number) => atTime(aerosol.times, aerosol.values.dust_ug_per_m3, run.timeUtc[s]?.getTime() ?? 0) }] : []),
            ]}
          />
        </PhoneFold>
      )}
      <p className="hiw-attribution">
        {[weather, aerosol].map(
          (section) =>
            section && (
              <a key={section.attribution} className="hiw-link air__source" href={section.url} rel="noreferrer" target="_blank">
                {section.attribution}
              </a>
            ),
        )}
      </p>
    </section>
  );
}
