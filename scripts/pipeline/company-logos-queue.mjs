#!/usr/bin/env node
/**
 * Which companies still have no logo, and why (JCE-475).
 *
 * Every company is in exactly one place: registered (src/data/company-logos.json), unavailable with a reason and the
 * evidence for it (scripts/pipeline/company-logos-unavailable.json), not released (no public page, so nothing to show a
 * logo on), or waiting. New registrations and releases land in "waiting" by themselves; the weekly run of
 * company-logos.yml empties it. In December 2026 nothing looked at this queue, and 519 companies collected in it.
 *
 *   node scripts/pipeline/company-logos-queue.mjs                 counts as JSON; --waiting lists the ids, one per line
 *   node scripts/pipeline/company-logos-queue.mjs --merge <dir>…  take in fetched logos and failures from run artifacts,
 *                                                                 then run pack-company-logos.mjs
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REGISTRY = join(ROOT, "src/data/company-logos.json");
const UNAVAILABLE = join(ROOT, "scripts/pipeline/company-logos-unavailable.json");
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const sorted = (object) => Object.fromEntries(Object.keys(object).sort().map((key) => [key, object[key]]));

/** A failure worth another look later. A refusal (403/429) is an answer and is never asked again. */
const RETRY_DAYS = 180;
/** An address is added to the data by other work, so it is looked for sooner. */
const NO_ADDRESS_RETRY_DAYS = 30;
export function due(entry, today) {
  if (entry.reason === "blocked") return false;
  return Date.parse(today) - Date.parse(entry.checkedAt) >= (entry.reason === "no-address" ? NO_ADDRESS_RETRY_DAYS : RETRY_DAYS) * 86400000;
}

/** The fetcher's own words, folded into the few reasons the register keeps. */
export function reasonOf(failure) {
  if (/http-(403|429)$/.test(failure)) return "blocked";
  if (failure === "no-official-address") return "no-address";
  if (/^timeout/.test(failure)) return "timeout";
  if (/^network:/.test(failure)) return "connection";
  if (/^homepage/.test(failure)) return "site-error";
  if (failure === "company-name-not-confirmed") return "site-not-confirmed";
  if (failure === "candidates-rejected" || failure === "pick-rejected") return "gate";
  return "no-candidate";
}

export function queue() {
  const logos = read(REGISTRY).logos;
  const unavailable = read(UNAVAILABLE).companies;
  const list = (name) => read(join(ROOT, "src/data", name)).companies;
  const noted = new Set([...list("released-with-notes.json"), ...list("released-with-printed-blanks.json")]);
  const figuresOnly = new Set(list("released-figures-only.json").map((c) => c.id));
  const today = new Date().toISOString().slice(0, 10);
  const out = { registered: [], unavailable: [], unreleased: [], waiting: [] };
  for (const file of readdirSync(join(ROOT, "src/data/companies")).sort()) {
    if (!file.endsWith(".json")) continue;
    const id = file.slice(0, -5);
    const state = read(join(ROOT, "src/data/companies", file)).status.state;
    const released = state === "published" || (state === "needs-attention" && noted.has(id)) || (state === "figures-only" && figuresOnly.has(id));
    if (logos[id]) out.registered.push(id);
    else if (!released) out.unreleased.push(id);
    else if (unavailable[id] && !due(unavailable[id], today)) out.unavailable.push(id);
    else out.waiting.push(id);
  }
  return out;
}

function merge(dirs) {
  const registry = read(REGISTRY);
  const register = read(UNAVAILABLE);
  const today = new Date().toISOString().slice(0, 10);
  const added = [];
  for (const dir of dirs) {
    const record = join(dir, "logo-fetch-record.jsonl");
    if (!existsSync(record)) continue;
    const fetched = read(join(dir, "src/data/company-logos.json")).logos;
    for (const line of readFileSync(record, "utf8").split("\n").filter(Boolean)) {
      const result = JSON.parse(line);
      // A logo somebody already checked is never replaced by a run.
      if (registry.logos[result.id]) continue;
      if (result.status === "ok") {
        const image = join(ROOT, "public/companies", result.id);
        mkdirSync(image, { recursive: true });
        copyFileSync(join(dir, "public/companies", result.id, "logo.webp"), join(image, "logo.webp"));
        registry.logos[result.id] = fetched[result.id];
        delete register.companies[result.id];
        added.push(result.id);
      } else {
        const last = result.tried?.at(-1);
        register.companies[result.id] = {
          reason: reasonOf(result.reason),
          evidence: last ? `${result.reason} (${last.url}: ${last.result})` : result.reason,
          checkedAt: today,
        };
      }
    }
  }
  registry.generatedAt = today;
  registry.logos = sorted(registry.logos);
  register.companies = sorted(register.companies);
  writeFileSync(REGISTRY, JSON.stringify(registry, null, 2) + "\n");
  writeFileSync(UNAVAILABLE, JSON.stringify(register, null, 1) + "\n");
  return added;
}

/** One page with every new logo on the white it is shown on, beside the name: what the person approving looks at. */
function reviewPage(ids) {
  const logos = read(REGISTRY).logos;
  const rows = ids.map((id) => {
    const name = read(join(ROOT, "src/data/companies", `${id}.json`)).name;
    const image = readFileSync(join(ROOT, "public/companies", id, "logo.webp")).toString("base64");
    return `<tr><td><img src="data:image/webp;base64,${image}"></td><td>${name}<br><small>${id}</small></td><td><a href="${logos[id].sourceUrl}">取得元</a></td></tr>`;
  });
  return `<!doctype html><meta charset="utf-8"><title>企業ロゴの確認</title><style>body{font:14px sans-serif}img{width:128px;height:88px;object-fit:contain;border:1px solid #ccc}</style><p>${ids.length}社。別の会社・サービスだけのロゴ・写真・見えない画像が混じっていないかを見る。</p><table>${rows.join("")}</table>\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args[0] === "--merge") {
    const added = merge(args.slice(1));
    writeFileSync(join(ROOT, "company-logos-review.html"), reviewPage(added));
    console.log(JSON.stringify({ added }));
  } else {
    const q = queue();
    if (args[0] === "--waiting") console.log(q.waiting.join("\n"));
    else {
      const register = read(UNAVAILABLE).companies;
      const reasons = {};
      for (const id of q.unavailable) reasons[register[id].reason] = (reasons[register[id].reason] ?? 0) + 1;
      console.log(JSON.stringify({ ...Object.fromEntries(Object.entries(q).map(([k, v]) => [k, v.length])), reasons }));
    }
  }
}
