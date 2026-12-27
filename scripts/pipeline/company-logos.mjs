#!/usr/bin/env node
/**
* Company logo fetcher (identification display only).
*
* Source: each company's official site only (src/data/websites.json).
* Candidate priority:
* 1. Declared icon / apple-touch-icon >=152px (actual size verified),
* web-app-manifest icons, and msapplication-TileImage.
* 2. Logo image inside <header>/<nav> (or header-classed container);
* alt text matching the company name is preferred. Images outside the
* header are never used, so partner-logo rows cannot be picked up.
* 3. Smaller declared icons (96-151px, or unsized png/svg shortcut icons;
* actual short side must still be >=48px, the 64x44 display size).
* 4. og:image / twitter:image. Wide (standard 1.91:1 OGP) images are
* accepted only when the border is a uniform background and trimming that
* background leaves a logo-like mark (small trimmed area, mostly
* background inside the trim); full-bleed photos/banners are rejected.
* 5. Conventional /apple-touch-icon.png and
* /apple-touch-icon-precomposed.png (last, so a 403 there cannot block
* better candidates).
* favicon.ico is never used.
*
* Politeness: concurrency 2, explicit User-Agent, 15s timeout.
* HTTP 403/429 stops that company immediately; no circumvention, no retry.
* A homepage timeout is retried once at 30s. Homepage TLS/DNS failures
* fall back only to same-host variants of the official URL (www toggle,
* http). A candidate image that times out / 404s / returns HTML only
* fails that candidate; the next candidate is tried.
*
* Quality gates: aspect ratio 0.25-8 (header wordmarks up to 13 only
* when alt text matches the company name, or a logo-marked image sits in
* a root link), short side >=32px (icons >=48px; wide header logos with
* height 24-31px allowed when width >=96px so the 64px-wide display
* still downscales), enough non-background pixels, and the mark must
* fill enough of its trimmed box. Uniform-background margins (white,
* transparent, or a single brand colour) are trimmed before judging, so
* a small logo lost in padding is measured by the logo itself. A
* white-on-transparent logo (invisible on the white display) is
* flattened on navy instead; the logo's own colours never change.
* Modifications are only margin trim, flattening, resizing (contain
* within 192x132, never enlarged) and WebP conversion.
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
const TIMEOUT_RETRY_MS = 30000;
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
// Targets-file mode: when scripts/pipeline/company-logo-targets.json exists,
// fetch exactly those companies ({targets:[{id,url,names}]}). This lets the
// GitHub Actions workflow (which checks out the feature/company-logo branch)
// run against the current target list without syncing the whole data tree
// onto that branch. Registry pruning is skipped in this mode.
const targetsPath = join(ROOT, "scripts/pipeline/company-logo-targets.json");
const TARGETS = existsSync(targetsPath) ? JSON.parse(readFileSync(targetsPath, "utf8")).targets : null;
const websites = TARGETS
? Object.fromEntries(TARGETS.map((t) => [t.id, { url: t.url }]))
: JSON.parse(readFileSync(join(ROOT, "src/data/websites.json"), "utf8")).companies;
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
const readJsonOr = (path, fallback) => existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : fallback;
const notedIds = new Set(readJsonOr(join(ROOT, "src/data/released-with-notes.json"), {}).companies?? []);
for (const id of readJsonOr(join(ROOT, "src/data/released-with-printed-blanks.json"), {}).companies?? []) notedIds.add(id);
const figuresOnlyIds = new Set((readJsonOr(join(ROOT, "src/data/released-figures-only.json"), {}).companies?? []).map((c) => c.id));
const namesById = new Map();
const releasedIds = new Set();
if (TARGETS) {
for (const t of TARGETS) { namesById.set(t.id, t.names ?? []); releasedIds.add(t.id); }
}
for (const id of TARGETS ? [] : allIds) {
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
for (const id of TARGETS ? [] : Object.keys(logosData.logos)) {
if (!releasedIds.has(id)) {
delete logosData.logos[id];
pruned++;
}
}
const publicCompaniesDir = join(ROOT, "public/companies");
if (existsSync(publicCompaniesDir)) {
for (const id of TARGETS ? [] : readdirSync(publicCompaniesDir)) {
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

async function fetchBuffer(url, maxBytes, allowPartial = false, timeoutMs = TIMEOUT_MS) {
let res;
try {
res = await fetch(url, {
headers: { "user-agent": USER_AGENT, accept: "*/*", "accept-encoding": "gzip, deflate, br"},
redirect: "follow",
signal: AbortSignal.timeout(timeoutMs),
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
const smallIcons = [];
let manifestUrl = null;
for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
const attrs = parseAttrs(m[0]);
const rel = (attrs.rel?? "").toLowerCase();
if (/(^|\s)manifest(\s|$)/.test(rel)) {
if (!manifestUrl) manifestUrl = resolveUrl(attrs.href, baseUrl);
continue;
}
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
} else if (declared >= 96) {
// Declared 96-151px icons: identity is certain (the site declares
// them), only resolution is lower, so they rank below header logos.
// The actual-size gate (>=48px short side) still applies.
smallIcons.push({ kind: "icon", url, declared, score: declared});
} else if (declared === 0 && /\.(png|svg|webp)($|\?)/i.test(url)) {
// Unsized shortcut icon: often a 32px favicon (rejected by the
// actual-size gate) but sometimes a full-size mark. Tried late.
smallIcons.push({ kind: "icon", url, declared: 0, score: 0});
}
}
icons.sort((a, b) => b.score - a.score);
smallIcons.sort((a, b) => b.score - a.score);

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
headerImgs.push({ kind: "header", url, score, alt: attrs.alt?? "", altTier, logoHit, inRootLink});
}
}
headerImgs.sort((a, b) => a.score - b.score);

const og = [];
const twitter = [];
for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
const attrs = parseAttrs(m[0]);
const key = (attrs.property?? attrs.name?? "").toLowerCase();
if (key === "og:image" || key === "og:image:secure_url") {
const url = resolveUrl(attrs.content, baseUrl);
if (url && !og.some((c) => c.url === url)) og.push({ kind: "og", url, score: og.length});
} else if (key === "twitter:image" || key === "twitter:image:src") {
const url = resolveUrl(attrs.content, baseUrl);
if (url && !twitter.some((c) => c.url === url)) twitter.push({ kind: "og", url, score: twitter.length, via: "twitter"});
} else if (key === "msapplication-tileimage") {
// Windows tile image, conventionally 144x144 brand mark.
const url = resolveUrl(attrs.content, baseUrl);
if (url && !/\.ico($|\?)/i.test(url)) icons.push({ kind: "icon", url, declared: 144, score: 144, via: "tile"});
}
}
icons.sort((a, b) => b.score - a.score);
return { icons, smallIcons, headerImgs, og, twitter, manifestUrl};
}

// ---------- image gates ----------
// Analysis runs on an RGBA raster (capped at 1600px per side; crop
// coordinates are scaled back to source pixels). A uniform border
// (transparent, white, or one brand colour) is treated as background:
// the mark is the non-background bounding box, and gates judge the
// trimmed mark. Without a uniform border the old whole-canvas gates
// apply unchanged, so photographs keep failing.
const NAVY = "#0d2b4c";

async function evaluateImage(buffer, kind, cand = {}) {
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
const w = meta.width?? 0;
const h = meta.height?? 0;
if (!w || !h) return { ok: false, reason: "no-dimensions"};
const aspect = w / h;
// Wide header wordmarks (aspect 8-13) are allowed only with identity
// evidence: alt text matching the company name, or a logo-marked image
// inside a root link. At the 64px-wide display they still identify by
// shape/colour even when the text itself is small.
const wideHeaderOk = kind === "header" && (cand.altTier >= 1 || (cand.logoHit && cand.inRootLink));
const maxAspect = kind === "header" ? (wideHeaderOk ? 13 : 8) : kind === "og" ? 4 : 8;
if (aspect < 0.25 || aspect > maxAspect) return { ok: false, reason: `aspect-${aspect.toFixed(2)}`};

// Rasterize (SVG at a density that yields ~512px on the long side).
const density = isSvg ? Math.min(1200, Math.max(72, (72 * 512) / Math.max(w, h))) : null;
let pipeline = isSvg ? sharp(buffer, { density }) : sharp(buffer, { page: 0 });
pipeline = pipeline.ensureAlpha();
if (!isSvg) pipeline = pipeline.resize(1600, 1600, { fit: "inside", withoutEnlargement: true });
const { data, info } = await pipeline.raw().toBuffer({ resolveWithObject: true });
const rw = info.width;
const rh = info.height;
const ch = info.channels;
// Scale from analysis pixels back to render pixels (source pixels for
// raster; the density raster itself for SVG, which writeLogo reuses).
const sx = isSvg ? 1 : w / rw;
const sy = isSvg ? 1 : h / rh;
const renderW = isSvg ? rw : w;
const renderH = isSvg ? rh : h;

// Dominant border class: transparent, or one quantized colour.
const borderClasses = new Map();
let borderCount = 0;
const addBorder = (x, y) => {
const i = (y * rw + x) * ch;
borderCount++;
const key = data[i + 3] < 128 ? "transparent" : `${data[i] >> 4},${data[i + 1] >> 4},${data[i + 2] >> 4}`;
const entry = borderClasses.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
entry.count++;
entry.r += data[i];
entry.g += data[i + 1];
entry.b += data[i + 2];
borderClasses.set(key, entry);
};
for (let x = 0; x < rw; x++) { addBorder(x, 0); if (rh > 1) addBorder(x, rh - 1); }
for (let y = 1; y < rh - 1; y++) { addBorder(0, y); if (rw > 1) addBorder(rw - 1, y); }
let bgKey = null;
let bgEntry = null;
for (const [key, entry] of borderClasses) {
if (!bgEntry || entry.count > bgEntry.count) { bgKey = key; bgEntry = entry; }
}
const bgShare = bgEntry ? bgEntry.count / borderCount : 0;
let bg = null;
if (bgShare >= 0.9) {
if (bgKey === "transparent") bg = { type: "transparent", share: bgShare };
else {
const r = bgEntry.r / bgEntry.count;
const g = bgEntry.g / bgEntry.count;
const b = bgEntry.b / bgEntry.count;
bg = { type: "color", share: bgShare, r, g, b, nearWhite: Math.min(r, g, b) >= 242 };
}
}

let nonWhite = 0;
let strong = 0;
let nonBg = 0;
let strongNonBg = 0;
let opaque = 0;
let minX = rw, minY = rh, maxX = -1, maxY = -1;
for (let y = 0; y < rh; y++) {
for (let x = 0; x < rw; x++) {
const i = (y * rw + x) * ch;
const a = data[i + 3];
const t = a / 255;
// Colour as flattened on white (the display background).
const mn = Math.min(
data[i] * t + 255 * (1 - t),
data[i + 1] * t + 255 * (1 - t),
data[i + 2] * t + 255 * (1 - t),
);
if (mn < 242) { nonWhite++; if (mn < 200) strong++; }
if (a >= 128) opaque++;
let isNonBg;
let isStrong = false;
if (!bg) {
isNonBg = mn < 242;
isStrong = mn < 200;
} else if (bg.type === "transparent") {
isNonBg = a >= 128;
isStrong = a >= 200;
} else if (a < 128) {
isNonBg = false;
} else {
const diff = Math.max(Math.abs(data[i] - bg.r), Math.abs(data[i + 1] - bg.g), Math.abs(data[i + 2] - bg.b));
isNonBg = diff > 28;
isStrong = diff > 80;
}
if (isNonBg) {
nonBg++;
if (isStrong) strongNonBg++;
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
const nonBgRatio = nonBg / total;

// Invisibility, and the white-on-transparent rescue: the mark exists
// (opaque shape on a transparent border) but vanishes on white, so it
// is flattened on navy. Colours are untouched; only the backdrop the
// transparent pixels show through changes.
let bgMode = "white";
if (bg?.type === "transparent") {
if (opaque / total < 0.01) return { ok: false, reason: `invisible-on-white-${nonWhiteRatio.toFixed(4)}` };
if (nonWhiteRatio < 0.01 || strongRatio < 0.002) bgMode = "navy";
} else if (bg?.type === "color" && bg.nearWhite) {
if (nonBgRatio < 0.01 || strongNonBg / total < 0.002) {
return { ok: false, reason: `invisible-on-white-${nonWhiteRatio.toFixed(4)}`};
}
} else if (bg?.type === "color") {
if (nonBgRatio < 0.005) return { ok: false, reason: `invisible-on-bg-${nonBgRatio.toFixed(4)}`};
} else if (nonWhiteRatio < 0.01 || strongRatio < 0.002) {
return { ok: false, reason: `invisible-on-white-${nonWhiteRatio.toFixed(4)}`};
}
if (maxX < 0) return { ok: false, reason: `invisible-on-white-${nonWhiteRatio.toFixed(4)}`};

const bboxWpx = maxX - minX + 1;
const bboxHpx = maxY - minY + 1;
const bboxArea = (bboxWpx / rw) * (bboxHpx / rh);
const markW = bboxWpx * sx;
const markH = bboxHpx * sy;
const markAspect = markW / markH;
const nonBgInTrim = nonBg / (bboxWpx * bboxHpx);

// Short-side gate on the source canvas (its resolution is what the
// display downscales), plus a floor on the mark itself so a sliver
// inside a large canvas cannot pass. Icons need >=48px canvas (the
// display height is 44px, so no enlargement happens on screen) and a
// >=32px mark. Wide header logos of height 24-31px pass when width
// >=96px: the 64px-wide display downscales them, exactly as it does
// a 32px-tall wordmark.
const sizeOk = () => {
if (isSvg) return true;
const short = Math.min(w, h);
const long = Math.max(w, h);
const markShort = Math.min(markW, markH);
if (kind === "icon") return short >= 48 && markShort >= 32;
if (kind === "header") return (short >= 32 || (short >= 24 && long >= 96)) && markShort >= 12;
return short >= 32 && markShort >= 20;
};
const sizeReason = kind === "icon" ? `icon-too-small-${w}x${h}` : `too-small-${w}x${h}`;

let crop = null;
if (bg) {
// Judge the trimmed mark, not the padded canvas.
// The trimmed mark may be wider than the canvas cap for og (a 5:1
// wordmark centred in a 1.91:1 OGP canvas); header marks keep the
// identity-evidence cap.
const markMaxAspect = kind === "header" ? maxAspect : 8;
if (markAspect < 0.25 || markAspect > markMaxAspect) {
return { ok: false, reason: `aspect-${markAspect.toFixed(2)}`};
}
if (!sizeOk()) return { ok: false, reason: sizeReason };
if (nonBgInTrim < 0.015) return { ok: false, reason: `padding-bbox-${bboxArea.toFixed(3)}`};
if (kind === "og") {
const square = aspect >= 0.8 && aspect <= 1.25;
if (square) {
// A square og whose trim is almost all mark is a photo.
if (nonBgInTrim > 0.85) return { ok: false, reason: `og-photo-like-${nonBgInTrim.toFixed(2)}`};
} else {
// Wide OGP: only a logo sitting in uniform background. The trim
// must cover at most 65% of the canvas and stay mostly background
// inside, which full-bleed banners/photos/compositions fail.
if (bgShare < 0.92 || bboxArea > 0.65 || nonBgInTrim > 0.65) {
return { ok: false, reason: `og-wide-not-logo-${aspect.toFixed(2)}`};
}
}
}
if (kind === "header" && nonBgInTrim > 0.95) {
return { ok: false, reason: `header-photo-like-${nonBgInTrim.toFixed(2)}`};
}
// Trim to the mark plus a small background margin (the margin keeps
// a brand-colour frame around white-on-colour marks).
const marginX = Math.max(2, Math.round(bboxWpx * 0.06));
const marginY = Math.max(2, Math.round(bboxHpx * 0.06));
const left = Math.max(0, Math.floor((minX - marginX) * sx));
const top = Math.max(0, Math.floor((minY - marginY) * sy));
const right = Math.min(renderW, Math.ceil((maxX + 1 + marginX) * sx));
const bottom = Math.min(renderH, Math.ceil((maxY + 1 + marginY) * sy));
if (right - left < renderW || bottom - top < renderH) {
crop = { left, top, width: right - left, height: bottom - top };
}
} else {
// No uniform border: whole-canvas gates, as before.
if (kind === "og" && (aspect < 0.8 || aspect > 1.25)) {
return { ok: false, reason: `og-not-square-${aspect.toFixed(2)}`};
}
if (!isSvg) {
const short = Math.min(w, h);
const long = Math.max(w, h);
const ok = kind === "icon" ? short >= 48
: kind === "header" ? short >= 32 || (short >= 24 && long >= 96)
: short >= 32;
if (!ok) return { ok: false, reason: kind === "icon" ? `icon-too-small-${w}x${h}` : `too-small-${w}x${h}` };
}
const minBboxArea = kind === "og" ? 0.2 : 0.12;
if (bboxArea < minBboxArea || Math.max(bboxWpx / rw, bboxHpx / rh) < 0.55) {
return { ok: false, reason: `padding-bbox-${bboxArea.toFixed(3)}`};
}
if (kind === "header" && nonWhiteRatio > 0.92) {
return { ok: false, reason: `header-photo-like-${nonWhiteRatio.toFixed(2)}`};
}
if (kind === "og" && nonWhiteRatio > 0.7) {
return { ok: false, reason: `og-photo-like-${nonWhiteRatio.toFixed(2)}`};
}
}
return {
ok: true,
isSvg,
density,
crop,
bgMode,
srcWidth: w,
srcHeight: h,
nonWhiteRatio: Number(nonWhiteRatio.toFixed(4)),
bboxArea: Number(bboxArea.toFixed(3)),
};
}

async function writeLogo(id, buffer, evaluation) {
let pipeline = evaluation.isSvg
? sharp(buffer, { density: evaluation.density })
: sharp(buffer, { page: 0 });
if (evaluation.crop) pipeline = pipeline.extract(evaluation.crop);
const { data, info } = await pipeline
.flatten({ background: evaluation.bgMode === "navy" ? NAVY : "#ffffff" })
.resize(OUT_MAX_W, OUT_MAX_H, { fit: "inside", withoutEnlargement: !evaluation.isSvg })
.webp({ quality: 90, effort: 4 })
.toBuffer({ resolveWithObject: true });
const dir = join(ROOT, "public/companies", id);
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "logo.webp"), data);
return { width: info.width, height: info.height, bytes: data.length };
}

// ---------- per-company ----------
const isStopStatus = (reason) => reason === "http-403" || reason === "http-429";

// Same-host variants of the official URL only: www toggle and http.
// Used when the official URL itself fails at TLS/DNS level or 404s;
// never after 403/429, and never to a different host.
function homepageVariants(siteUrl) {
let u;
try { u = new URL(siteUrl); } catch { return []; }
const toggled = u.hostname.startsWith("www.") ? u.hostname.slice(4) : `www.${u.hostname}`;
const mk = (protocol, hostname) => {
const v = new URL(u.href);
v.protocol = protocol;
v.hostname = hostname;
return v.href;
};
return [...new Set([mk("https:", toggled), mk("http:", u.hostname), mk("http:", toggled)])]
.filter((v) => v !== siteUrl);
}

async function fetchHomepage(siteUrl) {
const attempts = [{ url: siteUrl, timeoutMs: TIMEOUT_MS }];
const triedUrls = new Set();
let timeoutRetried = false;
let serverRetried = false;
let variantsQueued = false;
const queueVariants = (preferWww) => {
if (variantsQueued) return;
variantsQueued = true;
let variants = homepageVariants(siteUrl);
if (!preferWww) variants = [variants[1], variants[0], variants[2]].filter(Boolean);
for (const url of variants) if (!triedUrls.has(url)) attempts.push({ url, timeoutMs: TIMEOUT_MS });
};
let lastReason = "homepage-failed";
while (attempts.length > 0) {
const attempt = attempts.shift();
triedUrls.add(attempt.url);
let page;
try {
page = await fetchBuffer(attempt.url, MAX_HTML_BYTES, true, attempt.timeoutMs);
} catch (e) {
const reason = e instanceof StopCompany ? e.reason : `error:${e.message}`;
if (isStopStatus(reason)) throw e;
lastReason = reason;
if (reason === "timeout") {
// One longer retry of the same URL; a slow server is not helped
// by variant hosts, and repeated timeouts waste politeness budget.
if (!timeoutRetried && attempt.url === siteUrl) {
timeoutRetried = true;
attempts.unshift({ url: siteUrl, timeoutMs: TIMEOUT_RETRY_MS });
continue;
}
if (attempts.length > 0) continue;
throw new StopCompany(reason);
}
// TLS/DNS/socket failure: try same-host variants. A certificate
// name mismatch points at the www host first; other TLS errors
// (broken chain) point at plain http first.
queueVariants(/ALTNAME/.test(reason));
continue;
}
if (page.buffer) return page;
lastReason = `homepage-http-${page.status}`;
if (page.status >= 500 && !serverRetried && attempt.url === siteUrl) {
serverRetried = true;
attempts.unshift({ url: siteUrl, timeoutMs: TIMEOUT_MS });
continue;
}
queueVariants(true);
}
throw new StopCompany(lastReason);
}

// Web-app-manifest icons (often 192/512px brand marks). Expansion is
// deferred until the queue reaches it, so the manifest is fetched only
// when declared icons already failed. 403/429 still stops the company.
async function manifestIcons(manifestUrl) {
const res = await fetchBuffer(manifestUrl, 512 * 1024);
if (!res.buffer) return { icons: [], result: `http-${res.status}` };
let manifest;
try {
manifest = JSON.parse(decodeHtml(res.buffer, res.contentType));
} catch {
return { icons: [], result: "invalid-manifest" };
}
const icons = [];
for (const entry of manifest.icons ?? []) {
const url = resolveUrl(entry?.src, res.finalUrl);
if (!url || /\.ico($|\?)/i.test(url)) continue;
let declared = 0;
if (typeof entry.sizes === "string") {
if (/any/i.test(entry.sizes)) declared = 512;
else for (const s of entry.sizes.split(/\s+/)) declared = Math.max(declared, parseInt(s) || 0);
}
if (declared < 96) continue;
icons.push({ kind: "icon", url, declared, score: declared, via: "manifest" });
}
icons.sort((a, b) => b.score - a.score);
return { icons: icons.slice(0, 3), result: `icons-${icons.length}` };
}

async function processCompany(id) {
const siteUrl = websites[id].url;
const names = companyNames(id);
const tried = [];
const page = await fetchHomepage(siteUrl);
const html = decodeHtml(page.buffer, page.contentType);
const baseUrl = page.finalUrl;
const { icons, smallIcons, headerImgs, og, twitter, manifestUrl } = extractCandidates(html, baseUrl, names);

const queue = [
...icons.slice(0, 5),
...(manifestUrl ? [{ kind: "manifest", url: manifestUrl }] : []),
...headerImgs.slice(0, 6),
...smallIcons.slice(0, 3),
...og.slice(0, 2),
...twitter.slice(0, 1),
// Conventional paths last: undeclared, so a 403/HTML answer here must
// not block any declared candidate.
{ kind: "icon", url: new URL("/apple-touch-icon.png", baseUrl).href, declared: 180, conventional: true },
{ kind: "icon", url: new URL("/apple-touch-icon-precomposed.png", baseUrl).href, declared: 180, conventional: true },
];
// One fetch per URL, keeping the highest-priority occurrence.
const seenUrls = new Set();
for (let i = 0; i < queue.length; i++) {
if (seenUrls.has(queue[i].url)) { queue.splice(i, 1); i--; }
else seenUrls.add(queue[i].url);
}
if (queue.length === 0) return { id, status: "fail", reason: "no-candidate", tried };

for (let qi = 0; qi < queue.length; qi++) {
const cand = queue[qi];
if (cand.kind === "manifest") {
try {
const { icons: manifestIconList, result } = await manifestIcons(cand.url);
const fresh = manifestIconList.filter((c) => !seenUrls.has(c.url));
for (const c of fresh) seenUrls.add(c.url);
queue.splice(qi + 1, 0, ...fresh);
tried.push({ kind: "manifest", url: cand.url, result });
} catch (e) {
const reason = e instanceof StopCompany ? e.reason : `error:${e.message}`;
if (isStopStatus(reason)) throw e;
tried.push({ kind: "manifest", url: cand.url, result: reason });
}
continue;
}
let img;
try {
img = await fetchBuffer(cand.url, MAX_IMAGE_BYTES); // 403/429 throws: stop company
} catch (e) {
const reason = e instanceof StopCompany ? e.reason : `error:${e.message}`;
if (isStopStatus(reason)) throw e;
// Timeout / network failure of one candidate must not kill the
// company; later candidates may still succeed.
tried.push({ kind: cand.kind, url: cand.url, result: reason });
continue;
}
if (!img.buffer) {
tried.push({ kind: cand.kind, url: cand.url, result: `http-${img.status}` });
continue;
}
if (/text\/html/i.test(img.contentType)) {
tried.push({ kind: cand.kind, url: cand.url, result: "html-not-image" });
continue;
}
const evaluation = await evaluateImage(img.buffer, cand.kind, cand);
if (!evaluation.ok) {
tried.push({ kind: cand.kind, url: cand.url, result: evaluation.reason });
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
trimmed: Boolean(evaluation.crop),
bgMode: evaluation.bgMode,
tried,
};
}
const last = [...tried].reverse().find((t) => t.kind !== "manifest") ?? tried[tried.length - 1];
return { id, status: "fail", reason: last ? `${last.kind}:${last.result}` : "no-candidate", tried };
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
