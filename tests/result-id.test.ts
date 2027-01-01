import { describe, expect, it } from "vitest";
import { companyAnalysis } from "../src/lib/company-analysis";
import { METRIC_CHANGES, REPORT_CHANGES } from "../src/lib/metric-changes";
import { reportMetrics } from "../src/lib/report-metrics";
import { CALCULATION_VERSION, resultId } from "../src/lib/result-id";
import { companies } from "../src/data/companies";
import type { Company } from "../src/types/company";

const idOf = (c: Company, all: Company[]) => resultId(c, reportMetrics(c, all), companyAnalysis(c, all));

/** JCE-469: a printed report names the result it shows, and the number can be checked by computing it again. */
describe("the result ID", () => {
  const own = companies.find((c) => c.id === "nintendo")!;
  const industry = own.industries[0]!.industryId;
  const peers = companies.filter((c) => c.industries[0]?.industryId === industry);

  it("is the same for the same inputs, and short enough to read out", () => {
    expect(idOf(own, peers)).toBe(idOf(structuredClone(own), peers));
    expect(idOf(own, peers)).toMatch(/^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  });

  it("changes with a figure of the company, and with a peer that moves its position", () => {
    const last = own.financials.at(-1)!;
    const corrected = { ...own, financials: [...own.financials.slice(0, -1), { ...last, revenue: last.revenue! + 1 }] };
    expect(idOf(corrected, peers)).not.toBe(idOf(own, peers));
    expect(idOf(own, peers.filter((c, i) => c.id === own.id || i % 2 === 0))).not.toBe(idOf(own, peers));
  });

  it("carries the day and the number of the last change of a definition", () => {
    expect(CALCULATION_VERSION).toMatch(new RegExp(`^\\d{4}-\\d{2}-\\d{2}-${METRIC_CHANGES.length + REPORT_CHANGES.length}$`));
  });
});
