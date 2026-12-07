/**
 * 開示タイムライン (JCE-225): each company's recent EDINET filings — 有価証券報告書・半期報告書・
 * 臨時報告書 and their corrections — as submitted date + the filing's own description + a link to the
 * original on EDINET, written to src/data/disclosures.json for the company page's 開示 section.
 *
 * The source is the EDINET API v2 documents list, one request per day over the window, cached under
 * RESEARCH_CACHE so a re-run only fetches the days it has not seen. Nothing is rewritten or summarised:
 * docDescription is stored verbatim, and a company with no filing in the window is simply absent —
 * the section is not drawn for it. TDnet is not used (paid contract, operator decision 2026-12-06).
 *
 * Automation (JCE-226): run weekly by the Hatch cron `jce-disclosure-timeline-weekly` (definition in
 * docs/decisions.md JCE-226). The run is idempotent — when the companies map is unchanged the file is
 * not rewritten, so generatedAt does not churn and no empty diff is proposed — and guarded: a result
 * that shrinks implausibly against the committed data (an EDINET outage returning empty days, a broken
 * cache) is refused and nothing is written. This script writes only src/data/disclosures.json; company
 * entries are read for their EDINET codes and never touched. A 429 stops the run at once.
 *
 * Needs EDINET_API_KEY in the environment (the connector surrogate on Muse; never committed).
 * Usage: node scripts/pipeline/disclosure-timeline.mjs [--days 400] [--max 12] [--force]
 * Prints one JSON summary line to stdout: {changed, companies, filings, addedFilings, removedFilings, …}.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const API = "https://api.edinet-fsa.go.jp/api/v2";
/** 有報・訂正有報・四半期・訂正四半期・半期・訂正半期・臨時・訂正臨時. Everything else (大量保有, 自己株券買付, 内部統制…) stays out. */
export const DISCLOSURE_DOC_TYPES = new Set(["120", "130", "140", "150", "160", "170", "180", "190"]);

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
}

/** Today in Japan: EDINET filing dates are JST, and a 07:00 JST run is still yesterday in UTC. */
export function todayJst(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo" }).format(now);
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

const countFilings = (companies) => Object.values(companies).reduce((n, list) => n + list.length, 0);
const docIdsOf = (companies) => new Set(Object.values(companies).flatMap((list) => list.map((f) => f.docId)));

/**
 * Decide what a regeneration does to the committed data (JCE-226). Pure, so tests can drive it.
 *
 * - Unchanged companies map → `changed: false` and no output: the caller must not rewrite the file,
 *   so a scheduled run with nothing new produces no diff (generatedAt is part of the file, and
 *   bumping it alone would propose an empty change every week).
 * - A result that shrinks below 90% of the committed companies or filings is refused (`refused`
 *   explains why) unless `force`: the 400-day window slides by days, so a real regeneration moves
 *   these counts by a fraction of a percent; a collapse means EDINET or the cache misbehaved, and
 *   the committed data stays exactly as it was.
 *
 * @param {{companies: Record<string, unknown[]>} | null} previous  parsed disclosures.json, or null
 * @param {Record<string, {docId: string}[]>} companies  the regenerated map
 * @param {{days: number, today: string, force?: boolean}} options
 */
export function planDisclosureUpdate(previous, companies, { days, today, force = false }) {
  const before = previous?.companies ?? {};
  const beforeIds = docIdsOf(before);
  const afterIds = docIdsOf(companies);
  const summary = {
    changed: false,
    companiesBefore: Object.keys(before).length,
    companies: Object.keys(companies).length,
    filingsBefore: countFilings(before),
    filings: countFilings(companies),
    addedFilings: [...afterIds].filter((id) => !beforeIds.has(id)).length,
    removedFilings: [...beforeIds].filter((id) => !afterIds.has(id)).length,
    companiesAdded: Object.keys(companies).filter((id) => !(id in before)).length,
    companiesRemoved: Object.keys(before).filter((id) => !(id in companies)).length,
  };
  if (previous && JSON.stringify(before) === JSON.stringify(companies)) {
    return { ...summary, output: null, refused: null };
  }
  if (previous && !force) {
    if (summary.companies === 0 || summary.companies < summary.companiesBefore * 0.9) {
      return { ...summary, output: null, refused: `companies ${summary.companiesBefore} -> ${summary.companies}` };
    }
    if (summary.filings < summary.filingsBefore * 0.9) {
      return { ...summary, output: null, refused: `filings ${summary.filingsBefore} -> ${summary.filings}` };
    }
  }
  return {
    ...summary,
    changed: true,
    refused: null,
    output: {
      source: "EDINET（金融庁）提出書類一覧",
      generatedAt: today,
      windowDays: days,
      companies,
    },
  };
}

let lastRequestAt = 0;
async function throttle() {
  const gap = Number(process.env.EDINET_MIN_INTERVAL_MS ?? 200);
  const wait = lastRequestAt + gap - Date.now();
  lastRequestAt = Math.max(Date.now(), lastRequestAt + gap);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

async function fetchDay(date, cacheDir, key, today) {
  const cacheFile = join(cacheDir, `documents-${date}.json`);
  if (existsSync(cacheFile)) return JSON.parse(readFileSync(cacheFile, "utf8"));
  for (let attempt = 1; ; attempt++) {
    await throttle();
    let response;
    try {
      response = await fetch(`${API}/documents.json?date=${date}&type=2&Subscription-Key=${key}`);
    } catch (error) {
      // A network failure is retried like a 5xx; the run writes nothing until every day is read.
      if (attempt >= 5) throw new Error(`EDINET documents ${date}: ${error.message}`);
      await new Promise((r) => setTimeout(r, Math.min(30_000, 500 * 2 ** attempt)));
      continue;
    }
    if (response.ok) {
      const body = await response.json();
      const results = body.results ?? [];
      // Today (JST) is still being filed into; caching it would freeze a partial day.
      if (date < today) writeFileSync(cacheFile, JSON.stringify(results));
      return results;
    }
    // A 429 is a hard stop for the day (JCE-226): no retry, nothing written.
    if (response.status === 429) throw new Error(`EDINET documents ${date}: HTTP 429 (rate limited; stopping)`);
    if (attempt >= 5 || response.status < 500) {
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
  const force = process.argv.includes("--force");
  const cacheDir = join(process.env.RESEARCH_CACHE ?? "/tmp/edinet-cache", "disclosure-timeline");
  mkdirSync(cacheDir, { recursive: true });

  const today = todayJst();
  const byCode = companiesByEdinetCode(join(process.cwd(), "src", "data", "companies"));
  const filings = [];
  // Window end is today (JST); dates are plain calendar arithmetic from it, timezone-free.
  const end = new Date(`${today}T00:00:00Z`);
  for (let i = 0; i < days; i++) {
    const date = new Date(end.getTime() - i * 86_400_000).toISOString().slice(0, 10);
    filings.push(...filingsFromDay(await fetchDay(date, cacheDir, key, today), byCode));
    if (i % 50 === 49) console.error(`${i + 1}/${days} days, ${filings.length} filings`);
  }

  const path = join(process.cwd(), "src", "data", "disclosures.json");
  const previous = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
  const plan = planDisclosureUpdate(previous, buildDisclosures(filings, max), { days, today, force });
  const { output, refused, ...summary } = plan;
  console.log(JSON.stringify({ ...summary, generatedAt: output?.generatedAt ?? previous?.generatedAt ?? null }));
  if (refused) throw new Error(`refusing to write disclosures.json: ${refused} (use --force for an intentional rebuild)`);
  if (!output) {
    console.error(`unchanged: ${summary.companies} companies, ${summary.filings} filings; ${path} not rewritten`);
    return;
  }
  // Write beside the target and rename, so a crash never leaves a truncated disclosures.json.
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(output, null, 1)}\n`);
  renameSync(tmp, path);
  console.error(`wrote ${path}: ${summary.companies} companies, ${summary.filings} filings`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
