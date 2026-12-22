import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// JCE-294: company page sections are independent tabs at every width — the
// selected panel only, no anchor jump through one long page, and no
// explanatory text about how the tabs work.
describe("company section tabs", () => {
  const source = readFileSync(
    join(process.cwd(), "src/components/company/company-detail/company-detail.tsx"),
    "utf8",
  );
  const css = readFileSync(
    join(process.cwd(), "src/components/company/company-detail/company-detail.module.css"),
    "utf8",
  );

  it("leads with 概要 and selects one panel at a time", () => {
    expect(source).toContain('overview: B("概要", "Overview")');
    expect(source).toContain('useState<string>("overview")');
    expect(source).toContain("panel.hidden = tabForPanel(panel.dataset.tabPanel ?? \"\") !== activeTab");
    expect(source).toContain('role="tab" aria-selected={activeTab === section.id}');
    expect(source).not.toContain("currentSectionIndex");
  });

  it("keeps every core section as a panel in the document", () => {
    for (const id of ["detail-human", "detail-segments", "detail-financials", "detail-peers", "detail-network", "detail-filings"]) {
      expect(source).toContain(`data-tab-panel="${id}"`);
    }
    expect(source).toContain('data-tab-panel="overview"');
    expect(css).toContain(".page [data-tab-panel][hidden]");
  });

  it("opens the tab a hash points into and splits annotations by tab", () => {
    expect(source).toContain('closest<HTMLElement>("[data-tab-panel]")');
    expect(source).toContain('activeTab === "sources"');
    expect(source).toContain('"annotations-human": "detail-human"');
    expect(source).not.toContain("bottomTabs");
  });

  it("carries no tab-usage explanation text", () => {
    expect(source).not.toContain("いま見ている項目");
    expect(source).not.toContain("他の項目は表示していません");
    expect(source).not.toContain("この項目だけが出ます");
  });
});
