import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// JCE-249: the operator's real-device check (2026-12-09) asked for the
// industry page's scope line (period, coverage, source) off the first screen
// and the industry's make-up hidden. The scope information moves to the
// annotations at the very bottom and the make-up sits behind a tap-to-open
// disclosure. JCE-289: the operator (2026-12-15) removed the example-company
// chips from the first screen. JCE-295: the operator (2026-12-16) removed the
// all-companies link too (the 企業 tab carries it) and compacted the hero.
// JCE-296: a further ~130px compaction so the production-stage cards start
// inside the first screen.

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

  it("keeps the example-company chips off the first screen (JCE-289)", () => {
    expect(header).not.toContain("気になる会社から見る");
    expect(header).not.toContain("industry_to_company");
  });

  it("keeps the all-companies link out of the hero (JCE-295)", () => {
    expect(header).not.toContain("社をすべて見る");
    expect(header).not.toContain('href="#companies"');
    // The English wordmark rides the breadcrumb line, not its own row.
    expect(header).toContain("justify-between");
    expect(header).not.toContain("mt-2 text-[clamp");
  });

  it("keeps period, coverage and source in the bottom annotations", () => {
    const annotations = page.slice(page.indexOf("<PageAnnotations"));
    expect(annotations).toContain("対象期：主たる業界の各社の最新期");
    expect(annotations).toContain("対象：この業界に関係する掲載企業");
    expect(annotations).toContain("出典：有価証券報告書（EDINET）");
    // The annotations come after all body content.
    expect(page.indexOf("<PageAnnotations")).toBeGreaterThan(page.indexOf('placement="industry-inline"'));
  });

  it("compacts the first panel so the stage cards start in view (JCE-296)", () => {
    expect(page).toContain('className="pt-3.5 md:pt-12"');
    expect(page).toContain('contentClassName="mt-2.5 md:mt-9"');
    expect(page).not.toContain('eyebrow="About"');
    expect(page).toContain("line-clamp-2 text-sm");
    expect(page).toContain("compact />");
  });
});
