import { describe, expect, it } from "vitest";
import { evaluateLanes } from "../scripts/pipeline/automation-audit.mjs";
import { isStaleHumanCapital } from "../scripts/pipeline/backfill-human-capital.mjs";
import { healthChecks, runHealthChecks, sampleCompanyIds } from "../scripts/production-health.mjs";

/**
 * The automation lanes fail silently (docs/automation-map.md): these pin the two detectors
 * that wake a person — layer freshness and production health — plus the stale test that
 * keeps the human-capital monthly lane small.
 */

const reader = (dates: Record<string, string | null>) => ({
  json: (path: string) => {
    if (path.includes("disclosures")) return { generatedAt: dates.disclosures };
    if (path.includes("announcements")) return { generatedAt: dates.announcements };
    if (path.includes("brand")) return { generatedAt: dates.brand };
    if (path.includes("headquarters")) return { source: { downloadedAt: dates.headquarters } };
    if (path.includes("websites")) return { readAt: dates.websites };
    if (path.includes("human-capital")) return { generatedAt: dates.humanCapital };
    return null;
  },
  indicatorNewest: () => dates.indicators,
  listingDate: () => dates.listing,
  newestRunDate: () => dates.runs,
});

describe("automation-audit freshness", () => {
  it("passes lanes inside their cadence and flags the ones past it", () => {
    const verdicts = evaluateLanes(
      reader({
        disclosures: "2026-12-07",
        announcements: "2026-12-11",
        brand: "2026-12-11",
        indicators: "2026-11-24",
        headquarters: "2026-11-02",
        listing: "2026-10-16",
        websites: "2026-11-17",
        humanCapital: "2026-12-09",
        runs: "2026-12-06",
      }),
      "2026-12-11",
    );
    const stale = verdicts.filter((v) => v.stale).map((v) => v.id);
    // The 2026-12-11 reality this audit was written from: the code-list ledger is the stale one.
    expect(stale).toEqual(["listing"]);
  });

  it("treats a missing date as stale, never fresh", () => {
    const verdicts = evaluateLanes(reader({}), "2026-12-11");
    expect(verdicts.every((v) => v.stale)).toBe(true);
  });
});

describe("human-capital stale test", () => {
  const entry = {
    id: "toyota",
    workforce: { fiscalYear: 2026, sourceIds: ["yuho-2026"] },
    sources: [{ id: "yuho-2026", docId: "S100AAAA" }],
  };
  it("is fresh only while fiscal year and docId both match", () => {
    expect(isStaleHumanCapital(entry, { fiscalYear: 2026, docId: "S100AAAA" })).toBe(false);
    expect(isStaleHumanCapital(entry, { fiscalYear: 2025, docId: "S100AAAA" })).toBe(true);
    expect(isStaleHumanCapital(entry, { fiscalYear: 2026, docId: "S100BBBB" })).toBe(true);
    expect(isStaleHumanCapital(entry, undefined)).toBe(true);
    expect(isStaleHumanCapital({ id: "x", sources: [] }, undefined)).toBe(false);
  });
});

describe("production-health", () => {
  it("samples one company per id prefix", () => {
    expect(sampleCompanyIds(["toyota", "sony-group", "sony-financial-group", "3-d-matrix"])).toEqual([
      "3-d-matrix",
      "sony-financial-group",
      "toyota",
    ]);
  });

  it("fails on a wrong status, a wrong redirect and a missing marker", async () => {
    const checks = healthChecks("https://kigyo-hyakka.com", ["toyota"]);
    const fake = async (url: string) => {
      if (url.includes("www.")) return { status: 200, headers: new Headers(), text: async () => "" };
      if (url.includes("toyota")) return { status: 404, headers: new Headers(), text: async () => "" };
      if (url.startsWith("http://"))
        return { status: 301, headers: new Headers({ location: "https://kigyo-hyakka.com/" }), text: async () => "" };
      return { status: 200, headers: new Headers(), text: async () => "日本企業百科事典 <urlset" };
    };
    const verdicts = await runHealthChecks(checks, fake);
    expect(verdicts.filter((v) => !v.ok).map((v) => v.id)).toEqual(["www-redirect", "company:toyota"]);
  });
});
