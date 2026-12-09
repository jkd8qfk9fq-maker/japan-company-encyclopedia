import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * JCE-250 (roadmap 61-62): the earnings-night pattern. The disclosures entrance
 * states the three steps (pick a company that filed, read what earns on the
 * company page, check a prediction) and ends with one destination for a reader
 * with no company in mind (the diagnosis). The company page puts the newest
 * filing in one line under the meaning snapshot, title verbatim, and shows
 * nothing when the generated list holds no filing for the company.
 */

const read = (path: string) => readFileSync(path, "utf8");

describe("earnings-night pattern (JCE-250)", () => {
  it("states the three steps on the disclosures entrance, destinations unchanged", () => {
    const page = read("src/app/disclosures/page.tsx");
    expect(page).toContain("1. 出た会社を選ぶ");
    expect(page).toContain("2. 何が儲かっているか読む");
    expect(page).toContain("3. 予測と照合する");
    // Existing destinations stay: company page, original PDF, prediction check.
    expect(page).toContain('event="disclosures_to_company"');
    expect(page).toContain('event="disclosures_to_prediction"');
    expect(page).toContain("disclosure2dl.edinet-fsa.go.jp");
  });

  it("ends the list with one destination, the diagnosis, measured by name only", () => {
    const page = read("src/app/disclosures/page.tsx");
    expect(page).toContain('event="disclosures_to_diagnosis"');
    expect(page).toContain("utm_campaign=disclosures-night");
    expect(read("src/lib/analytics/guard.ts")).toContain('"disclosures_to_diagnosis"');
  });

  it("puts the newest filing beside the meaning snapshot, guarded on data", () => {
    const detail = read("src/components/company/company-detail/company-detail.tsx");
    expect(detail).toContain("data.filings.disclosures.length > 0");
    expect(detail).toContain("data.filings.disclosures[0].title");
    expect(detail).toContain('href="#detail-filings"');
    // The full list stays in the primary-sources section.
    expect(detail).toContain("<DisclosureTimeline");
  });
});
