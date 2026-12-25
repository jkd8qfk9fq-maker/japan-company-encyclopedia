import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { COMPANY_TABS, tabForPanel, visibleCompanyTabs } from "@/lib/company-tabs";

// Seven-tab integration (operator approval 2026-12-22): eighteen section
// tabs and four bars collapse to seven tabs and two bars, entrances only —
// source classes, the section-level registration gate and every old anchor
// stay as they were.
describe("company seven-tab integration", () => {
  it("maps every section panel into exactly one of the seven tabs", () => {
    const panels = COMPANY_TABS.flatMap((tab) => [...tab.panels]);
    expect(COMPANY_TABS).toHaveLength(7);
    expect(new Set(panels).size).toBe(panels.length);
    for (const panel of [
      "overview", "history",
      "detail-segments", "business", "value-chain", "perspectives", "official-site",
      "detail-financials", "financials", "detail-peers", "industry", "orders", "market",
      "detail-human",
      "detail-network", "connections", "trading", "holdings", "shareholders",
      "detail-filings", "sources",
      "training", "report",
    ]) {
      expect(tabForPanel(panel), panel).toBeDefined();
    }
  });

  // 役員と監査 (JCE-410) and 設備がある地域 (JCE-414) were written, reviewed and tested, and stayed hidden: no tab held them.
  it("holds every section the company page draws", () => {
    const dir = join(process.cwd(), "src/components/company");
    const drawn = readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((f) => f.endsWith(".tsx"))
      .flatMap((f) => [...readFileSync(join(dir, f), "utf8").matchAll(/<CompanySection\s+id="([a-z-]+)"|data-tab-panel="([a-z-]+)"/g)].map((m) => m[1] ?? m[2]));
    expect(drawn.length).toBeGreaterThan(20);
    expect(drawn.filter((id) => tabForPanel(id) === undefined)).toEqual([]);
  });

  it("keeps old anchors opening the tab that contains the section", () => {
    expect(tabForPanel("business")).toBe("business");
    expect(tabForPanel("value-chain")).toBe("business");
    expect(tabForPanel("official-site")).toBe("business");
    expect(tabForPanel("financials")).toBe("financials");
    expect(tabForPanel("connections")).toBe("connections");
    expect(tabForPanel("shareholders")).toBe("connections");
    expect(tabForPanel("sources")).toBe("sources");
    expect(tabForPanel("history")).toBe("overview");
    expect(tabForPanel("training")).toBe("report");
  });

  it("shows only tabs with a rendered panel, 概要 first, mode reordering the lead", () => {
    const all = new Set(COMPANY_TABS.flatMap((tab) => [...tab.panels]));
    expect(visibleCompanyTabs(all, "job")).toEqual([
      "overview", "detail-human", "business", "financials",
      "connections", "sources", "report",
    ]);
    expect(visibleCompanyTabs(all, "investor")).toEqual([
      "overview", "financials", "business", "detail-human",
      "connections", "sources", "report",
    ]);
    expect(visibleCompanyTabs(new Set(["overview", "report"]), "job")).toEqual([
      "overview", "report",
    ]);
  });

  // The panel map alone does not order the page: 財務の詳細 travels in its
  // own slot between 財務推移 and 競合比較, not with extraSections after
  // 競合比較, so the 業績 tab reads 財務推移 → 財務の詳細 → 競合比較 → 業界.
  it("renders 財務の詳細 between 財務推移 and 競合比較 in the 業績 tab", () => {
    const root = join(__dirname, "..");
    const detail = readFileSync(
      join(root, "src/components/company/company-detail/company-detail.tsx"),
      "utf8",
    );
    const view = readFileSync(join(root, "src/components/company/company-view.tsx"), "utf8");
    const css = readFileSync(
      join(root, "src/components/company/company-detail/company-detail.module.css"),
      "utf8",
    );
    expect(detail.indexOf('data-tab-panel="detail-financials"')).toBeLessThan(
      detail.indexOf("styles.orderFinancialsDetail"),
    );
    expect(detail.indexOf("styles.orderFinancialsDetail")).toBeLessThan(
      detail.indexOf('data-tab-panel="detail-peers"'),
    );
    expect(view).toContain("financialsSection={financialsSection}");
    // The flex order inside .sections agrees with the DOM order.
    const orderOf = (name: string) =>
      Number(css.match(new RegExp(`\\.${name} \\{ order: (\\d+); \\}`))?.[1]);
    expect(orderOf("orderFinancialsDetail")).toBeLessThan(orderOf("orderPeers"));
  });
});
