import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { companyMetrics } from "@/lib/company-metrics";
import { companySchema } from "@/lib/content/schemas";
import { FinancialSection, financialSectionAnnotations } from "@/components/company/financial-section";
import { RelatedCompanies, relatedCompaniesAnnotations } from "@/components/company/related-companies";
import { PageAnnotations } from "@/components/annotations/page-annotations";

/**
 * 注釈の最下部集約, detail layer: with annotations="collected" a section
 * carries no source reference inside it, and the same reference is supplied
 * by the section's builder for the page-bottom 注釈・出典. The wording is
 * unchanged; only the placement moves. トヨタ自動車 carries the financials and 横河電機 the ties, so both shapes are exercised on registered data.
 */
function loadCompany(id: string) {
  return companySchema.parse(JSON.parse(readFileSync(`src/data/companies/${id}.json`, "utf8")));
}

describe("detail-layer annotation collection", () => {
  it("moves financial comparability notes and references to the builder", () => {
    const company = loadCompany("toyota");
    const collected = renderToStaticMarkup(
      createElement(FinancialSection, { company: company, annotations: "collected" }),
    );
    expect(collected).not.toContain("出典一覧");
    expect(collected).not.toContain("グラフの数値は単位未満を四捨五入しています");
    // The period line over the charts and the table unit stay beside the figures.
    expect(collected).toContain("単位：百万円");
    const notes = financialSectionAnnotations(company);
    const bottom = renderToStaticMarkup(
      createElement(PageAnnotations, {
        groups: [{ id: "annotations-financials-detail", title: "財務の詳細", notes }],
      }),
    );
    expect(bottom).toContain("グラフの数値は単位未満を四捨五入しています");
    expect(bottom).toContain("出典一覧");
  });

  it("says why the filing prints no regional revenue, with its source, and makes no ratio of it (JCE-351)", () => {
    const { regionalRevenue: _table, regionalRevenueAbsence: _reason, ...edion } = loadCompany("edion");
    const latest = [...edion.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).at(-1)!;
    const company = companySchema.parse({
      ...edion,
      regionalRevenueAbsence: { fiscalYear: latest.fiscalYear, periodEnd: latest.periodEnd, reason: "mostly-home", sourceIds: latest.sourceIds },
    });
    const html = renderToStaticMarkup(createElement(FinancialSection, { company }));
    expect(html).toContain("国内の売上が大部分を占めるため、有価証券報告書は地域別の売上の記載を省略しています。");
    expect(html).toContain("because sales in Japan make up most of the total");
    expect(html).toContain(latest.fiscalYear);
    expect(companyMetrics(company)!.overseasSalesRatio).toBeNull();
  });

  it("moves each tie's source reference to the builder, headed by the company", () => {
    const company = loadCompany("yokogawa-electric");
    const relations = company.relatedCompanies.slice(0, 2).map((relation) => ({
      company: company,
      relation,
    }));
    const collected = renderToStaticMarkup(
      createElement(RelatedCompanies, {
        relations,
        inbound: [],
        sources: company.sources,
        annotations: "collected",
      }),
    );
    expect(collected).not.toContain("出典一覧");
    const notes = relatedCompaniesAnnotations(relations, [], company.sources);
    expect(notes).toHaveLength(relations.length);
    const bottom = renderToStaticMarkup(
      createElement(PageAnnotations, {
        groups: [{ id: "annotations-connections-detail", title: "つながりの詳細", notes }],
      }),
    );
    expect(bottom).toContain("出典一覧");
  });
});
