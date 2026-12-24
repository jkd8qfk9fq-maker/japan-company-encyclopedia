import { describe, expect, it } from "vitest";
import { previousFiling, sectionsOf } from "../scripts/pipeline/filing-dump.mjs";

/** JCE-365: the filing's own sections and tables, read whole and in order. */
describe("filing dump", () => {
  it("joins a section with its continuations, keeps both years of 主要な顧客, and reads the share-price table", () => {
    const html = `
      <table><tr><td>別の表</td></tr></table>
      <table><tr><td>最高株価（円）</td><td><ix:nonFraction name="x">1,234</ix:nonFraction></td><td>560</td></tr></table>
      <ix:nonNumeric name="jpcrp_cor:BusinessRisksTextBlock" continuedAt="c1"><p>前半。<ix:nonNumeric name="jpcrp_cor:Inner">入れ子</ix:nonNumeric></p></ix:nonNumeric>
      <p>ページの継ぎ目</p>
      <ix:continuation id="c1"><p>後半。</p></ix:continuation>
      <ix:nonNumeric name="jpcrp_cor:InformationForEachOfMainCustomersTextBlock"><p>前期</p></ix:nonNumeric>
      <ix:nonNumeric name="jpcrp_cor:InformationForEachOfMainCustomersTextBlock"><p>当期</p></ix:nonNumeric>`;
    const s = sectionsOf([html]);
    expect(s.BusinessRisksTextBlock).toEqual([[{ type: "paragraph", text: "前半。入れ子" }, { type: "paragraph", text: "後半。" }]]);
    expect(s.InformationForEachOfMainCustomersTextBlock).toEqual([[{ type: "paragraph", text: "前期" }], [{ type: "paragraph", text: "当期" }]]);
    expect(s.sharePriceTable).toEqual([[{ type: "table", rows: [["最高株価（円）", "1,234", "560"]] }]]);
  });

  it("finds the filing of the year before, and none across a changed fiscal year (JCE-375)", () => {
    const filings = [{ docID: "S100B", periodEnd: "2025-03-31" }, { docID: "S100A", periodEnd: "2024-03-31" }, { docID: "S100C", periodEnd: "2026-03-31" }];
    expect(previousFiling(filings, "2026-03-31")?.docID).toBe("S100B");
    expect(previousFiling(filings, "2024-12-31")).toBeNull();
    expect(previousFiling([{ docID: "S100D", periodEnd: "2023-02-28" }], "2024-02-29")?.docID).toBe("S100D");
  });
});
