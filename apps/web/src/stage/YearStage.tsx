/** The scene of the year: the plant at noon, still, with the 35,040 quarters of its year painted on it. */
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { FieldLayout } from "../data/layout";
import { registryNumber, type Registry } from "../data/registry";
import type { YearRasterData } from "../data/yearRaster";
import { sunDirection } from "../scene/frame";
import { substationPlan } from "../scene/substationLayout";
import { NO_INSETS } from "../scene/viewOffset";
import { prefersReducedMotion } from "../story/storyStore";
import { paintYear } from "../year/yearPaint";
import type { YearCell } from "../year/yearCells";
import { buildFilm } from "./camera/film";
import type { GiveUp } from "../scene/capability";
import type { Director } from "./Director";
import type { StageQuality } from "./levels";
import { cellAt } from "./energy/YearField";
import { AIR, YEAR_FIELD } from "./look";
import { plantRatings } from "./PlantStage";
import { sunPosition } from "./sky/moon";
import { StageHost } from "./StageHost";
import type { StageView } from "./view";

export interface YearStageProps {
  readonly raster: YearRasterData;
  readonly layout: FieldLayout;
  readonly registry: Registry;
  readonly quality: StageQuality;
  readonly cell: YearCell | null;
  readonly onCell: (cell: YearCell | null) => void;
  readonly onReady: () => void;
  /** The scene cannot go on here. */
  readonly onGiveUp: (reason: GiveUp) => void;
}

const nothing = (): void => undefined;
const never = (): boolean => false;

/** Solar noon of the longest day of the year shown: the least shadow on the colours. */
function highNoon(raster: YearRasterData, longitudeDeg: number): Date {
  const year = Number(raster.periodStart.slice(0, 4));
  const solstice = Date.UTC(year, 5, 21) < Date.parse(raster.periodStart) ? year + 1 : year;
  return new Date(Date.UTC(solstice, 5, 21, 12) - (longitudeDeg / 15) * 3_600_000);
}

export function YearStage({ raster, layout, registry, quality, cell, onCell, onReady, onGiveUp }: YearStageProps) {
  const director = useRef<Director | null>(null);
  const until = useRef(0);
  const day = useRef<number | null>(null);
  day.current = cell?.day ?? null;
  const ratings = useMemo(() => plantRatings(registry), [registry]);
  const camera = useMemo(() => {
    const { year } = buildFilm(layout, substationPlan(layout, registry), registryNumber(registry, "pv.tracker_axis_height_m"));
    // Without motion the shot starts where it would have ended.
    const shot = prefersReducedMotion() && year.to ? { from: year.to } : year;
    return { shot, entry: "year", fly: false, living: false, insets: NO_INSETS };
  }, [layout, registry]);
  const still = useMemo(() => {
    const time = highNoon(raster, ratings.longitudeDeg);
    const sun = sunPosition(time, ratings.latitudeDeg, ratings.longitudeDeg);
    return {
      time,
      place: [ratings.latitudeDeg, ratings.longitudeDeg],
      tiltDeg: 0,
      sky: { sun: sunDirection(sun.azimuthDeg, sun.altitudeDeg), moon: [0, -1, 0], moonLit: 0, cover: { low: 0, mid: 0, high: 0.1 }, drift: [0, 0], aod: AIR.aod },
      energy: { pv: 0, curtailed: 0, bess: 0, export: 0, soc: null },
      wind: [0, 0],
    } satisfies StageView;
  }, [raster, ratings]);

  useEffect(() => {
    director.current?.refresh();
  }, [cell]);

  const handle = useRef(0);
  useEffect(
    () => () => {
      cancelAnimationFrame(handle.current);
    },
    [],
  );
  const reveal = useCallback(() => {
    const total = raster.days + YEAR_FIELD.frontDays;
    let start = 0;
    const step = (now: number): void => {
      if (start === 0) start = now;
      const t = prefersReducedMotion() || director.current?.still ? 1 : Math.min(1, (now - start) / (YEAR_FIELD.revealSeconds * 1000));
      // It sets off and arrives gently: the days in between pass at an even pace.
      until.current = total * (t * t * (3 - 2 * t) * 0.6 + t * 0.4);
      director.current?.refresh();
      if (t < 1) handle.current = requestAnimationFrame(step);
    };
    handle.current = requestAnimationFrame(step);
  }, [raster]);

  return (
    <StageHost
      layout={layout}
      registry={registry}
      quality={quality}
      camera={camera}
      view={() => ({ ...still, year: { strength: 1, until: until.current, day: day.current } })}
      keyboardLabel={null}
      onDirector={(d) => {
        if (d === director.current) return;
        director.current = d;
        if (!d) return;
        d.stage.energy.year.paint(paintYear(raster, ratings.exportMw));
        reveal();
      }}
      fixed
      onHover={(point) => {
        const grid = director.current?.stage.energy.year.grid;
        const found = point && grid ? cellAt(grid, point[0], point[1]) : null;
        onCell(found ? { day: found[0], quarter: found[1] } : null);
      }}
      onReady={onReady}
      onFurnished={nothing}
      onPick={nothing}
      onScroll={never}
      onLost={() => {
        onGiveUp("lost");
      }}
      onSlow={() => {
        onGiveUp("slow");
      }}
    />
  );
}
