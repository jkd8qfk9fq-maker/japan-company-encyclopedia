import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * JCE-246 (roadmap 52): predict → disclosure → check as the continuation of the company page.
 * The three legs already existed (the prediction panel JCE-083, 直近の開示 JCE-244, the one
 * question at the page foot JCE-245); what was missing was the one-tap connection between them.
 * These checks pin the connections and their guards: no link to a panel that is not on the page,
 * event names only (JCE-056), and the existing destinations kept where the panel is absent.
 */

const read = (path: string) => readFileSync(path, "utf8");

describe("prediction loop connection (JCE-246)", () => {
  it("sends the answered one question to the same page's prediction panel, lessons otherwise", () => {
    const card = read("src/components/company/company-one-question.tsx");
    expect(card).toContain('event="company_to_prediction"');
    expect(card).toContain('href="#prediction"');
    expect(card).toContain("hasPrediction ?");
    // The JCE-245 exit stays for companies whose page carries no prediction panel.
    expect(card).toContain('event="company_to_learn"');
    // The foot of the page only claims a panel exists when the company view rendered one:
    // both are gated on the same records check.
    expect(read("src/components/company/company-view.tsx")).toContain(
      "<EditorialLinks company={company} hasPrediction={prediction.records.length > 0} />",
    );
    expect(read("src/components/company/editorial-links.tsx")).toContain("hasPrediction={hasPrediction}");
  });

  it("opens the answer check in one tap from each 直近の開示 row that has a panel", () => {
    const page = read("src/app/disclosures/page.tsx");
    expect(page).toContain('event="disclosures_to_prediction"');
    expect(page).toContain("href={`/companies/${company.id}#prediction`}");
    // Guarded by the same records check, so no row links to a dead anchor.
    expect(page).toContain("predictionDataFor(company).records.length > 0");
    expect(page).toContain("hasPrediction.has(company.id)");
    // The JCE-244 destinations stay: company page and the original PDF.
    expect(page).toContain('event="disclosures_to_company"');
    expect(page).toContain("disclosure2dl.edinet-fsa.go.jp");
  });

  it("points a recorded prediction at 直近の開示, where the next filing appears", () => {
    const panel = read("src/components/engagement/prediction-panel.tsx");
    expect(panel).toContain('href="/disclosures"');
    expect(panel).toContain("直近の開示");
    // The panel keeps its own anchor and its existing measurement.
    expect(panel).toContain('id="prediction"');
    expect(panel).toContain('trackEvent("prediction_set")');
  });

  it("counts the two new legs by name only", () => {
    const guard = read("src/lib/analytics/guard.ts");
    expect(guard).toContain('"company_to_prediction"');
    expect(guard).toContain('"disclosures_to_prediction"');
  });
});
