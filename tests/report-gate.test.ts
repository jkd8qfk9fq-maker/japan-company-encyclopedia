import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { previewCompanyIdFromPath } from "@/components/company/analysis-gate";

/**
 * The company report's door (JCE-171): the report as a whole is premium again. The entitlement is
 * the analysis layer's real-plan rule (`analysisEntitled`) — never PREMIUM_FEATURES_OPEN, which
 * keeps governing the features JCE-075 opened and this change leaves open. These source-level
 * assertions pin the wiring the browser checks then exercise: both report pages stand behind
 * ReportGate, the gate sends a settled non-subscriber to /premium, and the company page's main
 * entrance routes by the same rule.
 */
describe("the report door (JCE-171)", () => {
  it("stands at both report pages, the print page included", () => {
    for (const file of [
      "src/app/companies/[company-id]/report/page.tsx",
      "src/app/companies/[company-id]/report/print/page.tsx",
    ]) {
      const source = readFileSync(file, "utf8");
      expect(source).toContain("ReportGate");
      expect(source).toContain("<ReportGate>");
    }
  });

  it("judges by the real plan and sends a settled non-subscriber to /premium", () => {
    const gate = readFileSync("src/components/company/analysis-gate.tsx", "utf8");
    const door = gate.slice(gate.indexOf("export function ReportGate"));
    expect(door).toContain("analysisEntitled(plan)");
    expect(door).toContain('router.replace("/premium")');
    // While a cookie-carried code may still be checking, the notice stands instead of the redirect.
    expect(door).toContain("codeFromCookie()");
    expect(door).not.toContain("PREMIUM_FEATURES_OPEN");
  });

  it("routes the company page's report band by the same rule", () => {
    const cta = readFileSync("src/components/company/report-cta.tsx", "utf8");
    expect(cta).toContain('"use client"');
    expect(cta).toContain("analysisEntitled(plan)");
    expect(cta).toContain('"/premium"');
    expect(cta).toContain("/companies/${companyId}/report");
  });

  it("leaves the report's chapters ungated inside the component, and PremiumGate itself untouched", () => {
    const report = readFileSync("src/components/company/company-report.tsx", "utf8");
    // The word survives only in the JCE-171 comment recording the removal; no import, no wrapper.
    expect(report).not.toContain('from "@/components/company/premium-gate"');
    expect(report).not.toContain("<PremiumGate");
    const gate = readFileSync("src/components/company/premium-gate.tsx", "utf8");
    expect(gate).toContain("if (plan || PREMIUM_FEATURES_OPEN) return <>{children}</>;");
  });

  it("says the same thing on /premium and in the help page", () => {
    const premium = readFileSync("src/app/premium/page.tsx", "utf8");
    expect(premium).toContain("企業レポート（5期の数字・売上の内訳・業界の中での位置を、印刷できる1枚にまとめたもの）を読む");
    expect(premium).not.toContain("×（入口＝問いだけ）");
    const help = readFileSync("src/app/help/page.tsx", "utf8");
    expect(help).toContain("企業レポートが開きます");
    expect(help).not.toContain("企業レポート、見比べ・スクリーニングの上限も含みます");
  });
});

/**
 * The one exception to the door (JCE-189): the free preview of the report's head — the first
 * chapter of one company per browser, for a visit carrying an intent to try. These assertions pin
 * the wiring: the gate claims the browser's one company through the storage layer and counts the
 * first claim, the chapters past the first and the print actions render through the preview-aware
 * pieces, and /premium carries the invitation and says the same thing in its table.
 */
describe("the report head's free preview (JCE-189)", () => {
  it("claims the one company through the store and counts only the first claim", () => {
    const gate = readFileSync("src/components/company/analysis-gate.tsx", "utf8");
    expect(gate).toContain("claimReportPreview");
    expect(gate).toContain('trackEvent("report_preview_open")');
    expect(gate).toContain("reportPreviewStore");
    const guard = readFileSync("src/lib/analytics/guard.ts", "utf8");
    expect(guard).toContain('"report_preview_open"');
    const stores = readFileSync("src/lib/storage/stores.ts", "utf8");
    expect(stores).toContain("claimReportPreview");
    expect(stores).toContain("markReportPreviewIntent");
  });

  it("holds back the chapters past the first and the print actions inside the report", () => {
    const report = readFileSync("src/components/company/company-report.tsx", "utf8");
    expect(report).toContain("<ReportChapterGate>");
    expect(report).toContain("<ReportFullOnly>");
    // The forecasts chapter is free already and stays outside the chapter gate.
    const checkStart = report.indexOf('<Chapter id="check"');
    const checkChapter = report.slice(checkStart, report.indexOf("</Chapter>", checkStart));
    expect(checkChapter).not.toContain("ReportChapterGate");
  });

  it("invites the trial on /premium and says the same thing in the table", () => {
    const premium = readFileSync("src/app/premium/page.tsx", "utf8");
    expect(premium).toContain("まず1社、無料で読む");
    expect(premium).toContain("1社・第1章のみ無料体験");
    expect(premium).toContain("ReportPreviewInvite");
  });

  it("reads the company id from the report page's path, trailing slash included", () => {
    // This site runs with trailingSlash: true, so usePathname hands the gate the path with its
    // slash. The first shipped pattern demanded no slash, never matched, and read every visit as
    // "closed" — the preview never opened (the JCE-189 fix). Both shapes must give the id.
    expect(previewCompanyIdFromPath("/companies/toyota-motor/report/")).toBe("toyota-motor");
    expect(previewCompanyIdFromPath("/companies/toyota-motor/report")).toBe("toyota-motor");
    expect(previewCompanyIdFromPath("/companies/axyz/report/")).toBe("axyz");
    // The print page is never a preview, and neither is the company page itself.
    expect(previewCompanyIdFromPath("/companies/toyota-motor/report/print/")).toBeNull();
    expect(previewCompanyIdFromPath("/companies/toyota-motor/report/print")).toBeNull();
    expect(previewCompanyIdFromPath("/companies/toyota-motor/")).toBeNull();
    expect(previewCompanyIdFromPath(null)).toBeNull();
  });
});
