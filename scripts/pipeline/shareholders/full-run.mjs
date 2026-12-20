/**
 * The extractor over the whole cached pool (JCE-326 仮) — READ ONLY on company entries and the document cache; writes
 * one file per company in the shape of `shareholdersFileSchema` and a summary of counts, both outside the repository.
 *
 *   node scripts/pipeline/shareholders/full-run.mjs --companies <dir> --out <dir> [--cache <dir>]
 *
 * Each company's newest 有報 whose type=5 CSV is in the cache; the type=1 inline XBRL is read only when it is the same
 * filing's (an older filing's 関係会社 would be a different year's table). One company at a time, nothing kept in
 * memory but counts. The summary's distributions are of printed ratios as printed — counting only, nothing computed
 * from them is written to any file.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_CACHE, extractShareholders, readAsrCsv, readAffiliatesHtml, cellText } from "./extract-shareholders.mjs";
import { shareholdersFileSchema } from "./schema.mjs";

const args = process.argv.slice(2);
const opt = (/** @type {string} */ n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const companiesDir = opt("--companies"), outDir = opt("--out"), cache = opt("--cache") ?? DEFAULT_CACHE;
if (!companiesDir || !outDir) { console.error("usage: full-run.mjs --companies <dir> --out <dir> [--cache <dir>]"); process.exit(2); }
mkdirSync(join(outDir, "companies"), { recursive: true });

const NOT_APPLICABLE = /該当事項は(ありません|ない|無い)/;
/** @param {Record<string, number>} o @param {string} k */
const inc = (o, k, by = 1) => { o[k] = (o[k] ?? 0) + by; };
const rate = (/** @type {number} */ a, /** @type {number} */ b) => (b ? Math.round((a / b) * 10000) / 10000 : null);
/** 10-point bins of a printed percent, by its integer part — a string comparison of digits, no arithmetic on ratios. */
const bin = (/** @type {string} */ percent) => { const i = Number(percent.split(".")[0]); const lo = Math.min(90, i - (i % 10)); return `${lo}〜${lo + 10}`; };
function quantiles(/** @type {number[]} */ xs) {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return null;
  const q = (/** @type {number} */ p) => s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))];
  return { n: s.length, min: s[0], p10: q(0.1), p25: q(0.25), median: q(0.5), p75: q(0.75), p90: q(0.9), max: s[s.length - 1] };
}

const t0 = Date.now();
const s = {
  companies: 0, written: 0,
  periodEndYears: /** @type {Record<string, number>} */ ({}),
  source: { filedAt: 0, amendments: 0, amendsDocIdNotTagged: 0, filedAtMatchesEntryPublishedAt: 0, filedAtDiffersFromEntryPublishedAt: 0, entryHasNoPublishedAt: 0, ixbrlSameFiling: 0, ixbrlOnlyOlderFiling: 0, filedAtDiffers: /** @type {{ companyId: string, docId: string, filedAt: string, entryPublishedAt: string }[]} */ ([]) },
  acquired: { majorShareholders: 0, majorTotal: 0, ownership: 0, affiliates: 0 },
  major: { ranksSeen: 0, kept: 0, dropped: 0, dropReasons: /** @type {Record<string, number>} */ ({}), ratioChecked: 0, ratioFoundInTextBlock: 0, rowsPerCompany: /** @type {Record<string, number>} */ ({}) },
  ownership: { shareClassTables: 0, multiClassCompanies: 0, rows: 0, fields: { shareholders: 0, units: 0, ratio: 0 }, instants: /** @type {Record<string, number>} */ ({}) },
  affiliates: {
    ixbrlFound: 0, notApplicableIxbrl: 0, noTargetTable: 0, tables: 0, targetTables: 0, dataRows: 0, kept: 0, dropped: 0, labelRows: 0, summaryRows: 0,
    dropReasons: /** @type {Record<string, number>} */ ({}),
    fields: { address: 0, capital: 0, business: 0, votingMultiColumn: 0, relation: 0 },
    relations: /** @type {Record<string, number>} */ ({}),
    csvTextBlock: { present: 0, notApplicable: 0, absent: 0 },
  },
  ratios: { rank1: /** @type {Record<string, number>} */ ({}), top10Total: /** @type {Record<string, number>} */ ({}), rank1Values: /** @type {number[]} */ ([]), top10TotalValues: /** @type {number[]} */ ([]), outOfRange: 0 },
  failures: /** @type {Record<string, number>} */ ({}),
};

for (const f of readdirSync(companiesDir).filter((f) => f.endsWith(".json")).sort()) {
  const c = JSON.parse(readFileSync(join(companiesDir, f), "utf8"));
  const yuho = (c.sources ?? []).filter((/** @type {any} */ x) => /^yuho-/.test(x.id) && /S100[0-9A-Z]{4}/.test(x.url ?? ""))
    .map((/** @type {any} */ x) => ({ docId: x.url.match(/S100[0-9A-Z]{4}/)[0], publishedAt: x.publishedAt ?? "" }))
    .sort((/** @type {any} */ a, /** @type {any} */ b) => b.publishedAt.localeCompare(a.publishedAt));
  const doc = yuho.find((/** @type {any} */ y) => existsSync(join(cache, `${y.docId}-5.zip`)));
  if (!doc) continue;
  s.companies++;
  const fail = (/** @type {string} */ why) => inc(s.failures, why);
  if (existsSync(join(cache, `${doc.docId}-1.zip`))) s.source.ixbrlSameFiling++;
  else if (yuho.some((/** @type {any} */ y) => existsSync(join(cache, `${y.docId}-1.zip`)))) s.source.ixbrlOnlyOlderFiling++;

  const x = extractShareholders({ companyId: c.id, docId: doc.docId, cache });
  if (!x.csvFound) { fail("CSVが読めない"); continue; }
  if (!x.file) { fail(`スキーマ不合格: ${(x.error ?? "").replace(/\d+/g, "N")}`); continue; }
  const file = x.file;
  // Re-parse what is written, so a file on disk is exactly a schema-valid one.
  writeFileSync(join(outDir, "companies", `${c.id}.json`), `${JSON.stringify(shareholdersFileSchema.parse(file), null, 2)}\n`);
  s.written++;
  inc(s.periodEndYears, file.source.periodEnd.slice(0, 4));
  if (file.source.amendsDocId !== undefined) s.source.amendments++;
  if (file.source.amendsDocId === null) s.source.amendsDocIdNotTagged++;
  if (file.source.filedAt) {
    s.source.filedAt++;
    if (!doc.publishedAt) s.source.entryHasNoPublishedAt++;
    else if (doc.publishedAt === file.source.filedAt) s.source.filedAtMatchesEntryPublishedAt++;
    else {
      s.source.filedAtDiffersFromEntryPublishedAt++;
      s.source.filedAtDiffers.push({ companyId: c.id, docId: doc.docId, filedAt: file.source.filedAt, entryPublishedAt: doc.publishedAt });
    }
  } else fail("提出日がCSVのファイル名から読めない");

  // 大株主
  if (x.major) {
    s.major.ranksSeen += x.major.ranksSeen;
    s.major.dropped += x.major.dropped;
    for (const [k, v] of Object.entries(x.major.dropReasons ?? {})) inc(s.major.dropReasons, k, v);
    if (x.major.printedCheck) { s.major.ratioChecked += x.major.printedCheck.checked; s.major.ratioFoundInTextBlock += x.major.printedCheck.found; }
  }
  const m = file.majorShareholders;
  if (m) {
    s.acquired.majorShareholders++;
    s.major.kept += m.rows.length;
    inc(s.major.rowsPerCompany, String(m.rows.length));
    for (const r of m.rows) if (Number(r.ratio.percent) < 0 || Number(r.ratio.percent) > 100) s.ratios.outOfRange++;
    const first = m.rows.find((r) => r.rank === 1);
    if (first) { inc(s.ratios.rank1, bin(first.ratio.percent)); s.ratios.rank1Values.push(Number(first.ratio.percent)); }
    if (m.total) {
      s.acquired.majorTotal++;
      if (Number(m.total.ratio.percent) > 100) s.ratios.outOfRange++;
      inc(s.ratios.top10Total, bin(m.total.ratio.percent));
      s.ratios.top10TotalValues.push(Number(m.total.ratio.percent));
    }
  } else {
    const rows = readAsrCsv(join(cache, `${doc.docId}-5.zip`))?.rows ?? [];
    const names = rows.filter((r) => /NameMajorShareholders$/.test(r["要素ID"] ?? ""));
    fail(names.length ? "大株主: 当期・基準日以外のコンテキストでのみ付番" : "大株主: 数値・氏名タグなし");
  }

  // 所有者別
  if (file.ownership) {
    s.acquired.ownership++;
    if (file.ownership.length > 1) s.ownership.multiClassCompanies++;
    for (const t of file.ownership) {
      s.ownership.shareClassTables++;
      inc(s.ownership.instants, t.instant);
      for (const r of t.rows) {
        s.ownership.rows++;
        if (r.shareholders !== null) s.ownership.fields.shareholders++;
        if (r.units !== null) s.ownership.fields.units++;
        if (r.ratio !== null) {
          s.ownership.fields.ratio++;
          if (Number(r.ratio.percent) > 100) s.ratios.outOfRange++;
        }
      }
    }
  } else {
    const rows = readAsrCsv(join(cache, `${doc.docId}-5.zip`))?.rows ?? [];
    fail(rows.some((r) => /ShareholdingByShareholderCategoryTextBlock|DistributionOfOwnershipAmongShareholdersTextBlock/.test(r["要素ID"] ?? ""))
      ? "所有者別: テキストブロックのみ（数値タグなし）" : "所有者別: タグなし");
  }

  // 関係会社 — the CSV text block says whether the filing has any; only the inline XBRL gives the table.
  if (x.affiliatesBlockFound) {
    s.affiliates.csvTextBlock.present++;
    const rows = readAsrCsv(join(cache, `${doc.docId}-5.zip`))?.rows ?? [];
    const block = rows.find((r) => /OverviewOfAffiliatedEntitiesTextBlock$/.test(r["要素ID"] ?? ""))?.["値"] ?? "";
    if (NOT_APPLICABLE.test(block.replace(/\s+/g, "")) && block.replace(/\s+/g, "").length < 200) s.affiliates.csvTextBlock.notApplicable++;
  } else s.affiliates.csvTextBlock.absent++;
  if (!x.htmlFound) { fail("関係会社: 同じ有報のtype=1（インラインXBRL）がキャッシュにない"); continue; }
  s.affiliates.ixbrlFound++;
  const st = /** @type {NonNullable<typeof x.affiliateStats>} */ (x.affiliateStats);
  for (const k of /** @type {const} */ (["tables", "targetTables", "dataRows", "kept", "dropped", "labelRows", "summaryRows"])) s.affiliates[k] += st[k];
  for (const [k, v] of Object.entries(st.dropReasons)) inc(s.affiliates.dropReasons, k, v);
  if (!st.targetTables) {
    const html = readAffiliatesHtml(join(cache, `${doc.docId}-1.zip`)) ?? "";
    if (NOT_APPLICABLE.test(cellText(html))) s.affiliates.notApplicableIxbrl++;
    else { s.affiliates.noTargetTable++; fail("関係会社: 表の見出しが特定できない"); }
  }
  if (file.affiliates) {
    s.acquired.affiliates++;
    for (const a of file.affiliates) {
      if (a.address) s.affiliates.fields.address++;
      if (a.capital) s.affiliates.fields.capital++;
      if (a.business) s.affiliates.fields.business++;
      if (a.voting.length > 1) s.affiliates.fields.votingMultiColumn++;
      if (a.relation) s.affiliates.fields.relation++;
      inc(s.affiliates.relations, a.relationLabel ?? "(印字なし・不明)");
    }
  } else if (st.targetTables) fail("関係会社: 表はあるが全行破棄");
}

const n = s.companies;
const { rank1Values, top10TotalValues, ...ratioBins } = s.ratios;
const summary = {
  generatedAt: new Date().toISOString(),
  note: "集計のみ。キャッシュのみ（ネットワーク取得なし）。割合は有報の印字値（XBRL値の小数点移動のみ）。分布は印字値の数え上げで、登録値ではない。大株主の住所は保持しない。",
  companiesDir, cache,
  seconds: Math.round((Date.now() - t0) / 1000),
  ...s,
  ratios: {
    ...ratioBins,
    rank1Quantiles: quantiles(rank1Values),
    top10TotalQuantiles: quantiles(top10TotalValues),
    note: "rank1＝第1位株主の所有割合（印字）、top10Total＝【大株主の状況】の計の行の所有割合（印字・タグがある会社のみ）。階級は整数部で10ポイント刻み、90〜100は100を含む。",
  },
  rates: {
    written: rate(s.written, n),
    filedAt: rate(s.source.filedAt, n),
    majorShareholders: rate(s.acquired.majorShareholders, n),
    majorTotal: rate(s.acquired.majorTotal, n),
    majorRankDropped: rate(s.major.dropped, s.major.ranksSeen),
    majorRatioFoundInTextBlock: rate(s.major.ratioFoundInTextBlock, s.major.ratioChecked),
    ownership: rate(s.acquired.ownership, n),
    ownershipFields: Object.fromEntries(Object.entries(s.ownership.fields).map(([k, v]) => [k, rate(v, s.ownership.rows)])),
    affiliatesOverPool: rate(s.acquired.affiliates, n),
    ixbrlAvailable: rate(s.affiliates.ixbrlFound, n),
    affiliatesOverIxbrl: rate(s.acquired.affiliates, s.affiliates.ixbrlFound),
    affiliatesOverIxbrlExcludingNotApplicable: rate(s.acquired.affiliates, s.affiliates.ixbrlFound - s.affiliates.notApplicableIxbrl),
    affiliateRowsDropped: rate(s.affiliates.dropped, s.affiliates.dataRows),
    affiliateFields: Object.fromEntries(Object.entries(s.affiliates.fields).map(([k, v]) => [k, rate(v, s.affiliates.kept)])),
  },
};
writeFileSync(join(outDir, "summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
console.log(JSON.stringify({ companies: n, written: s.written, seconds: summary.seconds, rates: summary.rates, failures: s.failures }, null, 2));
