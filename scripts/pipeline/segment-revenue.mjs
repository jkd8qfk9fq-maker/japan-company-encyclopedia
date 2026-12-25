/**
 * Revenue by business, transcribed from the segment note's XBRL (JCE-038) — not typed by an agent.
 *
 * The segment note tags each reportable segment's 外部顧客への売上高 (J-GAAP `jpcrp_cor:RevenuesFromExternalCustomers`,
 * IFRS `jpigp_cor:RevenueFromExternalCustomersIFRS`) in a context named after the filer's own segment member
 * (checked against real filings, 2026-11-09). The member's name is English; its Japanese name is in the filing's
 * label linkbase, and THAT is what is matched against the entry's businesses — exactly, after removing a trailing
 * 「事業」「セグメント」「部門」 — so a business gets an amount only when the filing calls the segment by its name.
 *
 * Two checks keep a wrong set out: the reportable members must add up to the filing's own ReportableSegmentsMember
 * total (a product-axis or regional member mixed in would not), and every member with an amount must map to a
 * different business. Anything else is no table, never a partial or guessed one. US GAAP filers do not tag these.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cacheDir, downloadDocument } from "../research/edinet.mjs";

/**
 * The three spellings seen in real filings (2026-11-09): J-GAAP RevenuesFromExternalCustomers, IFRS
 * RevenueFromExternalCustomersIFRS (アイシン) and SalesToExternalCustomersIFRS (AGC).
 */
const ELEMENT = /^(?:jpcrp_cor|jpigp_cor):(?:Revenues?From|SalesTo)ExternalCustomers(?:IFRS)?$/;
/**
 * The taxonomy's own その他 members: outside the reportable segments (most filers), or inside them (愛知製鋼 FY2025
 * tags its その他 as OtherReportableSegmentsMember, counted in the reportable total).
 */
const OTHER = "OperatingSegmentsNotIncludedInReportableSegmentsAndOtherRevenueGeneratingBusinessActivitiesMember";
const OTHER_REPORTABLE = "OtherReportableSegmentsMember";
/** A filer's own member in a context id: `jpcrp030000-asr_E01163-000` + `ConstructionAnd…Member`. */
const FILER_MEMBER = /^(jpcrp\d{6}-[a-z]{3}_[A-Z]\d{5}-\d{3})([A-Za-z0-9]+Member)$/;

const amountOf = (/** @type {string} */ v) => {
  const s = String(v).replace(/,/g, "").trim();
  if (/^[－\-—]$/.test(s) || s === "") return 0;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
};

/**
 * One year's external revenue per segment member, as tagged — the current year (`CurrentYearDuration`) or the
 * prior year's column of the same note (`Prior1YearDuration`, JCE-097). Null when the filing tags none, or when
 * the members do not add up to its own total.
 * @param {Record<string, string>[]} rows the type=5 CSV rows
 * @param {string} [period] the duration context of the year to read
 * @returns {{ label: string, items: { member: string, other: boolean, amount: number }[] } | null}
 */
export function segmentRevenueFacts(rows, period = "CurrentYearDuration") {
  const elements = [...new Set(rows.map((r) => r["要素ID"]).filter((e) => ELEMENT.test(e ?? "")))];
  for (const element of elements) {
    const facts = memberFacts(rows, element, period);
    if (facts) return { label: facts.label.replace(/[（(]IFRS[)）]/g, "").trim() || "外部顧客への売上高", items: facts.items };
  }
  return null;
}

/**
 * One element's values per segment member for one year, held to the same rules as the revenue table: every member
 * tagged once, and the members adding up (within the note's rounding) to the filing's own reportable or overall total.
 * Shared by the revenue table and the segment profit block (JCE-110), so both read members the same way.
 * @param {Record<string, string>[]} rows
 * @param {string} element the full element id, e.g. jppfs_cor:OperatingIncome
 * @param {string} period
 * @returns {{ label: string, items: { member: string, other: boolean, amount: number }[] } | null}
 */
export function memberFacts(rows, element, period = "CurrentYearDuration", strict = false) {
  const head = new RegExp(`^${period}(_|$)`);
  const strip = new RegExp(`^${period}_?`);
  {
    const tagged = rows.filter((r) => r["要素ID"] === element && head.test(r["コンテキストID"] ?? ""));
    if (tagged.length === 0) return null;
    /** @type {Map<string, Set<number | null>>} */
    const byContext = new Map();
    for (const r of tagged) {
      const context = r["コンテキストID"].replace(strip, "");
      if (!byContext.has(context)) byContext.set(context, new Set());
      // strict (segment profit, JCE-110): a 「－」 is "not presented", not zero — read as zero, an all-dash column
      // closes against a dash total (キッコーマン's 税引前利益 by segment) and would print 0.0% margins.
      const raw = String(r["値"] ?? "").trim();
      byContext.get(context)?.add(strict && (raw === "" || /^[－\-—]$/.test(raw)) ? null : amountOf(r["値"]));
    }
    const one = (/** @type {string} */ context) => {
      const values = byContext.get(context);
      return values && values.size === 1 ? [...values][0] : null;
    };
    const items = [];
    for (const context of byContext.keys()) {
      const match = FILER_MEMBER.exec(context);
      if (!match && context !== OTHER && context !== OTHER_REPORTABLE) continue;
      const amount = one(context);
      if (amount === null) return null; // tagged twice with different values: no table rather than a pick
      items.push({ member: match ? `${match[1]}_${match[2]}` : context, other: !match, amount });
    }
    const reportable = items.filter((i) => !i.other || i.member === OTHER_REPORTABLE);
    if (reportable.length === 0) return null;
    // Checked against whichever total the filing prints: the reportable segments' (A&Aマテリアル), or the one that
    // includes その他 (AGC prints only that). Each figure is rounded to the note's unit, so the members may miss the
    // total by one unit each (A&A FY2025: 23,067 + 22,575 against a printed 45,643百万円); a member from another axis
    // would miss by far more.
    const sum = (/** @type {{ amount: number }[]} */ list) => list.reduce((s, i) => s + i.amount, 0);
    const checks = [
      [one("ReportableSegmentsMember"), reportable],
      [one("TotalOfReportableSegmentsAndOthersMember"), items],
    ].filter(([total]) => total !== null && total !== undefined);
    if (checks.length === 0) return null;
    const fits = checks.some(([total, list]) => {
      const unit = [.../** @type {any[]} */ (list).map((i) => i.amount), total].every((a) => a % 1_000_000 === 0) ? 1_000_000 : 1_000;
      return Math.abs(sum(/** @type {any[]} */ (list)) - /** @type {number} */ (total)) <= unit * /** @type {any[]} */ (list).length;
    });
    if (!fits) return null;
    return { label: (tagged[0]["項目名"] ?? "").trim(), items };
  }
}

/** The measures filers tag segment profit with, as found in real filings (2026-11-24 probe: ADEKA, アキレス, AGS, SUBARU). */
const SEGMENT_PROFIT_ELEMENTS = ["jppfs_cor:OperatingIncome", "jppfs_cor:OrdinaryIncome", "jpigp_cor:OperatingProfitLossIFRS", "jpigp_cor:ProfitLossBeforeTaxIFRS"];
/** The segment's own sales including inter-segment sales — the base a segment's profit is earned on. */
const SEGMENT_SALES_ELEMENTS = ["jppfs_cor:NetSales", "jppfs_cor:OperatingRevenue1", "jpigp_cor:RevenueIFRS"];

/**
 * Segment profit and the segment's own sales for one year (JCE-110 第3段階), or the reason there are none. Exactly one
 * profit element and one sales element must be tagged per member and close against the filing's own total; two
 * candidates that both close (a filer tagging 営業利益 and 経常利益 per segment) is ambiguous and gives nothing.
 * @param {Record<string, string>[]} rows
 * @param {string} [period]
 */
export function segmentProfitFacts(rows, period = "CurrentYearDuration") {
  const pick = (elements) => {
    const found = elements.map((e) => memberFacts(rows, e, period, true)).filter((f) => f !== null);
    return found.length === 1 ? found[0] : found.length === 0 ? { problem: "none" } : { problem: "ambiguous" };
  };
  const profit = pick(SEGMENT_PROFIT_ELEMENTS);
  if ("problem" in profit) return { problem: profit.problem === "none" ? "セグメント利益が無いか、合計と一致しない" : "セグメント利益の要素が複数ある" };
  const sales = pick(SEGMENT_SALES_ELEMENTS);
  if ("problem" in sales) return { problem: sales.problem === "none" ? "セグメントの売上高が無いか、合計と一致しない" : "セグメントの売上高の要素が複数ある" };
  return { profit, sales };
}

/**
 * Capex by segment as the segment note tags it (JCE-110, Q3), in the order a filer's note is read: the J-GAAP note's
 * 有形固定資産及び無形固定資産の増加額, the IFRS note's 非流動資産の増加額 (an instant fact), then 設備投資等の概要's own
 * per-segment table. The first that is tagged for every member and closes against the filing's total is taken; a dash
 * is "not presented", as for segment profit. `label` is the printed item, shortened to what a reader recognises.
 */
const SEGMENT_CAPEX_ELEMENTS = [
  { element: "jpcrp_cor:IncreaseInPropertyPlantAndEquipmentAndIntangibleAssets", period: "CurrentYearDuration", label: "有形固定資産及び無形固定資産の増加額" },
  { element: "jpigp_cor:AdditionsToNonCurrentAssetsIFRS", period: "CurrentYearInstant", label: "非流動資産の増加額" },
  { element: "jpcrp_cor:CapitalExpendituresOverviewOfCapitalExpendituresEtc", period: "CurrentYearDuration", label: "設備投資額" },
];

/**
 * The entry's `segmentRevenue.capex`, or the reason there is none — every business of the revenue table covered, and
 * at least one amount above zero (an all-zero column is a note that does not allocate capex at all).
 * @param {Record<string, string>[]} rows
 * @param {Map<string, string>} labels
 * @param {{ id: string, name: string, shortName?: string }[]} businesses
 * @param {{ items: { businessId: string }[] }} revenue
 */
export function segmentCapexBlock(rows, labels, businesses, revenue) {
  for (const candidate of SEGMENT_CAPEX_ELEMENTS) {
    const facts = memberFacts(rows, candidate.element, candidate.period, true);
    if (!facts) continue;
    const mapped = mapSegmentsToBusinesses(facts, labels, businesses);
    if ("problem" in mapped) return { problem: `設備投資: ${mapped.problem}` };
    const byId = new Map(mapped.items.map((i) => [i.businessId, i.amount]));
    const items = [];
    for (const { businessId } of revenue.items) {
      const amount = byId.get(businessId);
      if (amount === undefined) return { problem: `事業 ${businessId} の設備投資がない` };
      if (amount < 0) return { problem: `事業 ${businessId} の設備投資が負` };
      items.push({ businessId, amount });
    }
    if (!items.some((i) => i.amount > 0)) return { problem: "事業別の設備投資がすべて0" };
    return { label: candidate.label, items };
  }
  return { problem: "事業別の設備投資が無いか、合計と一致しない" };
}

/**
 * The entry's `segmentRevenue.profit` (JCE-110), or the reason there is none: every business of the revenue table gets
 * its segment's profit and own sales, or nothing is stored — never a partial set beside a full revenue table.
 * @param {ReturnType<typeof segmentProfitFacts>} facts
 * @param {Map<string, string>} labels member id → Japanese name (memberLabels)
 * @param {{ id: string, name: string, shortName?: string }[]} businesses
 * @param {{ items: { businessId: string }[] }} revenue the entry's segmentRevenue
 */
export function segmentProfitBlock(facts, labels, businesses, revenue) {
  if ("problem" in facts) return { problem: facts.problem };
  const profit = mapSegmentsToBusinesses(facts.profit, labels, businesses);
  if ("problem" in profit) return { problem: `利益: ${profit.problem}` };
  const sales = mapSegmentsToBusinesses(facts.sales, labels, businesses);
  if ("problem" in sales) return { problem: `売上: ${sales.problem}` };
  const salesOf = new Map(sales.items.map((i) => [i.businessId, i.amount]));
  const profitOf = new Map(profit.items.map((i) => [i.businessId, i.amount]));
  const items = [];
  for (const { businessId } of revenue.items) {
    const p = profitOf.get(businessId);
    const s = salesOf.get(businessId);
    if (p === undefined || s === undefined) return { problem: `事業 ${businessId} の利益または売上がない` };
    if (s <= 0) return { problem: `事業 ${businessId} の売上が正でない` };
    items.push({ businessId, profit: p, sales: s });
  }
  const label = facts.profit.label.replace(/[（(]IFRS[)）]/g, "").replace(/又は.*$/, "").replace(/（△.*?）$/, "").trim();
  return { label: label || "セグメント利益", items };
}

/**
 * Japanese standard labels of a filing's own elements, by element id, from its label linkbase (*_lab.xml).
 * @param {string[]} documents the linkbase files' text
 */
export function memberLabels(documents) {
  /** @type {Map<string, string>} */
  const labels = new Map();
  const attrs = (/** @type {string} */ tag) => Object.fromEntries([...tag.matchAll(/([\w:.-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
  for (const text of documents) {
    const locs = new Map(); // xlink:label → element id
    for (const m of text.matchAll(/<(?:[\w-]+:)?loc\b[^>]*>/g)) {
      const a = attrs(m[0]);
      if (a["xlink:href"] && a["xlink:label"]) locs.set(a["xlink:label"], a["xlink:href"].split("#")[1]);
    }
    const resources = new Map(); // xlink:label → text, standard role in Japanese only
    for (const m of text.matchAll(/<(?:[\w-]+:)?label\b([^>]*)>([^<]*)<\/(?:[\w-]+:)?label>/g)) {
      const a = attrs(m[1]);
      const role = a["xlink:role"] ?? "http://www.xbrl.org/2003/role/label";
      if (role === "http://www.xbrl.org/2003/role/label" && (a["xml:lang"] ?? "ja") === "ja") resources.set(a["xlink:label"], m[2].trim());
    }
    for (const m of text.matchAll(/<(?:[\w-]+:)?labelArc\b[^>]*>/g)) {
      const a = attrs(m[0]);
      const id = locs.get(a["xlink:from"]);
      const label = resources.get(a["xlink:to"]);
      if (id && label && !labels.has(id)) labels.set(id, label);
    }
  }
  return labels;
}

/** The label linkbase files of an extracted type=1 zip. */
export function labelDocuments(/** @type {string} */ extractedDir) {
  const publicDoc = join(extractedDir, "XBRL", "PublicDoc");
  if (!existsSync(publicDoc)) return [];
  return readdirSync(publicDoc).filter((f) => /_lab\.xml$/.test(f)).map((f) => readFileSync(join(publicDoc, f), "utf8"));
}

const normalize = (/** @type {string | undefined} */ s) =>
  (s ?? "").normalize("NFKC").replace(/\s+/g, "").replace(/(事業|セグメント|部門)$/, "");

/**
 * The entry's `segmentRevenue` items: each tagged member matched by its Japanese name to one top-level business.
 * @param {{ items: { member: string, other: boolean, amount: number }[] }} facts
 * @param {Map<string, string>} labels
 * @param {{ id: string, name: string, shortName?: string }[]} businesses
 * @returns {{ items: { businessId: string, amount: number }[] } | { problem: string }}
 */
export function mapSegmentsToBusinesses(facts, labels, businesses) {
  const used = new Set();
  const items = [];
  for (const fact of facts.items) {
    const name = fact.other ? "その他" : labels.get(fact.member);
    if (!name) return { problem: `セグメント ${fact.member} の日本語名がラベルにない` };
    const business = businesses.find((b) => normalize(b.name) === normalize(name) || (b.shortName && normalize(b.shortName) === normalize(name)));
    if (!business) {
      if (fact.amount === 0) continue;
      return { problem: `セグメント「${name}」に当たる事業がない` };
    }
    if (used.has(business.id)) return { problem: `事業「${business.name}」に2つのセグメントが当たる` };
    used.add(business.id);
    items.push({ businessId: business.id, amount: fact.amount });
  }
  return items.length > 0 ? { items } : { problem: "対応する事業がない" };
}

const DOMESTIC = new Set(["日本", "本邦", "国内", "国内(日本)"]);
const UNIT = { 百万円: 1_000_000, 千円: 1_000, 円: 1 };

/**
 * 地域ごとの情報 (売上高) from a note's text, in yen: `{ label, items: [{ region, domestic, amount }] }`, or null.
 *
 * EDINET's CSV gives the note as text with the table cells run together — 「日本2,175,2162,316,889米国…合計4,896,104
 * 5,117,764」 (アイシン FY2025): a region name, then the prior and the current year's figure. Read that way, a misread
 * is likely, so nothing is returned unless the regions add up to the printed 合計 AND the 合計 is the consolidated
 * revenue the entry already has (`revenueYen`, from the five-year table). A note that omits the table (「本邦の外部顧客
 * への売上高が…90％を超えるため、記載を省略」) gives null: the share is then not computable, and is not estimated.
 * @param {string} text the note (an IFRS geographical-areas block, or the J-GAAP segment note that contains it)
 * @param {number | null} revenueYen
 */
export function regionalRevenueFromText(text, revenueYen) {
  return regionalTableClosedBy合計(text, revenueYen) ?? regionalTableClosedByRevenue(text, revenueYen) ?? regionalTableAcross(text, revenueYen);
}

/** What a 地域 table calls the measure or its total; printed in front of the first region or as the total row's name. */
const MEASURE = "(?:外部顧客(?:への|に対する|からの|向け))?(?:連結)?(?:売上高|売上収益|営業収益|収益|金額)";
const TOTAL_ROW = new RegExp(`^(?:${MEASURE})?(?:連結)?(?:合計|総計|計)$|^${MEASURE}(?:合計)?$`);
/** Rows that add up other rows (日立 prints 「海外売上収益」 under its regions). */
const SUBTOTAL = new RegExp(`^(?:海外|国外)(?:${MEASURE})?(?:合計|計)?$|^小計$`);

/**
 * The same table where the total is not a row named 合計 right after 「単位：」 (JCE-345): トヨタ heads it 「金額：百万円」,
 * ソニー and クボタ close it with 「計」, 日立 with the revenue line's own name after a subtotal, 三菱商事 puts the unit in
 * the column heads. The anchor is the consolidated revenue the entry already has: a total row printing exactly it,
 * preceded by rows with the same number of columns that add up to it in EVERY column — the prior year's column has to
 * close as well, so a misread row cannot pass by chance. The other refusals are the first reader's: a region printed
 * twice, no single domestic row, a table that is left out.
 * @param {string} text
 * @param {number | null} revenueYen
 */
function regionalTableClosedByRevenue(text, revenueYen) {
  if (!text || !revenueYen) return null;
  const flat = readableNote(text);
  // 花王 and SBI print the unit as a bare column head (「百万円百万円」), without 「単位：」.
  const unitMatch = /(百万円|千円)|[(:](円)/.exec(flat);
  if (!unitMatch) return null;
  const unit = UNIT[/** @type {keyof typeof UNIT} */ (unitMatch[1] ?? unitMatch[2])];
  // What stands in front of the first region: column heads ending in a unit or a date, a colon, the measure's name.
  const heading = new RegExp(`^(?:[年月]|日(?!本))*(?:${MEASURE})?`);
  const cleaned = (/** @type {string} */ name) =>
    name.replace(/^.*[。:]/, "").replace(/^.*(?:百万円|千円)\)?/, "").replace(/^.*(?:円|日|月|年度?)\)/, "").replace(/^\)+/, "").replace(heading, "")
      // 富士通 prints 「海外」 as a heading with no figure of its own, run together with the first region under it.
      .replace(new RegExp(`^海外(?!の|そ|(?:${MEASURE})?(?:合計|計)?$)`), "").replace(/\(注\)$/, "");
  const rows = [...flat.matchAll(/([^\d,△▲]+)(?:(?<=\(注\))\d)?((?:\d{1,3}(?:,\d{3})+|\d{1,3}(?!\d))+)/g)].map((m) => ({
    region: cleaned(m[1]),
    name: m[1].replace(/^[)]+/, ""),
    // 「米州(注)2」 runs its note number into the first figure (帝人); the columns below still have to add up.
    values: [...m[2].matchAll(/\d{1,3}(?:,\d{3})*/g)].map((n) => Number(n[0].replace(/,/g, ""))),
  }));
  for (let end = 2; end < rows.length; end++) {
    const total = rows[end].values;
    if (total.length < 2 || !TOTAL_ROW.test(rows[end].name) || Math.abs(/** @type {number} */ (total.at(-1)) * unit - revenueYen) > unit) continue;
    let start = end;
    while (start > 0 && rows[start - 1].values.length === total.length && !TOTAL_ROW.test(rows[start - 1].name)) start--;
    const own = rows.slice(start, end).filter((row) => !/^[(]?うち/.test(row.region));
    const split = own.filter((row) => !SUBTOTAL.test(row.region));
    // 日本 and 海外 alone (SBI): 海外 adds up nothing above it, so it is the other region, not a subtotal.
    const regions = split.length === 1 && own.length === 2 ? own : split;
    if (regions.length < 2 || regions.some((row) => row.region === "" || row.region.length > 20)) continue;
    if (new Set(regions.map((row) => row.region)).size !== regions.length) continue;
    // Each figure is rounded to the unit: one unit per row, in every column.
    if (total.some((sum, col) => Math.abs(regions.reduce((acc, row) => acc + row.values[col], 0) - sum) > regions.length)) continue;
    if (regions.filter((row) => DOMESTIC.has(row.region)).length !== 1) continue;
    return { items: regions.map((row) => ({ region: row.region, domestic: DOMESTIC.has(row.region), amount: /** @type {number} */ (row.values.at(-1)) * unit })) };
  }
  return null;
}

/** The note without what only interrupts its figures: circled numbers, 「(うち：ドイツ)」 with its bracketed figures (マキタ), note marks in heads. */
function readableNote(/** @type {string} */ text) {
  // A circled number starts the next table (「50,684,952②非流動資産」); NFKC would turn it into one more digit.
  return text.replace(/[①-⑳]/g, "。").normalize("NFKC").replace(/\s+/g, "")
    .replace(/\(うち[^()\d]*\)/g, "").replace(/\(\d{1,3}(?:,\d{3})*\)(?=[\d(])|(?<=\d)\(\d{1,3}(?:,\d{3})+\)/g, "")
    .replace(/\(注\)\d(?=[^\d,])/g, "");
}

/**
 * Region names a horizontal table's column heads are split by. The note runs them together (日本製鉄: 「日本海外合計北米アジア
 * その他」), so only heads that these names consume completely are read; an unknown name means no table, not a guess.
 */
const PLACE = [
  "日本", "本邦", "国内", "海外", "北米", "北中南米", "北南米", "中南米", "南米", "中米", "米州", "米国", "アメリカ合衆国", "アメリカ", "カナダ", "メキシコ", "ブラジル",
  "欧州", "欧米", "ヨーロッパ", "英国", "イギリス", "ドイツ", "フランス", "イタリア", "スペイン", "スイス", "オランダ", "ロシア", "トルコ", "東南アジア", "東アジア", "北東アジア", "アジアパシフィック",
  "アジア", "ASEAN", "中国", "台湾", "韓国", "大韓民国", "香港", "タイ", "タイ王国", "ベトナム", "インドネシア", "インド", "シンガポール", "マレーシア", "フィリピン", "バングラデシュ",
  "ミャンマー", "オセアニア", "大洋州", "オーストラリア", "豪州", "中近東", "中東", "アフリカ",
].sort((a, b) => b.length - a.length).join("|");
/** Only an area has a rest of its own: 「アジアその他」 is a head, 「中国その他アジア」 is 中国 and その他アジア (メルフ). */
const AREA = "(?:アジア|米|米州|欧州|ヨーロッパ|オセアニア|中東|アフリカ)";
const HEAD = new RegExp(`^(?:連結合計|連結計|合計|総計|計|その他(?:の?(?:地域|国|海外))?|(?:その他の?)?(?:${PLACE})(?:[・、/](?:${PLACE}))*(?:(?<=${AREA})その他|他|等)?(?:\\((?:${PLACE})(?:・(?:${PLACE}))*(?:を)?除く\\))?)$`);
const COLUMN_TOTAL = new Set(["連結合計", "連結計", "合計", "総計", "計"]);

/** Every way to read the text as a row of heads; 「アジアその他その他」 is two heads or three, and only the figures tell. */
function splitColumnHeads(/** @type {string} */ text) {
  /** @type {string[][]} */
  const found = [];
  const walk = (/** @type {string} */ rest, /** @type {string[]} */ heads) => {
    if (rest === "") { found.push(heads); return; }
    // A note has a handful of columns; anything longer is prose that happens to begin with a place.
    if (heads.length >= 20 || found.length > 500) return;
    for (let n = 1; n <= Math.min(rest.length, 20); n++) if (HEAD.test(rest.slice(0, n))) walk(rest.slice(n), [...heads, rest.slice(0, n)]);
  };
  walk(text, []);
  return found;
}

/**
 * Every way to cut a run of figures into numbers as they are printed (「4,80448057,515」 is 4,804 / 480 / 57,515). A figure
 * under a thousand carries no comma to show where it ends, so the cut is settled by the sums, never by position alone.
 * Only cuts into at most `most` figures (the number of heads) are followed: without that limit a plain seven-column row
 * already has thousands of them.
 */
function splitFigures(/** @type {string} */ run, /** @type {number} */ most) {
  /** @type {number[][]} */
  let partial = [[]];
  // Only a piece between two commas is in doubt: its first three digits belong to the figure before, the rest starts anew.
  const pieces = run.split(",");
  for (let i = 0; i < pieces.length; i++) {
    const head = i === 0 ? "" : pieces[i].slice(0, 3);
    const tail = i === 0 ? pieces[i] : pieces[i].slice(3);
    if (i > 0 && head.length < 3) return [];
    partial = partial.flatMap((done) => {
      const closed = i === 0 ? done : [...done.slice(0, -1), Number(`${done.at(-1)}${head}`)];
      return tail === "" ? [closed] : cutSmall(tail).map((cut) => [...closed, ...cut]);
    });
    // Every later piece longer than three digits opens at least one more figure.
    partial = partial.filter((p) => p.length + pieces.slice(i + 1).filter((piece) => piece.length > 3).length <= most);
    if (partial.length === 0 || partial.length > 5000) return [];
    // A figure that a comma continues cannot be 0.
    if (i < pieces.length - 1) partial = partial.filter((p) => /** @type {number} */ (p.at(-1)) > 0);
  }
  return partial;
}

/** A run of digits without a comma, cut into figures of one to three digits with no leading zero. */
function cutSmall(/** @type {string} */ digits) {
  if (digits === "") return [[]];
  /** @type {number[][]} */
  const cuts = [];
  for (let n = 1; n <= Math.min(3, digits.length); n++) {
    const piece = digits.slice(0, n);
    if (n > 1 && piece.startsWith("0")) break;
    for (const rest of cutSmall(digits.slice(n))) cuts.push([Number(piece), ...rest]);
  }
  return cuts;
}

/**
 * The table laid out across, one year each (JCE-345): regions as columns and one row of figures ending in the total
 * (ホンダ, and nearly every 日本基準 note), or 日本 and 海外 with 海外 broken down again (日本製鉄: 日本, 海外, its regions, 合計).
 * Read only when the heads split completely, there is one figure per head, the last figure is the consolidated revenue,
 * and the columns add up — for the two-level form both 日本＋海外＝合計 and 海外＝its regions. When more than one reading
 * passes all of that, none is taken.
 * @param {string} text
 * @param {number | null} revenueYen
 */
function regionalTableAcross(text, revenueYen) {
  if (!text || !revenueYen) return null;
  const flat = readableNote(text)
    // 三井物産 prints the unit under every head: 「日本(百万円)シンガポール(百万円)…」.
    .replace(/(?:[^\d()。]+\((?:百万円|千円)\)){3,}/g, (run) => `(${run.includes("百万円") ? "百万円" : "千円"})${run.replace(/\((?:百万円|千円)\)/g, "")}`);
  for (const m of flat.matchAll(/[(:](百万円|千円|円)\)((?:[^\d,()。]|\([^()\d]*除く\))+)([\d,]+)/g)) {
    const unit = UNIT[/** @type {keyof typeof UNIT} */ (m[1])];
    const names = m[2].replace(new RegExp(`${MEASURE}$`), "");
    /** @type {Map<string, { region: string, domestic: boolean, amount: number }[]>} */
    const readings = new Map();
    const headings = splitColumnHeads(names);
    for (const values of splitFigures(m[3], Math.max(0, ...headings.map((h) => h.length)))) {
      if (values.length < 3 || Math.abs(/** @type {number} */ (values.at(-1)) * unit - revenueYen) > unit) continue;
      for (const heads of headings.filter((h) => h.length === values.length)) {
        const items = settledColumns(heads, values);
        if (items) readings.set(JSON.stringify(items), items.map((r) => ({ region: r.region, domestic: DOMESTIC.has(r.region), amount: r.amount * unit })));
      }
    }
    if (readings.size === 1) return { items: /** @type {{ region: string, domestic: boolean, amount: number }[]} */ ([...readings.values()][0]) };
  }
  return null;
}

/** The regions of one reading, or null when anything does not add up. */
function settledColumns(/** @type {string[]} */ heads, /** @type {number[]} */ values) {
  if (heads.filter((h) => COLUMN_TOTAL.has(h)).length !== 1) return null;
  const total = /** @type {number} */ (values.at(-1));
  const names = heads.filter((h) => !COLUMN_TOTAL.has(h));
  // A plain その他 closes the regions; read earlier it is the front half of 「その他アジア」 (メルフ).
  if (names.includes("その他") && names.at(-1) !== "その他") return null;
  let regions = names.map((region, i) => ({ region, amount: values[i] }));
  const sum = (/** @type {{ amount: number }[]} */ list) => list.reduce((acc, r) => acc + r.amount, 0);
  if (names.includes("海外")) {
    // Its place in the figures is known only when it stands right after the domestic column.
    if (names[1] !== "海外") return null;
    const overseas = regions[1].amount;
    const parts = regions.slice(2);
    if (Math.abs(regions[0].amount + overseas - total) > 2) return null;
    if (parts.length > 0) {
      if (Math.abs(sum(parts) - overseas) > parts.length) return null;
      regions = [regions[0], ...parts];
    }
  } else if (!COLUMN_TOTAL.has(/** @type {string} */ (heads.at(-1)))) return null;
  if (regions.length < 2 || new Set(regions.map((r) => r.region)).size !== regions.length) return null;
  if (Math.abs(sum(regions) - total) > regions.length) return null;
  if (regions.filter((r) => DOMESTIC.has(r.region)).length !== 1) return null;
  return regions;
}

/**
 * The table as アイシン and AGC print it: 「単位：」, the regions, 「合計」.
 * @param {string} text
 * @param {number | null} revenueYen
 */
function regionalTableClosedBy合計(text, revenueYen) {
  if (!text || !revenueYen) return null;
  const flat = text.normalize("NFKC").replace(/\s+/g, "");
  // The first heading: revenue comes before 非流動資産 in the note (AGC's says 「地域別」 for both). The J-GAAP note's
  // prior-year table is cut off before this is called (regionalNoteOf starts at the last 「地域ごとの情報」).
  const headings = ["地域ごとの情報", "地域に関する情報", "地域別"].map((h) => flat.indexOf(h)).filter((i) => i !== -1);
  const from = headings.length > 0 ? Math.min(...headings) : 0;
  const unitMatch = /単位:?(百万円|千円|円)/.exec(flat.slice(from));
  if (!unitMatch) return null;
  const unit = UNIT[/** @type {keyof typeof UNIT} */ (unitMatch[1])];
  const start = from + unitMatch.index + unitMatch[0].length;
  const end = flat.indexOf("合計", start);
  if (end === -1) return null;
  const numbers = (/** @type {string} */ blob) => [...blob.matchAll(/\d{1,3}(?:,\d{3})*/g)].map((m) => Number(m[0].replace(/,/g, "")));
  const totalBlob = /^合計([\d,]+)/.exec(flat.slice(end));
  if (!totalBlob) return null;
  const total = numbers(totalBlob[1]).at(-1);
  const rows = [...flat.slice(start, end).matchAll(/([^\d,()（）△\-－]+?)([\d,]+)(?=[^\d,]|$)/g)]
    .map((m) => ({ region: m[1].replace(/^[)）]/, ""), values: numbers(m[2]) }))
    // Column headings carry dates (「自2025年4月1日」), which read as rows of small numbers; a region row's figures
    // are the table's columns, so a row whose count differs from the 合計 row's is not a region.
    .filter((r) => r.values.length === numbers(totalBlob[1]).length && !/^[自至年月日期]+$/.test(r.region))
    .filter((r) => !/^[(（]?うち/.test(r.region));
  if (rows.length < 2 || total === undefined) return null;
  // A region printed twice (「その他」 under アジア and under 米州) is a two-level table read flat: the amounts may add
  // up, but which その他 is which is lost. No table rather than an ambiguous one.
  if (new Set(rows.map((r) => r.region)).size !== rows.length) return null;
  const current = rows.map((r) => ({ region: r.region, amount: /** @type {number} */ (r.values.at(-1)) }));
  const sum = current.reduce((s, r) => s + r.amount, 0);
  if (Math.abs(sum - total) > rows.length) return null; // each figure is rounded to the unit: one unit per row
  if (Math.abs(total * unit - revenueYen) > unit) return null;
  const domestic = current.filter((r) => DOMESTIC.has(r.region));
  if (domestic.length !== 1) return null;
  return { items: current.map((r) => ({ region: r.region, domestic: DOMESTIC.has(r.region), amount: r.amount * unit })) };
}

/**
 * The text 地域ごとの情報 is read from: IFRS filers tag it as its own block; J-GAAP filers print it inside the segment
 * note, from its last 「地域ごとの情報」 (the current year's) on. Kept short so the pack does not carry the whole note.
 * @param {Record<string, string>[]} rows
 */
export function regionalNoteOf(rows) {
  const current = rows.filter((r) => /^CurrentYear/.test(r["コンテキストID"] ?? ""));
  const own = current.find((r) => /InformationAboutGeographicalAreas\w*TextBlock$/.test(r["要素ID"] ?? ""));
  if (own) return String(own["値"]).slice(0, 6000);
  const note = current.find((r) => /NotesSegmentInformation\w*TextBlock$/.test(r["要素ID"] ?? ""));
  if (!note) return null;
  const text = String(note["値"]);
  // The heading, not a later sentence that names it (KPPグループ: 「地域ごとの情報（2）有形固定資産」の組替え).
  const headings = [...text.matchAll(/地域ごとの情報(?=\s*(?:[(（]?\s*[1１①]|売上|営業収益|経常収益|前|当|本邦))/g)];
  const at = headings.at(-1)?.index ?? text.lastIndexOf("地域ごとの情報");
  return at === -1 ? null : text.slice(at, at + 6000);
}

/**
 * Why an entry has no 地域別の売上, from the same note (JCE-351): the filing says sales at home are over 90% (or nearly all)
 * and omits the table, says there are none abroad, points to another note, or prints a table this code cannot read.
 * Only what the sales paragraph itself says counts; 有形固定資産 has its own omission, with its own reason.
 * @param {string | null} note
 * @returns {"mostly-home" | "home-only" | "other-note" | "unread" | "no-note"}
 */
export function regionalAbsence(note) {
  const flat = (note ?? "").replace(/[①-⑳]/g, "。").normalize("NFKC").replace(/\s+/g, "");
  if (flat === "") return "no-note";
  const end = flat.search(/(?:\(\d\)|。)(?:当社グループの所在地域別に分析した)?(?:有形固定資産|非流動資産)/);
  const sales = (end > 0 ? flat.slice(0, end) : flat).slice(0, 700);
  // A printed table (figures with commas) is a table, whatever the sentences around it say.
  if (/\d,\d{3}/.test(sales)) return "unread";
  // First: 「本邦の…90％を超え、…非流動資産はほぼ全てが本邦」 (JMDC) speaks of all only for the assets.
  if (/(?:本邦|国内|日本)[^。]*(?:90%|9割|10分の9|大部分|大半|ほとんど|重要性が?(?:乏し|な))[^。]*/.test(sales)) return "mostly-home";
  if (/(?:本邦|日本|国内)以外[^。]*(?:ない|ありません|無い|なく)|(?:全て|すべて)(?:が)?(?:本邦|日本|国内)|(?:国内|本邦|日本)[^。]*すべてである/.test(sales)) return "home-only";
  if (/「?(?:注記|\d+\.|報告セグメント|収益の分解)[^。]*(?:記載|同一|参照|とおり)/.test(sales)) return "other-note";
  return "unread";
}

/**
 * The entry's `segmentRevenue` for its newest year, or null. `facts` carries each member's Japanese name already
 * (`name`), as packs and drafts store it.
 * @param {{ label: string, items: { member: string, other: boolean, amount: number, name?: string | null }[] } | null | undefined} facts
 * @param {{ id: string, name: string, shortName?: string }[]} businesses
 * @param {{ fiscalYear: string, periodEnd: string, revenue: number | null }} year
 * @param {string} sourceId
 */
export function segmentRevenueBlock(facts, businesses, year, sourceId) {
  if (!facts || businesses.length < 2) return null;
  const labels = new Map(facts.items.filter((i) => i.name).map((i) => [i.member, /** @type {string} */ (i.name)]));
  const mapped = mapSegmentsToBusinesses(facts, labels, businesses);
  if ("problem" in mapped) return null;
  // The segments must measure the revenue line the entry shows. When they add up to more than it, the note is on a
  // wider basis (第一生命: segments on 経常収益 against 保険料等収入; retailers whose segments add rental income to
  // 売上高), and printing them as 「外部顧客への売上高」 beside that revenue would mislead: no table.
  const sum = mapped.items.reduce((total, i) => total + i.amount, 0);
  if (year.revenue == null || sum > year.revenue + 1_000_000 * mapped.items.length) return null;
  return { fiscalYear: year.fiscalYear, periodEnd: year.periodEnd, label: facts.label, items: mapped.items, sourceIds: [sourceId], locator: "【セグメント情報】" };
}

/**
 * The entry's `regionalRevenue` for its newest year, or null.
 * @param {string | null | undefined} note from regionalNoteOf
 * @param {{ fiscalYear: string, periodEnd: string, revenue: number | null, revenueLabel?: string }} year
 * @param {string} sourceId
 */
export function regionalRevenueBlock(note, year, sourceId) {
  const parsed = note ? regionalRevenueFromText(note, year.revenue) : null;
  if (!parsed) return null;
  return {
    fiscalYear: year.fiscalYear,
    periodEnd: year.periodEnd,
    label: year.revenueLabel ?? "売上高",
    items: parsed.items,
    sourceIds: [sourceId],
    locator: "【関連情報】（地域ごとの情報）",
  };
}

/**
 * What the entry says about regional revenue: the table, or the filing's own reason for printing none (JCE-351), or
 * neither — a table this code cannot read, or no note, is this site's gap and is never given a reason.
 * @param {string | null | undefined} note
 * @param {{ fiscalYear: string, periodEnd: string, revenue: number | null, revenueLabel?: string }} year
 * @param {string} sourceId
 */
export function regionalFields(note, year, sourceId) {
  const block = regionalRevenueBlock(note, year, sourceId);
  if (block) return { regionalRevenue: block };
  const reason = regionalAbsence(note ?? null);
  if (reason === "unread" || reason === "no-note") return {};
  return { regionalRevenueAbsence: { fiscalYear: year.fiscalYear, periodEnd: year.periodEnd, reason, sourceIds: [sourceId], locator: "【関連情報】（地域ごとの情報）" } };
}

/** Segment facts with each member's Japanese name attached, as packs and drafts store them. */
export function namedSegmentFacts(/** @type {Record<string, string>[]} */ rows, /** @type {string[]} */ labelDocs, /** @type {string} */ period = "CurrentYearDuration") {
  const facts = segmentRevenueFacts(rows, period);
  if (!facts) return null;
  const labels = memberLabels(labelDocs);
  return { label: facts.label, items: facts.items.map((i) => ({ ...i, name: i.other ? "その他" : (labels.get(i.member) ?? null) })) };
}

/**
 * The financial record a segment year's prior column belongs to (JCE-097): the record immediately before the
 * segment year, ending a normal twelve months earlier. A gap outside 340–400 days means a year is missing
 * between them or a fiscal-year change sits in between, and the filing's prior column is then not that
 * record's year — no prior block rather than a difference across two different filings' years.
 * @param {{ fiscalYear: string, periodEnd: string }[]} financials
 * @param {string} periodEnd the segment year's period end
 */
export function priorRecordFor(financials, periodEnd) {
  const sorted = [...financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  const at = sorted.findIndex((r) => r.periodEnd === periodEnd);
  if (at <= 0) return null;
  const prev = sorted[at - 1];
  const gapDays = (Date.parse(periodEnd) - Date.parse(prev.periodEnd)) / 86_400_000;
  return gapDays >= 340 && gapDays <= 400 ? prev : null;
}

/**
 * The entry's `segmentRevenue.previous` from the prior column of the same filing, or null. The same
 * all-or-nothing rules as the current year's block: every tagged member must map to a business, and the
 * members must fit within the prior year's revenue line — a partial prior set is never stored.
 * @param {{ items: { member: string, other: boolean, amount: number, name?: string | null }[] } | null | undefined} priorFacts
 * @param {{ id: string, name: string, shortName?: string }[]} businesses
 * @param {{ fiscalYear: string, periodEnd: string, revenue: number | null }} priorYear
 * @returns {{ fiscalYear: string, periodEnd: string, items: { businessId: string, amount: number }[] } | null}
 */
export function segmentRevenuePreviousBlock(priorFacts, businesses, priorYear) {
  if (!priorFacts || businesses.length < 2) return null;
  const labels = new Map(priorFacts.items.filter((i) => i.name).map((i) => [i.member, /** @type {string} */ (i.name)]));
  const mapped = mapSegmentsToBusinesses(priorFacts, labels, businesses);
  if ("problem" in mapped) return null;
  const sum = mapped.items.reduce((total, i) => total + i.amount, 0);
  if (priorYear.revenue == null || sum > priorYear.revenue + 1_000_000 * mapped.items.length) return null;
  return { fiscalYear: priorYear.fiscalYear, periodEnd: priorYear.periodEnd, items: mapped.items };
}

/** The label linkbases of a filing (its type=1 zip, which the five-year table's dates already download). */
export async function labelDocumentsFor(/** @type {string} */ docID) {
  const zip = await downloadDocument(docID, 1);
  if (!zip) return [];
  const dir = `${zip}-extracted`;
  if (!existsSync(dir)) {
    if (readFileSync(zip).subarray(0, 2).toString("latin1") !== "PK") return [];
    mkdirSync(dir, { recursive: true });
    execFileSync("unzip", ["-o", "-q", zip, "-d", dir]);
  }
  return labelDocuments(dir);
}

/**
 * A freshly built revenue table with the profit and the capex of the same businesses from the same filing (JCE-408).
 * Each is all or nothing; a block that cannot be read is left out, never carried over from the year before.
 * @param {Record<string, string>[]} rows
 * @param {string[]} labelDocs
 * @param {any[]} businesses
 * @param {any} revenue
 */
export function withSegmentDetails(rows, labelDocs, businesses, revenue) {
  if (revenue.items.length < 2) return revenue;
  const labels = memberLabels(labelDocs);
  const profit = segmentProfitBlock(segmentProfitFacts(rows), labels, businesses, revenue);
  const capex = segmentCapexBlock(rows, labels, businesses, revenue);
  return { ...revenue, ...("problem" in profit ? {} : { profit }), ...("problem" in capex ? {} : { capex }) };
}

/** The label linkbases a run has already unpacked; none when they are not there. @param {string} docID */
export function cachedLabelDocuments(docID) {
  const dir = join(cacheDir(), "documents", `${docID}-1.zip-extracted`);
  return existsSync(dir) ? labelDocuments(dir) : [];
}
