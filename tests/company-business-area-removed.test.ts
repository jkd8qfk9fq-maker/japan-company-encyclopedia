import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// JCE-258: the operator's real-device check (2026-12-09) found the 事業領域
// category-card section takes space without adding much meaning, so it is
// removed from the company page. The hero position chips and the
// business-detail disclosure stay.

const root = join(__dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

const detail = read("src/components/company/company-detail/company-detail.tsx");
const detailCss = read("src/components/company/company-detail/company-detail.module.css");

describe("JCE-258 business-area section removed", () => {
  it("renders no 事業領域 heading or category cards", () => {
    expect(detail).not.toContain('id="detail-work"');
    expect(detail).not.toContain('B("事業領域", "Business areas")');
    expect(detailCss).not.toContain(".workGrid");
    expect(detailCss).not.toContain(".workCard");
  });

  it("keeps the hero position chips and the business-detail disclosure", () => {
    expect(detail).toContain("positionChips");
    expect(detail).toContain('id="detail-work-detail"');
    expect(detail).toContain("事業内容を詳しく見る");
  });

  it("points the bottom 事業 tab only at the segments section", () => {
    expect(detail).not.toContain('"detail-segments", "detail-work"');
  });
});
