import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// JCE-253 (roadmap 71): the free-preview-to-paid transitions of the company
// report, counted by name only after consent (JCE-056 unchanged).
const read = (path: string) => readFileSync(path, "utf8");

describe("report preview funnel measurement (JCE-253)", () => {
  it("registers the transition event names in the analytics guard", () => {
    const guard = read("src/lib/analytics/guard.ts");
    for (const name of ["premium_to_report_preview", "report_preview_view", "report_preview_to_premium", "report_preview_open", "begin_checkout"]) {
      expect(guard).toContain(`"${name}"`);
    }
  });

  it("counts the premium page's invitation into the free preview", () => {
    expect(read("src/components/engagement/report-preview-invite.tsx")).toContain('trackEvent("premium_to_report_preview")');
  });

  it("counts each visit that reads the preview, once per mount, apart from the one claim", () => {
    const gate = read("src/components/company/analysis-gate.tsx");
    expect(gate).toContain('trackEvent("report_preview_view")');
    expect(gate).toContain("previewViewCounted");
    expect(gate).toContain('trackEvent("report_preview_open")');
  });

  it("counts preview exits to the premium page from the banner and the chapter notices", () => {
    const gate = read("src/components/company/analysis-gate.tsx");
    expect(gate.split('event="report_preview_to_premium"').length - 1).toBe(2);
  });

  it("counts every Stripe departure as begin_checkout, including the /learn beta offer", () => {
    expect(read("src/components/engagement/beta-offer.tsx")).toContain('event="begin_checkout"');
    expect(read("src/app/premium/page.tsx")).toContain('event="begin_checkout"');
  });
});
