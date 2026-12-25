/**
 * Backfill 平均年齢・人的資本開示 (JCE-261) into src/data/human-capital.json.
 *
 *   node scripts/pipeline/backfill-human-capital.mjs [--write] [--limit N] [--stale-only] [<company-id> …]
 *
 * --stale-only is the recurring lane (docs/automation-map.md): it re-reads only the companies
 * whose layer row no longer matches the workforce it would merge onto — no row, a different
 * fiscalYear, or a different docId — and merges them into the existing file, so the monthly
 * run touches the handful of companies a new 有報 moved instead of all ~3,900. Rows for
 * companies it did not re-read are carried over untouched; a result under 90% of the existing
 * row count is refused, so a broken run cannot shrink the layer.
 *
 * The figures — 平均年齢, 管理職に占める女性労働者の割合, 男性労働者の育児休業取得率,
 * 労働者の男女の賃金の差異（全労働者）, all of the 提出会社 — are read from the XBRL of the
 * very filing each entry's `workforce` already cites (its source's docId, or the docID in
 * its EDINET PDF URL). Nothing is fetched for a different period and nothing is estimated:
 * a company whose filing does not tag an item simply has no value for it, and the page
 * leaves the item out.
 *
 * Why a consolidated file rather than fields in every company JSON: this is a mechanical
 * facts layer over ~3,900 entries (the headquarters.json / websites.json shape), regenerated
 * whole by this script. New registrations carry the same fields inside `workforce` itself
 * (evidence-pack workforceFigures, JCE-261); the repository merges this file under the
 * entry's own fields only while the fiscal years agree, so a refreshed entry never shows
 * last year's ratios beside this year's salary.
 *
 * Verification gate: the extracted 従業員数・平均年間給与・平均勤続年数 must agree with the
 * registered workforce wherever both exist. A disagreement means the cited document is not
 * the one the workforce was read from (a correction, a re-registration) — the company is
 * skipped and reported, never written from an unverified document. The one exception is a
 * filing whose own XBRL tag contradicts its printed table, verified against the printed
 * 【従業員の状況】 and recorded in VERIFIED_SALARY_TAG_ERRORS below (JCE-266): only that exact
 * document, registered value and tagged value are excused, and every other field must still
 * agree, so the gate itself is not loosened.
 *
 * Dry run unless --write. Needs EDINET_API_KEY. --checkpoint <file> records each
 * finished company so a run interrupted by an expiring key resumes where it stopped;
 * an EDINET 401 body aborts the run (exit 3) instead of being cached as a filing. Downloads are cached (edinet.mjs) and
 * their starts stay spaced by its 150ms throttle; a small worker pool (--concurrency,
 * default 4) only overlaps the download latency and the CSV parsing, so the request
 * rate EDINET sees is the pipeline's usual one while a full run finishes in tens of
 * minutes instead of hours. Progress is logged every 200 companies.
 */
import { existsSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { downloadDocument, jstToday, readCsvRows, scrubSecrets } from "../research/edinet.mjs";
import { workforceFigures } from "../research/evidence-pack.mjs";

const FIELDS = [
  "averageAgeYears",
  "averageAgeMonths",
  "femaleManagerRatio",
  "maleChildcareLeaveRatio",
  "maleChildcareLeaveMethod",
  "genderWageGapRatio",
];

/** The EDINET docID a workforce source cites: its docId field, else the PDF URL's. Pure. */
export function workforceDocId(entry) {
  const sources = new Map((entry.sources ?? []).map((s) => [s.id, s]));
  for (const id of entry.workforce?.sourceIds ?? []) {
    const source = sources.get(id);
    if (!source) continue;
    if (/^S[0-9A-Z]{7}$/.test(source.docId ?? "")) return source.docId;
    const match = /(S[0-9A-Z]{7})\.pdf/.exec(source.url ?? "");
    if (match) return match[1];
  }
  return null;
}

/**
 * Filings whose 平均年間給与 XBRL tag contradicts the table they print, each verified by hand
 * against the printed 【従業員の状況】 (JCE-266). 加藤製作所 (S100YG4R) prints 平均年間給与
 * 6,001千円 for its 825 employees (平均年齢40.9歳・平均勤続年数13.9年, all as registered) but
 * tags 60,010,000円 — the printed figure with an extra zero, as if 60,010千円. The registered
 * 6,001,000円 is the printed one and stays; the tag is the filer's scale error. An entry here
 * excuses only that exact (company, docId, registered, tagged) combination.
 */
export const VERIFIED_SALARY_TAG_ERRORS = {
  "kato-works": { docId: "S100YG4R", registeredSalary: 6_001_000, taggedSalary: 60_010_000 },
};

/**
 * Do the extracted figures agree with the registered workforce? Only fields both sides
 * print are compared; a field one side lacks says nothing. Pure.
 * @param {string | null} [docId] the document the figures were read from, for the tag-error exception
 * @returns {string[]} the disagreements, empty when the document is the workforce's own
 */
export function workforceDisagreements(entry, figures, docId = null) {
  const w = entry.workforce ?? {};
  const tagError = VERIFIED_SALARY_TAG_ERRORS[entry.id];
  const salaryExcused =
    tagError !== undefined &&
    docId === tagError.docId &&
    w.averageAnnualSalary === tagError.registeredSalary &&
    figures.averageAnnualSalary === tagError.taggedSalary;
  const out = [];
  for (const field of ["employees", "averageAnnualSalary", "averageTenureYears", "averageTenureMonths"]) {
    if (field === "averageAnnualSalary" && salaryExcused) continue;
    if (w[field] != null && figures[field] != null && w[field] !== figures[field]) {
      out.push(`${field}: 登録 ${w[field]} ≠ 抽出 ${figures[field]}`);
    }
  }
  return out;
}

/**
 * Filings that print 男女の賃金の差異 as the gap itself (0% = no gap) instead of women's pay as a share of men's, by the
 * filing's own words (JCE-386). Shown as a share, テクニスコ's 「0.0 … 格差はございません」 would say women are paid nothing.
 * The figure is left out, never converted: 100 − x is not what the filing prints.
 */
export const PRINTED_AS_GAP = {
  tecnisco: "S100Z3YV", // 「全社員区分において、ジェンダー格差はございません」
  "soliton-systems": "S100XRPJ", // the target is 「15%未満」
};

/** The human-capital block for one company, or null when its filing tags none of it. Pure. */
export function humanCapitalBlock(entry, docId, figures) {
  const block = { fiscalYear: entry.workforce.fiscalYear, asOf: entry.workforce.asOf, docId };
  let any = false;
  for (const field of FIELDS) {
    block[field] = field === "genderWageGapRatio" && PRINTED_AS_GAP[entry.id] === docId ? null : (figures[field] ?? null);
    if (block[field] !== null) any = true;
  }
  return any ? block : null;
}

/**
 * Is this company's layer row stale against its workforce? Pure. A row merges only while the
 * fiscal years agree (static-repositories), so a moved workforce silently drops the row from
 * the page until it is re-read; a docId change with the same year is a correction to follow.
 */
export function isStaleHumanCapital(entry, block) {
  if (!entry.workforce) return false;
  if (!block) return true;
  if (block.fiscalYear !== entry.workforce.fiscalYear) return true;
  const docId = workforceDocId(entry);
  return docId !== null && block.docId !== docId;
}

async function main() {
  const args = process.argv.slice(2);
  const write = args.includes("--write");
  const staleOnly = args.includes("--stale-only");
  const limit = Number(args[args.indexOf("--limit") + 1] ?? 0) || 0;
  const only = args.filter((a, i) => !a.startsWith("--") && !["--limit", "--concurrency", "--checkpoint"].includes(args[i - 1]));
  const checkpointPath = args.includes("--checkpoint") ? args[args.indexOf("--checkpoint") + 1] : null;
  const checkpoint = checkpointPath && existsSync(checkpointPath)
    ? JSON.parse(readFileSync(checkpointPath, "utf8"))
    : { done: {} };
  const saveCheckpoint = () => {
    if (checkpointPath) writeFileSync(checkpointPath, JSON.stringify(checkpoint));
  };
  const root = process.cwd();
  const dir = join(root, "src/data/companies");
  const layerPath = join(root, "src/data/human-capital.json");
  const existing = staleOnly && existsSync(layerPath) ? JSON.parse(readFileSync(layerPath, "utf8")) : null;
  const entries = readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")))
    .filter((e) => e.workforce && (only.length === 0 || only.includes(e.id)))
    .filter((e) => !staleOnly || isStaleHumanCapital(e, existing?.companies?.[e.id]))
    .sort((a, b) => a.id.localeCompare(b.id));
  const todo = limit > 0 ? entries.slice(0, limit) : entries;
  console.log(`対象 ${todo.length} 社（workforce のある登録済み会社${only.length ? "のうち指定分" : ""}）`);

  const companies = {};
  const noneIds = new Set();
  const counts = { written: 0, none: 0, skipped: 0, failed: 0 };
  const coverage = Object.fromEntries(FIELDS.map((f) => [f, 0]));
  let done = 0;
  let authError = null;
  const processOne = async (entry) => {
    const prior = checkpoint.done[entry.id];
    if (prior) {
      counts[prior.status]++;
      if (prior.status === "none") noneIds.add(entry.id);
      if (prior.block) {
        companies[entry.id] = prior.block;
        for (const field of FIELDS) if (prior.block[field] !== null) coverage[field]++;
      }
      return;
    }
    const record = (status, block = null) => {
      counts[status]++;
      checkpoint.done[entry.id] = { status, block };
    };
    const docId = workforceDocId(entry);
    if (!docId) {
      record("skipped");
      console.log(`${entry.id}\t保留\tworkforce の出典に docID が無い`);
      return;
    }
    try {
      const zip = await downloadDocument(docId, 5);
      if (!zip) throw new Error(`EDINET が CSV を返さなかった（${docId}）`);
      const head = readFileSync(zip).subarray(0, 200).toString("utf8");
      if (head.startsWith("{") && head.includes('"StatusCode": 401')) {
        unlinkSync(zip); // never leave an error body cached as a filing
        throw Object.assign(new Error("EDINET API キーが失効した（401）。キーを更新して再実行すること"), { auth: true });
      }
      const figures = workforceFigures(readCsvRows(zip));
      const disagreements = workforceDisagreements(entry, figures, docId);
      if (disagreements.length > 0) {
        record("skipped");
        console.log(`${entry.id}\t保留\t登録値と抽出値が一致しない: ${disagreements.join(" / ")}`);
        return;
      }
      const block = humanCapitalBlock(entry, docId, figures);
      if (!block) {
        record("none");
        noneIds.add(entry.id);
        return;
      }
      companies[entry.id] = block;
      record("written", block);
      for (const field of FIELDS) if (block[field] !== null) coverage[field]++;
    } catch (error) {
      if (error?.auth) {
        authError = error;
        return;
      }
      record("failed");
      console.log(`${entry.id}\t失敗\t${scrubSecrets(String(error?.message ?? error)).slice(0, 160)}`);
    }
  };
  const concurrency = Math.max(1, Number(args[args.indexOf("--concurrency") + 1] ?? 4) || 4);
  const queue = [...todo];
  await Promise.all(
    Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
      for (let entry = queue.shift(); entry && !authError; entry = queue.shift()) {
        await processOne(entry);
        done++;
        if (done % 100 === 0) saveCheckpoint();
        if (done % 200 === 0) console.log(`… ${done}/${todo.length} 社（登録 ${counts.written} / 保留 ${counts.skipped} / 失敗 ${counts.failed}）`);
      }
    }),
  );
  saveCheckpoint();
  if (authError) {
    console.error(`${authError.message}（${done}/${todo.length} 社まで記録済み）`);
    process.exit(3);
  }
  console.log(`結果: 登録 ${counts.written} / 開示なし ${counts.none} / 保留 ${counts.skipped} / 失敗 ${counts.failed}`);
  console.log(`カバレッジ（対象 ${todo.length} 社中）: ${FIELDS.map((f) => `${f} ${coverage[f]}`).join(" / ")}`);
  if (!write) {
    console.log("ドライランです。書くには --write を付けてください。");
    return;
  }
  if ((only.length > 0 || limit > 0) && !staleOnly) {
    console.error("部分実行では human-capital.json を上書きしません（全社分で作り直すファイルのため）");
    process.exit(1);
  }
  // --stale-only merges into the existing layer: re-read rows replace, rows the filing no
  // longer supports drop, everything else is carried over byte-for-byte in meaning.
  let merged = companies;
  if (staleOnly) {
    merged = { ...(existing?.companies ?? {}), ...companies };
    for (const id of noneIds) delete merged[id];
    const before = Object.keys(existing?.companies ?? {}).length;
    if (before > 0 && Object.keys(merged).length < before * 0.9) {
      console.error(`安全弁: 結果 ${Object.keys(merged).length} 社が既存 ${before} 社の90%未満のため書き込みを拒否します`);
      process.exit(1);
    }
  }
  const data = {
    source:
      "有価証券報告書「従業員の状況」（提出会社の状況・提出会社の指標）の XBRL（EDINET）。各社の workforce が引用する書類そのものから機械的に読み取り、登録済みの従業員数・平均年間給与・平均勤続年数と一致した会社だけを収録する（scripts/pipeline/backfill-human-capital.mjs、JCE-261。印字表と食い違う給与タグは印字で確認した書類だけ例外として記録する、JCE-266）。比率は印字どおりの割合（0.039 = 3.9%）。",
    generatedAt: jstToday(),
    companies: Object.fromEntries(Object.entries(merged).sort(([a], [b]) => a.localeCompare(b))),
  };
  writeFileSync(layerPath, `${JSON.stringify(data, null, 1)}\n`);
  console.log(`src/data/human-capital.json に ${Object.keys(merged).length} 社を書きました（今回の読み直し ${counts.written} 社）`);
}

if (process.argv[1]?.endsWith("backfill-human-capital.mjs")) await main();
