import { describe, expect, it } from "vitest";
import { companies } from "../src/data/companies";
import { reportAvailability } from "../src/lib/report-availability";
import { reportMetrics } from "../src/lib/report-metrics";
import { valuationBasis } from "../src/lib/valuation-basis";

describe("what the report can and cannot give for a company (JCE-473)", () => {
  const of = (id: string) => {
    const c = companies.find((x) => x.id === id)!;
    return new Map(reportAvailability(c, reportMetrics(c, [c]), valuationBasis(c), true).map((a) => [a.key, a]));
  };

  it("says why in the words of the thing that is missing", () => {
    const bank = of("mitsubishi-ufj-financial-group");
    expect(bank.get("valuation")!.missing?.ja).toContain("銀行・保険・金融");
    expect(bank.get("cash")!.missing?.ja).toContain("銀行・保険・金融");
    expect(of("abc-mart").get("valuation")!.missing).toBeNull();
  });

  it("agrees with the data it speaks about", () => {
    for (const c of companies.filter((_, i) => i % 40 === 0)) {
      const a = new Map(reportAvailability(c, reportMetrics(c, [c]), valuationBasis(c), false).map((x) => [x.key, x]));
      expect(a.get("segments")!.missing === null, c.id).toBe(Boolean(c.segmentRevenue));
      expect(a.get("regions")!.missing === null, c.id).toBe(Boolean(c.regionalRevenue));
      expect(a.get("audit")!.missing, c.id).not.toBeNull();
    }
  });
});
