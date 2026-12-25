import type { Source, Sourced } from "./source";
import type { ContentStatus } from "./revision";

/**
 * Industry ids are a closed set so that a typo cannot silently create a new,
 * empty industry page. Extending the taxonomy is a deliberate edit here.
 *
 * `entertainment` is the one addition to the spec's initial list: games,
 * music and film have no home in it, and filing Nintendo under `media` would
 * be a misclassification rather than a simplification.
 */
export const INDUSTRY_IDS = [
  "automotive",
  "semiconductors",
  "electronics",
  "it",
  "finance",
  "trading",
  "food",
  "retail",
  "real-estate",
  "construction",
  "chemicals",
  "pharmaceuticals",
  "transportation",
  "energy",
  "telecommunications",
  "media",
  "entertainment",
  // Added 2026-10-02, each for a company the pipeline could not place and had to approximate:
  // 機械 (a-one-seimitsu, filed under electronics) and 人材サービス (tryt, filed under it).
  // Candidates seen only once or only as a minor segment (環境, 宿泊, 理美容, 印刷, 楽器, 外食)
  // are deliberately NOT here yet — see pipeline/analysis/taxonomy/report.md.
  "machinery",
  "human-resources",
  // Added 2026-10-15 by the operator's decision, for a-tie (永代供養墓の募集代行・寺院コンサルティング);
  // the 有報 itself names its market 墓地・葬儀・仏壇のライフエンディング市場, which no earlier id described.
  "funeral-memorial",
] as const;

export type IndustryId = (typeof INDUSTRY_IDS)[number];

export type IndustryReference = {
  industryId: IndustryId;
  /** The industry the company is primarily understood through. Exactly one per company. */
  primary?: boolean;
};

/**
 * One node of the company-specific business structure.
 *
 * The recursive `children` is the point: Toyota's structure and Mitsubishi
 * Corporation's structure are different shapes, and the type must not force
 * them into the same one.
 */
export type Business = Sourced & {
  /** kebab-case, unique within the company. */
  id: string;
  name: string;
  /** Short label for diagram nodes, where `name` would wrap badly. */
  shortName?: string;
  description: string;
  products?: string[];
  customers?: string[];
  children?: Business[];
};

export type BusinessModelStepKind =
  | "company"
  | "offering"
  | "customer"
  | "revenue"
  | "profit";

export type BusinessModelStep = {
  kind: BusinessModelStepKind;
  title: string;
  description: string;
};

/**
 * Where the company buys what it makes and sells — the procurement side of the value chain (JCE-038).
 *
 * `name` is a general noun the filing itself uses (「部品メーカー」「原材料の仕入先」), never a category inferred
 * from the industry: a filing that does not describe its procurement gets no suppliers, and the diagram then
 * starts at the company. `businessIds` names the top-level businesses the filing ties the supply to; without it
 * the supply is drawn into the company as a whole, because saying which segment it feeds would be a guess.
 */
export type Supplier = {
  name: string;
  description: string;
  businessIds?: string[];
};

export type BusinessModel = Sourced & {
  description: string;
  products: string[];
  customers: string[];
  revenueSources: string[];
  flow: BusinessModelStep[];
  suppliers?: Supplier[];
};

/**
 * One year's revenue by top-level business, as the segment note prints it (外部顧客への売上高), in yen (JCE-038).
 *
 * The amounts are the filing's; the share of each business is computed from them on the page, never stored,
 * so a share can never disagree with the amounts it came from.
 */
export type SegmentRevenue = Sourced & {
  fiscalYear: string;
  periodEnd: string;
  /** The XBRL item the amounts are tagged with (「外部顧客への売上高」「外部顧客への売上収益」), which measures the revenue line. */
  label: string;
  items: { businessId: string; amount: number }[];
  /**
   * The prior year's column of the same filing's segment note (JCE-097): the same note prints both years, so
   * the prior amounts carry this block's sources and label, and a change taken between them is a change as
   * filed in one document. Present only when the whole prior column could be transcribed and matched to the
   * businesses — never a partial set. Read by the analysis layer (A3) only; the page's table stays the
   * newest year alone.
   */
  previous?: {
    fiscalYear: string;
    periodEnd: string;
    items: { businessId: string; amount: number }[];
  };
  /**
   * The same note's segment profit and each segment's own sales (inter-segment sales included), for the same year
   * (JCE-110 第3段階). `label` is the measure the filer reports segments on (営業利益, 経常利益, …). Present only
   * when every business of `items` has both — never a partial set. Read by the analysis layer for the segment margin.
   */
  profit?: {
    label: string;
    items: { businessId: string; profit: number; sales: number }[];
  };
  /**
   * The same note's capex by segment (JCE-110, Q3) — the J-GAAP 有形固定資産及び無形固定資産の増加額, the IFRS 非流動資産の
   * 増加額 or 設備投資等の概要's table, named in `label`. Every business of `items`, or none.
   */
  capex?: {
    label: string;
    items: { businessId: string; amount: number }[];
  };
};

/**
 * The totals of 借入金等明細表 and 社債明細表 at the start and the end of one year (JCE-407). Present only when both were
 * read — 0 where the filing states 「該当事項はありません」 — so an unread loan is never taken for no loan. リース債務 and the
 * other rows of the schedule are inside 借入金等.
 */
export type InterestBearingDebt = Sourced & {
  fiscalYear: string;
  periodEnd: string;
  borrowings: { opening: number; closing: number };
  bonds: { opening: number; closing: number };
};

/**
 * The group's R&D expense for one filing year, as printed (JCE-110, Q3): the 研究開発活動 section's total, or the
 * IFRS note's 当期に費用認識した研究開発費, or 研究開発費 within 販売費及び一般管理費 — `label` says which.
 */
export type ResearchAndDevelopment = Sourced & {
  fiscalYear: string;
  periodEnd: string;
  label: string;
  amount: number;
};

/**
 * One year's revenue by region, as 【関連情報】（地域ごとの情報） prints it, in yen (JCE-038).
 * `domestic` marks the 日本 row; the overseas share is every other row over the total, computed on the page.
 */
/**
 * Why a filing prints no regional revenue, in its own terms (JCE-351): sales at home are over 90% / nearly all of the
 * total, there are none abroad, or the figures are in another note. An entry with neither this nor `regionalRevenue`
 * is a gap of this site, not of the filing.
 */
export type RegionalRevenueAbsence = Sourced & {
  fiscalYear: string;
  periodEnd: string;
  reason: "mostly-home" | "home-only" | "other-note";
};

export type RegionalRevenue = Sourced & {
  fiscalYear: string;
  periodEnd: string;
  label: string;
  items: { region: string; domestic: boolean; amount: number }[];
};

/**
 * 【従業員の状況】（提出会社の状況） as printed (JCE-038). The filing prints these for the filing company alone, not
 * the group — for a holding company that is the head office's few staff — so the page always says 提出会社.
 * Tenure is kept as the filing writes it: 「15.3年」 is years 15.3, 「15年3ヶ月」 is years 15 and months 3.
 */
export type Workforce = Sourced & {
  fiscalYear: string;
  asOf: string;
  employees: number | null;
  averageAnnualSalary: number | null;
  averageTenureYears: number | null;
  averageTenureMonths: number | null;
  /**
   * JCE-261: 平均年齢 and the 人的資本開示 ratios 【従業員の状況】 prints for the 提出会社
   * (管理職に占める女性労働者の割合・男性労働者の育児休業取得率・労働者の男女の賃金の差異（全労働者）),
   * as printed fractions (0.039 = 3.9%). Optional because entries registered before JCE-261
   * carry them in src/data/human-capital.json instead, merged by the repository while the
   * fiscal years agree; a filing that does not print an item leaves it null and the page
   * leaves the item out. 有給休暇取得率 has no XBRL element and is not registered.
   */
  averageAgeYears?: number | null;
  averageAgeMonths?: number | null;
  femaleManagerRatio?: number | null;
  maleChildcareLeaveRatio?: number | null;
  /** Which statutory basis the 男性育児休業取得率 was computed on — it differs by company. */
  maleChildcareLeaveMethod?: "childcare-leave" | "childcare-leave-etc" | "womens-act" | null;
  genderWageGapRatio?: number | null;
};

/** One company's JCE-261 block in src/data/human-capital.json, read from the filing its workforce cites. */
export type HumanCapitalEntry = {
  fiscalYear: string;
  asOf: string;
  docId: string;
  averageAgeYears: number | null;
  averageAgeMonths: number | null;
  femaleManagerRatio: number | null;
  maleChildcareLeaveRatio: number | null;
  maleChildcareLeaveMethod: "childcare-leave" | "childcare-leave-etc" | "womens-act" | null;
  genderWageGapRatio: number | null;
};

export type HumanCapitalData = {
  source: string;
  generatedAt: string;
  companies: Record<string, HumanCapitalEntry>;
};

/** JCE-066: 1株当たり配当額 and 発行済株式総数 of the 提出会社, as 主要な経営指標等の推移 prints them. */
export type ShareFacts = Sourced & {
  fiscalYear: string;
  asOf: string;
  dividendPerShare: number | null;
  issuedShares: number | null;
};

export type AccountingStandard = "ifrs" | "jgaap" | "usgaap";

/**
 * One interim period (JCE-045): the first half of a fiscal year as the 半期報告書 prints it in its own
 * 主要な経営指標等の推移 — the cumulative figures from the year's start to the half's end. Kept apart from
 * `financials`, which stays the five full years; a half is never mixed into that series. The 半期報告書 prints
 * the same half of the previous year beside it, so the previous half is stored too, cited to the same filing.
 * 総資産・純資産 are not stored: a balance at mid-year is a different kind of figure from a flow over a half.
 */
export type InterimRecord = Sourced & {
  /** The fiscal year the half belongs to, as the filing labels it, e.g. "2026年3月期". */
  fiscalYear: string;
  /** Which part of the year. Only the first half exists on EDINET since 2024; quarters would come from 決算短信. */
  period: "H1";
  /** YYYY-MM-DD, the half's start and end. */
  periodStart: string;
  periodEnd: string;
  revenue: number | null;
  revenueLabel: string;
  profit: number | null;
  profitLabel: string | null;
  netIncome: number | null;
  netIncomeLabel: string;
  currency: "JPY";
  accountingStandard: AccountingStandard;
  note?: string;
};

/**
 * A first or third quarter, cumulative from the start of the fiscal year (JCE-049).
 *
 * Since 2024 Q1 and Q3 exist only in 決算短信, which EDINET does not hold. These come from EDINET DB's structured
 * copy of the company's 決算短信 — the one source here that is not EDINET or Wikipedia, by the operator's decision —
 * and are shown with its attribution. EDINET DB prints 百万円, so amounts are exact to the million (below that is
 * cut, not rounded). The first half (Q2) is never taken from here: it is read from the 半期報告書 (`interimFinancials`).
 */
export type QuarterlyRecord = Sourced & {
  /** YYYY-MM-DD, the end of the fiscal year the quarter belongs to. */
  fiscalYearEnd: string;
  /** e.g. "2027年3月期". */
  fiscalYear: string;
  quarter: 1 | 3;
  /** In yen: EDINET DB's 百万円 × 1,000,000. */
  revenue: number | null;
  operatingIncome: number | null;
  /** 親会社株主（所有者）に帰属する純利益. */
  netIncome: number | null;
  accountingStandard: AccountingStandard;
  consolidated: boolean;
  /** YYYY-MM-DD, when the 決算短信 was published. */
  disclosedAt: string;
};

/**
 * One consolidated fiscal year.
 *
 * Deviations from the spec's `revenue?: number`, each deliberate:
 *
 * - `number | null`, not optional. A missing key and "we could not verify this"
 *   must not look the same; null is an explicit, reviewed absence.
 * - `revenueLabel` / `netIncomeLabel`. Toyota reports 営業収益, IFRS filers
 *   report 売上収益 or 収益, J-GAAP filers 売上高. Relabelling all of them as
 *   "売上高" would put words in a filing's mouth.
 * - `accountingStandard`. A five-year series can cross a change of standard;
 *   the chart has to be able to say so rather than draw a smooth line across it.
 * - Amounts are whole yen. Filings state 百万円; conversion happens once, at
 *   data-entry time, and is recorded in the research log.
 */
export type FinancialRecord = Sourced & {
  /** Display label as the company uses it, e.g. "2026年3月期". */
  fiscalYear: string;
  /** YYYY-MM-DD, the last day of the fiscal year. Used for ordering. */
  periodEnd: string;
  revenue: number | null;
  revenueLabel: string;
  /**
   * The profit line the filing prints between revenue and net income in its own
   * 主要な経営指標等の推移 — 経常利益 under J-GAAP, 税引前利益 under IFRS and
   * US GAAP. Deliberately NOT 営業利益: almost no filer puts operating profit in
   * that five-year table, so a 営業利益 column could be filled for two years at
   * most, and not at all for banks, 総合商社 or US GAAP filers. `profitLabel`
   * carries the filer's own wording, which is what tells a reader which line
   * this is. Both are null when the filing prints no such row.
   */
  profit: number | null;
  profitLabel: string | null;
  netIncome: number | null;
  netIncomeLabel: string;
  /** 総資産, as the filing's five-year table prints it. */
  totalAssets: number | null;
  totalAssetsLabel: string | null;
  /**
   * 純資産. The filing's total (純資産額 / 資本合計, including non-controlling
   * interests) where it tags one; some IFRS and US GAAP filers tag only
   * 親会社の所有者に帰属する持分 / 株主資本, and then the label says so — the same
   * parent-versus-total distinction that matters for net income.
   */
  netAssets: number | null;
  netAssetsLabel: string | null;
  /** 従業員数 at the fiscal year end, as the filing's five-year table prints it. */
  employees: number | null;
  currency: "JPY";
  accountingStandard: AccountingStandard;
  /**
   * 連結 (true, the default when absent) or 個別/提出会社 (false). The five-year
   * table is consolidated; a year older than it (JCE-283) may only have been
   * printed as 個別, and then the record says so rather than mixing perimeters
   * silently. Differences across a change of this flag are not computed.
   */
  consolidated?: boolean;
  /**
   * What the revenue figure covers, when that differs across the series.
   * Sony's latest 有報 shows revenue WITH the financial business for two years
   * and WITHOUT it (discontinued after the spin-off) for three. Same standard,
   * same label — and still not comparable. The chart breaks where this value
   * changes, exactly as it does for an accounting-standard change.
   * Omit on every record when the scope is consistent.
   */
  revenueBasis?: string;
  /**
   * What the net-income figure covers, when revenueBasis is set. Sony's net
   * income INCLUDES the discontinued financial business in every year while
   * its revenue excludes it from 2024年3月期 — so for those years the two
   * columns cannot be read as a margin, and the page must say so. Set on all
   * years whenever revenueBasis is set.
   */
  netIncomeBasis?: string;
  /**
   * A one-sentence explanation a reader needs to read this year correctly
   * (e.g. a loss caused by an accounting reclassification rather than by the
   * business). Shown under the chart. It is a claim, so it is covered by this
   * record's `sourceIds`.
   */
  note?: string;
  /**
   * JCE-322: more rows of the same 主要な経営指標等の推移, as printed, cited by this record's `sourceIds`.
   * Cash flows and 現金及び現金同等物の期末残高 in whole yen; the 提出会社's 1株当たり配当額 in yen, decimals as
   * printed (the same row `shareFacts` carries for the latest year, JCE-066). Absent when the filing prints
   * none or the row was not confirmed by an overlapping filing; on a period registered before JCE-322, also when the
   * filing that period already cites was not read (the value is that filing's, so `sourceIds` is unchanged).
   * Never computed. Not displayed yet.
   * EPS・BPS・配当性向 are deliberately not here: invariant 4 (review P3-7) keeps them out of company data.
   */
  operatingCashFlow?: number | null;
  investingCashFlow?: number | null;
  financingCashFlow?: number | null;
  cashAndEquivalentsEnd?: number | null;
  dividendPerShare?: number | null;
};

/**
 * The structural role of one row of a full statement (JCE-092) — what the row IS in the statement's
 * own architecture, as opposed to what the filer calls it. Labels differ by company and standard;
 * roles are the closed set a lesson can ask about, so a question can name a stage or a section
 * without depending on one filer's wording. A role may repeat within one statement (the SG&A note's
 * items, the components of inventories, the categories of property, plant and equipment).
 */
export const STATEMENT_ROLES = [
  // The income statement, in the filing's own order.
  "revenue",
  "cost-of-sales",
  "gross-profit",
  "other-operating-revenue-item",
  "operating-gross-profit",
  "selling-general-and-administrative-expenses",
  "sga-item",
  "operating-income",
  "non-operating-income-item",
  "non-operating-income",
  "non-operating-expense-item",
  "non-operating-expense",
  "ordinary-income",
  "extraordinary-income-item",
  "extraordinary-income",
  "extraordinary-loss-item",
  "extraordinary-loss",
  "income-before-income-taxes",
  "income-taxes-item",
  "income-taxes",
  "continuing-profit",
  "discontinued-profit",
  "net-income",
  "non-controlling-interests",
  "net-income-attributable-to-parent",
  // The balance sheet: assets.
  "cash-and-deposits",
  "accounts-receivable",
  "inventories",
  "other-current-assets",
  "total-current-assets",
  "ppe-gross",
  "accumulated-depreciation",
  "ppe-net",
  "total-property-plant-and-equipment",
  "goodwill",
  "intangible-asset-item",
  "total-intangible-assets",
  "total-investments-and-other-assets",
  "total-non-current-assets",
  /** 繰延資産: the third part of J-GAAP 総資産, where a filer prints one (JCE-364). */
  "deferred-assets",
  "total-assets",
  // The balance sheet: liabilities.
  "accounts-payable",
  "short-term-borrowings",
  "current-portion-of-long-term-borrowings",
  "current-portion-of-bonds",
  "other-current-liabilities",
  "total-current-liabilities",
  "bonds",
  "long-term-borrowings",
  "other-non-current-liabilities",
  "total-non-current-liabilities",
  "total-liabilities",
  // The balance sheet: net assets.
  "share-capital",
  "capital-surplus",
  "retained-earnings",
  "treasury-shares",
  "total-shareholders-equity",
  "accumulated-other-comprehensive-income",
  "share-acquisition-rights",
  "total-net-assets",
  // The cash-flow statement (JCE-102): only the two rows the analysis layer's C2 module rests on —
  // the operating total, cross-checked against the same filing's 経営指標等 summary, and the
  // acquisition-of-fixed-assets outflow the filer itself prints in investing cash flow.
  "operating-cash-flow",
  "capital-expenditure",
  // JCE-110 (意味の層 第2段階): the operating section's depreciation line as the filer prints it, and the
  // investing total, cross-checked against the 経営指標等 summary like the operating total. Both optional.
  "depreciation",
  "investing-cash-flow",
] as const;

export type StatementRole = (typeof STATEMENT_ROLES)[number];

/** One row of a full statement, as the filing prints it (JCE-092). Amounts are whole yen, signed as filed. */
export type StatementLine = {
  role: StatementRole;
  /** The filer's own wording for the row. A note item's label drops the note's suffix (「、販売費及び一般管理費」). */
  label: string;
  amount: number;
};

/**
 * One consolidated fiscal year's two statements in full (JCE-092): the income statement and the
 * balance sheet as ordered rows, read mechanically from the same 有価証券報告書 the entry's
 * `financials` rest on, and cross-checked against them before being kept (the overlapping lines —
 * revenue, the middle profit line, net income, total assets, net assets — must agree exactly).
 *
 * This exists for the learning layer's Phase B exercises, which practise reading the stages and
 * sections the five-year summary omits. It is deliberately NOT a second summary: the rows are the
 * statement itself, in the filing's order, with nothing computed and nothing carried forward.
 * Only the rows the exercises read are kept; a row the filing prints that no exercise uses (an
 * allowance, a lease obligation) is not transcribed, and a row that could not be cross-checked is
 * left out rather than estimated (invariant 1).
 */
export type FinancialStatements = Sourced & {
  /** Display label as the company uses it, e.g. "2026年3月期" — the same label as the matching `financials` record. */
  fiscalYear: string;
  /** YYYY-MM-DD, the last day of the fiscal year. Matches the `financials` record of the same year. */
  periodEnd: string;
  accountingStandard: AccountingStandard;
  /**
   * The EDINET document these rows were actually read from (JCE-098: the statements layer's asFiledIn).
   * Both years of a block are read from one filing — the newer year's own column and its prior-year
   * column — so a change computed inside the block is a change as filed in that one document, even
   * where the older year's own `financials` record cites the filing of its own year. Optional:
   * blocks registered before JCE-098 carry it only where the reading document is still identifiable
   * from the entry's sources (the backfill's rule); a block without it is read the same, it just
   * cannot prove the one-filing property.
   */
  docId?: string;
  /** False where these are the filer's own 単体 statements, because it prepares no consolidated ones (JCE-364). Absent = consolidated. */
  consolidated?: false;
  incomeStatement: StatementLine[];
  balanceSheet: StatementLine[];
  /**
   * The cash-flow rows the analysis layer's C2 module rests on (JCE-102), read from the same filing
   * as the two statements above: the operating-cash-flow total (kept only where it agrees exactly
   * with the same filing's 経営指標等 summary of the same figure) and the filer's own
   * acquisition-of-fixed-assets outflow in investing cash flow. Optional: a year whose rows could
   * not be read or cross-checked carries no cash-flow rows rather than an estimated one.
   */
  cashFlowStatement?: StatementLine[];
};

/**
 * What the company itself says (in its 有価証券報告書 — 経営方針、経営環境及び対処すべき課題等 — or its own materials), as of
 * a stated date. A disclosure, not an assessment.
 */
export type DisclosedStatement = Sourced & {
  text: string;
  /** YYYY-MM-DD. The date the company's statement is made as of (for a 有報, its filing date). */
  asOf: string;
};

/**
 * An inference made by this encyclopedia, kept apart from what the company says. `basis` names the facts it rests on,
 * so a reader can check the reasoning, and the page labels it as analysis.
 */
export type AnalysisStatement = Sourced & {
  text: string;
  basis: string;
  /** YYYY-MM-DD. The point in time the analysis describes. */
  asOf: string;
};

export type Perspective = {
  disclosed?: DisclosedStatement;
  analysis?: AnalysisStatement;
};

/** Growth strategy, competitive advantage and position in the industry — each as disclosed, and optionally analysed. */
export type Perspectives = {
  strategy?: Perspective;
  competitiveAdvantage?: Perspective;
  industryPosition?: Perspective;
};

export type HistoryEvent = Sourced & {
  year: number;
  title: string;
  description: string;
  /** Why this turning point explains what the company is today. The "意味" column. */
  significance: string;
};

export const RELATIONSHIP_KINDS = [
  "same-industry",
  "competitor",
  "supplier",
  "customer",
  "technology",
  "same-business-model",
  /**
   * A transaction the filing documents without saying who sells to whom.
   *
   * 政策保有株式 tables routinely print a purpose like 「主に制御事業における取引等の
   * 効果」 and stop there. Forcing that into supplier or customer invents the
   * direction; calling it same-industry is plainly false when the counterparty is
   * a railway operator or a chemical maker. Five researchers in one batch each
   * decided this separately, which is how a distinction like this drifts.
   */
  "business-partner",
  /*
   * Capital relationships, in the filing's own four categories (【関係会社の状況】). Read
   * them the same way as supplier / customer: the related company IS this company's
   * parent / subsidiary / affiliate / other affiliated company. They describe who owns
   * whom, not who trades with whom — a subsidiary that also buys from its parent is still
   * a `subsidiary`, with the trade said in `description`.
   *
   * `business-partner` is NOT a stand-in for any of these (it was used as one, which is
   * why they exist). A merger or share exchange is an event, so it belongs in `history`, not here.
   */
  "parent",
  "subsidiary",
  /** 関連会社 — in practice 持分法適用関連会社. */
  "affiliate",
  /** その他の関係会社 — owns a large share of this company without being its 親会社. */
  "other-affiliated-company",
  /** 大株主 — a business company in 【大株主の状況】 that is none of the four above (operator, 2026-10-31; JCE-035). */
  "major-shareholder",
] as const;

export type RelationshipKind = (typeof RELATIONSHIP_KINDS)[number];

export type RelatedCompany = Sourced & {
  companyId: string;
  relationship: RelationshipKind;
  /** One line explaining the relationship. A bare label says nothing to a beginner. */
  description: string;
};

/**
 * A company can be listed on more than one exchange (Toyota: Tokyo and Nagoya),
 * and each exchange names its own market segments, so `market` is the
 * exchange's own label rather than a Tokyo-shaped enum.
 */
export type Listing = {
  exchange: "tse" | "nse" | "fse" | "sse";
  /**
   * As the exchange names it, e.g. "プライム", "プレミア". Omitted when the filing
   * names the exchange but not the segment: 日立製作所 files 上場金融商品取引所名 as
   * 「東京、名古屋」 and nothing more. The page then shows the exchange alone, which
   * is what the source supports. Copying the segment from another company entry
   * would be fabrication.
   */
  market?: string;
};

export type Company = {
  /** Stable kebab-case slug. Also the route segment and the data file name. */
  id: string;
  /** 証券コード. A string: codes are identifiers, and newer codes contain letters. */
  code: string;
  /**
   * EDINETコード (JCE-093). The filer's identity in EDINET: unlike the securities code and the
   * company name it does not change when either of those does, so it is the key the data
   * pipeline joins filings on. Present only where the official EDINET code list
   * (金融庁) matched this entry's securities code; never filled in by inference.
   */
  edinetCode?: string;
  /**
   * 法人番号 (JCE-093). The 13-digit corporate number from the same EDINET code list row as
   * `edinetCode`, tying the filer to the national corporate register across code changes.
   * Absent where the list carries no number for the matched filer.
   */
  corporateNumber?: string;
  /** Display name, e.g. "トヨタ自動車". */
  name: string;
  /** 商号 as registered, e.g. "トヨタ自動車株式会社". */
  officialName: string;
  /** What the cover prints after the name in the same cell, verbatim (JCE-350). */
  officialNameNote?: string;
  nameEn?: string;
  nameEnNote?: string;
  /** The large Latin wordmark in the hero, e.g. "TOYOTA". */
  shortNameEn?: string;
  /**
   * One sentence. The 3-second answer to "what does this company do?".
   *
   * null only on a `figures-only` entry, where no one has written it yet. Not an
   * empty string: a missing explanation and an empty one must not look the same,
   * and null makes the compiler point at every place that shows it.
   */
  description: string | null;
  listings: Listing[];

  industries: IndustryReference[];
  businesses: Business[];
  businessModel?: BusinessModel;
  /** Strategy, competitive advantage, position in the industry. Optional: written only from what the filings support. */
  perspectives?: Perspectives;

  financials: FinancialRecord[];
  /** Full statements for the learning layer's Phase B exercises (JCE-092), oldest first. Present only where a filing's XBRL has been read and cross-checked. */
  financialStatements?: FinancialStatements[];
  /** The halves (JCE-045), oldest first. Absent until a 半期報告書 has been read for the company. */
  interimFinancials?: InterimRecord[];
  /** First and third quarters from 決算短信 via EDINET DB (JCE-049), oldest first. */
  quarterlyEarnings?: QuarterlyRecord[];
  segmentRevenue?: SegmentRevenue;
  regionalRevenue?: RegionalRevenue;
  regionalRevenueAbsence?: RegionalRevenueAbsence;
  researchAndDevelopment?: ResearchAndDevelopment;
  interestBearingDebt?: InterestBearingDebt;
  workforce?: Workforce;
  shareFacts?: ShareFacts;
  history: HistoryEvent[];

  relatedCompanies: RelatedCompany[];

  sources: Source[];

  status: ContentStatus;
  // Revisions live in src/data/revisions/, not here (see Revision).

  /** YYYY-MM-DD */
  updatedAt: string;
};
