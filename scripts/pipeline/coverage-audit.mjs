/**
 * Coverage audit (JCE-354): for every figure the site compares companies by, how many public companies have it, and why
 * the others do not. "Missing" is three different things, and mixing them misleads both readers and the next backfill:
 *
 *   absent — the filing was read and does not state it (a printed 「－」, or its own reason, JCE-351)
 *   na     — the filing's format has no such line (a bank's 営業利益, US-GAAP statements that carry no tags)
 *   gap    — this site has not got it: not read, or read and not accepted
 *
 * Only what an entry or a layer records decides between them; anything undecided is a gap. Layers kept beside the
 * entries (human-capital, shareholders, …) are read too — counting company JSON alone understated 人的資本 as 2%.
 *
 *   node scripts/pipeline/coverage-audit.mjs            prints the summary
 *   node scripts/pipeline/coverage-audit.mjs --write    also writes docs/quality/coverage.md and coverage-floor.json
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const DATA = join(process.cwd(), "src/data");
const json = (name) => JSON.parse(readFileSync(join(DATA, name), "utf8"));
const NOT_SALES = /経常収益|保険料等収入|保険収益/;

/** Everything one company's row needs, from the entry and the layers beside it. */
export function loadCoverageInput() {
  const shards = (prefix) => Object.assign({}, ...readdirSync(DATA).filter((f) => f.startsWith(prefix) && f.endsWith(".json")).map((f) => json(f).companies));
  const listed = new Set([
    ...json("released-with-notes.json").companies,
    ...json("released-with-printed-blanks.json").companies,
    ...json("released-figures-only.json").companies.map((c) => c.id),
  ]);
  const companies = readdirSync(join(DATA, "companies"))
    .filter((f) => f.endsWith(".json"))
    .map((f) => json(`companies/${f}`))
    .filter((c) => c.status.state === "published" || listed.has(c.id));
  return {
    companies,
    delisted: new Set(json("released-figures-only.json").companies.map((c) => c.id)),
    layers: {
      humanCapital: json("human-capital.json").companies,
      shareholders: shards("shareholders-"),
      businessDetail: shards("business-detail-"),
      headquarters: json("headquarters.json").companies,
      websites: json("websites.json").companies,
    },
  };
}

const latestOf = (c) => c.financials.reduce((a, b) => (b.periodEnd > a.periodEnd ? b : a));
const line = (lines, role) => lines?.find((l) => l.role === role && l.amount !== null) !== undefined;
const had = (value) => (value !== null && value !== undefined ? "have" : null);

/** @type {{ key: string, label: string, state: (c: any, layers: any, latest: any, statement: any) => "have" | "absent" | "na" | "gap" }[]} */
export const METRICS = [
  { key: "revenue", label: "売上高（最新期）", state: (_c, _l, y) => (NOT_SALES.test(y.revenueLabel ?? "") ? "na" : (had(y.revenue) ?? "gap")) },
  { key: "net-income", label: "純利益（最新期）", state: (_c, _l, y) => had(y.netIncome) ?? "gap" },
  { key: "net-assets", label: "純資産・総資産（最新期）", state: (_c, _l, y) => (y.netAssets !== null && y.totalAssets !== null ? "have" : "gap") },
  { key: "employees", label: "従業員数（最新期）", state: (_c, _l, y) => had(y.employees) ?? "gap" },
  { key: "five-years", label: "5期以上の財務", state: (c) => (c.financials.length >= 5 ? "have" : "gap") },
  { key: "ten-years", label: "10期以上の財務", state: (c) => (c.financials.length >= 10 ? "have" : "gap") },
  { key: "statements", label: "損益計算書・貸借対照表（最新期）", state: (_c, _l, y, s) => (s ? "have" : y.accountingStandard === "usgaap" ? "na" : "gap") },
  {
    key: "operating-income",
    label: "営業利益（最新期）",
    state: (_c, _l, y, s) => (line(s?.incomeStatement, "operating-income") ? "have" : NOT_SALES.test(y.revenueLabel ?? "") || y.accountingStandard === "usgaap" ? "na" : s ? "absent" : "gap"),
  },
  { key: "operating-cash-flow", label: "営業キャッシュ・フロー（最新期）", state: (_c, _l, y, s) => (line(s?.cashFlowStatement, "operating-cash-flow") ? "have" : y.accountingStandard === "usgaap" ? "na" : "gap") },
  { key: "overseas", label: "地域別の売上", state: (c) => (c.regionalRevenue ? "have" : c.regionalRevenueAbsence && c.regionalRevenueAbsence.reason !== "other-note" ? "absent" : "gap") },
  { key: "segments", label: "事業別の売上", state: (c) => (c.segmentRevenue ? "have" : c.businesses.length < 2 ? "na" : "gap") },
  { key: "segment-profit", label: "事業別の利益", state: (c) => (c.segmentRevenue?.profit ? "have" : c.businesses.length < 2 ? "na" : "gap") },
  { key: "research", label: "研究開発費", state: (c) => (c.researchAndDevelopment ? "have" : "gap") },
  { key: "salary", label: "平均年間給与", state: (c) => (c.workforce ? (had(c.workforce.averageAnnualSalary) ?? "absent") : "gap") },
  ...[
    ["age", "平均年齢", "averageAgeYears"],
    ["female-managers", "女性管理職比率", "femaleManagerRatio"],
    ["childcare-leave", "男性育児休業取得率", "maleChildcareLeaveRatio"],
    ["wage-gap", "男女の賃金の差異", "genderWageGapRatio"],
  ].map(([key, label, field]) => ({ key, label, state: (c, l) => (l.humanCapital[c.id] ? (had(l.humanCapital[c.id][field]) ?? "absent") : "gap") })),
  { key: "dividend", label: "1株当たり配当額", state: (c) => (c.shareFacts ? (had(c.shareFacts.dividendPerShare) ?? "absent") : "gap") },
  { key: "half-year", label: "半期の数値", state: (c) => (c.interimFinancials?.length ? "have" : "gap") },
  { key: "quarterly", label: "第1・第3四半期の数値", state: (c) => (c.quarterlyEarnings?.length ? "have" : "gap") },
  { key: "shareholders", label: "大株主", state: (c, l) => (l.shareholders[c.id] ? "have" : "gap") },
  { key: "relations", label: "企業間のつながり", state: (c) => (c.relatedCompanies.length > 0 ? "have" : "gap") },
  { key: "business-detail", label: "事業詳細（公式サイト）", state: (c, l) => (l.businessDetail[c.id] ? "have" : "gap") },
  { key: "corporate-number", label: "法人番号", state: (c) => (c.corporateNumber ? "have" : "gap") },
];

/** Counts per metric, overall and by primary industry. Pure. */
export function measureCoverage({ companies, layers }) {
  const empty = () => ({ have: 0, absent: 0, na: 0, gap: 0 });
  const metrics = Object.fromEntries(METRICS.map((m) => [m.key, empty()]));
  const industries = {};
  for (const c of companies) {
    const latest = latestOf(c);
    const statement = c.financialStatements?.find((s) => s.fiscalYear === latest.fiscalYear);
    const industry = c.industries.find((i) => i.primary)?.industryId ?? "unclassified";
    industries[industry] ??= { companies: 0, metrics: Object.fromEntries(METRICS.map((m) => [m.key, empty()])) };
    industries[industry].companies++;
    for (const m of METRICS) {
      const state = m.state(c, layers, latest, statement);
      metrics[m.key][state]++;
      industries[industry].metrics[m.key][state]++;
    }
  }
  return { companies: companies.length, metrics, industries };
}

/**
 * Share of the companies the figure can exist for: 対象外 and 記載なし are not the site's gap, so they are left out.
 * @param {{ have: number, absent: number, na: number, gap: number }} counts
 */
export const filled = ({ have, gap }) => (have + gap === 0 ? null : (have / (have + gap)) * 100);

/**
 * Entries whose own figures do not sit together. Each is a question for a person, never an automatic correction: a
 * holding company's first year or a merger can be exactly what the filing prints.
 * @param {any[]} companies
 * @returns {{ id: string, name: string, kind: string, detail: string }[]}
 */
export function findSuspects(companies) {
  const out = [];
  const add = (c, kind, detail) => out.push({ id: c.id, name: c.name, kind, detail });
  const numbers = new Map();
  for (const c of companies) {
    const sorted = [...c.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
    const revenueOf = (r) => sorted.find((f) => f.fiscalYear === r.fiscalYear)?.revenue;
    for (const [kind, block] of [["事業別の合計と売上高", c.segmentRevenue], ["地域別の合計と売上高", c.regionalRevenue]]) {
      const revenue = block && revenueOf(block);
      if (!revenue) continue;
      const share = block.items.reduce((sum, i) => sum + i.amount, 0) / revenue;
      if (share < 0.5 || share > 1.02) add(c, kind, `${block.fiscalYear}: ${(share * 100).toFixed(1)}%`);
    }
    const last = sorted.at(-1);
    if (last.netAssets !== null && last.totalAssets !== null && last.netAssets > last.totalAssets) add(c, "純資産が総資産より大きい", last.fiscalYear);
    if (c.corporateNumber) numbers.set(c.corporateNumber, [...(numbers.get(c.corporateNumber) ?? []), c]);
  }
  for (const [number, group] of numbers) if (group.length > 1) add(group[0], "同じ法人番号", `${number}: ${group.map((c) => c.id).join("、")}`);
  return out;
}

/**
 * Companies whose newest year ended more than 16 months ago: a yearly filing is due within 15 at the latest.
 * @param {any[]} companies
 * @param {string} today
 * @returns {{ id: string, name: string, periodEnd: string }[]}
 */
export function findStale(companies, today) {
  const limit = new Date(`${today}T00:00:00Z`);
  limit.setUTCMonth(limit.getUTCMonth() - 16);
  const cut = limit.toISOString().slice(0, 10);
  return companies.map((c) => ({ id: c.id, name: c.name, periodEnd: latestOf(c).periodEnd })).filter((c) => c.periodEnd < cut).sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
}

function report(result, suspects, stale, today) {
  const pct = (m) => (filled(m) === null ? "—" : `${filled(m).toFixed(1)}%`);
  const keys = ["statements", "operating-income", "operating-cash-flow", "overseas", "segments", "salary", "female-managers", "quarterly", "relations"];
  const label = Object.fromEntries(METRICS.map((m) => [m.key, m.label]));
  return [
    "# データの充足率",
    "",
    `\`npm run content:coverage\` が作る（手で書かない）。${today} 時点、公開 ${result.companies.toLocaleString("ja-JP")} 社。決め方は decisions JCE-354。`,
    "",
    "- **記載なし**: 有報を読んだが、その会社の有報に書かれていない。**対象外**: 会計基準や業種の様式に、その行がない。**未取得**: このサイトがまだ持っていない。",
    "- 充足率 = 登録あり ÷（登録あり + 未取得）。",
    "",
    "| 項目 | 登録あり | 記載なし | 対象外 | 未取得 | 充足率 |",
    "|---|--:|--:|--:|--:|--:|",
    ...METRICS.map((m) => { const v = result.metrics[m.key]; return `| ${m.label} | ${v.have} | ${v.absent} | ${v.na} | ${v.gap} | ${pct(v)} |`; }),
    "",
    "## 業界別",
    "",
    `| 業界 | 会社数 | ${keys.map((k) => label[k]).join(" | ")} |`,
    `|---|--:|${keys.map(() => "--:").join("|")}|`,
    ...Object.entries(result.industries).sort((a, b) => b[1].companies - a[1].companies).map(([id, v]) => `| ${id} | ${v.companies} | ${keys.map((k) => pct(v.metrics[k])).join(" | ")} |`),
    "",
    `## 確認したい値（${suspects.length}件）`,
    "",
    "登録値どうしの関係が普通でないもの。有報の印字どおりのこともあるため、自動では直さない。",
    "",
    ...suspects.map((s) => `- ${s.id}（${s.name}）: ${s.kind} — ${s.detail}`),
    "",
    `## 最新期が16か月より前の会社（${stale.length}社）`,
    "",
    "上場廃止として登録済みの会社は除く。残りは、上場廃止、決算期の変更、提出の遅れ、取り込み漏れのどれかで、理由の確認が必要。",
    "",
    ...stale.map((s) => `- ${s.id}（${s.name}）: ${s.periodEnd}`),
    "",
  ].join("\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const today = new Date().toISOString().slice(0, 10);
  const input = loadCoverageInput();
  const result = measureCoverage(input);
  const suspects = findSuspects(input.companies);
  const stale = findStale(input.companies.filter((c) => !input.delisted.has(c.id)), today);
  for (const m of METRICS) console.log(m.label.padEnd(20, "　"), JSON.stringify(result.metrics[m.key]), filled(result.metrics[m.key])?.toFixed(1) ?? "—");
  console.log(`確認したい値 ${suspects.length}件・最新期が古い会社 ${stale.length}社`);
  if (process.argv.includes("--write")) {
    writeFileSync("docs/quality/coverage.md", report(result, suspects, stale, today));
    const floor = Object.fromEntries(METRICS.map((m) => [m.key, result.metrics[m.key].have]));
    writeFileSync("docs/quality/coverage-floor.json", `${JSON.stringify(floor, null, 2)}\n`);
    // The same measurement for the public 「データの品質」 page (JCE-367).
    const shown = { measuredAt: today, companies: result.companies, metrics: METRICS.map((m) => ({ key: m.key, label: m.label, ...result.metrics[m.key] })) };
    writeFileSync("src/data/data-coverage.json", `${JSON.stringify(shown, null, 2)}\n`);
  }
}
