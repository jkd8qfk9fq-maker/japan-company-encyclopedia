/**
 * 大量保有報告書 (JCE-423): from the dump of large-holdings-dump.mjs, the newest report of each holder of more than 5%.
 *
 *   node scripts/pipeline/large-holdings.mjs --dump <dir> [--write]
 *
 * The share is taken only when the shares held and outstanding, printed in the same report, give it again. A holder whose
 * newest report could not be read is left out: an older share must not stand as the latest. Members of one group report
 * under different filer codes, so an older report also goes when its largest holder stands in a newer one.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";

/** @typedef {[element: string, context: string, value: string]} Fact */
/** @typedef {{ name: string, ratio: string }} Holder */
/** @typedef {{ docId: string, submitted: string, asOf: string, ratio: string, previous?: string, holders: Holder[], more?: number, corrects?: string }} Report */

const TOTAL = "FilingDateInstant";
const tidy = (/** @type {string} */ s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').normalize("NFKC").replace(/\s+/g, " ").trim();
const amount = (/** @type {string | undefined} */ v) => (v === undefined || v === "" ? undefined : /^[－―ー‐-]$/.test(v) ? 0 : /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : undefined);
/** 0.0523 → 「5.23」: the two decimals the form prints. */
const percent = (/** @type {number} */ n) => (n * 100).toFixed(2);

/** The potential shares in the denominator: since May 2026 the form counts those of all joint holders for each of them. @param {Map<string, string> | undefined} f */
const potentialOf = (f) => {
  const of = (/** @type {RegExp} */ key) => amount([...(f ?? [])].find(([k]) => key.test(k))?.[1]);
  const group = of(/^NumberOfResidualStocksEtcHeldByFiler/);
  return group ? group - (of(/^NumberOfResidualStocksEtcToBeDeduct/) ?? 0) : of(/^NumberOfResidualStocksHeld$/);
};

/** @param {{ docId: string, submittedAt: string, facts: Fact[] }} filing @returns {{ value: Report } | { reason: string }} */
export function readHolding(filing) {
  /** @type {Map<string, Map<string, string>>} */
  const by = new Map();
  for (const [element, context, value] of filing.facts) {
    const own = by.get(context) ?? new Map();
    const key = element.replace(/^.*:/, "");
    if (!own.has(key)) own.set(key, value);
    by.set(context, own);
  }
  const all = by.get(TOTAL);
  const members = [...by].filter(([c]) => /Holder\d+Member$/.test(c)).sort(([a], [b]) => Number(/(\d+)Member$/.exec(a)?.[1]) - Number(/(\d+)Member$/.exec(b)?.[1])).map(([, f]) => f);
  // A single holder's figures stand under its own name only; several have a total besides.
  const total = amount(all?.get("HoldingRatioOfShareCertificatesEtc")) !== undefined ? all : members.length === 1 ? members[0] : undefined;
  const ratio = amount(total?.get("HoldingRatioOfShareCertificatesEtc"));
  if (!all || !total || ratio === undefined || ratio > 1 || ratio < 0) return { reason: "保有割合を読めない" };
  const [held, issued] = ["TotalNumberOfStocksEtcHeld", "TotalNumberOfOutstandingStocksEtc"].map((k) => amount(total.get(k)) ?? amount(members[0]?.get(k)));
  const residual = potentialOf(total) ?? potentialOf(members[0]);
  if (held === undefined || !issued) return { reason: "株数を読めない" };
  if (Math.abs(held / (issued + (residual ?? 0)) - ratio) > 0.00011) return { reason: "保有割合が株数と合わない" };
  const asOf = all.get("DateWhenFilingRequirementAroseCoverPage") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf) || asOf > filing.submittedAt) return { reason: "義務の生じた日を読めない" };
  /** @type {Holder[]} */
  const holders = [];
  for (const f of members) {
    const name = tidy(f.get("Name") ?? "");
    const own = amount(f.get("HoldingRatioOfShareCertificatesEtc")) ?? (members.length === 1 ? ratio : undefined);
    if (!name || own === undefined) return { reason: "保有者を読めない" };
    const [shares, of, potential] = [amount(f.get("TotalNumberOfStocksEtcHeld")), amount(f.get("TotalNumberOfOutstandingStocksEtc")), potentialOf(f)];
    if (shares === undefined || !of || Math.abs(shares / (of + (potential ?? 0)) - own) > 0.00011) return { reason: "保有者の割合が株数と合わない" };
    holders.push({ name, ratio: percent(own) });
  }
  if (holders.length === 0) return { reason: "保有者を読めない" };
  // Each counts its own potential shares, and shares lent between them are taken off the total, where a holder below zero counts as none: the parts may exceed it, never fall short.
  if (holders.reduce((sum, h) => sum + Math.max(0, Number(h.ratio)), 0) < ratio * 100 - 0.011 * holders.length) return { reason: "保有者ごとの割合が合計に足りない" };
  const previous = amount(total.get("HoldingRatioOfShareCertificatesEtcPerLastReport"));
  holders.sort((a, b) => Number(b.ratio) - Number(a.ratio));
  return { value: { docId: filing.docId, submitted: filing.submittedAt, asOf, ratio: percent(ratio), ...(previous ? { previous: percent(previous) } : {}), holders: holders.slice(0, 5), ...(holders.length > 5 ? { more: holders.length - 5 } : {}) } };
}

/** A name without its spaces, which differ from one report to the next. */
const bare = (/** @type {string} */ name) => name.replace(/\s/g, "");
const namesIn = (/** @type {any} */ filing) => filing.facts.filter((/** @type {Fact} */ f) => /:Name$/.test(f[0]) && /Holder\d+Member$/.test(f[1])).map((/** @type {Fact} */ f) => bare(tidy(f[2])));

/**
 * The newest report of each filer, newest first. A correction stands in the place of the report it corrects.
 * @param {any[]} filings all of one company @returns {{ latest: Report[], unread: { reason: string, docId: string }[] }}
 */
export function latestHoldings(filings) {
  const fact = (/** @type {any} */ f, /** @type {string} */ key) => f.facts?.find((/** @type {Fact} */ x) => x[0].endsWith(`:${key}`) && x[1] === TOTAL)?.[2];
  const byId = new Map(filings.map((f) => [f.docId, f]));
  /** @type {Map<string, any[]>} */
  const byFiler = new Map();
  for (const f of filings.filter((x) => x.docTypeCode === "350")) {
    const filer = f.filerCode ?? fact(f, "EDINETCodeDEI") ?? f.docId;
    byFiler.set(filer, [...(byFiler.get(filer) ?? []), f]);
  }
  /** @type {{ reported: any, docId: string, names: string[], read: { value: Report } | { reason: string }, corrected: boolean }[]} */
  const newestOf = [];
  for (const reports of byFiler.values()) {
    const key = (/** @type {any} */ f) => `${fact(f, "DateWhenFilingRequirementAroseCoverPage") ?? f.submittedAt}|${f.submittedAt}|${f.docId}`;
    // By the day of submission first: an unread report has no other date.
    const newest = [...reports].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt) || key(b).localeCompare(key(a)))[0];
    const correction = filings.filter((x) => x.docTypeCode === "360" && (x.parentDocId ?? fact(x, "IdentificationOfDocumentSubjectToAmendmentDEI")) === newest.docId).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt) || b.docId.localeCompare(a.docId))[0];
    const read = readHolding(correction ?? byId.get(newest.docId));
    newestOf.push({ names: namesIn(correction ?? newest), docId: (correction ?? newest).docId, reported: newest, read, corrected: Boolean(correction) });
  }
  // By the report itself, not its correction: a late correction does not make an old holding new.
  newestOf.sort((a, b) => b.reported.submittedAt.localeCompare(a.reported.submittedAt) || b.reported.docId.localeCompare(a.reported.docId));
  /** @type {Set<string>} */
  const listed = new Set();
  const latest = [];
  const unread = [];
  for (const { read, names, docId, reported, corrected } of newestOf) {
    const superseded = "value" in read && listed.has(bare(read.value.holders[0].name));
    if (superseded) continue;
    for (const n of names) listed.add(n);
    if ("reason" in read) unread.push({ reason: read.reason, docId });
    else latest.push({ ...read.value, ...(corrected ? { corrects: reported.docId } : {}) });
  }
  return { latest: latest.sort((a, b) => b.submitted.localeCompare(a.submitted) || b.docId.localeCompare(a.docId)), unread };
}

if (process.argv[1]?.endsWith("large-holdings.mjs")) {
  const args = process.argv.slice(2);
  const dump = args[args.indexOf("--dump") + 1];
  if (!args.includes("--dump") || !dump) throw new Error("--dump が必要です");
  /** @type {any[]} */
  const filings = gunzipSync(readFileSync(join(dump, "large-holdings.jsonl.gz"))).toString("utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  /** @type {Map<string, any[]>} */
  const byCompany = new Map();
  for (const f of filings) byCompany.set(f.id, [...(byCompany.get(f.id) ?? []), f]);
  /** @type {Record<string, number>} */
  const reasons = {};
  /** @type {[string, { reports: Report[], unread?: number }][]} */
  const companies = [];
  for (const id of [...byCompany.keys()].sort()) {
    const { latest, unread } = latestHoldings(byCompany.get(id) ?? []);
    for (const u of unread) reasons[u.reason] = (reasons[u.reason] ?? 0) + 1;
    if (latest.length > 0) companies.push([id, { reports: latest, ...(unread.length > 0 ? { unread: unread.length } : {}) }]);
  }
  console.log(`会社 ${companies.length} / 届け出 ${companies.reduce((n, [, c]) => n + c.reports.length, 0)} / 読めない `, reasons);
  if (args.includes("--write")) {
    const since = filings.map((f) => f.submittedAt).sort()[Math.floor(filings.length * 0.001)];
    const until = filings.map((f) => f.submittedAt).sort().at(-1);
    const PARTS = 2;
    const size = Math.ceil(companies.length / PARTS);
    for (let n = 0; n < PARTS; n++) {
      const part = companies.slice(n * size, (n + 1) * size).map(([id, c]) => `  ${JSON.stringify(id)}: ${JSON.stringify(c)}`);
      writeFileSync(join(process.cwd(), `src/data/large-holdings-${n}.json`), `{\n "source": "EDINET（金融庁）大量保有報告書",\n "since": "${since}",\n "until": "${until}",\n "companies": {\n${part.join(",\n")}\n }\n}\n`);
    }
  }
}
