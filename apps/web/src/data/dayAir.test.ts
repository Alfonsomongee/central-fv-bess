import { describe, expect, it } from "vitest";
import { AIR_SIGNALS, atTime, parseDayAir } from "./dayAir";

const TIMES = ["2026-12-21T23:00:00Z", "2026-12-22T00:00:00Z", "2026-12-22T01:00:00Z"];
const SOURCE = { attribution: "Weather data by Open-Meteo.com", url: "https://open-meteo.com/" };
const signal = (values: unknown) => ({ unit: "%", nature: "model", valid_time: "instant", values });
const weather = {
  available: true,
  source: SOURCE,
  forecast_from_utc: "2026-12-22T01:00:00Z",
  timestamps_utc: TIMES,
  signals: Object.fromEntries(AIR_SIGNALS.map((k) => [k, signal([0, 50, 100])])),
};
const CONTEXT = {
  schema_version: 1,
  date_local: "2026-12-22",
  weather,
  air_quality: { available: false, reason: "http_error", detail: "" },
  intraday: {
    available: true,
    source: SOURCE,
    auctions: [
      { auction: 1, available: true, price_es_eur_per_mwh: [10, null], minus_day_ahead_eur_per_mwh: [-1.5, null] },
      { auction: 2, available: false, reason: "not_published" },
    ],
  },
};

describe("air of a day (ADR 0047)", () => {
  it("reads what there is and leaves out what there is not", () => {
    const air = parseDayAir(CONTEXT);
    expect(air.date).toBe("2026-12-22");
    expect(air.weather?.values.wind_speed_m_per_s).toEqual([0, 50, 100]);
    expect(air.weather?.forecastFrom).toBe(Date.parse("2026-12-22T01:00:00Z"));
    expect(air.aerosol).toBeNull();
    expect(air.intraday?.auctions).toEqual([{ auction: 1, price: [10, null], minusDayAhead: [-1.5, null] }]);
  });

  it("tells the auctions that OMIE has still to publish from the ones that failed", () => {
    const lacking = (day_kind: string, reason: string) => parseDayAir({ ...CONTEXT, day_kind, intraday: { available: false, reason, detail: "" } }).auctionsToCome;
    expect(lacking("today", "not_published_yet")).toBe(true);
    expect(lacking("today", "http_error")).toBe(false);
    expect(parseDayAir(CONTEXT).auctionsToCome).toBe(false);
  });

  it("refuses what it does not understand", () => {
    expect(() => parseDayAir({ ...CONTEXT, schema_version: 2 })).toThrow("schema");
    const short = { ...weather, signals: { ...weather.signals, wind_speed_m_per_s: signal([1, 2]) } };
    expect(() => parseDayAir({ ...CONTEXT, weather: short })).toThrow("wind_speed");
    const text = { ...weather, signals: { ...weather.signals, wind_speed_m_per_s: signal([1, "2", 3]) } };
    expect(() => parseDayAir({ ...CONTEXT, weather: text })).toThrow("wind_speed");
  });

  it("goes straight from one hour to the next and holds at the ends", () => {
    const times = TIMES.map((t) => Date.parse(t));
    const at = (t: string) => atTime(times, [0, 50, 100], Date.parse(t));
    expect(at("2026-12-22T00:30:00Z")).toBe(75);
    expect(at("2026-12-20T00:00:00Z")).toBe(0);
    expect(at("2026-12-23T00:00:00Z")).toBe(100);
  });
});
