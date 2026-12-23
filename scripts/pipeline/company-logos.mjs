#!/usr/bin/env node
/**
* Company logo fetcher (identification display only).
*
* Source: each company's official site only (src/data/websites.json).
* Candidate priority:
* 1. icon / apple-touch-icon declared at >=152px (actual size verified, >=96px),
* plus the conventional /apple-touch-icon.png when nothing is declared.
* 2. Logo image inside <header>/<nav> (or header-classed container);
* alt text matching the company name is preferred. Images outside the
* header are never used, so partner-logo rows cannot be picked up.
* 3. og:image only when it is a square, logo-only image.
* favicon.ico is never used.
*
* Politeness: concurrency 2, explicit User-Agent, 15s timeout.
* HTTP 403/429 stops that company immediately; no circumvention.
*
* Quality gates: flattened on white, the image must have enough non-white
* pixels (excludes white-on-transparent versions), aspect ratio 0.25-8,
* short side >=32px (icons >=96px), and the non-white bounding box must
* fill enough of the canvas (excludes tiny logos lost in padding).
* The only modifications are resizing (contain within 192x132, never
* enlarged) and WebP conversion. No cropping, no colour changes.
*
* Output: public/companies/<id>/logo.webp and src/data/company-logos.json.
* Removing a company's entry and file reverts it to the initial-letter mark.
*
* Usage:
* node scripts/pipeline/company-logos.mjs [--limit N] [--offset N]
* [--sample N] [--only id1,id2] [--exclude id1,id2] [--force]
* [--record path.jsonl] [--exclude-file path.txt] [--shard i/n]
* [--skip-registered] [--dry-run]
* [--concurrency 2]
*
* GitHub Actions mode (--skip-registered): a registry entry alone counts as
* acquired, because logo.webp files are gitignored and absent in CI.
* --exclude-file lists company ids never to retry (403/429 answers).
* --shard i/n takes every n-th target starting at i (matrix split).
* --dry-run prints the target count and exits before any network access.
* Re-runnable: companies that already have a logo are skipped unless --force.
*/
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, appendFileSync} from "node:fs";
import { dirname, join} from "node:path";
import { fileURLToPath} from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const USER_AGENT =
"Mozilla/5.0 (compatible; KigyoHyakkaBot/1.0; +https://kigyo-hyakka.com/)";
const TIMEOUT_MS = 15000;
const MAX_HTML_BYTES = 1536 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const OUT_MAX_W = 192;
const OUT_MAX_H = 132;
const PAUSE_MS = 150;

let sharp;
try {
sharp = (await import("sharp")).default;
} catch {
// Sibling worktrees share node_modules in this workspace layout.
const { createRequire } = await import("node:module");
for (const sibling of ["jce-billing", "jce-live"]) {
try {
sharp = createRequire(join(ROOT, "..", sibling, "package.json"))("sharp");
break;
} catch {}
}
}
if (!sharp) {
console.error("sharp not found (node_modules missing)");
process.exit(1);
}

// ---------- args ----------
const args = process.argv.slice(2);
const opt = (name, fallback = null) => {
const i = args.indexOf(`--${name}`);
return i >= 0? args[i + 1]: fallback;
};
const LIMIT = opt("limit")? Number(opt("limit")): Infinity;
const OFFSET = opt("offset")? Number(opt("offset")): 0;
const SAMPLE = opt("sample")? Number(opt("sample")): null;
const ONLY = opt("only")? opt("only").split(",").map((s) => s.trim()).filter(Boolean): null;
// Companies to never (re)try, e.g. ones that already answered 403.
const EXCLUDE = new Set(opt("exclude")? opt("exclude").split(",").map((s) => s.trim()).filter(Boolean): []);
const FORCE = args.includes("--force");
const SKIP_REGISTERED = args.includes("--skip-registered");
const DRY_RUN = args.includes("--dry-run");
const EXCLUDE_FILE = opt("exclude-file");
if (EXCLUDE_FILE && existsSync(EXCLUDE_FILE)) {
for (const line of readFileSync(EXCLUDE_FILE, "utf8").split("\n")) {
const id = line.trim();
if (id && !id.startsWith("#")) EXCLUDE.add(id);
}
}
const SHARD = opt("shard")? opt("shard").split("/").map(Number): null;
const RECORD_PATH = opt("record");
const CONCURRENCY = Math.min(2, Math.max(1, Number(opt("concurrency", "2"))));
const TODAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo"}).format(new Date());

// ---------- data ----------
const websites = JSON.parse(readFileSync(join(ROOT, "src/data/websites.json"), "utf8")).companies;
const allIds = Object.keys(websites);
const logosPath = join(ROOT, "src/data/company-logos.json");
const logosData = existsSync(logosPath)
? JSON.parse(readFileSync(logosPath, "utf8"))
: { generatedAt: TODAY, logos: {}};
if (!logosData.logos) logosData.logos = {};

// Released-company set, mirroring scripts/partition-static.mjs (src/lib/release.ts):
// published, plus needs-attention listed in released-with-notes/printed-blanks,
// plus figures-only listed in released-figures-only. A logo file for an
// unreleased company would fail the static partition, so they are excluded.
const notedIds = new Set(JSON.parse(readFileSync(join(ROOT, "src/data/released-with-notes.json"), "utf8")).companies?? []);
for (const id of JSON.parse(readFileSync(join(ROOT, "src/data/released-with-printed-blanks.json"), "utf8")).companies?? []) notedIds.add(id);
const figuresOnlyIds = new Set((JSON.parse(readFileSync(join(ROOT, "src/data/released-figures-only.json"), "utf8")).companies?? []).map((c) => c.id));
const namesById = new Map();
const releasedIds = new Set();
for (const id of allIds) {
let entry = null;
try {
entry = JSON.parse(readFileSync(join(ROOT, "src/data/companies", `${id}.json`), "utf8"));
} catch {}
if (entry) namesById.set(id, [entry.name, entry.officialName, entry.nameEn, entry.shortNameEn].filter(Boolean));
const state = entry?.status?.state;
if (state === "published" || (state === "needs-attention" && notedIds.has(id)) || (state === "figures-only" && figuresOnlyIds.has(id))) releasedIds.add(id);
}
const excludedUnpublished = allIds.length - releasedIds.size;

// Prune any previously fetched logo of an unreleased company (registry + file).
let pruned = 0;
for (const id of Object.keys(logosData.logos)) {
if (!releasedIds.has(id)) {
delete logosData.logos[id];
pruned++;
}
}
const publicCompaniesDir = join(ROOT, "public/companies");
if (existsSync(publicCompaniesDir)) {
for (const id of readdirSync(publicCompaniesDir)) {
if (websites[id] && !releasedIds.has(id)) {
rmSync(join(publicCompaniesDir, id), { recursive: true, force: true });
pruned++;
}
}
}
if (pruned > 0) console.log(`pruned unpublished logos: ${pruned}`);

function companyNames(id) {
return namesById.get(id)?? [];
}

function selectIds() {
let ids = allIds.filter((id) => releasedIds.has(id));
if (ONLY) ids = ONLY.filter((id) => websites[id] && releasedIds.has(id));
else if (SAMPLE) {
// Even-interval sampling over websites.json key order.
const stride = ids.length / SAMPLE;
ids = Array.from({ length: SAMPLE}, (_, i) => ids[Math.floor(i * stride)]);
}
return ids.filter((id) => !EXCLUDE.has(id)).slice(OFFSET, OFFSET + LIMIT);
}

// ---------- http ----------
class StopCompany extends Error {
constructor(reason) {
super(reason);
this.reason = reason;
}
}

async function fetchBuffer(url, maxBytes, allowPartial = false) {
let res;
try {
res = await fetch(url, {
headers: { "user-agent": USER_AGENT, accept: "*/*", "accept-encoding": "gzip, deflate, br"},
redirect: "follow",
signal: AbortSignal.timeout(TIMEOUT_MS),
});
} catch (e) {
const reason =
e?.name === "TimeoutError" || e?.cause?.code === "UND_ERR_CONNECT_TIMEOUT"
? "timeout"
: `network:${e?.cause?.code?? e?.name?? "error"}`;
throw new StopCompany(reason);
}
if (res.status === 403 || res.status === 429) {
throw new StopCompany(`http-${res.status}`);
}
if (!res.ok) return { status: res.status, finalUrl: res.url, buffer: null, contentType: ""};
// Stream with a hard cap: head/header markup sits at the top of the page,
// so a multi-megabyte body never needs downloading in full.
const chunks = [];
let received = 0;
let truncated = false;
const reader = res.body.getReader();
for (;;) {
let chunk;
try {
chunk = await reader.read();
} catch (e) {
if (allowPartial && received >= 32768) {
truncated = true;
break;
}
throw new StopCompany(e?.name === "TimeoutError" ? "timeout" : `network:${e?.cause?.code?? e?.name?? "terminated"}`);
}
const { done, value } = chunk;
if (done) break;
received += value.length;
if (received > maxBytes) {
chunks.push(value.subarray(0, value.length - (received - maxBytes)));
truncated = true;
await reader.cancel().catch(() => {});
break;
}
chunks.push(value);
}
return {
status: res.status,
finalUrl: res.url,
buffer: Buffer.concat(chunks),
truncated,
contentType: res.headers.get("content-type")?? "",
};
}

function decodeHtml(buffer, contentType) {
let charset = /charset=([\w-]+)/i.exec(contentType)?.[1];
if (!charset) {
const head = buffer.subarray(0, 4096).toString("latin1");
charset = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
}
for (const label of [charset, "utf-8"].filter(Boolean)) {
try {
return new TextDecoder(label).decode(buffer);
} catch {}
}
return buffer.toString("utf8");
}

// ---------- html helpers ----------
const decodeEntities = (s) =>
s
.replace(/&amp;/g, "&")
.replace(/&quot;/g, '"')
.replace(/&#0?39;|&apos;/g, "'")
.replace(/&lt;/g, "<")
.replace(/&gt;/g, ">");

function parseAttrs(tagText) {
const attrs = {};
const re = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+))/g;
let m;
while ((m = re.exec(tagText))) {
attrs[m[1].toLowerCase()] = decodeEntities(m[2]?? m[3]?? m[4]?? "");
}
return attrs;
}

function resolveUrl(href, base) {
if (!href) return null;
href = href.trim();
if (!href || href.startsWith("data:") || href.startsWith("javascript:") || href.startsWith("#")) return null;
try {
const u = new URL(href, base);
if (u.protocol!== "http:" && u.protocol!== "https:") return null;
return u.href;
} catch {
return null;
}
}

const normalizeName = (s) =>
(s?? "")
.normalize("NFKC")
.toLowerCase()
.replace(/株式会社|有限会社|合同会社|ホールディングス|holdings|co\.?,?\s*ltd\.?|inc\.?|corp\.?|corporation|company/g, "")
.replace(/[\s\-_・.,'"()（）「」]/g, "");

function altMatchTier(alt, names) {
const a = normalizeName(alt);
if (!a) return 0;
let tier = 0;
for (const n of names) {
const nn = normalizeName(n);
if (nn.length < 2) continue;
if (a === nn || a === `${nn}ロゴ` || a === `${nn}logo`) return 2;
if (a.includes(nn) || nn.includes(a)) tier = Math.max(tier, 1);
}
return tier;
}

/** Regions of HTML that count as the site header. */
function headerRegions(html) {
const regions = [];
const openRe = /<(header|nav|div|section)\b[^>]*>/gi;
let m;
while ((m = openRe.exec(html))) {
const tag = m[1].toLowerCase();
if (tag === "div" || tag === "section") {
const attrs = parseAttrs(m[0]);
const marker = `${attrs.id?? ""} ${attrs.class?? ""}`;
if (!/(header|gnav|global-?nav)/i.test(marker)) continue;
if (/footer/i.test(marker)) continue;
}
// Scan forward counting same-tag nesting to find the matching close.
const scanRe = new RegExp(`</?${tag}\\b[^>]*>`, "gi");
scanRe.lastIndex = openRe.lastIndex;
let depth = 1;
let s;
let end = Math.min(html.length, openRe.lastIndex + 60000);
while ((s = scanRe.exec(html))) {
if (s[0].startsWith("</")) {
if (--depth === 0) {
end = s.index;
break;
}
} else if (!s[0].endsWith("/>")) depth++;
if (scanRe.lastIndex - openRe.lastIndex > 60000) break;
}
regions.push(html.slice(m.index, end));
if (regions.length >= 12) break;
}
return regions;
}

const SOCIAL_RE = /(facebook|instagram|twitter|youtube|linkedin|line|tiktok|pinterest|note|sns|social)/i;
const SOCIAL_HOSTS = /(^|\.)(facebook\.com|instagram\.com|twitter\.com|x\.com|youtube\.com|youtu\.be|line\.me|linkedin\.com|tiktok\.com)$/i;

function pickSrc(attrs) {
let src = attrs.src?? "";
const placeholder =!src || src.startsWith("data:") || /(dummy|blank|loading|spacer|placeholder|1x1)/i.test(src);
if (placeholder) {
src = attrs["data-src"] || attrs["data-original"] || attrs["data-lazy-src"] || src;
}
if (attrs.srcset) {
let best = null;
for (const part of attrs.srcset.split(",")) {
const [u, desc] = part.trim().split(/\s+/);
const w = desc?.endsWith("w")? parseFloat(desc): desc?.endsWith("x")? parseFloat(desc) * 100: 0;
if (u && (!best || w > best.w)) best = { u, w};
}
if (best && best.w >= 200) src = best.u;
}
return src;
}

function extractCandidates(html, baseUrl, names) {
const icons = [];
for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
const attrs = parseAttrs(m[0]);
const rel = (attrs.rel?? "").toLowerCase();
if (!/(^|\s)(apple-touch-icon(-precomposed)?|icon|shortcut icon)(\s|$)/.test(rel)) continue;
if (/mask-icon/.test(rel)) continue;
const url = resolveUrl(attrs.href, baseUrl);
if (!url || /\.ico($|\?)/i.test(url)) continue;
let declared = 0;
if (attrs.sizes) {
if (/any/i.test(attrs.sizes)) declared = 512;
else for (const s of attrs.sizes.split(/\s+/)) declared = Math.max(declared, parseInt(s) || 0);
}
const isApple = rel.includes("apple-touch-icon");
if (declared >= 152 || (isApple && declared === 0)) {
icons.push({ kind: "icon", url, declared: declared || 180, score: declared || 180});
}
}
icons.sort((a, b) => b.score - a.score);

const headerImgs = [];
const seen = new Set();
for (const region of headerRegions(html)) {
// Track whether an <img> sits inside a link back to the site root.
const tokenRe = /<a\b[^>]*>|<\/a\s*>|<img\b[^>]*>|<source\b[^>]*>/gi;
let anchorStack = [];
let order = 0;
let t;
while ((t = tokenRe.exec(region))) {
const text = t[0];
if (/^<a\b/i.test(text)) {
const href = resolveUrl(parseAttrs(text).href, baseUrl);
let isRoot = false;
try {
isRoot = href!== null && new URL(href).pathname.replace(/\/$/, "") === "";
} catch {}
anchorStack.push(isRoot);
continue;
}
if (/^<\/a/i.test(text)) {
anchorStack.pop();
continue;
}
const attrs = parseAttrs(text);
const url = resolveUrl(pickSrc(attrs), baseUrl);
const inRootLink = anchorStack.some(Boolean);
order++;
if (!url || seen.has(url)) continue;
seen.add(url);
const host = new URL(url).hostname;
if (SOCIAL_HOSTS.test(host)) continue;
const marker = `${url} ${attrs.class?? ""} ${attrs.id?? ""}`;
if (SOCIAL_RE.test(marker)) continue;
if (/(banner|bnr|btn|button|arrow|search|menu|cart|login|lang|flag)/i.test(marker)) continue;
const altTier = altMatchTier(attrs.alt, names);
const logoHit = /logo|brand/i.test(marker) || /ロゴ|logo/i.test(attrs.alt?? "");
// Mega-menu / nav thumbnail images live inside <nav> but are not logos.
if (/(img_?nav|nav_?img|menu_?img|img_?menu|mega_?menu)/i.test(url)) continue;
if (altTier === 0 && !logoHit && !inRootLink) continue;
let score = order; // earlier in header is likelier the logo
if (altTier === 2) score -= 1000;
else if (altTier === 1) score -= 300;
if (logoHit) score -= 100;
if (inRootLink) score -= 500;
if (/white|_w\.|-w\.|_w[-_]/i.test(url)) score += 50; // white version: try later
headerImgs.push({ kind: "header", url, score, alt: attrs.alt?? "", altTier});
}
}
headerImgs.sort((a, b) => a.score - b.score);

const og = [];
for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
const attrs = parseAttrs(m[0]);
if ((attrs.property?? attrs.name?? "").toLowerCase() === "og:image") {
const url = resolveUrl(attrs.content, baseUrl);
if (url) og.push({ kind: "og", url, score: 0});
break;
}
}
return { icons, headerImgs, og};
}

// ---------- image gates ----------
async function evaluateImage(buffer, kind) {
let meta;
try {
meta = await sharp(buffer).metadata();
} catch {
return { ok: false, reason: "invalid-image"};
}
if (!["png", "jpeg", "webp", "gif", "svg", "avif", "tiff"].includes(meta.format)) {
return { ok: false, reason: `format-${meta.format?? "unknown"}`};
}
const isSvg = meta.format === "svg";
let w = meta.width?? 0;
let h = meta.height?? 0;
if (!w ||!h) return { ok: false, reason: "no-dimensions"};
const aspect = w / h;
if (aspect < 0.25 || aspect > 8) return { ok: false, reason: `aspect-${aspect.toFixed(2)}`};
if (kind === "og" && (aspect < 0.8 || aspect > 1.25)) {
return { ok: false, reason: `og-not-square-${aspect.toFixed(2)}`};
}
if (!isSvg) {
if (kind === "icon" && Math.min(w, h) < 96) return { ok: false, reason: `icon-too-small-${w}x${h}`};
if (Math.min(w, h) < 32) return { ok: false, reason: `too-small-${w}x${h}`};
}

// Rasterize (SVG at a density that yields ~512px on the long side).
let pipeline = isSvg
? sharp(buffer, { density: Math.min(1200, Math.max(72, (72 * 512) / Math.max(w, h)))})
: sharp(buffer, { page: 0});
const { data, info} = await pipeline
.flatten({ background: "#ffffff"})
.raw()
.toBuffer({ resolveWithObject: true});
const rw = info.width;
const rh = info.height;
const ch = info.channels;
let nonWhite = 0;
let strong = 0;
let minX = rw, minY = rh, maxX = -1, maxY = -1;
for (let y = 0; y < rh; y++) {
for (let x = 0; x < rw; x++) {
const i = (y * rw + x) * ch;
const mn = Math.min(data[i], data[i + 1], data[i + 2]);
if (mn < 242) {
nonWhite++;
if (mn < 200) strong++;
if (x < minX) minX = x;
if (x > maxX) maxX = x;
if (y < minY) minY = y;
if (y > maxY) maxY = y;
}
}
}
const total = rw * rh;
const nonWhiteRatio = nonWhite / total;
const strongRatio = strong / total;
if (nonWhiteRatio < 0.01 || strongRatio < 0.002) {
return { ok: false, reason: `invisible-on-white-${nonWhiteRatio.toFixed(4)}`};
}
const bboxW = (maxX - minX + 1) / rw;
const bboxH = (maxY - minY + 1) / rh;
const bboxArea = bboxW * bboxH;
const minBboxArea = kind === "og"? 0.2: 0.12;
if (bboxArea < minBboxArea || Math.max(bboxW, bboxH) < 0.55) {
return { ok: false, reason: `padding-bbox-${bboxArea.toFixed(3)}`};
}
if (kind === "header" && nonWhiteRatio > 0.92) {
// Almost no white at all: a photograph or solid block, not a wordmark.
return { ok: false, reason: `header-photo-like-${nonWhiteRatio.toFixed(2)}`};
}
if (kind === "og" && nonWhiteRatio > 0.7) {
// A square og that is almost entirely non-white is likely a photo.
return { ok: false, reason: `og-photo-like-${nonWhiteRatio.toFixed(2)}`};
}
return {
ok: true,
isSvg,
srcWidth: w,
srcHeight: h,
nonWhiteRatio: Number(nonWhiteRatio.toFixed(4)),
bboxArea: Number(bboxArea.toFixed(3)),
};
}

async function writeLogo(id, buffer, evaluation) {
let pipeline = evaluation.isSvg
? sharp(buffer, {
density: Math.min(
1200,
Math.max(72, (72 * OUT_MAX_W * 2) / Math.max(evaluation.srcWidth, evaluation.srcHeight)),
),
})
: sharp(buffer, { page: 0});
const { data, info} = await pipeline
.resize(OUT_MAX_W, OUT_MAX_H, { fit: "inside", withoutEnlargement:!evaluation.isSvg})
.webp({ quality: 90, effort: 4})
.toBuffer({ resolveWithObject: true});
const dir = join(ROOT, "public/companies", id);
mkdirSync(dir, { recursive: true});
writeFileSync(join(dir, "logo.webp"), data);
return { width: info.width, height: info.height, bytes: data.length};
}

// ---------- per-company ----------
async function processCompany(id) {
const siteUrl = websites[id].url;
const names = companyNames(id);
const tried = [];
const page = await fetchBuffer(siteUrl, MAX_HTML_BYTES, true);
if (!page.buffer) throw new StopCompany(`homepage-http-${page.status}`);
const html = decodeHtml(page.buffer, page.contentType);
const baseUrl = page.finalUrl;
const { icons, headerImgs, og} = extractCandidates(html, baseUrl, names);

const queue = [
...icons.slice(0, 3),
...(icons.length === 0 && !headerImgs.some((c) => c.altTier === 2)
? [{ kind: "icon", url: new URL("/apple-touch-icon.png", baseUrl).href, declared: 180, conventional: true}]
: []),
...headerImgs.slice(0, 4),
...og.slice(0, 1),
];
if (queue.length === 0) return { id, status: "fail", reason: "no-candidate", tried};

for (const cand of queue) {
const img = await fetchBuffer(cand.url, MAX_IMAGE_BYTES); // 403/429 throws: stop company
if (!img.buffer) {
tried.push({ kind: cand.kind, url: cand.url, result: `http-${img.status}`});
continue;
}
if (/text\/html/i.test(img.contentType)) {
tried.push({ kind: cand.kind, url: cand.url, result: "html-not-image"});
continue;
}
const evaluation = await evaluateImage(img.buffer, cand.kind);
if (!evaluation.ok) {
tried.push({ kind: cand.kind, url: cand.url, result: evaluation.reason});
continue;
}
const out = await writeLogo(id, img.buffer, evaluation);
return {
id,
status: "ok",
kind: cand.kind,
sourceUrl: cand.url,
width: out.width,
height: out.height,
bytes: out.bytes,
srcWidth: evaluation.srcWidth,
srcHeight: evaluation.srcHeight,
nonWhiteRatio: evaluation.nonWhiteRatio,
bboxArea: evaluation.bboxArea,
tried,
};
}
const last = tried[tried.length - 1];
return { id, status: "fail", reason: last? `${last.kind}:${last.result}`: "no-candidate", tried};
}

// ---------- main ----------
const ids = selectIds();
let todo = ids.filter((id) => {
if (FORCE) return true;
if (SKIP_REGISTERED) return !logosData.logos[id];
return!(logosData.logos[id] && existsSync(join(ROOT, "public/companies", id, "logo.webp")));
});
if (SHARD) {
const [shardIndex, shardCount] = SHARD;
todo = todo.filter((_, i) => i % shardCount === shardIndex);
}
console.log(
`websites=${allIds.length} released=${releasedIds.size} excludedUnpublished=${excludedUnpublished} targets=${ids.length} todo=${todo.length} skipped=${ids.length - todo.length} concurrency=${CONCURRENCY}`,
);

if (DRY_RUN) {
console.log(`dry-run todo=${todo.length} first=${todo.slice(0, 5).join(",")}`);
process.exit(0);
}
if (RECORD_PATH) mkdirSync(dirname(RECORD_PATH), { recursive: true });
const results = [];
let cursor = 0;
let done = 0;
async function worker() {
while (cursor < todo.length) {
const id = todo[cursor++];
let result;
try {
result = await processCompany(id);
} catch (e) {
result = { id, status: "fail", reason: e instanceof StopCompany? e.reason: `error:${e.message}`};
}
results.push(result);
if (result.status === "ok") {
logosData.logos[id] = {
sourceUrl: result.sourceUrl,
fetchedAt: TODAY,
kind: result.kind,
width: result.width,
height: result.height,
};
}
if (RECORD_PATH) appendFileSync(RECORD_PATH, JSON.stringify(result) + "\n");
done++;
if (done % 50 === 0 || done === todo.length) {
const ok = results.filter((r) => r.status === "ok").length;
console.log(`progress ${done}/${todo.length} ok=${ok}`);
saveLogos();
}
await new Promise((r) => setTimeout(r, PAUSE_MS));
}
}

function saveLogos() {
logosData.generatedAt = TODAY;
const sorted = {};
for (const k of Object.keys(logosData.logos).sort()) sorted[k] = logosData.logos[k];
logosData.logos = sorted;
writeFileSync(logosPath, JSON.stringify(logosData, null, 2) + "\n");
}

await Promise.all(Array.from({ length: CONCURRENCY}, worker));
saveLogos();

const ok = results.filter((r) => r.status === "ok");
const byKind = {};
for (const r of ok) byKind[r.kind] = (byKind[r.kind]?? 0) + 1;
const failReasons = {};
for (const r of results.filter((r) => r.status!== "ok")) {
const key = (r.reason?? "?").split(":").slice(0, 2).join(":").replace(/-\d+(\.\d+)?/g, "-N");
failReasons[key] = (failReasons[key]?? 0) + 1;
}
console.log(
JSON.stringify(
{
attempted: results.length,
ok: ok.length,
okRate: results.length? Number((ok.length / results.length).toFixed(4)): null,
byKind,
failReasons,
totalLogosInFile: Object.keys(logosData.logos).length,
releasedTargets: releasedIds.size,
excludedUnpublished,
},
null,
2,
),
);
