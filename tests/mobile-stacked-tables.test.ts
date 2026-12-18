import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// JCE-273: wide figure tables stack on a phone instead of scrolling
// sideways, and the network diagram becomes a 2x2 grid. These guards pin
// the shape so a later restyle cannot silently bring the scroll back.

const root = join(__dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

const stacked = read("src/components/company/stacked-rows.tsx");
const tracker = read("src/components/company/report-change-tracker.tsx");
const report = read("src/components/company/company-report.tsx");
const analysis = read("src/components/company/company-analysis.tsx");
const financial = read("src/components/company/financial-section.tsx");
const detail = read("src/components/company/company-detail/company-detail.tsx");
const detailCss = read("src/components/company/company-detail/company-detail.module.css");
const industryCharts = read("src/components/industry/industry-charts.tsx");
const industryFigures = read("src/components/industry/industry-figures.tsx");

describe("JCE-273 stacked phone tables", () => {
  it("stacked rows are phone-only and the desktop table returns for print", () => {
    expect(stacked).toContain("md:hidden print:hidden");
    for (const src of [tracker, report, analysis, financial, industryCharts, industryFigures]) {
      expect(src).toContain("StackedRows");
      expect(src).toContain("hidden overflow-x-auto md:block print:block");
      expect(src).not.toContain("表は横にスクロールできます");
    }
  });

  it("period cells round to 億円 and say where the exact printed values are", () => {
    expect(stacked).toContain("formatOku");
    expect(report).toContain("億円に丸めた表示");
    expect(financial).toContain("億円に丸めた表示");
    expect(detail).toContain("金額は億円に丸めている"); // JCE-315: the note moved into the bottom annotations
  });

  it("company detail tables hide on a phone and the network diagram is 2x2", () => {
    expect(detail.match(/desktopTableWrap/g)).toHaveLength(3);
    expect(detail).toContain("networkMobileGrid");
    const block = detailCss.slice(detailCss.lastIndexOf("JCE-273"));
    expect(block).toMatch(/\.desktopTableWrap\s*\{\s*display: none;/);
    expect(block).toMatch(/\.networkMobileGrid\s*\{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
    expect(block).toMatch(/\.sectionHead\s*\{[^}]*flex-wrap: wrap;/);
    expect(block).toMatch(/\.sectionPeriod\s*\{[^}]*flex: none;/);
  });
});
