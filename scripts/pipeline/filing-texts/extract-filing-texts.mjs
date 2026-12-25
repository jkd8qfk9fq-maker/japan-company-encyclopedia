#!/usr/bin/env node
/**
 * 段階3（定性テキスト引用）: 有報の「経営方針、経営環境及び対処すべき課題等」と「事業等のリスク」を
 * 原文のまま、段落と表の構造で取り出す（JCE-325）。
 *
 * type=5（XBRL→CSV）のテキストブロックは改行も表の区切りも失った平文なので、構造は type=1 の
 * 本文インラインXBRL（ixbrl.htm）から取る。取り出した文が正しい範囲か（取り漏れ・取り違え・
 * 入れ子の重複がないか）は、同じ要素の type=5 平文と正規化して一致することで確かめる。
 * 一致しないものは表示しない — 構造を取る過程でどこかを落としたか足したかが、平文側から
 * 見て説明できないからである。
 *
 * 要約・言い換え・見出しの創作はしない。見出しも原文にある `<h3>` 等の文字列をそのまま段落として
 * 残すだけで、見出しとして機械同定はしない（設計書 §1: 番号表記の見出しは段落内に現れ、同定は危うい）。
 *
 * スキーマはまだ本番データ（src/data）が無いのでここに置く。表示が承認されて
 * `src/data/filing-texts.json` を作る段で `src/lib/content/schemas.ts` へ移す。
 *
 * CLI（キャッシュのみ。ネットワークには出ない）:
 *   node scripts/pipeline/filing-texts/extract-filing-texts.mjs --cache <documents dir> --doc <docId> [--with-text]
 */
import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

export const ISSUES_ELEMENT = "jpcrp_cor:BusinessPolicyBusinessEnvironmentIssuesToAddressEtcTextBlock";
export const RISKS_ELEMENT = "jpcrp_cor:BusinessRisksTextBlock";

// ---------------------------------------------------------------- HTML（type=1）

const NAMED_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };

/** 実体参照を文字に戻す。知らない名前付き実体はそのまま残す（推測で置き換えない）。 */
export function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
  });
}

const TAG = /<(\/?)([A-Za-z][\w.:-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|<!--[\s\S]*?-->/g;

/**
 * 要素名 `element` の ix:nonNumeric の中身（HTML）を返す。入れ子の ix:nonNumeric を数えて対応する
 * 閉じタグまでを取る — 対処すべき課題の中に別のテキストブロックが入れ子になっている有報がある。
 * @returns {{ html: string, continued: boolean } | null}
 */
export function findTextBlock(html, element) {
  TAG.lastIndex = 0;
  let match;
  while ((match = TAG.exec(html))) {
    if (match[1] || !/^ix:nonNumeric$/i.test(match[2] ?? "")) continue;
    const name = /\sname\s*=\s*"([^"]*)"/.exec(match[3] ?? "")?.[1];
    if (name !== element) continue;
    // continuedAt は本文が ix:continuation に分かれていることを示す。継ぎ合わせ方を推測せず、未対応として返す。
    const continued = /\scontinuedAt\s*=/.test(match[3] ?? "");
    const start = TAG.lastIndex;
    let depth = 1;
    let inner;
    while ((inner = TAG.exec(html))) {
      if (!/^ix:nonNumeric$/i.test(inner[2] ?? "") || inner[4]) continue;
      depth += inner[1] ? -1 : 1;
      if (depth === 0) return { html: html.slice(start, inner.index), continued };
    }
    return null;
  }
  return null;
}

const PARAGRAPH_TAGS = new Set(["p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "li", "ul", "ol", "dl", "dt", "dd", "blockquote", "pre"]);

/** HTMLの空白規則どおり、ソース上の改行・タブ・連続空白を1つの空白にする。NBSP・全角空白は原文の文字なので残す。 */
function collapseSourceWhitespace(text) {
  return text.replace(/[ \t\r\n\f]+/g, " ");
}

/** 段落の前後の空白（NBSP・全角空白を含む）だけを落とす。中の文字は変えない。 */
function trimAll(text) {
  return text.replace(/^[\s\u00a0\u3000]+|[\s\u00a0\u3000]+$/g, "");
}

/**
 * テキストブロックのHTMLを段落と表の並びにする。段落はブロック要素（p, div, h*, li…）の境界で区切り、
 * 中身の文字はそのまま（`<br>` は改行）。空白だけの段落は版面の余白なので落とす。
 * 表は tr → 行、td/th → セル。セルの中の段落境界は改行で残す。入れ子の表は外側のセルの文字に含める。
 * @returns {{ blocks: Array<{type:"paragraph",text:string}|{type:"table",rows:string[][]}>, images: number }}
 */
export function htmlToBlocks(html, { spans = false } = {}) {
  const blocks = [];
  let images = 0;
  let paragraph = "";
  let table = null; // { rows, row, cell, depth }
  const flushParagraph = () => {
    const text = trimAll(paragraph.split("\n").map(trimAll).join("\n"));
    if (text) blocks.push({ type: "paragraph", text });
    paragraph = "";
  };
  const appendText = (text) => {
    if (table && table.cell !== null) table.cell += text;
    else if (!table) paragraph += text;
    // 表の中でセルの外にある文字（tr と td の間の空白）は捨てる。
  };
  let last = 0;
  TAG.lastIndex = 0;
  let match;
  const consume = (until) => {
    if (until > last) appendText(decodeEntities(collapseSourceWhitespace(html.slice(last, until))));
  };
  while ((match = TAG.exec(html))) {
    consume(match.index);
    last = TAG.lastIndex;
    if (match[0].startsWith("<!--")) continue;
    const closing = Boolean(match[1]);
    const name = match[2].toLowerCase();
    if (name === "img") {
      images += 1;
      continue;
    }
    if (name === "br") {
      appendText("\n");
      continue;
    }
    if (name === "table") {
      if (!table) {
        if (!closing) {
          flushParagraph();
          table = { rows: [], row: null, cell: null, depth: 0 };
        }
      } else if (!closing) {
        // 入れ子の表: 構造は外側に揃え、中身は外側のセルの文字として残す。
        table.depth += 1;
        if (table.cell !== null) table.cell += "\n";
      } else if (table.depth > 0) {
        table.depth -= 1;
        if (table.cell !== null) table.cell += "\n";
      } else {
        if (table.row?.length) table.rows.push(table.row);
        if (table.rows.length) blocks.push({ type: "table", rows: table.rows });
        table = null;
      }
      continue;
    }
    if (table) {
      if (table.depth === 0 && name === "tr") {
        if (!closing) table.row = [];
        else if (table.row) {
          // セルの無い <tr></tr> は版面の余白行で、文字を持たない。
          if (table.row.length) table.rows.push(table.row);
          table.row = null;
        }
      } else if (table.depth === 0 && (name === "td" || name === "th")) {
        if (!closing) {
          table.cell = "";
          table.span = spans ? ["colspan", "rowspan"].map((a) => Number(new RegExp(`\\b${a}\\s*=\\s*["']?(\\d+)`, "i").exec(match[0])?.[1] ?? 1)) : [1, 1];
        } else if (table.cell !== null) {
          const text = trimAll(table.cell.split("\n").map(trimAll).filter(Boolean).join("\n"));
          // With { spans }, a cell printed over several columns or rows says so: [text, colspan, rowspan] (JCE-392).
          (table.row ??= []).push(table.span.some((n) => n > 1) ? [text, ...table.span] : text);
          table.cell = null;
        }
      } else if (closing && table.cell !== null && (PARAGRAPH_TAGS.has(name) || ["tr", "td", "th"].includes(name))) {
        // セル内の段落境界と、入れ子の表のセル・行の境界は改行で残す。
        table.cell += "\n";
      }
      continue;
    }
    if (PARAGRAPH_TAGS.has(name)) flushParagraph();
  }
  consume(html.length);
  if (table) {
    // 閉じていない表は構造が信用できない — 壊れた入力としてそのまま失敗させる。
    throw new Error("table が閉じていない");
  }
  flushParagraph();
  return { blocks, images };
}

// ---------------------------------------------------------------- CSV（type=5）

/** type=5 のCSV本文（UTF-16LE をデコード済み、タブ区切り・各セル二重引用符）から要素の値を返す。 */
export function csvTextBlockValue(csvText, element) {
  const lines = csvText.split(/\r?\n/).filter(Boolean);
  if (!lines.length) return null;
  // セルは "…" で囲まれ、中の " は "" と二重に書かれる（CSVの通常のエスケープ）。
  const unquote = (cell) => {
    const bare = cell.replace(/^\ufeff/, "");
    return /^".*"$/s.test(bare) ? bare.slice(1, -1).replace(/""/g, '"') : bare;
  };
  const header = lines[0].split("\t").map(unquote);
  const idColumn = header.indexOf("要素ID");
  const valueColumn = header.indexOf("値");
  if (idColumn < 0 || valueColumn < 0) return null;
  const values = [];
  for (const line of lines.slice(1)) {
    const cells = line.split("\t");
    if (unquote(cells[idColumn] ?? "") === element) values.push(unquote(cells[valueColumn] ?? ""));
  }
  // 同じ要素が2つ以上あるとどちらが本文か決められない — 照合不能として null。
  return values.length === 1 ? values[0] : null;
}

// ---------------------------------------------------------------- 照合

/**
 * 照合用の正規化。吸収するのは次だけ:
 * 1. 空白類（ASCII空白・改行・タブ・NBSP U+00A0・全角空白 U+3000・BOM・その他 Unicode の空白）をすべて除く。
 *    type=5 は段落境界で空白を入れたり入れなかったりし、type=1 の余白段落は &#160; で書かれるため。
 * 2. 実体参照のデコード（type=5 側に残っていた場合に備える）。
 * 文字の置き換え（全角半角の統一、NFKC 等）はしない — それをすると取り違えを見逃す。
 */
export function normalizeForMatch(text) {
  return decodeEntities(text).replace(/[\s\u00a0\u3000\ufeff\u200b]+/g, "");
}

/**
 * type=5 の変換は、本文に文字として書かれた「<…>」（HTMLでは &lt;…&gt;、例「<データセキュリティ事業>」）を
 * タグとみなして中身ごと消す（パイロット実測 2026-12-19、50社100要素中2件）。type=1 から取った原文には
 * 残すのが正しいので、照合のときだけ type=1 側から同じ形を除いて比べる。除くのは改行を含まない
 * 「<」から最初の「>」までに限る。
 */
export function dropTagLikeText(text) {
  return text.replace(/<[^<>\n]*>/g, "");
}

/** 段落と表を、読む順に1本の文字列にする（照合用）。 */
export function blocksToPlainText(blocks) {
  return blocks.map((block) => (block.type === "paragraph" ? block.text : block.rows.map((row) => row.join("")).join(""))).join("");
}

/**
 * type=1 から取った段落・表と、type=5 の平文を正規化して比べる。
 * 正規化（normalizeForMatch）に加え、type=1 側だけ dropTagLikeText を通す。
 * @returns {{ match: true } | { match: false, position: number, extractedLength: number, csvLength: number }}
 *   position は正規化後の文字列で最初に食い違う位置（0始まり）。
 */
export function compareWithCsv(blocks, csvValue) {
  const a = normalizeForMatch(dropTagLikeText(blocksToPlainText(blocks)));
  const b = normalizeForMatch(csvValue);
  if (a === b) return { match: true };
  let position = 0;
  while (position < a.length && position < b.length && a[position] === b[position]) position += 1;
  return { match: false, position, extractedLength: a.length, csvLength: b.length };
}

// ---------------------------------------------------------------- スキーマ

const originalText = z
  .string()
  .refine((text) => !text.includes("\ufffd"), "文字化け（U+FFFD）を含む");
const nonEmptyText = originalText.refine((text) => text.trim().length > 0, "空のテキスト");

export const filingTextBlockSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("paragraph"), text: nonEmptyText }),
  z
    .strictObject({ type: z.literal("table"), rows: z.array(z.array(originalText).min(1)).min(1) })
    .refine((table) => table.rows.some((row) => row.some((cell) => cell.trim())), "空の表"),
]);

const sectionSchema = (element) =>
  z.strictObject({ element: z.literal(element), blocks: z.array(filingTextBlockSchema).min(1) });

export const filingTextEntrySchema = z
  .strictObject({
    fiscalYear: z.string().regex(/^\d{4}年\d{1,2}月期$/),
    periodEnd: z.iso.date(),
    docId: z.string().regex(/^S100[0-9A-Z]{4}$/),
    sourceId: z.string().min(1),
    retrievedAt: z.iso.date(),
    // 照合に通らなかった要素は載せない（表示しない）。両方とも無い会社はファイルに載せない。
    issues: sectionSchema(ISSUES_ELEMENT).optional(),
    risks: sectionSchema(RISKS_ELEMENT).optional(),
  })
  .refine((entry) => entry.issues || entry.risks, "issues と risks のどちらも無い");

export const filingTextsSchema = z.record(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), filingTextEntrySchema);

// ---------------------------------------------------------------- キャッシュの zip（読み取りのみ）

function zipEntries(zip) {
  return execFileSync("unzip", ["-Z1", zip], { encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter(Boolean);
}

function zipRead(zip, entry) {
  return execFileSync("unzip", ["-p", zip, entry], { maxBuffer: 256 << 20, stdio: ["ignore", "pipe", "ignore"] });
}

/**
 * キャッシュにある docId の type=1 と type=5 から、2要素を抽出・照合した結果を返す。zip は展開せず
 * 標準出力で読む（キャッシュに書かない）。
 */
export function extractFromCache(cacheDocumentsDir, docId) {
  const zip1 = join(cacheDocumentsDir, `${docId}-1.zip`);
  const zip5 = join(cacheDocumentsDir, `${docId}-5.zip`);
  const result = { docId, retrievedAt: existsSync(zip1) ? statSync(zip1).mtime.toISOString().slice(0, 10) : null, elements: {} };
  let htmls;
  let csvs;
  try {
    // EDINET は zip でない応答（エラーJSON等）を返すことがあり、キャッシュにそのまま残っている。
    const htmlFiles = existsSync(zip1) ? zipEntries(zip1).filter((name) => /^XBRL\/PublicDoc\/.*honbun.*ixbrl\.htm$/.test(name)) : [];
    const csvFiles = existsSync(zip5) ? zipEntries(zip5).filter((name) => /^XBRL_TO_CSV\/jpcrp.*\.csv$/.test(name)) : [];
    htmls = htmlFiles.map((name) => zipRead(zip1, name).toString("utf8"));
    csvs = csvFiles.map((name) => zipRead(zip5, name).toString("utf16le"));
  } catch {
    for (const key of ["issues", "risks"]) result.elements[key] = { found: 0, status: "zip-unreadable" };
    return result;
  }
  for (const [key, element] of [["issues", ISSUES_ELEMENT], ["risks", RISKS_ELEMENT]]) {
    const found = htmls.map((html) => findTextBlock(html, element)).filter(Boolean);
    const csvValues = csvs.map((text) => csvTextBlockValue(text, element)).filter((value) => value !== null);
    const entry = { found: found.length };
    result.elements[key] = entry;
    if (found.length !== 1) {
      entry.status = found.length ? "duplicate-in-html" : "not-found-in-html";
      continue;
    }
    if (found[0].continued) {
      entry.status = "continuation";
      continue;
    }
    try {
      const { blocks, images } = htmlToBlocks(found[0].html);
      entry.blocks = blocks;
      entry.images = images;
    } catch (error) {
      entry.status = "parse-error";
      entry.error = String(error.message);
      continue;
    }
    if (!entry.blocks.length) {
      entry.status = "empty";
      continue;
    }
    const schema = filingTextBlockSchema.array().min(1).safeParse(entry.blocks);
    if (!schema.success) {
      entry.status = "schema-rejected";
      entry.error = schema.error.issues[0]?.message;
      continue;
    }
    if (csvValues.length !== 1) {
      entry.status = csvValues.length ? "duplicate-in-csv" : "not-found-in-csv";
      continue;
    }
    entry.comparison = compareWithCsv(entry.blocks, csvValues[0]);
    entry.status = entry.comparison.match ? "matched" : "mismatch";
    entry.csvValue = csvValues[0];
  }
  return result;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const option = (name) => {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
  };
  const cache = option("--cache");
  const docIds = (option("--doc") ?? "").split(",").filter(Boolean);
  if (!cache || !docIds.length) {
    console.error("usage: extract-filing-texts.mjs --cache <documents dir> --doc <docId[,docId…]> [--with-text]");
    process.exit(2);
  }
  const withText = args.includes("--with-text");
  const out = docIds.map((docId) => {
    const result = extractFromCache(cache, docId);
    if (!withText) for (const entry of Object.values(result.elements)) delete entry.csvValue;
    return result;
  });
  process.stdout.write(`${JSON.stringify(out)}\n`);
}
