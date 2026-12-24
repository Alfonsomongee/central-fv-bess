import { describe, expect, it } from "vitest";
import { archivedRunSource, parseArchiveIndex } from "./archive";

const SHA = "a".repeat(64);
const OTHER = "b".repeat(64);
const INDEX = {
  schema_version: 1,
  updated_utc: "2026-12-22T17:00:00Z",
  files: {
    "months/2026-11.parquet": { sha256: SHA, bytes: 1 },
    "months/2026-11.manifests.json": { sha256: OTHER, bytes: 1 },
    "days/2026-12-20.parquet": { sha256: SHA, bytes: 1 },
  },
  days: [
    { date_local: "2026-11-30", parquet: "months/2026-11.parquet", manifest: "months/2026-11.manifests.json" },
    { date_local: "2026-12-20", parquet: "days/2026-12-20.parquet", manifest: null },
  ],
};

describe("archive of days (ADR 0044)", () => {
  it("finds the files of a day of a finished month, with their digests", () => {
    const index = parseArchiveIndex(INDEX);
    expect(archivedRunSource(index, "2026-11-30", "https://x/")).toEqual({
      slot: "archive/2026-11-30",
      localDay: "2026-11-30",
      parquet: { url: `https://x/history/months/2026-11.parquet?v=${SHA.slice(0, 12)}`, sha256: SHA },
      manifest: { url: `https://x/history/months/2026-11.manifests.json?v=${OTHER.slice(0, 12)}`, sha256: OTHER },
    });
  });

  it("offers the air of a day only with its digest", () => {
    const day = { date_local: "2026-12-22", parquet: "days/2026-12-20.parquet", manifest: "months/2026-11.manifests.json", context: "context/2026-12-22.json" };
    const withAir = { ...INDEX, days: [day], context_files: { "context/2026-12-22.json": { sha256: OTHER, bytes: 1 } } };
    expect(archivedRunSource(parseArchiveIndex(withAir), "2026-12-22", "https://x/")).toMatchObject({
      context: { url: `https://x/history/context/2026-12-22.json?v=${OTHER.slice(0, 12)}`, sha256: OTHER },
    });
    expect(archivedRunSource(parseArchiveIndex({ ...INDEX, days: [day] }), "2026-12-22")).not.toHaveProperty("context");
  });

  it("tells a day without a manifest from a day that is not there", () => {
    const index = parseArchiveIndex(INDEX);
    expect(archivedRunSource(index, "2026-12-20")).toBe("no_manifest");
    expect(archivedRunSource(index, "2026-12-01")).toBe("not_archived");
    expect(index.firstDate).toBe("2026-11-30");
  });

  it("refuses what it does not understand", () => {
    expect(() => parseArchiveIndex({ ...INDEX, schema_version: 2 })).toThrow();
    expect(() => parseArchiveIndex({ ...INDEX, days: [{ ...INDEX.days[0], parquet: "../index.json" }] })).toThrow();
    expect(() => parseArchiveIndex({ ...INDEX, files: { "days/x.parquet": { sha256: "zz", bytes: 1 } } })).toThrow();
  });
});
