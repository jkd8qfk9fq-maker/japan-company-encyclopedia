/**
 * Shareholders and group companies from one 有価証券報告書 — READ ONLY, from the local document cache (JCE-326).
 * Writes nothing in src/data; the output is a proposal in the shape of `shareholdersFileSchema` (./schema.mjs).
 *
 *   node scripts/pipeline/shareholders/extract-shareholders.mjs <docId> [--company <id>] [--cache <dir>]
 *
 * Where each part comes from, measured on the cache (2026-12-19, 300 type=5 CSVs spread over 2016–2026,
 * docs/decisions.md JCE-326):
 *   【大株主の状況】   NameMajorShareholders / NumberOfSharesHeld / ShareholdingRatio (300/300), context
 *                      {CurrentYearInstant|RecordDateInstant}_No{n}MajorShareholdersMember. AddressMajorShareholders
 *                      (300/300) is not read — schema.mjs says why.
 *   【所有者別状況】   NumberOfShareholders* / NumberOfSharesHeldNumberOfUnits* / PercentageOfShareholdings* (223/300):
 *                      every filing for 2019 on, none before — those tag only the text block, and the part is absent.
 *                      No PercentageOfShareholdingsTotal exists, so the 計 row has no ratio.
 *   【関係会社の状況】 only OverviewOfAffiliatedEntitiesTextBlock (292/300). The CSV conversion strips its HTML, which
 *                      runs the cells together, so the table is read from the inline XBRL (type=1) or not at all.
 *
 * A ratio is the tagged value with the decimal point moved two places (0.1956 → 19.56), which is how the filing prints
 * it; nothing is divided. A table row whose columns cannot be told apart is dropped and counted, never filled in.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { shareholdersFileSchema } from "./schema.mjs";

export const DEFAULT_CACHE = join(process.env.HOME ?? "", "workspace/jce-test/.cache/documents");

// ---------------------------------------------------------------------------------------------------------------- CSV

/** The 有報 CSV (jpcrp030000-asr) of a type=5 zip, read without extracting it into the cache. Null if absent. */
export function readAsrCsv(zipPath) {
  if (!existsSync(zipPath)) return null;
  let list;
  try { list = execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" }); } catch { return null; }
  const file = list.split("\n").find((l) => /XBRL_TO_CSV\/jpcrp030000-asr-\d+_.*\.csv$/.test(l));
  if (!file) return null;
  const text = execFileSync("unzip", ["-p", zipPath, file], { maxBuffer: 1 << 28 }).toString("utf16le");
  const dates = file.match(/_(\d{4}-\d{2}-\d{2})_\d{2}_(\d{4}-\d{2}-\d{2})\.csv$/);
  return { file, periodEnd: dates?.[1] ?? null, filedAt: dates?.[2] ?? null, rows: parseCsv(text) };
}

/** EDINET's XBRL→CSV: tab-separated, every cell quoted, first line a header. Pure. */
export function parseCsv(/** @type {string} */ text) {
  const lines = text.split(/\r?\n/).filter(Boolean);
  const header = lines[0].replace(/^\uFEFF/, "").split("\t").map((h) => h.replace(/^"|"$/g, ""));
  return lines.slice(1).map((line) => {
    const cells = line.split("\t");
    return Object.fromEntries(header.map((h, i) => [h, (cells[i] ?? "").replace(/^"|"$/g, "")]));
  });
}

/** 「－」 and empty cells are the filing saying there is nothing; they are not zero. */
const filed = (/** @type {string | undefined} */ v) => {
  const s = (v ?? "").trim();
  return /^\d+(\.\d+)?$/.test(s) ? s : null;
};

/** 0.1956 → "19.56": the tagged ratio as the filing prints it, by moving the decimal point. Pure; no arithmetic. */
export function percentOf(/** @type {string} */ value) {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(value);
  if (!m) return null;
  const frac = (m[2] ?? "").padEnd(2, "0");
  const int = `${m[1]}${frac.slice(0, 2)}`.replace(/^0+(?=\d)/, "");
  const rest = frac.slice(2);
  return rest ? `${int}.${rest}` : int;
}

/**
 * The instant a part is tagged at. Nearly every filing uses CurrentYearInstant (期末); a few print the table as of the
 * record date (基準日) and tag RecordDateInstant. Any other instant (Prior1YearInstant …) is not this filing's table as
 * of its period, and the part is left absent. Pure.
 */
export function instantOf(/** @type {Record<string, string>[]} */ rows, /** @type {(id: string) => boolean} */ isPart) {
  const seen = new Set(rows.filter((r) => isPart(local(r["要素ID"] ?? ""))).map((r) => (r["コンテキストID"] ?? "").split("_")[0]));
  return seen.has("CurrentYearInstant") ? "CurrentYearInstant" : seen.has("RecordDateInstant") ? "RecordDateInstant" : null;
}

const ratio = (/** @type {string | null} */ v) => (v === null ? null : { filed: v, percent: /** @type {string} */ (percentOf(v)) });
const local = (/** @type {string} */ id) => id.replace(/^.*:/, "");

/**
 * 【大株主の状況】 from the CSV rows. A rank whose name, shares or ratio is missing or unreadable is dropped and
 * counted — the other ranks stand on their own.
 */
export function majorShareholdersOf(/** @type {Record<string, string>[]} */ rows) {
  /** @type {Map<number, Record<string, string>>} */
  const byRank = new Map();
  /** @type {Record<string, string>} */
  const total = {};
  const instant = instantOf(rows, (id) => id === "NameMajorShareholders");
  for (const r of rows) {
    const id = local(r["要素ID"] ?? "");
    if (!["NameMajorShareholders", "NumberOfSharesHeld", "ShareholdingRatio"].includes(id)) continue;
    const ctx = r["コンテキストID"] ?? "";
    const m = /^(\w+?)_No(\d+)MajorShareholdersMember$/.exec(ctx);
    if (m && m[1] !== instant) continue;
    if (m) {
      const rank = Number(m[2]);
      byRank.set(rank, { ...(byRank.get(rank) ?? {}), [id]: r["値"] ?? "" });
    } else if (ctx === instant && id !== "NameMajorShareholders") total[id] = r["値"] ?? "";
  }
  const out = [];
  let dropped = 0;
  /** @type {Record<string, number>} */
  const dropReasons = {};
  const drop = (/** @type {string} */ why) => { dropped++; dropReasons[why] = (dropReasons[why] ?? 0) + 1; };
  for (const [rank, f] of [...byRank].sort((a, b) => a[0] - b[0])) {
    const name = (f.NameMajorShareholders ?? "").trim();
    const shares = filed(f.NumberOfSharesHeld);
    const r = filed(f.ShareholdingRatio);
    if (!name) { drop("氏名・名称が空"); continue; }
    if (name.includes("\uFFFD")) { drop("文字化け"); continue; }
    if (shares === null) { drop("所有株式数が数値でない（「－」等）"); continue; }
    if (r === null) { drop("所有割合が数値でない（「－」等）"); continue; }
    out.push({ rank, name, shares, ratio: /** @type {{ filed: string, percent: string }} */ (ratio(r)) });
  }
  const ts = filed(total.NumberOfSharesHeld), tr = filed(total.ShareholdingRatio);
  return {
    value: out.length ? { instant, rows: out, total: ts !== null && tr !== null ? { shares: ts, ratio: ratio(tr) } : null } : null,
    ranksSeen: byRank.size,
    dropped,
    dropReasons,
  };
}

/** Taxonomy suffix → category. The percentage elements spell two foreign categories differently. */
const OWNERSHIP_SUFFIX = /** @type {[string[], import("./schema.mjs").OWNERSHIP_CATEGORIES[number]][]} */ ([
  [["NationalAndLocalGovernments"], "government"],
  [["FinancialInstitutions"], "financial-institutions"],
  [["FinancialServiceProviders"], "securities-firms"],
  [["OtherCorporations"], "other-corporations"],
  [["ForeignInvestorsOtherThanIndividuals", "ForeignersOtherThanIndividuals"], "foreign-corporations"],
  [["ForeignIndividualInvestors", "ForeignIndividuals"], "foreign-individuals"],
  [["IndividualsAndOthers"], "individuals"],
  [["Total"], "total"],
]);
const MEASURES = /** @type {const} */ ([
  ["NumberOfShareholders", "shareholders"],
  ["NumberOfSharesHeldNumberOfUnits", "units"],
  ["PercentageOfShareholdings", "ratio"],
]);

/** 【所有者別状況】 from the CSV rows, one table per share class context. */
export function ownershipOf(/** @type {Record<string, string>[]} */ rows) {
  /** @type {Map<string, Map<string, any>>} */
  const byClass = new Map();
  const instant = instantOf(rows, (id) => id === "NumberOfShareholdersTotal");
  for (const r of rows) {
    const id = local(r["要素ID"] ?? "");
    const ctx = /^(\w+?)(?:_(\w+))?$/.exec(r["コンテキストID"] ?? "");
    if (!ctx || ctx[1] !== instant) continue;
    for (const [prefix, measure] of MEASURES) {
      if (!id.startsWith(prefix)) continue;
      const suffix = id.slice(prefix.length);
      const hit = OWNERSHIP_SUFFIX.find(([names]) => names.includes(suffix));
      if (!hit) continue;
      const cls = ctx[2] ?? instant;
      const table = byClass.get(cls) ?? new Map();
      const row = table.get(hit[1]) ?? { category: hit[1], label: null, shareholders: null, units: null, ratio: null };
      const v = filed(r["値"]);
      row[measure] = measure === "ratio" ? ratio(v) : v;
      // 「株主数－金融機関」 → 「金融機関」: the row's name without the measure, as the taxonomy labels it.
      row.label ??= (r["項目名"] ?? "").replace(/^[^－]*－/, "") || null;
      table.set(hit[1], row);
      byClass.set(cls, table);
    }
  }
  const order = OWNERSHIP_SUFFIX.map(([, c]) => c);
  const out = [...byClass].map(([shareClass, t]) => ({
    instant,
    shareClass,
    rows: [...t.values()].filter((r) => r.label).sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category)),
  })).filter((t) => t.rows.length);
  return out.length ? out : null;
}

/** Whether each ratio the CSV tags also appears, as printed, in the 【大株主の状況】 text — a check, not a source. */
export function majorRatiosPrinted(/** @type {Record<string, string>[]} */ rows, /** @type {any} */ major) {
  const block = rows.find((r) => local(r["要素ID"] ?? "") === "MajorShareholdersTextBlock")?.["値"];
  if (!block || !major) return null;
  const text = block.normalize("NFKC").replace(/\s+/g, "");
  const found = major.rows.filter((/** @type {any} */ r) => text.includes(r.ratio.percent)).length;
  // blockLength: the CSV conversion sometimes keeps only the start of the block, and then a miss says nothing.
  return { checked: major.rows.length, found, blockLength: text.length };
}

// ------------------------------------------------------------------------------------------------------ inline XBRL

/** The OverviewOfAffiliatedEntitiesTextBlock HTML from a type=1 zip's inline XBRL. Null if absent. */
export function readAffiliatesHtml(zipPath) {
  if (!existsSync(zipPath)) return null;
  let list;
  try { list = execFileSync("unzip", ["-Z1", zipPath], { encoding: "utf8" }); } catch { return null; }
  for (const file of list.split("\n").filter((l) => /PublicDoc\/\d+_honbun_jpcrp030000-asr.*_ixbrl\.htm$/.test(l))) {
    const html = execFileSync("unzip", ["-p", zipPath, file], { maxBuffer: 1 << 28 }).toString("utf8");
    const block = nonNumericBlock(html, "jpcrp_cor:OverviewOfAffiliatedEntitiesTextBlock");
    if (block !== null) return block;
  }
  return null;
}

/** The inner HTML of the ix:nonNumeric with this name, nested ix:nonNumeric counted. Pure. */
export function nonNumericBlock(/** @type {string} */ html, /** @type {string} */ name) {
  const open = new RegExp(`<ix:nonNumeric\\b[^>]*\\bname="${name}"[^>]*>`, "i").exec(html);
  if (!open) return null;
  const tag = /<(\/?)ix:nonNumeric\b[^>]*?(\/?)>/gi;
  tag.lastIndex = open.index + open[0].length;
  let depth = 1;
  for (let m; (m = tag.exec(html));) {
    if (m[2]) continue;
    depth += m[1] ? -1 : 1;
    if (depth === 0) return html.slice(open.index + open[0].length, m.index);
  }
  return null;
}

const ENTITIES = /** @type {Record<string, string>} */ ({ nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" });
/** A cell's printed text: tags removed, a line break joins words with a space only between two Latin letters/digits. */
export function cellText(/** @type {string} */ html) {
  return html
    .replace(/([A-Za-z0-9.])\s*<br\s*\/?>\s*(?=[A-Za-z0-9])/gi, "$1 ")
    .replace(/<br\s*\/?>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, d, x, n) => (d ? String.fromCodePoint(Number(d)) : x ? String.fromCodePoint(parseInt(x, 16)) : ENTITIES[n.toLowerCase()] ?? all))
    .replace(/[\s\u00A0\u3000]+/g, " ")
    .trim();
}

/**
 * The tables of an HTML fragment as grids: colspan and rowspan are expanded, because a spanning cell is printed once
 * for every row and column it covers. Each table keeps the text printed between it and the previous one. Pure.
 */
export function tablesOf(/** @type {string} */ html) {
  const out = [];
  let last = 0;
  for (const t of html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)) {
    const before = cellText(html.slice(last, t.index).replace(/<\/(p|div|h\d)>/gi, " "));
    last = /** @type {number} */ (t.index) + t[0].length;
    /** @type {(string | undefined)[][]} */
    const grid = [];
    let y = 0;
    for (const tr of t[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      grid[y] ??= [];
      let x = 0;
      for (const td of tr[1].matchAll(/<t([dh])\b([^>]*)>([\s\S]*?)<\/t\1>/gi)) {
        while (grid[y][x] !== undefined) x++;
        const cs = Number(/colspan="?(\d+)/i.exec(td[2])?.[1] ?? 1), rs = Number(/rowspan="?(\d+)/i.exec(td[2])?.[1] ?? 1);
        const text = cellText(td[3]);
        for (let dy = 0; dy < rs; dy++) for (let dx = 0; dx < cs; dx++) (grid[y + dy] ??= [])[x + dx] = text;
        x += cs;
      }
      y++;
    }
    out.push({ before, rows: grid.map((r) => Array.from(r, (c) => c ?? "")) });
  }
  return out;
}

const key = (/** @type {string} */ s) => s.normalize("NFKC").replace(/\s+/g, "");

/** Printed group label → relation. A label not in this list gives no relation (持分法適用会社 mixes two kinds). */
const RELATIONS = /** @type {[RegExp, import("./schema.mjs").AFFILIATE_RELATIONS[number]][]} */ ([
  [/^親会社$/, "parent"],
  [/^(連結子会社|子会社|非連結子会社|持分法適用非連結子会社)$/, "subsidiary"],
  [/^(持分法適用関連会社|関連会社|持分法適用の関連会社)$/, "associate"],
  [/^その他の関係会社$/, "other-affiliate"],
]);
/** 「(連結子会社)」「(1)連結子会社」「２．親会社」 → the bare label, if it is one of RELATIONS. */
export function relationLabel(/** @type {string} */ text) {
  const bare = key(text).replace(/^(?:\(?\d+[).．]|[①-⑳])/, "").replace(/^[(〔[【]|[)〕\]】]$/g, "");
  const hit = RELATIONS.find(([re]) => re.test(bare));
  return hit ? { label: bare, relation: hit[1] } : null;
}
const LABEL_ABOVE = /(?:\(\d+\)|\d+[.．]|[①-⑳]|\()\s*(親会社|連結子会社|子会社|非連結子会社|持分法適用非連結子会社|持分法適用関連会社|持分法適用の関連会社|関連会社|その他の関係会社)\s*\)?(?=\s|$)/g;
/**
 * The last group label printed in the text above a table, e.g. 「(１）連結子会社」「（親会社）」. The label must end
 * where the heading ends: 「1. 連結子会社のうち…」 in a note is a sentence, not a heading.
 */
function relationAbove(/** @type {string} */ before) {
  const text = before.normalize("NFKC");
  const all = [...text.matchAll(LABEL_ABOVE)];
  // A bare label is a heading only when it is the last thing printed before the table (「…の状況】 連結子会社」).
  const bare = /(?:^|\s|】)(親会社|連結子会社|子会社|非連結子会社|持分法適用関連会社|関連会社|その他の関係会社)\s*$/.exec(text);
  if (bare) return relationLabel(bare[1]);
  return all.length ? relationLabel(all[all.length - 1][1]) : null;
}

/** 「（連結子会社） ㈱A」 — a group label printed in front of the name, in the same cell. Split only for a known label. */
export function leadingLabel(/** @type {string} */ cell) {
  const m = /^\s*([(（〔【][^)）〕】]{2,12}[)）〕】])\s*(.+)$/.exec(cell);
  const lab = m ? relationLabel(m[1]) : null;
  return lab && m ? { ...lab, rest: m[2].trim() } : null;
}

/**
 * Which grid columns hold what, from a header row. Null unless each of the five headings is printed once — a heading
 * may cover several adjacent columns (colspan), and those columns are kept together.
 */
export function columnsOf(/** @type {string[]} */ header) {
  const k = header.map(key);
  const find = (/** @type {RegExp} */ re) => {
    const idx = k.map((c, i) => (re.test(c) ? i : -1)).filter((i) => i >= 0);
    return idx.length && new Set(idx.map((i) => header[i])).size === 1 ? idx : null;
  };
  const adjacent = (/** @type {number[]} */ idx) => idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  const name = find(/^(名称|会社名|会社の名称|商号)/), address = find(/^(住所|所在地)/), capital = find(/(資本金|出資金)/);
  const business = find(/事業の内容|事業内容/), voting = find(/議決権/);
  if (!name || !address || !capital || !business || !voting) return null;
  if (![name, address, capital, business].every(adjacent)) return null;
  return { name, address, capital, business, voting };
}

/** The one value a spanned column prints in this row: "" if none, null if its columns print different things. */
function spanned(/** @type {string[]} */ row, /** @type {number[]} */ idx) {
  const values = [...new Set(idx.map((i) => row[i] ?? "").filter((c) => c !== ""))];
  return values.length > 1 ? null : values[0] ?? "";
}

const NOTE_REF = /\s*(?:[(（]\s*注\s*[)）]?|※|\*)\s*[\d０-９,，、・\s]*$/;

/**
 * 【関係会社の状況】 from its HTML. Tables without the five headings (the 主要な損益情報 table, notes) are skipped. In a
 * table that has them, a row is kept only when it has the header's width and a name and a voting ratio; a group label
 * row sets the relation for the rows under it; 「その他N社」 rows are summaries and counted apart.
 */
export function affiliatesOf(/** @type {string} */ html) {
  const stats = { tables: 0, targetTables: 0, dataRows: 0, kept: 0, dropped: 0, summaryRows: 0, labelRows: 0, dropReasons: /** @type {Record<string, number>} */ ({}) };
  const drop = (/** @type {string} */ why) => { stats.dropped++; stats.dropReasons[why] = (stats.dropReasons[why] ?? 0) + 1; };
  const out = [];
  /** @type {{ label: string, relation: string } | null} */
  let current = null;
  for (const t of tablesOf(html)) {
    stats.tables++;
    const above = relationAbove(t.before);
    if (above) current = above;
    const h = t.rows.findIndex((r) => columnsOf(r));
    if (h < 0) continue;
    stats.targetTables++;
    const header = t.rows[h];
    const cols = /** @type {NonNullable<ReturnType<typeof columnsOf>>} */ (columnsOf(header));
    // A header continuation line names what the heading leaves open — the voting sub-columns (所有割合 / 被所有割合),
    // the capital's unit (百万円) — and prints no name and no digit. Some tables print one above every company, so it
    // applies to the rows under it until the next one.
    const isContinuation = (/** @type {string[]} */ r) => r.length === header.length
      && cols.name.every((i) => r[i] === "" || r[i] === header[i]) && r.some((c, i) => c !== "" && c !== header[i])
      && !r.some((c) => /[0-9０-９]/.test(c));
    const headWith = (/** @type {string[] | null} */ r) => header.map((c, i) => (r && r[i] && r[i] !== c ? `${c}／${r[i]}` : c));
    let head = headWith(null);
    const all = [...cols.name, ...cols.address, ...cols.capital, ...cols.business];
    for (const row of t.rows.slice(h + 1)) {
      const filledCells = row.filter((c) => c !== "");
      if (filledCells.length === 0) continue;
      if (row.length === header.length && row.every((c, i) => c === header[i])) { head = headWith(null); continue; } // repeated after a page break
      if (isContinuation(row)) { head = headWith(row); continue; }
      // A group label sits in the name column with the five columns empty; a rowspanning 関係内容 may run beside it.
      const rawName = spanned(row.map((c) => c.replace(NOTE_REF, "")), cols.name);
      // A bracketed label not in RELATIONS (持分法適用会社) still ends the group above it: the rows under it get none.
      const fiveEmpty = [...cols.address, ...cols.capital, ...cols.business, ...cols.voting].every((i) => !row[i]);
      // The other columns can still print something beside a label: the segment (「(国内事業)」), 「（被所有）」, or — when
      // they span the label's row and the company's — the company's own values. A name that is only a label is a label.
      const bracketed = rawName !== null && /^[(（〔【].+[)）〕】]$/.test(rawName.trim());
      if (rawName && (relationLabel(rawName) || (bracketed && fiveEmpty))) {
        current = relationLabel(rawName);
        stats.labelRows++;
        continue;
      }
      if (rawName && /^その他[\d０-９]+社/.test(key(rawName))) { stats.summaryRows++; continue; }
      stats.dataRows++;
      if (row.length !== header.length) { drop("列数が見出しと違う"); continue; }
      if (all.some((i) => cols.voting.includes(i))) { drop("列が重なる"); continue; }
      const [address, capital, business] = [cols.address, cols.capital, cols.business].map((idx) => spanned(row, idx));
      if (rawName === null || address === null || capital === null || business === null) { drop("結合列の値が食い違う"); continue; }
      const lead = leadingLabel(rawName);
      if (lead) current = { label: lead.label, relation: lead.relation };
      const name = (lead?.rest ?? rawName).trim();
      if (!name) { drop("名称が空"); continue; }
      // Voting sub-columns are distinct columns, but a heading spanning two printing one value prints it twice.
      const voting = [...new Map(cols.voting.filter((i) => row[i] !== "").map((i) => [`${head[i]}\u0000${row[i]}`, { header: head[i], printed: row[i] }])).values()];
      if (voting.length === 0) { drop("議決権割合が空"); continue; }
      if (row.join("").includes("\uFFFD")) { drop("文字化け"); continue; }
      out.push({
        name,
        address: address || null,
        capital: capital || null,
        capitalHeader: head[cols.capital[0]],
        business: business || null,
        voting,
        relation: /** @type {any} */ (current?.relation ?? null),
        relationLabel: current?.label ?? null,
      });
      stats.kept++;
    }
  }
  return { value: out.length ? out : null, stats };
}

const escaped = (/** @type {unknown} */ s) => String(s).replace(/\n/g, " ").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const withoutSpace = (/** @type {string} */ s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, "");
/** One affiliate as printed, without the spaces: where a cell breaks a line differs between the two readings. */
const printedRow = (/** @type {any} */ a) => withoutSpace(JSON.stringify([a.name, a.address, a.capital, a.business, a.voting.map((/** @type {any} */ v) => v.printed)]));

/**
 * The affiliates of a filing dump read again from the table it keeps as printed (notes.affiliates), so a correction of
 * the reader needs no second download (JCE-405). A row that was read before keeps its text and takes only its group from
 * the new reading. Null when a company read before is not in the new reading: nothing is then changed.
 * @param {any[]} before @param {any[]} blocks
 */
export function rereadAffiliates(before, blocks) {
  const cell = (/** @type {any} */ c) => (Array.isArray(c) ? `<td colspan="${c[1]}" rowspan="${c[2]}">${escaped(c[0])}</td>` : `<td>${escaped(c)}</td>`);
  const html = blocks.map((b) => (b.type === "table" ? `<table>${b.rows.map((/** @type {any[]} */ r) => `<tr>${r.map(cell).join("")}</tr>`).join("")}</table>` : `<p>${escaped(b.text)}</p>`)).join("");
  const again = affiliatesOf(html).value ?? [];
  const left = before.filter((a) => !relationLabel(a.name));
  const out = again.flatMap((a) => {
    const i = left.findIndex((b) => printedRow(b) === printedRow(a));
    return i < 0 ? [] : [{ ...left.splice(i, 1)[0], relation: a.relation, relationLabel: a.relationLabel }];
  });
  return left.length > 0 ? null : out;
}

// ----------------------------------------------------------------------------------------------------------- driver

/**
 * Everything for one filing. `file` is null when the parts found do not pass the schema — the error is returned, and
 * nothing is repaired.
 * @param {{ companyId: string, docId: string, cache?: string }} a
 */
export function extractShareholders({ companyId, docId, cache = DEFAULT_CACHE }) {
  const csv = readAsrCsv(join(cache, `${docId}-5.zip`));
  const html = readAffiliatesHtml(join(cache, `${docId}-1.zip`));
  const major = csv ? majorShareholdersOf(csv.rows) : null;
  const ownership = csv ? ownershipOf(csv.rows) : null;
  const affiliates = html !== null ? affiliatesOf(html) : null;
  const periodEnd = csv?.periodEnd ?? null;
  const filedAt = csv?.filedAt;
  const dei = (/** @type {string} */ id) => csv?.rows.find((r) => local(r["要素ID"] ?? "") === id)?.["値"]?.trim();
  const target = dei("IdentificationOfDocumentSubjectToAmendmentDEI") ?? "";
  const amendsDocId = dei("AmendmentFlagDEI") === "true" ? (/^S100[0-9A-Z]{4}$/.test(target) ? target : null) : undefined;
  const candidate = {
    companyId,
    source: { docId, periodEnd, ...(filedAt && { filedAt }), ...(amendsDocId !== undefined && { amendsDocId }), documentTypes: [...(csv ? ["csv"] : []), ...(html !== null ? ["ixbrl"] : [])] },
    majorShareholders: major?.value ?? null,
    ownership,
    affiliates: affiliates?.value ?? null,
  };
  const parsed = shareholdersFileSchema.safeParse(candidate);
  return {
    file: parsed.success ? parsed.data : null,
    error: parsed.success ? null : parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
    csvFound: csv !== null,
    htmlFound: html !== null,
    affiliatesBlockFound: csv ? csv.rows.some((r) => local(r["要素ID"] ?? "") === "OverviewOfAffiliatedEntitiesTextBlock") : null,
    major: major && { ranksSeen: major.ranksSeen, dropped: major.dropped, dropReasons: major.dropReasons, printedCheck: majorRatiosPrinted(csv?.rows ?? [], major.value) },
    affiliateStats: affiliates?.stats ?? null,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const opt = (/** @type {string} */ n) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
  const companyId = opt("--company") ?? "unknown";
  const cache = opt("--cache") ?? DEFAULT_CACHE;
  if (!args[0]) { console.error("usage: extract-shareholders.mjs <docId> [--company <id>] [--cache <dir>]"); process.exit(2); }
  console.log(JSON.stringify(extractShareholders({ companyId, docId: args[0], cache }), null, 2));
}
