import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { companySchema } from "@/lib/content/schemas";
import { LongHistorySection, longHistoryAnnotations } from "@/components/company/long-history-section";
import { PageAnnotations } from "@/components/annotations/page-annotations";
import { financialCsv } from "@/lib/financial-summary";
import type { Company, FinancialRecord } from "@/types/company";

/**
 * JCE-322: the long history shows every registered year (14期 and more, no ten-year cut) and the printed
 * cash-flow rows and dividend per share where registered — a column only when some year carries it, a blank
 * (—) where the key is absent, 0 shown as 0, and every new label in Japanese and English.
 */

function loadCompany(id: string): Company {
  return companySchema.parse(JSON.parse(readFileSync(`src/data/companies/${id}.json`, "utf8"))) as Company;
}

const CASH_KEYS = ["operatingCashFlow", "investingCashFlow", "financingCashFlow", "cashAndEquivalentsEnd", "dividendPerShare"] as const;

function withoutCash(records: FinancialRecord[]): FinancialRecord[] {
  return records.map((r) => {
    const copy = { ...r };
    for (const k of CASH_KEYS) delete copy[k];
    return copy;
  });
}

const render = (company: Company) => renderToStaticMarkup(createElement(LongHistorySection, { company }));
const bottom = (company: Company) =>
  renderToStaticMarkup(
    createElement(PageAnnotations, {
      groups: [{ id: "annotations-financials-detail", title: "財務の詳細", notes: longHistoryAnnotations(company) }],
    }),
  );
/** The desktop table's body only, so the phone blocks and captions do not count. */
const tbody = (html: string) => html.slice(html.indexOf("<tbody>"), html.indexOf("</tbody>"));

describe("long history at 14 years", () => {
  // エービーシー・マート: 14 registered years, every one with the cash-flow rows and the dividend.
  const company = loadCompany("abc-mart");

  it("draws every registered year in the table, the phone blocks, the chart and the CSV", () => {
    expect(company.financials).toHaveLength(14);
    const html = render(company);
    expect(html).toContain("長期推移（14期）");
    expect(html).toContain("Long history (14 fiscal years)");
    expect(tbody(html).match(/<th scope="row"/g)).toHaveLength(14);
    // Phone blocks: one <li> per year in the stacked list.
    expect((html.match(/<li class="py-2\.5">/g) ?? []).length).toBe(14);
    // 14 columns do not fit the 560 viewBox at full label size; it widens instead of overlapping.
    const widths = [...html.matchAll(/viewBox="0 0 (\d+(?:\.\d+)?) 260"/g)].map((m) => Number(m[1]));
    expect(widths.length).toBeGreaterThan(0);
    for (const w of widths) expect(w).toBeGreaterThanOrEqual(14 * 54);
    const csv = financialCsv(company.name, company.financials).trim().split("\r\n");
    expect(csv).toHaveLength(2 + 14);
    expect(bottom(company)).toContain("・14期）");
  });

  it("adds the four cash rows and the dividend in yen, apart from the million-yen amounts", () => {
    const html = render(company);
    for (const label of ["営業キャッシュ・フロー", "投資キャッシュ・フロー", "財務キャッシュ・フロー", "現金及び現金同等物の期末残高"]) {
      expect(html).toContain(`<th scope="col" class="py-2 pr-4 text-right font-semibold"><span data-l="ja">${label}</span>`);
    }
    expect(html).toContain("1株当たり配当額（円・提出会社）");
    expect(html).toContain("1株当たり配当額（提出会社・円）");
    // The dividend as printed, decimals kept (56.67 after the share split), never rounded to a whole yen.
    expect(tbody(html)).toContain(">56.67<");
    // No derived figure: no free cash flow, no ratio of the new rows.
    expect(html).not.toMatch(/フリー|配当性向|配当利回り|Free cash flow/);
  });

  it("states the new rows in the existing page-bottom basis note, both languages", () => {
    const notes = bottom(company);
    expect(notes).toContain("1株当たり配当額（提出会社、円）も同じ表の印字値");
    expect(notes).toContain("dividend per share (filing company, yen) are printed values of the same table");
  });

  it("puts the printed yen values in the CSV, appended after the existing columns", () => {
    const [, header, first] = financialCsv(company.name, company.financials).trim().split("\r\n");
    expect(header!.split(",").slice(-5)).toEqual([
      "営業キャッシュ・フロー（円）",
      "投資キャッシュ・フロー（円）",
      "財務キャッシュ・フロー（円）",
      "現金及び現金同等物の期末残高（円）",
      "1株当たり配当額（円・提出会社）",
    ]);
    const oldest = [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd))[0]!;
    expect(first!.split(",").slice(-5)).toEqual(
      [oldest.operatingCashFlow, oldest.investingCashFlow, oldest.financingCashFlow, oldest.cashAndEquivalentsEnd, oldest.dividendPerShare].map(String),
    );
  });
});

describe("long history without, or with part of, the cash rows", () => {
  const base = loadCompany("abc-mart");

  it("draws no cash column, no dividend column and no extra note where no year carries them", () => {
    const company = { ...base, financials: withoutCash(base.financials) };
    const html = render(company);
    expect(html).not.toContain("キャッシュ・フロー");
    expect(html).not.toContain("1株当たり配当額");
    expect(html).not.toContain("Operating cash flow");
    expect(bottom(company)).not.toContain("1株当たり配当額");
    // The CSV keeps its columns and leaves the cells empty.
    const row = financialCsv(company.name, company.financials).trim().split("\r\n")[2]!;
    expect(row.endsWith(",,,,,")).toBe(true);
  });

  it("shows a column for each item one year carries, a blank (—) for an absent key and 0 as 0", () => {
    const records = withoutCash(base.financials).sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
    records[0] = { ...records[0]!, operatingCashFlow: 0, dividendPerShare: 0 };
    records[1] = { ...records[1]!, operatingCashFlow: -1_500_000_000 };
    const company = { ...base, financials: records };
    const html = render(company);
    const body = tbody(html);
    expect(html).toContain("営業キャッシュ・フロー");
    expect(html).not.toContain("投資キャッシュ・フロー");
    expect(html).not.toContain("現金及び現金同等物の期末残高");
    expect(html).toContain("1株当たり配当額（円・提出会社）");
    const rows = body.split("</tr>");
    // 0 is a printed value, not a blank.
    expect(rows[0]).toMatch(/<td class="py-2\.5 pr-4 text-right">0<\/td><td class="py-2\.5 pr-4 text-right">0<\/td>/);
    // A negative year in the table: the table's own minus sign, as for a net loss.
    expect(rows[1]).toContain(">−1,500<");
    // Later years carry neither key: blank, both columns.
    expect(rows.at(-2)).toMatch(/<td class="py-2\.5 pr-4 text-right">—<\/td><td class="py-2\.5 pr-4 text-right">—<\/td>/);
    // The phone blocks: ▲ in 億円, — where absent.
    expect(html).toContain("▲15");
  });
});

describe("long history in English", () => {
  it("gives every new label and the note an English span", () => {
    const company = loadCompany("abc-mart");
    const html = render(company);
    for (const en of [
      "Operating cash flow",
      "Investing cash flow",
      "Financing cash flow",
      "Cash and equivalents at year end",
      "Dividend per share (yen, filing company)",
      "Dividend per share (filing company, yen)",
    ]) {
      expect(html).toContain(`<span data-l="en" lang="en" hidden="">${en}</span>`);
    }
    // Japanese is never left without its English twin in the new header cells.
    const ja = html.match(/<span data-l="ja">(営業|投資|財務)キャッシュ・フロー<\/span>/g) ?? [];
    const en = html.match(/<span data-l="en" lang="en" hidden="">(Operating|Investing|Financing) cash flow<\/span>/g) ?? [];
    expect(ja.length).toBe(en.length);
  });
});
