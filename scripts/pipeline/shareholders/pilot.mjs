/**
 * The extractor's pilot measurement (JCE-326 仮) — READ ONLY: company entries and the local document cache in, one
 * aggregate JSON out. Counts and rates only; no shareholder name is written.
 *
 *   node scripts/pipeline/shareholders/pilot.mjs --companies <dir> --out <file> [--cache <dir>] [--all]
 *
 * The sample: each company's newest 有報 found in the cache, drawn evenly across primary industry × revenue tercile.
 * Sample A (50) needs both the CSV and the inline XBRL, so every part is measured on the same companies; sample B (200)
 * needs the CSV only and measures the CSV parts on a wider spread of filings. --all also runs the whole pool once and
 * records what each part yields and how long it took — the basis for estimating a full run.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_CACHE, extractShareholders, readAsrCsv, readAffiliatesHtml, cellText } from "./extract-shareholders.mjs";

const args = process.argv.slice(2);
const opt = (/** @type {string} */ n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const companiesDir = opt("--companies"), outFile = opt("--out"), cache = opt("--cache") ?? DEFAULT_CACHE;
if (!companiesDir || !outFile) { console.error("usage: pilot.mjs --companies <dir> --out <file> [--cache <dir>]"); process.exit(2); }

// ------------------------------------------------------------------------------------------------------- the pool
const pool = [];
for (const f of readdirSync(companiesDir).filter((f) => f.endsWith(".json")).sort()) {
  const c = JSON.parse(readFileSync(join(companiesDir, f), "utf8"));
  const yuho = (c.sources ?? []).filter((/** @type {any} */ s) => /^yuho-/.test(s.id) && /S100[0-9A-Z]{4}/.test(s.url ?? ""))
    .map((/** @type {any} */ s) => ({ docId: s.url.match(/S100[0-9A-Z]{4}/)[0], publishedAt: s.publishedAt ?? "" }))
    .sort((/** @type {any} */ a, /** @type {any} */ b) => b.publishedAt.localeCompare(a.publishedAt));
  const csv = yuho.find((/** @type {any} */ y) => existsSync(join(cache, `${y.docId}-5.zip`)));
  if (!csv) continue;
  const both = yuho.find((/** @type {any} */ y) => existsSync(join(cache, `${y.docId}-5.zip`)) && existsSync(join(cache, `${y.docId}-1.zip`)));
  const fin = [...(c.financials ?? [])].sort((a, b) => (b.periodEnd ?? "").localeCompare(a.periodEnd ?? ""))[0];
  pool.push({
    id: c.id,
    industry: c.industries?.find((/** @type {any} */ i) => i.primary)?.industryId ?? c.industries?.[0]?.industryId ?? "unknown",
    revenue: typeof fin?.revenue === "number" ? fin.revenue : null,
    csvDocId: csv.docId,
    bothDocId: both?.docId ?? null,
  });
}
const revenues = pool.map((p) => p.revenue).filter((r) => r !== null).sort((a, b) => a - b);
const cut = [revenues[Math.floor(revenues.length / 3)], revenues[Math.floor((2 * revenues.length) / 3)]];
const sizeOf = (/** @type {number | null} */ r) => (r === null ? "unknown" : r < cut[0] ? "small" : r < cut[1] ? "mid" : "large");

/** Round-robin over industry × size strata, alphabetical inside each — the same pool always gives the same sample. */
function stratified(/** @type {typeof pool} */ from, /** @type {number} */ n) {
  /** @type {Map<string, typeof pool>} */
  const strata = new Map();
  for (const p of from) {
    const k = `${p.industry}|${sizeOf(p.revenue)}`;
    strata.set(k, [...(strata.get(k) ?? []), p]);
  }
  const queues = [...strata.values()];
  const out = [];
  while (out.length < n && queues.some((q) => q.length)) for (const q of queues) if (q.length && out.length < n) out.push(/** @type {any} */ (q.shift()));
  return out;
}

const sampleA = stratified(pool.filter((p) => p.bothDocId), 50).map((p) => ({ ...p, docId: /** @type {string} */ (p.bothDocId) }));
const inA = new Set(sampleA.map((p) => p.id));
const sampleB = stratified(pool.filter((p) => !inA.has(p.id)), 200).map((p) => ({ ...p, docId: p.csvDocId }));

// ---------------------------------------------------------------------------------------------------- measuring
const rate = (/** @type {number} */ a, /** @type {number} */ b) => (b ? Math.round((a / b) * 10000) / 10000 : null);
function distribution(/** @type {number[]} */ xs) {
  const s = [...xs].sort((a, b) => a - b);
  const q = (/** @type {number} */ p) => s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))];
  /** @type {Record<string, number>} */
  const histogram = {};
  for (const x of s) histogram[x] = (histogram[x] ?? 0) + 1;
  return { n: s.length, min: s[0], p25: q(0.25), median: q(0.5), p75: q(0.75), max: s[s.length - 1], histogram };
}

function measure(/** @type {{ id: string, docId: string, industry: string, revenue: number | null }[]} */ sample, /** @type {boolean} */ withAffiliates) {
  const t0 = Date.now();
  const r = {
    companies: sample.length,
    strata: { industries: new Set(sample.map((p) => p.industry)).size, size: /** @type {Record<string, number>} */ ({}) },
    periodEndYears: /** @type {Record<string, number>} */ ({}),
    acquired: { majorShareholders: 0, majorTotal: 0, ownership: 0, affiliates: 0 },
    major: { ranksSeen: 0, kept: 0, dropped: 0, ratioFoundInTextBlock: 0, ratioChecked: 0, missCompanies: /** @type {{ missed: number, textBlockLength: number }[]} */ ([]), perCompany: /** @type {number[]} */ ([]) },
    ownership: { shareClassTables: 0, rows: 0, fields: { shareholders: 0, units: 0, ratio: 0 }, categoriesPresent: /** @type {Record<string, number>} */ ({}), absentByYear: /** @type {Record<string, number>} */ ({}) },
    affiliates: {
      htmlFound: 0, noTableNotApplicable: 0, noTargetTable: 0, tables: 0, targetTables: 0, dataRows: 0, kept: 0, dropped: 0, labelRows: 0, summaryRows: 0,
      dropReasons: /** @type {Record<string, number>} */ ({}),
      fields: { address: 0, capital: 0, business: 0, votingMultiColumn: 0, relation: 0 },
      relations: /** @type {Record<string, number>} */ ({}),
      perCompany: /** @type {number[]} */ ([]),
    },
    failures: /** @type {Record<string, number>} */ ({}),
    msPerCompany: 0,
  };
  const fail = (/** @type {string} */ why) => (r.failures[why] = (r.failures[why] ?? 0) + 1);
  for (const p of sample) {
    r.strata.size[sizeOf(p.revenue)] = (r.strata.size[sizeOf(p.revenue)] ?? 0) + 1;
    const x = extractShareholders({ companyId: p.id, docId: p.docId, cache });
    if (!x.csvFound) { fail("CSVが読めない"); continue; }
    if (x.error) fail(`スキーマ不合格: ${x.error.replace(/\d+/g, "N")}`);
    const year = x.file?.source.periodEnd.slice(0, 4) ?? readAsrCsv(join(cache, `${p.docId}-5.zip`))?.periodEnd?.slice(0, 4) ?? "unknown";
    r.periodEndYears[year] = (r.periodEndYears[year] ?? 0) + 1;
    const f = x.file;
    // major
    if (x.major) { r.major.ranksSeen += x.major.ranksSeen; r.major.dropped += x.major.dropped; }
    if (f?.majorShareholders) {
      r.acquired.majorShareholders++;
      r.major.kept += f.majorShareholders.rows.length;
      r.major.perCompany.push(f.majorShareholders.rows.length);
      if (f.majorShareholders.total) r.acquired.majorTotal++;
      if (x.major?.printedCheck) {
        const c = x.major.printedCheck;
        r.major.ratioChecked += c.checked;
        r.major.ratioFoundInTextBlock += c.found;
        if (c.found < c.checked) r.major.missCompanies.push({ missed: c.checked - c.found, textBlockLength: c.blockLength });
      }
    } else { r.major.perCompany.push(0); fail("大株主が取れない"); }
    // ownership
    if (f?.ownership) {
      r.acquired.ownership++;
      for (const t of f.ownership) {
        r.ownership.shareClassTables++;
        for (const row of t.rows) {
          r.ownership.rows++;
          r.ownership.categoriesPresent[row.category] = (r.ownership.categoriesPresent[row.category] ?? 0) + 1;
          if (row.shareholders !== null) r.ownership.fields.shareholders++;
          if (row.units !== null) r.ownership.fields.units++;
          if (row.ratio !== null) r.ownership.fields.ratio++;
        }
      }
    } else r.ownership.absentByYear[year] = (r.ownership.absentByYear[year] ?? 0) + 1;
    if (!withAffiliates) continue;
    // affiliates
    if (!x.htmlFound) { fail("関係会社テキストブロックがインラインXBRLにない"); r.affiliates.perCompany.push(0); continue; }
    r.affiliates.htmlFound++;
    const s = /** @type {NonNullable<typeof x.affiliateStats>} */ (x.affiliateStats);
    for (const k of /** @type {const} */ (["tables", "targetTables", "dataRows", "kept", "dropped", "labelRows", "summaryRows"])) r.affiliates[k] += s[k];
    for (const [k, v] of Object.entries(s.dropReasons)) r.affiliates.dropReasons[k] = (r.affiliates.dropReasons[k] ?? 0) + v;
    if (!s.targetTables) {
      const html = readAffiliatesHtml(join(cache, `${p.docId}-1.zip`)) ?? "";
      if (/該当事項は(ありません|ない)/.test(cellText(html))) r.affiliates.noTableNotApplicable++;
      else { r.affiliates.noTargetTable++; fail("関係会社の表の見出しが特定できない"); }
    }
    const list = f?.affiliates ?? [];
    r.affiliates.perCompany.push(list.length);
    for (const a of list) {
      if (a.address) r.affiliates.fields.address++;
      if (a.capital) r.affiliates.fields.capital++;
      if (a.business) r.affiliates.fields.business++;
      if (a.voting.length > 1) r.affiliates.fields.votingMultiColumn++;
      if (a.relation) r.affiliates.fields.relation++;
      r.affiliates.relations[a.relationLabel ?? "(印字なし・不明)"] = (r.affiliates.relations[a.relationLabel ?? "(印字なし・不明)"] ?? 0) + 1;
    }
  }
  r.msPerCompany = Math.round((Date.now() - t0) / sample.length);
  const n = sample.length;
  return {
    ...r,
    rates: {
      majorShareholders: rate(r.acquired.majorShareholders, n),
      majorTotal: rate(r.acquired.majorTotal, n),
      majorRankDropped: rate(r.major.dropped, r.major.ranksSeen),
      majorRatioFoundInTextBlock: rate(r.major.ratioFoundInTextBlock, r.major.ratioChecked),
      ownership: rate(r.acquired.ownership, n),
      ownershipFields: Object.fromEntries(Object.entries(r.ownership.fields).map(([k, v]) => [k, rate(v, r.ownership.rows)])),
      ...(withAffiliates && {
        affiliatesCompanies: rate(r.affiliates.perCompany.filter((x) => x > 0).length, n),
        affiliatesCompaniesExcludingNotApplicable: rate(r.affiliates.perCompany.filter((x) => x > 0).length, n - r.affiliates.noTableNotApplicable),
        affiliateRowsDropped: rate(r.affiliates.dropped, r.affiliates.dataRows),
        affiliateFields: Object.fromEntries(Object.entries(r.affiliates.fields).map(([k, v]) => [k, rate(v, r.affiliates.kept)])),
      }),
    },
    major: { ...r.major, perCompany: distribution(r.major.perCompany) },
    affiliates: withAffiliates ? { ...r.affiliates, perCompany: distribution(r.affiliates.perCompany) } : null,
  };
}

function poolWide() {
  const t0 = Date.now();
  const n = { companies: pool.length, schemaPassed: 0, majorShareholders: 0, ownership: 0, ixbrlInCache: 0, affiliates: 0, /** @type {Record<string, number>} */ errors: {} };
  for (const p of pool) {
    const x = extractShareholders({ companyId: p.id, docId: p.bothDocId ?? p.csvDocId, cache });
    if (x.file) n.schemaPassed++; else n.errors[x.error ?? "CSVなし"] = (n.errors[x.error ?? "CSVなし"] ?? 0) + 1;
    if (x.file?.majorShareholders) n.majorShareholders++;
    if (x.file?.ownership) n.ownership++;
    if (x.htmlFound) n.ixbrlInCache++;
    if (x.file?.affiliates) n.affiliates++;
  }
  return { ...n, seconds: Math.round((Date.now() - t0) / 1000), msPerCompany: Math.round((Date.now() - t0) / pool.length) };
}

const report = {
  generatedAt: new Date().toISOString(),
  note: "集計のみ。株主名・個人名は含まない。キャッシュのみ（ネットワーク取得なし）。割合は有報の印字値（XBRL値の小数点移動のみ、計算なし）。",
  pool: { companiesWithCsv: pool.length, companiesWithCsvAndIxbrl: pool.filter((p) => p.bothDocId).length, revenueTercileCutsYen: cut },
  sampleA: { definition: "CSV（type=5）とインラインXBRL（type=1）が両方キャッシュにある最新有報、業種×売上高三分位で層化50社", members: sampleA.map((p) => ({ id: p.id, docId: p.docId, industry: p.industry, size: sizeOf(p.revenue) })), result: measure(sampleA, true) },
  sampleB: { definition: "CSV（type=5）のみ、Aと重複なし、業種×売上高三分位で層化200社。CSV由来の部分（大株主・所有者別）だけを測る", result: measure(sampleB, false) },
  poolWide: args.includes("--all") ? poolWide() : null,
};
writeFileSync(outFile, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ a: report.sampleA.result.rates, b: report.sampleB.result.rates }, null, 2));
