#!/usr/bin/env node
/**
 * The votes of shareholders' meetings, from the 臨時報告書 votes-dump.mjs collected (JCE-419): each proposal, and each candidate
 * where a proposal elects several, with the votes and the result as printed.
 *
 *   node scripts/pipeline/meeting-votes.mjs --dump <dir with votes.jsonl.gz> [--write]
 *
 * A meeting is kept only when every row that prints votes also prints a result, has a title to stand under, and prints a
 * 賛成率 its own votes allow. A meeting whose report was corrected later is left out: the correction prints only what changed.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { eraDate, gridOf } from "./filing-tables.mjs";

const tidy = (/** @type {unknown} */ s) => String(s ?? "").normalize("NFKC").replace(/\s+/g, " ").trim();
const plain = (/** @type {unknown} */ s) => tidy(s).replace(/ /g, "");
/** Without the reference marks 「(注)1」. */
const bare = (/** @type {unknown} */ s) => tidy(tidy(s).replace(/[(\[]\s*(注|※)[^)\]]*[)\]]\s*[\d,、]*|※\s*\d*|\*\d+/g, ""));
const DASH = /^[-－―‐–—ー]*$/;
/** 「第2号議案」 → 2; a meeting's only proposal is printed 「議案」 → 0. */
const numberOf = (/** @type {string} */ s) => { const m = /^[^第議]{0,12}(?:第(\d+)号?議案|議案(\d+))/.exec(plain(s)); return m ? Number(m[1] ?? m[2]) : /^[^第議]{0,12}議案/.test(plain(s)) ? 0 : null; };
const titleOf = (/** @type {string} */ s) => { const t = tidy(tidy(s).replace(/^[^第議]{0,12}(第 ?\d+ ?号? ?)?議 ?案 ?\d*[:：]?/, "")); const title = /^(.*?件(?: ?[(「][^)」]*[)」])?)(?= |$)/.exec(t)?.[1] ?? t.replace(/(件)[^件]*$/, "$1"); return /件/.test(t) && isTitle(title) ? title : null; };
/** Prose about a proposal can hold the word 件 too: a title is no sentence and starts with no particle. */
const isTitle = (/** @type {string} */ t) => !/。|議案/.test(t.replace(/[(（][^()（）]*[)）]/g, "").replace(/[(（][^()（）]*[)）]/g, "")) && !/^[のでにをはが、]/.test(t);

/** 「第1号議案 取締役2名選任の件 森 貴文」 → its number, its title, and what stands after the title. @param {string} printed */
function partsOf(printed) {
  // 「(会社提案及び株主提案) 第1号議案」: who proposed it is read apart.
  const label = tidy(printed).replace(/^[(<〈《【\[][^)>〉》】\]]*提案[^)>〉》】\]]*(\([^)]*\))?[)>〉》】\]]\s*/, "");
  const number = numberOf(label);
  const rest = tidy(tidy(label).replace(/^[^第議]{0,12}(第 ?\d+ ?号? ?)?議 ?案 ?\d*[:：]?/, ""));
  // 「…の件(商号変更)」 is all title.
  const m = /^(.*?件(?: ?[(「][^)」]*[)」])?)(?: (.*))?$/.exec(rest) ?? /^(.*件(?: ?[(「\[〔].*[)」\]〕])?)\s*(.*)$/.exec(rest);
  return { number, title: m ? tidy(m[1]) : null, after: m ? tidy(m[2] ?? "") : number === null ? tidy(label) : rest };
}
/** A candidate's name: without its number in the list, and without the spaces that spread a name over its column. @param {string} s */
const nameOf = (s) => tidy(s.replace(/(?<=[^\x00-\x7f]) (?=[^\x00-\x7f])/g, "").replace(/^\(数字は候補者番号\)/, "").replace(/^[(]?注\d*[)]/, "").trim().replace(/^候補者(番号)?/, "").trim().replace(/^[①-⑳・]|^[(\[]?\d{1,2}[)\].．:]? ?/, "").replace(/氏$/, ""));

/** The table with each cell replaced by where it was printed, so a cell over several rows is known as one. @param {any[][]} rows */
const originsOf = (rows) => gridOf(rows.map((r, y) => r.map((c, x) => (Array.isArray(c) ? [`${y},${x}`, c[1], c[2]] : `${y},${x}`))));

/** @param {any[]} blocks */
export function readMeeting(blocks) {
  const from = blocks.findIndex((b) => b.type !== "table" && /報告内容/.test(plain(b.text)));
  if (from < 0) return { reason: "報告内容がない" };
  const body = blocks.slice(from + 1);
  /** @type {string[]} */
  const lines = body.flatMap((b) => (b.type === "table" ? gridOf(b.rows).map((r) => [...new Set(r.map(tidy))].filter(Boolean).join(" ")) : [tidy(b.text)]));
  const date = lines.slice(0, 12).map((l) => eraDate(/(\d{4}|令和(\d+|元))年\d{1,2}月\d{1,2}日/.exec(plain(l))?.[0] ?? "")).find((d) => d);
  if (!date) return { reason: "開催日を読めない" };

  /** @typedef {"shareholders" | "both" | null} By who put the proposal, when not the company alone */
  /** @type {Map<number, { title: string, by: By }>} */
  const titles = new Map();
  /** @type {By} */
  let by = null;
  const proposer = (/** @type {string} */ s) => (/株主提案/.test(s) ? (/会社提案/.test(s) ? "both" : "shareholders") : null);
  for (const [n, line] of lines.entries()) {
    const s = plain(line);
    // 「<株主提案(第4号議案から第6号議案まで)>」 stands over the proposals it names, in the text and again in the table.
    if (s.length < 60 && !/。/.test(s) && !/の件/.test(s)) { if (/株主提案|会社提案/.test(s)) by = proposer(s); }
    const no = numberOf(line);
    if (no === null || titles.has(no)) continue;
    // A long title runs on into the next line.
    const title = titleOf(line) ?? titleOf(`${line}${lines[n + 1] ?? ""}`);
    if (title && title.length < 160) titles.set(no, { title, by: proposer(s) ?? by });
  }

  /** @type {{ proposal: number, who: string | null, votes: [number, number, number | null], rate: string, passed: boolean }[]} */
  const items = [];
  let tables = 0;
  for (const b of body) {
    if (b.type !== "table") continue;
    const grid = gridOf(b.rows);
    const y = grid.findIndex((r) => r.some((c) => /^①?賛成/.test(plain(c)) && !/割合|率|比/.test(plain(c))) && r.some((c) => /^反対/.test(plain(c))));
    if (y < 0) continue;
    tables++;
    const low = grid[y].map((_, x) => [...new Set(grid.slice(0, y + 1).map((r) => plain(r[x])))].join(""));
    const last = low.map((h, x) => plain(grid[y][x]) || h);
    const at = (/** @type {RegExp} */ re, /** @type {RegExp} */ not = /^$/) => last.flatMap((h, x) => (re.test(h) && !not.test(h) ? [x] : []));
    const [yes, no, abstain] = [at(/^①?賛成/, /割合|率|比|%/), at(/^反対/, /割合|率|比|%/), at(/^棄権/, /割合|率|比|%/)];
    if (yes.length !== 1 || no.length !== 1 || abstain.length > 1) return { reason: "列を特定できない" };
    const origin = originsOf(b.rows);
    const label = low.map((_, x) => x).filter((x) => x < Math.min(yes[0], no[0]) && !/可否|結果|要件|数|率|割合/.test(last[x]));
    /** @type {number | null} */
    let current = null;
    /** @type {string | undefined} The result printed once, beside the proposal, for all its candidates. */
    let shared;
    for (let g = y + 1; g < grid.length; ) {
      // Rows under one vote cell are one row: the number of a proposal above, its title below.
      let end = g + 1;
      while (end < grid.length && plain(grid[g][yes[0]]) !== "" && origin[end][yes[0]] === origin[g][yes[0]]) end++;
      const group = grid.slice(g, end);
      g = end;
      const r = group[0];
      const linesOf = (/** @type {number} */ x) => String(r[x] ?? "").split("\n").map(bare).filter(Boolean);
      const voted = linesOf(yes[0]);
      const across = origin[end - group.length][yes[0]] === origin[end - group.length][label[0] ?? 0];
      const names = [...new Set(label.flatMap((x) => group.map((q) => String(q[x] ?? ""))))].flatMap((c) => c.split("\n")).map(bare).filter((c) => c && !DASH.test(plain(c)) && !/^[\d,]{3,}個?$/.test(plain(c)));
      const rest = [...new Set(low.map((_, x) => x).filter((x) => x > Math.min(yes[0], no[0]) || !label.includes(x)).filter((x) => x !== yes[0] && x !== no[0] && x !== abstain[0]))];
      const many = across ? 0 : voted.length;
      if (many > 1 && (linesOf(no[0]).length !== many || names.length < many)) return { reason: "行の数が合わない" };
      // What stands over the names of one cell is the proposal they belong to.
      const over = many > 1 ? names.slice(0, names.length - many).join(" ") : "";
      for (const text of [over, ...(many > 1 ? [] : [names.join(" ")])]) {
        const { number, title } = partsOf(text);
        if (number !== null && number !== current) { current = number; shared = undefined; }
        if (number !== null && title && isTitle(title) && !titles.has(number)) titles.set(number, { title, by: proposer(plain(text)) });
      }
      const outcomeOf = (/** @type {string[]} */ cells) => { const found = new Set(cells.flatMap((c) => /可決(?!要件)|否決/.exec(c)?.[0] ?? [])); return found.size === 1 ? [...found][0] : undefined; };
      if (many === 0 || !/\d/.test(voted.join(""))) { shared = outcomeOf(rest.map((x) => plain(r[x]))) ?? shared; continue; }
      for (let k = 0; k < many; k++) {
        const cell = (/** @type {number} */ x) => { const all = linesOf(x); return many === 1 ? [...new Set(group.map((q) => bare(q[x])))].join(" ") : all.length === many ? all[k] : all.length === 1 ? all[0] : ""; };
        const [f, a, w] = [yes[0], no[0], abstain[0]].map((x) => { if (x === undefined) return null; const t = plain(cell(x)).replace(/[個票]$/, ""); if (t === "" && x === abstain[0]) return null; return t !== "" && DASH.test(t) ? 0 : /^(\d{1,3}(,\d{3})*|\d+)$/.test(t) ? Number(t.replaceAll(",", "")) : NaN; });
        if (f === null || a === null || [f, a, w].some((v) => Number.isNaN(v))) return { reason: "賛否の数を読めない" };
        const cells = [...new Set(rest.map((x) => plain(cell(x))))];
        const outcome = outcomeOf(cells) ?? shared;
        if (!outcome) return { reason: "結果を読めない" };
        const rates = [...new Set(cells.flatMap((c) => [...c.matchAll(/(?<![\d.,])\d{1,3}(?:\.\d+)?(?![\d,])/g)].map((m) => m[0]).filter((v) => v.includes(".") || c.includes("%"))))];
        // 「賛成(反対)割合」 of a rejected proposal may be the share against: only what the votes themselves allow is taken.
        const most = f + a === 0 ? 0 : (f / (f + a)) * 100;
        const rate = rates.filter((v) => Number(v) <= most + 1 && Number(v) >= most * 0.4);
        if (rate.length !== 1) return { reason: "賛成率を読めない" };
        if ((current === null || !titles.has(current)) && titles.size === 1) current = [...titles.keys()][0];
        const proposal = current === null ? undefined : titles.get(current);
        if (current === null || !proposal) return { reason: "議案の名前がない" };
        const own = partsOf(many > 1 ? names[names.length - many + k] : names.join(" "));
        // A part of a proposal voted on by itself is named by its own title.
        const part = own.title && own.number === null && plain(own.title) !== plain(proposal.title) ? own.title : "";
        const who = nameOf(own.after) || part || null;
        const passed = outcome === "可決";
        if (passed && Number(rate[0]) <= 50) return { reason: "可決なのに賛成が半数以下" };
        // 三井物産 and オリエンタルチェン printed 否決 for proposals that passed, and corrected it later.
        if (!passed && Number(rate[0]) > 67) return { reason: "否決なのに賛成が3分の2を超える" };
        if (who && (!/\p{L}/u.test(who) || /議案|提案/.test(who))) return { reason: "候補者の名前を読めない" };
        items.push({ proposal: current, who, votes: [f, a, w], rate: rate[0], passed });
      }
    }
  }
  if (tables === 0 || items.length === 0) return { reason: "賛否の表がない" };
  // One vote on the whole proposal, whose title the table words a little differently from the text (inpex): no candidate.
  for (const i of items) if (i.who?.endsWith("件") && items.filter((o) => o.proposal === i.proposal).length === 1) i.who = null;
  const seen = items.map((i) => `${i.proposal}|${i.who}`);
  if (new Set(seen).size !== seen.length) return { reason: "同じ議案と候補者が2度ある" };
  const used = [...new Set(items.map((i) => i.proposal))];
  // The filing's own checks: 「N名選任」 says how many candidates there are, and proposals are numbered 1, 2, 3 without a gap.
  if (used.some((n, k) => (used.length === 1 && n === 0 ? false : n !== k + 1))) return { reason: "議案の番号がとんでいる" };
  for (const n of used) {
    const seats = [...(titles.get(n)?.title ?? "").matchAll(/(\d+)名(?:の)?選任/g)].reduce((sum, m) => sum + Number(m[1]), 0);
    const all = [...(titles.get(n)?.title ?? "").matchAll(/(\d+)名/g)].reduce((sum, m) => sum + Number(m[1]), 0);
    if (seats > 0 && ![seats, all].includes(items.filter((i) => i.proposal === n).length)) return { reason: "候補者の人数が合わない" };
  }
  // A proposal in the text without a row was withdrawn, or not read: either way it must not vanish silently.
  if ([...titles.keys()].some((n) => !used.includes(n))) return { reason: "賛否のない議案がある" };
  if (lines.some((l) => /株主提案/.test(plain(l))) && !used.some((n) => titles.get(n)?.by)) return { reason: "株主提案を特定できない" };
  // Where the filing names the numbers itself, they decide.
  const named = /株主提案[^。]{0,6}?第(\d+)号議案(?:から|~|乃至|ないし)第(\d+)号議案/.exec(lines.map(plain).join("|"));
  if (named && used.some((n) => (titles.get(n)?.by !== null) !== (n >= Number(named[1]) && n <= Number(named[2])))) return { reason: "株主提案の範囲が合わない" };
  return {
    value: {
      date,
      proposals: used.map((n) => {
        const t = /** @type {{ title: string, by: By }} */ (titles.get(n));
        return { number: n, title: t.title, ...(t.by ? { by: t.by } : {}), votes: items.filter((i) => i.proposal === n).map(({ who, votes, rate, passed }) => ({ ...(who ? { who } : {}), for: votes[0], against: votes[1], abstain: votes[2], rate, passed })) };
      }),
    },
  };
}

if (process.argv[1]?.endsWith("meeting-votes.mjs")) {
  const args = process.argv.slice(2);
  const dump = args[args.indexOf("--dump") + 1];
  if (!args.includes("--dump") || !dump) throw new Error("--dump が必要です");
  /** @type {any[]} */
  const reports = gunzipSync(readFileSync(join(dump, "votes.jsonl.gz"))).toString("utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const corrected = new Set(reports.filter((r) => r.docTypeCode === "190").map((r) => r.parentDocId));
  /** @type {Record<string, number>} */
  const counts = {};
  /** @type {Map<string, any[]>} */
  const byCompany = new Map();
  for (const r of reports) {
    if (r.docTypeCode !== "180") continue;
    const read = corrected.has(r.docId) ? { reason: "あとで訂正された" } : readMeeting(r.blocks);
    // A meeting is reported within days of being held; anything else is a date read from the wrong line.
    const days = "value" in read && read.value ? (Date.parse(r.submittedAt) - Date.parse(read.value.date)) / 86_400_000 : 0;
    const reason = "value" in read ? (days < 0 || days > 60 ? "開催日と提出日が離れている" : null) : read.reason;
    counts[reason ?? "読めた"] = (counts[reason ?? "読めた"] ?? 0) + 1;
    if (!reason && "value" in read) byCompany.set(r.id, [...(byCompany.get(r.id) ?? []), { docId: r.docId, ...read.value }]);
  }
  console.log(`読めた会社 ${byCompany.size} / ` + Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(" / "));
  if (args.includes("--write")) {
    const ids = [...byCompany.keys()].sort();
    const PARTS = 4;
    const size = Math.ceil(ids.length / PARTS);
    for (let n = 0; n < PARTS; n++) {
      const companies = ids.slice(n * size, (n + 1) * size).map((id) => `  ${JSON.stringify(id)}: ${JSON.stringify((byCompany.get(id) ?? []).sort((a, b) => b.date.localeCompare(a.date)))}`);
      writeFileSync(join(process.cwd(), `src/data/meeting-votes-${n}.json`), `{\n "source": "EDINET（金融庁）臨時報告書",\n "companies": {\n${companies.join(",\n")}\n }\n}\n`);
    }
  }
}
