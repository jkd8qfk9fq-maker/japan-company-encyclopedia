/**
 * Full statements (JCE-092): read one consolidated fiscal year's income statement and balance sheet
 * out of a filing's XBRL (EDINET type=5 CSV) and add them to the entry as `financialStatements`,
 * for the learning layer's Phase B exercises.
 *
 * Why mechanical: the figures, their labels and their order are all in the tagged XBRL, so reading
 * them by hand would only add a transcription step that can go wrong. What a person must still do
 * is decide WHICH rows are kept — that choice is the element map below, and it is deliberately
 * narrow: the rows the Phase B exercises read, plus the section totals those rows sit inside.
 * Rows no exercise uses (allowances, lease obligations, provisions) are not transcribed.
 *
 * Nothing is kept on trust. Before a year is written it must agree, exactly, with the entry's own
 * `financials` record for the same year (revenue, the middle profit line, net income, total assets,
 * net assets — all read earlier from the same filing's five-year table) and its own stage
 * arithmetic must close (revenue − cost of sales = gross profit, and so on down both statements).
 * A year that fails either check is reported and skipped, never repaired by hand.
 *
 * Usage:
 *   node scripts/research/statement-details.mjs <company-id> [<company-id> ...] [--write]
 * Without --write it prints what it would add. Needs EDINET_API_KEY (see scripts/research/edinet.mjs).
 *
 * --write --bulk (JCE-098): the mass-expansion mode. Cache-only — a company whose filing is not
 * already in the local document cache is skipped, never fetched — and, following the JCE-097
 * backfill precedent for mechanical bulk additions, it writes no per-company revision file and
 * does not touch `updatedAt`; the batch is recorded in docs/decisions.md instead. Each company
 * prints one machine-readable result line (BULK-RESULT …) for the batch log.
 *
 * `--write --bulk --missing --fetch` (JCE-353): the same mode over every entry that holds no statements, or none for its
 * newest year (JCE-387: only that year is added, and what is on file stays as it is), reading the
 * filing each entry already cites when the cache lacks it. Started by hand with backfill_statements in refresh-financials.yml.
 *
 * History extension (JCE-223): `--extend-history` adds the older years of the five-year record
 * (the 3rd–5th latest) to entries that already hold statements, reading the older 有価証券報告書
 * themselves — a filing carries its current and prior year, so the filings of two and four years
 * ago fill the gap. Candidates are found from EDINET's day indexes (scanned once into a compact
 * filing map in the cache), matched by EDINETコード (証券コード only where the entry has none),
 * and for each original filing only its latest 訂正有価証券報告書 — the document of record — is
 * read; a year that fails the same gates as above is reported with its reason and not written,
 * and the next candidate filing (e.g. the following year's 前期欄, whose comparative column is
 * restated) may still supply it. Purely additive: existing blocks, `updatedAt` and revisions are
 * untouched (the JCE-097/098 bulk precedent), and each filing actually read is added to the
 * entry's `sources` so the block's docId resolves. One HIST-RESULT line per company.
 * `--extend-history --recent-gaps` takes the entries that lack a year among their newest five (JCE-458).
 *
 * Cash flow (JCE-102): the same reading also takes the two cash-flow rows the analysis layer's
 * C2 module rests on — the operating-cash-flow total and the filer's own acquisition-of-fixed-assets
 * outflow — into `cashFlowStatement`. The operating total is kept only where it agrees exactly with
 * the same filing's 経営指標等 summary of the same figure; a year that fails that check keeps its
 * P/L and B/S and simply carries no cash-flow rows. `--write --cashflow` is the backfill mode for
 * entries that already hold statements: cache-only, no revision, no `updatedAt` (the JCE-097/098
 * bulk precedent), one CF-RESULT line per company. Extra cache roots may be named in
 * RESEARCH_CACHE_FALLBACKS (colon-separated) — the pipeline keeps more than one evidence cache.
 */
import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cacheDir, documentsOn, downloadDocument, readCsvRows } from "./edinet.mjs";

const root = process.cwd();
const TODAY = "2026-11-23";

/** The filer's label for a stage row names both signs ("営業利益又は営業損失（△）"); the printed row names one. */
function stageLabel(label, amount) {
  let out = label.replace(/（平成\d+年\d+月\d+日財規等改正後）/g, "").replace(/（IFRS）$/, "").trim();
  if (out.includes("又は")) {
    const [positive, negative] = out.split("又は");
    out = amount < 0 ? negative.replace(/（△）/g, "").trim() : positive.trim();
  }
  // The IFRS taxonomy's sign convention: "営業利益（△損失）" — the printed row is one or the other.
  const ifrsSign = /^(.+?)（△(.+?)）$/.exec(out);
  if (ifrsSign) {
    out = amount < 0 ? `${ifrsSign[1].replace(/利益$/, "")}${ifrsSign[2]}` : ifrsSign[1];
  }
  return out;
}

/** A note item's taxonomy label carries its section as a suffix ("給料及び手当、販売費及び一般管理費"); the printed item is the head. */
function itemLabel(label, section) {
  const suffix = `、${section}`;
  return label.endsWith(suffix) ? label.slice(0, -suffix.length) : label;
}

/**
 * One slot of a statement: either a single element read as one role, or every element matching a
 * pattern read as items of one role, in the order the filing's CSV first shows them.
 */
const PL_SLOTS = [
  // A filer whose top line is 営業収益 (a retailer with financial-services and other operating
  // revenue) prints that total as OperatingRevenue1; 売上高 alone is then only a component of it,
  // and the entry's own revenue figure is the total. The plain form prints NetSales.
  // IFRS (JCE-102): the top line is RevenueIFRS （売上収益） or NetSalesIFRS （売上高） — the two
  // taxonomies' names never coexist in one filing, and the cross-check against the entry's own
  // revenue figure rejects a wrong pick exactly.
  // JCE-364: the industry forms of the same line (銀行・保険の経常収益, 証券・電気・鉄道・特定金融の営業収益, 完成工事高 …) and
  // IFRS 収益. Which of them is the entry's own revenue row is settled by the amount (`match`), never by this order.
  {
    elements: [
      "OperatingRevenue1", "NetSales", "RevenueIFRS", "NetSalesIFRS", "Revenue2IFRS", "OperatingRevenueIFRS", "InsuranceRevenueIFRS",
      "OrdinaryIncomeBNK", "OperatingIncomeINS", "OperatingRevenueSEC", "OperatingRevenueSPF", "OperatingRevenueELE", "OperatingRevenueRWY",
      "OperatingRevenueIVT", "OperatingRevenueCMD", "NetSalesOfCompletedConstructionContractsCNS", "GrossOperatingRevenue", "BusinessRevenue",
    ],
    role: "revenue",
    first: true,
    match: "revenue",
  },
  { elements: ["CostOfSales", "CostOfSalesIFRS"], role: "cost-of-sales" },
  { elements: ["GrossProfit", "GrossProfitIFRS"], role: "gross-profit" },
  { elements: ["OperatingRevenueFromFinancialServicesBusiness", "OtherOperatingRevenue1RevOA", "OperatingRevenue2"], role: "other-operating-revenue-item" },
  { element: "OperatingGrossProfit", role: "operating-gross-profit" },
  { elements: ["SellingGeneralAndAdministrativeExpenses", "SellingGeneralAndAdministrativeExpensesIFRS"], role: "selling-general-and-administrative-expenses" },
  { pattern: /SGA$/, exclude: ["SellingGeneralAndAdministrativeExpenses"], role: "sga-item", section: "販売費及び一般管理費" },
  { elements: ["OperatingIncome", "OperatingProfitLossIFRS"], role: "operating-income" },
  { pattern: /NOI$/, role: "non-operating-income-item", section: "営業外収益" },
  { element: "NonOperatingIncome", role: "non-operating-income" },
  { pattern: /NOE$/, role: "non-operating-expense-item", section: "営業外費用" },
  { element: "NonOperatingExpenses", role: "non-operating-expense" },
  { element: "OrdinaryIncome", role: "ordinary-income" },
  { pattern: /EI$/, exclude: ["ExtraordinaryIncome"], role: "extraordinary-income-item", section: "特別利益" },
  { element: "ExtraordinaryIncome", role: "extraordinary-income" },
  { pattern: /EL$/, exclude: ["ExtraordinaryLoss"], role: "extraordinary-loss-item", section: "特別損失" },
  { element: "ExtraordinaryLoss", role: "extraordinary-loss" },
  { elements: ["IncomeBeforeIncomeTaxes", "ProfitLossBeforeTaxIFRS"], role: "income-before-income-taxes" },
  { element: "IncomeTaxesCurrent", role: "income-taxes-item" },
  { element: "IncomeTaxesDeferred", role: "income-taxes-item" },
  { elements: ["IncomeTaxes", "IncomeTaxExpenseIFRS"], role: "income-taxes" },
  { element: "ProfitLossFromContinuingOperationsIFRS", role: "continuing-profit" },
  { element: "ProfitLossFromDiscontinuedOperationsIFRS", role: "discontinued-profit" },
  { elements: ["ProfitLoss", "ProfitLossIFRS"], role: "net-income" },
  { elements: ["ProfitLossAttributableToNonControllingInterests", "ProfitLossAttributableToNonControllingInterestsIFRS"], role: "non-controlling-interests" },
  { elements: ["ProfitLossAttributableToOwnersOfParent", "ProfitLossAttributableToOwnersOfParentIFRS"], role: "net-income-attributable-to-parent" },
];

const PPE_CATEGORIES = [
  "BuildingsAndStructures",
  "MachineryEquipmentAndVehicles",
  "MachineryAndEquipment",
  "Vehicles",
  "ToolsFurnitureAndFixtures",
  "LeaseAssets",
  "RightOfUseAssetsPPE",
  "OtherPPE",
  "ConstructionInProgress",
  "Land",
];

/**
 * IFRS balance-sheet names (JCE-102), each verified against the cached filings' XBRL before
 * being added. Two conventions differ from JGAAP and are deliberate: the entry's 純資産 for an
 * IFRS filer is the parent-attributable equity (that is what `financials` records), so
 * EquityAttributableToOwnersOfParentIFRS takes the total-net-assets role and no line takes
 * total-shareholders-equity; and borrowings are not split into loans and bonds by the IFRS
 * taxonomy (InterestBearingLiabilities is one combined figure), so no borrowing role is filled
 * for IFRS — D2 stays suppressed there rather than read a combined figure as loans.
 */
const IFRS_PPE_NET = [
  "BuildingsAndStructuresIFRS",
  "MachineryAndVehiclesIFRS",
  "ToolsFurnitureAndFixturesIFRS",
  "LandIFRS",
  "ConstructionInProgressIFRS",
  "RightOfUseAssetsIFRS",
];

const BS_SLOTS = [
  { elements: ["CashAndDeposits", "CashAndCashEquivalentsIFRS"], role: "cash-and-deposits" },
  // Trade receivables (JCE-102, for C2's working capital): the combined line where the filer
  // prints one, otherwise its printed components — the two forms are alternatives in the
  // taxonomy, and a filer's 電子記録債権・契約資産 are separate lines of the same 売上債権.
  {
    elements: [
      "NotesAndAccountsReceivableTrade",
      "NotesAndAccountsReceivableTradeAndContractAssets",
      "NotesReceivableTrade",
      "AccountsReceivableTrade",
      "AccountsReceivableTradeAndContractAssets",
      "ElectronicallyRecordedMonetaryClaimsOperatingCA",
      "ContractAssets",
    ],
    role: "accounts-receivable",
  },
  { elements: ["AccountsReceivableFromCompletedConstructionContractsCNS", "NotesReceivableAccountsReceivableFromCompletedConstructionContractsAndOtherCNS"], role: "accounts-receivable", section: "建設業" },
  { elements: ["TradeAndOtherReceivablesCAIFRS", "TradeReceivablesCAIFRS"], role: "accounts-receivable" },
  { elements: ["MerchandiseAndFinishedGoods", "Merchandise", "WorkInProcess", "RawMaterialsAndSupplies", "OtherInventories", "Inventories", "InventoriesCAIFRS"], role: "inventories" },
  { element: "CostsOnUncompletedConstructionContractsCNS", role: "inventories", section: "建設業" },
  { elements: ["OtherCA", "OtherCurrentAssetsCAIFRS"], role: "other-current-assets" },
  { elements: ["CurrentAssets", "CurrentAssetsIFRS"], role: "total-current-assets" },
  { ppe: true },
  { ifrsPpe: true },
  { elements: ["PropertyPlantAndEquipment", "PropertyPlantAndEquipmentIFRS"], role: "total-property-plant-and-equipment" },
  { elements: ["Goodwill", "GoodwillIFRS"], role: "goodwill" },
  { elements: ["Software", "SoftwareInProgress", "OtherIA", "SoftwareIFRS"], role: "intangible-asset-item" },
  { elements: ["IntangibleAssets", "IntangibleAssetsIFRS"], role: "total-intangible-assets" },
  { element: "InvestmentsAndOtherAssets", role: "total-investments-and-other-assets" },
  { elements: ["NoncurrentAssets", "NonCurrentAssetsIFRS"], role: "total-non-current-assets" },
  { element: "DeferredAssets", role: "deferred-assets" },
  { elements: ["Assets", "AssetsIFRS"], role: "total-assets" },
  {
    elements: [
      "NotesAndAccountsPayableTrade",
      "NotesAndAccountsPayableTradeAndContractLiabilities",
      "NotesPayableTrade",
      "AccountsPayableTrade",
      "ElectronicallyRecordedObligationsOperatingCL",
      "OperatingAccountsPayable",
    ],
    role: "accounts-payable",
  },
  { elements: ["AccountsPayableForConstructionContractsCNS", "NotesPayableAccountsPayableForConstructionContractsAndOtherCNS"], role: "accounts-payable", section: "建設業" },
  { elements: ["TradeAndOtherPayablesCLIFRS", "TradePayablesCLIFRS"], role: "accounts-payable" },
  { element: "ShortTermLoansPayable", role: "short-term-borrowings" },
  { element: "CurrentPortionOfLongTermLoansPayable", role: "current-portion-of-long-term-borrowings" },
  { elements: ["CurrentPortionOfBonds", "ShortTermBondsPayable"], role: "current-portion-of-bonds" },
  { elements: ["OtherCL", "OtherCurrentLiabilitiesCLIFRS"], role: "other-current-liabilities" },
  { elements: ["CurrentLiabilities", "TotalCurrentLiabilitiesIFRS"], role: "total-current-liabilities" },
  { element: "BondsPayable", role: "bonds" },
  { element: "LongTermLoansPayable", role: "long-term-borrowings" },
  { elements: ["OtherNCL", "OtherNonCurrentLiabilitiesNCLIFRS"], role: "other-non-current-liabilities" },
  { elements: ["NoncurrentLiabilities", "NonCurrentLabilitiesIFRS"], role: "total-non-current-liabilities" },
  { elements: ["Liabilities", "LiabilitiesIFRS"], role: "total-liabilities" },
  { elements: ["CapitalStock", "ShareCapitalIFRS"], role: "share-capital" },
  { elements: ["CapitalSurplus", "CapitalSurplusIFRS"], role: "capital-surplus" },
  { elements: ["RetainedEarnings", "RetainedEarningsIFRS"], role: "retained-earnings" },
  { elements: ["TreasuryStock", "TreasurySharesIFRS"], role: "treasury-shares" },
  { element: "ShareholdersEquity", role: "total-shareholders-equity" },
  { elements: ["ValuationAndTranslationAdjustments", "OtherComponentsOfEquityIFRS"], role: "accumulated-other-comprehensive-income" },
  // 株式引受権 stands beside 新株予約権 in 純資産, outside 自己資本 like it (JCE-428).
  { elements: ["SubscriptionRightsToShares", "ShareAwardRights"], role: "share-acquisition-rights" },
  { elements: ["NonControllingInterests", "NonControllingInterestsIFRS"], role: "non-controlling-interests" },
  // An IFRS entry whose five-year table prints 資本合計 rather than the owners' share holds that total as its 純資産 (JCE-364).
  { elements: ["NetAssets", "EquityAttributableToOwnersOfParentIFRS", "EquityIFRS"], role: "total-net-assets", first: true, match: "netAssets" },
];

/** Rows of one context as element local-name → { label, amount }, in first-appearance order. Throws on a disagreement. */
function contextRows(rows, context) {
  const map = new Map();
  for (const r of rows) {
    if (r["コンテキストID"] !== context) continue;
    if (r["単位"] !== "円") continue;
    const raw = (r["値"] ?? "").trim();
    if (raw === "" || raw === "－" || raw === "-") continue;
    const amount = Number(raw);
    if (!Number.isFinite(amount)) continue;
    const element = (r["要素ID"] ?? "").split(":").pop();
    const label = r["項目名"] ?? "";
    const prev = map.get(element);
    if (prev) {
      if (prev.amount !== amount) throw new Error(`${context}: ${element} が2つの値を持つ (${prev.amount} / ${amount})`);
      continue;
    }
    map.set(element, { label, amount });
  }
  return map;
}

/**
 * The five-year table and the statements of one filing may be printed in two units: 百万円 above, 千円 below (JCE-428).
 * The two then name one figure when the coarser is the finer with its last digits cut or rounded off. The same rule is
 * held by the integrity suite (`samePrinted`, src/lib/content/integrity.ts).
 */
export const samePrinted = (detail, summary) =>
  detail === summary || (summary % 1_000_000 === 0 && detail % 1_000_000 !== 0 && Math.abs(detail - summary) < 1_000_000);

/** Is the whole record in 百万円? One figure ending in 000,000 by chance is no evidence of the unit. */
const inMillions = (rec) => [rec.revenue, rec.profit, rec.netIncome, rec.totalAssets, rec.netAssets].every((v) => v === null || v === undefined || v % 1_000_000 === 0);

const NOT_A_STATEMENT_ROW = /Summary|KeyFinancialData|ExternalCustomer|Segment|(Ope|Inv|Fin)CF|SGA|NO[IE]$|E[IL]$|Cost|Expense|Comprehensive|Continuing/;
/** 純利益 that belongs to the owners, whichever way the filer names them (親会社株主に / 当社株主に / 親会社の所有者に帰属する). */
const isAttributable = (label) => /親会社|帰属/.test(label);
/** A 単体 filer has no owners' share to split off, though the row's name may allow for one (当期利益又は親会社の所有者に帰属する当期利益). */
const ownersShare = (rec) => !isSolo(rec) && isAttributable(rec.netIncomeLabel);

/**
 * Rows the element map does not know by name (JCE-428). Many filers tag their top line with a name of their own, and the
 * CSV then carries no label for it. Its amount is the entry's own figure from the same filing's five-year table, to the
 * yen, and the element says what kind of row it is; its name is the one that table prints for the same figure.
 */
function fillFromRecord(pl, map, rec) {
  const fits = inMillions(rec) ? samePrinted : (a, b) => a === b;
  const fill = (role, amount, label, pattern, except = NOT_A_STATEMENT_ROW) => {
    if (amount === null || amount === undefined || !label) return;
    const at = pl.findIndex((l) => l.role === role);
    if (at >= 0 && fits(pl[at].amount, amount)) return;
    const hits = [...map].filter(([element, entry]) => pattern.test(element) && !except.test(element) && fits(entry.amount, amount));
    const hit = hits.find(([, entry]) => entry.amount === amount) ?? hits[0];
    if (!hit) return;
    const line = { role, label: stageLabel(label, hit[1].amount), amount: hit[1].amount };
    if (at >= 0) pl[at] = line;
    else if (role === "revenue") pl.unshift(line);
    else pl.push(line);
  };
  // OperatingProfitIFRS is one filer's own name for its 営業収益合計; as everywhere here, only the amount admits it (JCE-451).
  fill("revenue", rec.revenue, rec.revenueLabel, /Revenue|Sales|RevOA$|InsurancePremiumsAndOther|^OperatingProfitIFRS$/);
  if (rec.profitLabel?.includes("税引前")) fill("income-before-income-taxes", rec.profit, rec.profitLabel, /BeforeTax|BeforeIncomeTaxes/);
  if (ownersShare(rec)) {
    fill("net-income-attributable-to-parent", rec.netIncome, rec.netIncomeLabel, /AttributableToOwnersOfParent/);
    // With nothing under 非継続事業, a filer may print the owners' share for 継続事業 alone: it is the whole of it, and equals the record's.
    fill("net-income-attributable-to-parent", rec.netIncome, rec.netIncomeLabel, /^ProfitLossFromContinuingOperationsAttributableToOwnersOfParentIFRS$/, /Summary/);
  }

  // A retailer may print 売上高 and 営業収入 and their sum only in the five-year table. The sum is taken when 営業総利益 −
  // 売上総利益, both printed, is exactly what it adds to 売上高.
  const top = pl.find((l) => l.role === "revenue");
  const [gross, opGross] = [one(pl, "gross-profit"), one(pl, "operating-gross-profit")];
  if (top && rec.revenue !== null && !fits(top.amount, rec.revenue) && gross !== null && opGross !== null && Math.abs(opGross - gross - (rec.revenue - top.amount)) <= 2_000_000) {
    const total = [...map].find(([element, entry]) => /Revenue|Sales/.test(element) && /Summary|KeyFinancialData/.test(element) && entry.amount === rec.revenue);
    if (total) Object.assign(top, { label: rec.revenueLabel, amount: rec.revenue });
  }
  // 電気通信事業 prints 営業収益 twice, for the 電気通信 and the 附帯 business, and their sum only in the five-year table (JCE-451).
  if (!top && rec.revenue !== null) {
    const parts = ["OperatingRevenueOILTelecommunications", "OperatingRevenueIncidentalELC"].map((name) => map.get(name)?.amount);
    if (parts.every((v) => v !== undefined) && Math.abs(parts[0] + parts[1] - rec.revenue) <= 1_000_000) {
      pl.unshift({ role: "revenue", label: rec.revenueLabel, amount: rec.revenue });
    }
  }
}

/**
 * Rows a filing prints between two stages that the statements here do not carry (JCE-428), by element name. They are read
 * only to close the arithmetic, with their own printed amount and one fixed sign; a gap no named row explains is refused.
 */
const BETWEEN = {
  // 受注損失引当金の戻入と繰入, printed below 売上原価合計.
  gross: { plus: /^(GainAndLossOnInvestmentsIFRS|FinancialRevenue|ReversalForLossOnOrder)$/, minus: /^ProvisionForLossOnOrder$/ },
  // 探鉱費 and 供給販売費 stand beside 販管費, not inside it (JCE-451).
  operating: { minus: /^(ExplorationExpenses|SupplyAndSalesExpensesGAS)$/ },
  // 匿名組合損益分配額, 渇水準備金の引当, 契約者配当準備金の繰入: all taken off before 税引前当期純利益.
  pretax: { minus: /^(DividendsDistributionFromSilentPartnership|ProvisionOrReversalOfReserveForFluctuationInWaterLevelsELE|ProvisionOfReserveForDividendsToPolicyholdersINSLife|ProvisionReversalOfReserveForDividendsToPolicyholdersINSLife)$/ },
  tax: { plus: /^ShareOfProfitLossOfInvestmentsAccountedForUsingEquityMethodIFRS$/ },
  // 特別法上の準備金 is a third part of 負債, after 流動 and 固定.
  liabilities: { plus: /^ReservesUnderTheSpecialLaws\d?$/ },
  equity: { plus: /^(HybridCapital|OtherEquityInstruments(Equity)?|ShareAcquisitionRights(Equity)?|RetainedEarningsCumulativeTranslation)IFRS$|^(OtherComp|AccumulatedOther)\w*HeldForSale\w*IFRS$/ },
};
/** The printed rows of one gap, signed; nothing where the filing prints none. */
function between(map, gap) {
  const total = (pattern) => (pattern ? [...map].filter(([element]) => pattern.test(element)).reduce((a, [, entry]) => a + entry.amount, 0) : 0);
  return total(BETWEEN[gap].plus) - total(BETWEEN[gap].minus);
}

/** `rec` is the entry's own record of the year: where a filing prints several candidates for one row, the amount says which is meant. */
function buildLines(map, slots, rec) {
  const lines = [];
  const push = (role, entry, section) => {
    const label = section ? itemLabel(entry.label, section) : stageLabel(entry.label, entry.amount);
    // A filer-specific (extension taxonomy) item whose name the XBRL-to-CSV conversion does not
    // carry has no verifiable printed label. It is left out rather than named by guess — the
    // total it belongs to is a separate line and stays exact.
    if (!label.trim()) return;
    // The same printed item can be tagged twice (statement body and a note) with the same value.
    if (lines.some((l) => l.role === role && l.label === label && l.amount === entry.amount)) return;
    lines.push({ role, label, amount: entry.amount });
  };
  for (const slot of slots) {
    if (slot.ifrsPpe) {
      // IFRS prints each PPE category at its carrying amount directly (no gross/accumulated pair
      // in the statement body), so each category is one net line.
      for (const name of IFRS_PPE_NET) {
        const entry = map.get(name);
        if (entry) push("ppe-net", entry);
      }
      continue;
    }
    if (slot.ppe) {
      for (const cat of PPE_CATEGORIES) {
        const gross = map.get(cat);
        const accum = map.get(`AccumulatedDepreciation${cat}`);
        const net = map.get(`${cat}Net`);
        if (cat === "Land" || cat === "ConstructionInProgress") {
          if (gross) push("ppe-net", gross);
          continue;
        }
        if (gross) push("ppe-gross", gross);
        if (accum) push("accumulated-depreciation", accum);
        if (net) push("ppe-net", net);
      }
      continue;
    }
    if (slot.pattern) {
      for (const [element, entry] of map) {
        if (!slot.pattern.test(element)) continue;
        if (slot.exclude?.includes(element)) continue;
        push(slot.role, entry, slot.section);
      }
      continue;
    }
    const all = slot.elements ?? [slot.element];
    const matched = slot.match && rec ? all.find((name) => map.has(name) && map.get(name).amount === rec[slot.match]) : undefined;
    const names = matched ? [matched] : all;
    for (const name of names) {
      const entry = map.get(name);
      if (entry) {
        push(slot.role, entry, slot.section);
        if (slot.first) break;
      }
    }
  }
  return lines;
}

/**
 * The type=5 zip for a document, from the primary cache root or a fallback root
 * (RESEARCH_CACHE_FALLBACKS). Bulk modes are cache-only: a document no root holds is skipped,
 * never fetched.
 */
export function cachedZipPath(docId) {
  const roots = [cacheDir(), ...(process.env.RESEARCH_CACHE_FALLBACKS ?? "").split(":").filter(Boolean)];
  for (const r of roots) {
    const p = join(r, "documents", `${docId}-5.zip`);
    if (existsSync(p)) return p;
  }
  return null;
}

/* ---------- cash flow (JCE-102) ---------- */

const CF_OP_ELEMENT = {
  jgaap: "NetCashProvidedByUsedInOperatingActivities",
  ifrs: "NetCashProvidedByUsedInOperatingActivitiesIFRS",
};
const CF_OP_SUMMARY_ELEMENT = {
  jgaap: "NetCashProvidedByUsedInOperatingActivitiesSummaryOfBusinessResults",
  ifrs: "CashFlowsFromUsedInOperatingActivitiesIFRSSummaryOfBusinessResults",
};
/**
 * The filer's own fixed-asset acquisition outflow, in the order a reader would prefer it: the
 * tangible-fixed-assets line first, then the filer's combined fixed-asset line (有形・無形を分けない
 * 会社はその行が設備投資の印字そのもの). IFRS names follow the same order.
 */
const CF_CAPEX_ELEMENTS = [
  "PurchaseOfPropertyPlantAndEquipmentInvCF",
  "PurchaseOfNoncurrentAssetsInvCF",
  "PurchaseOfPropertyPlantAndEquipmentAndIntangibleAssetsInvCF",
  "PurchaseOfPropertyPlantAndEquipmentInvCFIFRS",
  "PurchaseOfPropertyPlantAndEquipmentAndIntangibleAssetsInvCFIFRS",
];

const CF_INV_ELEMENT = {
  jgaap: "NetCashProvidedByUsedInInvestmentActivities",
  ifrs: "NetCashProvidedByUsedInInvestingActivitiesIFRS",
};
const CF_INV_SUMMARY_ELEMENT = {
  jgaap: "NetCashProvidedByUsedInInvestingActivitiesSummaryOfBusinessResults",
  ifrs: "CashFlowsFromUsedInInvestingActivitiesIFRSSummaryOfBusinessResults",
};

/**
 * The depreciation line of the operating section (JCE-110), found by the filer's printed label rather than one
 * element name: filers tag it 減価償却費, 減価償却費及び償却費 or 減価償却費及びその他の償却費 under different
 * elements. Exactly one operating-section row whose label starts with 減価償却 is taken; none, or more than one
 * (e.g. 減価償却費 and 減価償却費（のれんを除く） printed side by side), keeps no row rather than choosing.
 */
function findDepreciation(map) {
  const hits = [];
  for (const [element, entry] of map) {
    if (!/OpeCF(IFRS)?$/.test(element)) continue;
    const label = cfOperatingLabel(entry.label);
    if (label.startsWith("減価償却")) hits.push({ ...entry, label });
  }
  if (hits.length === 1) return { entry: hits[0] };
  return { reason: hits.length === 0 ? "減価償却費の行が読めない" : `減価償却費の行が複数ある (${hits.map((h) => h.label).join("・")})` };
}

function cfOperatingLabel(label) {
  return label.replace(/、営業活動によるキャッシュ・フロー（IFRS）$/, "").replace(/、営業活動によるキャッシュ・フロー$/, "").trim();
}

/** A capex row's taxonomy label carries its section as a suffix, like a note item's does. */
function cfItemLabel(label) {
  return label.replace(/、投資活動によるキャッシュ・フロー（IFRS）$/, "").replace(/、投資活動によるキャッシュ・フロー$/, "").trim();
}

/**
 * The two cash-flow rows of one context, or the reason they cannot be kept. The operating total
 * must agree exactly with the same filing's 経営指標等 summary of the same figure where the filing
 * prints one — the same discipline the P/L and B/S are held to against the five-year record.
 */
function buildCashFlow(map, standard) {
  const op = map.get(CF_OP_ELEMENT[standard] ?? CF_OP_ELEMENT.jgaap);
  if (!op) return { lines: null, reason: "営業キャッシュフローの行が読めない" };
  const summary = map.get(CF_OP_SUMMARY_ELEMENT[standard] ?? CF_OP_SUMMARY_ELEMENT.jgaap);
  if (summary && !samePrinted(op.amount, summary.amount)) {
    return { lines: null, reason: `営業キャッシュフローが経営指標等の値と一致しない (${op.amount} ≠ ${summary.amount})` };
  }
  let capex = null;
  for (const name of CF_CAPEX_ELEMENTS) {
    const entry = map.get(name);
    if (entry) { capex = entry; break; }
  }
  if (!capex) return { lines: null, reason: "設備投資（固定資産の取得）の行が読めない" };
  const capexLabel = cfItemLabel(capex.label);
  if (!capexLabel) return { lines: null, reason: "設備投資の行名が読めない" };
  return {
    lines: [
      { role: "operating-cash-flow", label: stageLabel(op.label, op.amount), amount: op.amount },
      { role: "capital-expenditure", label: capexLabel, amount: capex.amount },
      ...cashFlowExtras(map, standard).lines,
    ],
  };
}

/**
 * The two rows JCE-110 adds, each optional on its own: a year whose depreciation line or investing total
 * cannot be read or checked keeps its operating and capex rows and simply lacks that row (the reason is logged).
 */
function cashFlowExtras(map, standard) {
  const lines = [];
  const notes = [];
  const dep = findDepreciation(map);
  if (dep.entry) lines.push({ role: "depreciation", label: dep.entry.label, amount: dep.entry.amount });
  else notes.push(dep.reason);
  const inv = map.get(CF_INV_ELEMENT[standard] ?? CF_INV_ELEMENT.jgaap);
  const invSummary = map.get(CF_INV_SUMMARY_ELEMENT[standard] ?? CF_INV_SUMMARY_ELEMENT.jgaap);
  // Unlike the operating total, the summary is required: every consolidated filer prints it in 経営指標等, and
  // requiring it means a mistaken element name yields no row rather than an unchecked one.
  if (!inv) notes.push("投資キャッシュフローの行が読めない");
  else if (!invSummary) notes.push("投資キャッシュフローの経営指標等の値が読めない");
  else if (!samePrinted(inv.amount, invSummary.amount)) notes.push(`投資キャッシュフローが経営指標等の値と一致しない (${inv.amount} ≠ ${invSummary.amount})`);
  else lines.push({ role: "investing-cash-flow", label: stageLabel(inv.label, inv.amount), amount: inv.amount });
  return { lines, notes };
}

const byRole = (lines, role) => lines.filter((l) => l.role === role);
const one = (lines, role) => byRole(lines, role)[0]?.amount ?? null;
const sum = (lines, role) => byRole(lines, role).reduce((a, l) => a + l.amount, 0);

function checkYear(pl, bs, rec, durMap, insMap) {
  const problems = [];
  const millions = inMillions(rec);
  const eq = (what, a, b) => {
    if (a === null || b === null) return;
    if (a !== b && !(millions && samePrinted(a, b))) problems.push(`${what}: ${a} ≠ ${b}`);
  };
  // Stage arithmetic is checked to the filing's own printed unit: every line is stated in 百万円
  // (rounded or truncated independently), so a sum of printed lines can sit a few units away from
  // the printed total — one unit per printed value involved, roughly. The tolerance is therefore
  // counted in values, not fixed: a three-value stage check allows ¥2,000,000, the four-component
  // net-assets composition ¥4,000,000. Anything beyond that is a real disagreement and fails the year.
  const close = (what, a, b, values = 3) => {
    if (a === null || b === null) return;
    if (Math.abs(a - b) > (values - 1) * 1_000_000) problems.push(`${what}: ${a} ≠ ${b}`);
  };
  /** A stage that does not close by itself may close with the rows printed inside it, and only with them. */
  const closeWith = (what, a, b, map, gap, values = 3) => {
    if (a === null || b === null) return;
    const inside = between(map, gap);
    if (inside !== 0 && Math.abs(a + inside - b) <= values * 1_000_000) return;
    close(what, a, b, values);
  };
  // Against the entry's own five-year record of the same filing.
  eq("売上", one(pl, "revenue"), rec.revenue);
  if (rec.profitLabel === "経常利益") eq("経常利益", one(pl, "ordinary-income"), rec.profit);
  if (rec.profitLabel?.includes("税引前")) eq("税引前利益", one(pl, "income-before-income-taxes"), rec.profit);
  if (ownersShare(rec)) eq("純利益（親会社帰属）", one(pl, "net-income-attributable-to-parent"), rec.netIncome);
  else eq("純利益", one(pl, "net-income"), rec.netIncome);
  eq("総資産", one(bs, "total-assets"), rec.totalAssets);
  eq("純資産", one(bs, "total-net-assets"), rec.netAssets);
  // The statements' own arithmetic.
  const rev = one(pl, "revenue"), cost = one(pl, "cost-of-sales"), gross = one(pl, "gross-profit");
  const sga = one(pl, "selling-general-and-administrative-expenses"), op = one(pl, "operating-income");
  const noi = one(pl, "non-operating-income"), noe = one(pl, "non-operating-expense"), ord = one(pl, "ordinary-income");
  const ei = one(pl, "extraordinary-income"), el = one(pl, "extraordinary-loss"), pre = one(pl, "income-before-income-taxes");
  const tax = one(pl, "income-taxes"), net = one(pl, "net-income"), nci = one(pl, "non-controlling-interests"), attr = one(pl, "net-income-attributable-to-parent");
  const opGross = one(pl, "operating-gross-profit");
  // Where the top line is 営業収益, 売上原価 comes off the 売上高 inside it, and the rest joins below 売上総利益: the two
  // totals then differ by exactly what 営業総利益 adds to 売上総利益 (JCE-428).
  const sales = durMap.get("NetSales")?.amount ?? null;
  const twoTops = opGross !== null && gross !== null && rev !== null && sales !== null && rev !== sales;
  if (twoTops) {
    if (cost !== null) close("売上高−原価＝粗利", sales - cost, gross);
    // 営業原価 may hold more than 売上原価 (金融サービス, 物流): both are printed, and the rest comes off as well.
    const otherCost = (durMap.get("OperatingCost")?.amount ?? cost ?? 0) - (cost ?? 0);
    close("営業収益−売上高−その他の原価＝営業総利益−粗利", rev - sales - otherCost, opGross - gross, 4);
  } else if (rev !== null && cost !== null && gross !== null && durMap.get("GrossSales")?.amount === rev) {
    // An agency prints 総売上高 for reference above 収益, and 売上原価 comes off 収益 (JCE-451).
    close("収益−原価＝粗利", (durMap.get("RevenuesFromExternalCustomers")?.amount ?? rev) - cost, gross);
  } else if (rev !== null && cost !== null && gross !== null) closeWith("売上−原価＝粗利", rev - cost, gross, durMap, "gross");
  if (opGross !== null) {
    // The 営業収益 form: other operating revenue joins after gross profit, and SG&A comes off the
    // operating gross profit rather than the gross profit.
    if (gross !== null && !twoTops) {
      // 不動産賃貸収入, 手数料収入 …: the rows of 営業活動による収益 beside 売上高, whatever each is called.
      const beside = [...durMap].filter(([element]) => /RevOA$/.test(element)).reduce((a, [, entry]) => a + entry.amount, 0);
      if (beside === 0 || Math.abs(gross + beside - opGross) > 4_000_000) close("粗利＋その他の営業収益＝営業総利益", gross + sum(pl, "other-operating-revenue-item"), opGross, 5);
    }
    if (sga !== null && op !== null) close("営業総利益−販管費＝営業利益", opGross - sga, op);
  } else if (rec.accountingStandard !== "ifrs" && gross !== null && sga !== null && op !== null) {
    // IFRS operating profit also carries other income/expenses and the equity-method result
    // between gross profit and operating profit, so this stage does not close there; the IFRS
    // year is held instead to the exact checks against the entry's own record above and to the
    // stages below it （税引前−法人税等＝当期純利益, and the balance-sheet identities).
    // A lessor or an investor prints 差引売上総利益 after its own adjustments, and 販管費 comes off that line.
    const net = durMap.get("GrossProfitNetGP")?.amount ?? null;
    if (net !== null && net !== gross) close("差引売上総利益−販管費＝営業利益", net - sga, op);
    else closeWith("粗利−販管費＝営業利益", gross - sga, op, durMap, "operating");
  }
  if (op !== null && noi !== null && noe !== null && ord !== null) close("営業＋営業外収益−営業外費用＝経常", op + noi - noe, ord);
  if (ord !== null && pre !== null) closeWith("経常＋特別利益−特別損失＝税引前", ord + (ei ?? 0) - (el ?? 0), pre, durMap, "pretax");
  const cont = one(pl, "continuing-profit"), disc = one(pl, "discontinued-profit");
  if (cont !== null) {
    // IFRS with discontinued operations: the printed pre-tax is the continuing-operations
    // figure, so the stage closes in two steps — pre-tax less tax is the continuing profit,
    // and continuing plus discontinued is the net profit (JCE-103, verified on Bridgestone).
    // Where the five-year table's 税引前 counts the discontinued operation too, it closes on the whole net profit instead (JCE-451).
    const wholePretax = disc !== null && net !== null && rec.profitLabel?.includes("税引前") && pre === rec.profit && pre !== null && Math.abs(pre - (tax ?? 0) - net) <= 2_000_000;
    if (pre !== null && tax !== null && !wholePretax) close("税引前−法人税等＝継続事業からの当期純利益", pre - tax, cont);
    if (net !== null) close("継続＋非継続＝当期純利益", cont + (disc ?? 0), net);
  } else if (pre !== null && tax !== null && net !== null) closeWith("税引前−法人税等＝当期純利益", pre - tax, net, durMap, "tax");
  if (net !== null && attr !== null) close("当期純利益−非支配帰属＝親会社帰属", net - (nci ?? 0), attr);
  const ownersOnly = /帰属/.test(byRole(bs, "total-net-assets")[0]?.label ?? "");
  const ca = one(bs, "total-current-assets"), nca = one(bs, "total-non-current-assets"), ta = one(bs, "total-assets");
  const cl = one(bs, "total-current-liabilities"), ncl = one(bs, "total-non-current-liabilities"), tl = one(bs, "total-liabilities"), na = one(bs, "total-net-assets");
  const deferred = one(bs, "deferred-assets");
  if (ca !== null && nca !== null && ta !== null) close(deferred === null ? "流動資産＋固定資産＝総資産" : "流動資産＋固定資産＋繰延資産＝総資産", ca + nca + (deferred ?? 0), ta, deferred === null ? 3 : 4);
  if (cl !== null && ncl !== null && tl !== null) closeWith("流動負債＋固定負債＝負債", cl + ncl, tl, insMap, "liabilities");
  if (tl !== null && na !== null && ta !== null) {
    // For IFRS the transcribed 純資産 is the parent-attributable equity alone, so the identity
    // closes only with non-controlling interests added back (JCE-102).
    const nciForIdentity = rec.accountingStandard === "ifrs" && ownersOnly ? (one(bs, "non-controlling-interests") ?? 0) : 0;
    close("負債＋純資産＝総資産", tl + na + nciForIdentity, ta, nciForIdentity !== 0 ? 4 : 3);
  }
  const se = one(bs, "total-shareholders-equity"), aoci = one(bs, "accumulated-other-comprehensive-income");
  const rights = one(bs, "share-acquisition-rights"), nciBs = one(bs, "non-controlling-interests");
  if (se !== null && aoci !== null && na !== null) close("株主資本＋評価・換算差額等＋新株予約権＋非支配株主持分＝純資産", se + aoci + (rights === null ? 0 : sum(bs, "share-acquisition-rights")) + (nciBs ?? 0), na, 5);
  if (rec.accountingStandard === "ifrs" && na !== null && ownersOnly) {
    // The IFRS composition: 純資産 here is the parent-attributable equity, whose printed
    // components are capital, surplus, retained earnings, treasury shares and other components
    // of equity. No shareholders'-equity total is transcribed for IFRS (see BS_SLOTS).
    const cap = one(bs, "share-capital"), surplus = one(bs, "capital-surplus"), retained = one(bs, "retained-earnings");
    const treasury = one(bs, "treasury-shares");
    if (cap !== null && surplus !== null && retained !== null && treasury !== null && aoci !== null) {
      closeWith("資本金＋資本剰余金＋利益剰余金＋自己株式＋その他の資本の構成要素＝親会社帰属持分", cap + surplus + retained + treasury + aoci, na, insMap, "equity", 6);
    }
  }
  return problems;
}

/** 提出会社単体: the filer prepares no consolidated statements, so its own are the ones the five-year record was read from. */
const isSolo = (rec) => /^提出会社単体/.test(rec.revenueBasis ?? "");

/**
 * One year read against the entry's record of it: the block's rows, or the reason it is not kept. Every way into
 * `financialStatements` goes through here, so no two of them can hold different gates.
 */
export function readYear(rows, ctx, rec) {
  const solo = isSolo(rec);
  const member = solo ? "_NonConsolidatedMember" : "";
  let pl, bs, durMap, insMap;
  try {
    durMap = contextRows(rows, `${ctx}Duration${member}`);
    insMap = contextRows(rows, `${ctx}Instant${member}`);
    // The year a filer moves to IFRS its CSV may hold a row under both taxonomies. The record says which one is meant.
    // A 単体 filer that adds IFRS statements beside its 日本基準 ones holds both in full, under one context: only the IFRS rows are the record's.
    const both = solo && durMap.has("ProfitLoss") && durMap.has("ProfitLossIFRS");
    if (rec.accountingStandard === "ifrs") for (const map of [durMap, insMap]) for (const name of [...map.keys()]) if (both ? !name.includes("IFRS") : map.has(`${name}IFRS`)) map.delete(name);
    pl = buildLines(durMap, PL_SLOTS, rec);
    fillFromRecord(pl, durMap, rec);
    bs = buildLines(insMap, BS_SLOTS, rec);
    // Some filers tag 非支配持分に帰属する利益 with the sign reversed; the page prints it as the part that is not the owners'.
    // The sign is turned only where the profit, to its printed unit, closes with it turned and does not as tagged (JCE-451).
    const [whole, owners] = [one(pl, "net-income"), one(pl, "net-income-attributable-to-parent")];
    const minority = pl.find((l) => l.role === "non-controlling-interests");
    if (whole !== null && owners !== null && minority && Math.abs(whole - minority.amount - owners) > 2_000_000 && Math.abs(whole + minority.amount - owners) <= 2_000_000) {
      const { label } = [...durMap].find(([element]) => /^ProfitLossAttributableToNonControllingInterests(IFRS)?$/.test(element))[1];
      Object.assign(minority, { label: stageLabel(label, -minority.amount), amount: -minority.amount });
    }
  } catch (error) {
    return { reason: `読み取り失敗 — ${error.message}` };
  }
  // A year whose key stages did not read at all must fail loudly — with every line missing, each check below skips
  // itself and the year would "pass" empty. The rows asked for are the ones the integrity suite asks for.
  const missing = [];
  // A company before its first sale prints no revenue, and its record says so: there is no row to miss (JCE-428).
  if (one(pl, "revenue") === null && rec.revenue !== null) missing.push("売上（にあたる行）");
  // IFRS asks for no 営業利益 row, and trading houses and lenders print none: 税引前利益 is the stage that must be read there.
  const stages = ["operating-income", "ordinary-income", ...(rec.accountingStandard === "ifrs" ? ["income-before-income-taxes"] : [])];
  if (stages.every((role) => one(pl, role) === null)) missing.push("営業利益・経常利益");
  if (one(pl, ownersShare(rec) ? "net-income-attributable-to-parent" : "net-income") === null) missing.push("純利益");
  if (rec.profitLabel?.includes("税引前") && one(pl, "income-before-income-taxes") === null) missing.push("税引前利益");
  if (rec.profitLabel === "経常利益" && one(pl, "ordinary-income") === null) missing.push("経常利益");
  if (one(bs, "total-assets") === null) missing.push("総資産");
  if (one(bs, "total-net-assets") === null) missing.push("純資産");
  if (missing.length > 0) return { reason: `必須の行が読めないため不採用 — ${missing.join("・")}` };
  const problems = checkYear(pl, bs, rec, durMap, insMap);
  if (problems.length > 0) return { reason: `照合不一致のため不採用 — ${problems.join("／")}` };
  // A note tagged in the wrong unit (61,140 for 61,140千円) is no evidence against the statement above it: the items go, the total stays.
  const notes = [];
  if (pl.some((l) => l.role === "sga-item" && l.amount % 1000 !== 0)) {
    pl = pl.filter((l) => l.role !== "sga-item");
    notes.push("販管費の内訳は付けない — 千円より細かい金額がある（注記の単位の付け誤り）");
  }
  // Filings print 千円 or 百万円. An amount finer than that is a tagging slip, and which row is right cannot be told from here.
  const finer = [...pl, ...bs].filter((l) => l.amount % 1000 !== 0);
  if (finer.length > 0) return { reason: `千円より細かい金額があるため不採用 — ${finer.map((l) => `${l.label} ${l.amount}`).join("・")}` };
  // The items come from a note, and some notes list amounts that overlap (研究開発費 beside the salaries inside it) or
  // reach into 製造費用. Items that add up to more than the printed total are not a breakdown of it: the total stays, they go.
  const sga = one(pl, "selling-general-and-administrative-expenses");
  if (sga !== null && sum(pl, "sga-item") > sga) {
    pl = pl.filter((l) => l.role !== "sga-item");
    notes.push("販管費の内訳は付けない — 合計が販管費を超える（注記の費目が重なっている）");
  }
  const cf = buildCashFlow(durMap, rec.accountingStandard);
  if (cf.lines?.some((l) => l.amount % 1000 !== 0)) Object.assign(cf, { lines: null, reason: "千円より細かい金額がある" });
  if (!cf.lines) notes.push(`CFは付けない — ${cf.reason}`);
  return {
    notes,
    block: {
      fiscalYear: rec.fiscalYear,
      periodEnd: rec.periodEnd,
      accountingStandard: rec.accountingStandard,
      ...(solo ? { consolidated: false } : {}),
      incomeStatement: pl,
      balanceSheet: bs,
      ...(cf.lines ? { cashFlowStatement: cf.lines } : {}),
    },
  };
}

/** The block in the field order the registered ones have: the document read, and its sources last. */
const placed = ({ incomeStatement, balanceSheet, cashFlowStatement, ...head }, docId, sourceIds) => ({
  ...head, docId, incomeStatement, balanceSheet, ...(cashFlowStatement ? { cashFlowStatement } : {}), sourceIds,
});

/**
 * The --cashflow backfill (JCE-102): add `cashFlowStatement` to the statement blocks an entry
 * already holds, reading the very filing each block names (its docId). Cache-only, and a block
 * whose newest year is no longer the entry's newest record is left alone — which context of the
 * filing a year sits in is then no longer provable from the entry.
 */
function cashflowBackfill(ids, write) {
  for (const id of ids) {
    const entryPath = join(root, "src/data/companies", `${id}.json`);
    const entry = JSON.parse(readFileSync(entryPath, "utf8"));
    if (!entry.financialStatements) {
      console.log(`CF-RESULT ${id} no-statements`);
      continue;
    }
    const records = [...entry.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
    const latestEnd = records.at(-1)?.periodEnd;
    const blocks = entry.financialStatements;
    if (blocks.some((s) => !s.docId)) {
      console.log(`CF-RESULT ${id} block-without-docid`);
      continue;
    }
    if (blocks.map((s) => s.periodEnd).sort().at(-1) !== latestEnd) {
      console.log(`CF-RESULT ${id} stale-block`);
      continue;
    }
    const next = blocks.map((s) => ({ ...s }));
    const byDoc = new Map();
    next.forEach((s, i) => {
      if (!byDoc.has(s.docId)) byDoc.set(s.docId, []);
      byDoc.get(s.docId).push(i);
    });
    let added = 0;
    const notes = [];
    for (const [docId, idxs] of byDoc) {
      const zip = cachedZipPath(docId);
      if (!zip) {
        notes.push(`not-cached ${docId}`);
        continue;
      }
      let rows;
      try {
        rows = readCsvRows(zip);
      } catch (error) {
        notes.push(`unreadable-csv ${docId}: ${error.message}`);
        continue;
      }
      const currentEnd = idxs.map((i) => next[i].periodEnd).sort().at(-1);
      for (const i of idxs) {
        const s = next[i];
        if (s.cashFlowStatement) continue;
        const ctx = s.periodEnd === currentEnd ? "CurrentYear" : "Prior1Year";
        let cf;
        try {
          cf = buildCashFlow(contextRows(rows, `${ctx}Duration`), s.accountingStandard);
        } catch (error) {
          notes.push(`${s.fiscalYear}: ${error.message}`);
          continue;
        }
        if (!cf.lines) {
          notes.push(`${s.fiscalYear}: ${cf.reason}`);
          continue;
        }
        // Keep the field order the schema and the JCE-098 blocks use: after balanceSheet.
        const { sourceIds, ...rest } = s;
        next[i] = { ...rest, cashFlowStatement: cf.lines, sourceIds };
        added++;
      }
    }
    if (added > 0 && write) {
      writeFileSync(entryPath, `${JSON.stringify({ ...entry, financialStatements: next }, null, 2)}\n`);
    }
    console.log(`CF-RESULT ${id} added=${added}${notes.length > 0 ? ` notes=${notes.join("／")}` : ""}`);
  }
}

/**
 * The --cashflow-extras backfill (JCE-110, 意味の層 第2段階): add the depreciation line and the investing total
 * to cash-flow blocks already registered, reading the filing each block names. Purely additive: a year is touched
 * only where the re-read operating total and capex line equal the registered ones exactly, and only the rows that
 * could be read and checked are added. Without --fetch it is cache-only like every bulk mode; with --fetch
 * (the hand-started Actions run, which holds the EDINET key) a document not in the cache is downloaded once.
 * No revision, no `updatedAt` (the JCE-097/098 bulk precedent).
 */
async function cashflowExtrasBackfill(ids, write, fetchMissing) {
  const same = (a, b) => a && b && a.label === b.label && a.amount === b.amount;
  for (const id of ids) {
    const entryPath = join(root, "src/data/companies", `${id}.json`);
    const entry = JSON.parse(readFileSync(entryPath, "utf8"));
    const blocks = entry.financialStatements ?? [];
    const todo = blocks.filter((s) => s.cashFlowStatement && s.docId && !s.cashFlowStatement.some((l) => l.role === "depreciation" || l.role === "investing-cash-flow"));
    if (todo.length === 0) {
      console.log(`CFX-RESULT ${id} nothing-to-do`);
      continue;
    }
    const next = blocks.map((s) => ({ ...s }));
    const notes = [];
    let added = 0;
    for (const docId of [...new Set(todo.map((s) => s.docId))]) {
      let zip = cachedZipPath(docId);
      if (!zip && fetchMissing) {
        try {
          zip = await downloadDocument(docId, 5);
          await new Promise((r) => setTimeout(r, 300));
        } catch (error) {
          notes.push(`download-failed ${docId}: ${error.message}`);
          continue;
        }
      }
      if (!zip) {
        notes.push(`not-cached ${docId}`);
        continue;
      }
      let rows;
      try {
        rows = readCsvRows(zip);
      } catch (error) {
        notes.push(`unreadable-csv ${docId}: ${error.message}`);
        continue;
      }
      const inDoc = next.map((s, i) => [s, i]).filter(([s]) => s.docId === docId);
      const currentEnd = inDoc.map(([s]) => s.periodEnd).sort().at(-1);
      for (const [s, i] of inDoc) {
        if (!todo.includes(blocks[i])) continue;
        const ctx = s.periodEnd === currentEnd ? "CurrentYear" : "Prior1Year";
        let map, base;
        try {
          map = contextRows(rows, `${ctx}Duration`);
          base = buildCashFlow(map, s.accountingStandard);
        } catch (error) {
          notes.push(`${s.fiscalYear}: ${error.message}`);
          continue;
        }
        const registered = s.cashFlowStatement;
        const role = (lines, r) => lines?.find((l) => l.role === r);
        if (!base.lines || !same(role(base.lines, "operating-cash-flow"), role(registered, "operating-cash-flow")) || !same(role(base.lines, "capital-expenditure"), role(registered, "capital-expenditure"))) {
          notes.push(`${s.fiscalYear}: 再読した営業CF・設備投資が登録済みと一致しない`);
          continue;
        }
        const extras = cashFlowExtras(map, s.accountingStandard);
        notes.push(...extras.notes.map((n) => `${s.fiscalYear}: ${n}`));
        if (extras.lines.length === 0) continue;
        next[i] = { ...s, cashFlowStatement: [...registered, ...extras.lines] };
        added += extras.lines.length;
      }
    }
    if (added > 0 && write) writeFileSync(entryPath, `${JSON.stringify({ ...entry, financialStatements: next }, null, 2)}\n`);
    console.log(`CFX-RESULT ${id} added=${added}${notes.length > 0 ? ` notes=${notes.join("／")}` : ""}`);
  }
}

/**
 * The --balance-sheet backfill (JCE-102): re-read the filing each block names and widen the
 * balance sheet where the element map has grown (trade-receivable / trade-payable components,
 * for C2's working capital). Purely additive by construction: a year is rewritten only where
 * the rebuilt P/L equals the registered P/L line for line, the rebuilt B/S still passes every
 * cross-check, and every registered B/S line is still present — anything else is reported and
 * left exactly as registered. Cache-only, no revision, no `updatedAt` (the bulk precedent).
 */
function balanceSheetBackfill(ids, write) {
  const key = (l) => `${l.role} ${l.label} ${l.amount}`;
  for (const id of ids) {
    const entryPath = join(root, "src/data/companies", `${id}.json`);
    const entry = JSON.parse(readFileSync(entryPath, "utf8"));
    if (!entry.financialStatements) {
      console.log(`BS-RESULT ${id} no-statements`);
      continue;
    }
    const records = [...entry.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
    const latestEnd = records.at(-1)?.periodEnd;
    const blocks = entry.financialStatements;
    if (blocks.some((s) => !s.docId)) {
      console.log(`BS-RESULT ${id} block-without-docid`);
      continue;
    }
    if (blocks.map((s) => s.periodEnd).sort().at(-1) !== latestEnd) {
      console.log(`BS-RESULT ${id} stale-block`);
      continue;
    }
    const next = blocks.map((s) => ({ ...s }));
    const byDoc = new Map();
    next.forEach((s, i) => {
      if (!byDoc.has(s.docId)) byDoc.set(s.docId, []);
      byDoc.get(s.docId).push(i);
    });
    let widened = 0;
    const notes = [];
    for (const [docId, idxs] of byDoc) {
      const zip = cachedZipPath(docId);
      if (!zip) {
        notes.push(`not-cached ${docId}`);
        continue;
      }
      let rows;
      try {
        rows = readCsvRows(zip);
      } catch (error) {
        notes.push(`unreadable-csv ${docId}: ${error.message}`);
        continue;
      }
      const currentEnd = idxs.map((i) => next[i].periodEnd).sort().at(-1);
      for (const i of idxs) {
        const s = next[i];
        const rec = records.find((r) => r.periodEnd === s.periodEnd);
        if (!rec) {
          notes.push(`${s.fiscalYear}: 対応する財務レコードがない`);
          continue;
        }
        const ctx = s.periodEnd === currentEnd ? "CurrentYear" : "Prior1Year";
        let pl, bs, durMap, insMap;
        try {
          durMap = contextRows(rows, `${ctx}Duration`);
          insMap = contextRows(rows, `${ctx}Instant`);
          pl = buildLines(durMap, PL_SLOTS);
          bs = buildLines(insMap, BS_SLOTS);
        } catch (error) {
          notes.push(`${s.fiscalYear}: ${error.message}`);
          continue;
        }
        const plSame = pl.length === s.incomeStatement.length && pl.every((l, j) => key(l) === key(s.incomeStatement[j]));
        if (!plSame) {
          notes.push(`${s.fiscalYear}: 再構築した損益計算書が登録済みと一致しない`);
          continue;
        }
        const problems = checkYear(pl, bs, rec, durMap, insMap);
        if (problems.length > 0) {
          notes.push(`${s.fiscalYear}: 照合不一致 — ${problems.join("／")}`);
          continue;
        }
        const before = new Set(s.balanceSheet.map(key));
        const after = new Set(bs.map(key));
        if (![...before].every((k) => after.has(k))) {
          notes.push(`${s.fiscalYear}: 再構築で登録済みの行が欠ける`);
          continue;
        }
        if (bs.length > s.balanceSheet.length) {
          next[i] = { ...s, balanceSheet: bs };
          widened++;
        }
      }
    }
    if (widened > 0 && write) {
      writeFileSync(entryPath, `${JSON.stringify({ ...entry, financialStatements: next }, null, 2)}\n`);
    }
    console.log(`BS-RESULT ${id} widened=${widened}${notes.length > 0 ? ` notes=${notes.join("／")}` : ""}`);
  }
}


/* ---------- history extension (JCE-223) ---------- */

/**
 * The compact filing map: every 有価証券報告書 / 訂正有価証券報告書 row with a securities code in
 * the scanned window, kept in the cache so the day indexes are walked once. A map that already
 * covers the asked window is reused as-is; otherwise the whole window is scanned (the day
 * indexes themselves are cached, so a rescan costs only the days never fetched).
 */
async function filingMap(from, to) {
  const file = join(cacheDir(), "statements-history-filings.json");
  if (existsSync(file)) {
    try {
      const cached = JSON.parse(readFileSync(file, "utf8"));
      if (cached.coveredFrom <= from && cached.coveredTo >= to) return cached.rows;
    } catch { /* unreadable: rebuild below */ }
  }
  const rows = [];
  let days = 0;
  for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    const date = d.toISOString().slice(0, 10);
    const day = await documentsOn(date);
    for (const row of day.results ?? []) {
      if (row.docTypeCode !== "120" && row.docTypeCode !== "130") continue;
      if (!row.secCode && !row.edinetCode) continue;
      if (row.withdrawalStatus && row.withdrawalStatus !== "0") continue;
      rows.push({
        docID: row.docID,
        parentDocID: row.parentDocID ?? null,
        docTypeCode: row.docTypeCode,
        edinetCode: row.edinetCode ?? null,
        secCode: row.secCode ?? null,
        filerName: row.filerName ?? "",
        periodEnd: row.periodEnd ?? null,
        submitDateTime: row.submitDateTime ?? "",
        docDescription: row.docDescription ?? "",
        csvFlag: row.csvFlag ?? null,
      });
    }
    if (++days % 200 === 0) console.error(`# filing index scan: ${days} days (${date}), ${rows.length} annual reports`);
  }
  writeFileSync(file, JSON.stringify({ coveredFrom: from, coveredTo: to, rows }));
  console.error(`# filing index scan done: ${days} days, ${rows.length} annual reports`);
  return rows;
}

/**
 * One filing's two years read against the entry's records. Returns a block per year that passes
 * every gate, and a reason per year that does not. The gates are exactly the main mode's:
 * required rows present, checkYear exact against the five-year record, cash flow only where it
 * cross-checks. Nothing is repaired or approximated.
 */
/**
 * Exported for apply-amendment (JCE-262): when a correction restates a year, the
 * statement blocks citing the amended filing are re-read from the filing of record
 * through exactly these gates, or dropped — never kept beside figures they disagree with.
 */
export function readFilingYears(rows, filing, recordsByEnd, wantedEnds) {
  const built = new Map();
  const reasons = [];
  const current = recordsByEnd.get(filing.periodEnd);
  const sorted = [...recordsByEnd.values()].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  const prior = current ? sorted[sorted.indexOf(current) - 1] : null;
  for (const { ctx, rec } of [{ ctx: "Prior1Year", rec: prior }, { ctx: "CurrentYear", rec: current }]) {
    if (!rec || !wantedEnds.has(rec.periodEnd)) continue;
    const read = readYear(rows, ctx, rec);
    if (!read.block) {
      reasons.push(`${rec.fiscalYear}: ${read.reason}`);
      continue;
    }
    reasons.push(...read.notes.map((n) => `${rec.fiscalYear}: ${n}`));
    built.set(rec.periodEnd, placed(read.block, filing.docID, [])); // sourceIds: filled by the caller with the source of the filing actually read
  }
  return { built, reasons };
}

async function extendHistory(ids, write, scanFrom, scanTo) {
  const filings = await filingMap(scanFrom, scanTo);
  const byEdinet = new Map();
  const bySec = new Map();
  for (const row of filings) {
    if (row.edinetCode) byEdinet.set(row.edinetCode, [...(byEdinet.get(row.edinetCode) ?? []), row]);
    if (row.secCode) bySec.set(row.secCode, [...(bySec.get(row.secCode) ?? []), row]);
  }
  for (const id of ids) {
    const entryPath = join(root, "src/data/companies", `${id}.json`);
    const entry = JSON.parse(readFileSync(entryPath, "utf8"));
    const blocks = entry.financialStatements ?? [];
    if (blocks.length === 0) {
      console.log(`HIST-RESULT ${id} no-statements`);
      continue;
    }
    const records = [...entry.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
    const recordsByEnd = new Map(records.map((r) => [r.periodEnd, r]));
    const have = new Set(blocks.map((s) => s.periodEnd));
    const wanted = new Set(records.map((r) => r.periodEnd).filter((end) => !have.has(end)));
    if (wanted.size === 0) {
      console.log(`HIST-RESULT ${id} already-complete years=${blocks.length}`);
      continue;
    }
    const mine = (entry.edinetCode ? byEdinet.get(entry.edinetCode) : bySec.get(`${entry.code}0`)) ?? [];
    // Group by original filing; the document of record is its latest correction (amendments.mjs).
    const groups = new Map();
    for (const row of mine) {
      const key = row.docTypeCode === "130" && row.parentDocID ? row.parentDocID : row.docID;
      const prev = groups.get(key);
      if (!prev || row.submitDateTime > prev.submitDateTime) groups.set(key, row);
    }
    const candidates = [...groups.values()].filter((f) => f.periodEnd && recordsByEnd.has(f.periodEnd));
    const coverage = (f) => {
      const idx = records.findIndex((r) => r.periodEnd === f.periodEnd);
      return [f.periodEnd, records[idx - 1]?.periodEnd].filter((end) => end && wanted.has(end)).length;
    };
    const added = [];
    const reasons = [];
    const usedFilings = [];
    const tried = new Set();
    while (wanted.size > 0) {
      const next = candidates
        .filter((f) => !tried.has(f.docID) && coverage(f) > 0)
        .sort((a, b) => coverage(b) - coverage(a) || b.periodEnd.localeCompare(a.periodEnd) || b.submitDateTime.localeCompare(a.submitDateTime))[0];
      if (!next) break;
      tried.add(next.docID);
      if (next.csvFlag !== "1") {
        reasons.push(`${next.periodEnd}期の有報 ${next.docID}: XBRL（CSV）が提供されていない`);
        continue;
      }
      let zip;
      try {
        zip = await downloadDocument(next.docID, 5);
      } catch (error) {
        reasons.push(`${next.periodEnd}期の有報 ${next.docID}: 取得失敗 — ${error.message}`);
        continue;
      }
      if (!zip) {
        reasons.push(`${next.periodEnd}期の有報 ${next.docID}: CSVを取得できない`);
        continue;
      }
      let rows;
      try {
        rows = readCsvRows(zip);
      } catch (error) {
        reasons.push(`${next.periodEnd}期の有報 ${next.docID}: CSVを読めない — ${error.message}`);
        continue;
      }
      const { built, reasons: yearReasons } = readFilingYears(rows, next, recordsByEnd, wanted);
      reasons.push(...yearReasons);
      if (built.size > 0) {
        usedFilings.push(next);
        for (const [end, block] of built) {
          added.push(block);
          wanted.delete(end);
        }
      }
    }
    for (const end of wanted) reasons.push(`${recordsByEnd.get(end).fiscalYear}: 採用できる有報がない`);
    if (added.length > 0 && write) {
      const sources = [...entry.sources];
      for (const filing of usedFilings) {
        let source = sources.find((s) => s.docId === filing.docID || (s.url ?? "").includes(filing.docID));
        if (!source) {
          let sourceId = `yuho-${filing.periodEnd.slice(0, 4)}`;
          if (sources.some((s) => s.id === sourceId)) sourceId = `${sourceId}-${filing.docID.toLowerCase()}`;
          source = {
            id: sourceId,
            title: filing.docDescription,
            publisher: filing.filerName,
            url: `https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/${filing.docID}.pdf`,
            publishedAt: filing.submitDateTime.slice(0, 10),
            accessedAt: new Date().toISOString().slice(0, 10),
            docId: filing.docID,
            asOf: filing.periodEnd,
          };
          sources.push(source);
        }
        for (const block of added) if (block.docId === filing.docID) block.sourceIds = [source.id];
      }
      const nextBlocks = [...blocks, ...added].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
      writeFileSync(entryPath, `${JSON.stringify({ ...entry, sources, financialStatements: nextBlocks }, null, 2)}\n`);
    }
    const years = [...blocks, ...added].map((s) => s.fiscalYear).sort();
    console.log(
      `HIST-RESULT ${id} added=${added.length} total=${blocks.length + added.length} years=${years.join("|")}` +
        (reasons.length > 0 ? ` reasons=${reasons.join("／")}` : ""),
    );
  }
}

/** An entry whose newest financial year has no statements on file, whether or not older years have them. Pure. */
export function lacksNewestStatements(entry) {
  const newest = (/** @type {any[]} */ rows) => rows.map((r) => r.periodEnd).sort().at(-1) ?? "";
  return newest(entry.financialStatements ?? []) < newest(entry.financials ?? []);
}

/**
 * An entry that holds its newest statements but lacks some of the four years before them. Entries whose statements came
 * from a single filing after the history extension was run (JCE-223) stay that way until someone looks. Pure.
 */
export function lacksRecentStatements(entry) {
  const held = new Set((entry.financialStatements ?? []).map((r) => r.periodEnd));
  const recent = (entry.financials ?? []).map((r) => r.periodEnd).sort().slice(-5);
  return held.has(recent.at(-1)) && recent.some((end) => !held.has(end));
}

/** The blocks on file with the years they lack; a year already on file is never replaced. Pure. */
export function addMissingYears(have, built) {
  const held = new Set(have.map((b) => b.periodEnd));
  return [...have, ...built.filter((b) => !held.has(b.periodEnd))].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
}

/** The filing's own yen rows of the two years read, as filed: what a person needs to see why a company got nothing. */
function evidenceRows(rows) {
  return rows
    .filter((r) => r["単位"] === "円" && /^(CurrentYear|Prior1Year)(Duration|Instant)(_NonConsolidatedMember)?$/.test(r["コンテキストID"]))
    .map((r) => [r["コンテキストID"], r["要素ID"], r["項目名"], r["値"]]);
}

async function main() {
  const args = process.argv.slice(2);
  const write = args.includes("--write");
  const bulk = args.includes("--bulk");
  const option = (name, fallback) => {
    const i = args.indexOf(name);
    return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
  };
  let ids = args.filter((a, i) => !a.startsWith("--") && !["--ids-file", "--scan-from", "--scan-to", "--report"].includes(args[i - 1]));
  if (args.includes("--ids-file")) {
    ids = readFileSync(option("--ids-file"), "utf8").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  }
  if (args.includes("--all-targets")) {
    ids = readdirSync(join(root, "src/data/companies"))
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.slice(0, -5))
      .filter((id) => (JSON.parse(readFileSync(join(root, "src/data/companies", `${id}.json`), "utf8")).financialStatements ?? []).length > 0)
      .sort();
  }
  if (args.includes("--missing")) {
    ids = readdirSync(join(root, "src/data/companies"))
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.slice(0, -5))
      .filter((id) => lacksNewestStatements(JSON.parse(readFileSync(join(root, "src/data/companies", `${id}.json`), "utf8"))))
      .sort();
  }
  if (args.includes("--recent-gaps")) {
    ids = readdirSync(join(root, "src/data/companies"))
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.slice(0, -5))
      .filter((id) => lacksRecentStatements(JSON.parse(readFileSync(join(root, "src/data/companies", `${id}.json`), "utf8"))))
      .sort();
  }
  if (ids.length === 0) throw new Error("company id を1つ以上指定してください");
  if (args.includes("--extend-history")) {
    await extendHistory(ids, write, option("--scan-from", "2020-09-01"), option("--scan-to", "2026-12-05"));
    return;
  }
  if (args.includes("--cashflow-extras")) {
    await cashflowExtrasBackfill(ids, write, args.includes("--fetch"));
    return;
  }
  if (args.includes("--cashflow")) {
    cashflowBackfill(ids, write);
    return;
  }
  if (args.includes("--balance-sheet")) {
    balanceSheetBackfill(ids, write);
    return;
  }
  // The backfill run uploads out/ (JCE-428): a rule for the next filer's form is found on the filing's own rows, and
  // finding it must not mean asking EDINET again.
  const evidence = bulk && args.includes("--missing") && existsSync(join(root, "out")) ? join(root, "out/unread-statements.jsonl") : null;
  const keepEvidence = (id, docId, rows) => {
    if (evidence) appendFileSync(evidence, `${JSON.stringify({ id, docId, rows: evidenceRows(rows) })}\n`);
  };
  for (const id of ids) {
    const entryPath = join(root, "src/data/companies", `${id}.json`);
    const entry = JSON.parse(readFileSync(entryPath, "utf8"));
    if (bulk && !lacksNewestStatements(entry)) {
      console.log(`BULK-RESULT ${id} already-has-statements`);
      continue;
    }
    const records = [...entry.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
    const latest = records.at(-1);
    const source = entry.sources.find((s) => latest.sourceIds.includes(s.id)) ?? entry.sources.find((s) => s.id === latest.sourceIds[0]);
    let docId = source.docId ?? /S[0-9A-Z]{7}/.exec(source.url ?? "")?.[0];
    if (!docId) {
      // The newest record may cite a source carrying no document id while the entry holds the
      // filing itself under another source (the eight of JCE-102: advantest, toyota, …). A source
      // whose title names a 有価証券報告書 and which carries a docId is a candidate — never more
      // than a candidate: a year's figures are kept only where they agree exactly with the entry's
      // own records of the same filing, which a wrong document cannot do.
      docId = entry.sources.find((s) => s.docId && s.title.includes("有価証券報告書") && !s.title.includes("半期"))?.docId;
    }
    if (!docId) {
      console.log(`${id}: 書類IDが特定できない`);
      if (bulk) console.log(`BULK-RESULT ${id} no-doc-id`);
      continue;
    }
    let zip;
    if (bulk) {
      zip = cachedZipPath(docId) ?? (args.includes("--fetch") ? await downloadDocument(docId, 5).catch(() => null) : null);
      if (!zip) {
        console.log(`BULK-RESULT ${id} not-cached ${docId}`);
        continue;
      }
    } else {
      zip = await downloadDocument(docId, 5).catch(() => null);
    }
    console.log(`${id}: docID ${docId}`);
    if (!zip) {
      console.log("  CSVを取得できない");
      if (bulk) console.log(`BULK-RESULT ${id} no-csv ${docId}`);
      continue;
    }
    let rows;
    try {
      rows = readCsvRows(zip);
    } catch (error) {
      console.log(`  CSVを読めない — ${error.message}`);
      if (bulk) console.log(`BULK-RESULT ${id} unreadable-csv ${docId}`);
      continue;
    }
    const years = [
      { ctx: "Prior1Year", rec: records.at(-2) },
      { ctx: "CurrentYear", rec: latest },
    ];
    const built = [];
    let unread = false;
    for (const { ctx, rec } of years) {
      if (!rec) continue;
      const read = readYear(rows, ctx, rec);
      if (!read.block) {
        console.log(`  ${rec.fiscalYear}: ${read.reason}`);
        unread = true;
        continue;
      }
      const { incomeStatement, balanceSheet } = read.block;
      console.log(`  ${rec.fiscalYear}: 照合OK (P/L ${incomeStatement.length}行 / B/S ${balanceSheet.length}行)`);
      for (const note of read.notes) console.log(`  ${rec.fiscalYear}: ${note}`);
      // JCE-098 (asFiledIn): both years come out of this one filing, so naming it is what lets a later change inside
      // the block claim to be as-filed.
      built.push(placed(read.block, docId, rec.sourceIds));
    }
    if (unread) keepEvidence(id, docId, rows);
    if (built.length === 0) {
      console.log("  採用できる年度がない");
      if (bulk) console.log(`BULK-RESULT ${id} no-usable-year standard=${latest.accountingStandard}`);
      continue;
    }
    if (!write) {
      for (const b of built) {
        console.log(`  --- ${b.fiscalYear} P/L ---`);
        for (const l of b.incomeStatement) console.log(`    [${l.role}] ${l.label}: ${l.amount}`);
        console.log(`  --- ${b.fiscalYear} B/S ---`);
        for (const l of b.balanceSheet) console.log(`    [${l.role}] ${l.label}: ${l.amount}`);
        if (b.cashFlowStatement) {
          console.log(`  --- ${b.fiscalYear} CF ---`);
          for (const l of b.cashFlowStatement) console.log(`    [${l.role}] ${l.label}: ${l.amount}`);
        }
      }
      continue;
    }
    if (bulk) {
      const next = addMissingYears(entry.financialStatements ?? [], built);
      // The newest year is what an entry with older statements was picked for; its reason is printed above.
      if (entry.financialStatements && next.at(-1).periodEnd < latest.periodEnd) {
        console.log(`BULK-RESULT ${id} newest-year-unusable standard=${latest.accountingStandard}`);
        continue;
      }
      // JCE-098 bulk mode: the field only — no updatedAt change, no per-company revision
      // (the JCE-097 backfill precedent; the batch is recorded in docs/decisions.md).
      writeFileSync(entryPath, `${JSON.stringify({ ...entry, financialStatements: next }, null, 2)}\n`);
      console.log(`BULK-RESULT ${id} written years=${built.map((b) => b.fiscalYear).join("|")} standard=${latest.accountingStandard}`);
      continue;
    }
    const next = { ...entry, financialStatements: built, updatedAt: TODAY };
    writeFileSync(entryPath, `${JSON.stringify(next, null, 2)}\n`);
    const revisionBase = `${TODAY}-company-${id}-statements-added`;
    let revisionId = revisionBase;
    for (let n = 2; existsSync(join(root, "src/data/revisions", `${revisionId}.json`)); n++) revisionId = `${revisionBase}-${n}`;
    const revision = {
      id: revisionId,
      targetType: "company",
      targetId: id,
      changedAt: TODAY,
      reason: "学習 Phase B（JCE-092）のために、有価証券報告書の連結損益計算書・連結貸借対照表の全文（行の並びと印字値）を EDINET の XBRL から追加した。既存の数値と解説は変更していない",
      summary: `${built.map((b) => b.fiscalYear).join("・")} の連結損益計算書・連結貸借対照表を追加。売上・経常利益・純利益・総資産・純資産が既存の financials と一致し、段階の検算が閉じることを確認した`,
      after: built,
    };
    writeFileSync(join(root, "src/data/revisions", `${revisionId}.json`), `${JSON.stringify(revision, null, 2)}\n`);
    console.log(`  書き込み完了（改訂記録 ${revisionId}）`);
  }
}

if (process.argv[1]?.endsWith("statement-details.mjs")) main().catch((error) => { console.error(error); process.exit(1); });
