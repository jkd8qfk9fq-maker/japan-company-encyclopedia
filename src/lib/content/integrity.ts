import { extractReferences, findMalformedMarkup } from "@/lib/rich-text";
import type { Business, Company } from "@/types/company";
import { INDUSTRY_IDS } from "@/types/company";
import type { Industry } from "@/types/industry";
import type { Source } from "@/types/source";
import type { Term } from "@/types/term";

/** 平均年間給与 in yen: 100万円 to 1億円. Outside it the figure was read in the wrong unit, not paid (2026-11-19). */
export const SALARY_RANGE = [1_000_000, 100_000_000] as const;

/**
 * Content rules beyond the shape the schemas check — the executable form of
 * CLAUDE.md invariants 1, 2 and 4. Shared by the local editor (a save that
 * breaks a rule is refused) and by the test suite (nothing that breaks a rule
 * can be committed without a failing test).
 *
 * Each function returns messages, empty when the content is sound. Messages
 * are Japanese because the editor shows them to the operator.
 */

export type ContentContext = {
  companyIds: ReadonlySet<string>;
  termIds: ReadonlySet<string>;
  featureIds: ReadonlySet<string>;
};

const INDUSTRY_ID_SET = new Set<string>(INDUSTRY_IDS);

/** The rows printed beside revenue and net income in 有報 tables, and investment language (invariant 4). */
export const BANNED_INVESTMENT_TERMS = [
  "株価", "PER", "PBR", "ROE", "ROA", "EPS", "配当利回り", "目標株価", "買い推奨", "売り推奨",
  "自己資本利益率", "時価総額", "配当性向", "1株当たり", "１株当たり",
] as const;

export function flattenBusinesses(list: Business[]): Business[] {
  return list.flatMap((b) => [b, ...flattenBusinesses(b.children ?? [])]);
}

function sourceErrors(sources: Source[], owner: string): string[] {
  const errors: string[] = [];
  const ids = sources.map((s) => s.id);
  if (new Set(ids).size !== ids.length) errors.push(`${owner}: 出典の id が重複しています`);
  return errors;
}

function citationErrors(sourceIds: string[], sources: Source[], where: string): string[] {
  if (sourceIds.length === 0) return [`${where}: 出典が1つもありません（事実を述べる項目には出典が必要です）`];
  const known = new Set(sources.map((s) => s.id));
  return sourceIds.filter((id) => !known.has(id)).map((id) => `${where}: 出典「${id}」が出典一覧にありません`);
}

function richTextErrors(text: string, where: string, context: ContentContext): string[] {
  const errors = findMalformedMarkup(text).map(
    () => `${where}: [[…]] の書き方が正しくありません（正しくは [[term:segment|セグメント]] のように kind:id とラベルを | で区切ります）`,
  );
  for (const ref of extractReferences(text)) {
    const exists =
      ref.kind === "company"
        ? context.companyIds.has(ref.id)
        : ref.kind === "industry"
          ? INDUSTRY_ID_SET.has(ref.id)
          : ref.kind === "term"
            ? context.termIds.has(ref.id)
            : context.featureIds.has(ref.id);
    if (!exists) errors.push(`${where}: リンク先 ${ref.kind}「${ref.id}」が存在しません`);
  }
  return errors;
}

/**
 * One figure, printed twice in one filing: 百万円 in the five-year table, 千円 in the statements (JCE-428). They agree when the
 * coarser is the finer with its last digits cut or rounded off; two figures of the same unit must be equal.
 */
export const samePrinted = (detail: number, summary: number) =>
  detail === summary || (summary % 1_000_000 === 0 && detail % 1_000_000 !== 0 && Math.abs(detail - summary) < 1_000_000);

export function checkCompany(company: Company, context: ContentContext): string[] {
  const e: string[] = [];
  const src = company.sources;

  /*
    A figures-only entry is identity, listings, figures and sources, with none of
    the writing. The point of checking it here rather than in the schema is that
    the shape alone cannot tell a deliberate floor from an unfinished entry: what
    makes it deliberate is that EVERY written part is absent. A half-written entry
    carrying this status would hide real gaps behind a label that says there are
    none, which is the failure this whole ruleset exists to prevent.
  */
  const figuresOnly = company.status.state === "figures-only";
  if (figuresOnly) {
    const written = [
      ["一文の説明", company.description !== null],
      ["事業", company.businesses.length > 0],
      ["ビジネスモデル", Boolean(company.businessModel)],
      ["歴史", company.history.length > 0],
      ["業界", company.industries.length > 0],
      ["関連企業", company.relatedCompanies.length > 0],
    ].filter(([, present]) => present);
    if (written.length > 0) {
      e.push(`状態「数値のみ」: ${written.map(([label]) => label).join("・")} が書かれています。書いたのなら状態を変えてください`);
    }
    if (company.financials.length === 0) e.push("状態「数値のみ」: 財務データが1年分もありません");
  } else if (company.description === null) {
    e.push("一文の説明がありません（解説を書かないのであれば状態を「数値のみ」にしてください）");
  }

  // The 3-second sentence.
  if (company.description !== null) {
    if (company.description.length > 90) e.push(`一文の説明: ${company.description.length}文字です（90文字以内）`);
    if (company.description.split("。").filter(Boolean).length > 1) e.push("一文の説明: 一文にしてください");
  }

  e.push(...sourceErrors(src, "出典"));

  const businesses = flattenBusinesses(company.businesses);
  const businessIds = businesses.map((b) => b.id);
  if (new Set(businessIds).size !== businessIds.length) e.push("事業: id が重複しています");
  for (const b of businesses) e.push(...citationErrors(b.sourceIds, src, `事業「${b.name}」`));

  if (company.businessModel) {
    const kinds = company.businessModel.flow.map((s) => s.kind).join(",");
    if (kinds !== "company,offering,customer,revenue,profit") {
      e.push("ビジネスモデル: 流れは 会社→製品・サービス→顧客→売上→利益 の5段階を、この順に1つずつ置きます");
    }
    e.push(...citationErrors(company.businessModel.sourceIds, src, "ビジネスモデル"));
  }

  const periods = company.financials.map((f) => f.periodEnd);
  if (new Set(periods).size !== periods.length) e.push("財務: 同じ年度が重複しています");
  for (const f of company.financials) {
    const where = `財務「${f.fiscalYear}」`;
    for (const [label, value] of [["売上", f.revenue], ["純利益", f.netIncome]] as const) {
      // 千円, not 百万円. Large caps print their five-year table in 百万円 and every
      // figure in the first 81 entries is divisible by 1,000,000 — but smaller
      // companies print 千円, and 中外鉱業 (281,692,181,000円) and ベルグアース
      // (7,303,461,000円) are exact to that. Demanding whole 百万円 would force
      // their own figures to be rounded away. The point of the rule is to catch a
      // value entered in the filing’s display unit instead of yen, and 千円
      // granularity still catches that; the exact match against the XBRL in
      // verify-financials is what actually guarantees the number.
      if (value !== null && (!Number.isSafeInteger(value) || Math.abs(value % 1_000) !== 0)) {
        e.push(`${where}: ${label}は千円単位の整数（円換算）である必要があります`);
      }
    }
    e.push(...citationErrors(f.sourceIds, src, where));
    // Figures are EDINET's alone (JCE-030): Wikipedia may add context to the prose, never a number to the table.
    if (f.sourceIds.some((id) => /wikipedia\.org/i.test(src.find((s) => s.id === id)?.url ?? ""))) e.push(`${where}: 財務の出典に Wikipedia は使えません（有報だけ）`);
  }
  const withBasis = company.financials.filter((f) => f.revenueBasis !== undefined).length;
  const withNetBasis = company.financials.filter((f) => f.netIncomeBasis !== undefined).length;
  if (withBasis !== 0 && withBasis !== company.financials.length) e.push("財務: 売上の集計範囲は全年度に書くか、どの年度にも書かないかのどちらかです");
  if (withNetBasis !== withBasis) e.push("財務: 純利益の集計範囲は、売上の集計範囲と同じ年度に書きます");
  const hasNull = company.financials.some((f) => f.revenue === null || f.netIncome === null);
  if (hasNull && company.status.state !== "needs-attention") {
    e.push("財務: 確認できない数値（空欄）がある場合、状態は「要確認」にして理由を書きます");
  }

  // JCE-038. The share of each business and the overseas share are computed from these amounts on the page, so
  // an amount entered in the filing's display unit (百万円) instead of yen would make every share wrong silently.
  const topLevelIds = new Set(company.businesses.map((b) => b.id));
  const fiscalYears = new Set(company.financials.map((f) => f.fiscalYear));
  const yenErrors = (amounts: number[], where: string) =>
    amounts.some((a) => !Number.isSafeInteger(a) || a % 1_000 !== 0) ? [`${where}: 金額は千円単位の整数（円換算）である必要があります`] : [];
  const noWikipedia = (sourceIds: string[], where: string) =>
    sourceIds.some((id) => /wikipedia\.org/i.test(src.find((s) => s.id === id)?.url ?? "")) ? [`${where}: 数値の出典に Wikipedia は使えません（有報だけ）`] : [];
  for (const supplier of company.businessModel?.suppliers ?? []) {
    for (const id of supplier.businessIds ?? []) {
      if (!topLevelIds.has(id)) e.push(`調達先「${supplier.name}」: 事業「${id}」は最上位の事業にありません`);
    }
  }
  if (company.segmentRevenue) {
    const s = company.segmentRevenue;
    const where = `事業別の売上「${s.fiscalYear}」`;
    const ids = s.items.map((i) => i.businessId);
    if (new Set(ids).size !== ids.length) e.push(`${where}: 同じ事業が重複しています`);
    for (const id of ids) if (!topLevelIds.has(id)) e.push(`${where}: 事業「${id}」は最上位の事業にありません`);
    e.push(...yenErrors(s.items.map((i) => i.amount), where), ...citationErrors(s.sourceIds, src, where), ...noWikipedia(s.sourceIds, where));
    // JCE-097. The prior year's column rides on the same block: it must be one of the entry's own financial
    // years, the one immediately before the segment year, with the same checks on its amounts — a prior set
    // pointing at a year the entry does not have would let the analysis layer difference two filings.
    if (s.previous) {
      const p = s.previous;
      const pwhere = `事業別の売上「${s.fiscalYear}」の前期「${p.fiscalYear}」`;
      const pids = p.items.map((i) => i.businessId);
      if (new Set(pids).size !== pids.length) e.push(`${pwhere}: 同じ事業が重複しています`);
      for (const id of pids) if (!topLevelIds.has(id)) e.push(`${pwhere}: 事業「${id}」は最上位の事業にありません`);
      e.push(...yenErrors(p.items.map((i) => i.amount), pwhere));
      const record = company.financials.find((f) => f.fiscalYear === p.fiscalYear && f.periodEnd === p.periodEnd);
      if (!record) e.push(`${pwhere}: 前期は財務レコードにある年度でなければなりません`);
      if (p.periodEnd >= s.periodEnd) e.push(`${pwhere}: 前期の期末は当期より前でなければなりません`);
    }
    // JCE-110. Segment profit covers exactly the businesses of the revenue table — the margin of one segment is
    // never shown beside a table that has more or fewer segments than it.
    if (s.profit) {
      const fwhere = `事業別の売上「${s.fiscalYear}」のセグメント利益`;
      const fids = s.profit.items.map((i) => i.businessId);
      if (new Set(fids).size !== fids.length) e.push(`${fwhere}: 同じ事業が重複しています`);
      if (fids.length !== ids.length || !ids.every((id) => fids.includes(id))) e.push(`${fwhere}: 売上の表と同じ事業の組でなければなりません`);
      e.push(...yenErrors(s.profit.items.flatMap((i) => [i.profit, i.sales]), fwhere));
    }
    if (s.capex) {
      const cwhere = `事業別の売上「${s.fiscalYear}」の事業別設備投資`;
      const cids = s.capex.items.map((i) => i.businessId);
      if (new Set(cids).size !== cids.length) e.push(`${cwhere}: 同じ事業が重複しています`);
      if (cids.length !== ids.length || !ids.every((id) => cids.includes(id))) e.push(`${cwhere}: 売上の表と同じ事業の組でなければなりません`);
      e.push(...yenErrors(s.capex.items.map((i) => i.amount), cwhere));
    }
  }
  // JCE-110. R&D belongs to one of the entry's own years and is printed below that year's revenue.
  if (company.researchAndDevelopment) {
    const r = company.researchAndDevelopment;
    const where = `研究開発費「${r.fiscalYear}」`;
    const record = company.financials.find((f) => f.fiscalYear === r.fiscalYear && f.periodEnd === r.periodEnd);
    if (!record) e.push(`${where}: 財務レコードにある年度でなければなりません`);
    else if (record.revenue !== null && r.amount >= record.revenue) e.push(`${where}: 売上高以上になっています`);
    e.push(...yenErrors([r.amount], where), ...citationErrors(r.sourceIds, src, where), ...noWikipedia(r.sourceIds, where));
  }
  if (company.interestBearingDebt) {
    const d = company.interestBearingDebt;
    const where = `有利子負債「${d.fiscalYear}」`;
    if (!company.financials.some((f) => f.fiscalYear === d.fiscalYear && f.periodEnd === d.periodEnd)) e.push(`${where}: 財務レコードにある年度でなければなりません`);
    e.push(...yenErrors([d.borrowings.opening, d.borrowings.closing, d.bonds.opening, d.bonds.closing], where), ...citationErrors(d.sourceIds, src, where), ...noWikipedia(d.sourceIds, where));
  }
  if (company.regionalRevenueAbsence) {
    const r = company.regionalRevenueAbsence;
    const where = `地域別の売上がない理由「${r.fiscalYear}」`;
    if (company.regionalRevenue) e.push(`${where}: 地域別の売上と同時には持てません`);
    if (!company.financials.some((f) => f.fiscalYear === r.fiscalYear && f.periodEnd === r.periodEnd)) e.push(`${where}: 財務レコードにある年度でなければなりません`);
    e.push(...citationErrors(r.sourceIds, src, where), ...noWikipedia(r.sourceIds, where));
  }
  if (company.regionalRevenue) {
    const r = company.regionalRevenue;
    const where = `地域別の売上「${r.fiscalYear}」`;
    if (r.items.filter((i) => i.domestic).length > 1) e.push(`${where}: 国内（domestic）は1行だけです`);
    if (new Set(r.items.map((i) => i.region)).size !== r.items.length) e.push(`${where}: 同じ地域が重複しています`);
    e.push(...yenErrors(r.items.map((i) => i.amount), where), ...citationErrors(r.sourceIds, src, where), ...noWikipedia(r.sourceIds, where));
  }
  // JCE-092. The full statements are transcribed from the same filing as the five-year record, so
  // the rows that name the same figure must agree with that record exactly. This is what keeps a
  // detail row from drifting away from the verified figures the rest of the site shows, and it is
  // also the standing re-check of the extraction: any later edit to either side breaks it loudly.
  if (company.financialStatements) {
    const stmtYears = company.financialStatements.map((s) => s.fiscalYear);
    if (new Set(stmtYears).size !== stmtYears.length) e.push("財務諸表: 同じ年度が重複しています");
    for (const s of company.financialStatements) {
      const where = `財務諸表「${s.fiscalYear}」`;
      const rec = company.financials.find((f) => f.fiscalYear === s.fiscalYear);
      if (!rec) {
        e.push(`${where}: 財務にない年度です`);
        continue;
      }
      if (s.periodEnd !== rec.periodEnd) e.push(`${where}: 決算日が財務と一致しません`);
      if ((s.consolidated === false) !== /^提出会社単体/.test(rec.revenueBasis ?? "")) e.push(`${where}: 連結・単体の別が財務と一致しません`);
      // JCE-098: a block that names the filing it was read from (asFiledIn) must name one of the
      // entry's own sources — the same resolution rule sourceIds follow, applied to the document id.
      const docId = s.docId;
      if (docId && !src.some((source) => source.docId === docId || (source.url ?? "").includes(docId))) {
        e.push(`${where}: 書類IDが出典にありません`);
      }
      e.push(
        ...yenErrors([...s.incomeStatement, ...s.balanceSheet, ...(s.cashFlowStatement ?? [])].map((l) => l.amount), where),
        ...citationErrors(s.sourceIds, src, where),
        ...noWikipedia(s.sourceIds, where),
      );
      // JCE-102: a cash-flow block is kept whole or not at all — the two rows C2 rests on, together.
      if (s.cashFlowStatement) {
        const cfRoles = new Set(s.cashFlowStatement.map((l) => l.role));
        if (!cfRoles.has("operating-cash-flow")) e.push(`${where}: キャッシュ・フローに営業キャッシュフローの行がありません`);
        if (!cfRoles.has("capital-expenditure")) e.push(`${where}: キャッシュ・フローに設備投資の行がありません`);
      }
      const one = (lines: typeof s.incomeStatement, role: string) => lines.find((l) => l.role === role)?.amount ?? null;
      const pairs: [string, number | null, number | null][] = [
        ["売上", one(s.incomeStatement, "revenue"), rec.revenue],
        ["純利益", one(s.incomeStatement, s.consolidated !== false && /親会社|帰属/.test(rec.netIncomeLabel) ? "net-income-attributable-to-parent" : "net-income"), rec.netIncome],
        ["総資産", one(s.balanceSheet, "total-assets"), rec.totalAssets],
        ["純資産", one(s.balanceSheet, "total-net-assets"), rec.netAssets],
      ];
      if (rec.profitLabel === "経常利益") pairs.push(["経常利益", one(s.incomeStatement, "ordinary-income"), rec.profit]);
      else if (rec.profitLabel?.includes("税引前")) pairs.push(["税引前利益", one(s.incomeStatement, "income-before-income-taxes"), rec.profit]);
      for (const [label, detail, summary] of pairs) {
        // Before the first sale there is no revenue row to transcribe, and the record itself holds none (JCE-428).
        if (detail === null && label === "売上" && summary === null) continue;
        if (detail === null) e.push(`${where}: ${label}の行がありません`);
        else if (summary !== null && !samePrinted(detail, summary)) e.push(`${where}: ${label}が財務の値と一致しません`);
      }
    }
  }
  // A label is the row's own name. Header text — 回次, 決算年月, 和暦の年月, the block title 経営指標等 — taken along with it
  // (2026-11-19: five entries) is not part of any row heading a filing prints.
  const rows: { fiscalYear: string; labels: (string | null)[] }[] = [
    ...company.financials.map((r) => ({ fiscalYear: r.fiscalYear, labels: [r.revenueLabel, r.profitLabel, r.netIncomeLabel, r.totalAssetsLabel, r.netAssetsLabel] })),
    ...(company.interimFinancials ?? []).map((r) => ({ fiscalYear: r.fiscalYear, labels: [r.revenueLabel, r.netIncomeLabel] })),
    ...(company.financialStatements ?? []).map((s) => ({ fiscalYear: s.fiscalYear, labels: [...s.incomeStatement, ...s.balanceSheet, ...(s.cashFlowStatement ?? [])].map((l) => l.label) })),
  ];
  for (const r of rows) {
    for (const label of r.labels) {
      if (label && /回次|決算年月|経営指標等|令和[0-9０-９元]|平成[0-9０-９]/.test(label)) e.push(`財務「${r.fiscalYear}」: 行名「${label}」に表の見出しが混じっています`);
      // The row above's empty cells taken along: 「－－純資産額」, 「うち連結信託報酬百万円―――20連結経常利益」 (JCE-346, 88 entries).
      if (label && (/^[（(]?[－―─—]|[－―─—]{2,}|^[（(]単位/.test(label) || /^[\d０-９]+$/.test(label.replace(/[－―─—]/g, "")))) e.push(`財務「${r.fiscalYear}」: 行名「${label}」に隣の行の空欄や単位が混じっています`);
    }
  }
  if (company.workforce) {
    const w = company.workforce;
    const where = `従業員の状況「${w.fiscalYear}」`;
    if (!fiscalYears.has(w.fiscalYear)) e.push(`${where}: 財務にない年度です`);
    // The filing prints 平均年間給与 in 千円 or 円; a value off by a factor of a thousand (XBRL scaled wrongly against
    // the printed table, found 2026-11-19 in ten entries) falls far outside what any 提出会社 pays on average.
    if (w.averageAnnualSalary !== null && (w.averageAnnualSalary < SALARY_RANGE[0] || w.averageAnnualSalary > SALARY_RANGE[1])) {
      e.push(`${where}: 平均年間給与 ${w.averageAnnualSalary.toLocaleString("ja-JP")}円 は単位の誤りの疑いがあります（有報の印字で確かめてください）`);
    }
    if (w.averageTenureMonths !== null && w.averageTenureYears !== null && !Number.isInteger(w.averageTenureYears)) {
      e.push(`${where}: 勤続年数を「年・月」で書くときは年を整数にします`);
    }
    if (w.averageAgeMonths != null && w.averageAgeYears != null && !Number.isInteger(w.averageAgeYears)) {
      e.push(`${where}: 平均年齢を「年・月」で書くときは年を整数にします`);
    }
    if (w.maleChildcareLeaveMethod != null && w.maleChildcareLeaveRatio == null) {
      e.push(`${where}: 男性育児休業取得率が無いのに算出方法だけがあります`);
    }
    e.push(...citationErrors(w.sourceIds, src, where), ...noWikipedia(w.sourceIds, where));
  }
  if (company.shareFacts) {
    const s = company.shareFacts;
    const where = `1株当たり配当額・発行済株式数「${s.fiscalYear}」`;
    if (!fiscalYears.has(s.fiscalYear)) e.push(`${where}: 財務にない年度です`);
    if (s.dividendPerShare === null && s.issuedShares === null) e.push(`${where}: どちらも空なら書きません`);
    e.push(...citationErrors(s.sourceIds, src, where), ...noWikipedia(s.sourceIds, where));
  }

  for (const h of company.history) e.push(...citationErrors(h.sourceIds, src, `歴史「${h.year} ${h.title}」`));

  if (!figuresOnly && company.industries.filter((r) => r.primary).length !== 1) {
    e.push("業界: 主な業界をちょうど1つ選んでください");
  }
  if (new Set(company.industries.map((r) => r.industryId)).size !== company.industries.length) e.push("業界: 同じ業界が重複しています");

  for (const r of company.relatedCompanies) {
    const where = `関連企業「${r.companyId}」`;
    if (r.companyId === company.id) e.push(`${where}: 自社を関連企業にはできません`);
    else if (!context.companyIds.has(r.companyId)) e.push(`${where}: 掲載されていない企業です`);
    e.push(...citationErrors(r.sourceIds, src, where));
  }

  // Strategy, competitive advantage, position: what the company says and what we infer are separate, and each one
  // names its sources and the point in time it describes (JCE-024).
  const PERSPECTIVE_LABELS = { strategy: "成長戦略", competitiveAdvantage: "競争優位性", industryPosition: "業界内の位置づけ" } as const;
  for (const [key, label] of Object.entries(PERSPECTIVE_LABELS)) {
    const p = company.perspectives?.[key as keyof typeof PERSPECTIVE_LABELS];
    if (!p) continue;
    if (!p.disclosed && !p.analysis) e.push(`${label}: 会社の説明か分析のどちらかが必要です`);
    if (p.disclosed) e.push(...citationErrors(p.disclosed.sourceIds, src, `${label}（会社の説明）`));
    if (p.analysis) e.push(...citationErrors(p.analysis.sourceIds, src, `${label}（分析）`));
  }

  const texts: [string, string][] = [
    ...(company.description ? ([["一文の説明", company.description]] as [string, string][]) : []),
    ...businesses.map((b): [string, string] => [`事業「${b.name}」`, b.description]),
    ...(company.businessModel
      ? [
          ["ビジネスモデル", company.businessModel.description] as [string, string],
          ...company.businessModel.flow.map((s): [string, string] => [`ビジネスモデル「${s.title}」`, s.description]),
        ]
      : []),
    ...company.history.flatMap((h): [string, string][] => [
      [`歴史「${h.year}」の説明`, h.description],
      [`歴史「${h.year}」の意味`, h.significance],
    ]),
  ];
  for (const [where, value] of texts) e.push(...richTextErrors(value, where, context));

  // [[…]] is a link only where the page passes the text through RichText, which
  // is exactly the `texts` list above. Anywhere else — relatedCompanies[].description,
  // a financial note, a product name, a step title — the string is rendered as-is
  // and the reader sees a literal [[term:segment|セグメント]].
  //
  // This rule exists because that had already happened: fourteen published entries
  // had links in businessModel.flow[].description while the component rendered it
  // raw, and richTextErrors could not see it because it only looks at the fields
  // that ARE rich text. The flow descriptions are now rendered as rich text (they
  // are prose, and a beginner needs the term links there); relatedCompanies[]
  // deliberately is not, because that description sits inside the card's own
  // <Link> and a RichText link would nest one anchor inside another.
  const markupCount = (value: string) => (value.match(/\[\[/g) ?? []).length;
  const markupInRichText = texts.reduce((n, [, value]) => n + markupCount(value), 0);
  if (markupCount(JSON.stringify(company)) > markupInRichText) {
    e.push(
      "[[…]] のリンクは、リンクとして表示される項目（一文の説明・事業の説明・ビジネスモデルの説明と流れの各段階・歴史の説明と意味）にだけ書けます。ほかの項目では [[…]] がそのまま読者に見えます",
    );
  }

  const serialized = JSON.stringify(company);
  for (const banned of BANNED_INVESTMENT_TERMS) {
    // Latin acronyms need a word boundary. A plain substring test rejected
    // 「ANA SUPER VALUEセール」 because SU-PER- contains PER, and a researcher had
    // to drop a brand name the filing prints. Japanese terms have no word
    // boundary to anchor to and stay substring matches — 「1株当たり」 inside a
    // longer phrase is still 1株当たり.
    const hit = /^[A-Za-z]+$/.test(banned)
      ? new RegExp(`(^|[^A-Za-z])${banned}([^A-Za-z]|$)`).test(serialized)
      : serialized.includes(banned);
    if (hit) e.push(`投資指標にあたる語「${banned}」は掲載しません`);
  }
  return e;
}

export function checkTerm(term: Term, context: ContentContext): string[] {
  const e = sourceErrors(term.sources, "出典");
  if (term.description.length > 160) e.push(`説明: ${term.description.length}文字です（160文字以内）`);
  for (const id of term.relatedTermIds ?? []) {
    if (id === term.id) e.push("関連用語: 自分自身は指定できません");
    else if (!context.termIds.has(id)) e.push(`関連用語「${id}」が存在しません`);
  }
  return e;
}

export function checkIndustry(industry: Industry, context: ContentContext & { companies: Company[] }): string[] {
  const e = sourceErrors(industry.sources, "出典");
  e.push(...citationErrors(industry.sourceIds, industry.sources, "業界の説明"));
  e.push(...richTextErrors(industry.description, "業界の説明", context));
  for (const category of industry.categories) {
    const where = `分類「${category.name}」`;
    e.push(...citationErrors(category.sourceIds, industry.sources, where));
    e.push(...richTextErrors(category.description, where, context));
    if (category.role === "input" && industry.structure !== "chain") e.push(`${where}: 「支える産業」は流れ（chain）の業界にだけ置けます`);
    for (const companyId of category.companyIds) {
      const company = context.companies.find((c) => c.id === companyId);
      if (!company) e.push(`${where}: 企業「${companyId}」は掲載されていません`);
      else if (!company.industries.some((r) => r.industryId === industry.id)) {
        e.push(`${where}: 企業「${company.name}」はこの業界を自社の業界に含めていません`);
      }
    }
  }
  const seen = new Set<string>();
  for (const link of industry.links ?? []) {
    const where = `つながり「${link.industryId}（${link.direction === "from" ? "仕入れる元" : "売る先"}）」`;
    if (link.industryId === industry.id) e.push(`${where}: 自分の業界とはつなげません`);
    if (seen.has(`${link.industryId}:${link.direction}`)) e.push(`${where}: 同じ業界・同じ向きが重複しています`);
    seen.add(`${link.industryId}:${link.direction}`);
    e.push(...citationErrors(link.sourceIds, industry.sources, where));
    e.push(...richTextErrors(link.description, where, context));
  }
  return e;
}
