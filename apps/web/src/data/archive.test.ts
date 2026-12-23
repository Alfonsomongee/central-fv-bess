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
