#!/usr/bin/env node
/**
* Company logo fetcher (identification display only).
*
* Source: each company's official site only (src/data/websites.json).
* Candidate priority:
* 1. Declared icon / apple-touch-icon >=152px (actual size verified),
* web-app-manifest icons, and msapplication-TileImage.
* 2. Logo image inside <header>/<nav> (or header-classed container);
* alt text matching the company name is preferred. Then an inline SVG
* logo, but only inside the header and a same-host root link, with a
* <title>/aria-label matching the company name, and only when the
* markup is self-contained (no <use>/<image>/<text>, no currentColor
* or CSS variables, no classes defined by an external stylesheet), so
* the extracted mark cannot silently lose its colours or shapes.
* 3. Smaller declared icons (48-151px, or unsized png/svg shortcut icons;
* actual short side must still be >=48px, the 64x44 display size).
* 4. Page-wide logo images (including the footer), below every header
* candidate. Identity evidence is mandatory: alt text exactly matching
* the company name, or partial alt match combined with a logo marker /
* root link / footer position, or an explicit logo marker inside a
* same-host root link, or the single unlinked logo-marked image in the
* footer or in a logo block before the main content. Partner/group
* logo rows fail all of these (their alt text is
* another company and their links leave the site), and banner/hero/
* slider/partner containers are excluded outright. Page candidates
* must also have a uniform border (transparent, white, or one brand
* colour), which photographs and full-bleed banners do not.
* CSS background-image logos count only in the header with a logo
* marker or root link (below); page-wide CSS backgrounds never count.
* 5. og:image / twitter:image. Wide (standard 1.91:1 OGP) images are
* accepted only when the border is a uniform background and trimming that
* background leaves a logo-like mark (small trimmed area, mostly
* background inside the trim); full-bleed photos/banners are rejected.
* 6. Conventional /apple-touch-icon.png and
* /apple-touch-icon-precomposed.png (last, so a 403 there cannot block
* better candidates).
*
* Official URL sources: src/data/websites.json (filing-derived), plus
* scripts/pipeline/business-detail-extra-websites.json candidates for
* companies websites.json lacks (override entries replace a registered
* address that no longer answers; other extra entries are an alternate
* address tried only when the registered homepage fails or carries no
* logo candidate). An extra candidate must name the company on the
* fetched homepage (companyNameConfirmed from official-site.mjs, the
* same gate as business-detail acquisition) unless it comes from the
* company's own primary disclosure (PRIMARY_WEBSITE_SOURCES) and the
* fetched site is still on that domain. No guessed URLs.
*
* Rescue paths, all on the official host: a homepage that times out
* still gets one conventional-icon request (icons are often CDN-served
* while the page tarpits); a homepage whose candidates all fail gets up
* to two same-host company/IR pages linked from the homepage itself
* re-scanned for the same header logo. Header CSS background-image
* logos count only with a logo marker or a root link (identity
* evidence), under the same image gates; sprite sheets fail the
* uniform-border / fill gates and the visual contact-sheet check.
* favicon.ico is never used. Registry kind stays within the schema enum
* (icon/header/og): page and inline-SVG logos register as "header", and
* the fetch record keeps the precise kind.
*
* Politeness: concurrency 2, explicit User-Agent, 15s timeout.
* HTTP 403/429 stops that company immediately; no circumvention, no retry.
* A homepage timeout is retried once at 30s (cap unchanged: no answer
* in 45s is tarpitting, not slowness); an http:// official URL that
* times out then tries the same host over https, since port 80 is
* often dead after an https migration. Homepage TLS/DNS failures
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
* Companies in company-logos-unavailable.json (403/429 answers, no logo on the
* site, ...) are left out the same way; company-logos-queue.mjs explains it.
* --exclude-file lists further company ids to leave out.
* --shard i/n takes every n-th target starting at i (matrix split).
* --dry-run prints the target count and exits before any network access.
* Re-runnable: companies that already have a logo are skipped unless --force.
*/
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, appendFileSync} from "node:fs";
import { dirname, join} from "node:path";
import tls from "node:tls";
import { X509Certificate } from "node:crypto";
import { queue } from "./company-logos-queue.mjs";
import { companyNameConfirmed, PRIMARY_WEBSITE_SOURCES, sameSiteDomain } from "./official-site.mjs";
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
// { "<id>": [{ kind, url, file?, backdrop?, gate? }] }: images in order of preference, chosen by eye from its
// official site (company-logos-harvest.mjs). The choice settles whose mark it
// is; the image gates below still decide whether it can be shown. backdrop "navy"
// is for a mark partly white, whose letters would vanish on the white frame; gate
// "header" judges a wordmark published as an icon or og image as a wordmark.
const PICKS = opt("picks")? JSON.parse(readFileSync(opt("picks"), "utf8")): null;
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
? Object.fromEntries(TARGETS.map((t) => [t.id, { url: t.url, altUrl: t.altUrl, nameCheck: t.nameCheck, primary: t.primary, altNameCheck: t.altNameCheck, altPrimary: t.altPrimary }]))
: JSON.parse(readFileSync(join(ROOT, "src/data/websites.json"), "utf8")).companies;
// Extra official-URL candidates (see header). Each entry records whether
// the fetched homepage must name the company before its logo is trusted.
if (!TARGETS) {
const extraPath = join(ROOT, "scripts/pipeline/business-detail-extra-websites.json");
const extra = existsSync(extraPath) ? JSON.parse(readFileSync(extraPath, "utf8")).companies ?? {} : {};
for (const [id, cand] of Object.entries(extra)) {
if (!cand?.url) continue;
const primary = PRIMARY_WEBSITE_SOURCES.has(cand.source);
if (!websites[id] || cand.override) {
websites[id] = { url: cand.url, extraSource: cand.source, nameCheck: !primary, primary };
} else if (new URL(cand.url).hostname !== new URL(websites[id].url).hostname) {
websites[id] = { ...websites[id], altUrl: cand.url, altNameCheck: !primary, altPrimary: primary };
}
}
}
// Alternate address from the business-detail pages already acquired
// from the official site: when they live on a different host than the
// registered address (corp./ir. subdomains, a renewed domain), that
// host's root is a verified-company alternate. The homepage there must
// still name the company (nameCheck) before its logo is trusted.
if (!TARGETS) {
const bdCompanies = {};
for (let n = 0; n < 8; n++) {
const bdPath = join(ROOT, `src/data/business-detail-${n}.json`);
if (existsSync(bdPath)) Object.assign(bdCompanies, JSON.parse(readFileSync(bdPath, "utf8")).companies ?? {});
}
for (const [id, site] of Object.entries(websites)) {
if (site.altUrl) continue;
const primaryHost = (() => { try { return new URL(site.url).hostname; } catch { return null; } })();
for (const page of bdCompanies[id]?.pages ?? []) {
try {
const u = new URL(page.url);
if (u.hostname !== primaryHost) {
site.altUrl = `${u.protocol}//${u.host}/`;
site.altNameCheck = true;
break;
}
} catch {}
}
}
}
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

// Some official sites send their own certificate without the intermediate that
// signed it. Browsers fetch the missing one from the address printed in the
// certificate (AIA); Node does not and refuses the site. The same is done here:
// the intermediate is added to the candidates for a chain, never trusted by
// itself, so the site is still verified up to a root Node already trusts.
const intermediateTried = new Set();
async function addMissingIntermediate(url) {
const { hostname, port } = new URL(url);
if (intermediateTried.has(hostname) || !tls.setDefaultCACertificates) return false;
intermediateTried.add(hostname);
// Unverified on purpose: only the certificate is read, and no request is sent.
const leaf = await new Promise((resolve) => {
const socket = tls.connect({ host: hostname, port: Number(port) || 443, servername: hostname, rejectUnauthorized: false, timeout: TIMEOUT_MS }, () => {
resolve(socket.getPeerX509Certificate?.() ?? null);
socket.destroy();
});
socket.on("error", () => resolve(null));
socket.on("timeout", () => { socket.destroy(); resolve(null); });
});
const issuerUrl = /CA Issuers - URI:(http\S+)/.exec(leaf?.infoAccess ?? "")?.[1];
if (!issuerUrl) return false;
try {
const res = await fetch(issuerUrl, { signal: AbortSignal.timeout(TIMEOUT_MS) });
if (!res.ok) return false;
const issuer = new X509Certificate(Buffer.from(await res.arrayBuffer()));
if (!leaf.checkIssued(issuer)) return false;
tls.setDefaultCACertificates([...tls.getCACertificates("default"), issuer.toString()]);
return true;
} catch {
return false;
}
}

async function fetchBuffer(url, maxBytes, allowPartial = false, timeoutMs = TIMEOUT_MS) {
let res;
try {
res = await fetch(url, {
headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml,image/*,*/*;q=0.8", "accept-language": "ja,en;q=0.8", "accept-encoding": "gzip, deflate, br"},
redirect: "follow",
signal: AbortSignal.timeout(timeoutMs),
});
} catch (e) {
if (/^UNABLE_TO_(VERIFY_LEAF_SIGNATURE|GET_ISSUER_CERT)/.test(e?.cause?.code ?? "") && (await addMissingIntermediate(url))) {
return fetchBuffer(url, maxBytes, allowPartial, timeoutMs);
}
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

// IR banners sitting in the header ("最新のIR資料はこちら") are not logos.
function altTier0IrBanner(attrs) {
return /IR資料|IR情報|投資家情報/.test(attrs.alt ?? "") && !/ロゴ|logo/i.test(attrs.alt ?? "");
}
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
src = attrs["data-src"] || attrs["data-original"] || attrs["data-lazy-src"] || attrs["data-original-src"] || attrs["data-image"] || src;
}
const srcset = attrs.srcset || attrs["data-srcset"] || attrs["data-lazy-srcset"];
if (srcset) {
let best = null;
for (const part of srcset.split(",")) {
const [u, desc] = part.trim().split(/\s+/);
const w = desc?.endsWith("w")? parseFloat(desc): desc?.endsWith("x")? parseFloat(desc) * 100: 0;
if (u && (!best || w > best.w)) best = { u, w};
}
if (best && best.w >= 200) src = best.u;
}
return src;
}

// A link back to this site's own root (or a language root such as /jp/,
// or an index page there). Same host only, www toggle aside: a footer
// logo linking to the group parent's root is not identity evidence.
function isRootLink(href, baseUrl) {
if (!href) return false;
try {
const u = new URL(href);
const b = new URL(baseUrl);
const strip = (h) => h.replace(/^www\./, "");
if (strip(u.hostname)!== strip(b.hostname)) return false;
return /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/?)?(?:index\.(?:html?|php|aspx?))?$/i.test(u.pathname);
} catch {
return false;
}
}

// Containers and file markers that are never the company's own logo on a
// page-wide scan: banners, hero/slider visuals, campaign and recruiting
// art, and partner/sponsor/client logo rows.
const PAGE_IMG_EXCLUDE_RE = /(banner|bnr|btn|button|arrow|search|menu|cart|login|lang|flag|partner|sponsor|affiliate|campaign|recruit|slider|carousel|hero|keyvisual|mainvisual|main-visual|mv[-_]|thumb|thumbnail|home[-_]?icon|icon[-_]?home|breadcrumb[-_]?home|open[-_]?in[-_]?new|external[-_]?link|jpx|listing[-_]?badge|anniversary|close[-_]?icon|icon[-_]?close|help[-_]?icon|question[-_]?icon|shop[-_]?icon|arrow[-_]?icon|icon[-_]?arrow|sharewith|share[-_]?icon)/i;
const PAGE_ANCESTOR_EXCLUDE_RE = /(partner|sponsor|affiliate|banner|slider|carousel|campaign|hero|keyvisual|mainvisual|main-visual|client[-_]?logo|group[-_]?compan)/i;
const PAGE_ALT_EXCLUDE_RE = /(キャンペーン|バナー|広告|採用|求人)/;

// Inline SVG is accepted only when the markup carries the whole mark:
// <use> points into a sprite elsewhere in the DOM, <image>/<text> need
// external assets/fonts, currentColor and CSS variables take their value
// from the page stylesheet, and class-based fills may live in an
// external stylesheet. Any of those would extract a blank or wrongly
// coloured mark, so they are rejected rather than guessed at.
function inlineSvgCandidate(markup, openTag, names, order, baseUrl, index, requireAlt = false, symbols = new Map()) {
if (markup.length > 200000) return null;
// Resolve <use href="#id"> against <symbol>/<g> definitions in the same
// document; an unresolved or external reference stays rejected.
for (const m of [...markup.matchAll(/<use\b[^>]*(?:xlink:href|href)\s*=\s*["']#([^"']+)["'][^>]*>(?:[\s\S]*?<\/use>)?/gi)]) {
const def = symbols.get(m[1]);
if (!def) return null;
markup = markup.replace(m[0], `<g>${def}</g>`);
}
if (/<use\b|<image\b|<text\b|<foreignobject\b|currentcolor|var\(--/i.test(markup)) return null;
if (/(?:xlink:href|href)\s*=\s*["'](?!#)/i.test(markup)) return null;
if (/url\(\s*["']?https?:/i.test(markup)) return null;
if (/\bclass\s*=/i.test(markup) && !/<style\b/i.test(markup)) return null;
const attrs = parseAttrs(openTag);
if (!attrs.viewbox && !(attrs.width && attrs.height)) return null;
// A tiny square viewBox is a UI icon (home, external-link), not a logo.
const vb = (attrs.viewbox ?? "").split(/[\s,]+/).map(Number);
const svgW = vb.length === 4 ? vb[2] : parseFloat(attrs.width) || 0;
const svgH = vb.length === 4 ? vb[3] : parseFloat(attrs.height) || 0;
if (Math.max(svgW, svgH) < 24) return null;
const title = decodeEntities(/<title\b[^>]*>([^<]*)<\/title>/i.exec(markup)?.[1]?? "");
const altTier = Math.max(altMatchTier(title, names), altMatchTier(attrs["aria-label"], names));
// Header position inside a root link is the same identity evidence a
// header <img> is accepted on; callers pass requireAlt for weaker spots.
if (requireAlt && altTier === 0) return null;
let svg = markup;
if (!/\bxmlns\s*=/i.test(openTag)) {
svg = svg.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
}
return {
kind: "inline-svg",
url: `${baseUrl}#inline-svg-${index}`,
svg,
score: order - altTier * 300,
alt: title || attrs["aria-label"] || "",
altTier,
logoHit: true,
inRootLink: true,
via: "inline-svg",
};
}

// Page-wide scan for logo images outside the header, plus header inline
// SVG logos. One token pass tracks the ancestor stack (header / footer /
// main / root link / template), because identity evidence is positional:
// the same logo file is the company's mark inside a root link or alone
// in the footer, and a partner's mark in a linked logo row.
function extractPageCandidates(html, baseUrl, names, headerUrls) {
const pageImgs = [];
const inlineSvgs = [];
const seen = new Set(headerUrls);
const footerLogoImgs = []; // logo-marked footer images, for the unique rule
const topLogoImgs = []; // unlinked logo-block images before <main>, ditto
const stack = [];
let order = 0;
let mainSeen = false;
let svgIndex = 0;
const clean = html.replace(/<!--[\s\S]*?-->/g, "");
const symbols = new Map();
for (const m of clean.matchAll(/<(?:symbol|g)\b[^>]*\bid\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/(?:symbol|g)>/gi)) {
if (!symbols.has(m[1]) && m[2].length < 100000) symbols.set(m[1], m[2]);
}
const cleanLower = clean.toLowerCase();
const tokenRe = /<\/?(a|footer|header|nav|div|section|span|li|figure|picture|main|article|aside|template|script|style|svg|img)\b[^>]*>/gi;
let t;
while ((t = tokenRe.exec(clean))) {
const text = t[0];
const tag = t[1].toLowerCase();
if (text.startsWith("</")) {
for (let i = stack.length - 1; i >= 0; i--) {
if (stack[i].tag === tag) { stack.length = i; break; }
}
continue;
}
if (tag === "script" || tag === "style") {
// Jump over the body so markup inside strings is never scanned.
const close = cleanLower.indexOf(`</${tag}`, tokenRe.lastIndex);
if (close >= 0) tokenRe.lastIndex = close;
continue;
}
const attrs = parseAttrs(text);
const marker = `${attrs.id?? ""} ${attrs.class?? ""}`;
if (tag === "svg") {
// Capture the whole element (counting nested <svg>) and skip past it,
// so shapes inside are never mistaken for page structure.
const scanRe = /<\/?svg\b[^>]*>/gi;
scanRe.lastIndex = t.index;
let depth = 0;
let s;
let end = -1;
while ((s = scanRe.exec(clean))) {
if (s[0].startsWith("</")) { if (--depth === 0) { end = scanRe.lastIndex; break; } }
else if (!s[0].endsWith("/>")) depth++;
else if (depth === 0) { end = scanRe.lastIndex; break; }
}
if (end < 0) break;
const markup = clean.slice(t.index, end);
tokenRe.lastIndex = end;
order++;
const inHeader = stack.some((e) => e.isHeader);
const inRootLink = stack.some((e) => e.isRootLink);
const inTemplate = stack.some((e) => e.tag === "template");
const inFooter = stack.some((e) => e.isFooter);
if (((inHeader && inRootLink) || (inFooter && inRootLink)) && !inTemplate && inlineSvgs.length < 4) {
const cand = inlineSvgCandidate(markup, text, names, order, baseUrl, svgIndex++, !inHeader, symbols);
if (cand && !inlineSvgs.some((c) => c.svg === cand.svg)) inlineSvgs.push(cand);
}
continue;
}
if (tag === "img") {
order++;
const url = resolveUrl(pickSrc(attrs), baseUrl);
if (!url || seen.has(url)) continue;
if (SOCIAL_HOSTS.test(new URL(url).hostname)) continue;
const inHeader = stack.some((e) => e.isHeader);
if (inHeader) continue; // the header pool already judged these
if (stack.some((e) => e.tag === "template")) continue;
const inFooter = stack.some((e) => e.isFooter);
const inMain = stack.some((e) => e.tag === "main" || e.tag === "article");
const inRootLink = stack.some((e) => e.isRootLink);
const inAnyLink = stack.some((e) => e.tag === "a");
// On the homepage the logo link is often a placeholder ("#" or empty)
// because the visitor is already home; that is not a link elsewhere.
const linkIsPlaceholder = stack.filter((e) => e.tag === "a").every((e) => e.isPlaceholderLink);
const ancestorMarker = stack.map((e) => e.marker).join(" ");
const imgMarker = `${url} ${attrs.class?? ""} ${attrs.id?? ""}`;
if (SOCIAL_RE.test(imgMarker) || PAGE_IMG_EXCLUDE_RE.test(imgMarker)) continue;
if (PAGE_ANCESTOR_EXCLUDE_RE.test(ancestorMarker)) continue;
if (/(img_?nav|nav_?img|menu_?img|img_?menu|mega_?menu)/i.test(url)) continue;
if (!inRootLink && PAGE_ALT_EXCLUDE_RE.test(attrs.alt?? "")) continue;
// A declared display size far beyond any logo slot is a banner/hero.
const attrW = parseInt(attrs.width) || 0;
const attrH = parseInt(attrs.height) || 0;
if (attrW > 600 && attrH > 200) continue;
const altTier = altMatchTier(attrs.alt, names);
const logoHit = /logo|brand/i.test(imgMarker) || /logo|brand/i.test(ancestorMarker) || /ロゴ|logo/i.test(attrs.alt?? "");
if (inFooter && logoHit) footerLogoImgs.push({ url, attrs, order, inAnyLink, linkIsPlaceholder, altTier, logoHit });
// A logo block (class "logo", "site-logo", ...) before the main content,
// unlinked or placeholder-linked: the homepage logo slot. Plural "logos"
// containers are logo walls and do not count.
if (!inFooter && !mainSeen && logoHit && /logo(?![a-z])/i.test(ancestorMarker)) {
topLogoImgs.push({ url, attrs, order, inAnyLink, linkIsPlaceholder, altTier, logoHit });
}
const accepted =
(altTier === 2 && (logoHit || inRootLink || inFooter || !inMain)) ||
(altTier === 1 && (logoHit || inRootLink || inFooter)) ||
(logoHit && inRootLink);
if (!accepted) continue;
seen.add(url);
let score = order;
if (altTier === 2) score -= 1000;
else if (altTier === 1) score -= 300;
if (logoHit) score -= 100;
if (inRootLink) score -= 500;
if (inFooter) score += 200; // footer copies are often white versions
if (/white|_w\.|-w\.|_w[-_]/i.test(url)) score += 50;
pageImgs.push({
kind: "page",
url,
score,
alt: attrs.alt?? "",
altTier,
logoHit,
inRootLink,
via: inFooter ? "footer" : "page",
});
continue;
}
if (text.endsWith("/>")) continue;
if (tag === "main" || tag === "article") mainSeen = true;
const isFooter = tag === "footer" || (/footer|contentinfo/i.test(marker) && !/header/i.test(marker));
const isHeader = tag === "header" || tag === "nav" ||
((tag === "div" || tag === "section") && /(header|gnav|global-?nav)/i.test(marker) && !/footer/i.test(marker));
stack.push({
tag,
marker,
isFooter,
isHeader,
isRootLink: tag === "a" && isRootLink(resolveUrl(attrs.href, baseUrl), baseUrl),
isPlaceholderLink: tag === "a" && !resolveUrl(attrs.href, baseUrl),
});
}
// The single unlinked (or placeholder-linked) logo-marked image in the
// footer, or in a logo block before the main content, is the company's
// own mark; a row of them is a partner/group wall and stays rejected.
for (const [list, via, scoreBonus] of [[footerLogoImgs, "footer-unique", 100], [topLogoImgs, "top-unique", -100]]) {
const urls = new Set(list.map((c) => c.url));
if (urls.size!== 1) continue;
const only = list[0];
if ((!only.inAnyLink || only.linkIsPlaceholder) && !seen.has(only.url)) {
seen.add(only.url);
pageImgs.push({
kind: "page",
url: only.url,
score: only.order + scoreBonus,
alt: only.attrs.alt?? "",
altTier: only.altTier,
logoHit: true,
inRootLink: false,
via,
});
}
}
pageImgs.sort((a, b) => a.score - b.score);
inlineSvgs.sort((a, b) => a.score - b.score);
return { pageImgs, inlineSvgs };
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
} else if (declared >= 48) {
// Declared 48-151px icons: identity is certain (the site declares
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
const headerNoEvidence = [];
const seen = new Set();
for (const region of headerRegions(html)) {
// Track whether an <img> sits inside a link back to the site root.
const tokenRe = /<a\b[^>]*>|<\/a\s*>|<img\b[^>]*>|<source\b[^>]*>|<input\b[^>]*>|<object\b[^>]*>|<embed\b[^>]*>|<(?:div|span|h1|p)\b[^>]*style\s*=\s*(?:"[^"]*"|'[^']*')[^>]*>/gi;
let anchorStack = [];
let order = 0;
let t;
while ((t = tokenRe.exec(region))) {
const text = t[0];
if (/^<a\b/i.test(text)) {
const href = resolveUrl(parseAttrs(text).href, baseUrl);
anchorStack.push(isRootLink(href, baseUrl));
continue;
}
if (/^<\/a/i.test(text)) {
anchorStack.pop();
continue;
}
const attrs = parseAttrs(text);
const cssBg = /background(?:-image)?\s*:[^;]*url\(\s*['"]?([^'")]+)['"]?\s*\)/i.exec(attrs.style ?? "")?.[1];
const url = resolveUrl(
attrs.data || (attrs.type === "image" ? attrs.src : null) || pickSrc(attrs) || cssBg,
baseUrl,
);
const inRootLink = anchorStack.some(Boolean);
order++;
if (!url || seen.has(url)) continue;
seen.add(url);
const host = new URL(url).hostname;
if (SOCIAL_HOSTS.test(host)) continue;
const marker = `${url} ${attrs.class?? ""} ${attrs.id?? ""}`;
if (SOCIAL_RE.test(marker)) continue;
if (/(banner|bnr|btn|button|arrow|search|menu|cart|login|lang|flag|home[-_]?icon|icon[-_]?home|breadcrumb[-_]?home|open[-_]?in[-_]?new|external[-_]?link|jpx|listing[-_]?badge|anniversary)/i.test(marker)) continue;
if (altTier0IrBanner(attrs)) continue;
const altTier = Math.max(altMatchTier(attrs.alt, names), altMatchTier(attrs.title, names), altMatchTier(attrs["aria-label"], names));
const logoHit = /logo|brand/i.test(marker) || /ロゴ|logo/i.test(attrs.alt?? "");
// A CSS background carries no alt text: identity must come from a logo
// marker on the element or the root link around it.
if (cssBg && !attrs.src && !logoHit && !inRootLink) continue;
// Mega-menu / nav thumbnail images live inside <nav> but are not logos.
if (/(img_?nav|nav_?img|menu_?img|img_?menu|mega_?menu)/i.test(url)) continue;
if (altTier === 0 && !logoHit && !inRootLink) {
headerNoEvidence.push({ kind: "header", url, score: 900 + order, alt: attrs.alt ?? "", altTier, logoHit, inRootLink, via: "single-header-img" });
continue;
}
let score = order; // earlier in header is likelier the logo
if (altTier === 2) score -= 1000;
else if (altTier === 1) score -= 300;
if (logoHit) score -= 100;
if (inRootLink) score -= 500;
if (/white|_w\.|-w\.|_w[-_]/i.test(url)) score += 50; // white version: try later
headerImgs.push({ kind: "header", url, score, alt: attrs.alt?? "", altTier, logoHit, inRootLink, via: cssBg && !attrs.src ? "css-bg" : undefined});
}
}
headerImgs.sort((a, b) => a.score - b.score);
// Exactly one image in the whole header, with no other candidate: that
// slot is the logo even when it carries no alt/marker/root link.
if (headerImgs.length === 0 && headerNoEvidence.length === 1) headerImgs.push(headerNoEvidence[0]);

const og = [];
const twitter = [];
for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
const attrs = parseAttrs(m[0]);
const key = (attrs.property?? attrs.name?? "").toLowerCase();
if (key === "og:image" || key === "og:image:secure_url" || key === "og:image:url") {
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
const { pageImgs, inlineSvgs } = extractPageCandidates(
html,
baseUrl,
names,
new Set(headerImgs.map((c) => c.url)),
);
return { icons, smallIcons, headerImgs, pageImgs, inlineSvgs, og, twitter, manifestUrl};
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
// sharp names an AVIF file by its container, "heif".
const avif = meta.format === "heif" && meta.compression === "av1";
if (!avif && !["png", "jpeg", "webp", "gif", "svg", "avif", "tiff"].includes(meta.format)) {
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
// Page and inline-SVG candidates carry the same identity evidence as
// header candidates, so they share the header aspect/size gates; their
// extra strictness is the uniform-border requirement below.
const isLogoKind = kind === "header" || kind === "page" || kind === "inline-svg";
const wideHeaderOk = isLogoKind && (cand.altTier >= 1 || (cand.logoHit && cand.inRootLink));
const maxAspect = isLogoKind ? (cand.altTier >= 2 ? 16 : wideHeaderOk ? 13 : 8) : kind === "og" ? 4 : 8;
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
// A mark cropped to its own edges leaves no transparent border, but the image
// still has a transparent background, which no photograph or banner has.
let clear = 0;
for (let i = 3; i < data.length; i += ch) if (data[i] < 128) clear++;
if (bgShare < 0.9 && clear / (rw * rh) >= 0.25) bg = { type: "transparent", share: clear / (rw * rh) };
else if (bgShare >= 0.9) {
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
// A thin white wordmark can be under 1% opaque; the navy flatten
// makes it visible and the bbox/fill gates below judge the shape.
if (opaque / total < 0.0012) return { ok: false, reason: `invisible-on-white-${nonWhiteRatio.toFixed(4)}` };
if (nonWhiteRatio < 0.01 || strongRatio < 0.002) bgMode = "navy";
} else if (bg?.type === "color" && bg.nearWhite) {
if (nonBgRatio < 0.004 || strongNonBg / total < 0.001) {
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
if (isLogoKind) return (short >= 32 || (short >= 18 && long >= 96)) && markShort >= 10;
return short >= 32 && markShort >= 20;
};
const sizeReason = kind === "icon" ? `icon-too-small-${w}x${h}` : `too-small-${w}x${h}`;

let crop = null;
if (bg) {
// Judge the trimmed mark, not the padded canvas.
// The trimmed mark may be wider than the canvas cap for og (a 5:1
// wordmark centred in a 1.91:1 OGP canvas); header marks keep the
// identity-evidence cap.
const markMaxAspect = isLogoKind ? maxAspect : 8;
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
// Page/inline-SVG marks sit in more ambiguous positions, so a trim that
// is almost all ink (a photograph or full-bleed banner) fails earlier.
if ((kind === "page" || kind === "inline-svg") && nonBgInTrim > 0.85) {
return { ok: false, reason: `${kind}-photo-like-${nonBgInTrim.toFixed(2)}`};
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
// No uniform border: whole-canvas gates, as before. Page and
// inline-SVG candidates are rejected outright here: a genuine mark
// sits on transparent, white, or one brand colour, while photographs
// and full-bleed banners have no uniform border. The header pool,
// whose position is stronger evidence, keeps the whole-canvas gates.
if (kind === "page" || kind === "inline-svg") {
return { ok: false, reason: `${kind}-no-uniform-bg`};
}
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
// White letters that run to the edge of their navy plate merge with the white frame, so the plate gets a margin.
if (evaluation.bgMode === "navy") {
const meta = await sharp(await pipeline.png().toBuffer()).metadata();
const pad = Math.round(Math.min(meta.width, meta.height) * 0.16);
pipeline = sharp(await pipeline.png().toBuffer()).extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } });
}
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
let httpsVariantsQueued = false;
let serverRetried = false;
let variantsQueued = false;
let dnsRetried = false;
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
// The cap stays 15s + 30s: a homepage that has not answered in 45s
// is almost always tarpitting or geo-blocking the runner, not slow,
// so a longer cap would mostly buy shard time. The one exception
// is an http:// official URL (16 of 31 such targets timed out in
// run 1, against 65 of 620 https): port 80 is often simply dead
// after an https migration, so the same host over https is tried.
if (!timeoutRetried && attempt.url === siteUrl) {
timeoutRetried = true;
// The www host is often a different CDN endpoint than the apex that
// tarpits; try it once before the long same-URL retry.
try {
const u = new URL(siteUrl);
const toggled = u.hostname.startsWith("www.") ? u.hostname.slice(4) : `www.${u.hostname}`;
const v = new URL(u.href);
v.protocol = "https:";
v.hostname = toggled;
if (!triedUrls.has(v.href)) attempts.push({ url: v.href, timeoutMs: TIMEOUT_MS });
} catch {}
attempts.push({ url: siteUrl, timeoutMs: TIMEOUT_RETRY_MS });
continue;
}
if (!httpsVariantsQueued && attempt.url === siteUrl && siteUrl.startsWith("http://")) {
httpsVariantsQueued = true;
try {
const u = new URL(siteUrl);
const toggled = u.hostname.startsWith("www.") ? u.hostname.slice(4) : `www.${u.hostname}`;
for (const hostname of [u.hostname, toggled]) {
const v = new URL(u.href);
v.protocol = "https:";
v.hostname = hostname;
if (!triedUrls.has(v.href)) attempts.push({ url: v.href, timeoutMs: TIMEOUT_MS });
}
} catch {}
if (attempts.length > 0) continue;
}
if (attempts.length > 0) continue;
throw new StopCompany(reason);
}
// TLS/DNS/socket failure: try same-host variants. A certificate
// name mismatch points at the www host first; other TLS errors
// (broken chain) point at plain http first.
queueVariants(/ALTNAME/.test(reason));
if (/ENOTFOUND|EAI_AGAIN/.test(reason) && !dnsRetried) {
dnsRetried = true;
attempts.push({ url: siteUrl, timeoutMs: TIMEOUT_MS });
}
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
if (declared < 48) continue;
icons.push({ kind: "icon", url, declared, score: declared, via: "manifest" });
}
icons.sort((a, b) => b.score - a.score);
return { icons: icons.slice(0, 3), result: `icons-${icons.length}` };
}

// Does the fetched homepage name this company? Required for extra-URL
// candidates that are not primary-disclosure sourced (see header).
function homepageNamesCompany(html, finalUrl, candidateUrl, names, primary) {
if (primary) {
try {
if (sameSiteDomain(new URL(finalUrl).hostname, new URL(candidateUrl).hostname)) return true;
} catch {}
}
const strip = (t) => decodeEntities(t.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const title = strip(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "");
const headings = [...html.matchAll(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/gi)].map((m) => strip(m[1]));
for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
const alt = parseAttrs(m[0]).alt;
if (alt) headings.push(alt);
}
for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
const attrs = parseAttrs(m[0]);
const key = (attrs.property ?? attrs.name ?? "").toLowerCase();
if ((key === "og:site_name" || key === "og:title" || key === "description") && attrs.content) headings.push(attrs.content);
}
return companyNameConfirmed(names, { siteTitle: title, siteUrl: finalUrl, url: candidateUrl }, [{ title, headings, paragraphs: [] }]);
}

// Same-host company/IR pages linked from the homepage itself (never a
// guessed path), for homepages that are splash/JS shells whose header
// carries no logo candidate.
function subpageLinks(html, baseUrl) {
const base = new URL(baseUrl);
const stripWww = (h) => h.replace(/^www\./, "");
const out = [];
const seen = new Set();
for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
const attrs = parseAttrs(`<a${m[1]}>`);
const url = resolveUrl(attrs.href, baseUrl);
if (!url || seen.has(url)) continue;
const u = new URL(url);
if (stripWww(u.hostname) !== stripWww(base.hostname)) continue;
if (/\.(pdf|zip|jpe?g|png|gif|svg)$/i.test(u.pathname)) continue;
const text = decodeEntities(m[2].replace(/<[^>]+>/g, " ")).trim();
const pathHit = /\/(about|company|corporate|ir|profile|outline|gaiyo|kaisha|overview)(\/|$|[-_.])/i.test(u.pathname);
const textHit = /会社概要|企業情報|会社情報|企業概要|IR情報|投資家情報/.test(text);
if (!pathHit && !textHit) continue;
seen.add(url);
out.push(url);
if (out.length >= 2) break;
}
return out;
}

async function runQueue(id, queue, tried, seenUrls) {
for (let i = 0; i < queue.length; i++) {
if (seenUrls.has(queue[i].url)) { queue.splice(i, 1); i--; }
else seenUrls.add(queue[i].url);
}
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
if (cand.file) {
img = { buffer: readFileSync(cand.file), contentType: "" };
} else if (cand.kind === "inline-svg") {
img = { buffer: Buffer.from(cand.svg, "utf8"), contentType: "image/svg+xml" };
} else try {
img = await fetchBuffer(cand.url, MAX_IMAGE_BYTES); // 403/429 throws: stop company
} catch (e) {
const reason = e instanceof StopCompany ? e.reason : `error:${e.message}`;
if (isStopStatus(reason)) throw e;
tried.push({ kind: cand.kind, url: cand.url, via: cand.via, result: reason });
continue;
}
if (!img.buffer) {
tried.push({ kind: cand.kind, url: cand.url, via: cand.via, result: `http-${img.status}` });
continue;
}
// Sniff the body, not only the header: SPA fallbacks answer HTML for
// icon paths, and some servers label a real SVG as text/html.
const head = img.buffer.subarray(0, 512).toString("latin1").trimStart().toLowerCase();
const looksHtml = head.startsWith("<!doctype html") || head.startsWith("<html");
const looksSvg = head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"));
if (looksHtml || (/text\/html/i.test(img.contentType) && !looksSvg)) {
tried.push({ kind: cand.kind, url: cand.url, via: cand.via, result: "html-not-image" });
continue;
}
const evaluation = await evaluateImage(img.buffer, cand.gate ?? cand.kind, cand);
if (!evaluation.ok) {
tried.push({ kind: cand.kind, url: cand.url, via: cand.via, result: evaluation.reason });
continue;
}
if (cand.backdrop === "navy") evaluation.bgMode = "navy";
const out = await writeLogo(id, img.buffer, evaluation);
return {
id,
status: "ok",
kind: cand.kind,
via: cand.via,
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
return null;
}

function candidateQueue(html, baseUrl, names, { conventional = true } = {}) {
const { icons, smallIcons, headerImgs, pageImgs, inlineSvgs, og, twitter, manifestUrl } = extractCandidates(html, baseUrl, names);
return [
...icons.slice(0, 5),
...(manifestUrl ? [{ kind: "manifest", url: manifestUrl }] : []),
...headerImgs.slice(0, 6),
...inlineSvgs.slice(0, 2),
...smallIcons.slice(0, 4),
...pageImgs.slice(0, 4),
...og.slice(0, 2),
...twitter.slice(0, 1),
...(conventional ? [
{ kind: "icon", url: new URL("/apple-touch-icon.png", baseUrl).href, declared: 180, conventional: true },
{ kind: "icon", url: new URL("/apple-touch-icon-precomposed.png", baseUrl).href, declared: 180, conventional: true },
] : []),
];
}

function stylesheetLinks(html, baseUrl) {
const base = new URL(baseUrl);
const stripWww = (h) => h.replace(/^www\./, "");
const out = [];
for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
const attrs = parseAttrs(m[0]);
if (!/(^|\s)stylesheet(\s|$)/i.test(attrs.rel ?? "")) continue;
const url = resolveUrl(attrs.href, baseUrl);
if (!url) continue;
if (stripWww(new URL(url).hostname) !== stripWww(base.hostname)) continue;
out.push(url);
if (out.length >= 2) break;
}
return out;
}

function cssLogoCandidates(cssText, cssUrl) {
const out = [];
const seen = new Set();
for (const m of cssText.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
const selector = m[1].slice(-200);
if (!/(logo|brand|site[-_]?title|header)/i.test(selector)) continue;
if (/(partner|sponsor|banner|slider|hero)/i.test(selector)) continue;
const bg = /background(?:-image)?\s*:[^;]*url\(\s*['"]?([^'")]+)['"]?\s*\)/i.exec(m[2])?.[1];
if (!bg || /sprite/i.test(bg)) continue;
const url = resolveUrl(bg, cssUrl);
if (!url || seen.has(url)) continue;
if (PAGE_IMG_EXCLUDE_RE.test(url)) continue;
seen.add(url);
out.push({ kind: "header", url, via: "css-file", altTier: 0, logoHit: true, inRootLink: false });
if (out.length >= 3) break;
}
return out;
}

// One official address: homepage, name check when required, candidates,
// then linked company/IR subpages. Returns an ok result or
// { failReason, homepageFetched, hadCandidate }.
async function trySite(id, siteUrl, names, tried, { nameCheck = false, primary = false } = {}) {
let page;
try {
page = await fetchHomepage(siteUrl);
} catch (e) {
const reason = e instanceof StopCompany ? e.reason : `error:${e.message}`;
if (isStopStatus(reason)) throw e;
return { failReason: reason, homepageFetched: false, hadCandidate: false };
}
const html = decodeHtml(page.buffer, page.contentType);
const baseUrl = page.finalUrl;
if (nameCheck && !homepageNamesCompany(html, baseUrl, siteUrl, names, primary)) {
tried.push({ kind: "homepage", url: baseUrl, result: "company-name-not-confirmed" });
return { failReason: "company-name-not-confirmed", homepageFetched: true, hadCandidate: false };
}
const seenUrls = new Set();
const queue = candidateQueue(html, baseUrl, names);
const hadCandidate = queue.some((c) => !c.conventional);
const ok = await runQueue(id, queue, tried, seenUrls);
if (ok) return ok;
// Logo as a CSS background in an external stylesheet: only rules whose
// selector names a logo/brand/header slot count (identity evidence),
// same-host stylesheet only, same image gates.
for (const cssUrl of stylesheetLinks(html, baseUrl)) {
let css;
try {
css = await fetchBuffer(cssUrl, 512 * 1024, true);
} catch (e) {
const reason = e instanceof StopCompany ? e.reason : `error:${e.message}`;
if (isStopStatus(reason)) throw e;
tried.push({ kind: "css", url: cssUrl, result: reason });
continue;
}
if (!css.buffer) continue;
const cssText = decodeHtml(css.buffer, css.contentType);
const cssQueue = cssLogoCandidates(cssText, css.finalUrl);
if (cssQueue.length === 0) continue;
const cssOk = await runQueue(id, cssQueue, tried, seenUrls);
if (cssOk) return cssOk;
}
// Splash/JS homepage: re-scan linked company/IR pages on the same host.
for (const subUrl of subpageLinks(html, baseUrl)) {
let sub;
try {
sub = await fetchBuffer(subUrl, MAX_HTML_BYTES, true);
} catch (e) {
const reason = e instanceof StopCompany ? e.reason : `error:${e.message}`;
if (isStopStatus(reason)) throw e;
tried.push({ kind: "subpage", url: subUrl, result: reason });
continue;
}
if (!sub.buffer) {
tried.push({ kind: "subpage", url: subUrl, result: `http-${sub.status}` });
continue;
}
const subHtml = decodeHtml(sub.buffer, sub.contentType);
const subQueue = candidateQueue(subHtml, sub.finalUrl, names, { conventional: false })
.map((c) => ({ ...c, via: c.via ?? "subpage" }));
const subOk = await runQueue(id, subQueue, tried, seenUrls);
if (subOk) return subOk;
}
return { failReason: hadCandidate ? "candidates-rejected" : "no-candidate-on-homepage", homepageFetched: true, hadCandidate };
}

async function processCompany(id) {
const site = websites[id];
const names = companyNames(id);
const tried = [];
if (!site && !PICKS) return { id, status: "fail", reason: "no-official-address", tried };
if (PICKS) {
const ok = await runQueue(id, PICKS[id].map((pick) => ({ ...pick, altTier: 2, logoHit: true, inRootLink: true, via: "picked-by-eye" })), tried, new Set());
return ok ?? { id, status: "fail", reason: "pick-rejected", tried };
}
const first = await trySite(id, site.url, names, tried, { nameCheck: site.nameCheck, primary: site.primary });
if (first.status === "ok") return first;
// Alternate official address from the extra-website candidates: only
// when the registered homepage failed or carried no logo candidate.
if (site.altUrl && (!first.homepageFetched || !first.hadCandidate || first.failReason === "candidates-rejected")) {
const alt = await trySite(id, site.altUrl, names, tried, { nameCheck: site.altNameCheck, primary: site.altPrimary });
if (alt.status === "ok") return { ...alt, via: alt.via ?? "alt-site" };
return { id, status: "fail", reason: alt.failReason, tried };
}
// Homepage tarpitted but the host is the registered official address:
// one conventional-icon request (often CDN-served) before giving up.
// Skipped when the address still needs company-name confirmation.
if (first.failReason === "timeout" && !site.nameCheck) {
const seenUrls = new Set();
const ok = await runQueue(id, [
{ kind: "icon", url: new URL("/apple-touch-icon.png", site.url).href, declared: 180, conventional: true, via: "timeout-icon-rescue" },
], tried, seenUrls);
if (ok) return ok;
}
return { id, status: "fail", reason: first.failReason, tried };
}

// ---------- main ----------
const ids = PICKS? Object.keys(PICKS).filter((id) => releasedIds.has(id)): selectIds();
// Waiting = released, without a logo, and not in the register of companies whose logo cannot be had (and why).
const waiting = SKIP_REGISTERED && !TARGETS? new Set(queue().waiting): null;
let todo = ids.filter((id) => {
if (FORCE) return true;
if (PICKS) return !logosData.logos[id];
if (waiting) return waiting.has(id);
if (SKIP_REGISTERED) return !logosData.logos[id];
return!(logosData.logos[id] && existsSync(join(ROOT, "public/companies", id, "logo.webp")));
});
// Waiting without any recorded address: nothing to visit, said in the record rather than left out in silence.
if (waiting &&!ONLY) todo.push(...[...waiting].filter((id) =>!websites[id]));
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
// Emit the todo list as a targets file for the company-logos workflow
// branch (feature/company-logo), whose checkout cannot yet follow the
// dispatched ref. No network access.
const EMIT_TARGETS = opt("emit-targets");
if (EMIT_TARGETS) {
const targets = todo.filter((id) => websites[id]).map((id) => ({
id,
url: websites[id].url,
altUrl: websites[id].altUrl,
nameCheck: websites[id].nameCheck,
primary: websites[id].primary,
altNameCheck: websites[id].altNameCheck,
altPrimary: websites[id].altPrimary,
names: companyNames(id),
}));
writeFileSync(EMIT_TARGETS, JSON.stringify({ generatedAt: TODAY, targets }, null, 1) + "\n");
console.log(`emit-targets ${targets.length} -> ${EMIT_TARGETS}`);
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
// Registry schema enum is icon/header/og only; the precise kind
// (page / inline-svg) stays in the fetch record.
kind: result.kind === "page" || result.kind === "inline-svg" ? "header" : result.kind,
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
