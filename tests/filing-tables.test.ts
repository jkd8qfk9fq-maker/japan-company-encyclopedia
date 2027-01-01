import { describe, expect, it } from "vitest";
import { companies } from "@/data/companies";
import { entryNamed, legalNameKey } from "@/lib/entry-named";
import { OFFICER_CATEGORY_IDS } from "@/types/filing-tables";
import { filingTables, filingTablesOf, registeredTableCount } from "@/lib/filing-tables-data";
import { OFFICER_CATEGORIES, readAuditMatters, readDividends, readFacilities, readFacilityPlans, readBuybacks, readShareHistory, readBonds, readBorrowings, readCustomers, readGovernance, readRegionalAssets, readHoldings, readOrders, readWorkInHand, readPlans, readPayout, readPrice, yearEnds, yearMonth } from "../scripts/pipeline/filing-tables.mjs";

const table = (rows: string[][]) => ({ type: "table", rows });
const text = (t: string) => ({ type: "paragraph", text: t });

describe("reading the filing's tables (JCE-342, JCE-369)", () => {
  it("reads the yearly high and low as printed, and refuses a table of another year", () => {
    const rows = [["決算年月", "", "令和7年３月", "令和8年３月"], ["最高株価", "（円）", "－", "4,125※810"], ["最低株価", "（円）", "－", "2,562※657"]];
    expect(readPrice([[table(rows)]], "2026-03-31")).toEqual({ value: [{ period: "2026-03", high: "4,125※810", low: "2,562※657" }] });
    expect(readPrice([[table(rows)]], "2025-12-31")).toHaveProperty("reason");
    expect(readPrice([[table([rows[0], rows[2].with(0, "最高株価"), rows[1].with(0, "最低株価")])]], "2026-03-31")).toHaveProperty("reason");
    expect(yearMonth("令和元年５月")).toBe("2019-05");
  });

  it("reads this year's customers in yen, and tells none stated from not read", () => {
    const block = (amount: string) => [text("（単位：千円）"), table([["顧客の名称又は氏名", "売上高", "関連するセグメント名"], ["㈱例 （注）１", amount, "部品"], ["山田　太郎", "300,000", "部品"]])];
    expect(readCustomers([block("1"), block("400,000")], 1_000_000_000)).toEqual({
      value: [{ name: "(株)例", amount: 400_000_000, segment: "部品" }, { name: "個人", amount: 300_000_000, segment: "部品" }],
    });
    // A misread unit is over the whole revenue; one block does not say which year it is.
    expect(readCustomers([block("1"), block("400,000")], 1_000_000)).toHaveProperty("reason");
    expect(readCustomers([block("400,000")], 1_000_000_000)).toHaveProperty("reason");
    expect(readCustomers([[], [text("売上高の10％以上を占める相手先がないため、記載はありません。")]], 1)).toEqual({ value: [] });
    expect(readCustomers(undefined, 1)).toHaveProperty("reason");
  });

  it("keeps a dash of a holding as null, not zero", () => {
    const e = (name: string) => `${name}DetailsOfSpecifiedInvestmentReportingCompany`;
    expect(readHoldings([
      [e("NameOfSecurities"), "CurrentYearInstant_Row1Member", "例&amp;例㈱"],
      [e("BookValue"), "CurrentYearInstant_Row1Member", "－"],
      [e("BookValue"), "Prior1YearInstant_Row1Member", "5000000"],
      [e("WhetherIssuer"), "CurrentYearInstant_Row1Member", "無(注)２"],
    ])).toEqual({ value: [{ name: "例&例(株)", shares: null, amount: null, priorShares: null, priorAmount: 5_000_000, mutual: false }] });
  });
});

describe("reading 建設業's 繰越工事高 (JCE-383)", () => {
  const head = ["期別", "区分", "前期繰越工事高(百万円)", "当期受注工事高(百万円)", "計(百万円)", "当期完成工事高(百万円)", "次期繰越工事高(百万円)"];
  const before = ["前事業年度(自 2024年４月１日 至 2025年３月31日)", "土木", "10", "20", "30", "15", "15"];
  const now = [["当事業年度(自 2025年４月１日 至 2026年３月31日)", "土木", "15", "30", "45", "20", "25"], ["建築", "5", "10", "15", "5", "10"], ["計", "20", "40", "60", "25", "35"]];
  const read = (rows: string[][], lead = "提出会社個別の事業の状況は次のとおりであります。") => readWorkInHand([text("当連結会計年度の経営成績"), text(lead), table([head, ...rows])], "2026-03-31");
  const M = 1_000_000;

  it("takes this year's rows and says whose they are", () => {
    const segments = [{ name: "土木", orders: 30 * M, backlog: 25 * M }, { name: "建築", orders: 10 * M, backlog: 10 * M }];
    expect(read([before, ...now])).toEqual({ value: { work: "company", segments, total: { orders: 40 * M, backlog: 35 * M } } });
    expect(readWorkInHand([text("当事業年度の経営成績"), table([head, before, ...now])], "2026-03-31")).toHaveProperty("value.work", "whole");
    expect(read([before, ...now.with(0, now[0]!.with(0, "第80期(自 2025年４月１日 至 2026年３月31日)"))], "次のとおりであります。")).toHaveProperty("reason");
  });

  it("refuses a row whose sums do not hold, and a year it cannot name", () => {
    expect(read([before, ...now.with(1, ["建築", "5", "10", "15", "5", "19"])])).toHaveProperty("reason");
    expect(read([before])).toHaveProperty("reason");
    // Earlier contracts changed in the year: the bracketed amount is the one that adds up, the other is carried over.
    expect(read([before, ["当事業年度", "計", "20", "40", "60", "25", "(35) 38"]])).toHaveProperty("value.total.backlog", 38 * M);
  });

  it("does not mistake another table for it", () => {
    expect(readWorkInHand([text("x"), table([["区分", "受注高", "受注残高"], ["Ａ", "1", "2"]])], "2026-03-31")).toBeNull();
  });
});

describe("reading 受注実績 (JCE-370)", () => {
  const span = ["セグメントの名称", "当連結会計年度"];
  const head = ["受注高（千円）", "前年同期比（％）", "受注残高（千円）", "前年同期比（％）"];
  const a = ["Ａ事業", "1,000", "10.0", "600", "△1.0"];
  const read = (rows: string[][], lead = "受注実績") => readOrders([text(lead), table(rows)], 10_000_000);

  it("takes the amounts, never the year-on-year columns, and checks them against the total", () => {
    const value = { segments: [{ name: "A事業", orders: 1_000_000, backlog: 600_000 }, { name: "B事業", orders: 500_000, backlog: null }], total: { orders: 1_500_000, backlog: 600_000 } };
    const rows = [a, ["Ｂ事業", "500", "5.0", "－", "－"], ["合計", "1,500", "8.0", "600", "△1.0"]];
    expect(read([[span[0], ...head], ...rows])).toEqual({ value });
    expect(read([span, head, ...rows])).toEqual({ value });
    const names = ["セグメントの名称", "受注高", "受注残高"];
    expect(read([names, ["金額（千円）", "前期比（％）", "金額（千円）", "前期比（％）"], ...rows])).toEqual({ value });
    expect(read([[span[0], ...head], ...rows.with(2, ["合計", "1,900", "8.0", "600", "△1.0"])])).toHaveProperty("reason");
  });

  it("keeps only the printed total when a subtotal is among the rows", () => {
    const rows = [a, ["小計", "1,000", "10.0", "600", "△1.0"], ["合計", "1,000", "10.0", "600", "△1.0"]];
    expect(read([[span[0], ...head], ...rows])).toEqual({ value: { segments: [], total: { orders: 1_000_000, backlog: 600_000 } } });
  });

  it("takes this year's of two years, and refuses a table without a unit or beside another", () => {
    const two = [["", "前連結会計年度", "当連結会計年度"], ["区分", "受注高(千円)", "受注残高(千円)", "受注高(千円)", "受注残高(千円)"], ["Ａ", "1", "2", "3", "4"]];
    expect(read(two)).toEqual({ value: { segments: [{ name: "A", orders: 3_000, backlog: 4_000 }], total: null } });
    expect(read([["区分", "受注高", "受注残高"], ["Ａ", "1", "2"]])).toHaveProperty("reason");
    expect(read([["区分", "受注高", "受注残高"], ["Ａ", "1", "2"]], "（単位：百万円）")).toHaveProperty("value.segments.0.backlog", 2_000_000);
    expect(readOrders([table(two), table(two)], 10_000_000)).toHaveProperty("reason");
    // None stated is an answer; a backlog told under another name is not "none".
    expect(readOrders([text("当社は受注生産を行っておりません。")], 1)).toEqual({ value: null });
    expect(readOrders([text("次期繰越工事高は次のとおりであります。")], 1)).toHaveProperty("reason");
  });
});

describe("the registered tables", () => {
  const byId = new Map(companies.map((c) => [c.id, c]));

  it("are shown for the filing the entry cites, and are read again before many have gone stale", () => {
    for (const [id, tables] of Object.entries(filingTables)) {
      const company = byId.get(id);
      const revenue = company!.financials.find((f) => f.periodEnd === tables.periodEnd)?.revenue;
      if (revenue) for (const c of tables.customers ?? []) expect(c.amount, id).toBeLessThanOrEqual(revenue);
    }
    expect(Object.keys(filingTables).length).toBeGreaterThan(registeredTableCount * 0.9);
  });

  it("link a name only when the whole legal name is the same", () => {
    expect(entryNamed("トヨタ自動車㈱")?.id).toBe("toyota");
    expect(entryNamed("トヨタ自動車グループ")).toBeNull();
    expect(legalNameKey("株式会社東名")).not.toBe(legalNameKey("東名株式会社"));
    const toyota = filingTablesOf("toyota");
    expect(toyota.sellers.length).toBeGreaterThan(20);
    // A correction's PDF may not print the table: the original filing is linked beside it.
    expect(filingTablesOf("vertex").own?.printedIn).toEqual({ original: "S100YGZE", correction: "S100YXM1" });
    expect(toyota.sellers.every((s) => s.company.id !== "toyota")).toBe(true);
  });
});

describe("reading 目標と実績 (JCE-377)", () => {
  const head = ["", "2025年度（実績）", "2027年度（目標）"];
  const sales = ["売上高", "100億円", "120億円"];
  const read = (rows: string[][], lead = "数値目標は以下のとおりです。") => readPlans([[text(lead), table(rows)]]);

  it("keeps the company's table whole and as printed, once", () => {
    const blocks = [text("数値目標は以下のとおりです。"), table([head, sales])];
    expect(readPlans([blocks, blocks])).toEqual({ value: [{ lead: ["数値目標は以下のとおりです。"], rows: [head, sales] }] });
  });

  it("leaves out ROE, ROA and share-price rows, and says how many", () => {
    expect(read([head, sales, ["ＲＯＥ", "8％", "10％"], ["ＰＢＲ", "0.9倍", "1.0倍"]])).toEqual({ value: [{ lead: ["数値目標は以下のとおりです。"], rows: [head, sales], omitted: 2 }] });
    expect(read([head, ["自己資本利益率", "8％", "10％"]])).toHaveProperty("reason");
  });

  it("refuses a table whose columns or units cannot be read without its merged cells", () => {
    expect(read([head, ["売上高", "100億円"]])).toHaveProperty("reason");
    expect(read([["", "2025年度", "2027年度"], ["", "実績", "目標"], sales])).toHaveProperty("reason");
    expect(read([head, ["売上高", "100", "120"]])).toHaveProperty("reason");
    expect(read([head, ["売上高", "100", "120"]], "（単位：億円）")).toHaveProperty("value");
  });
});

describe("reading 借入金等明細表 (JCE-388)", () => {
  const head = ["区分", "当期首残高\n(千円)", "当期末残高\n(千円)", "平均利率\n(％)", "返済期限"];
  const short = ["短期借入金", "―", "―", "―", "―"];
  const current = ["１年以内に返済予定の長期借入金", "185,964", "377,603", "1.81", "―"];
  const long = ["長期借入金(１年以内に返済予定の\nものを除く。)", "813,372", "519,672", "1.99", "2027年～2030年"];
  const total = ["合計", "999,336", "897,275", "―", "―"];
  const later = table([["区分", "１年超２年以内\n(千円)", "２年超３年以内\n(千円)", "３年超４年以内\n(千円)", "４年超５年以内\n(千円)"], ["長期借入金", "175,748", "239,604", "－", "100,000"]]);
  const sheet = [{ role: "long-term-borrowings", amount: 519_672_000 }];

  it("reads balances in yen, the rate and due date as printed, and the repayments", () => {
    expect(readBorrowings([table([head, short, current, long, total]), later], sheet)).toEqual({
      value: {
        items: [
          { name: "短期借入金", opening: null, closing: null, rate: null, due: null },
          { name: "１年以内に返済予定の長期借入金", opening: 185_964_000, closing: 377_603_000, rate: "1.81", due: null },
          { name: "長期借入金(１年以内に返済予定のものを除く。)", opening: 813_372_000, closing: 519_672_000, rate: "1.99", due: "2027年～2030年" },
        ],
        total: { opening: 999_336_000, closing: 897_275_000 },
        repayments: [{ name: "長期借入金", amounts: [175_748_000, 239_604_000, null, 100_000_000] }],
      },
    });
  });

  it("refuses a table that does not add up, or is not the balance sheet's", () => {
    expect(readBorrowings([table([head, current, long, total.with(2, "900,000")])], sheet)).toEqual({ reason: "行の合計が印字の合計と合わない" });
    expect(readBorrowings([table([head, current, long, total])], [{ role: "long-term-borrowings", amount: 519_672_000_000 }])).toEqual({ reason: "貸借対照表の借入金と合わない" });
    expect(readBorrowings([table([head, current, long, total])], [])).toHaveProperty("reason");
    expect(readBorrowings([table([head.map((h) => h.replace(/\n.*/, "")), current, long, total])], sheet)).toEqual({ reason: "単位を特定できない" });
  });

  it("leaves out a repayment table it cannot read whole, and keeps the balances", () => {
    const broken = table([later.rows[0], later.rows[1].with(2, "239,604※")]);
    expect(readBorrowings([table([head, current, long, total]), broken], sheet)).not.toHaveProperty("value.repayments");
  });

  it("tells 「該当なし」 from a table that was not read, and takes a balance sheet row that holds both kinds of short loan", () => {
    const none = [{ type: "paragraph", text: "該当事項はありません。" }];
    expect(readBorrowings(none, [])).toEqual({ value: { items: [], total: { opening: null, closing: null } } });
    expect(readBorrowings(none, sheet)).toHaveProperty("reason");
    const both = [{ role: "short-term-borrowings", amount: 477_603_000 }];
    expect(readBorrowings([table([head, short.with(2, "100,000"), current, total.with(1, "185,964").with(2, "477,603")])], both)).toHaveProperty("value");
  });
});

describe("reading 社債明細表 (JCE-407)", () => {
  const head = ["会社名", "銘柄", "当期首残高\n(百万円)", "当期末残高\n(百万円)", "利率(％)"];
  const note = (blocks: unknown[]) => ({ blocks });
  const [a, b, total] = [["当社", "第1回", "5,000", "5,000\n(5,000)", "0.3"], ["当社", "第2回", "―", "3,000", "0.9"], ["合計", "―", "5,000", "8,000\n(5,000)", "―"]];

  it("reads the total in yen without the part due within a year in brackets", () => {
    expect(readBonds(note([table([head, a, b, total])]), [{ role: "bonds", amount: 3_000_000_000 }, { role: "current-portion-of-bonds", amount: 5_000_000_000 }])).toEqual({ value: { opening: 5_000_000_000, closing: 8_000_000_000 } });
    expect(readBonds(note([table([head, a])]), [])).toEqual({ value: { opening: 5_000_000_000, closing: 5_000_000_000 } });
  });

  it("refuses a table that does not add up or is not the balance sheet's, and reads none as none only where the balance sheet agrees", () => {
    expect(readBonds(note([table([head, a, b, total.with(3, "9,000")])]), [])).toHaveProperty("reason");
    expect(readBonds(note([table([head, a, b, total])]), [{ role: "bonds", amount: 1_000_000_000 }])).toHaveProperty("reason");
    const none = note([{ type: "paragraph", text: "該当事項はありません。" }]);
    expect(readBonds(none, [])).toEqual({ value: { opening: 0, closing: 0 } });
    expect(readBonds(none, [{ role: "bonds", amount: 1 }])).toHaveProperty("reason");
    expect(readBonds(undefined, [])).toHaveProperty("reason");
  });
});

describe("reading officers, pay and audit fees (JCE-410)", () => {
  type Fact = [string, string, string];
  const officers = (men: string, women: string, share: string): Fact[] => [["NumberOfMaleDirectorsAndOtherOfficers", "FilingDateInstant", men], ["NumberOfFemaleDirectorsAndOtherOfficers", "FilingDateInstant", women], ["RatioOfFemaleDirectorsAndOtherOfficers", "FilingDateInstant", share]];
  const paid = (member: string, n: string, yen: string): Fact[] => [["NumberOfDirectorsAndOtherOfficersRemunerationEtcByCategoryOfDirectorsAndOtherOfficers", `CurrentYearDuration_${member}`, n], ["TotalAmountOfRemunerationEtcRemunerationEtcByCategoryOfDirectorsAndOtherOfficers", `CurrentYearDuration_${member}`, yen]];
  const fees = (company: string, group: string, total: string): Fact[] => [["AuditFeesReportingCompany", "CurrentYearDuration", company], ["AuditFeesConsolidatedSubsidiaries", "CurrentYearDuration", group], ["AuditFeesTotal", "CurrentYearDuration", total], ["NonAuditFeesReportingCompany", "CurrentYearDuration", "－"]];

  it("knows the same categories as the page", () => expect(OFFICER_CATEGORIES).toEqual([...OFFICER_CATEGORY_IDS]));

  it("keeps the parts that agree with themselves", () => {
    expect(readGovernance([...officers("5", "1", "0.16"), ...paid("OutsideDirectorsMember", "3", "12000000"), ...fees("30000000", "10000000", "40000000")])).toEqual({
      value: { officers: { men: 5, women: 1 }, pay: [{ category: "OutsideDirectorsMember", people: 3, amount: 12_000_000 }], audit: { audit: 40_000_000, other: null } },
    });
  });

  it("leaves out a share that is not the counts', a group the company named itself, and fees that miss their total", () => {
    expect(readGovernance(officers("8", "2", "0.25"))).toHaveProperty("reason");
    expect(readGovernance([...paid("OutsideDirectorsMember", "3", "1"), ...paid("jpcrp030000-asr_E02144-000CorporateAuditorsMember", "6", "2")])).toHaveProperty("reason");
    expect(readGovernance(fees("30000000", "10000000", "50000000"))).toHaveProperty("reason");
    expect(readGovernance([...officers("5", "1", "0.16"), ...officers("6", "1", "0.16")])).toHaveProperty("reason");
    expect(readGovernance(undefined)).toHaveProperty("reason");
  });
});

describe("reading where the property, plant and equipment stands (JCE-414)", () => {
  const p = (text: string) => ({ type: "paragraph", text });
  const table = (...rows: unknown[][]) => ({ type: "table", rows });

  it("reads one row of regions that adds up, counting a 「うち」 column once", () => {
    expect(readRegionalAssets({ blocks: [p("(2)有形固定資産"), table(["", "", "", "", "（単位：百万円）"], [["日本", 1, 2], ["アジア", 2, 1], ["その他", 1, 2], ["合計", 1, 2]], ["", "うち韓国"], ["100", "40", "30", "－", "140"])] })).toEqual({
      value: { state: "listed", items: [{ name: "日本", amount: 100_000_000 }, { name: "アジア", amount: 40_000_000 }, { name: "その他", amount: 0 }], total: 140_000_000 },
    });
  });

  it("takes this year's table, and refuses regions that miss the total or a unit it cannot tell", () => {
    const year = (heading: string, japan: string, total: string) => [p(heading), table(["日本", "米国", "合計"], [japan, "20", total])];
    expect(readRegionalAssets({ blocks: [p("(単位：千円)"), ...year("前連結会計年度", "50", "70"), ...year("当連結会計年度", "80", "100")] })).toMatchObject({ value: { total: 100_000 } });
    expect(readRegionalAssets({ blocks: [p("(単位：千円)"), ...year("", "80", "150")] })).toHaveProperty("reason");
    expect(readRegionalAssets({ blocks: year("", "80", "100") })).toHaveProperty("reason");
  });

  it("keeps the two answers that stand in for a table, and no vaguer one", () => {
    expect(readRegionalAssets({ blocks: [p("本邦に所在している有形固定資産の金額が連結貸借対照表の有形固定資産の金額の90％を超えるため、記載を省略しております。")] })).toEqual({ value: { state: "mostly-japan" } });
    expect(readRegionalAssets({ blocks: [p("本邦以外に所在している有形固定資産がないため、該当事項はありません。")] })).toEqual({ value: { state: "none-abroad" } });
    expect(readRegionalAssets({ blocks: [p("本邦以外に所在している有形固定資産の金額は、重要性が乏しいため、記載を省略しております。")] })).toHaveProperty("reason");
    expect(readRegionalAssets({ blocks: [p("該当事項はありません。")] })).toHaveProperty("reason");
  });
});

describe("reading what the auditor checked and what is to be built (JCE-415)", () => {
  const p = (text: string) => ({ type: "paragraph", text });
  const table = (...rows: unknown[][]) => ({ type: "table", rows });
  const HEAD = ["監査上の主要な検討事項の\n内容及び決定理由", "監査上の対応"];

  it("takes the line above 「内容及び決定理由」 as the title, without where it is noted", () => {
    expect(readAuditMatters({ blocks: [table([["のれんの評価", 2, 1]], HEAD, ["会社は…", "当監査法人は…"]), table([["固定資産の減損 ・【注記事項】（重要な会計上の見積り）2．", 2, 1]], HEAD, ["…", "…"])] })).toEqual({ value: ["のれんの評価", "固定資産の減損"] });
    expect(readAuditMatters({ blocks: [p("棚卸資産の評価"), p("監査上の主要な検討事項の内容及び決定理由"), p("会社は…")] })).toEqual({ value: ["棚卸資産の評価"] });
  });

  it("tells a report that names none from one it cannot read", () => {
    expect(readAuditMatters({ blocks: [p("監査報告書において報告すべき監査上の主要な検討事項はないと判断している。")] })).toEqual({ value: [] });
    expect(readAuditMatters({ blocks: [p("以下の二点を監査上の主要な検討事項とした。")] })).toHaveProperty("reason");
    expect(readAuditMatters({ blocks: [table(["会社は当期に売上を計上している。"], HEAD)] })).toHaveProperty("reason");
  });

  const HEADS = [[["事業所名\n(所在地)", 1, 2], ["設備の内容", 1, 2], ["投資予定額", 2, 1], ["着手及び完了予定年月", 2, 1]], ["総額\n(百万円)", "既支払額\n(百万円)", "着手", "完了"]];
  it("reads a plan with its unit, and leaves out the printed sum", () => {
    expect(readFacilityPlans({ blocks: [table(...HEADS, ["本社工場\n(千葉県富津市)", "新工場建設", "1,200", "－", "2025年12月", "2027年12月"], ["合計", "", "1,200", "－", "", ""])] })).toEqual({
      value: [{ where: "本社工場 (千葉県富津市)", what: "新工場建設", total: 1_200_000_000, paid: null, start: "2025年12月", end: "2027年12月" }],
    });
  });

  it("leaves the company out for an amount in another currency, two amounts in one cell, or a list of disposals", () => {
    const row = (amount: string) => ({ blocks: [table(...HEADS, ["工場", "設備", amount, "－", "", ""])] });
    expect(readFacilityPlans(row("60百万USドル"))).toHaveProperty("reason");
    expect(readFacilityPlans(row("177,400\n324,615"))).toHaveProperty("reason");
    expect(readFacilityPlans({ blocks: [table(["事業所名", "設備の内容", "売却時期"], ["工場", "建物", "2026年7月"])] })).toHaveProperty("reason");
  });
});

describe("reading the year's dividends (JCE-417)", () => {
  const HEAD = ["決議", "株式の種類", "配当金の総額\n(百万円)", "1株当たり配当額\n(円)", "基準日", "効力発生日"];
  const note = (...rows: string[][]) => ({ blocks: [{ type: "table", rows: [HEAD, ...rows] }] });
  const last = ["2025年6月20日\n定時株主総会", "普通株式", "9,376", "22", "2025年3月31日", "2025年6月23日"];
  const interim = ["2025年10月29日\n取締役会", "普通株式", "8,524\n(注)1", "20", "2025年9月30日", "2025年11月17日"];
  const final = ["令和8年6月18日\n定時株主総会", "普通株式", "10,655", "25円50銭", "令和8年3月31日", "令和8年6月19日"];

  it("keeps the dividends of the year, not the one paid in it for the year before", () => {
    expect(readDividends(note(last, interim, final), "2026-03-31", 45.5)).toEqual({
      value: [
        { kind: "普通株式", record: "2025-09-30", effective: "2025-11-17", total: 8_524_000_000, perShare: "20" },
        { kind: "普通株式", record: "2026-03-31", effective: "2026-06-19", total: 10_655_000_000, perShare: "25.50" },
      ],
    });
  });

  it("does not take a leap day's dividend into the next year", () => {
    expect(readDividends(note(["", "普通株式", "10", "5", "2024年2月29日", "2024年5月7日"], ["", "普通株式", "10", "5", "2025年2月28日", "2025年5月7日"]), "2025-02-28", 5)).toMatchObject({ value: [{ record: "2025-02-28" }] });
  });

  it("is left out when it does not add up to the year's dividend per share on file", () => {
    expect(readDividends(note(interim), "2026-03-31", 45.5)).toHaveProperty("reason");
    expect(readDividends(note(interim), "2026-03-31", null)).toHaveProperty("reason");
  });
});

describe("reading the payout ratio (JCE-469)", () => {
  const at = ["CurrentYearDuration", "Prior1YearDuration", "Prior2YearDuration"];
  const facts = (...years: [string, string, string][]) =>
    years.flatMap(([ratio, dividend, earnings], i): [string, string, string][] => [
      ["PayoutRatioSummaryOfBusinessResults", `${at[i]}_NonConsolidatedMember`, ratio],
      ["DividendPaidPerShareSummaryOfBusinessResults", `${at[i]}_NonConsolidatedMember`, dividend],
      ["BasicEarningsLossPerShareSummaryOfBusinessResults", `${at[i]}_NonConsolidatedMember`, earnings],
    ]);
  const ends = ["2026-03-31", "2025-03-31", "2024-03-31"];

  it("keeps the printed figure and its digits, a dash as a dash, and a loss year's minus", () => {
    expect(readPayout(facts(["0.373", "37.3", "100"], ["－", "0", "12"], ["-0.4780", "60", "-125.43"]), ends)).toEqual({
      value: [{ period: "2026-03-31", ratio: "37.3" }, { period: "2025-03-31", ratio: null }, { period: "2024-03-31", ratio: "-47.80" }],
    });
  });

  it("keeps a figure a stock split explains, and refuses one that is a hundred times off", () => {
    expect(readPayout(facts(["0.315", "63", "100"]), ends)).toHaveProperty("value");
    expect(readPayout(facts(["0.146", "50", "3.43"]), ends)).toHaveProperty("reason");
    expect(readPayout(facts(["37.3", "37.3", "100"]), ends)).toHaveProperty("reason");
  });

  it("says nothing of a company that pays none, or whose filing prints two figures", () => {
    expect(readPayout(facts(["－", "－", "10"]), ends)).toHaveProperty("reason");
    expect(readPayout([...facts(["0.3", "3", "10"]), ...facts(["0.4", "3", "10"])], ends)).toHaveProperty("reason");
    expect(readPayout(undefined, ends)).toHaveProperty("reason");
  });

  it("does not put a figure under a year-end a changed fiscal year has moved", () => {
    expect(yearEnds([{ periodEnd: "2024-03-31" }, { periodEnd: "2026-12-31" }, { periodEnd: "2025-12-31" }, { periodEnd: "2025-03-31" }], "2026-12-31")).toEqual(["2026-12-31", "2025-12-31"]);
  });
});

describe("reading how the number of shares changed (JCE-418)", () => {
  const HEAD = ["年月日", "発行済株式\n総数増減数\n(株)", "発行済株式\n総数残高\n(株)", "資本金増減額\n(百万円)"];
  const p = (text: string) => ({ type: "paragraph", text });
  const note = (rows: string[][], ...texts: string[]) => ({ blocks: [{ type: "table", rows: [HEAD, ...rows] }, ...texts.map(p)] });

  it("takes the reason from the note the row cites, and only one that fits the direction", () => {
    const rows = [["2021年4月1日(注)１", "1,000,000", "2,000,000", "－"], ["2022年7月29日(注)２", "△500,000", "1,500,000", "－"], ["2023年4月1日(注)３", "－", "1,500,000", "△10"]];
    expect(readShareHistory(note(rows, "(注) １　2021年4月1日付で普通株式1株につき2株の割合で株式分割を行っております。", "２　第三者割当で取得した自己株式の消却によるものであります。", "３　資本金の額の減少によるものであります。"), 1_500_000)).toEqual({
      value: { items: [{ when: "2021年4月1日", change: 1_000_000, total: 2_000_000, reasons: ["split"] }, { when: "2022年7月29日", change: -500_000, total: 1_500_000, reasons: ["cancellation"] }], total: 1_500_000 },
    });
  });

  it("gives no reason when the note names none", () => {
    const read = readShareHistory(note([["2025年5月1日(注)", "100", "1,500,100", "－"]], "(注) 新株式の発行によるものであります。"), 1_500_100);
    expect(read).toEqual({ value: { items: [{ when: "2025年5月1日", change: 100, total: 1_500_100 }], total: 1_500_100 } });
  });

  it("is left out when a row does not follow from the last, or the end is not the number on file", () => {
    const rows = [["2021年4月1日", "100", "1,234", "－"], ["2022年4月1日", "100", "1,534", "－"]];
    expect(readShareHistory(note(rows), 1534)).toHaveProperty("reason");
    expect(readShareHistory(note(rows.slice(0, 1)), 1234)).toHaveProperty("value");
    expect(readShareHistory(note(rows.slice(0, 1)), 1233)).toHaveProperty("reason");
    expect(readShareHistory(note([["2021年4月1日", "Ａ種優先株式 100", "普通株式 900\nＡ種優先株式 100", "－"]]), 1000)).toHaveProperty("reason");
  });
});

describe("reading the buybacks a company decided on (JCE-420)", () => {
  const table = (label: string, limit: string[], before: string[], year: string[], left: string[]) => ({
    blocks: [{ type: "table", rows: [["区分", "株式数（株）", "価額の総額（千円）"], [label, ...limit], ["当事業年度前における取得自己株式", ...before], ["当事業年度における取得自己株式", ...year], ["残存決議株式の総数及び価額の総額", ...left]] }],
  });
  const LABEL = "取締役会（2025年７月11日）での決議状況\n（取得期間　2025年７月31日～2026年１月31日）";

  it("keeps a decision whose purchases and remainder add up to its limit", () => {
    expect(readBuybacks(table(LABEL, ["（上限）600,000", "（上限）1,000,000"], ["－", "－"], ["502,800", "999,950"], ["97,200", "49"]))).toEqual({
      value: [{ by: "board", decided: "2025-07-11", from: "2025-07-31", to: "2026-01-31", limit: { shares: 600_000, yen: 1_000_000_000 }, before: { shares: 0, yen: 0 }, year: { shares: 502_800, yen: 999_950_000 } }],
    });
  });

  it("takes 「－」 for the remainder as a closed decision, but never more than the limit", () => {
    expect(readBuybacks(table(LABEL, ["600,000", "1,000,000"], ["－", "－"], ["500,000", "900,000"], ["－", "－"]))).toHaveProperty("value");
    expect(readBuybacks(table(LABEL, ["600,000", "1,000,000"], ["－", "－"], ["700,000", "900,000"], ["－", "－"]))).toHaveProperty("reason");
  });

  it("is left out when the sums or the period do not hold", () => {
    expect(readBuybacks(table(LABEL, ["800,000", "1,000,000"], ["－", "－"], ["800,000", "900,000"], ["800,000", "100,000"]))).toHaveProperty("reason");
    expect(readBuybacks(table("取締役会（2025年10月30日）での決議状況（取得期間2026年10月31日～2025年3月31日）", ["10", "10"], ["－", "－"], ["10", "10"], ["－", "－"]))).toHaveProperty("reason");
  });
});

describe("reading the main sites (JCE-421)", () => {
  const HEAD = [[["事業所名\n(所在地)", 1, 2], ["設備の内容", 1, 2], ["帳簿価額(百万円)", 3, 1], ["従業員数\n(名)", 1, 2]], ["建物", "土地\n(面積㎡)", "合計"]];
  const note = (...rows: unknown[][]) => ({ blocks: [{ type: "table", rows: [...HEAD, ...rows] }] });

  it("orders the sites by book value and leaves areas, totals and wrapped addresses out of the way", () => {
    expect(readFacilities(note(["本社\n(東京都\n千代田区)", "事務所", "100", "－\n(－)", "100", "387\n(60)"], ["燕工場\n(新潟県燕市)", "〃", "300", "85\n(257,967)", "386", "－"], ["合計", "", "400", "85", "486", "387"]), 1_000_000_000)).toEqual({
      value: { items: [{ company: null, where: "燕工場 (新潟県燕市)", what: "事務所", book: 386_000_000, employees: null }, { company: null, where: "本社 (東京都千代田区)", what: "事務所", book: 100_000_000, employees: 387 }], count: 2 },
    });
  });

  it("is left out when a row does not add up, exceeds the total assets, or holds a rent", () => {
    expect(readFacilities(note(["本社", "事務所", "100", "50", "250", "1"]), 1_000_000_000)).toHaveProperty("reason");
    expect(readFacilities(note(["本社", "事務所", "100", "50", "150", "1"]), 100_000_000)).toHaveProperty("reason");
    expect(readFacilities(note(["本社", "事務所 (年間賃借料 150百万円)", "100", "50", "150", "1"]), 1_000_000_000)).toHaveProperty("reason");
  });
});
