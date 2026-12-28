/**
 * Company page tabs, integrated (operator approval 2026-12-22).
 *
 * The page used to expose every section as its own tab — up to eighteen —
 * plus four bars. Sections now sit inside seven tabs, in reading order:
 * 概要 / 事業 / 業績 / 給与・人的資本 / つながり / 出典・一次資料 /
 * 分析・学ぶ. This is an integration of entrances only: source classes stay
 * separated section by section (verified filings apart from the official
 * site's unverified claims), the free-registration gate (plan A) still hangs
 * on each section, annotations still collect at the page bottom, and every
 * old section anchor (#business, #value-chain, …) still resolves — it opens
 * the tab that now contains the section and lands on it.
 *
 * Panel ids are the sections' existing ids (`data-tab-panel`); tab ids reuse
 * the lead section's anchor where one exists, so hashes written before the
 * integration keep their meaning.
 */
export const COMPANY_TABS = [
  { id: "overview", panels: ["overview", "history"] },
  {
    id: "business",
    panels: ["detail-segments", "business", "value-chain", "perspectives", "patent-subsidy", "government-records", "official-site"],
  },
  { id: "financials", panels: ["detail-financials", "financials", "detail-peers", "industry", "bank-figures", "orders", "regional-assets", "facilities", "facility-plans", "borrowings", "dividends", "share-count", "buybacks", "plans", "market"] },
  { id: "detail-human", panels: ["detail-human", "workplace"] },
  { id: "connections", panels: ["detail-network", "connections", "trading", "holdings", "shareholders", "large-holdings", "meeting-votes", "governance"] },
  { id: "sources", panels: ["detail-filings", "sources"] },
  { id: "report", panels: ["training", "report"] },
] as const;

export type CompanyTabId = (typeof COMPANY_TABS)[number]["id"];

const PANEL_TO_TAB = new Map<string, CompanyTabId>(
  COMPANY_TABS.flatMap((tab) => tab.panels.map((panel) => [panel, tab.id] as const)),
);

/** The tab a section panel belongs to; undefined for an unknown panel. */
export function tabForPanel(panelId: string): CompanyTabId | undefined {
  return PANEL_TO_TAB.get(panelId);
}

/**
 * The tabs to show for a company, given the panels it actually renders.
 * A tab with no panel is not shown, so a thin entry stays a short page.
 * The mode switch reorders the lead tabs only (job seekers meet pay first,
 * investors meet results first); 概要 always leads and the selected tab is
 * kept across modes.
 */
export function visibleCompanyTabs(
  presentPanels: ReadonlySet<string>,
  mode: "job" | "investor",
): CompanyTabId[] {
  const present = COMPANY_TABS.filter((tab) =>
    tab.panels.some((panel) => presentPanels.has(panel)),
  ).map((tab) => tab.id);
  const lead: CompanyTabId[] =
    mode === "job"
      ? ["overview", "detail-human", "business", "financials"]
      : ["overview", "financials", "business", "detail-human"];
  const rank = new Map(lead.map((id, i) => [id, i]));
  return present.sort(
    (a, b) => (rank.get(a) ?? lead.length) - (rank.get(b) ?? lead.length),
  );
}
