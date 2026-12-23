#!/usr/bin/env node
/**
 * 段階3（JCE-325）: type=1 キャッシュ全件への抽出展開。
 *
 * キャッシュにある type=1 zip のうち会社に紐付くものすべてに
 * extract-filing-texts.mjs の抽出・照合を適用し、会社別JSONと集計を書く。
 * 紐付けは (1) 会社JSON sources の docId（url の S100XXXX.pdf または docId 欄）、
 * (2) zip 内ファイル名の EDINETコード（会社JSON edinetCode）の順。
 * どちらでも紐付かない書類は会社別JSONを作らず、集計に理由を残す。
 * 提出日・期末・書類種別は zip 内ファイル名
 * （…_jpcrp030000-asr-001_E00792-000_2026-03-31_02_2026-08-31_ixbrl.htm）から取る。
 * 出典で紐付く書類では sources.publishedAt と全件一致することを実測済み（2026-12-21）。
 *
 * 保存する原文は抽出器の blocks そのまま（改変しない）。照合に通らなかった要素・
 * type=5 が無く照合できない要素も、status と理由付きで保存する — 表示可否の判断は
 * 別段で、このデータセット自体は表示に使わない。
 *
 * 機械検証（部分文字列）: 保存した段落・セルごとに、次の正規化の後で
 * type=1 原文（テキストブロックHTML）の部分文字列であることを確かめる。
 *   原文側: タグ（コメント含む）を除去 → 実体参照デコード → 空白類
 *           （ASCII空白・改行・タブ・U+00A0・U+3000・U+FEFF・U+200B 等の Unicode 空白）を全除去
 *   保存側: 実体参照デコード → 同じ空白類を全除去
 * 全角半角統一・NFKC はしない。段落・セル単位で見るのは、表のセル外の文字や
 * 画像など、保存しない部分が原文側に残りうるため（連結全体の一致は type=5 照合が担う）。
 *
 * CLI（キャッシュのみ。ネットワークには出ない）:
 *   node scripts/pipeline/filing-texts/expand-filing-texts.mjs \
 *     --cache <documents dir> --companies <companies dir> --out <output dir>
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  ISSUES_ELEMENT,
  RISKS_ELEMENT,
  extractFromCache,
  findTextBlock,
  normalizeForMatch,
} from "./extract-filing-texts.mjs";

const ELEMENTS = [
  ["issues", ISSUES_ELEMENT],
  ["risks", RISKS_ELEMENT],
];

// ---------------------------------------------------------------- 紐付け・書類メタ

/** zip 内ファイル名から書類種別・EDINETコード・期末・提出日を取る。取れなければ null。 */
export function parseFilingFileName(name) {
  const match = /_([a-z]+\d+)-([a-z]+)-\d+_(E\d{5})-\d+_(\d{4}-\d{2}-\d{2})_\d+_(\d{4}-\d{2}-\d{2})/.exec(name);
  if (!match) return null;
  return { taxonomy: match[1], form: match[2], edinetCode: match[3], periodEnd: match[4], submittedAt: match[5] };
}

function zipEntries(zip) {
  return execFileSync("unzip", ["-Z1", zip], { encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] })
    .split("\n")
    .filter(Boolean);
}

function zipRead(zip, entry) {
  return execFileSync("unzip", ["-p", zip, entry], { maxBuffer: 256 << 20, stdio: ["ignore", "pipe", "ignore"] });
}

/** 会社JSON群から docId→出典 と EDINETコード→会社 の索引を作る。 */
export function buildCompanyIndex(companiesDir) {
  const byDocId = new Map();
  const byEdinetCode = new Map();
  let companies = 0;
  for (const file of readdirSync(companiesDir).filter((name) => name.endsWith(".json")).sort()) {
    const company = JSON.parse(readFileSync(join(companiesDir, file), "utf8"));
    companies += 1;
    if (company.edinetCode) byEdinetCode.set(company.edinetCode, company.id);
    for (const source of company.sources ?? []) {
      const docIds = new Set();
      if (source.docId) docIds.add(source.docId);
      const fromUrl = /(S100[0-9A-Z]{4})\.pdf/.exec(source.url ?? "");
      if (fromUrl) docIds.add(fromUrl[1]);
      for (const docId of docIds) {
        if (!byDocId.has(docId)) byDocId.set(docId, { companyId: company.id, sourceId: source.id ?? null, publishedAt: source.publishedAt ?? null });
      }
    }
  }
  return { companies, byDocId, byEdinetCode };
}

// ---------------------------------------------------------------- 部分文字列検証・残課題スキャン

const TAG_LIKE = /<!--[\s\S]*?-->|<(\/?)([A-Za-z][\w.:-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/g;

/** テキストブロックHTMLを、タグ除去＋照合用正規化した平文にする（部分文字列検証の原文側）。 */
export function normalizedPlainTextOfHtml(html) {
  return normalizeForMatch(html.replace(TAG_LIKE, ""));
}

/**
 * 保存した段落・セルがすべて、原文HTMLの平文（上記正規化）の部分文字列か確かめる。
 * 空白だけのセルは検証対象から外す（正規化後に空になるため）。
 */
export function verifyBlocksSubstring(blocks, html) {
  const source = normalizedPlainTextOfHtml(html);
  let checked = 0;
  const failed = [];
  const check = (kind, text) => {
    const normalized = normalizeForMatch(text);
    if (!normalized) return;
    checked += 1;
    if (!source.includes(normalized)) failed.push({ kind, preview: text.slice(0, 40) });
  };
  for (const block of blocks) {
    if (block.type === "paragraph") check("paragraph", block.text);
    else for (const row of block.rows) for (const cell of row) check("cell", cell);
  }
  return { checked, failed };
}

/** 原文HTMLと blocks から、照合で確かめられない残課題の発生を数える。 */
export function scanResidualIssues(html, blocks) {
  const count = (pattern) => (html.match(pattern) ?? []).length;
  const tables = blocks.filter((block) => block.type === "table");
  return {
    rowspan: count(/\browspan\s*=/gi),
    colspan: count(/\bcolspan\s*=/gi),
    images: count(/<img[\s>]/gi),
    nestedTextBlocks: count(/<ix:nonNumeric[\s>]/gi),
    tablesInHtml: count(/<table[\s>]/gi),
    tables: tables.length,
    tablesWithVaryingCellCounts: tables.filter((table) => new Set(table.rows.map((row) => row.length)).size > 1).length,
    emptyCells: tables.reduce((sum, table) => sum + table.rows.flat().filter((cell) => !cell.trim()).length, 0),
  };
}

// ---------------------------------------------------------------- 集計ヘルパ

export function lengthStats(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const quantile = (q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  return {
    count: sorted.length,
    min: sorted[0],
    p25: quantile(0.25),
    median: quantile(0.5),
    p75: quantile(0.75),
    max: sorted[sorted.length - 1],
    mean: Math.round(sorted.reduce((sum, value) => sum + value, 0) / sorted.length),
  };
}

const charsExcludingWhitespace = (blocks) =>
  blocks.reduce(
    (sum, block) =>
      sum +
      (block.type === "paragraph"
        ? normalizeForMatch(block.text).length
        : block.rows.flat().reduce((cellSum, cell) => cellSum + normalizeForMatch(cell).length, 0)),
    0,
  );

// ---------------------------------------------------------------- 本体

export function expandFilingTexts({ cacheDir, companiesDir, outDir }) {
  const startedAt = Date.now();
  const index = buildCompanyIndex(companiesDir);
  const type1DocIds = readdirSync(cacheDir)
    .filter((name) => name.endsWith("-1.zip"))
    .map((name) => name.slice(0, -"-1.zip".length))
    .sort();
  const type5DocIds = new Set(
    readdirSync(cacheDir)
      .filter((name) => name.endsWith("-5.zip"))
      .map((name) => name.slice(0, -"-5.zip".length)),
  );

  const filingsByCompany = new Map();
  const unlinked = [];
  const perElement = Object.fromEntries(
    ELEMENTS.map(([key]) => [
      key,
      {
        statuses: {},
        statusesAsrOnly: {},
        statusesByForm: {},
        extracted: 0,
        extractedAsrOnly: 0,
        compared: 0,
        matched: 0,
        chars: [],
        paragraphs: [],
        tables: [],
        residual: { rowspan: 0, colspan: 0, images: 0, nestedTextBlocks: 0, tablesWithVaryingCellCounts: 0, emptyCells: 0 },
        residualElements: { rowspan: 0, colspan: 0, images: 0, nestedTextBlocks: 0, tablesWithVaryingCellCounts: 0 },
        substringChecked: 0,
        substringFailed: 0,
        substringFailedDocs: [],
      },
    ]),
  );
  let linked = 0;
  let linkedAsr = 0;
  const linkMethods = {};
  const forms = {};
  let type1Bytes = 0;
  let extractionMs = 0;

  for (const docId of type1DocIds) {
    const zip1 = join(cacheDir, `${docId}-1.zip`);
    type1Bytes += statSync(zip1).size;
    let meta = null;
    let htmls = [];
    let zipUnreadable = false;
    try {
      const names = zipEntries(zip1);
      for (const name of names) {
        meta ??= parseFilingFileName(name);
      }
      htmls = names
        .filter((name) => /^XBRL\/PublicDoc\/.*honbun.*ixbrl\.htm$/.test(name))
        .map((name) => zipRead(zip1, name).toString("utf8"));
    } catch {
      zipUnreadable = true;
    }
    const bySource = index.byDocId.get(docId);
    const byCode = meta ? index.byEdinetCode.get(meta.edinetCode) : undefined;
    const companyId = bySource?.companyId ?? byCode;
    const linkMethod = bySource ? "source-docId" : byCode ? "edinetCode" : null;

    const extractionStart = Date.now();
    const result = extractFromCache(cacheDir, docId);
    extractionMs += Date.now() - extractionStart;

    if (!companyId) {
      unlinked.push({
        docId,
        reason: zipUnreadable
          ? "zip-unreadable（zipとして読めず、EDINETコードも取れない）"
          : "EDINETコードが会社JSONに無い（未登録会社等）",
        edinetCode: meta?.edinetCode ?? null,
        form: meta?.form ?? null,
        periodEnd: meta?.periodEnd ?? null,
        submittedAt: meta?.submittedAt ?? null,
        hasType5: type5DocIds.has(docId),
        elementStatuses: Object.fromEntries(ELEMENTS.map(([key]) => [key, result.elements[key].status])),
      });
      continue;
    }

    linked += 1;
    linkMethods[linkMethod] = (linkMethods[linkMethod] ?? 0) + 1;
    forms[meta?.form ?? "unknown"] = (forms[meta?.form ?? "unknown"] ?? 0) + 1;
    const isAsr = meta?.form === "asr";
    if (isAsr) linkedAsr += 1;

    const filing = {
      docId,
      form: meta?.form ?? null,
      taxonomy: meta?.taxonomy ?? null,
      edinetCode: meta?.edinetCode ?? null,
      periodEnd: meta?.periodEnd ?? null,
      submittedAt: meta?.submittedAt ?? null,
      linkMethod,
      sourceId: bySource?.sourceId ?? null,
      retrievedAt: result.retrievedAt,
      hasType5: type5DocIds.has(docId),
      elements: {},
    };

    for (const [key, element] of ELEMENTS) {
      const entry = result.elements[key];
      const stats = perElement[key];
      stats.statuses[entry.status] = (stats.statuses[entry.status] ?? 0) + 1;
      if (isAsr) stats.statusesAsrOnly[entry.status] = (stats.statusesAsrOnly[entry.status] ?? 0) + 1;
      const byForm = (stats.statusesByForm[filing.form ?? "unknown"] ??= {});
      byForm[entry.status] = (byForm[entry.status] ?? 0) + 1;

      const saved = { element, status: entry.status };
      if (entry.error) saved.error = entry.error;
      if (entry.comparison) saved.comparison = entry.comparison;
      if (entry.status === "not-found-in-csv" || entry.status === "duplicate-in-csv") {
        saved.comparisonSkippedReason = filing.hasType5
          ? "type=5 zipはあるが要素がCSVに無い／複数ある"
          : "type=5 zipがキャッシュに無い";
      }
      if (entry.blocks) {
        saved.blocks = entry.blocks;
        stats.extracted += 1;
        if (isAsr) stats.extractedAsrOnly += 1;
        stats.chars.push(charsExcludingWhitespace(entry.blocks));
        stats.paragraphs.push(entry.blocks.filter((block) => block.type === "paragraph").length);
        stats.tables.push(entry.blocks.filter((block) => block.type === "table").length);
        if (entry.comparison) {
          stats.compared += 1;
          if (entry.comparison.match) stats.matched += 1;
        }
        // 原文HTMLを再び引いて、部分文字列検証と残課題スキャンを行う。
        const found = htmls.map((html) => findTextBlock(html, element)).filter(Boolean);
        if (found.length === 1) {
          const verification = verifyBlocksSubstring(entry.blocks, found[0].html);
          saved.substringVerification = { checked: verification.checked, failed: verification.failed.length };
          stats.substringChecked += verification.checked;
          stats.substringFailed += verification.failed.length;
          if (verification.failed.length) stats.substringFailedDocs.push(docId);
          const residual = scanResidualIssues(found[0].html, entry.blocks);
          saved.residualIssues = residual;
          for (const field of Object.keys(stats.residual)) stats.residual[field] += residual[field];
          for (const field of Object.keys(stats.residualElements)) {
            if (residual[field] > 0) stats.residualElements[field] += 1;
          }
        }
      }
      filing.elements[key] = saved;
    }

    if (!filingsByCompany.has(companyId)) filingsByCompany.set(companyId, []);
    filingsByCompany.get(companyId).push(filing);
  }

  mkdirSync(join(outDir, "companies"), { recursive: true });
  for (const [companyId, filings] of [...filingsByCompany.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    filings.sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? "") || a.docId.localeCompare(b.docId));
    writeFileSync(join(outDir, "companies", `${companyId}.json`), `${JSON.stringify({ companyId, filings }, null, 1)}\n`);
  }

  const elementSummary = (key) => {
    const stats = perElement[key];
    return {
      element: ELEMENTS.find(([name]) => name === key)[1],
      targetDocs: linked,
      targetDocsAsrOnly: linkedAsr,
      extracted: stats.extracted,
      extractionRate: linked ? stats.extracted / linked : null,
      extractedAsrOnly: stats.extractedAsrOnly,
      extractionRateAsrOnly: linkedAsr ? stats.extractedAsrOnly / linkedAsr : null,
      comparedWithType5: stats.compared,
      matched: stats.matched,
      matchRateAmongCompared: stats.compared ? stats.matched / stats.compared : null,
      statuses: stats.statuses,
      statusesAsrOnly: stats.statusesAsrOnly,
      statusesByForm: stats.statusesByForm,
      charsExcludingWhitespace: lengthStats(stats.chars),
      paragraphs: lengthStats(stats.paragraphs),
      tables: lengthStats(stats.tables),
      residualIssueOccurrences: stats.residual,
      residualIssueElements: stats.residualElements,
      substringVerification: {
        checkedUnits: stats.substringChecked,
        failedUnits: stats.substringFailed,
        failedDocs: stats.substringFailedDocs,
      },
    };
  };

  const elapsedMs = Date.now() - startedAt;
  const summary = {
    generatedAt: new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10),
    decision: "JCE-325",
    note: "type=1キャッシュ全件展開。原文は会社別JSON側。ネットワーク取得なし（キャッシュのみ）。表示・登録には使わない。",
    inputs: {
      companiesDir,
      companies: index.companies,
      cacheDocumentsDir: cacheDir,
      type1Zips: type1DocIds.length,
      type5Zips: type5DocIds.size,
      docIdsWithBoth: type1DocIds.filter((docId) => type5DocIds.has(docId)).length,
    },
    linkage: {
      linkedDocs: linked,
      linkedCompanies: filingsByCompany.size,
      linkMethods,
      forms,
      unlinkedDocs: unlinked.length,
      unlinked,
    },
    normalization: [
      "照合（type=5）: 空白類（ASCII空白・改行・タブ・U+00A0・U+3000・U+FEFF・U+200B等）を全除去、実体参照デコード、type=1側のみ改行を含まない「<…>」を除去。全角半角統一・NFKCはしない",
      "部分文字列検証: 原文HTMLからタグを除去し実体参照デコード＋同じ空白類全除去した平文に対し、保存段落・セルを同じ正規化（実体参照デコード＋空白類全除去）して部分文字列かを見る",
    ],
    elements: { issues: elementSummary("issues"), risks: elementSummary("risks") },
    notVerifiedByMatch: [
      "段落の境界位置（type=5に境界がない）",
      "表の行・セル境界とrowspan/colspanの意味（連結順序は検証される。spanは保持していない）",
      "画像内の文字（両形式とも本文に無い）",
    ],
    performance: {
      elapsedMs,
      extractionMs,
      extractionMsPerDoc: type1DocIds.length ? Math.round(extractionMs / type1DocIds.length) : null,
      type1ZipBytesTotal: type1Bytes,
      type1ZipBytesMean: type1DocIds.length ? Math.round(type1Bytes / type1DocIds.length) : null,
    },
    fullUniverseEstimate: {
      basisCompanies: index.companies,
      assumption:
        "全社1社1書類（最新有報）のtype=1取得＋抽出。抽出計算は実測ms/件×社数。取得は未実測（ネットワーク禁止のため）で、総バイト数とEDINET礼儀間隔（既定150ms/件、scripts/research/edinet.mjs）の下限だけ示す",
      extractionComputeMinutes: Math.round(((extractionMs / Math.max(1, type1DocIds.length)) * index.companies) / 60000),
      totalPipelineMinutes: Math.round(((elapsedMs / Math.max(1, type1DocIds.length)) * index.companies) / 60000),
      downloadBytesTotalEstimate: Math.round((type1Bytes / Math.max(1, type1DocIds.length)) * index.companies),
      politenessIntervalFloorMinutes: Math.round((150 * index.companies) / 60000),
    },
  };
  writeFileSync(join(outDir, "summary.json"), `${JSON.stringify(summary, null, 1)}\n`);
  return summary;
}

/**
 * 保存済み会社別JSONを読み直し、キャッシュの type=1 原文に対して部分文字列検証を
 * 独立にやり直す（生成時の検証結果を信用しない）。あわせて、保存された
 * substringVerification の件数が再計算と合うかも見る。
 */
export function verifySavedDataset({ cacheDir, outDir }) {
  const companiesDir = join(outDir, "companies");
  let files = 0;
  let filings = 0;
  let elementsWithBlocks = 0;
  let checkedUnits = 0;
  let failedUnits = 0;
  const failures = [];
  for (const file of readdirSync(companiesDir).filter((name) => name.endsWith(".json")).sort()) {
    const dataset = JSON.parse(readFileSync(join(companiesDir, file), "utf8"));
    files += 1;
    for (const filing of dataset.filings) {
      filings += 1;
      const zip1 = join(cacheDir, `${filing.docId}-1.zip`);
      let htmls = [];
      try {
        htmls = zipEntries(zip1)
          .filter((name) => /^XBRL\/PublicDoc\/.*honbun.*ixbrl\.htm$/.test(name))
          .map((name) => zipRead(zip1, name).toString("utf8"));
      } catch {
        failures.push({ companyId: dataset.companyId, docId: filing.docId, reason: "zip-unreadable" });
        continue;
      }
      for (const [key, element] of ELEMENTS) {
        const saved = filing.elements[key];
        if (!saved?.blocks) continue;
        elementsWithBlocks += 1;
        const found = htmls.map((html) => findTextBlock(html, element)).filter(Boolean);
        if (found.length !== 1) {
          failures.push({ companyId: dataset.companyId, docId: filing.docId, element: key, reason: `text-block-found-${found.length}` });
          continue;
        }
        const verification = verifyBlocksSubstring(saved.blocks, found[0].html);
        checkedUnits += verification.checked;
        failedUnits += verification.failed.length;
        if (verification.failed.length) {
          failures.push({ companyId: dataset.companyId, docId: filing.docId, element: key, reason: "substring-failed", failed: verification.failed });
        }
        if (saved.substringVerification && saved.substringVerification.checked !== verification.checked) {
          failures.push({ companyId: dataset.companyId, docId: filing.docId, element: key, reason: "checked-count-mismatch" });
        }
      }
    }
  }
  return { files, filings, elementsWithBlocks, checkedUnits, failedUnits, failures };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const option = (name) => {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
  };
  const cacheDir = option("--cache");
  const companiesDir = option("--companies");
  const outDir = option("--out");
  if (args.includes("--verify")) {
    if (!cacheDir || !outDir || !existsSync(cacheDir) || !existsSync(outDir)) {
      console.error("usage: expand-filing-texts.mjs --verify --cache <documents dir> --out <output dir>");
      process.exit(2);
    }
    const verification = verifySavedDataset({ cacheDir, outDir });
    process.stdout.write(`${JSON.stringify(verification)}\n`);
    process.exit(verification.failures.length ? 1 : 0);
  }
  if (!cacheDir || !companiesDir || !outDir || !existsSync(cacheDir) || !existsSync(companiesDir)) {
    console.error("usage: expand-filing-texts.mjs --cache <documents dir> --companies <companies dir> --out <output dir>");
    process.exit(2);
  }
  const summary = expandFilingTexts({ cacheDir, companiesDir, outDir });
  process.stdout.write(
    `${JSON.stringify({ linkedDocs: summary.linkage.linkedDocs, linkedCompanies: summary.linkage.linkedCompanies, unlinkedDocs: summary.linkage.unlinkedDocs, elements: Object.fromEntries(Object.entries(summary.elements).map(([key, value]) => [key, { extracted: value.extracted, compared: value.comparedWithType5, matched: value.matched, statuses: value.statuses }])) })}\n`,
  );
}
