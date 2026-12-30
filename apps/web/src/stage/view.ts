/**
 * What the stage shows at one instant of a run: sun, moon, clouds, tilt of the trackers and energy. Every
 * value comes from the run, from the air of the day when it is published, or from astronomy.
 */
import type { HoldPlan } from "@vega/schema/hold-plans";
import type { RunData } from "../data/run";
import { sampleAzimuthDeg, sampleSignal } from "../data/store";
import { cloudCover, coverAt } from "../scene/clouds";
import { sunDirection } from "../scene/frame";
import type { EnergyState } from "./energy/Energy";
import type { YearFieldState } from "./energy/YearField";
import { AIR } from "./look";
import { moonState, refractionDeg } from "./sky/moon";
import type { SkyState } from "./sky/SkyLight";

/** Rated powers that turn megawatts into fractions, and where the plant is. From the registry. */
export interface PlantRatings {
  readonly pvMw: number;
  readonly bessMw: number;
  readonly exportMw: number;
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
}

/** Who has the battery: the published day, nobody (the counterfactual plant) or the visitor of the cover (ADR 0049). */
export type BatteryPlan = "published" | "none" | { readonly start: number; readonly plan: HoldPlan };

/** The air of a day as the weather model gives it; each function takes a fractional step of the run. */
export interface DayAir {
  readonly cover: (position: number) => SkyState["cover"];
  /** Kilometres that the wind has carried the clouds since the start of the day, towards west and north. */
  readonly drift: (position: number) => readonly [number, number];
  /** Aerosol optical depth of the day at 550 nm. */
  readonly aod: number;
  /** Wind at 10 m: metres per second, and the direction it blows towards in the scene (x west, z north). */
  readonly wind: (position: number) => readonly [number, number];
}

export interface StageView {
  readonly time: Date;
  /** Latitude and longitude, in degrees. */
  readonly place: readonly [number, number];
  readonly tiltDeg: number;
  readonly sky: SkyState;
  readonly energy: EnergyState;
  /** The part that is thrown away begins at the far side of the field, not at the one of the visitor. */
  readonly lostFromAfar?: boolean;
  /** The year on the field, where the page shows it. */
  readonly year?: YearFieldState;
  /** Metres per second towards west and north. */
  readonly wind: readonly [number, number];
}

const unit = (x: number): number => Math.min(1, Math.max(0, x));

export function timeAt(run: RunData, position: number): Date {
  const start = run.timeUtc[0]?.getTime() ?? 0;
  return new Date(start + position * run.manifest.timestep_min * 60000);
}

/**
 * Air of a run without published weather layers. The only thing known is how much sunlight the clouds took:
 * thin veils take little, so they come first, and only a dull sky closes the lower layers.
 */
export function airFromSunlight(run: RunData): DayAir {
  const cover = cloudCover(run);
  const [west, north] = AIR.windKmPerHour;
  const hours = (position: number): number => (position * run.manifest.timestep_min) / 60;
  return {
    cover: (position) => {
      const c = coverAt(cover, position);
      return { high: unit(0.12 + c * 1.1), mid: unit(c * 0.9 - 0.08), low: unit(c * 1.15 - 0.25) };
    },
    drift: (position) => [west * hours(position), north * hours(position)],
    aod: AIR.aod,
    wind: () => [west / 3.6, north / 3.6],
  };
}

function skyAt(run: RunData, position: number, ratings: PlantRatings, air: DayAir, time: Date): SkyState {
  const moon = moonState(time, ratings.latitudeDeg, ratings.longitudeDeg);
  return {
    sun: sunDirection(sampleAzimuthDeg(run, position), sampleSignal(run, "solar_elevation_deg", position)),
    moon: sunDirection(moon.azimuthDeg, moon.altitudeDeg + refractionDeg(moon.altitudeDeg)),
    moonLit: moon.illuminatedFraction,
    cover: air.cover(position),
    drift: air.drift(position),
    aod: air.aod,
  };
}

/** Value of a series of the plan between two quarters. */
function planned(series: readonly number[], x: number): number {
  const i = Math.min(series.length - 1, Math.floor(x));
  const a = series[i] ?? 0;
  return a + ((series[i + 1] ?? a) - a) * (x - i);
}

/** Without a battery it is the counterfactual plant of the run: same field, same day. */
export function energyAt(run: RunData, position: number, ratings: PlantRatings, battery: BatteryPlan): EnergyState {
  if (typeof battery === "object" && position >= battery.start) {
    const { plan, start } = battery;
    const x = position - start;
    const sun = sampleSignal(run, "p_pv_ac_available_mw", position);
    const used = planned(plan.p_pv_mw, x);
    return {
      pv: unit(used / ratings.pvMw),
      curtailed: sun > 0 ? unit((sun - used) / sun) : 0,
      bess: planned(plan.p_bess_mw, x) / ratings.bessMw,
      export: unit(planned(plan.p_poi_mw, x) / ratings.exportMw),
      soc: unit(planned(plan.soc_pct, x) / 100),
    };
  }
  const withoutBattery = battery === "none";
  const at = (hybrid: Parameters<typeof sampleSignal>[1]): number => sampleSignal(run, hybrid, position);
  const available = at("p_pv_ac_available_mw");
  const lost = withoutBattery ? at("pv_only_p_pv_curtailed_mw") : at("p_pv_curtailed_market_mw") + at("p_pv_curtailed_ppc_mw");
  return {
    pv: unit(at(withoutBattery ? "pv_only_p_pv_mw" : "p_pv_mw") / ratings.pvMw),
    curtailed: available > 0 ? unit(lost / available) : 0,
    bess: withoutBattery ? 0 : at("p_bess_mw") / ratings.bessMw,
    export: unit(at(withoutBattery ? "pv_only_p_poi_mw" : "p_poi_mw") / ratings.exportMw),
    soc: withoutBattery ? null : unit(at("soc_pct") / 100),
  };
}

export function stageView(run: RunData, position: number, ratings: PlantRatings, air: DayAir, battery: BatteryPlan = "published"): StageView {
  const time = timeAt(run, position);
  return {
    time,
    place: [ratings.latitudeDeg, ratings.longitudeDeg],
    tiltDeg: sampleSignal(run, "tracker_angle_deg", position),
    sky: skyAt(run, position, ratings, air, time),
    energy: energyAt(run, position, ratings, battery),
    wind: air.wind(position),
  };
}

