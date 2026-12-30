import { useEffect, useRef, useState } from "react";
import { useDialogFocus } from "../a11y/useDialogFocus";
import { useStrokes } from "../draw/useStrokes";
import { useSmallStage } from "../layout/usePhone";
import { color } from "@vega/ui-tokens";
import { formatNumber, formatQuantity } from "@vega/units";
import type { Equipment } from "../data/equipment";
import type { Registry } from "../data/registry";
import type { RunData } from "../data/run";
import { useRunStore, valueAt } from "../data/store";
import { GlossaryDefinition, GlossaryRuns, type ActiveGlossaryTerm } from "../glossary/GlossaryText";
import { useLocale } from "../i18n";
import { usePageMessages } from "../i18n/pages";
import { sheetFacts, sheetSignal, sparklineAreaPath, sparklinePointAt, sparklinePoints, sparklineZero } from "./sheet";

const TREND_W = 240;
const TREND_H = 56;
const TREND_PAD = 2;

/** The curve wears the pigment of its entity, as everywhere (DESIGN §2). */
const PIGMENT = {
  signalPv: { line: color.sunEdge, area: color.sunWash },
  signalBess: { line: color.battery, area: color.batteryWash },
  signalPoi: { line: color.textPrimary, area: color.trendFill },
  signalGhi: { line: color.sunEdge, area: color.sunWash },
} as const;

function seriesBounds(values: ArrayLike<number>): readonly [number, number] {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const v = values[i] ?? 0;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return [min, max];
}

/**
 * Equipment sheet (PRODUCT §5): right-hand panel on desktop, bottom sheet on mobile. Esc, the
 * close button or a click on empty ground closes it.
 */
export function EquipmentSheet({
  equipment,
  registry,
  run,
  step,
  onClose,
  onOpenDirectory,
  cutawayAvailable = false,
  cutawayOpen = false,
  onToggleCutaway,
}: {
  equipment: Equipment;
  registry: Registry;
  run: RunData;
  step?: number;
  onClose: () => void;
  onOpenDirectory?: (() => void) | undefined;
  cutawayAvailable?: boolean;
  cutawayOpen?: boolean;
  onToggleCutaway?: (() => void) | undefined;
}) {
  const storeStep = useRunStore((s) => s.step);
  const activeStep = step ?? storeStep;
  const rootRef = useRef<HTMLElement>(null);
  // Focus moves into it on open and back to the opener on close (DESIGN §8). On a phone it covers the
  // page, so Tab stays inside: the controls behind would take the focus out of sight.
  const trap = useSmallStage();
  useDialogFocus(rootRef, { trap });
  const t = usePageMessages();
  const locale = useLocale();
  const line = useStrokes();
  const [activeTerm, setActiveTerm] = useState<ActiveGlossaryTerm | null>(null);

  useEffect(() => {
    setActiveTerm(null);
  }, [equipment.id, locale]);

  const facts = sheetFacts(equipment, registry, locale, { yes: t.yes, no: t.no });
  const signal = sheetSignal(equipment);
  const series = signal ? run.numeric[signal.signal] : null;
  const zero = series ? sparklineZero(series, TREND_H) : null;
  const bounds = series && series.length > 0 ? seriesBounds(series) : null;
  const cursorPt = series ? sparklinePointAt(series, activeStep, TREND_W, TREND_H) : null;
  const cursorX = cursorPt?.x ?? 0;
  const dotLeftPct = (cursorX / TREND_W) * 100;
  const dotTopPct = cursorPt ? ((cursorPt.y + TREND_PAD) / (TREND_H + TREND_PAD * 2)) * 100 : 50;
  const seen = new Set<string>();
  const toggleTerm = (term: ActiveGlossaryTerm) => {
    setActiveTerm((prev) => (prev?.id === term.id ? null : term));
  };

  return (
    <aside ref={rootRef} className="sheet" aria-labelledby="sheet-title" tabIndex={-1}>
      <header className="sheet__header">
        <div>
          <h2 id="sheet-title" className="sheet__title">
            {equipment.name[locale]}
          </h2>
          <p className="sheet__ids">
            {equipment.id}, {equipment.rds}
          </p>
        </div>
        <button type="button" className="sheet__close" aria-label={t.sheetClose} onClick={onClose}>
          ×
        </button>
      </header>
      <p className="sheet__role">
        <GlossaryRuns
          text={equipment.role[locale]}
          locale={locale}
          seen={seen}
          activeId={activeTerm?.id ?? null}
          onToggle={toggleTerm}
        />
      </p>

      {signal && series && (
        <section className="sheet__now" aria-label={t.sheetNow}>
          <p className="sheet__now-label">{t[signal.labelKey]}</p>
          {/* Said before the number (DESIGN §1): a plant total next to one block must not read as the block's. */}
          {signal.scope === "plant" && <p className="sheet__note">{t.sheetScopePlant}</p>}
          {signal.labelKey === "signalBess" && <p className="sheet__note">{t.sheetSignBess}</p>}
          <p className="sheet__now-value">
            {formatQuantity(valueAt(run, signal.signal, activeStep), signal.unit, { digits: signal.digits, locale })}
            <span className="sheet__now-time">, {run.localTime[activeStep]}</span>
          </p>
          <div className="sheet__trend-wrap">
            <svg
              className="sheet__trend"
              viewBox={`0 ${String(-TREND_PAD)} ${String(TREND_W)} ${String(TREND_H + TREND_PAD * 2)}`}
              preserveAspectRatio="none"
              role="img"
              aria-label={t.sheetDay}
            >
              <path d={sparklineAreaPath(series, TREND_W, TREND_H)} fill={PIGMENT[signal.labelKey].area} />
              {zero !== null && (
                <line x1={0} x2={TREND_W} y1={zero} y2={zero} stroke={color.line} strokeWidth={line.grid} strokeDasharray="3 3" vectorEffect="non-scaling-stroke" shapeRendering="crispEdges" />
              )}
              <polyline
                points={sparklinePoints(series, TREND_W, TREND_H)}
                fill="none"
                stroke={PIGMENT[signal.labelKey].line}
                strokeWidth={line.main}
                vectorEffect="non-scaling-stroke"
              />
              <line
                x1={cursorX}
                x2={cursorX}
                y1={0}
                y2={TREND_H}
                stroke={color.textPrimary}
                strokeOpacity={0.55}
                strokeWidth={line.grid}
                vectorEffect="non-scaling-stroke"
                shapeRendering="crispEdges"
              />
            </svg>
            {cursorPt && (
              <span
                className="sheet__trend-dot"
                style={{ left: `${dotLeftPct.toFixed(2)}%`, top: `${dotTopPct.toFixed(2)}%` }}
                aria-hidden="true"
              />
            )}
          </div>
          {bounds && (
            <p className="sheet__trend-meta">
              <span>
                {run.localTime[0]} – {run.localTime[run.steps - 1]}
              </span>
              <span>
                {formatNumber(bounds[0], { digits: signal.digits, locale })} …{" "}
                {formatQuantity(bounds[1], signal.unit, { digits: signal.digits, locale })}
              </span>
            </p>
          )}
        </section>
      )}

      {facts.length > 0 && (
        <dl className="sheet__facts" aria-label={t.sheetSpecs}>
          {facts.map((f) => (
            <div className="sheet__fact" key={f.key}>
              <dt className="sheet__fact-label">{f.label}</dt>
              <dd className="sheet__fact-value">
                <span
                  className={[
                    f.value.code ? "sheet__code" : f.value.rawCode ? "sheet__label-val" : "figure",
                    f.illustrative ? "figure--illustrative" : "",
                  ]
                    .join(" ")
                    .trim()}
                  title={f.illustrative ? t.illustrative : f.value.rawCode}
                >
                  {f.value.code || f.value.rawCode ? (
                    <GlossaryRuns
                      text={f.value.text}
                      locale={locale}
                      seen={seen}
                      activeId={activeTerm?.id ?? null}
                      onToggle={toggleTerm}
                    />
                  ) : (
                    f.value.text
                  )}
                </span>
                <a className="sheet__source" href={f.href} target="_blank" rel="noreferrer" title={f.source}>
                  {t.sheetSource}
                </a>
              </dd>
            </div>
          ))}
        </dl>
      )}

      {activeTerm && (
        <GlossaryDefinition
          term={activeTerm}
          closeLabel={t.glossaryClose}
          onClose={() => {
            setActiveTerm(null);
          }}
        />
      )}

      {(onOpenDirectory || (cutawayAvailable && onToggleCutaway)) && (
        <footer className="sheet__footer">
          {cutawayAvailable && onToggleCutaway && (
            <button
              type="button"
              className={cutawayOpen ? "sheet__cutaway-btn sheet__cutaway-btn--active" : "sheet__cutaway-btn"}
              aria-pressed={cutawayOpen}
              onClick={onToggleCutaway}
            >
              {cutawayOpen ? t.sheetCutawayClose : t.sheetCutawayOpen}
            </button>
          )}
          {onOpenDirectory && (
            <button type="button" className="sheet__dir-btn" onClick={onOpenDirectory}>
              {t.dirOpenFromSheet}
            </button>
          )}
        </footer>
      )}
    </aside>
  );
}
