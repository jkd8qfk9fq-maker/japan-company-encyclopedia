import type { AccountingStandard } from "@/types/company";

/**
 * Statement items (JCE-327 仮, registration preparation): the printed income-statement lines (売上原価・
 * 売上総利益・販管費・営業利益・営業外収益/費用・経常利益・特別利益/損失・税引前利益・法人税等, and the
 * 研究開発費 note), the printed components of interest-bearing debt, and the printed working-capital
 * components (receivables, inventories, payables, contract liabilities), and the printed balance-sheet
 * totals (現金及び預金・流動資産合計 … 純資産合計), and the printed cash-flow statement lines (減価償却費・有形/無形
 * 固定資産の取得・長期借入/返済・社債発行/償還・自己株式の取得・配当金の支払額), as the 有価証券報告書 prints them, extracted by
 * scripts/research/statement-items.mjs and converted by scripts/research/register-statement-items.mjs.
 *
 * Every value is the printed one, in whole yen with the filed sign. A component the filing does not
 * print is absent from `items` — absence is not zero, and no total is stored: 有利子負債合計・
 * 運転資本回転日数・CCC, if ever shown, are labelled 計算値 in the analysis layer, under a definition
 * decided there (whether lease obligations count, how the IFRS combined forms and the wider IFRS
 * receivables/payables scope are treated). The IFRS borrowing forms differ by filer (借入金 /
 * 社債及び借入金 / 有利子負債), so each printed form is its own role and a combined figure is never
 * read as loans alone. Banks and insurers print no operating income and no working-capital rows
 * (経常収益・借用金 format); that absence is the filing's own, not a gap to fill.
 *
 * Income-statement lines are the printed line or 合計 row only: 営業外収益・営業外費用・特別利益・特別損失・
 * 法人税等 appear only where the total row is printed (a breakdown is never summed into one), and no
 * 差引 (売上総利益 − 販管費 …) is ever derived. IFRS has no 経常利益, 営業外 or 特別損益 — absent by format;
 * its 金融収益・費用 and その他の収益・費用 are not mapped onto 営業外. A bank's or insurer's 経常利益
 * (経常収益 − 経常費用) is `ordinaryIncomeFinancial`, never `ordinaryIncome`. 研究開発費 is the note figure
 * (一般管理費及び当期製造費用に含まれる研究開発費 / IFRS 当期に費用認識した研究開発費): it is contained in
 * 販管費 and 製造原価, so it is never added to or subtracted from another role.
 *
 * Balance-sheet roles are the printed 合計 row (or single printed line) only — never a sum of a printed
 * breakdown, and never a total and its breakdown both. 総資産 is not a role (it is the registered
 * `financials.totalAssets` the gate checks). `cashAndDeposits` is the printed BS line 現金及び預金, never the
 * cash-flow statement's 現金及び現金同等物. `accumulatedOtherComprehensiveIncome` is the consolidated
 * その他の包括利益累計額合計 only: the 単体 評価・換算差額等合計 is another printed name and is not read.
 * Banks and insurers have no 流動/固定 split, so the four current / non-current roles are absent by format
 * (not a gap); their 現金預け金 / 現金及び預貯金 are other definitions and are not read as 現金及び預金.
 * IFRS lines of another definition are their own roles — `cashAndCashEquivalents` (現金及び現金同等物),
 * `equityAttributableToOwnersOfParent` (親会社の所有者に帰属する持分), `totalEquity` (資本合計) — and are
 * never read as 現金及び預金・株主資本合計・純資産合計. IFRS 無形資産 (goodwill printed apart) and その他の
 * 資本の構成要素 are not read; IFRS prints no 投資その他の資産合計 or 株主資本合計. The IFRS 流動資産・非流動
 * 資産・負債 totals and 有形固定資産 share the JGAAP roles, with `accountingStandard` saying which
 * definition a value follows.
 *
 * Cash-flow roles (CF 明細) are printed cash-flow statement lines, signed as filed: an outflow (取得・返済・
 * 償還・支払) stays negative as printed (△), never made absolute or flipped, and a sign that runs against the
 * line's direction is kept as the filing's own. No CF total (営業/投資/財務CF) is a role here and the lines
 * are not exhaustive, so they are never summed, netted (借入 − 返済, 発行 − 償還) or reconciled into a total
 * or a balance movement. `depreciationAndAmortization` is the operating section's printed 減価償却費 line only —
 * never the depreciation note, a segment note or the 製造原価明細 — and のれん償却額 / ソフトウエア償却費 printed
 * apart are not in it. `purchasesOfPropertyPlantAndEquipment` is 有形固定資産の取得による支出 only: the
 * combined 固定資産の取得 / 有形及び無形固定資産の取得 lines are not read. `dividendsPaid` is the printed
 * 配当金の支払額 (非支配株主への配当 is another line and is not read; it is never a per-share or 株主資本等変動
 * 計算書 figure). `purchasesOfTreasuryStock` is the 取得 outflow only (処分・売却 are not read). The IFRS lines
 * of another printed name are their own roles — `ifrsDepreciationAndAmortization` (減価償却費及び償却費) and
 * `ifrsPurchasesOfIntangibleAssets` (無形資産の取得による支出). IFRS lets a filer show dividends and interest
 * paid in any section; only the printed financing line is read, so an IFRS period without it is the filer's
 * presentation, not a gap. Banks print these lines with the general elements (same definition); their
 * 劣後特約付借入・社債 and 借用金 movements are other definitions and are not read.
 *
 * A period enters this layer only through the extractor's gate: the filing column agrees with the
 * registered `financials` record on every overlapping figure that can be checked (at least two,
 * including revenue or total assets; 百万円 rounding differences pass and are flagged), and two
 * passing columns that disagree hold the period out. Consolidated and non-consolidated are never
 * mixed; `consolidated` says which perimeter the column is.
 *
 * Not yet registered into src/data and no display reads this layer: the conversion output is written
 * outside src/data until the serial queue reaches this track and the extractor is re-run against the
 * then-current registered data (the gate's answer can change when the registered values change).
 * Connecting it to a page is a separate, previewed decision.
 */

/** The printed-component roles, in statement order. One role may hold several items (the components). */
export const STATEMENT_ITEM_ROLES = [
  // Income statement, PL order. Each is the printed line itself; nothing here is a difference or a sum.
  "costOfSales",
  "grossProfit",
  "sellingGeneralAndAdministrativeExpenses",
  "operatingIncome",
  "nonOperatingIncome",
  "nonOperatingExpenses",
  "ordinaryIncome",
  // Bank / insurance format 経常利益 (経常収益 − 経常費用): a different definition from ordinaryIncome.
  "ordinaryIncomeFinancial",
  "extraordinaryIncome",
  "extraordinaryLosses",
  "incomeBeforeIncomeTaxes",
  "incomeTaxes",
  // A note figure contained in 販管費 and 製造原価 — never combined with the lines above.
  "researchAndDevelopmentExpenses",
  // Interest-bearing debt, printed components only. The IFRS combined forms are separate roles.
  "shortTermBorrowings",
  "currentPortionOfLongTermBorrowings",
  "currentPortionOfBonds",
  "shortTermBonds",
  "commercialPaper",
  "bonds",
  "longTermBorrowings",
  "leaseObligationsCurrent",
  "leaseObligationsNoncurrent",
  "leaseObligationsTotal",
  "ifrsBorrowingsCurrent",
  "ifrsBorrowingsNoncurrent",
  "ifrsBondsAndBorrowingsCurrent",
  "ifrsBondsAndBorrowingsNoncurrent",
  "ifrsInterestBearingLiabilitiesCurrent",
  "ifrsInterestBearingLiabilitiesNoncurrent",
  "bankBorrowedMoney",
  // Working capital, printed components only (a total row and its breakdown can both be printed).
  "accountsReceivable",
  "inventories",
  "accountsPayable",
  "contractLiabilities",
  // Balance-sheet totals (BS 明細), printed 合計 rows only. 総資産 is the registered financials figure.
  "cashAndDeposits",
  "currentAssets",
  "propertyPlantAndEquipment",
  "intangibleAssets",
  "investmentsAndOtherAssets",
  "nonCurrentAssets",
  "currentLiabilities",
  "nonCurrentLiabilities",
  "totalLiabilities",
  "shareholdersEquity",
  // Consolidated その他の包括利益累計額合計 only (単体 評価・換算差額等合計 is not read).
  "accumulatedOtherComprehensiveIncome",
  "nonControllingInterests",
  "totalNetAssets",
  // IFRS lines of another definition, never read as 現金及び預金 / 株主資本合計 / 純資産合計.
  "cashAndCashEquivalents",
  "equityAttributableToOwnersOfParent",
  "totalEquity",
  // Cash-flow statement lines (CF 明細), signed as filed (outflows negative). No CF total; never summed or netted.
  // Operating section adjustment line only (not the note / segment / 製造原価明細 figure).
  "depreciationAndAmortization",
  // IFRS 減価償却費及び償却費: another printed name, kept apart.
  "ifrsDepreciationAndAmortization",
  "purchasesOfPropertyPlantAndEquipment",
  "purchasesOfIntangibleAssets",
  // IFRS 無形資産の取得による支出: another printed name, kept apart.
  "ifrsPurchasesOfIntangibleAssets",
  "proceedsFromLongTermBorrowings",
  "repaymentsOfLongTermBorrowings",
  "proceedsFromIssuanceOfBonds",
  "redemptionsOfBonds",
  "purchasesOfTreasuryStock",
  "dividendsPaid",
] as const;

export type StatementItemRole = (typeof STATEMENT_ITEM_ROLES)[number];

/** One printed row: its role, the filer's own label, the XBRL element it was read from, whole yen. */
export interface StatementItem {
  role: StatementItemRole;
  /**
   * The 項目名 as printed, e.g. 営業利益又は営業損失（△）, 受取手形及び売掛金. Null where the
   * filer's own extension element carries no 項目名 in the XBRL CSV — never invented; the element
   * id beside it is what identifies the row.
   */
  label: string | null;
  /** XBRL element id with its namespace prefix, e.g. jppfs_cor:OperatingIncome. */
  element: string;
  /** Whole yen, signed as filed. */
  amount: number;
}

/** The overlapping `financials` figures the extractor's gate checked this column against. */
export type StatementItemsOverlapField = "revenue" | "profit" | "netIncome" | "totalAssets" | "netAssets";

/** One accepted fiscal year of statement items, with where it was read. */
export interface StatementItemsPeriod {
  /** Display label as the filing uses it, e.g. "2026年3月期" — the matching `financials` record's label. */
  fiscalYear: string;
  /** YYYY-MM-DD, the last day of the fiscal year. */
  periodEnd: string;
  accountingStandard: AccountingStandard;
  /** 連結 (true) or 提出会社/単体 (false). Never mixed within a period. */
  consolidated: boolean;
  /**
   * How the 連結/単体 perimeter was established: the registered record does not state it, so it is
   * the perimeter whose column passed the overlap gate.
   */
  basisSource: "overlap-identity";
  /** The EDINET document the items were read from (the year's own filing or a later one's prior column). */
  docId: string;
  /** EDINET 書類種別コード: 120 有価証券報告書 / 130 訂正有価証券報告書. Absent when the dataset has none. */
  docTypeCode?: "120" | "130";
  /** YYYY-MM-DD, that document's 提出日. */
  submittedAt: string;
  /** Which column of that document: its own year, or a prior-year column (経営指標表 columns reach Prior4). */
  column: "Current" | "Prior1" | "Prior2" | "Prior3" | "Prior4";
  /**
   * "statement" for the financial-statement rows; "summary" where only the 経営指標等 table prints
   * the figure (operating income for filers whose statements are untagged or summary-only).
   */
  sourceKind: "statement" | "summary";
  /** The verified-filing source class, kept apart from 企業公表 / 公式サイト記載 layers. */
  sourceClass: "edinet-filing";
  /** Gate result: exact agreement, or agreement within 百万円 rounding (flagged, never hidden). */
  overlap: "pass" | "pass-rounding";
  /** The overlapping figures actually checked (at least two, including revenue or total assets). */
  overlapFields: StatementItemsOverlapField[];
  /** The printed components only. A missing component has no row; it is not zero. */
  items: StatementItem[];
}

export interface CompanyStatementItems {
  periods: StatementItemsPeriod[];
}

export interface StatementItemsData {
  source: string;
  /** YYYY-MM-DD the layer was converted from the extraction dataset. */
  generatedAt: string;
  companies: Record<string, CompanyStatementItems>;
}
