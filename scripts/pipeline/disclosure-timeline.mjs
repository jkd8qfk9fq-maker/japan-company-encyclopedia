/**
 * 開示タイムライン (JCE-224): each company's recent EDINET filings — 有価証券報告書・半期報告書・
 * 臨時報告書 and their corrections — as submitted date + the filing's own description + a link to the
 * original on EDINET, written to src/data/disclosures.json for the company page's 開示 section.
 *
 * The source is the EDINET API v2 documents list, one request per day over the window, cached under
 * RESEARCH_CACHE so a re-run only fetches the days it has not seen. Nothing is rewritten or summarised:
 * docDescription is stored verbatim, and a company with no filing in the window is simply absent —
 * the section is not drawn for it. TDnet is not used (paid contract, operator decision 2026-12-06).
 *
 * Needs EDINET_API_KEY in the environment (the connector surrogate on Muse; never committed).
 * Usage: node scripts/pipeline/disclosure-timeline.mjs [--days 400] [--max 12]
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const API = "https://api.edinet-fsa.go.jp/api/v2";
/** 有報・訂正有報・四半期・訂正四半期・半期・訂正半期・臨時・訂正臨時. Everything else (大量保有, 自己株券買付, 内部統制…) stays out. */
export const DISCLOSURE_DOC_TYPES = new Set(["120", "130", "140", "150", "160", "170", "180", "190"]);

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
}

/** Registered companies by EDINET code. A code shared by two entries keeps both: each page shows the same filings. */
export function companiesByEdinetCode(dir) {
  const byCode = new Map();
  for (const file of readdirSync(dir)) {
    if (!file.endsWith(".json")) continue;
    const company = JSON.parse(readFileSync(join(dir, file), "utf8"));
    if (!company.edinetCode) continue;
    const list = byCode.get(company.edinetCode) ?? [];
    list.push(company.id);
    byCode.set(company.edinetCode, list);
  }
  return byCode;
}

/** One day's documents list, reduced to the filings this timeline keeps. Pure, so tests can drive it. */
export function filingsFromDay(results, byCode) {
  const filings = [];
  for (const doc of results ?? []) {
    if (!DISCLOSURE_DOC_TYPES.has(doc.docTypeCode)) continue;
    if (doc.withdrawalStatus === "1") continue;
    const companyIds = byCode.get(doc.edinetCode);
    if (!companyIds) continue;
    filings.push({
      companyIds,
      docId: doc.docID,
      submittedAt: doc.submitDateTime.slice(0, 10),
      docTypeCode: doc.docTypeCode,
      title: doc.docDescription,
    });
  }
  return filings;
}

/**
 * Group filings per company, newest first, capped. A docID seen twice (overlapping windows) counts once.
 * @param {{companyIds: string[], docId: string, submittedAt: string, docTypeCode: string, title: string}[]} filings
 * @param {number} max
 * @returns {Record<string, {docId: string, submittedAt: string, docTypeCode: string, title: string}[]>}
 */
export function buildDisclosures(filings, max) {
  const perCompany = new Map();
  const seen = new Set();
  for (const filing of filings) {
    if (seen.has(filing.docId)) continue;
    seen.add(filing.docId);
    for (const companyId of filing.companyIds) {
      const list = perCompany.get(companyId) ?? [];
      list.push({
        docId: filing.docId,
        submittedAt: filing.submittedAt,
        docTypeCode: filing.docTypeCode,
        title: filing.title,
      });
      perCompany.set(companyId, list);
    }
  }
  const companies = {};
  for (const companyId of [...perCompany.keys()].sort()) {
    companies[companyId] = perCompany
      .get(companyId)
      .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt) || b.docId.localeCompare(a.docId))
      .slice(0, max);
  }
  return companies;
}

let lastRequestAt = 0;
async function throttle() {
  const gap = Number(process.env.EDINET_MIN_INTERVAL_MS ?? 200);
  const wait = lastRequestAt + gap - Date.now();
  lastRequestAt = Math.max(Date.now(), lastRequestAt + gap);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

async function fetchDay(date, cacheDir, key) {
  const cacheFile = join(cacheDir, `documents-${date}.json`);
  if (existsSync(cacheFile)) return JSON.parse(readFileSync(cacheFile, "utf8"));
  for (let attempt = 1; ; attempt++) {
    await throttle();
    const response = await fetch(`${API}/documents.json?date=${date}&type=2&Subscription-Key=${key}`);
    if (response.ok) {
      const body = await response.json();
      const results = body.results ?? [];
      // Today is still being filed into; caching it would freeze a partial day.
      const today = new Date().toISOString().slice(0, 10);
      if (date < today) writeFileSync(cacheFile, JSON.stringify(results));
      return results;
    }
    if (attempt >= 5 || (response.status < 500 && response.status !== 429)) {
      throw new Error(`EDINET documents ${date}: HTTP ${response.status}`);
    }
    await new Promise((r) => setTimeout(r, Math.min(30_000, 500 * 2 ** attempt)));
  }
}

async function main() {
  const key = process.env.EDINET_API_KEY;
  if (!key) throw new Error("EDINET_API_KEY is not set");
  const days = arg("days", 400);
  const max = arg("max", 12);
  const cacheDir = join(process.env.RESEARCH_CACHE ?? "/tmp/edinet-cache", "disclosure-timeline");
  mkdirSync(cacheDir, { recursive: true });

  const byCode = companiesByEdinetCode(join(process.cwd(), "src", "data", "companies"));
  const filings = [];
  const end = new Date();
  for (let i = 0; i < days; i++) {
    const date = new Date(end.getTime() - i * 86_400_000).toISOString().slice(0, 10);
    filings.push(...filingsFromDay(await fetchDay(date, cacheDir, key), byCode));
    if (i % 50 === 49) console.error(`${i + 1}/${days} days, ${filings.length} filings`);
  }

  const companies = buildDisclosures(filings, max);
  const out = {
    source: "EDINET（金融庁）提出書類一覧",
    generatedAt: new Date().toISOString().slice(0, 10),
    windowDays: days,
    companies,
  };
  const path = join(process.cwd(), "src", "data", "disclosures.json");
  writeFileSync(path, `${JSON.stringify(out, null, 1)}\n`);
  console.error(`wrote ${path}: ${Object.keys(companies).length} companies`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
