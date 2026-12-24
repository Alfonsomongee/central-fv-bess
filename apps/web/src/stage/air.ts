/** The sky of a real day: clouds at three heights, wind and haze of the weather model that comes with the run. */
import { atTime, type PublishedAir } from "../data/dayAir";
import type { RunData } from "../data/run";
import { AIR } from "./look";
import { airFromSunlight, timeAt, type DayAir } from "./view";

const RAD = Math.PI / 180;
/** Steps in which the way of the clouds is added up. */
const STEP_MS = 15 * 60000;

/** Where the wind blows to, in the axes of the scene (x west, z north), from where it comes from. */
export function windTowards(speed: number, fromDeg: number): readonly [number, number] {
  return [speed * Math.sin(fromDeg * RAD), -speed * Math.cos(fromDeg * RAD)];
}

/** What the model does not give comes from the sunlight that the clouds of the run let through. */
export function airOfDay(run: RunData, published: PublishedAir | null): DayAir {
  const plain = airFromSunlight(run);
  if (!published) return plain;
  const { weather, aerosol } = published;
  const ms = (position: number): number => timeAt(run, position).getTime();
  const daylight = run.timeUtc.filter((_, i) => (run.numeric.solar_elevation_deg[i] ?? 0) > 0);
  const middle = daylight[Math.floor(daylight.length / 2)]?.getTime();
  const depth = aerosol && middle !== undefined ? atTime(aerosol.times, aerosol.values.aerosol_optical_depth_ratio, middle) : plain.aod;
  if (!weather) return { ...plain, aod: depth };
  const { times, values } = weather;
  // As a vector: between 350° and 10° the wind does not turn through the south.
  const hourly = values.wind_speed_m_per_s.map((v, i) => windTowards(v, values.wind_direction_deg[i] ?? 0));
  const west = hourly.map((v) => v[0]);
  const north = hourly.map((v) => v[1]);
  const wind = (at: number): readonly [number, number] => [atTime(times, west, at), atTime(times, north, at)];
  const start = ms(0);
  const way: (readonly [number, number])[] = [[0, 0]];
  for (let i = 1; i <= Math.ceil((ms(run.steps) - start) / STEP_MS); i++) {
    const [x, z] = way[i - 1] ?? [0, 0];
    const [u, v] = wind(start + (i - 0.5) * STEP_MS);
    const km = (AIR.aloft * STEP_MS) / 1e6;
    way.push([x + u * km, z + v * km]);
  }
  const share = (key: "cloud_cover_low_pct" | "cloud_cover_mid_pct" | "cloud_cover_high_pct", at: number): number =>
    Math.min(1, Math.max(0, atTime(times, values[key], at) / 100));
  return {
    cover: (position) => {
      const at = ms(position);
      return { low: share("cloud_cover_low_pct", at), mid: share("cloud_cover_mid_pct", at), high: share("cloud_cover_high_pct", at) };
    },
    drift: (position) => {
      const i = Math.max(0, (ms(position) - start) / STEP_MS);
      const [a, b] = [way[Math.floor(i)] ?? [0, 0], way[Math.floor(i) + 1] ?? way[way.length - 1] ?? [0, 0]];
      const f = i - Math.floor(i);
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    },
    aod: depth,
    wind: (position) => wind(ms(position)),
  };
}
