/** Models, tools and what has been checked of each. */
import { formatQuantity, THIN_NBSP, type Unit } from "@vega/units";
import { Link } from "wouter";
import type { Registry } from "../data/registry";
import type { RunManifest } from "../data/runManifest";
import { useRemote } from "../data/useRemote";
import { loadPvgisBenchmark, loadPvgisInterannual } from "../data/validation";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { ScrollBox } from "../tables/ScrollBox";
import { PvgisComparison, PvgisYears } from "./PvgisTables";

export function ValidationSection({
  runManifest,
  registry,
}: {
  readonly runManifest: RunManifest;
  readonly registry: Registry;
}) {
  const t = usePageMessages();
  const locale = useLocale();
  // Optional: the page stays complete without the comparison with PVGIS.
  const benchmark = useRemote(loadPvgisBenchmark);
  const interannual = useRemote(loadPvgisInterannual);
  const plantHref = locale === "en" ? "/en/planta" : "/planta";
  const q = (v: number, unit: Unit, digits: number): string => formatQuantity(v, unit, { digits, locale });
  return (
    <section className="hiw-section" aria-labelledby="hiw-validation">
      <h2 id="hiw-validation" className="hiw-h2">
        {t.hiwValHeading}
      </h2>
      <p className="hiw-p">{t.hiwValIntro}</p>
      <ScrollBox className="hiw-table-wrap" label={t.hiwValHeading}>
        <table className="hiw-table">
          <thead>
            <tr>
              <th scope="col">{t.hiwColBlock}</th>
              <th scope="col">{t.hiwColTool}</th>
              <th scope="col">{t.hiwColStatus}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{t.valuePv}</th>
              <td className="hiw-mono">pvlib (singleaxis, Perez, infinite_sheds, Martin-Ruiz, Faiman, PVWatts)</td>
              <td>{t.hiwValPvStatus}</td>
            </tr>
            <tr>
              <th scope="row">{t.valueBess}</th>
              <td className="hiw-mono">vega.bess (SoC, AC-AC RTE, aux, RC thermal)</td>
              <td>{t.hiwValBessStatus}</td>
            </tr>
            <tr>
              <th scope="row">PPC + AC Grid</th>
              <td className="hiw-mono">vega.ppc + pandapower (Newton-Raphson, Thevenin, Q/V droop, IEC 60909)</td>
              <td>{t.hiwValGridStatus}</td>
            </tr>
            <tr>
              <th scope="row">{t.hiwBlockMarket}</th>
              <td className="hiw-mono">HiGHS (scipy.optimize.milp)</td>
              <td>{t.hiwValMarketStatus}</td>
            </tr>
            <tr>
              <th scope="row">{t.hiwBlockDynamics}</th>
              <td className="hiw-mono">ANDES (WECC REGF2 / REGCP1 / GENROU — RMS)</td>
              <td>{t.hiwValDynamicsStatus}</td>
            </tr>
            <tr>
              <th scope="row">{t.hiwBlockAssets}</th>
              <td className="hiw-mono">@gltf-transform + gltf-validator + vega.layout</td>
              <td>{t.hiwValAssetsStatus}</td>
            </tr>
          </tbody>
        </table>
      </ScrollBox>

      <p className="hiw-p">
        <Link className="hiw-link touch-area" href={`${plantHref}?anexo=red`}>
          {t.eventAnnexFromHow}
        </Link>
      </p>

      {runManifest.validation_checks && (
        <dl className="hiw-checks">
          <div className="hiw-meta__item">
            <dt>{t.hiwCheckBalance}</dt>
            <dd className="hiw-mono">
              {`${runManifest.validation_checks.max_power_balance_error_pu
                .toExponential(2)
                .replace(".", locale === "es" ? "," : ".")
                .replace("-", "−")}${THIN_NBSP}pu`}
            </dd>
          </div>
          <div className="hiw-meta__item">
            <dt>{t.hiwCheckMaxPoi}</dt>
            <dd className="hiw-mono">{q(runManifest.validation_checks.max_p_poi_mw, "MW", 2)}</dd>
          </div>
          <div className="hiw-meta__item">
            <dt>{t.hiwCheckSocRange}</dt>
            <dd className="hiw-mono">
              {q(runManifest.validation_checks.min_soc_pct, "%", 1)} –{" "}
              {q(runManifest.validation_checks.max_soc_pct, "%", 1)}
            </dd>
          </div>
          <div className="hiw-meta__item">
            <dt>{t.hiwCheckConverged}</dt>
            <dd className="hiw-mono">
              {runManifest.validation_checks.all_power_flows_converged ? t.yes : t.no} ({runManifest.steps}/{runManifest.steps})
            </dd>
          </div>
        </dl>
      )}

      {benchmark.status === "ready" && benchmark.data.registryHash === registry.registryHash && (
        <PvgisComparison benchmark={benchmark.data} />
      )}
      {interannual.status === "ready" && interannual.data.registryHash === registry.registryHash && (
        <PvgisYears interannual={interannual.data} />
      )}
    </section>
  );
}
