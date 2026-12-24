import { describe, expect, it } from "vitest";
import { compareParagraphs } from "../scripts/filing-text/changes.mjs";

/** What changed between two years' filings (JCE-376): shown as printed, and only what changed in words. */
describe("comparing two filings' paragraphs", () => {
  const before = [
    "当連結会計年度末（2025年3月31日）現在、当社グループが判断したものであります。",
    "為替相場の変動により、当社グループの業績は影響を受ける可能性があります。",
    "新型コロナウイルス感染症の拡大により、店舗の営業に影響が出る可能性があります。",
  ];
  const after = [
    "当連結会計年度末（2026年3月31日）現在、当社グループが判断したものであります。",
    "為替相場の急激な変動により、当社グループの業績及び財政状態は影響を受ける可能性があります。",
    "生成AIの利用に伴い、情報の漏えいや著作権の侵害が生じるおそれがあります。",
  ];

  it("tells new, gone and rewritten paragraphs apart, and ignores a moved date", () => {
    expect(compareParagraphs(before, after)).toEqual({ same: 1, added: [after[2]], removed: [before[2]], rewritten: [{ before: before[1], after: after[1] }] });
  });

  it("accounts for every paragraph on both sides", () => {
    const r = compareParagraphs([...before, before[0]], after);
    expect(r.same + r.added.length + r.rewritten.length).toBe(after.length);
    expect(r.same + r.removed.length + r.rewritten.length).toBe(before.length + 1);
    expect(compareParagraphs(before, before)).toEqual({ same: 3, added: [], removed: [], rewritten: [] });
  });
});
