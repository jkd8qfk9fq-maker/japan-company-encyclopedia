/**
 * Statement items (JCE-327・番号仮): the printed income-statement lines (売上原価 through
 * 法人税等, plus the 研究開発費 note), the printed components of interest-bearing debt, and the
 * printed working-capital components (receivables, inventories, payables), and the printed
 * balance-sheet totals (流動資産合計 … 純資産合計, BS 明細), and the printed cash-flow statement lines
 * (減価償却費・有形/無形固定資産の取得・長期借入/返済・社債発行/償還・自己株式の取得・配当金の支払額, CF 明細),
 * read mechanically from cached EDINET type=5 XBRL CSVs.
 *
 * Why: the registered five-year summary carries revenue, the middle profit line
 * （経常利益 for most JGAAP filers), net income, total assets, net assets and employees —
 * no operating income and no balance-sheet detail, so operating margin, leverage and
 * the cash-conversion cycle cannot be computed for every company over time. The
 * statements themselves print all of it; this reads exactly those printed rows.
 *
 * Discipline (the same gates as statement-details.mjs, never loosened):
 * - Printed values only. A component the filing does not print is absent, never zero,
 *   never estimated. Debt components stay separate printed items; nothing is summed
 *   here (a total, if ever shown, is a labelled 計算値 in the analysis layer).
 * - A period is accepted only when the filing column agrees with the registered
 *   `financials` record on every overlapping figure that can be checked (revenue,
 *   the profit line, net income, total assets, net assets), at least two of them,
 *   including revenue or total assets. 百万円 rounding differences (< ¥1,000,000 with
 *   one side in whole millions) pass and are flagged; anything else is a hold.
 * - Consolidated and non-consolidated columns are never mixed. Where the registered
 *   record does not state the basis, the basis is the one whose column passes the
 *   overlap gate, and that provenance is recorded.
 * - If two passing columns (the year's own filing and the next filing's prior-year
 *   column) disagree on a shared item, the period is held, not averaged or picked.
 * - US-GAAP consolidated statements are a text block in the XBRL (untagged), so no
 *   statement items exist there; operating income alone may come from the 経営指標等
 *   summary element where the filer prints it, under the same overlap gate, and is
 *   flagged `sourceKind: "summary"`. Banks print no operating income and no
 *   working-capital rows (経常収益・借用金 format); that absence is the filing's own.
 *
 * Cache-only: this never fetches. A filing that is not in the local type=5 cache is
 * a `filing-not-cached` hold, which is a cache gap, not an extraction failure.
 *
 * Usage:
 *   node scripts/research/statement-items.mjs --out <dir> [--sample 100]
 *     [--cache <documents-dir>] [--index <index-dir>] [--companies <companies-dir>]
 * Defaults: cache/index under ~/workspace/jce-test/.cache, companies under src/data/companies.
 * Writes <out>/companies/<id>.json, <out>/summary.json and <out>/holds.json.
 * It never writes src/data — registration is a separate, later step.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * role -> element local names. Printed components stay separate items of one role.
 *
 * Income-statement roles (PL 明細第2弾) take the printed line or total row only, each element's
 * 項目名 confirmed in the cache (element table in the dataset's pl2/README.md, JCE-327):
 * 営業外収益・営業外費用・特別利益・特別損失・法人税等 are the printed 合計 rows (the heading and its
 * total share one element); a period that prints only the breakdown has no row here — nothing is
 * summed. 法人税等 is the 法人税等合計 line, never 法人税、住民税及び事業税 alone. The industry-format
 * components (建設業の完成工事原価・完成工事総利益, 鉄道業の営業費 …) are not mapped: where the total
 * 売上原価 is printed they are its breakdown, and their 項目名 differs from the role's.
 * IFRS prints no 経常利益, 営業外損益 or 特別損益 — an absence of the format, not a gap; 金融収益・費用
 * and その他の収益・費用 are not 営業外 and are not mapped. The IFRS pre-tax line is 継続事業からの
 * 税引前利益; `accountingStandard` on the period says which definition a value follows, as for
 * operating income.
 * 研究開発費 is the note figure 一般管理費及び当期製造費用に含まれる研究開発費 (IFRS: 当期に費用認識した
 * 研究開発費) — a part of 販管費 and 製造原価, never to be added to or subtracted from the other roles.
 * The 販管費内訳 line and the 研究開発活動 total are other definitions and stay unmapped.
 *
 * Balance-sheet roles (BS 明細) take the printed 合計 row (or the single printed line) only; nothing is
 * summed from a breakdown, and a total and its breakdown are never both taken. The CSV 項目名 is the
 * taxonomy's standard label (流動資産, 純資産 …); the printed row text was confirmed in the cached
 * inline XBRL (element table in the dataset's bs/README.md). 現金及び預金 is the printed BS line only —
 * the cash-flow statement's 現金及び現金同等物 is never used for it. ValuationAndTranslationAdjustments
 * prints その他の包括利益累計額合計 in consolidated columns and 評価・換算差額等合計 in 単体 ones, so only
 * the consolidated column is mapped. Banks and insurers have no 流動/固定 split — those four roles are
 * absent by format; their 現金預け金 / 現金及び預貯金 are other definitions and stay unmapped, while
 * 資産の部合計・負債の部合計・純資産の部合計・株主資本合計 share the general elements. IFRS lines whose
 * definition differs are their own roles: 現金及び現金同等物 (cashAndCashEquivalents), 親会社の所有者に
 * 帰属する持分 (equityAttributableToOwnersOfParent), 資本合計 (totalEquity). IFRS 無形資産 (goodwill
 * printed apart) and その他の資本の構成要素 are not the JGAAP 無形固定資産合計 / その他の包括利益累計額 and
 * stay unmapped; IFRS prints no 投資その他の資産合計 or 株主資本合計 — absent by format.
 *
 * Cash-flow roles (CF 明細, track 24) take the printed CF statement line itself, signed as filed (an
 * outflow stays negative; a sign that runs against the line's direction is the filing's, not fixed here).
 * No CF total is read and nothing is summed or netted from the lines. Each element's printed row text was
 * confirmed in the cached inline XBRL (element table in the dataset's cf/README.md). 減価償却費 is the
 * operating section's adjustment line only — never the depreciation note, the segment note or the
 * 製造原価明細; のれん償却額・ソフトウエア償却費・減価償却費及びその他の償却費 are other lines and stay
 * unmapped. IFRS prints 減価償却費及び償却費 and 無形資産の取得による支出 — other names, so their own roles
 * (ifrsDepreciationAndAmortization, ifrsPurchasesOfIntangibleAssets). The combined 固定資産の取得 / 有形及び
 * 無形固定資産の取得 outflows are not 有形固定資産の取得 and stay unmapped, as do 非支配株主への配当金の支払額,
 * 新株予約権付社債, 短期借入金の純増減 and 自己株式の処分・売却. IFRS dividends and interest may sit in any section
 * by the filer's choice: only the printed financing line is read, and its absence is the filer's
 * presentation, not a gap. Banks print the general elements for these lines (same definition); their
 * 劣後特約付借入・社債 and 借用金 lines are other definitions and stay unmapped.
 */
export const ROLE_ELEMENTS = {
  costOfSales: ["CostOfSales", "CostOfSalesIFRS"],
  grossProfit: ["GrossProfit", "GrossProfitIFRS"],
  sellingGeneralAndAdministrativeExpenses: [
    "SellingGeneralAndAdministrativeExpenses", "SellingGeneralAndAdministrativeExpensesIFRS",
  ],
  operatingIncome: ["OperatingIncome", "OperatingProfitLossIFRS"],
  nonOperatingIncome: ["NonOperatingIncome"],
  nonOperatingExpenses: ["NonOperatingExpenses"],
  ordinaryIncome: ["OrdinaryIncome"],
  // Banks and insurers print 経常利益 with the same element, but as 経常収益 − 経常費用 with no
  // 営業利益・営業外 above it: a different definition, kept apart. itemsFrom moves OrdinaryIncome
  // here when the column prints the financial format's 経常収益 (FINANCIAL_FORMAT_REVENUE).
  ordinaryIncomeFinancial: [],
  extraordinaryIncome: ["ExtraordinaryIncome"],
  extraordinaryLosses: ["ExtraordinaryLoss"],
  incomeBeforeIncomeTaxes: ["IncomeBeforeIncomeTaxes", "ProfitLossBeforeTaxIFRS"],
  incomeTaxes: ["IncomeTaxes", "IncomeTaxExpenseIFRS"],
  researchAndDevelopmentExpenses: [
    "ResearchAndDevelopmentExpensesIncludedInGeneralAndAdministrativeExpensesAndManufacturingCostForCurrentPeriod",
    "ResearchAndDevelopmentExpenditureRecognizedAsExpenseDuringPeriodIFRS",
  ],
  shortTermBorrowings: ["ShortTermLoansPayable", "ShortTermLoansPayableToSubsidiariesAndAffiliates"],
  currentPortionOfLongTermBorrowings: ["CurrentPortionOfLongTermLoansPayable", "CurrentPortionOfLongTermLoansPayableToSubsidiariesAndAffiliates", "CurrentPortionOfLongTermBorrowingsCLIFRS"],
  currentPortionOfBonds: ["CurrentPortionOfBonds"],
  shortTermBonds: ["ShortTermBondsPayable"],
  commercialPaper: ["CommercialPapersLiabilities"],
  bonds: ["BondsPayable"],
  longTermBorrowings: ["LongTermLoansPayable", "LongTermLoansPayableToSubsidiariesAndAffiliates"],
  leaseObligationsCurrent: ["LeaseObligationsCL", "LeaseLiabilitiesCLIFRS"],
  leaseObligationsNoncurrent: ["LeaseObligationsNCL", "LeaseLiabilitiesNCLIFRS"],
  leaseObligationsTotal: ["LeaseObligationsLiabilities"],
  // IFRS filers present borrowings in combined forms that differ by filer; each printed
  // form is its own role so a combined figure is never read as loans alone (JCE-102).
  ifrsBorrowingsCurrent: ["BorrowingsCLIFRS"],
  ifrsBorrowingsNoncurrent: ["BorrowingsNCLIFRS"],
  ifrsBondsAndBorrowingsCurrent: ["BondsAndBorrowingsCLIFRS"],
  ifrsBondsAndBorrowingsNoncurrent: ["BondsAndBorrowingsNCLIFRS"],
  ifrsInterestBearingLiabilitiesCurrent: ["InterestBearingLiabilitiesCLIFRS"],
  ifrsInterestBearingLiabilitiesNoncurrent: ["InterestBearingLiabilitiesNCLIFRS"],
  bankBorrowedMoney: ["BorrowedMoneyLiabilitiesBNK"],
  accountsReceivable: [
    "NotesAndAccountsReceivableTradeAndContractAssets", "NotesAndAccountsReceivableTrade",
    "AccountsReceivableTradeAndContractAssets", "AccountsReceivableTrade", "AccountsReceivableTradeNet",
    "NotesReceivableTrade", "NotesReceivableTradeNet", "ElectronicallyRecordedMonetaryClaimsOperatingCA",
    "ContractAssets", "ContractAssetsNet",
    "AccountsReceivableFromCompletedConstructionContractsCNS",
    "NotesReceivableAccountsReceivableFromCompletedConstructionContractsAndOtherCNS",
    "NotesReceivableAccountsReceivableFromCompletedConstructionContractsCNS",
    "TradeAndOtherReceivablesCAIFRS", "TradeReceivablesCAIFRS",
  ],
  inventories: [
    "MerchandiseAndFinishedGoods", "Merchandise", "FinishedGoods", "WorkInProcess",
    "RawMaterialsAndSupplies", "RawMaterials", "Supplies", "OtherInventories", "Inventories",
    "CostsOnUncompletedConstructionContractsCNS", "RawMaterialsAndSuppliesCNS",
    "InventoriesCAIFRS", "OtherInventoriesCAIFRS", "MerchandiseAndFinishedGoodsCAIFRS", "MerchandiseCAIFRS",
    "WorkInProcessCAIFRS", "RawMaterialsAndSuppliesCAIFRS", "RawMaterialsCAIFRS", "SuppliesCAIFRS",
  ],
  accountsPayable: [
    "NotesAndAccountsPayableTradeAndContractLiabilities", "NotesAndAccountsPayableTrade",
    "NotesPayableTrade", "AccountsPayableTrade", "ElectronicallyRecordedObligationsOperatingCL",
    "OperatingAccountsPayable", "NotesAndOperatingAccountsPayableTrade", "AccountsPayableForConstructionContractsCNS",
    "NotesPayableAccountsPayableForConstructionContractsAndOtherCNS",
    "NotesPayableAccountsPayableForConstructionContractsCNS",
    "TradeAndOtherPayablesCLIFRS", "TradePayablesCLIFRS",
  ],
  contractLiabilities: ["ContractLiabilities", "ContractLiabilitiesCLIFRS"],
  // Balance-sheet totals (BS 明細, track 23). Appended after every earlier role so the PL / debt /
  // working-capital order — and register-statement-items.mjs's slice of it — stays as it was.
  cashAndDeposits: ["CashAndDeposits"],
  currentAssets: ["CurrentAssets", "CurrentAssetsIFRS"],
  propertyPlantAndEquipment: ["PropertyPlantAndEquipment", "PropertyPlantAndEquipmentIFRS"],
  intangibleAssets: ["IntangibleAssets"],
  investmentsAndOtherAssets: ["InvestmentsAndOtherAssets"],
  nonCurrentAssets: ["NoncurrentAssets", "NonCurrentAssetsIFRS"],
  currentLiabilities: ["CurrentLiabilities", "TotalCurrentLiabilitiesIFRS"],
  // "Labilities" is the taxonomy's own spelling of the IFRS element.
  nonCurrentLiabilities: ["NoncurrentLiabilities", "NonCurrentLabilitiesIFRS"],
  totalLiabilities: ["Liabilities", "LiabilitiesIFRS"],
  shareholdersEquity: ["ShareholdersEquity"],
  // Consolidated columns only (itemsFrom): the same element prints 評価・換算差額等合計 in 単体 statements.
  accumulatedOtherComprehensiveIncome: ["ValuationAndTranslationAdjustments"],
  nonControllingInterests: ["NonControllingInterests", "NonControllingInterestsIFRS"],
  totalNetAssets: ["NetAssets"],
  // IFRS lines whose definition differs from a JGAAP role: kept apart, never read as it.
  cashAndCashEquivalents: ["CashAndCashEquivalentsIFRS"],
  equityAttributableToOwnersOfParent: ["EquityAttributableToOwnersOfParentIFRS"],
  totalEquity: ["EquityIFRS"],
  // Cash-flow lines (CF 明細, track 24). Appended after the BS roles so every earlier role keeps its order.
  depreciationAndAmortization: ["DepreciationAndAmortizationOpeCF"],
  ifrsDepreciationAndAmortization: ["DepreciationAndAmortizationOpeCFIFRS"],
  purchasesOfPropertyPlantAndEquipment: [
    "PurchaseOfPropertyPlantAndEquipmentInvCF", "PurchaseOfPropertyPlantAndEquipmentInvCFIFRS",
  ],
  purchasesOfIntangibleAssets: ["PurchaseOfIntangibleAssetsInvCF"],
  ifrsPurchasesOfIntangibleAssets: ["PurchaseOfIntangibleAssetsInvCFIFRS"],
  proceedsFromLongTermBorrowings: ["ProceedsFromLongTermLoansPayableFinCF", "ProceedsFromLongTermBorrowingsFinCFIFRS"],
  repaymentsOfLongTermBorrowings: ["RepaymentOfLongTermLoansPayableFinCF", "RepaymentsOfLongTermBorrowingsFinCFIFRS"],
  proceedsFromIssuanceOfBonds: ["ProceedsFromIssuanceOfBondsFinCF", "ProceedsFromIssuanceOfBondsFinCFIFRS"],
  redemptionsOfBonds: ["RedemptionOfBondsFinCF", "RedemptionOfBondsFinCFIFRS"],
  purchasesOfTreasuryStock: ["PurchaseOfTreasuryStockFinCF", "PaymentsForPurchaseOfTreasurySharesFinCFIFRS"],
  dividendsPaid: ["CashDividendsPaidFinCF", "DividendsPaidFinCFIFRS"],
};

/** The income-statement roles, in PL order (everything before the debt roles). */
export const PL_ROLES = [
  "costOfSales", "grossProfit", "sellingGeneralAndAdministrativeExpenses", "operatingIncome",
  "nonOperatingIncome", "nonOperatingExpenses", "ordinaryIncome", "ordinaryIncomeFinancial",
  "extraordinaryIncome", "extraordinaryLosses", "incomeBeforeIncomeTaxes", "incomeTaxes",
  "researchAndDevelopmentExpenses",
];

/** The balance-sheet total roles (BS 明細), in statement order. */
export const BS_ROLES = [
  "cashAndDeposits", "currentAssets", "propertyPlantAndEquipment", "intangibleAssets",
  "investmentsAndOtherAssets", "nonCurrentAssets", "currentLiabilities", "nonCurrentLiabilities",
  "totalLiabilities", "shareholdersEquity", "accumulatedOtherComprehensiveIncome", "nonControllingInterests",
  "totalNetAssets", "cashAndCashEquivalents", "equityAttributableToOwnersOfParent", "totalEquity",
];

/** The cash-flow line roles (CF 明細), in statement order — the last roles of ROLE_ELEMENTS. */
export const CF_ROLES = [
  "depreciationAndAmortization", "ifrsDepreciationAndAmortization", "purchasesOfPropertyPlantAndEquipment",
  "purchasesOfIntangibleAssets", "ifrsPurchasesOfIntangibleAssets", "proceedsFromLongTermBorrowings",
  "repaymentsOfLongTermBorrowings", "proceedsFromIssuanceOfBonds", "redemptionsOfBonds",
  "purchasesOfTreasuryStock", "dividendsPaid",
];

// Defined by exclusion, so every non-debt role must be listed here or it is counted as debt.
export const DEBT_ROLES = Object.keys(ROLE_ELEMENTS).filter(
  (r) => ![...PL_ROLES, "accountsReceivable", "inventories", "accountsPayable", "contractLiabilities", ...BS_ROLES,
    ...CF_ROLES].includes(r),
);

/** 経常収益 of the bank (BNK) and insurance (INS) formats; OperatingIncomeINS is 経常収益, not 営業利益. */
const FINANCIAL_FORMAT_REVENUE = ["OrdinaryIncomeBNK", "OperatingIncomeINS"];

const ELEMENT_ROLE = new Map();
for (const [role, elements] of Object.entries(ROLE_ELEMENTS)) {
  for (const el of elements) ELEMENT_ROLE.set(el, role);
}

const SUMMARY_OPERATING = [
  "OperatingIncomeLossUSGAAPSummaryOfBusinessResults",
  "OperatingIncomeLossSummaryOfBusinessResults",
  "OperatingIncomeSummaryOfBusinessResults",
  "OperatingProfitLossIFRSSummaryOfBusinessResults",
  "OperatingIncomeIFRSSummaryOfBusinessResults",
];

const SUMMARY_OVERLAP = {
  revenue: ["NetSalesSummaryOfBusinessResults", "OperatingRevenue1SummaryOfBusinessResults",
    "RevenueIFRSSummaryOfBusinessResults", "RevenuesUSGAAPSummaryOfBusinessResults",
    "OrdinaryIncomeSummaryOfBusinessResults"],
  profit: ["OrdinaryIncomeLossSummaryOfBusinessResults", "ProfitLossBeforeTaxIFRSSummaryOfBusinessResults",
    "ProfitLossBeforeTaxUSGAAPSummaryOfBusinessResults"],
  netIncome: ["ProfitLossAttributableToOwnersOfParentSummaryOfBusinessResults",
    "ProfitLossAttributableToOwnersOfParentIFRSSummaryOfBusinessResults",
    "NetIncomeLossAttributableToOwnersOfParentUSGAAPSummaryOfBusinessResults"],
  totalAssets: ["TotalAssetsSummaryOfBusinessResults", "TotalAssetsIFRSSummaryOfBusinessResults",
    "TotalAssetsUSGAAPSummaryOfBusinessResults"],
  netAssets: ["NetAssetsSummaryOfBusinessResults", "EquityAttributableToOwnersOfParentIFRSSummaryOfBusinessResults",
    "EquityIncludingPortionAttributableToNonControllingInterestUSGAAPSummaryOfBusinessResults",
    "EquityAttributableToOwnersOfParentUSGAAPSummaryOfBusinessResults"],
};

const OVERLAP_ELEMENTS = [
  "OperatingRevenue1", "NetSales", "RevenueIFRS", "NetSalesIFRS", "OrdinaryIncomeBNK", "OperatingRevenueSEC",
  "OrdinaryIncomeINS", "NetSalesOfCompletedConstructionContractsCNS", "RevenuesUSGAAPSummaryOfBusinessResults",
  "OrdinaryIncome", "OrdinaryIncomeLossBNK", "IncomeBeforeIncomeTaxes", "ProfitLossBeforeTaxIFRS",
  "ProfitLossBeforeTaxUSGAAPSummaryOfBusinessResults",
  "ProfitLossAttributableToOwnersOfParent", "ProfitLossAttributableToOwnersOfParentIFRS",
  "NetIncomeLossAttributableToOwnersOfParentUSGAAPSummaryOfBusinessResults", "ProfitLoss", "ProfitLossIFRS",
  "Assets", "AssetsIFRS", "NetAssets", "EquityAttributableToOwnersOfParentIFRS",
  "EquityIncludingPortionAttributableToNonControllingInterestUSGAAPSummaryOfBusinessResults",
  "EquityAttributableToOwnersOfParentUSGAAPSummaryOfBusinessResults",
];

const WANTED = new Set([
  ...ELEMENT_ROLE.keys(), ...OVERLAP_ELEMENTS, ...SUMMARY_OPERATING, ...FINANCIAL_FORMAT_REVENUE,
  ...Object.values(SUMMARY_OVERLAP).flat(),
]);

const CONTEXTS = new Set();
for (const p of ["Current", "Prior1", "Prior2", "Prior3", "Prior4"]) {
  for (const s of ["Duration", "Instant"]) {
    CONTEXTS.add(`${p}Year${s}`);
    CONTEXTS.add(`${p}Year${s}_NonConsolidatedMember`);
  }
}

/** 百万円丸め差: differ by < ¥1,000,000 and one side is printed in whole millions. */
export const isRounding = (a, b) =>
  a !== b && Math.abs(a - b) < 1_000_000 && (a % 1_000_000 === 0 || b % 1_000_000 === 0);

export const monthsBetween = (a, b) =>
  (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));

/**
 * Rows of one type=5 CSV (already split into header-keyed objects) -> the contexts this
 * extractor reads: context id -> element local name -> { element, label, amount }, plus DEI.
 * A local name carrying two different values in one context is a conflict, recorded, and
 * the first value kept only so the caller can hold the period — never silently chosen.
 */
export function parseStatementRows(rows) {
  /** @type {Record<string, Record<string, { element: string, label: string, amount: number }>>} */
  const contexts = {};
  const dei = {};
  const conflicts = [];
  for (const r of rows) {
    const elFull = r["要素ID"] ?? "";
    const local = elFull.split(":").pop();
    if (local.endsWith("DEI")) {
      dei[local] = r["値"] ?? "";
      continue;
    }
    const ctx = r["コンテキストID"] ?? "";
    if (!CONTEXTS.has(ctx) || r["単位"] !== "円" || !WANTED.has(local)) continue;
    const raw = (r["値"] ?? "").trim();
    if (raw === "" || raw === "－" || raw === "-") continue;
    const amount = Number(raw);
    if (!Number.isFinite(amount)) continue;
    const slot = (contexts[ctx] ??= {});
    const prev = slot[local];
    if (prev && prev.amount !== amount) conflicts.push(`${ctx}:${local}:${prev.amount}!=${amount}`);
    else if (!prev) slot[local] = { element: elFull, label: r["項目名"] ?? "", amount };
  }
  return { contexts, dei, conflicts };
}

/** field -> [registered value, candidate elements in priority order], by the printed labels. */
export function overlapSpec(rec) {
  const spec = {};
  const rl = rec.revenueLabel ?? "";
  spec.revenue = [rec.revenue,
    rl.includes("経常収益") ? ["OrdinaryIncomeBNK", "OrdinaryIncomeINS"]
    : rl.includes("営業収益") ? ["OperatingRevenue1", "OperatingRevenueSEC"]
    : rl.includes("売上収益") ? ["RevenueIFRS"]
    : rl.includes("完成工事高") ? ["NetSalesOfCompletedConstructionContractsCNS", "NetSales"]
    : ["OperatingRevenue1", "NetSales", "RevenueIFRS", "NetSalesIFRS",
       "RevenuesUSGAAPSummaryOfBusinessResults", "OrdinaryIncomeBNK", "OperatingRevenueSEC"]];
  const pl = rec.profitLabel ?? "";
  if (pl.includes("経常利益") || pl.includes("経常損失")) {
    spec.profit = [rec.profit, ["OrdinaryIncome", "OrdinaryIncomeLossBNK"]];
  } else if (pl.includes("税引前")) {
    spec.profit = [rec.profit, ["ProfitLossBeforeTaxIFRS", "IncomeBeforeIncomeTaxes",
      "ProfitLossBeforeTaxUSGAAPSummaryOfBusinessResults"]];
  } else if (pl.includes("営業利益") || pl.includes("営業損失")) {
    spec.profit = [rec.profit, ["OperatingIncome", "OperatingProfitLossIFRS"]];
  }
  const nl = rec.netIncomeLabel ?? "";
  spec.netIncome = [rec.netIncome,
    ["親会社", "当社株主", "親会社の所有者"].some((s) => nl.includes(s))
      ? ["ProfitLossAttributableToOwnersOfParent", "ProfitLossAttributableToOwnersOfParentIFRS",
         "NetIncomeLossAttributableToOwnersOfParentUSGAAPSummaryOfBusinessResults"]
      : ["ProfitLoss", "ProfitLossIFRS"]];
  spec.totalAssets = [rec.totalAssets, ["Assets", "AssetsIFRS"]];
  spec.netAssets = [rec.netAssets, (rec.netAssetsLabel ?? "").includes("株主資本")
    ? ["EquityAttributableToOwnersOfParentUSGAAPSummaryOfBusinessResults",
       "EquityAttributableToOwnersOfParentIFRS", "NetAssets"]
    : ["NetAssets", "EquityAttributableToOwnersOfParentIFRS",
       "EquityIncludingPortionAttributableToNonControllingInterestUSGAAPSummaryOfBusinessResults"]];
  return spec;
}

/**
 * The overlap gate: every checkable figure must agree exactly (or by 百万円 rounding),
 * at least two figures must be checkable, including revenue or total assets.
 */
export function evaluateOverlap(rec, dur, inst) {
  const checked = [];
  const mismatches = [];
  let rounding = false;
  for (const [field, [registered, elements]] of Object.entries(overlapSpec(rec))) {
    if (registered === null || registered === undefined) continue;
    const pool = field === "totalAssets" || field === "netAssets" ? inst : dur;
    const found = elements.map((e) => pool[e]).find(Boolean);
    if (!found) continue;
    checked.push(field);
    if (found.amount === registered) continue;
    if (isRounding(found.amount, registered)) { rounding = true; continue; }
    mismatches.push(`${field}:${found.amount}!=${registered}`);
  }
  if (mismatches.length) return { status: "fail", checked, mismatches };
  if (checked.length < 2 || !(checked.includes("revenue") || checked.includes("totalAssets"))) {
    return { status: "insufficient", checked, mismatches };
  }
  return { status: rounding ? "pass-rounding" : "pass", checked, mismatches };
}

/**
 * The printed items of one column, role-ordered. Absence is absence — never a zero.
 * `consolidated` is the column's perimeter: ValuationAndTranslationAdjustments is the printed
 * その他の包括利益累計額合計 only in a consolidated column (単体 prints 評価・換算差額等合計, another
 * name), so without a stated consolidated perimeter it is not mapped.
 */
export function itemsFrom(dur, inst, { consolidated = false } = {}) {
  const items = [];
  const financialFormat = FINANCIAL_FORMAT_REVENUE.some((e) => dur[e]);
  for (const pool of [dur, inst]) {
    for (const [local, v] of Object.entries(pool)) {
      let role = ELEMENT_ROLE.get(local);
      if (role === "ordinaryIncome" && financialFormat) role = "ordinaryIncomeFinancial";
      if (role === "accumulatedOtherComprehensiveIncome" && !consolidated) continue;
      if (role) items.push({ role, element: v.element, label: v.label, amount: v.amount });
    }
  }
  const order = new Map(Object.keys(ROLE_ELEMENTS).map((r, i) => [r, i]));
  return items.sort((a, b) => order.get(a.role) - order.get(b.role) || a.element.localeCompare(b.element));
}

function summaryFallback(rec, candidates, parsed, recordDoc) {
  const attempts = [];
  for (const meta of candidates) {
    if (!meta.periodEnd) continue;
    const months = monthsBetween(rec.periodEnd, meta.periodEnd);
    const k = Math.round(months / 12);
    if (k < 0 || k > 4 || Math.abs(months - 12 * k) > 3) continue;
    const column = k === 0 ? "Current" : `Prior${k}`;
    for (const [basis, suffix] of [["consolidated", ""], ["nonConsolidated", "_NonConsolidatedMember"]]) {
      if (rec.consolidated === true && basis !== "consolidated") continue;
      if (rec.consolidated === false && basis !== "nonConsolidated") continue;
      attempts.push({ meta, column, basis, suffix });
    }
  }
  attempts.sort((a, b) => (b.meta.submitDateTime ?? "").localeCompare(a.meta.submitDateTime ?? ""));
  attempts.sort((a, b) =>
    (recordDoc.has(a.meta.docID) ? 0 : 1) - (recordDoc.has(b.meta.docID) ? 0 : 1) ||
    (a.basis === "consolidated" ? 0 : 1) - (b.basis === "consolidated" ? 0 : 1));
  for (const { meta, column, basis, suffix } of attempts) {
    const doc = parsed.get(meta.docID);
    if (!doc || doc.error) continue;
    const pool = doc.contexts[`${column}YearDuration${suffix}`] ?? {};
    const op = SUMMARY_OPERATING.map((e) => pool[e]).find(Boolean);
    if (!op) continue;
    const checked = [];
    let bad = false;
    let rounding = false;
    for (const [field, elements] of Object.entries(SUMMARY_OVERLAP)) {
      const registered = rec[field];
      if (registered === null || registered === undefined) continue;
      const found = elements.map((e) => pool[e]).find(Boolean);
      if (!found) continue;
      checked.push(field);
      if (found.amount === registered) continue;
      if (isRounding(found.amount, registered)) { rounding = true; continue; }
      bad = true;
    }
    if (bad || checked.length < 2 || !(checked.includes("revenue") || checked.includes("totalAssets"))) continue;
    return {
      meta, column, basis, status: rounding ? "pass-rounding" : "pass", checked,
      items: [{ role: "operatingIncome", element: op.element, label: op.label, amount: op.amount }],
      doc, sourceKind: "summary",
    };
  }
  return null;
}

/**
 * One company: every registered period either yields its printed items with provenance
 * (docId, submission date, column, basis, overlap fields) or a hold with a reason.
 * `candidates` are the filer's 120/130 index rows (cached or not); `parsed` maps docId
 * to parseStatementRows output (or { error }) for the cached ones.
 */
export function extractCompany(company, candidates, parsed) {
  const records = [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  const cand = new Map(candidates.map((m) => [m.docID, m]));
  for (const s of company.sources ?? []) {
    if (s.docId && parsed.has(s.docId) && !cand.has(s.docId)) {
      cand.set(s.docId, {
        docID: s.docId, parentDocID: null, docTypeCode: null,
        periodEnd: s.asOf ?? null, submitDateTime: s.publishedAt ?? null,
      });
    }
  }
  // The document of record per original filing: its latest correction, else itself.
  const groups = new Map();
  for (const meta of cand.values()) {
    const key = meta.parentDocID ?? meta.docID;
    groups.set(key, [...(groups.get(key) ?? []), meta]);
  }
  const recordDoc = new Set(
    [...groups.values()].map((metas) =>
      metas.reduce((a, b) => ((a.submitDateTime ?? "") >= (b.submitDateTime ?? "") ? a : b)).docID),
  );

  const periods = [];
  const holds = [];
  for (const rec of records) {
    const attempts = [];
    for (const meta of cand.values()) {
      if (!meta.periodEnd) continue;
      const column = meta.periodEnd === rec.periodEnd ? "Current"
        : monthsBetween(rec.periodEnd, meta.periodEnd) >= 9 &&
            monthsBetween(rec.periodEnd, meta.periodEnd) <= 15 ? "Prior1" : null;
      if (!column) continue;
      for (const [basis, suffix] of [["consolidated", ""], ["nonConsolidated", "_NonConsolidatedMember"]]) {
        if (rec.consolidated === true && basis !== "consolidated") continue;
        if (rec.consolidated === false && basis !== "nonConsolidated") continue;
        attempts.push({ meta, column, basis, suffix });
      }
    }
    attempts.sort((a, b) => (b.meta.submitDateTime ?? "").localeCompare(a.meta.submitDateTime ?? ""));
    attempts.sort((a, b) =>
      (a.column === "Current" ? 0 : 1) - (b.column === "Current" ? 0 : 1) ||
      (recordDoc.has(a.meta.docID) ? 0 : 1) - (recordDoc.has(b.meta.docID) ? 0 : 1) ||
      (a.basis === "consolidated" ? 0 : 1) - (b.basis === "consolidated" ? 0 : 1));

    const passed = [];
    const failures = [];
    for (const { meta, column, basis, suffix } of attempts) {
      const doc = parsed.get(meta.docID);
      if (!doc || doc.error) {
        failures.push({ docId: meta.docID, reason: doc?.error ?? "not-parsed" });
        continue;
      }
      const dur = doc.contexts[`${column}YearDuration${suffix}`] ?? {};
      const inst = doc.contexts[`${column}YearInstant${suffix}`] ?? {};
      if (!Object.keys(dur).length && !Object.keys(inst).length) {
        failures.push({ docId: meta.docID, reason: `no-${basis}-contexts` });
        continue;
      }
      const { status, checked, mismatches } = evaluateOverlap(rec, dur, inst);
      const items = itemsFrom(dur, inst, { consolidated: basis === "consolidated" });
      if ((status === "pass" || status === "pass-rounding") && items.length) {
        passed.push({ meta, column, basis, status, checked, items, doc, sourceKind: "statement" });
      } else if (status === "pass" || status === "pass-rounding") {
        // US-GAAP consolidated statements are untagged: the summary elements in the same
        // context pass the overlap gate but no statement item exists. Not an acceptance.
        failures.push({ docId: meta.docID, column, basis, reason: "no-statement-items", checked });
      } else {
        failures.push({ docId: meta.docID, column, basis, reason: status, mismatches, checked });
      }
    }
    if (!passed.length) {
      const fb = summaryFallback(rec, [...cand.values()], parsed, recordDoc);
      if (fb) passed.push(fb);
    }
    if (!passed.length) {
      const reason = !attempts.length ? "no-candidate-filing"
        : failures.length && failures.every((f) => f.reason === "zip-missing" || f.reason === "not-parsed")
          ? "filing-not-cached"
        : failures.some((f) => f.reason === "no-statement-items") ? "no-statement-items"
        : failures.some((f) => f.reason === "fail") ? "overlap-mismatch"
        : failures.some((f) => f.reason === "insufficient") ? "insufficient-overlap"
        : failures[0]?.reason ?? "unknown";
      holds.push({
        periodEnd: rec.periodEnd, fiscalYear: rec.fiscalYear,
        accountingStandard: rec.accountingStandard, reason, failures: failures.slice(0, 6),
      });
      continue;
    }
    const chosen = passed[0];
    // 鎖状照合: another passing column disagreeing on a shared item holds the period.
    const chosenMap = new Map(chosen.items.map((it) => [`${it.role}|${it.element}`, it.amount]));
    const chain = [];
    for (const other of passed.slice(1)) {
      if (other.basis !== chosen.basis) continue;
      for (const it of other.items) {
        const key = `${it.role}|${it.element}`;
        if (chosenMap.has(key) && chosenMap.get(key) !== it.amount &&
            !isRounding(chosenMap.get(key), it.amount)) {
          chain.push({ docId: other.meta.docID, role: it.role, element: it.element,
            chosen: chosenMap.get(key), other: it.amount });
        }
      }
    }
    if (chain.length) {
      holds.push({
        periodEnd: rec.periodEnd, fiscalYear: rec.fiscalYear,
        accountingStandard: rec.accountingStandard, reason: "chain-mismatch",
        chain: chain.slice(0, 6), chosenDocId: chosen.meta.docID,
      });
      continue;
    }
    periods.push({
      fiscalYear: rec.fiscalYear, periodEnd: rec.periodEnd,
      accountingStandard: rec.accountingStandard,
      consolidated: chosen.basis === "consolidated",
      basisSource: rec.consolidated === undefined ? "overlap-identity" : "registered",
      docId: chosen.meta.docID, docTypeCode: chosen.meta.docTypeCode ?? null,
      submittedAt: (chosen.meta.submitDateTime ?? "").slice(0, 10) || null,
      column: chosen.column, sourceKind: chosen.sourceKind,
      overlap: chosen.status, overlapFields: chosen.checked,
      industryCodeDEI: chosen.doc.dei
        .IndustryCodeWhenConsolidatedFinancialStatementsArePreparedInAccordanceWithIndustrySpecificRegulationsDEI ?? null,
      items: chosen.items,
    });
  }
  return {
    id: company.id, code: company.code, edinetCode: company.edinetCode ?? null,
    name: company.name, industries: (company.industries ?? []).map((i) => i.industryId),
    registeredPeriods: records.length, periods, holds,
  };
}

/* ---------- cache reading (CLI only; the functions above are pure) ---------- */

function readZipRows(zipPath) {
  if (!existsSync(zipPath)) return { error: "zip-missing" };
  if (readFileSync(zipPath).subarray(0, 2).toString("latin1") !== "PK") return { error: "not-zip" };
  let listing;
  try {
    listing = execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" }).split("\n").filter(Boolean);
  } catch {
    return { error: "bad-zip" };
  }
  const files = listing.filter((f) => /XBRL_TO_CSV\/jpcrp\d+-asr-\d+_[^/]*\.csv$/.test(f));
  if (!files.length) return { error: "no-csv" };
  const rows = [];
  for (const file of files) {
    const text = execFileSync("unzip", ["-p", zipPath, file], { maxBuffer: 512 * 1024 * 1024 })
      .toString("utf16le").replace(/^﻿/, "");
    const lines = text.split(/\r?\n/).filter(Boolean);
    if (!lines.length) continue;
    const header = lines[0].split("\t").map((h) => h.trim().replace(/^"|"$/g, ""));
    for (const line of lines.slice(1)) {
      const cells = line.split("\t").map((c) => c.replace(/^"|"$/g, ""));
      const row = {};
      header.forEach((h, i) => { row[h] = cells[i] ?? ""; });
      rows.push(row);
    }
  }
  return parseStatementRows(rows);
}

function main(argv) {
  const arg = (name, fallback) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : fallback;
  };
  const out = arg("--out", null);
  if (!out) throw new Error("--out <dir> is required (this extractor never writes src/data)");
  const cacheDir = arg("--cache", join(homedir(), "workspace/jce-test/.cache/documents"));
  const indexDir = arg("--index", join(homedir(), "workspace/jce-test/.cache/index"));
  const companiesDir = arg("--companies", "src/data/companies");
  const sample = Number(arg("--sample", "0"));

  let companies = readdirSync(companiesDir).filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(join(companiesDir, f), "utf8")))
    .filter((c) => c.code && c.financials?.length);
  if (sample > 0) {
    const sorted = [...companies].sort((a, b) => String(a.code).localeCompare(String(b.code)));
    companies = Array.from({ length: Math.min(sample, sorted.length) },
      (_, i) => sorted[Math.floor((i * sorted.length) / sample)]);
  }

  const index = new Map();
  for (const f of readdirSync(indexDir).filter((x) => /^\d{4}-\d{2}-\d{2}\.json$/.test(x)).sort()) {
    let day;
    try { day = JSON.parse(readFileSync(join(indexDir, f), "utf8")); } catch { continue; }
    for (const r of day.results ?? []) {
      if (r.docTypeCode !== "120" && r.docTypeCode !== "130") continue;
      if (r.withdrawalStatus && r.withdrawalStatus !== "0") continue;
      index.set(r.docID, {
        docID: r.docID, parentDocID: r.parentDocID ?? null, docTypeCode: r.docTypeCode,
        secCode: r.secCode ?? null, edinetCode: r.edinetCode ?? null,
        periodEnd: r.periodEnd ?? null, submitDateTime: r.submitDateTime ?? null,
      });
    }
  }
  for (const meta of index.values()) {
    // 訂正有報 rows often carry no periodEnd; inherit the parent filing's.
    if (!meta.periodEnd && meta.parentDocID && index.has(meta.parentDocID)) {
      meta.periodEnd = index.get(meta.parentDocID).periodEnd;
    }
  }
  const byEdinet = new Map();
  const bySec = new Map();
  for (const meta of index.values()) {
    if (meta.edinetCode) byEdinet.set(meta.edinetCode, [...(byEdinet.get(meta.edinetCode) ?? []), meta]);
    if (meta.secCode) bySec.set(meta.secCode, [...(bySec.get(meta.secCode) ?? []), meta]);
  }

  const jobs = [];
  const needed = new Set();
  for (const company of companies) {
    const metas = byEdinet.get(company.edinetCode) ?? bySec.get(`${company.code}0`) ?? [];
    const ends = company.financials.map((r) => r.periodEnd);
    const relevant = metas.filter((m) => m.periodEnd &&
      ends.some((e) => monthsBetween(e, m.periodEnd) >= -3 && monthsBetween(e, m.periodEnd) <= 51));
    for (const m of relevant) {
      if (existsSync(join(cacheDir, `${m.docID}-5.zip`))) needed.add(m.docID);
    }
    for (const s of company.sources ?? []) {
      if (s.docId && existsSync(join(cacheDir, `${s.docId}-5.zip`))) needed.add(s.docId);
    }
    jobs.push({ company, relevant });
  }
  console.log(`companies=${companies.length} docs-to-parse=${needed.size}`);
  const parsed = new Map();
  for (const docId of [...needed].sort()) {
    // Re-serialized so the kept labels no longer reference the whole CSV text they were sliced
    // from (V8 sliced strings); without this a full run does not fit in memory.
    parsed.set(docId, JSON.parse(JSON.stringify(readZipRows(join(cacheDir, `${docId}-5.zip`)))));
  }
  const results = jobs.map(({ company, relevant }) => extractCompany(company, relevant, parsed));

  mkdirSync(join(out, "companies"), { recursive: true });
  for (const r of results) {
    writeFileSync(join(out, "companies", `${r.id}.json`), `${JSON.stringify(r, null, 1)}\n`);
  }
  const holdReasons = {};
  for (const r of results) for (const h of r.holds) holdReasons[h.reason] = (holdReasons[h.reason] ?? 0) + 1;
  const coverage = {};
  for (const role of Object.keys(ROLE_ELEMENTS)) {
    coverage[role] = {
      companies: results.filter((r) => r.periods.some((p) => p.items.some((it) => it.role === role))).length,
      periods: results.reduce((n, r) => n + r.periods.filter((p) => p.items.some((it) => it.role === role)).length, 0),
    };
  }
  const summary = {
    generatedAt: new Date().toISOString().slice(0, 10),
    companies: results.length,
    registeredPeriods: results.reduce((n, r) => n + r.registeredPeriods, 0),
    acceptedPeriods: results.reduce((n, r) => n + r.periods.length, 0),
    holdPeriods: results.reduce((n, r) => n + r.holds.length, 0),
    holdReasons, coverage,
  };
  writeFileSync(join(out, "summary.json"), `${JSON.stringify(summary, null, 1)}\n`);
  writeFileSync(join(out, "holds.json"), `${JSON.stringify(
    results.flatMap((r) => r.holds.map((h) => ({ id: r.id, code: r.code, ...h }))), null, 1)}\n`);
  console.log(JSON.stringify(summary, null, 1));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
