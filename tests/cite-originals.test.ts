import { describe, expect, it } from "vitest";
import { citeOriginals } from "../scripts/pipeline/cite-originals.mjs";

/** JCE-368: a partial correction does not print the figures it is cited for, so the filing it corrects is cited too. */
describe("citeOriginals", () => {
  const amendment = { id: "yuho-2026", title: "訂正有価証券報告書－第31期", publisher: "例", url: "https://example.jp/S100AAAB.pdf", docId: "S100AAAB", publishedAt: "2026-08-03", asOf: "2026-03-31", accessedAt: "2026-10-01" };
  const entry = { id: "x", sources: [amendment, { id: "site", title: "公式サイト", publisher: "例", url: "https://example.jp" }], financials: [{ revenue: 1, sourceIds: ["yuho-2026", "site"] }], business: { sourceIds: ["site"] } };
  const known = { parentOf: (d: string) => (d === "S100AAAB" ? "S100AAAA" : null), filing: (d: string) => (d === "S100AAAA" ? { title: "有価証券報告書－第31期", submittedAt: "2026-06-18" } : null), today: "2026-12-25" };

  it("adds the original after the correction and cites it wherever the correction is cited, once", () => {
    const { entry: next, added } = citeOriginals(entry, known);
    expect(added).toEqual(["yuho-2026-original"]);
    expect(next.sources.map((s: { id: string }) => s.id)).toEqual(["yuho-2026", "yuho-2026-original", "site"]);
    expect(next.sources[1]).toMatchObject({ docId: "S100AAAA", publishedAt: "2026-06-18", asOf: "2026-03-31" });
    expect(next.financials[0]).toEqual({ revenue: 1, sourceIds: ["yuho-2026", "yuho-2026-original", "site"] });
    expect(next.business.sourceIds).toEqual(["site"]);
    expect(citeOriginals(next, known)).toMatchObject({ entry: next, added: [] });
  });

  it("changes nothing when the original is not known", () => {
    expect(citeOriginals(entry, { ...known, filing: () => null })).toEqual({ entry, added: [], unknown: ["yuho-2026"] });
  });
});
