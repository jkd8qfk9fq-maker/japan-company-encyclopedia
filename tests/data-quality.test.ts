import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import accuracyJson from "@/data/data-accuracy.json";
import coverageJson from "@/data/data-coverage.json";
import { UI_DICTIONARY_EN } from "@/lib/ui-dictionary-en";

/** 「データの品質」 (JCE-367) shows what the scripts measured; these keep the page and the measurements one thing. */
describe("data quality", () => {
  const coverage = coverageJson as { measuredAt: string; companies: number; metrics: { key: string; label: string; have: number; absent: number; na: number; gap: number }[] };
  const accuracy = accuracyJson as { companies: number; population: number; counts: Record<"match" | "differs" | "unread", number> };

  it("accounts for every company under every metric, and agrees with the coverage floor", () => {
    const floor = JSON.parse(readFileSync("docs/quality/coverage-floor.json", "utf8")) as Record<string, number>;
    expect(coverage.metrics.map((m) => m.key)).toEqual(Object.keys(floor));
    for (const m of coverage.metrics) {
      expect(m.have + m.absent + m.na + m.gap, m.key).toBe(coverage.companies);
      expect(m.have, m.key).toBe(floor[m.key]);
      expect(UI_DICTIONARY_EN[m.label], `English for ${m.label}`).toBeDefined();
    }
  });

  it("states a sample, not the whole, and never drops what could not be read", () => {
    expect(accuracy.companies).toBeLessThan(accuracy.population);
    expect(accuracy.companies).toBeGreaterThanOrEqual(200);
    for (const count of Object.values(accuracy.counts)) expect(Number.isInteger(count) && count >= 0).toBe(true);
    const page = readFileSync("src/app/data-quality/page.tsx", "utf8");
    for (const word of ["照合できず", "誤りがないことの証明にはなりません"]) expect(page).toContain(word);
  });
});
