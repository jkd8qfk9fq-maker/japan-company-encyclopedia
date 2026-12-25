/**
 * Register the extracted shareholder / group-company dataset into src/data (JCE-326).
 *
 *   node scripts/pipeline/shareholders/register-shareholders.mjs --input <dataset companies dir> [--generated-at YYYY-MM-DD] [--force]
 *
 *   node scripts/pipeline/shareholders/register-shareholders.mjs --dump <dir> [--previous-dump <dir>] [--generated-at …] --force
 *
 * --dump (JCE-375) takes the same proposals from the filing dump (scripts/pipeline/filing-dump.mjs), read from the filing
 * each entry cites; a company the dump could not read keeps what is registered. --previous-dump adds the names and
 * ratios the filing of the year before prints, for the table's 「前年」 column.
 *
 * The input is the full-pool extraction output (one `<company-id>.json` per company in the shape of
 * `shareholdersFileSchema`, ./schema.mjs). Nothing is recomputed or filled in: every value is copied as extracted,
 * and each company keeps its source (docId, period end, filed date, amendments) plus the source class
 * `edinet-filing` — the verified-filing class, kept apart from 企業公表 / 公式サイト記載 layers. Major
 * shareholders' addresses stay unkept (the extractor never reads them; this script refuses a file that has one).
 *
 * Only released companies are registered. "Released" mirrors `isReleased` in src/lib/release.ts exactly —
 * `published`, or `needs-attention` on the JCE-057/JCE-212 lists, or `figures-only` on the JCE-211 list —
 * read from the committed lists, so an unreleased or unknown company cannot slip into the layer. Excluded
 * companies are named in the report, not silently dropped.
 *
 * Output is sharded like business-detail (JCE-304): `src/data/shareholders-<n>.json`, each shard packed to
 * stay under the GitHub connector's push limit (413) at roughly 2MB. Companies are sorted by id and packed
 * in that order, so a re-run over the same input produces the same shards. If the shard count changes, the
 * imports in src/lib/shareholders-data.ts must be updated to match (tests/shareholders-data.test.ts checks).
 * Existing shards are not overwritten without --force; no other data file is touched. No network.
 */
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { readDump } from "../filing-tables.mjs";
import { rereadAffiliates } from "./extract-shareholders.mjs";
import { shareholdersFileSchema } from "./schema.mjs";

/** The source class every registered block carries: read from the 有価証券報告書 itself (EDINET), not company-published. */
export const SOURCE_CLASS = "edinet-filing";

/** Shard byte budget: under the ~2MB push-files ceiling with margin for the shard wrapper. */
export const SHARD_MAX_BYTES = 1_900_000;

export const SOURCE_NOTE =
  "有価証券報告書（EDINET）の【大株主の状況】【所有者別状況】【関係会社の状況】の印字値。割合はXBRLの値の小数点を2桁動かした表記と元の値を併記し、計算はしない。印字が「－」の項目はnull。大株主の住所は保持しない。関係会社は同じ有報のインラインXBRL（type=1）が取得できた会社のみ（scripts/pipeline/shareholders/、JCE-326）。";

/**
 * The release line of src/lib/release.ts (`isReleased`), restated over the committed lists so this script
 * can apply it without importing TypeScript. Keep the two in step: published, or needs-attention on the
 * JCE-057/JCE-212 lists, or figures-only on the JCE-211 list.
 * @param {string} id
 * @param {string} state the entry's status.state
 * @param {{ withNotes: Set<string>, withPrintedBlanks: Set<string>, figuresOnly: Set<string> }} lists
 */
export function isReleasedId(id, state, lists) {
  return (
    state === "published" ||
    (state === "needs-attention" && (lists.withNotes.has(id) || lists.withPrintedBlanks.has(id))) ||
    (state === "figures-only" && lists.figuresOnly.has(id))
  );
}

/**
 * Pack sorted [id, block] entries into shards whose serialized form stays within the byte budget.
 * A single block larger than the budget still gets its own shard (it cannot be split); the caller reports it.
 * Pure.
 * @param {[string, unknown][]} entries
 * @param {(companies: Record<string, unknown>) => string} serialize
 * @param {number} maxBytes
 * @returns {Record<string, unknown>[]}
 */
export function packShards(entries, serialize, maxBytes = SHARD_MAX_BYTES) {
  /** @type {Record<string, unknown>[]} */
  const shards = [];
  /** @type {Record<string, unknown>} */
  let current = {};
  const bytes = (/** @type {Record<string, unknown>} */ companies) => Buffer.byteLength(serialize(companies), "utf8");
  // Each block is measured once, with the comma that joins it to the one before.
  const empty = bytes({});
  let size = empty;
  for (const [id, block] of entries) {
    const added = bytes({ [id]: block }) - empty + 1;
    if (Object.keys(current).length > 0 && size + added > maxBytes) {
      shards.push(current);
      current = {};
      size = empty;
    }
    current[id] = block;
    size += added;
  }
  if (Object.keys(current).length > 0) shards.push(current);
  return shards;
}

/** A rank the extractor could not read leaves a hole: the table would then show the second holder as the largest. @param {{ rank: number }[]} rows */
export const ranksAreWhole = (rows) => rows.every((r, i) => r.rank === i + 1);

/**
 * What the filing of the year before prints about the major shareholders. Only names and ratios: share counts move with
 * splits and would read as buying or selling. @param {any} file the previous filing's proposal
 */
export function previousMajor(file) {
  const rows = file?.majorShareholders?.rows;
  if (!rows || !ranksAreWhole(rows)) return undefined;
  return { docId: file.source.docId, periodEnd: file.source.periodEnd, rows: rows.map((/** @type {any} */ r) => ({ name: r.name, percent: r.ratio.percent })) };
}

/**
 * Whether the filed share counts and the company's 発行済株式総数 are of different orders (JCE-382): a few filings tag 千株
 * as 株, or the reverse, beside a table that prints it right. The ratios say how many shares there must be; a gap this wide
 * is a unit, not treasury shares, preferred shares or a split. The counts are then kept as filed and not shown.
 * @param {{ shares: string, ratio: { percent: string } }[]} rows @param {number | null | undefined} issued
 */
export function sharesConflict(rows, issued) {
  const implied = rows.filter((r) => Number(r.ratio.percent) >= 1).map((r) => (Number(r.shares) / Number(r.ratio.percent)) * 100).sort((a, b) => a - b);
  if (!issued || implied.length === 0) return false;
  const times = implied[Math.floor(implied.length / 2)] / issued;
  return times < 0.15 || times > 7;
}

/** The proposal with each affiliate's group read again from the printed table the dump keeps (JCE-405). @param {any} l */
export function regrouped(l) {
  const { affiliates } = l.shareholders;
  const again = affiliates && l.notes?.affiliates?.blocks ? rereadAffiliates(affiliates, l.notes.affiliates.blocks) : null;
  return again ? { ...l.shareholders, affiliates: again.length > 0 ? again : null } : l.shareholders;
}

const isMain = process.argv[1]?.endsWith("register-shareholders.mjs");
if (isMain) {
  const args = process.argv.slice(2);
  const opt = (/** @type {string} */ n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  const inputDir = opt("--input");
  const generatedAt = opt("--generated-at") ?? new Date().toISOString().slice(0, 10);
  const force = args.includes("--force");
  const dumpDir = opt("--dump");
  if ((!inputDir && !dumpDir) || !/^\d{4}-\d{2}-\d{2}$/.test(generatedAt)) {
    console.error("usage: register-shareholders.mjs --input <dataset companies dir> [--generated-at YYYY-MM-DD] [--force]");
    process.exit(2);
  }

  const dataDir = join(process.cwd(), "src/data");
  const existing = readdirSync(dataDir).filter((f) => /^shareholders-\d+\.json$/.test(f));
  if (existing.length > 0 && !force) {
    console.error(`src/data に既存の株主シャードがあります（${existing.join(", ")}）。上書きする場合は --force を付けてください。`);
    process.exit(1);
  }

  const readJson = (/** @type {string} */ p) => JSON.parse(readFileSync(p, "utf8"));
  const lists = {
    withNotes: new Set(readJson(join(dataDir, "released-with-notes.json")).companies),
    withPrintedBlanks: new Set(readJson(join(dataDir, "released-with-printed-blanks.json")).companies),
    figuresOnly: new Set(readJson(join(dataDir, "released-figures-only.json")).companies.map((/** @type {{ id: string }} */ c) => c.id)),
  };

  /** @type {{ id: string; proposal: unknown; previous?: unknown }[]} */
  let proposals;
  if (dumpDir) {
    const previous = new Map(opt("--previous-dump") ? readDump(opt("--previous-dump")).map((/** @type {any} */ l) => [l.id, l.shareholders]) : []);
    proposals = readDump(dumpDir).filter((/** @type {any} */ l) => l.shareholders).map((/** @type {any} */ l) => ({ id: l.id, proposal: regrouped(l), previous: previousMajor(previous.get(l.id)) }));
  } else {
    proposals = readdirSync(/** @type {string} */ (inputDir)).filter((f) => f.endsWith(".json")).sort().map((f) => ({ id: f.replace(/\.json$/, ""), proposal: readJson(join(/** @type {string} */ (inputDir), f)) }));
  }
  const kept = dumpDir ? Object.assign({}, ...existing.map((f) => readJson(join(dataDir, f)).companies)) : {};
  /** @type {[string, unknown][]} */
  const entries = [];
  /** @type {string[]} */
  const excludedUnreleased = [];
  /** @type {string[]} */
  const conflicts = [];
  /** @type {string[]} */
  const holed = [];
  const coverage = { majorShareholders: 0, majorTotal: 0, ownership: 0, affiliates: 0, filedAt: 0, amendments: 0 };
  for (const { id, proposal, previous } of proposals) {
    const file = `${id}.json`;
    const parsed = shareholdersFileSchema.parse(proposal);
    if (parsed.companyId !== id) throw new Error(`${file}: companyId ${parsed.companyId} がファイル名と一致しない`);
    for (const row of parsed.majorShareholders?.rows ?? []) {
      if ("address" in row) throw new Error(`${file}: 大株主の住所が含まれている（保持しない判断に反する）`);
    }
    const entryPath = join(dataDir, "companies", `${id}.json`);
    if (!existsSync(entryPath)) throw new Error(`${file}: 会社エントリ src/data/companies/${id}.json が無い（対象外社）`);
    const entry = readJson(entryPath);
    const state = entry.status.state;
    if (!isReleasedId(id, state, lists)) { excludedUnreleased.push(`${id} (${state})`); continue; }
    const { source, ...parts } = parsed;
    delete parts.companyId;
    if (parts.majorShareholders && !ranksAreWhole(parts.majorShareholders.rows)) {
      parts.majorShareholders = null;
      holed.push(id);
    }
    if (parts.majorShareholders && sharesConflict(parts.majorShareholders.rows, entry.shareFacts?.issuedShares)) {
      parts.majorShareholders = { ...parts.majorShareholders, sharesConflict: true };
      conflicts.push(id);
    }
    // The filing's text is HTML: 「GOLDMAN, SACHS & CO.」 arrives as "&amp;", the only entity the tables carry.
    const body = { source: { ...source, sourceClass: SOURCE_CLASS }, ...parts, ...(previous && { previous }) };
    entries.push([id, JSON.parse(JSON.stringify(body).replaceAll("&amp;", "&"))]);
    delete kept[id];
    if (parsed.majorShareholders) coverage.majorShareholders++;
    if (parsed.majorShareholders?.total) coverage.majorTotal++;
    if (parsed.ownership) coverage.ownership++;
    if (parsed.affiliates) coverage.affiliates++;
    if (source.filedAt) coverage.filedAt++;
    if (source.amendsDocId !== undefined) coverage.amendments++;
  }
  entries.push(...Object.entries(kept));
  entries.sort((a, b) => a[0].localeCompare(b[0]));

  const serialize = (/** @type {Record<string, unknown>} */ companies) =>
    JSON.stringify({ source: SOURCE_NOTE, generatedAt, companies }) + "\n";
  const shards = packShards(entries, serialize);
  const shardReport = shards.map((companies, i) => {
    const text = serialize(companies);
    writeFileSync(join(dataDir, `shareholders-${i}.json`), text);
    return { file: `src/data/shareholders-${i}.json`, companies: Object.keys(companies).length, bytes: Buffer.byteLength(text, "utf8") };
  });
  // A re-run that shrinks the shard count must not leave a stale shard behind to be read as current data.
  for (const f of existing) {
    if (Number(f.match(/\d+/)[0]) >= shards.length) rmSync(join(dataDir, f));
  }

  console.log(JSON.stringify({
    input: proposals.length,
    keptAsRegistered: Object.keys(kept),
    registered: entries.length,
    excludedUnreleased: excludedUnreleased.length,
    excludedUnreleasedIds: excludedUnreleased,
    sharesConflict: conflicts,
    leftOutForMissingRank: holed,
    coverage,
    shards: shardReport,
    totalBytes: shardReport.reduce((sum, s) => sum + s.bytes, 0),
  }, null, 1));
}
