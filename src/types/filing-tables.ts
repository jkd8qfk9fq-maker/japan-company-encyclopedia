/**
 * Tables of the newest 有価証券報告書, as printed (JCE-342, JCE-369, JCE-370, JCE-377), written by scripts/pipeline/filing-tables.mjs
 * into src/data/filing-tables-<n>.json. A table the script could not read whole is absent, never partly filled.
 */
export interface FilingTables {
  /** The filing the tables were read from: one of the entry's own sources. */
  docId: string;
  periodEnd: string;
  /** 最高・最低株価 by fiscal year (YYYY-MM), the cells as printed: a split adds a second figure to the cell. */
  price?: { period: string; high: string; low: string }[];
  /** 主要な顧客: empty when the filing states that no customer reaches 10% of revenue. Amounts in yen. */
  customers?: { name: string; amount: number; segment?: string }[];
  /** 特定投資株式 held by the filing company. Null where the filing prints 「－」. Amounts in yen. */
  holdings?: FilingHolding[];
  /**
   * 受注実績 of the year (JCE-370), in yen; null where the filing prints 「－」. `segments` is empty when the rows do not
   * add up to the printed total by themselves, and `total` is null when the filing prints none: neither is computed.
   * Null when the report was read and speaks of no orders on hand; absent when it does and could not be read.
   * `work`: read from 建設業's 受注工事高・次期繰越工事高 (JCE-383), and whose they are — the filing company's alone
   * ("company", never set beside another company's backlog) or everything the report covers ("whole").
   */
  orders?: { work?: "company" | "whole"; segments: FilingOrders[]; total: Omit<FilingOrders, "name"> | null } | null;
  /**
   * 目標・計画 beside 実績, whole tables as the company prints them (JCE-377): `lead` is the text above, the first row the
   * heading. `omitted` counts the rows left out because 不変条件4 keeps their measure off this section.
   */
  plans?: { lead: string[]; rows: string[][]; omitted?: number }[];
  /**
   * 借入金等明細表 (JCE-388), in yen; null where the filing prints 「－」. 平均利率 and 返済期限 are the cells as printed.
   * `repayments`: due after 1–2, 2–3, 3–4 and 4–5 years; absent when the filing prints no such table or it was not read whole.
   */
  governance?: FilingGovernance;
  regionalAssets?: FilingRegionalAssets;
  /** 監査上の主要な検討事項 (JCE-415): the auditor's titles as printed; empty when the report says there is none to name. */
  auditMatters?: string[];
  /** 配当に関する事項 (JCE-417): the dividends whose 基準日 falls in the year. `total` in yen; `perShare` in yen as printed. */
  dividends?: { kind: string | null; record: string; effective: string; total: number; perShare: string }[];
  /** 配当性向 of the 提出会社, in % as printed (JCE-469), newest first; null where the filing prints 「－」. */
  payout?: { period: string; ratio: string | null }[];
  /** 発行済株式総数の推移 (JCE-418), oldest first. `reasons`: the kinds of change the row's own note names; absent when it names none known. */
  shareHistory?: { items: { when: string; change: number; total: number; reasons?: ShareChangeReason[] }[]; total: number };
  /** 決議による自己株式の取得 (JCE-420), by the date decided. `year` is what was bought in the fiscal year, `before` earlier under the same decision. */
  buybacks?: FilingBuyback[];
  /** 主要な設備の状況 (JCE-421): the sites with the largest book value, in yen, of the `count` the tables list. `company` is the group company that holds it. */
  facilities?: { items: { company: string | null; where: string; what: string | null; book: number; employees: number | null }[]; count: number };
  /** 銀行の自己資本比率 (JCE-422), in % as printed; tier1 and cet1 under 国際統一基準 only. */
  capitalRatio?: { scope: "連結" | "単体"; basis: "国内基準" | "国際統一基準"; periods: { date: string; ratio: string; tier1?: string; cet1?: string }[] };
  /** 資産の査定 (JCE-422), in yen: each bank by itself (単体). `bank` where the filing company holds banks and names them. */
  loanClasses?: { bank?: string; periods: { date: string; bankrupt: number; doubtful: number; special: number; normal: number }[] }[];
  /** 設備の新設計画 (JCE-415), in yen; null where the filing prints 「－」 or 「未定」. `where`, `start` and `end` as printed. */
  facilityPlans?: FilingFacilityPlan[];
  borrowings?: { items: FilingBorrowing[]; total: { opening: number | null; closing: number | null }; repayments?: { name: string; amounts: (number | null)[] }[] };
}

/**
 * 有形固定資産の所在地 (JCE-414): the printed regions and their amounts in yen, or what the filing says instead of a table —
 * over 90% stands in Japan and the breakdown is left out, or none stands abroad.
 */
export type FilingRegionalAssets =
  | { state: "listed"; items: { name: string; amount: number }[]; total: number }
  | { state: "mostly-japan" }
  | { state: "none-abroad" };

/** Shares and yen, as printed. */
export type SharesAndYen = { shares: number; yen: number };
export interface FilingBuyback {
  by: "board" | "meeting";
  decided: string;
  from: string;
  to: string;
  limit: SharesAndYen;
  before: SharesAndYen;
  year: SharesAndYen;
}

/**
 * 大量保有報告書 (JCE-423): the newest report of each filer, newest first. Shares in %, as in the report; `previous` is
 * the one its last report gave. `holders`: the filer and those holding jointly, at most five, `more` the rest.
 */
export interface LargeHoldings {
  reports: { docId: string; submitted: string; asOf: string; ratio: string; previous?: string; holders: { name: string; ratio: string }[]; more?: number; corrects?: string }[];
  /** Filers whose newest report could not be read, and who are therefore not listed. */
  unread?: number;
}

/** 株主総会の議決の結果 (JCE-419), from the 臨時報告書 `docId`. `by` is set where the company was not alone in putting the proposal. */
export interface MeetingVotes {
  docId: string;
  date: string;
  proposals: {
    /** 第N号議案; 0 for a meeting's only 議案. */
    number: number;
    title: string;
    by?: "shareholders" | "both";
    /** One per candidate (`who`) where the proposal elects several. `rate`: 賛成率 as printed, in %. */
    votes: { who?: string; for: number; against: number; abstain: number | null; rate: string; passed: boolean }[];
  }[];
}

export const SHARE_CHANGE_REASONS = ["split", "consolidation", "cancellation", "warrants", "third-party", "public-offering", "restricted-stock", "exchange", "merger", "class-conversion"] as const;
export type ShareChangeReason = (typeof SHARE_CHANGE_REASONS)[number];

export interface FilingFacilityPlan {
  where: string | null;
  what: string | null;
  total: number | null;
  paid: number | null;
  start: string | null;
  end: string | null;
}

/** The categories of 【役員の報酬等】 the taxonomy names (JCE-410). */
export const OFFICER_CATEGORY_IDS = [
  "DirectorsExcludingOutsideDirectorsMember",
  "DirectorsExcludingAuditAndSupervisoryCommitteeMembersAndOutsideDirectorsMember",
  "DirectorsAppointedAsAuditAndSupervisoryCommitteeMembersExcludingOutsideDirectorsMember",
  "CorporateAuditorsExcludingOutsideCorporateAuditorsMember",
  "ExecutiveOfficersMember",
  "OutsideDirectorsMember",
  "OutsideCorporateAuditorsMember",
  "OutsideDirectorsAndOtherOfficersMember",
] as const;
export type OfficerCategory = (typeof OFFICER_CATEGORY_IDS)[number];

/** Officers, their pay and the auditor's fees (JCE-410), in people and yen; null where the filing prints 「－」. */
export interface FilingGovernance {
  /** 役員の男女別人数, counted on the day of filing. */
  officers?: { men: number; women: number };
  pay?: { category: OfficerCategory; people: number | null; amount: number | null }[];
  /** 監査公認会計士等に対する報酬, of the company and its consolidated subsidiaries together. */
  audit?: { audit: number | null; other: number | null; previous?: { audit: number | null; other: number | null } };
}

export interface FilingBorrowing {
  name: string;
  opening: number | null;
  closing: number | null;
  rate: string | null;
  due: string | null;
}

export interface FilingOrders {
  name: string;
  orders: number | null;
  backlog: number | null;
}

export interface FilingHolding {
  name: string;
  shares: number | null;
  amount: number | null;
  priorShares: number | null;
  priorAmount: number | null;
  /** 当社の株式の保有の有無: whether the issuer holds this company's shares; null when neither 有 nor 無 is printed. */
  mutual: boolean | null;
}

export interface FilingTablesData {
  companies: Record<string, FilingTables>;
}
