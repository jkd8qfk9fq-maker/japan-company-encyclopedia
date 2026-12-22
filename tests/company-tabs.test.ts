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
      "detail-financials", "financials", "detail-peers", "industry",
      "detail-human",
      "detail-network", "connections",
      "detail-filings", "sources",
      "training", "report",
    ]) {
      expect(tabForPanel(panel), panel).toBeDefined();
    }
  });

  it("keeps old anchors opening the tab that contains the section", () => {
    expect(tabForPanel("business")).toBe("business");
    expect(tabForPanel("value-chain")).toBe("business");
    expect(tabForPanel("official-site")).toBe("business");
    expect(tabForPanel("financials")).toBe("financials");
    expect(tabForPanel("connections")).toBe("connections");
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
});
