import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// JCE-249: the operator's real-device check (2026-12-09) asked for the
// industry page's scope line (period, coverage, source) off the first screen
// and the industry's make-up hidden. The scope information moves to the
// annotations at the very bottom, the make-up sits behind a tap-to-open
// disclosure, and the company chips stay on the first screen.

const root = join(__dirname, "..");
const page = readFileSync(join(root, "src/app/industries/[industry-id]/page.tsx"), "utf8");

const header = page.slice(page.indexOf("<header"), page.indexOf("</header>"));

describe("JCE-249 industry first screen", () => {
  it("keeps the scope line out of the header", () => {
    expect(header).not.toContain("ScopeLine");
    expect(header).not.toContain("対象期");
  });

  it("hides the industry's make-up behind a tap-to-open disclosure", () => {
    expect(header).toContain("<details");
    expect(header).toContain("業界の構成");
    expect(header).toContain("を見る ＋");
    // The toggle is a 44px tap target (JCE-243).
    expect(header).toMatch(/<summary className="[^"]*min-h-11/);
  });

  it("keeps the company chips on the first screen", () => {
    expect(header).toContain("気になる会社から見る");
    expect(header).toContain("industry_to_company");
  });

  it("keeps period, coverage and source in the bottom annotations", () => {
    const annotations = page.slice(page.indexOf("<PageAnnotations"));
    expect(annotations).toContain("対象期：主たる業界の各社の最新期");
    expect(annotations).toContain("対象：この業界に関係する掲載企業");
    expect(annotations).toContain("出典：有価証券報告書（EDINET）");
    // The annotations come after all body content.
    expect(page.indexOf("<PageAnnotations")).toBeGreaterThan(page.indexOf('placement="industry-inline"'));
  });
});
