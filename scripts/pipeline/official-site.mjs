/**
 * 公式サイト由来の情報 (JCE-227): the brand/service catalog (stage 2) and the company-announcement
 * headlines (stage 3) for the company page, collected from each company's own website only —
 * the address registered in src/data/websites.json from its securities report.
 *
 * Stage 2 (brand catalog): sitemap.xml (robots.txt Sitemap lines first, index sitemaps followed)
 * → URLs under a business path (/business/ /service/ /products/ /brand/ and plurals) → each page's
 * og:title / og:description, stored verbatim as 公式サイト記載. og:image is never fetched or shown.
 *
 * Stage 4 (business detail, JCE-274): the business/service/product pages themselves — index
 * page linked from the top page, business-path URLs from the sitemap (scored: section and
 * segment pages before deep product/store items, diversified by parent directory), child
 * links, and common-path probes only while fewer than three usable pages are in hand. A
 * script-rendered page may still quote its own embedded JSON (__NEXT_DATA__ / JSON-LD)
 * under the same gates, and a business-introduction PDF linked from the site is the last
 * resort (at most two, same gates). Headings and body paragraphs are quoted verbatim (never summarised), capped
 * at 6 pages, 6 headings and 4 paragraphs per page, ~420 characters per paragraph (cut with
 * an explicit …), ~6,000 characters per company, duplicates removed within the company.
 * Shown on a noindex /companies/<id>/business/ page, apart from the filing-verified sections.
 *
 * Stage 3 (announcements): the site's own RSS/Atom feed when the top page advertises one, otherwise
 * date-adjacent headline links extracted from its IR/news page. Headline + date + link only — the
 * article body is never fetched, stored or shown. PR TIMES / @Press / TDnet are not used.
 *
 * Both layers are the company's own unverified statements and are kept apart from the filing-verified
 * sections in the UI. A company that yields too little is simply absent from the data file and its
 * page draws no section. Existing company data is never touched.
 *
 * Politeness: robots.txt is honoured (Disallow for * and for KigyoHyakkaBot), requests to one host
 * are serial with a pause between them, few companies run at once, every response is size-capped,
 * and a 403/429 stops that company at once (recorded as blocked even mid-crawl, so the no-retry
 * list sees it). One company also has a time/request budget (--company-timeout-ms /
 * --company-request-limit): a slow host yields what it has and the shard moves on, instead of
 * one company holding a worker for tens of minutes (run 52119643633 shard 0, 2026-12-27).
 * An invalid URL found on a page or in robots.txt is skipped, never fatal to the company. Per-company results are cached (OFFICIAL_SITE_CACHE_DIR,
 * default .cache/official-site/ under the working directory) so a re-run resumes instead of
 * re-crawling; --force re-crawls the selected companies. A refresh that ends blocked or
 * top-unreachable never overwrites a cache entry that already holds displayable data, so a
 * transient failure cannot erase a company from the site.
 *
 * Regeneration is guarded like the disclosure timeline (JCE-226): an unchanged companies map is
 * not rewritten (generatedAt does not churn), and a result whose company or item count falls
 * below 90% of the committed data — or a cache covering under 90% of websites.json — is refused
 * and nothing is written. The weekly wrapper is scripts/pipeline/official-site-weekly.mjs.
 *
 * Usage: node scripts/pipeline/official-site.mjs [--only brand|announcements|business-detail|both]
 * [--ids id,id] [--limit N] [--concurrency 6] [--force] [--dry-run] [--force-write]
 * [--company-timeout-ms 90000] [--company-request-limit 96]
 * Acquisition mode (GitHub Actions): --missing-business-detail --cache-only
 * [--extra-websites file] [--exclude-file file] [--shard i/n] selects companies
 * with no business-detail entry yet (blocked 403/429 companies excluded via the
 * exclude file), crawls only those, and writes per-company cache files without
 * touching src/data; --add-missing then adds them to src/data (additions only, JCE-352).
 * --partial regenerates from a cache that holds only some companies; the others keep their committed entry (JCE-448).
 * --force-write bypasses the shrink guard for an intentional rebuild; automation never uses it.
 * --dry-run crawls nothing and writes nothing: it regenerates from the cache in memory and
 * prints the same one-line JSON summary, so a caller can verify "no diff" before a real run.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { gunzipSync, inflateSync, inflateRawSync } from "node:zlib";
import { spawn } from "node:child_process";

export const USER_AGENT =
  "Mozilla/5.0 (compatible; KigyoHyakkaBot/1.0; +https://kigyo-hyakka.com/)";
const CACHE_DIR =
  process.env.OFFICIAL_SITE_CACHE_DIR ??
  join(process.cwd(), ".cache", "official-site");
const REQUEST_PAUSE_MS = 200;
const TIMEOUT_MS = 20000;
/** Per-company budget defaults: a failing company tries ~60-90 requests, so
 * 90 s / 96 requests caps the tail (slow 404s, hanging hosts) without
 * cutting a normal crawl, which finishes in a handful of requests. */
export const COMPANY_TIME_BUDGET_MS = 90_000;
export const COMPANY_REQUEST_LIMIT = 96;

/** new URL that returns null instead of throwing: URLs harvested from a
 * page, a sitemap or robots.txt are untrusted input — one malformed
 * Sitemap: line must not kill the whole company (birdman, 2026-12-27). */
export function safeUrl(raw, base) {
  try {
    const url = base ? new URL(raw, base) : new URL(raw);
    return url.protocol === "http:" || url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/** Path segments that mark a page as part of the company's business / service / product / brand line-up. */
export const CATALOG_SEGMENTS = new Map([
  ["brand", "brand"],
  ["brands", "brand"],
  ["products", "products"],
  ["product", "products"],
  ["service", "service"],
  ["services", "service"],
  ["business", "business"],
  ["businesses", "business"],
  ["solution", "service"],
  ["solutions", "service"],
  ["jigyo", "business"],
  ["seihin", "products"],
  ["shohin", "products"],
  ["biz", "business"],
  ["segment", "business"],
  ["segments", "business"],
  ["division", "business"],
  ["divisions", "business"],
  ["field", "business"],
  ["fields", "business"],
  ["domain", "business"],
  ["domains", "business"],
  ["lineup", "products"],
  ["operations", "business"],
  ["activities", "business"],
  ["what-we-do", "business"],
  ["our-business", "business"],
  ["business-unit", "business"],
  ["business-units", "business"],
  ["group-business", "business"],
  ["jigyou", "business"],
  ["gyomu", "business"],
  ["torikumi", "business"],
  ["industries", "business"],
  ["industry", "business"],
  ["markets", "business"],
  ["works", "business"],
  ["projects", "business"],
  ["strengths", "business"],
  ["technology", "business"],
  ["technologies", "business"],
  ["menu", "products"],
  ["hinmoku", "products"],
]);

/** Segments that disqualify a catalog URL: news/IR/recruiting/company pages are not the line-up. */
const CATALOG_EXCLUDE = new Set([
  "news",
  "ir",
  "recruit",
  "recruiting",
  "career",
  "careers",
  "company",
  "about",
  "contact",
  "faq",
  "download",
  "downloads",
  "archive",
  "archives",
  "category",
  "tag",
  "tags",
  "page",
  "cm",
  "event",
  "events",
  "seminar",
  "exhibition",
  "chinese",
  "korean",
  "movie",
  "video",
  "videos",
  "gallery",
  "support",
  "sustainability",
  "csr",
  "esg",
  "en",
  "english",
  "cn",
  "zh",
  "ko",
  "global",
  "sitemap",
  "privacy",
  "terms",
  "login",
]);

/** Titles that name a section, not a brand or service; a card with only this says nothing. */
const GENERIC_TITLES = new Set([
  "事業紹介",
  "事業内容",
  "事業案内",
  "サービス",
  "サービス紹介",
  "サービス一覧",
  "製品情報",
  "製品紹介",
  "製品一覧",
  "商品情報",
  "商品紹介",
  "商品一覧",
  "ブランド",
  "ブランド紹介",
  "ブランド一覧",
  "事業・サービス",
  "事業とサービス",
  "プロダクト",
  "ラインアップ",
  "ラインナップ",
  "business",
  "service",
  "services",
  "products",
  "product",
  "brand",
  "brands",
  "製品・サービス",
  "事業・製品",
  "対象市場",
  "情報公開",
  "企業情報",
  "経営情報",
  "会社情報",
  "redirecting...",
  "redirecting",
  "home",
  "トップページ",
]);

/** Link texts that are navigation or category labels, never a headline (the 2026-12-06 IR measurement). */
export const GENERIC_LABELS = new Set([
  "詳細はこちら",
  "詳しくはこちら",
  "詳細を見る",
  "もっと見る",
  "一覧を見る",
  "一覧へ",
  "戻る",
  "ニュースリリース",
  "プレスリリース",
  "お知らせ",
  "ニュース",
  "IRニュース",
  "IR情報",
  "サービスのお知らせ",
  "イベント・セミナー",
  "イベントセミナー",
  "セミナー",
  "イベント",
  "IRライブラリ",
  "決算短信",
  "有価証券報告書",
  "適時開示",
  "開示情報",
  "その他",
  "すべて",
  "新着情報",
  "トピックス",
  "メディア掲載",
  "キャンペーン",
  "採用情報",
  "IRカレンダー",
  "news",
  "press release",
  "press releases",
  "information",
  "topics",
  "ir news",
  "read more",
]);

const ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  copy: "©",
  reg: "®",
  trade: "™",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  laquo: "«",
  raquo: "»",
  ldquo: "“",
  rdquo: "”",
  lsquo: "‘",
  rsquo: "’",
  emsp: " ",
  ensp: " ",
  thinsp: " ",
  zwnj: "",
  middot: "·",
  bull: "•",
  times: "×",
  minus: "−",
  deg: "°",
  micro: "µ",
  mu: "μ",
  alpha: "α",
  beta: "β",
  Phi: "Φ",
  Eacute: "É",
  eacute: "é",
  yen: "¥",
  rarr: "→",
  larr: "←",
};

export function decodeEntities(text) {
  return String(text ?? "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => {
      const code = parseInt(h, 16);
      return code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/&#(\d+);/g, (_, d) =>
      Number(d) <= 0x10ffff ? String.fromCodePoint(Number(d)) : "",
    )
    .replace(/&([a-zA-Z]+);/g, (m, name) => ENTITIES[name] ?? m);
}

export function cleanText(html) {
  return decodeEntities(String(html ?? "").replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

/** robots.txt → { disallow: string[] (path prefixes for * / KigyoHyakkaBot), sitemaps: string[]}. Pure. */
export function parseRobots(text) {
  const disallow = [];
  const allow = [];
  const sitemaps = [];
  let applies = false;
  let inGroup = false;
  for (const rawLine of String(text ?? "").split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) { inGroup = false; continue; }
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (field === "user-agent") {
      const ua = value.toLowerCase().replace(/[\s_-]/g, "");
      const mine = ua === "*" || ua.startsWith("kigyohyakka");
      // Consecutive User-agent lines form one group: rules apply if any
      // agent in the group is us or * (JCE-437).
      applies = inGroup ? applies || mine : mine;
      inGroup = true;
    } else if (field === "disallow" && applies && value) {
      disallow.push(value);
    } else if (field === "allow" && applies && value) {
      allow.push(value);
    } else if (field === "sitemap" && value) {
      sitemaps.push(value);
    }
  }
  return { disallow, allow, sitemaps };
}

/**
 * robots.txt path matching with * wildcards and $ end anchors. A rule like /*.exe$ must block
 * only .exe paths — truncating at the * would leave "/" and block the whole site (the bug that
 * marked most companies top-unreachable in the first full crawl, found 2026-12-07 via aiphone).
 * Allow wins over Disallow when its pattern is at least as long (the usual longest-match rule).
 */
export function robotsAllows(disallow, pathname, allow = []) {
  const matches = (pattern) => {
    if (!pattern) return false;
    const anchored = pattern.endsWith("$");
    const body = anchored ? pattern.slice(0, -1) : pattern;
    const regex = new RegExp(
      "^" +
        body
          .split("*")
          .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
          .join(".*") +
        (anchored ? "$" : ""),
    );
    return regex.test(pathname);
  };
  const longest = (patterns) =>
    patterns.filter(matches).reduce((max, p) => Math.max(max, p.length), -1);
  const disallowed = longest(disallow);
  if (disallowed < 0) return true;
  return longest(allow) >= disallowed;
}

/** <loc> URLs of a sitemap (or sitemap index). Pure. */
export function sitemapLocs(xml) {
  const locs = [];
  for (const match of String(xml ?? "").matchAll(
    /<loc>\s*([^<\s]+)\s*<\/loc>/gi,
  )) {
    locs.push(decodeEntities(match[1].trim()));
  }
  return locs;
}

export function isSitemapIndex(xml) {
  return /<sitemapindex[\s>]/i.test(String(xml ?? ""));
}

function sameHost(a, b) {
  const strip = (h) => h.replace(/^www\./, "");
  return strip(a) === strip(b);
}

/** Same registrable domain (ir.example.co.jp ~ www.example.co.jp), so a
 * registered IR/corp subdomain can still reach the main site's business
 * pages. Cross-host pages still pass the company-name check on add. */
export function sameSiteDomain(a, b) {
  const registrable = (h) => {
    const parts = h.replace(/^www\./, "").toLowerCase().split(".");
    const jpSecond = ["co", "or", "ne", "ac", "go", "ad", "ed", "gr", "lg"];
    if (parts.length >= 3 && parts.at(-1) === "jp" && jpSecond.includes(parts.at(-2)))
      return parts.slice(-3).join(".");
    return parts.slice(-2).join(".");
  };
  return registrable(a) === registrable(b);
}

/**
 * Catalog candidates from sitemap URLs: same host, under a business segment with at least one
 * segment below it (an item page, not the section index), no query, no file extension, no
 * excluded segment. Ranked shallow-first, round-robin across kinds so one deep tree cannot
 * crowd out the rest. Pure.
 */
export function catalogCandidates(urls, siteUrl, limit = 14) {
  const site = new URL(siteUrl);
  const byKind = new Map();
  const seen = new Set();
  for (const raw of urls) {
    let url;
    try {
      url = new URL(raw);
    } catch {
      continue;
    }
    if (!sameHost(url.hostname, site.hostname)) continue;
    if (url.search) continue;
    if (
      /\.[a-z0-9]{2,5}$/i.test(url.pathname) &&
      !/\.html?$/i.test(url.pathname)
    )
      continue;
    const segments = url.pathname
      .split("/")
      .filter(Boolean)
      .map((s) => {
        try {
          return decodeURIComponent(s).toLowerCase();
        } catch {
          return s.toLowerCase();
        }
      });
    if (segments.length < 2 || segments.length > 6) continue;
    if (segments.some((s) => CATALOG_EXCLUDE.has(s) || /^(en|cn|zh|ko|tw|th|vi|id)([-_][a-z]{2})?$/.test(s))) continue;
    const kindIndex = segments.findIndex((s) => CATALOG_SEGMENTS.has(s));
    if (kindIndex < 0 || kindIndex === segments.length - 1) continue;
    if (/^\d+$/.test(segments[segments.length - 1])) continue;
    const key = url.origin + url.pathname.replace(/\/$/, "");
    if (seen.has(key)) continue;
    seen.add(key);
    const kind = CATALOG_SEGMENTS.get(segments[kindIndex]);
    const list = byKind.get(kind) ?? [];
    list.push({ url: url.href, kind, depth: segments.length });
    byKind.set(kind, list);
  }
  for (const list of byKind.values()) {
    list.sort(
      (a, b) =>
        a.depth - b.depth ||
        a.url.length - b.url.length ||
        a.url.localeCompare(b.url),
    );
  }
  const kinds = ["brand", "products", "service", "business"].filter((k) =>
    byKind.has(k),
  );
  const ranked = [];
  for (let round = 0; ranked.length < limit; round += 1) {
    let added = false;
    for (const kind of kinds) {
      const item = byKind.get(kind)[round];
      if (item && ranked.length < limit) {
        ranked.push(item);
        added = true;
      }
    }
    if (!added) break;
  }
  return ranked;
}

function metaContent(html, property) {
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:property|name)=["']${property}["'][^>]*content=["']([^"']*)["']`,
      "i",
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${property}["']`,
      "i",
    ),
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match) return cleanText(match[1]);
  }
  return null;
}

export function trimTitleBreadcrumb(title, siteName) {
  const segments = title.split(/\s*[|｜]\s*/).filter(Boolean);
  if (segments.length < 2) return title;
  const isTail = (segment) =>
    GENERIC_TITLES.has(segment) ||
    GENERIC_TITLES.has(segment.toLowerCase()) ||
    /株式会社|ホールディングス|グループ$/.test(segment) ||
    (siteName !== null && segment === siteName);
  const kept = segments.filter((segment) => !isTail(segment));
  return kept.length > 0 ? kept[0] : segments[0];
}

/** og:title / og:description of a page (title tag / meta description as fallback). Pure. */
export function parseOgp(html) {
  const head = String(html ?? "").slice(0, 400000);
  let title = metaContent(head, "og:title");
  if (!title) {
    const match = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    title = match ? cleanText(match[1]) : null;
  }
  const description =
    metaContent(head, "og:description") ??
    metaContent(head, "description") ??
    metaContent(head, "twitter:description");
  const siteName = metaContent(head, "og:site_name");
  if (title) title = trimTitleBreadcrumb(title, siteName);
  return { title: title || null, description: description || null };
}

const UNUSABLE_TITLE = /削除禁止|削除移動禁止|よくあるご質問|会社概要|役員紹介|行動規範|产品|事业|介绍|一覧$|受賞$|導入事例$|カタログ$/;

export function isUsableCatalogTitle(title) {
  if (!title || title.length < 2 || title.length > 120) return false;
  if (GENERIC_TITLES.has(title.toLowerCase()) || GENERIC_TITLES.has(title))
    return false;
  if (/404|ページが見つかりません|not found/i.test(title)) return false;
  if (UNUSABLE_TITLE.test(title)) return false;
  return true;
}

/** Feed autodiscovery links from a top page, best first (IR/news feeds before site-wide, comments last). Pure. */
export function feedLinks(html, baseUrl) {
  const feeds = [];
  for (const match of String(html ?? "").matchAll(/<link[^>]+>/gi)) {
    const tag = match[0];
    if (!/rel=["'][^"']*alternate/i.test(tag)) continue;
    if (!/type=["']application\/(rss|atom)\+xml/i.test(tag)) continue;
    const href = tag.match(/href=["']([^"']+)["']/i)?.[1];
    if (!href) continue;
    try {
      feeds.push(new URL(decodeEntities(href), baseUrl).href);
    } catch {
      /* not a URL */
    }
  }
  const score = (url) => {
    let s = 0;
    if (/comment/i.test(url)) s -= 10;
    if (/\/(ir|news|release|press)/i.test(url)) s += 5;
    return s;
  };
  return [...new Set(feeds)].sort((a, b) => score(b) - score(a));
}

function parseDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

/** RSS / Atom / RDF items → { title, url, date} verbatim, newest first. Pure. */
export function parseFeed(xml, baseUrl) {
  const items = [];
  const blocks =
    String(xml ?? "").match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) ?? [];
  for (const block of blocks) {
    const title = cleanText(
      block.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "",
    );
    let link = cleanText(
      block.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] ?? "",
    );
    if (!link) {
      link = block.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1] ?? "";
    }
    const date = parseDate(
      cleanText(
        block.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] ??
          block.match(/<dc:date[^>]*>([\s\S]*?)<\/dc:date>/i)?.[1] ??
          block.match(/<published[^>]*>([\s\S]*?)<\/published>/i)?.[1] ??
          block.match(/<updated[^>]*>([\s\S]*?)<\/updated>/i)?.[1] ??
          "",
      ),
    );
    if (!title || !link || !date) continue;
    try {
      items.push({
        title,
        url: new URL(decodeEntities(link), baseUrl).href,
        date,
      });
    } catch {
      /* not a URL */
    }
  }
  return items.sort((a, b) => b.date.localeCompare(a.date));
}

const DATE_PATTERN =
  /(20\d{2})\s*[年/.\-]\s*(\d{1,2})\s*[月/.\-]\s*(\d{1,2})\s*日?|(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2}),?\s+(20\d{2})/gi;

function datesIn(text) {
  const dates = [];
  for (const match of String(text).matchAll(DATE_PATTERN)) {
    let y, m, d;
    if (match[1]) {
      [y, m, d] = [match[1], match[2], match[3]];
    } else {
      const months = {
        jan: 1,
        feb: 2,
        mar: 3,
        apr: 4,
        may: 5,
        jun: 6,
        jul: 7,
        aug: 8,
        sep: 9,
        oct: 10,
        nov: 11,
        dec: 12,
      };
      y = match[6];
      m = months[match[4].slice(0, 3).toLowerCase()];
      d = match[5];
    }
    const mm = String(m).padStart(2, "0");
    const dd = String(d).padStart(2, "0");
    if (
      Number(mm) >= 1 &&
      Number(mm) <= 12 &&
      Number(dd) >= 1 &&
      Number(dd) <= 31
    ) {
      dates.push(`${y}-${mm}-${dd}`);
    }
  }
  return dates;
}

const HEADLINE_CATEGORIES = [
  "ニュースリリース",
  "プレスリリース",
  "お知らせ",
  "新規オープン",
  "IR情報",
  "IRニュース",
  "決算関連",
  "適時開示",
  "開示情報",
  "新着情報",
  "トピックス",
  "メディア掲載",
  "キャンペーン",
  "企業・サステナビリティ",
  "製品・サービス",
  "サービスのお知らせ",
  "イベント・セミナー",
  "NEWS",
  "IR",
  "MEDIA",
  "SEMINAR",
  "INFORMATION",
  "TOPICS",
  "PRESS RELEASE",
];

export function cleanHeadline(title) {
  let cleaned = title.trim();
  for (let round = 0; round < 3; round += 1) {
    const before = cleaned;
    cleaned = cleaned
      .replace(
        /^(20\d{2})\s*[年/.\-]\s*\d{1,2}\s*[月/.\-]\s*\d{1,2}\s*日?\s*/u,
        "",
      )
      .replace(/^[\])）]{1,12}[】\])）]\s*/u, "");
    for (const category of HEADLINE_CATEGORIES) {
      if (
        cleaned.startsWith(category) &&
        cleaned.length > category.length + 6
      ) {
        const rest = cleaned
          .slice(category.length)
          .replace(/^[\s:：|｜\-–—]+/u, "");
        if (rest.length >= 8) cleaned = rest;
        break;
      }
    }
    cleaned = cleaned.replace(
      /^(.{0,16}?)(20\d{2})\s*[年/.\-]\s*\d{1,2}\s*[月/.\-]\s*\d{1,2}\s*日?\s+/u,
      "$1",
    );
    if (cleaned === before) break;
  }
  return cleaned.replace(/\s*(記事を読む|続きを読む|詳細を見る|もっと見る)\s*$/u, "").trim();
}

function anchorsIn(html, baseUrl) {
  const anchors = [];
  for (const match of String(html).matchAll(
    /<a\s[^>]*href=(?:["']([^"']+)["']|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi,
  )) {
    const tag = match[0].slice(0, match[0].indexOf(">") + 1);
    const labelled =
      tag.match(/aria-label=["']([^"']+)["']/i)?.[1] ??
      tag.match(/title=["']([^"']+)["']/i)?.[1] ??
      match[3].match(/alt=["']([^"']+)["']/i)?.[1] ??
      "";
    const text = cleanText(match[3]) || cleanText(labelled);
    if (!text) continue;
    try {
      anchors.push({
        url: new URL(decodeEntities(match[1] ?? match[2]), baseUrl).href,
        text,
      });
    } catch {
      /* not a URL */
    }
  }
  return anchors;
}

/**
 * Date-adjacent headline links from an IR/news list page. A block (li / tr / article / dt+dd pair)
 * must hold exactly one distinct date; the headline is its longest non-generic link text. Links
 * that repeat under different dates are category labels and are dropped, as are generic labels.
 * Pure.
 */
export function extractIrItems(html, baseUrl) {
  const body = String(html ?? "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ");
  const chunks = [];
  for (const match of body.matchAll(
    /<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/gi,
  )) {
    chunks.push(match[1] + " " + match[2]);
  }
  for (const match of body.matchAll(/<(li|tr|article)[\s>][\s\S]*?<\/\1>/gi)) {
    chunks.push(match[0]);
  }
  const base = new URL(baseUrl);
  const found = [];
  for (const chunk of chunks) {
    const dates = [...new Set(datesIn(cleanText(chunk)))];
    if (dates.length !== 1) continue;
    const candidates = anchorsIn(chunk, baseUrl).filter((a) => {
      if (!sameHost(new URL(a.url).hostname, base.hostname)) return false;
      if (a.url.includes("#") && new URL(a.url).pathname === base.pathname)
        return false;
      const title = cleanHeadline(a.text);
      return (
        title.length >= 6 &&
        !GENERIC_LABELS.has(title) &&
        !GENERIC_LABELS.has(title.toLowerCase())
      );
    });
    if (candidates.length === 0) continue;
    candidates.sort(
      (a, b) => cleanHeadline(b.text).length - cleanHeadline(a.text).length,
    );
    found.push({
      title: cleanHeadline(candidates[0].text),
      url: candidates[0].url,
      date: dates[0],
    });
  }
  const datesByUrl = new Map();
  for (const item of found) {
    const set = datesByUrl.get(item.url) ?? new Set();
    set.add(item.date);
    datesByUrl.set(item.url, set);
  }
  const seen = new Set();
  return found
    .filter((item) => datesByUrl.get(item.url).size === 1)
    .filter((item) => {
      const key = item.url + "|" + item.date;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function irCandidates(html, baseUrl) {
  const base = new URL(baseUrl);
  const scored = new Map();
  for (const anchor of anchorsIn(html, baseUrl)) {
    const url = new URL(anchor.url);
    if (!sameHost(url.hostname, base.hostname)) continue;
    if (url.pathname === base.pathname || url.pathname === "/") continue;
    let score = 0;
    if (/\/(ir|investor)/i.test(url.pathname)) score += 4;
    if (
      /\/(news|release|press|topics|information|info|oshirase)/i.test(
        url.pathname,
      )
    )
      score += 3;
    if (
      /IR情報|IRニュース|ニュースリリース|プレスリリース|お知らせ|新着情報/.test(
        anchor.text,
      )
    )
      score += 4;
    if (/ニュース|トピックス/.test(anchor.text)) score += 2;
    if (/\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(url.pathname)) score -= 6;
    if (url.pathname.split("/").filter(Boolean).length > 3) score -= 2;
    if (score <= 0) continue;
    const key = url.origin + url.pathname;
    if (!scored.has(key) || scored.get(key) < score) scored.set(key, score);
  }
  return [...scored.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([url]) => url);
}

export function selectAnnouncements(
  items,
  { today, max = 8, min = 3, freshDays = 400, windowDays = 730 },
) {
  const dayMs = 86400000;
  const todayMs = Date.parse(today + "T00:00:00Z");
  const kept = items
    .filter((item) => {
      const t = Date.parse(item.date + "T00:00:00Z");
      return (
        !Number.isNaN(t) &&
        t <= todayMs + dayMs &&
        todayMs - t <= windowDays * dayMs
      );
    })
    .filter((item) => item.title.length >= 6 && item.title.length <= 200)
    .filter(
      (item) =>
        !GENERIC_LABELS.has(item.title) &&
        !GENERIC_LABELS.has(item.title.toLowerCase()),
    )
    .filter(
      (item, index, all) =>
        all.findIndex((o) => o.title === item.title && o.date === item.date) ===
        index,
    )
    .slice(0, max);
  if (kept.length < min) return [];
  const newest = Date.parse(kept[0].date + "T00:00:00Z");
  if (todayMs - newest > freshDays * dayMs) return [];
  return kept;
}

// ---------------------------------------------------------------------------
// Stage 4: business detail (JCE-274). Pure helpers first, so tests can drive them.

// Parent segments (company/about/profile/overview) do not disqualify a
// business-detail URL: many official sites keep the business pages under
// /company/business/ or /profile/biz_and_network/ (JCE-432).
const BUSINESS_DETAIL_PARENT_OK = new Set(["company", "about", "profile", "overview"]);
const BUSINESS_DETAIL_EXCLUDE = new Set([
  ...[...CATALOG_EXCLUDE].filter((seg) => !BUSINESS_DETAIL_PARENT_OK.has(seg)),
  "investor", "investors", "stock", "shareholder", "governance", "history",
  "message", "philosophy", "vision", "access", "map", "outline",
  "recruiting", "careers", "terms", "event", "sponsorship", "sports",
]);
const BUSINESS_INDEX_LABEL =
  /事業(紹介|内容|案内|一覧|領域|部門|本部|セグメント|ポートフォリオ|展開|について|・サービス|とサービス|・製品|と製品)?(はこちら)?$|私たちの事業$|主要事業$|グループ事業$|取り組み$|セグメント(情報|紹介)?$|製品・サービス$|サービス・製品$|サービス(紹介|一覧)?(はこちら)?$|製品(情報|紹介|一覧)?(はこちら)?$|商品(情報|紹介|一覧)?(はこちら)?$|ブランド(紹介|一覧)?$|business|services?|products?|brands?|segments?|divisions?/i;
const BUSINESS_BOILER =
  /cookie|クッキー|プライバシー|個人情報|利用規約|サイトマップ|お問い合わせ|採用情報|copyright|all rights reserved|javascript|ブラウザ|推奨環境|ニュースリリース|プレスリリース|最新ニュース|お知らせ一覧|press releases?|news releases?|ページの先頭|トップへ戻る/i;
/** Headings that name the site furniture, not a business; dropped from tiles and cards. */
const BUSINESS_GENERIC_HEADINGS = new Set([
  ...GENERIC_TITLES,
  "ニュースリリース", "プレスリリース", "お知らせ", "ニュース", "最新ニュース",
  "新着情報", "トピックス", "メニュー", "menu", "関連リンク", "関連情報",
  "よくある質問", "faq", "お問い合わせ", "アクセス", "会社概要",
]);
const MOJIBAKE = /\uFFFD/;

/**
 * A page title as the business name: official titles usually append the site
 * or company name after a separator ("半導体関連事業 – A&D HOLON…",
 * "アクモス株式会社 / 製品・サービス"). Keep the first part that names the
 * business itself — not a generic section word, not the company name — so
 * tiles read as businesses. The kept part is still the site's own words.
 */
export function businessPageTitle(rawTitle) {
  const title = String(rawTitle ?? "").trim();
  const parts = title
    .split(/\s*[|｜–—]\s*|\s+\/\s+|\s+-\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length >= 2);
  if (parts.length <= 1) return title;
  const businessPart = parts.find(
    (part) =>
      !BUSINESS_GENERIC_HEADINGS.has(part.toLowerCase()) &&
      !/株式会社|有限会社|合同会社|company,? limited|corporation|inc\.|ltd\./i.test(part),
  );
  const nonCompany = parts.find(
    (part) => !/株式会社|有限会社|合同会社|company,? limited|corporation|inc\.|ltd\./i.test(part),
  );
  return businessPart ?? nonCompany ?? parts[0];
}

/**
 * News, notices and blog posts (JCE-361): dated announcements, not what the company does — some sites file them under a
 * product path (/news-cat/product-info/). "newspaper" and "information-service" are businesses and stay.
 */
const DATED_SEGMENT = /^(news(?!paper)\S*|topics|blogs?|releases?|press[-_]?releases?|404)$/;
/** A line of a news list, or a contact line with an address: neither says what the business is. */
export const isNoticeText = (text) => /^20\d\d\s?[年./-]\s?\d{1,2}\s?[月./-]\s?\d{1,2}|^令和.{1,3}年\d{1,2}月\d{1,2}日|20\d\d[年./-]\d{1,2}[月./-]\d{1,2}日?\s*(お知らせ|IRニュース|ニュース|トピックス|プレス)|[\w.+-]+@[\w-]+\.[\w.]+/.test(text);
const DATED_TITLE = /^(ニュース|ニュースリリース|プレスリリース|トピックス|お知らせ|新着情報)$|休業|時間変更のお知らせ|ページが(見つか|存在)|not found/i;
export function isDatedPage(page) {
  return pathSegments(page.url).some((seg) => DATED_SEGMENT.test(seg)) || DATED_TITLE.test(businessPageTitle(page.title));
}

function pathSegments(url) {
  try {
    return new URL(url).pathname
      .toLowerCase()
      .split("/")
      .filter(Boolean)
      .map((seg) => seg.replace(/\.(html?|php|aspx?)$/, ""));
  } catch {
    return [];
  }
}

const BUSINESS_SEGMENT_PART =
  /(^|[-_])(business|service|services|product|products|solution|solutions|segment|division|jigyo|seihin|shohin|offering|offerings|portfolio|capabilit(?:y|ies)|expertise|what-we-do)([-_]|$)|事業|製品|商品|サービス/;
export function isBusinessDetailUrl(url) {
  if (/\.(pdf|jpe?g|png|gif|svg|webp|mp4|zip)(\?|$)/i.test(String(url))) return false;
  const segments = pathSegments(url).map((seg) => {
    try { return decodeURIComponent(seg); } catch { return seg; }
  });
  if (segments.some((seg) => BUSINESS_DETAIL_EXCLUDE.has(seg))) return false;
  return segments.some(
    (seg) => CATALOG_SEGMENTS.has(seg) || BUSINESS_SEGMENT_PART.test(seg),
  );
}


/** The paragraph gates shared by HTML body, embedded JSON and PDF text: mostly
 * Japanese, no boilerplate, no notice/contact lines, no mojibake. Pure. */
export function isUsableBodyParagraph(text) {
  if (!text || text.length < 30 || text.length > 2000) return false;
  if (MOJIBAKE.test(text) || BUSINESS_BOILER.test(text)) return false;
  if (isNoticeText(text)) return false;
  if (/詳しくはこちら|詳細はこちら|一覧はこちら|こちらをご覧ください。?$/.test(text)) return false;
  const japanese = (text.match(/[ぁ-んァ-ヶ一-龠]/g) ?? []).length;
  return japanese / text.length >= 0.3;
}

const JSON_BODY_KEYS =
  /^(description|articleBody|body|text|content|lead|summary|about|overview|introduction|detail|details|message)$/i;
const JSON_SKIP_KEYS =
  /^(name|title|label|alt|url|href|src|id|class|className|slug|key|type|@type|image|logo|icon|date|author)$/i;

/**
 * Body text a script-rendered page still ships in its own embedded JSON
 * (__NEXT_DATA__, JSON-LD, application/json): the company's own words, quoted
 * verbatim under the same gates as HTML paragraphs. Strings under body-like
 * keys are preferred; other strings must read as sentences (。) so navigation
 * labels, alt text and keys never qualify. Pure.
 */
export function extractEmbeddedJsonParagraphs(html) {
  const found = [];
  const scripts = String(html ?? "").matchAll(
    /<script[^>]*(?:type=["']application\/(?:ld\+)?json["']|id=["']__(?:NEXT|NUXT)_DATA__["'])[^>]*>([\s\S]*?)<\/script>/gi,
  );
  for (const script of scripts) {
    let data;
    try {
      data = JSON.parse(script[1].replace(/^\s*<!--|<!--\s*$/g, "").trim());
    } catch {
      continue;
    }
    let nodes = 0;
    const walk = (value, key, depth) => {
      if (depth > 12 || nodes > 20000) return;
      nodes += 1;
      if (typeof value === "string") {
        const preferred = JSON_BODY_KEYS.test(key ?? "");
        if (!preferred && (JSON_SKIP_KEYS.test(key ?? "") || !value.includes("。"))) return;
        const text = cleanText(value);
        if (isUsableBodyParagraph(text)) found.push({ text, preferred });
        return;
      }
      if (Array.isArray(value)) {
        for (const item of value) walk(item, key, depth + 1);
      } else if (value && typeof value === "object") {
        for (const [k, v] of Object.entries(value)) walk(v, k, depth + 1);
      }
    };
    walk(data, null, 0);
  }
  found.sort(
    (a, b) => Number(b.preferred) - Number(a.preferred) || b.text.length - a.text.length,
  );
  const paragraphs = [];
  for (const { text } of found) {
    if (paragraphs.some((p) => p.includes(text) || text.includes(p))) continue;
    paragraphs.push(text);
    if (paragraphs.length >= 6) break;
  }
  return paragraphs;
}

/** Text held directly in main/section with only <br> or block boundaries —
 * no p/div wrapper for the paragraph pass to find. Same gates. Pure. */
function looseTextParagraphs(main) {
  const lines = String(main ?? "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|tr|h[1-6]|section|article|dd|dt|td)>/gi, "\n")
    .replace(/<[^>]*>/g, " ");
  const paragraphs = [];
  for (const line of decodeEntities(lines).split("\n")) {
    const text = line.replace(/\s+/g, " ").trim();
    if (!isUsableBodyParagraph(text)) continue;
    if (paragraphs.some((p) => p.includes(text) || text.includes(p))) continue;
    paragraphs.push(text);
    if (paragraphs.length >= 6) break;
  }
  return paragraphs;
}

/** Body text from a Next.js RSC stream (self.__next_f.push): the payload
 * string is JSON-unescaped, then quoted strings and markup-separated chunks
 * that read as Japanese sentences are kept under the same gates. Script
 * labels, class names and URLs do not pass the sentence/Japanese gates. Pure. */
export function extractRscParagraphs(html) {
  const paragraphs = [];
  const consider = (raw) => {
    const text = cleanText(raw);
    if (!text.includes("。") || !isUsableBodyParagraph(text)) return;
    if (paragraphs.some((q) => q.includes(text) || text.includes(q))) return;
    paragraphs.push(text);
  };
  for (const match of String(html ?? "").matchAll(
    /self\.__next_f\.push\(\[\d+,\s*("(?:\\.|[^"\\])*")\]\)/g,
  )) {
    let payload;
    try {
      payload = JSON.parse(match[1]);
    } catch {
      continue;
    }
    if (typeof payload !== "string") continue;
    for (const quoted of payload.matchAll(/"([^"\\]{30,2000})"/g))
      consider(quoted[1]);
    for (const chunk of payload.split(/<[^>]+>|\\n/)) {
      if (paragraphs.length >= 6) break;
      consider(chunk);
    }
    if (paragraphs.length >= 6) break;
  }
  return paragraphs.slice(0, 6);
}

/** Spec/list pages whose lines are each too short for a paragraph: adjacent
 * short Japanese lines from list/table/div elements, quoted in page order
 * joined by a space (as dt/dd pairs already are), only as a thin-page
 * supplement and under the same gates. Navigation is already stripped and
 * generic labels never join. Pure. */
function joinedShortLines(main) {
  const lines = [];
  for (const match of String(main ?? "").matchAll(
    /<(?:li|td|dd|dt|div|span)\b[^>]*>([\s\S]*?)<\/(?:li|td|dd|dt|div|span)>/gi,
  )) {
    const text = cleanText(match[1]);
    if (text.length < 8 || text.length >= 30) continue;
    if (MOJIBAKE.test(text) || BUSINESS_BOILER.test(text) || isNoticeText(text)) continue;
    if (GENERIC_LABELS.has(text.toLowerCase())) continue;
    const japanese = (text.match(/[ぁ-んァ-ヶ一-龠]/g) ?? []).length;
    if (japanese / text.length < 0.3) continue;
    if (!lines.includes(text)) lines.push(text);
    if (lines.length >= 40) break;
  }
  const paragraphs = [];
  let chunk = [];
  for (const line of lines) {
    chunk.push(line);
    if (chunk.join(" ").length >= 90) {
      const text = chunk.join(" ");
      if (isUsableBodyParagraph(text)) paragraphs.push(text);
      chunk = [];
      if (paragraphs.length >= 2) break;
    }
  }
  if (paragraphs.length < 2 && chunk.length >= 3) {
    const text = chunk.join(" ");
    if (text.length >= 60 && isUsableBodyParagraph(text)) paragraphs.push(text);
  }
  return paragraphs;
}

const PDF_EXCLUDE_LABEL =
  /決算|有価証券報告書|四半期|短信|株主|招集|採用|IR|投資家|annual report|financial/i;
/**
 * Business-introduction PDFs linked from an official page (会社案内・事業紹介
 * etc.), same site only. IR/financial/recruiting PDFs are not business
 * detail. Pure.
 */
export function businessPdfCandidates(html, baseUrl) {
  const base = new URL(baseUrl);
  const scored = [];
  for (const anchor of anchorsIn(html, baseUrl)) {
    if (!/\.pdf(\?|$)/i.test(anchor.url)) continue;
    const url = new URL(anchor.url);
    if (!sameSiteDomain(url.hostname, base.hostname)) continue;
    if (pathSegments(anchor.url).some((seg) => BUSINESS_DETAIL_EXCLUDE.has(seg))) continue;
    if (PDF_EXCLUDE_LABEL.test(anchor.text)) continue;
    let score = 0;
    if (/事業|サービス|製品|商品|business|service|product/i.test(anchor.text)) score += 3;
    if (/会社案内|会社概要|企業案内|profile|outline|brochure|catalog/i.test(anchor.text)) score += 2;
    if (/business|service|product|profile|outline|brochure/i.test(url.pathname)) score += 1;
    if (score === 0) continue;
    scored.push({ url: anchor.url, title: anchor.text.slice(0, 80), score });
  }
  const seen = new Set();
  return scored
    .sort((a, b) => b.score - a.score || a.url.localeCompare(b.url))
    .filter((c) => !seen.has(c.url) && seen.add(c.url))
    .map(({ url, title }) => ({ url, title }));
}

function pdfLiteralBytes(raw) {
  const bytes = [];
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch !== "\\") { bytes.push(ch.charCodeAt(0) & 0xff); continue; }
    const next = raw[++i];
    if (next === undefined) break;
    if (/[0-7]/.test(next)) {
      let octal = next;
      while (octal.length < 3 && /[0-7]/.test(raw[i + 1] ?? "")) octal += raw[++i];
      bytes.push(parseInt(octal, 8));
    } else {
      bytes.push({ n: 10, r: 13, t: 9, b: 8, f: 12 }[next] ?? next.charCodeAt(0));
    }
  }
  return Buffer.from(bytes);
}

function decodePdfBytes(bytes, toUnicode) {
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let text = "";
    for (let i = 2; i + 1 < bytes.length; i += 2)
      text += String.fromCharCode(bytes.readUInt16BE(i));
    return text;
  }
  if (toUnicode && toUnicode.size > 0 && bytes.length % 2 === 0) {
    let text = "";
    let mapped = 0;
    for (let i = 0; i + 1 < bytes.length; i += 2) {
      const ch = toUnicode.get(bytes.readUInt16BE(i));
      if (ch) { text += ch; mapped += 1; }
    }
    // Only trust the map when it actually covers the string; unmapped CID
    // codes decoded any other way would be garbage kanji, never quoted.
    if (mapped > 0 && mapped >= bytes.length / 4) return text;
    return "";
  }
  if ([...bytes].some((b) => b >= 0x80)) {
    try {
      return new TextDecoder("shift_jis", { fatal: true }).decode(bytes);
    } catch {
      return "";
    }
  }
  return bytes.toString("latin1");
}

/**
 * Paragraphs from an official-site PDF, quoted verbatim. Deliberately narrow:
 * Flate streams only, literal strings and UTF-16BE / ToUnicode-mapped hex
 * strings only — unmapped CID codes are dropped rather than decoded into
 * plausible-looking garbage. Paragraphs must read as sentences (。) and pass
 * the same gates as HTML body text, so a PDF that yields nothing clean
 * simply contributes nothing. Pure.
 */
export function extractPdfParagraphs(buffer) {
  const raw = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer ?? []);
  if (!raw.subarray(0, 5).toString("latin1").startsWith("%PDF")) return [];
  const streams = [];
  const latin = raw.toString("latin1");
  for (const match of latin.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    const bytes = Buffer.from(match[1], "latin1");
    let inflated = null;
    for (const inflate of [inflateSync, inflateRawSync]) {
      try { inflated = inflate(bytes); break; } catch { /* try next */ }
    }
    streams.push((inflated ?? bytes).toString("latin1"));
    if (streams.join("").length > 8_000_000) break;
  }
  const toUnicode = new Map();
  for (const stream of streams) {
    for (const m of stream.matchAll(/<([0-9a-fA-F]{4})>\s*<([0-9a-fA-F]{4,})>/g)) {
      const code = parseInt(m[1], 16);
      let text = "";
      for (let i = 0; i + 3 < m[2].length + 1 && i + 4 <= m[2].length; i += 4)
        text += String.fromCharCode(parseInt(m[2].slice(i, i + 4), 16));
      if (text && !toUnicode.has(code)) toUnicode.set(code, text);
    }
    for (const m of stream.matchAll(
      /<([0-9a-fA-F]{4})>\s*<([0-9a-fA-F]{4})>\s*<([0-9a-fA-F]{4})>/g,
    )) {
      const [from, to, start] = [m[1], m[2], m[3]].map((h) => parseInt(h, 16));
      if (to - from > 512) continue;
      for (let code = from; code <= to; code += 1)
        if (!toUnicode.has(code))
          toUnicode.set(code, String.fromCharCode(start + (code - from)));
    }
  }
  const pieces = [];
  for (const stream of streams) {
    if (!/\b(?:Tj|TJ)\b/.test(stream)) continue;
    for (const token of stream.matchAll(
      /\(((?:\\.|[^\\()])*)\)\s*(?:Tj|'|")|\[((?:\\.|[^\]])*)\]\s*TJ|<([0-9a-fA-F\s]+)>\s*(?:Tj|'|")|\b(?:Td|TD|T\*)\b/g,
    )) {
      if (token[1] !== undefined) {
        pieces.push(decodePdfBytes(pdfLiteralBytes(token[1]), null));
      } else if (token[2] !== undefined) {
        for (const part of token[2].matchAll(/\(((?:\\.|[^\\()])*)\)|<([0-9a-fA-F\s]+)>/g)) {
          pieces.push(
            part[1] !== undefined
              ? decodePdfBytes(pdfLiteralBytes(part[1]), null)
              : decodePdfBytes(Buffer.from(part[2].replace(/\s/g, ""), "hex"), toUnicode),
          );
        }
      } else if (token[3] !== undefined) {
        pieces.push(
          decodePdfBytes(Buffer.from(token[3].replace(/\s/g, ""), "hex"), toUnicode),
        );
      } else {
        pieces.push("\n");
      }
    }
  }
  const text = pieces.join("").replace(/[ \t]+/g, " ");
  const paragraphs = [];
  for (const block of text.split(/\n{1,}/)) {
    const sentences = block.split(/(?<=。)/).map((s) => s.trim()).filter(Boolean);
    let current = "";
    for (const sentence of sentences) {
      if (current && current.length + sentence.length > 900) {
        if (isUsableBodyParagraph(current) && current.includes("。")) paragraphs.push(current);
        current = sentence;
      } else {
        current += sentence;
      }
    }
    if (isUsableBodyParagraph(current) && current.includes("。")) paragraphs.push(current);
    if (paragraphs.length >= 6) break;
  }
  return [...new Set(paragraphs)].slice(0, 6);
}

/**
 * Headings (h1-h3) and body paragraphs (p/li/dd) of one official-site page, verbatim.
 * Navigation, header, footer and aside are removed first; when the page has a main or
 * article element only that is read. Paragraphs must be mostly Japanese and free of
 * boilerplate; near-duplicates within the page are dropped. Pure.
 */
export function extractBusinessBody(html) {
  const stripped = String(html ?? "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<header[\s\S]*?<\/header>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<aside[\s\S]*?<\/aside>/gi, " ")
    .replace(/<rt[\s\S]*?<\/rt>/gi, "")
    .replace(/<rp[\s\S]*?<\/rp>/gi, "")
    .replace(/<\/?ruby[^>]*>/gi, "")
    .replace(
      /<(div|span|p|section)\b[^>]*(?:\bhidden\b|display:\s*none|visibility:\s*hidden)[^>]*>[\s\S]*?<\/\1>/gi,
      " ",
    );
  const main =
    stripped.match(/<main[\s\S]*?<\/main>/i)?.[0] ??
    stripped.match(/<article[\s\S]*?<\/article>/i)?.[0] ??
    stripped;
  const headings = [];
  for (const match of main.matchAll(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) {
    const text = cleanText(match[2]);
    if (text.length < 2 || text.length > 80) continue;
    if (MOJIBAKE.test(text) || BUSINESS_BOILER.test(text)) continue;
    if (BUSINESS_GENERIC_HEADINGS.has(text.toLowerCase())) continue;
    if (headings.includes(text)) continue;
    headings.push(text);
  }
  const paragraphs = [];
  const combined = [
    ...main.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/gi),
    ...main.matchAll(/<th[^>]*>([\s\S]*?)<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/gi),
  ].map((m) => `<p>${m[1]}：${m[2]}</p>`);
  for (const match of [...combined.map((html) => [html, html]), ...main.matchAll(/<(?:p|li|dd|dt|td|blockquote|figcaption|summary|div|span)\b[^>]*>([\s\S]*?)<\/(?:p|li|dd|dt|td|blockquote|figcaption|summary|div|span)>/gi)]) {
    const rawText = cleanText(match[1]);
    // A long business description is quoted sentence by sentence (verbatim)
    // instead of being dropped whole for exceeding the paragraph cap.
    const pieces = rawText.length > 2000
      ? rawText.split(/(?<=。)/).reduce((acc, sent) => {
          if (acc.length && acc.at(-1).length + sent.length <= 900) acc[acc.length - 1] += sent;
          else acc.push(sent);
          return acc;
        }, [])
      : [rawText];
    for (const text of pieces) {
    if (!isUsableBodyParagraph(text)) continue;
    if (paragraphs.some((p) => p.includes(text) || text.includes(p))) continue;
    paragraphs.push(text);
    if (paragraphs.length >= 6) break;
    }
    if (paragraphs.length >= 6) break;
  }
  // Thin static HTML (script-rendered body, wrapper-less text): supplement
  // from the page's own embedded JSON and loose main text, same gates,
  // only while the page is still under the usable-body floor.
  if (paragraphs.join("").length < 120) {
    for (const text of [
      ...extractEmbeddedJsonParagraphs(html),
      ...extractRscParagraphs(html),
      ...looseTextParagraphs(main),
      ...joinedShortLines(main),
    ]) {
      if (paragraphs.length >= 6) break;
      if (paragraphs.some((p) => p.includes(text) || text.includes(p))) continue;
      paragraphs.push(text);
    }
  }
  return { headings: headings.slice(0, 8), paragraphs };
}

/**
 * Rank a sitemap business URL: section indexes and segment/service pages
 * before deep product/store item pages, which on EC-heavy sites (tens of
 * thousands of sitemap URLs) otherwise fill the whole candidate queue with
 * thin item pages before a real business page is tried. Pure.
 */
export function businessSitemapScore(url) {
  const segments = pathSegments(url).map((seg) => {
    try { return decodeURIComponent(seg); } catch { return seg; }
  });
  const kindIndex = segments.findIndex(
    (seg) => CATALOG_SEGMENTS.has(seg) || BUSINESS_SEGMENT_PART.test(seg),
  );
  if (kindIndex < 0) return -100;
  const kind = segments[kindIndex];
  let score = 30;
  if (/^(business|businesses|segment|segments|division|divisions|jigyo|jigyou|gyomu|operations|what-we-do|our-business)$/.test(kind)) score = 50;
  else if (/^(service|services|solution|solutions|offering|offerings|capabilities|expertise)$/.test(kind)) score = 45;
  else if (/^(products|product|brand|brands|lineup|seihin|shohin|menu|hinmoku)$/.test(kind)) score = 35;
  if (kindIndex === segments.length - 1) score += 20; // the section index itself
  score -= Math.max(0, segments.length - 1) * 4;
  if (segments.some((seg) => /^\d+$/.test(seg) || /^\d{4}[-_]?\d{2}/.test(seg))) score -= 30;
  if (segments.some((seg) => /^(store|shop|item|items|goods|ec|cart|branch|facility|detail)$/.test(seg))) score -= 25;
  if ((segments.at(-1) ?? "").length > 40) score -= 10;
  if (/(overview|introduction|about|index|top)/.test(segments.at(-1) ?? "")) score += 10;
  try {
    if (new URL(url).search) score -= 20;
  } catch { /* not a URL */ }
  return score;
}

/** Rank a child sitemap of an index: business/page sitemaps before post/news ones. Pure. */
export function sitemapChildScore(url) {
  const path = String(url).toLowerCase();
  if (/business|service|product|brand|jigyo|segment|division/.test(path)) return 0;
  if (/page/.test(path)) return 1;
  if (/post|news|category|tag|author|product-cat/.test(path)) return 3;
  return 2;
}

/**
 * Business-detail candidate URLs for one company, best first: business index links on
 * the top page, other business-path links there, sitemap business paths shallow-first,
 * then common-path probes (flagged, fetched only while usable pages are still few).
 * Pure.
 */
/** Shallow section pages that are not business pages themselves but lead to
 * them (company/corporate/group/profile...). Used as seeds: fetched while
 * usable pages are few, their child links then enter the queue. Without
 * seeds a top page whose navigation names no business path left only the
 * common-path probes, which miss site-specific structures (25 of the 72
 * body-less companies in the v6 run had raw=0 on probes alone). */
const SEED_SEGMENTS = new Set([
  "company", "corporate", "corp", "group", "about", "profile", "outline",
  "overview", "about-us", "who-we-are", "our-company",
]);
const SEED_LABEL =
  /会社|企業|グループ|事業|サービス|製品|商品|ソリューション|ブランド|company|corporate|group|about|profile/i;
function isSeedUrl(url) {
  const segments = pathSegments(url);
  if (segments.length === 0 || segments.length > 2) return false;
  if (segments.some((seg) => DATED_SEGMENT.test(seg))) return false;
  if (
    segments.some(
      (seg) => BUSINESS_DETAIL_EXCLUDE.has(seg) && !SEED_SEGMENTS.has(seg),
    )
  )
    return false;
  return segments.some((seg) => SEED_SEGMENTS.has(seg));
}

/** Links carried outside anchors: image-map areas, data-href/data-url
 * attributes and inline location assignments, as {url, text} like anchors. */
function extraLinksIn(html, baseUrl) {
  const links = [];
  const patterns = [
    /<area\b[^>]*href=["']([^"']+)["'][^>]*>/gi,
    /\bdata-(?:href|url)=["']([^"']+)["']/gi,
    /(?:location\.href|window\.location|location\.assign\(|window\.open\()\s*=?\s*["']([^"']+)["']/gi,
  ];
  for (const pattern of patterns)
    for (const match of String(html ?? "").matchAll(pattern)) {
      const url = safeUrl(decodeEntities(match[1]), baseUrl);
      if (url) links.push({ url: url.href, text: "" });
    }
  return links;
}

export function businessDetailCandidates(topHtml, baseUrl, sitemapUrls) {
  const base = new URL(baseUrl);
  const topLinks = anchorsIn(topHtml, baseUrl).filter((a) => {
    try {
      return sameSiteDomain(new URL(a.url).hostname, base.hostname);
    } catch {
      return false;
    }
  });
  // Japanese-language entrance from an English/global top page.
  const jaLinks = topLinks
    .filter((a) =>
      /^(日本語|japanese|jp)$/i.test(a.text.trim()) ||
      pathSegments(a.url).some((seg) => ["ja", "jp", "japan"].includes(seg)),
    )
    .map((a) => a.url);
  const hreflangJa = [...String(topHtml ?? "").matchAll(/<link[^>]+hreflang=["']ja[^"']*["'][^>]+href=["']([^"']+)["']|<link[^>]+href=["']([^"']+)["'][^>]+hreflang=["']ja/gi)]
    .map((m) => { try { return new URL(m[1] ?? m[2], baseUrl).href; } catch { return null; } })
    .filter((u) => u && sameSiteDomain(new URL(u).hostname, base.hostname));
  const indexLinks = topLinks
    .filter(
      (a) =>
        BUSINESS_INDEX_LABEL.test(a.text.trim()) &&
        !pathSegments(a.url).some((seg) => BUSINESS_DETAIL_EXCLUDE.has(seg)),
    )
    .map((a) => a.url);
  const topBusiness = topLinks.filter((a) => isBusinessDetailUrl(a.url)).map((a) => a.url);
  const extraLinks = extraLinksIn(topHtml, baseUrl).filter((a) =>
    sameSiteDomain(new URL(a.url).hostname, base.hostname),
  );
  const extraBusiness = extraLinks.filter((a) => isBusinessDetailUrl(a.url)).map((a) => a.url);
  // Seeds from the top page: real links into the company/group section,
  // whose child links are then expanded. Label or path must say so.
  const topSeeds = topLinks
    .filter((a) => isSeedUrl(a.url) && (SEED_LABEL.test(a.text) || isBusinessDetailUrl(a.url)))
    .map((a) => a.url)
    .slice(0, 12);
  const extraSeeds = extraLinks.filter((a) => isSeedUrl(a.url)).map((a) => a.url).slice(0, 6);
  // Frameset-era top pages carry the real site in a frame src, not anchors.
  const frameLinks = [...String(topHtml ?? "").matchAll(/<(?:iframe|frame)\b[^>]*\bsrc=["']([^"']+)["']/gi)]
    .map((m) => { try { return new URL(decodeEntities(m[1]), baseUrl).href; } catch { return null; } })
    .filter((u) => u && sameSiteDomain(new URL(u).hostname, base.hostname));
  const sitemapScored = (sitemapUrls ?? [])
    .filter((u) => {
      try {
        return sameSiteDomain(new URL(u).hostname, base.hostname);
      } catch {
        return false;
      }
    })
    .filter(isBusinessDetailUrl)
    .sort(
      (a, b) =>
        businessSitemapScore(b) - businessSitemapScore(a) ||
        pathSegments(a).length - pathSegments(b).length ||
        a.localeCompare(b),
    );
  // Diversify: at most 6 URLs per parent directory in the first pass, so one
  // deep product tree cannot crowd out the segment pages beside it.
  const parentCount = new Map();
  const sitemapBusiness = [];
  const deferred = [];
  for (const url of sitemapScored) {
    const parent = url.replace(/[^/]*\/?$/, "");
    const count = parentCount.get(parent) ?? 0;
    if (count >= 6) { deferred.push(url); continue; }
    parentCount.set(parent, count + 1);
    sitemapBusiness.push(url);
  }
  sitemapBusiness.push(...deferred);
  // Seeds from the sitemap when it lists no business path at all (or few):
  // shallow company/group section pages, best first.
  const sitemapSeeds = (sitemapUrls ?? [])
    .filter((u) => {
      const url = safeUrl(u);
      return url && sameSiteDomain(url.hostname, base.hostname) && isSeedUrl(u);
    })
    .sort((a, b) => pathSegments(a).length - pathSegments(b).length || a.localeCompare(b))
    .slice(0, 12);
  const probePaths = ["/business/", "/services/", "/service/", "/products/", "/product/", "/brand/", "/businesses/", "/solution/", "/solutions/", "/jigyo/", "/company/business/", "/about/business/", "/profile/business/", "/segment/", "/segments/", "/division/", "/field/", "/domain/", "/lineup/", "/biz/", "/operations/", "/what-we-do/", "/our-business/", "/group/business/", "/company/segment/", "/about/segment/", "/offerings/", "/portfolio/", "/capabilities/", "/business-field/", "/company/jigyo/", "/about/jigyo/", "/ja/business/", "/jp/business/", "/japan/business/", "/corporate/business/", "/corp/business/", "/about-us/business/", "/business-overview/", "/company/business-overview/", "/jigyo-naiyo/", "/business/introduction/", "/group-business/", "/business-domain/", "/group/", "/company/group/", "/corporate/profile/", "/company/outline/", "/corporate/outline/", "/about/company/", "/group/company/", "/business/segment/", "/company/business/segment/", "/corporate/group/", "/business.html", "/service.html", "/services.html", "/products.html", "/jigyo.html", "/company/business.html", "/about/business.html", "/company/jigyo.html", "/segment.html", "/company/segment.html", "/business/index.html", "/company/index.html", "/ja/", "/jp/", "/about/", "/company/"];
  const basePath = base.pathname.replace(/[^/]*$/, "");
  const probes = [
    ...probePaths.map((path) => new URL(path, baseUrl).href),
    ...(basePath !== "/"
      ? probePaths.map((path) => new URL(basePath.replace(/\/$/, "") + path, baseUrl).href)
      : []),
  ];
  const candidates = [];
  const seen = new Set();
  const baseKey = baseUrl.replace(/\/$/, "");
  for (const [url, probe] of [
    ...hreflangJa.map((u) => [u, false]),
    ...jaLinks.map((u) => [u, false]),
    ...indexLinks.map((u) => [u, false]),
    ...frameLinks.map((u) => [u, false]),
    ...topBusiness.map((u) => [u, false]),
    ...extraBusiness.map((u) => [u, false]),
    ...topSeeds.map((u) => [u, true]),
    ...extraSeeds.map((u) => [u, true]),
    ...sitemapBusiness.map((u) => [u, false]),
    ...sitemapSeeds.map((u) => [u, true]),
    ...probes.map((u) => [u, true]),
  ]) {
    const key = url.replace(/\/$/, "");
    if (seen.has(key) || key === baseKey) continue;
    seen.add(key);
    candidates.push({ url, probe });
    if (candidates.length >= 80) break;
  }
  return candidates;
}

/** Child business links of an index page, to extend the candidate queue. Pure.
 * Besides business-path and business-labelled links, same-directory children
 * of the index page count: segment pages often live beside the index under
 * names no pattern predicts (JCE-432). Hard-excluded segments still drop. */
export function businessChildLinks(html, pageUrl) {
  const base = new URL(pageUrl);
  const dir = base.pathname.replace(/[^/]*$/, "");
  return anchorsIn(html, pageUrl)
    .filter((a) => !/\.(pdf|jpe?g|png|gif|svg|webp|mp4|zip)(\?|$)/i.test(a.url))
    .filter((a) => {
      try {
        return sameSiteDomain(new URL(a.url).hostname, base.hostname);
      } catch {
        return false;
      }
    })
    .filter((a) => {
      if (isBusinessDetailUrl(a.url) || BUSINESS_INDEX_LABEL.test(a.text.trim())) return true;
      const url = new URL(a.url);
      if (!url.pathname.startsWith(dir) || url.pathname === base.pathname) return false;
      return !pathSegments(a.url).some((seg) => BUSINESS_DETAIL_EXCLUDE.has(seg));
    })
    .map((a) => a.url);
}

/**
 * A page whose body is rendered by script often still carries its own summary in
 * og:description / meta description. That text is the company's own words, so it
 * may stand as the page's paragraph when the extracted body is too thin — under
 * the same Japanese-ratio and boilerplate gates as a body paragraph. Pure.
 */
export function usableDescriptionParagraph(description) {
  const text = cleanText(String(description ?? ""));
  if (text.length < 60 || text.length > 2000) return null;
  if (MOJIBAKE.test(text) || BUSINESS_BOILER.test(text)) return null;
  const japanese = (text.match(/[ぁ-んァ-ヶ一-龠]/g) ?? []).length;
  if (japanese / text.length < 0.3) return null;
  return text;
}

export const BUSINESS_DETAIL_LIMITS = {
  pages: 6,
  headings: 6,
  paragraphs: 4,
  paragraphChars: 420,
  totalChars: 6000,
  minPageChars: 120,
};

/**
 * Apply the display caps to raw fetched pages: at most 6 pages, 6 headings and
 * 4 paragraphs each, each paragraph cut at ~420 characters with an explicit …,
 * ~6,000 characters per company, and paragraphs duplicated across the company's
 * pages (index vs child) kept only once. A page needs 120+ characters of body.
 * Text is otherwise verbatim — nothing is summarised or rewritten. Pure.
 * @param {any[]} pages
 * @param {Record<string, number> | null} [diag] drop-reason counts, for acquisition diagnostics
 */
export function normalizeBusinessDetail(pages, diag = null) {
  const drop = (reason) => { if (diag) diag[reason] = (diag[reason] ?? 0) + 1; };
  const kept = [];
  const seenParagraphs = [];
  const seenTitles = new Set();
  const seenBodies = new Set();
  let total = 0;
  for (const raw of pages ?? []) {
    if (kept.length >= BUSINESS_DETAIL_LIMITS.pages) break;
    if (!raw?.url || !raw?.title || MOJIBAKE.test(raw.title)) { drop("noTitle"); continue; }
    if (isDatedPage(raw)) { drop("dated"); continue; }
    // Text read before an entity was known still carries it ("&ldquo;").
    const plain = (s) => decodeEntities(s).replace(/\s+/g, " ").trim();
    const page = { url: raw.url, title: plain(raw.title), headings: (raw.headings ?? []).map(plain), paragraphs: (raw.paragraphs ?? []).map(plain) };
    const title = businessPageTitle(page.title);
    const titleKey = title.toLowerCase();
    if (seenTitles.has(titleKey)) { drop("duplicateTitle"); continue; }
    const headings = [...new Set(page.headings ?? [])]
      .filter(
        (h) =>
          h.length >= 2 &&
          h.length <= 80 &&
          !MOJIBAKE.test(h) &&
          !BUSINESS_BOILER.test(h) &&
          !BUSINESS_GENERIC_HEADINGS.has(h.toLowerCase()),
      )
      .slice(0, BUSINESS_DETAIL_LIMITS.headings);
    const paragraphs = [];
    for (const raw of page.paragraphs ?? []) {
      if (paragraphs.length >= BUSINESS_DETAIL_LIMITS.paragraphs) break;
      const text = String(raw).trim();
      if (text.length < 30 || MOJIBAKE.test(text) || BUSINESS_BOILER.test(text) || isNoticeText(text)) continue;
      if (seenParagraphs.some((p) => p.includes(text) || text.includes(p))) continue;
      const cut =
        text.length > BUSINESS_DETAIL_LIMITS.paragraphChars
          ? `${text.slice(0, BUSINESS_DETAIL_LIMITS.paragraphChars)}…`
          : text;
      if (total + cut.length > BUSINESS_DETAIL_LIMITS.totalChars && total >= 3000) break;
      paragraphs.push(cut);
      seenParagraphs.push(text);
      total += cut.length;
    }
    if (paragraphs.join("").length < BUSINESS_DETAIL_LIMITS.minPageChars) {
      // Roll back this page's paragraphs so a later page can still use them.
      for (const p of paragraphs) {
        const i = seenParagraphs.findIndex((seen) => seen.startsWith(p.replace(/…$/, "")));
        if (i >= 0) seenParagraphs.splice(i, 1);
        total -= p.length;
      }
      drop("thin");
      continue;
    }
    // Index and child pages often carry the same body under different titles;
    // one copy is enough.
    const bodyKey = paragraphs[0].slice(0, 80);
    if (seenBodies.has(bodyKey)) { drop("duplicateBody"); continue; }
    seenBodies.add(bodyKey);
    seenTitles.add(titleKey);
    kept.push({ url: page.url, title, headings, paragraphs });
    if (total >= BUSINESS_DETAIL_LIMITS.totalChars) break;
  }
  return kept;
}


function decodeBody(buffer, contentType) {
  if (buffer.length > 2 && buffer[0] === 0x1f && buffer[1] === 0x8b) {
    try {
      buffer = gunzipSync(buffer);
    } catch {
      /* not gzip after all */
    }
  }
  const head = new TextDecoder("utf-8", { fatal: false }).decode(
    buffer.slice(0, 4096),
  );
  const declared =
    contentType?.match(/charset=([\w-]+)/i)?.[1] ??
    head.match(/<\?xml[^>]+encoding=["']([\w-]+)["']/i)?.[1] ??
    head.match(/charset=["']?([\w-]+)/i)?.[1];
  let best = null;
  for (const label of [declared, "utf-8", "shift_jis", "euc-jp"].filter(
    Boolean,
  )) {
    try {
      const text = new TextDecoder(label).decode(buffer);
      const broken = (text.match(/\uFFFD/g) ?? []).length;
      if (best === null || broken < best.broken) best = { text, broken };
      if (broken === 0) break;
    } catch {
      /* unknown label */
    }
  }
  return best?.text ?? head;
}

/**
 * Raw GET with redirects. Default transport is fetch; OFFICIAL_SITE_TRANSPORT=curl switches to a
 * curl subprocess for environments whose egress proxy hangs Node's fetch while curl passes
 * (measured 2026-12-07 in the Muse VM: fetch timed out on every host, curl returned 200).
 */
async function fetchRaw(url, maxBytes, timeoutMs = TIMEOUT_MS) {
  if (process.env.OFFICIAL_SITE_TRANSPORT === "curl") {
    return new Promise((resolve) => {
      const child = spawn("curl", [
        "-sS",
        "-L",
        "--max-redirs",
        "5",
        "--max-time",
        String(Math.max(1, Math.ceil(timeoutMs / 1000))),
        "-A",
        USER_AGENT,
        "-H",
        "accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5",
        "-H",
        "accept-language: ja,en;q=0.8",
        "-w",
        "\n__META__%{http_code}\t%{url_effective}\t%{content_type}",
        url,
      ]);
      const chunks = [];
      let total = 0;
      let capped = false;
      child.stdout.on("data", (chunk) => {
        total += chunk.length;
        if (total <= maxBytes + 4096) chunks.push(chunk);
        else if (!capped) {
          capped = true;
          child.kill();
        }
      });
      child.on("error", () => resolve(null));
      child.on("close", () => {
        const raw = Buffer.concat(chunks);
        const marker = raw.lastIndexOf("\n__META__");
        if (marker === -1) {
          if (raw.length === 0) return resolve(null);
          return resolve({
            status: 200,
            finalUrl: url,
            contentType: null,
            buffer: raw.subarray(0, maxBytes),
          });
        }
        const [status, finalUrl, contentType] = raw
          .subarray(marker + 9)
          .toString("utf-8")
          .split("\t");
        resolve({
          status: Number(status) || 0,
          finalUrl: finalUrl || url,
          contentType: contentType || null,
          buffer: raw.subarray(0, Math.min(marker, maxBytes)),
        });
      });
    });
  }
  let response;
  try {
    response = await fetch(url, {
      headers: {
        "user-agent": USER_AGENT,
        accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5",
        "accept-language": "ja,en;q=0.8",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(Math.max(1, timeoutMs)),
    });
  } catch {
    return null;
  }
  const reader = response.body?.getReader();
  if (!reader) return null;
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
      if (total >= maxBytes) {
        await reader.cancel().catch(() => {});
        break;
      }
    }
  } catch {
    if (chunks.length === 0) return null;
  }
  return {
    status: response.status,
    finalUrl: response.url || url,
    contentType: response.headers.get("content-type"),
    buffer: Buffer.concat(chunks.map((c) => Buffer.from(c))),
  };
}

export class CompanyCrawler {
  constructor(siteUrl, { timeBudgetMs = COMPANY_TIME_BUDGET_MS, requestLimit = COMPANY_REQUEST_LIMIT } = {}) {
    this.site = new URL(siteUrl);
    this.disallow = [];
    this.allow = [];
    this.blocked = false;
    this.requests = 0;
    this.effectiveHostname = this.site.hostname;
    this.timeBudgetMs = timeBudgetMs;
    this.requestLimit = requestLimit;
    this.startedAt = Date.now();
    this.budgetExceeded = false;
    this.budgetReason = null;
    this.invalidUrls = 0;
    this.robotsSkipped = 0;
    this.diag = null;
  }

  elapsedMs() {
    return Date.now() - this.startedAt;
  }

  /** True once this company must stop: 403/429, or its time/request budget
   * is spent. The crawl then returns whatever it already holds. */
  get stopped() {
    return this.blocked || this.budgetExceeded;
  }

  async fetchBinary(url, maxBytes = 2_000_000) {
    if (this.stopped) return null;
    const target = safeUrl(url);
    if (!target) {
      this.invalidUrls += 1;
      return null;
    }
    if (!robotsAllows(this.disallow, target.pathname, this.allow)) {
      this.robotsSkipped += 1;
      return null;
    }
    if (this.requests >= this.requestLimit) {
      this.budgetExceeded = true;
      this.budgetReason = "requests";
      return null;
    }
    const remaining = this.timeBudgetMs - this.elapsedMs();
    if (remaining <= 0) {
      this.budgetExceeded = true;
      this.budgetReason = "time";
      return null;
    }
    if (this.requests > 0)
      await new Promise((r) => setTimeout(r, REQUEST_PAUSE_MS));
    this.requests += 1;
    const fetched = await fetchRaw(
      target.href,
      maxBytes,
      Math.min(TIMEOUT_MS, Math.max(1, this.timeBudgetMs - this.elapsedMs())),
    );
    if (!fetched) return null;
    if (fetched.status === 403 || fetched.status === 429) {
      this.blocked = true;
      return null;
    }
    if (fetched.status < 200 || fetched.status >= 300) return null;
    return fetched;
  }

  async fetchText(url, maxBytes = 2_000_000) {
    const fetched = await this.fetchBinary(url, maxBytes);
    if (!fetched) return null;
    return {
      text: decodeBody(fetched.buffer, fetched.contentType),
      finalUrl: fetched.finalUrl,
    };
  }

  /** Follow one same-host meta-refresh hop (old top pages that only redirect). */
  async followMetaRefresh(page) {
    const match = page.text.match(
      /<meta[^>]+http-equiv=["']?refresh["']?[^>]+content=["'][^"']*url=([^"'>\s]+)/i,
    );
    if (!match) return page;
    let target;
    try {
      target = new URL(match[1].replace(/^['"]|['"]$/g, ""), page.finalUrl);
    } catch {
      return page;
    }
    if (!sameHost(target.hostname, this.site.hostname)) return page;
    if (target.href.replace(/\/$/, "") === page.finalUrl.replace(/\/$/, "")) return page;
    return (await this.fetchText(target.href, 800_000)) ?? page;
  }

  /**
   * @param {{ only?: string }} [options]
   * @returns {Promise<{ brand: any[], announcements: any[], announcementSource: string | null, businessDetail: any[], requests: number, note: string | null, siteTitle?: string, siteUrl?: string, diag: Record<string, any> }>}
   */
  async crawl({ only = "both" } = {}) {
    const result = {
      brand: [],
      announcements: [],
      announcementSource: null,
      businessDetail: [],
      requests: 0,
      note: null,
    };
    const robots = await this.fetchText(
      new URL("/robots.txt", this.site).href,
      200_000,
    );
    const parsed = robots
      ? parseRobots(robots.text)
      : { disallow: [], allow: [], sitemaps: [] };
    this.disallow = parsed.disallow;
    this.allow = parsed.allow ?? [];

    let top = await this.fetchText(this.site.href, 1_500_000);
    if (!top && !this.blocked) {
      await new Promise((r) => setTimeout(r, 1000));
      top = await this.fetchText(this.site.href, 1_500_000);
    }
    // Registered addresses sometimes keep only an old scheme or www form;
    // the same host in its other scheme / www form is still the official site.
    if (!top && !this.blocked) {
      const variants = new Set();
      for (const protocol of ["https:", "http:"]) {
        for (const host of [this.site.hostname, this.site.hostname.replace(/^www\./, ""), `www.${this.site.hostname.replace(/^www\./, "")}`]) {
          const variant = new URL(this.site.href);
          variant.protocol = protocol;
          variant.hostname = host;
          if (variant.href !== this.site.href) variants.add(variant.href);
        }
      }
      if (this.site.pathname.replace(/\//g, "").length > 0) {
        const root = new URL(this.site.href);
        root.pathname = "/";
        root.search = "";
        variants.add(root.href);
      }
      for (const variant of variants) {
        top = await this.fetchText(variant, 1_500_000);
        if (top || this.blocked) break;
      }
    }
    if (!top) {
      result.note = this.blocked
        ? "blocked"
        : this.budgetExceeded
          ? "budget-exceeded"
          : "top-unreachable";
      result.requests = this.requests;
      result.diag = this.budgetDiag();
      return result;
    }
    top = await this.followMetaRefresh(top);
    const baseUrl = top.finalUrl;
    result.siteTitle = parseOgp(top.text).title ?? null;
    result.siteUrl = baseUrl;
    // A domain move (old host redirecting to the current official host) must
    // not discard every business page: same-host checks follow the top
    // page's final host, which the registered address itself led to.
    try {
      this.effectiveHostname = new URL(baseUrl).hostname;
    } catch { /* keep registered host */ }

    // Stage 2: sitemap → business-path URLs → OGP cards.
    const sitemapUrls = [];
    const sitemapQueue = [
      ...parsed.sitemaps
        .map((line) => safeUrl(line, baseUrl)?.href)
        .filter(Boolean),
      new URL("/sitemap.xml", baseUrl).href,
      new URL("/sitemap_index.xml", baseUrl).href,
      new URL("/wp-sitemap.xml", baseUrl).href,
    ];
    const visitedSitemaps = new Set();
    let childBudget = 10;
    const topBusinessLinks =
      only === "business-detail"
        ? businessDetailCandidates(top.text, baseUrl, []).filter((c) => !c.probe)
        : [];
    while (
      !this.stopped &&
      sitemapQueue.length > 0 &&
      sitemapUrls.filter(isBusinessDetailUrl).length < 12 &&
      topBusinessLinks.length < 3
    ) {
      const sitemapUrl = sitemapQueue.shift();
      if (visitedSitemaps.has(sitemapUrl)) continue;
      visitedSitemaps.add(sitemapUrl);
      const fetched = await this.fetchText(sitemapUrl, 8_000_000);
      if (!fetched || !/<(urlset|sitemapindex)[\s>]/i.test(fetched.text))
        continue;
      const locs = sitemapLocs(fetched.text);
      if (isSitemapIndex(fetched.text)) {
        const children = locs
          .filter((u) => {
            try {
              return sameSiteDomain(new URL(u).hostname, this.effectiveHostname);
            } catch {
              return false;
            }
          })
          .sort((a, b) => sitemapChildScore(a) - sitemapChildScore(b))
          .slice(0, childBudget);
        childBudget -= children.length;
        sitemapQueue.unshift(...children);
      } else {
        sitemapUrls.push(...locs);
      }
      if (visitedSitemaps.size >= 14) break;
    }

    const candidates = catalogCandidates(sitemapUrls, baseUrl, 12);
    result.diag = {
      sitemapUrls: sitemapUrls.length,
      candidates: candidates.length,
    };
    // Pages fetched for the brand catalog are reused by stage 4 (same host, same
    // crawl) instead of being requested twice.
    const fetchedPages = new Map();
    const seenTitles = new Set();
    for (const candidate of only === "business-detail" ? [] : candidates) {
      if (this.stopped || result.brand.length >= 9) break;
      const page = await this.fetchText(candidate.url, 800_000);
      if (page) {
        fetchedPages.set(candidate.url.replace(/\/$/, ""), page);
        fetchedPages.set(page.finalUrl.replace(/\/$/, ""), page);
      }
      if (!page) continue;
      if (!sameHost(new URL(page.finalUrl).hostname, this.effectiveHostname))
        continue;
      const { title, description } = parseOgp(page.text);
      if (!isUsableCatalogTitle(title)) continue;
      const titleKey = title.toLowerCase();
      if (seenTitles.has(titleKey)) continue;
      seenTitles.add(titleKey);
      result.brand.push({
        url: page.finalUrl,
        kind: candidate.kind,
        title,
        ...(description ? { description: description.slice(0, 240) } : {}),
      });
    }
    if (result.brand.length < 3) result.brand = [];

    // Stage 3: own feed first, IR/news page extraction otherwise.
    const today = new Date().toISOString().slice(0, 10);
    const advertised = only === "business-detail" ? [] : feedLinks(top.text, baseUrl);
    if (advertised.length === 0 && /wp-content|wp-includes/.test(top.text))
      advertised.push(new URL("/feed/", baseUrl).href);
    for (const feedUrl of advertised.slice(0, 2)) {
      if (this.stopped) break;
      const feed = await this.fetchText(feedUrl, 2_000_000);
      if (!feed) continue;
      const items = parseFeed(feed.text, feed.finalUrl).filter((item) =>
        sameHost(new URL(item.url).hostname, this.effectiveHostname),
      );
      const selected = selectAnnouncements(items, { today });
      if (selected.length > 0) {
        result.announcements = selected;
        result.announcementSource = "rss";
        break;
      }
    }
    if (result.announcements.length === 0 && only !== "business-detail") {
      for (const irUrl of irCandidates(top.text, baseUrl).slice(0, 2)) {
        if (this.stopped) break;
        const page = await this.fetchText(irUrl);
        if (!page) continue;
        const selected = selectAnnouncements(
          extractIrItems(page.text, page.finalUrl),
          { today },
        );
        if (selected.length > 0) {
          result.announcements = selected;
          result.announcementSource = "ir-page";
          break;
        }
      }
    }

    // Stage 4 (JCE-274): business detail pages, quoted verbatim. Runs last so a
    // block here cannot take the brand/announcement layers down with it.
    if (only === "both" || only === "business-detail") {
      const queue = businessDetailCandidates(top.text, baseUrl, sitemapUrls);
      const queued = new Set(queue.map((c) => c.url.replace(/\/$/, "")));
      const rawPages = [];
      // Usable means "survives normalize": dated news pages, duplicate
      // titles/bodies and thin pages do not count, so the crawl keeps
      // searching instead of stopping at six dated pages that normalize
      // then drops wholesale (recruit-holdings / yushin / last-one-mile
      // in the v6 run: usable=6, dated=6-20, detail=[]).
      let usableCache = { raw: -1, count: 0 };
      const usableCount = () => {
        if (usableCache.raw !== rawPages.length)
          usableCache = {
            raw: rawPages.length,
            count: normalizeBusinessDetail(rawPages).length,
          };
        return usableCache.count;
      };
      const rawUsableCount = () =>
        rawPages.filter(
          (page) => page.paragraphs.join("").length >= BUSINESS_DETAIL_LIMITS.minPageChars,
        ).length;
      let shellBreak = false;
      let expandedChildren = 0;
      let attempts = 0;
      const pdfCandidates = new Map();
      const collectPdfs = (html, pageUrl) => {
        for (const pdf of businessPdfCandidates(html, pageUrl))
          if (!pdfCandidates.has(pdf.url) && pdfCandidates.size < 8)
            pdfCandidates.set(pdf.url, pdf);
      };
      collectPdfs(top.text, baseUrl);
      // Thin pages do not consume the page budget: only usable pages count
      // toward the cap, so a run of empty index/probe pages cannot stop the
      // crawl before a real business page (JCE-436).
      for (let i = 0; i < queue.length && usableCount() < 6 && attempts < 72 && !this.stopped; i += 1) {
        const candidate = queue[i];
        if (candidate.probe && usableCount() >= 3) continue;
        attempts += 1;
        let page =
          fetchedPages.get(candidate.url.replace(/\/$/, "")) ??
          (await this.fetchText(candidate.url, 800_000));
        if (!page) continue;
        page = await this.followMetaRefresh(page);
        if (!sameSiteDomain(new URL(page.finalUrl).hostname, this.effectiveHostname)) continue;
        const ogp = parseOgp(page.text);
        const { headings, paragraphs } = extractBusinessBody(page.text);
        if (paragraphs.join("").length < BUSINESS_DETAIL_LIMITS.minPageChars) {
          const fallback = usableDescriptionParagraph(ogp.description);
          if (fallback && !paragraphs.some((p) => p.includes(fallback) || fallback.includes(p)))
            paragraphs.push(fallback);
        }
        collectPdfs(page.text, page.finalUrl);
        const title =
          ogp.title && ogp.title.length >= 3 && ogp.title.length <= 80
            ? ogp.title
            : (headings[0] ?? ogp.title);
        // A usable body with no title at all is still the company's own
        // business page; the generic section name stands as its title.
        const usableTitle =
          title ??
          (paragraphs.join("").length >= BUSINESS_DETAIL_LIMITS.minPageChars
            ? "事業紹介"
            : null);
        if (usableTitle)
          rawPages.push({ url: page.finalUrl, title: usableTitle, headings, paragraphs });
        // SPA fallback / closed-site shell: every path serves the same
        // thin page. Eight raw pages with at most two distinct bodies and
        // nothing usable means further probes only repeat it — stop and
        // give the shard its time back.
        if (rawPages.length >= 8 && usableCount() === 0) {
          const signatures = new Set(
            rawPages.map((pg) => `${pg.title}\n${pg.paragraphs.join("")}`),
          );
          if (signatures.size <= 2) {
            shellBreak = true;
            break;
          }
        }
        if (expandedChildren < 12) {
          expandedChildren += 1;
          // Child segment pages go before the remaining common-path probes:
          // they are real links from this site, probes are guesses at paths.
          let insertAt = queue.findIndex((c, j) => j > i && c.probe);
          if (insertAt === -1) insertAt = queue.length;
          for (const childUrl of businessChildLinks(page.text, page.finalUrl)) {
            const key = childUrl.replace(/\/$/, "");
            if (queued.has(key) || queue.length >= 96) continue;
            queued.add(key);
            queue.splice(insertAt, 0, { url: childUrl, probe: false });
            insertAt += 1;
          }
        }
      }
      let pdfAttempts = 0;
      if (usableCount() === 0 && !this.stopped) {
        // Last resort before giving up: a business-introduction PDF linked
        // from the official site itself (at most two, robots and 403/429
        // rules unchanged, same paragraph gates).
        for (const pdf of [...pdfCandidates.values()].slice(0, 2)) {
          pdfAttempts += 1;
          const fetched = await this.fetchBinary(pdf.url, 4_000_000);
          if (!fetched || this.blocked) break;
          if (!sameSiteDomain(new URL(fetched.finalUrl).hostname, this.effectiveHostname))
            continue;
          const paragraphs = extractPdfParagraphs(fetched.buffer);
          if (paragraphs.join("").length < BUSINESS_DETAIL_LIMITS.minPageChars) continue;
          rawPages.push({
            url: fetched.finalUrl,
            title: pdf.title && pdf.title.length >= 3 ? pdf.title : "事業紹介",
            headings: [],
            paragraphs,
          });
          break;
        }
      }
      if (usableCount() === 0) {
        // Single-page official sites describe the business on the top page
        // itself. Quote it only when the body plainly talks about the
        // business, under the same length and boilerplate gates.
        const ogp = parseOgp(top.text);
        const { headings, paragraphs } = extractBusinessBody(top.text);
        const body = paragraphs.join("");
        if (
          body.length >= BUSINESS_DETAIL_LIMITS.minPageChars &&
          /事業|サービス|製品|製造|販売|提供|施工|開発/.test(body)
        ) {
          rawPages.push({
            url: baseUrl,
            title: ogp.title && ogp.title.length >= 3 ? ogp.title : "事業紹介",
            headings,
            paragraphs,
          });
        }
      }
      const normalizeDrops = {};
      result.businessDetail = normalizeBusinessDetail(rawPages, normalizeDrops);
      result.diag = {
        ...(result.diag ?? {}),
        businessQueue: queue.length,
        businessAttempts: attempts,
        businessRawPages: rawPages.length,
        businessUsablePages: usableCount(),
        businessRawUsablePages: rawUsableCount(),
        shellBreak,
        // Why usable-looking pages still yielded nothing (dated / duplicate
        // title or body / thin after re-filtering), so the next run's
        // failures classify themselves instead of needing a re-crawl.
        normalizeDrops,
        pdfCandidates: pdfCandidates.size,
        pdfAttempts,
        effectiveHost: this.effectiveHostname,
      };
    }

    result.diag = { ...(result.diag ?? {}), ...this.budgetDiag() };
    this.diag = result.diag;
    // A 403/429 anywhere in the crawl is recorded as blocked (the no-retry
    // list must see it; sumitomo-electric hit one mid-crawl in v6 and was
    // filed note=null). In a full crawl with displayable layers already in
    // hand the note stays null so shouldPreserveCache does not freeze the
    // brand/announcement refresh; diag.blocked still records it.
    const displayable =
      result.businessDetail.length > 0 ||
      result.brand.length > 0 ||
      result.announcements.length > 0;
    if (this.blocked && (only === "business-detail" || !displayable))
      result.note = "blocked";
    else if (
      this.budgetExceeded &&
      result.businessDetail.length === 0 &&
      (only === "business-detail" || !displayable)
    )
      result.note = "budget-exceeded";
    result.requests = this.requests;
    return result;
  }

  budgetDiag() {
    return {
      blocked: this.blocked,
      budgetExceeded: this.budgetExceeded,
      budgetReason: this.budgetReason,
      elapsedMs: this.elapsedMs(),
      invalidUrls: this.invalidUrls,
      robotsSkipped: this.robotsSkipped,
    };
  }
}

// ---------------------------------------------------------------------------

function argValue(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : null;
}

/** Today in Japan: generatedAt is read by Japanese readers, and a morning JST run is yesterday in UTC. */
export function todayJst(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo" }).format(now);
}

/** Key-order-insensitive comparison: committed JSON key order is not a content change. */
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  }
  return value;
}
const sameContent = (a, b) =>
  JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

const brandItems = (companies) =>
  Object.values(companies).reduce((n, list) => n + list.length, 0);
const announcementItems = (companies) =>
  Object.values(companies).reduce((n, entry) => n + entry.items.length, 0);
const businessItems = (companies) =>
  Object.values(companies).reduce((n, entry) => n + entry.pages.length, 0);

function layerSummary(before, after, countItems) {
  return {
    companiesBefore: Object.keys(before).length,
    companies: Object.keys(after).length,
    itemsBefore: countItems(before),
    items: countItems(after),
    companiesAdded: Object.keys(after).filter((id) => !(id in before)).length,
    companiesRemoved: Object.keys(before).filter((id) => !(id in after)).length,
    removedIds: Object.keys(before)
      .filter((id) => !(id in after))
      .slice(0, 20),
  };
}

/**
 * Decide what a regeneration does to the committed data. Pure, so tests can drive it.
 * Mirrors planDisclosureUpdate (JCE-226): unchanged maps write nothing, and a collapse
 * below 90% of the committed company or item count in either layer is refused unless
 * `force` — a weekly refresh moves these counts by a few percent at most, so a collapse
 * means the crawl or the cache misbehaved and the committed data stays as it was.
 */
/**
 * @param {any} previousBrand
 * @param {any} previousAnnouncements
 * @param {any} brandCompanies
 * @param {any} announcementCompanies
 * @param {{ force?: boolean, previousBusiness?: any, businessCompanies?: any }} [options]
 */
export function planOfficialSiteUpdate(
  previousBrand,
  previousAnnouncements,
  brandCompanies,
  announcementCompanies,
  { force = false, previousBusiness = null, businessCompanies = null } = {},
) {
  const beforeBrand = previousBrand?.companies ?? {};
  const beforeAnnouncements = previousAnnouncements?.companies ?? {};
  const beforeBusiness = previousBusiness?.companies ?? {};
  const afterBusiness = businessCompanies ?? beforeBusiness;
  const summary = {
    changed: false,
    brand: layerSummary(beforeBrand, brandCompanies, brandItems),
    announcements: layerSummary(
      beforeAnnouncements,
      announcementCompanies,
      announcementItems,
    ),
    businessDetail: layerSummary(beforeBusiness, afterBusiness, businessItems),
  };
  const brandChanged = !sameContent(beforeBrand, brandCompanies);
  const announcementsChanged = !sameContent(
    beforeAnnouncements,
    announcementCompanies,
  );
  const businessChanged = !sameContent(beforeBusiness, afterBusiness);
  if (!brandChanged && !announcementsChanged && !businessChanged) {
    return {
      ...summary,
      refused: null,
      writeBrand: false,
      writeAnnouncements: false,
      writeBusiness: false,
    };
  }
  if (!force) {
    for (const [name, layer] of [
      ["brand-catalog", summary.brand],
      ["announcements", summary.announcements],
      ["business-detail", summary.businessDetail],
    ]) {
      if (layer.companiesBefore > 0 && layer.companies < layer.companiesBefore * 0.9) {
        return {
          ...summary,
          refused: `${name} companies ${layer.companiesBefore} -> ${layer.companies}`,
          writeBrand: false,
          writeAnnouncements: false,
          writeBusiness: false,
        };
      }
      if (layer.itemsBefore > 0 && layer.items < layer.itemsBefore * 0.9) {
        return {
          ...summary,
          refused: `${name} items ${layer.itemsBefore} -> ${layer.items}`,
          writeBrand: false,
          writeAnnouncements: false,
          writeBusiness: false,
        };
      }
    }
  }
  return {
    ...summary,
    changed: true,
    refused: null,
    writeBrand: brandChanged,
    writeAnnouncements: announcementsChanged,
    writeBusiness: businessChanged,
  };
}

/**
 * A refresh that could not read the site (403/429 block, unreachable top page, crawler
 * error) must not erase data a previous crawl verified as displayable. Only a crawl that
 * actually read the site may shrink or remove a company's entry.
 */
export function shouldPreserveCache(existing, result) {
  if (!existing || !result?.note) return false;
  return (
    (existing.brand?.length ?? 0) > 0 ||
    (existing.announcements?.length ?? 0) > 0 ||
    (existing.businessDetail?.length ?? 0) > 0
  );
}

/**
 * --partial (JCE-448): this run holds only the companies it crawled itself — a GitHub Actions runner has no cache of
 * the others. A company it did not crawl, or could not read (blocked, unreachable), keeps its committed entry: no
 * reading is no evidence that the page is gone. A company that was read is replaced or removed as in a full run.
 *
 * @param {Record<string, any>} previous committed companies of one layer
 * @param {Record<string, any>} next the layer rebuilt from this run's cache
 * @param {Map<string, any>} cached this run's results by company id
 */
export function carryUnread(previous, next, cached) {
  const companies = { ...next };
  for (const [id, entry] of Object.entries(previous)) {
    const result = cached.get(id);
    if ((!result || result.note) && !(id in companies)) companies[id] = entry;
  }
  return Object.fromEntries(Object.entries(companies).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

function readJsonIfExists(path) {
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
}

function writeJsonAtomic(path, value) {
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(value, null, 1)}\n`);
  renameSync(tmp, path);
}


// Business detail is stored in 4 shard files (JCE-304): one file for all
// companies exceeds the GitHub connector push limit (413).
export const BUSINESS_DETAIL_SHARDS = 4;
export function businessDetailShardPaths(cwd = process.cwd()) {
  return Array.from({ length: BUSINESS_DETAIL_SHARDS }, (_, n) =>
    join(cwd, `src/data/business-detail-${n}.json`),
  );
}
export function readBusinessDetail(cwd = process.cwd()) {
  const shards = businessDetailShardPaths(cwd)
    .map((path) => readJsonIfExists(path))
    .filter(Boolean);
  if (shards.length === 0) return null;
  return {
    source: shards[0].source,
    generatedAt: shards[0].generatedAt,
    companies: Object.assign({}, ...shards.map((shard) => shard.companies)),
  };
}
export function splitBusinessDetail(companies) {
  const ids = Object.keys(companies).sort();
  const sizes = ids.map((id) => JSON.stringify(companies[id]).length);
  const target = sizes.reduce((a, b) => a + b, 0) / BUSINESS_DETAIL_SHARDS;
  const shards = [{}];
  let acc = 0;
  ids.forEach((id, i) => {
    if (acc >= target && shards.length < BUSINESS_DETAIL_SHARDS) {
      shards.push({});
      acc = 0;
    }
    shards[shards.length - 1][id] = companies[id];
    acc += sizes[i];
  });
  while (shards.length < BUSINESS_DETAIL_SHARDS) shards.push({});
  return shards;
}

/**
 * Entries for a missing-business-detail acquisition run (GitHub Actions, 2026-12-22):
 * registered websites with no business-detail entry yet, plus verified extra
 * website candidates (gBizINFO company_url) for companies websites.json lacks,
 * minus the blocked (403/429) exclusion list, then one shard of the result.
 * Existing entries are never selected, so a run cannot overwrite displayable
 * data. Pure.
 * @param {Record<string, { url: string }>} websiteCompanies
 * @param {Record<string, any> | null} businessCompanies
 * @param {{ extraCompanies?: Record<string, { url: string, override?: boolean }>, excludeIds?: Set<string>, shard?: { i: number, n: number } | null, releasedIds?: Set<string> | null }} [options]
 */
export function selectMissingBusinessDetailEntries(
  websiteCompanies,
  businessCompanies,
  { extraCompanies = {}, excludeIds = new Set(), shard = null, releasedIds = null } = {},
) {
  const merged = { ...extraCompanies, ...websiteCompanies };
  // An extra candidate explicitly marked override (a verified newer official
  // address for a company whose registered address is unreachable) wins over
  // the registered address; it still passes the company-name check on add.
  for (const [id, w] of Object.entries(extraCompanies))
    if (w?.override) merged[id] = w;
  let entries = Object.entries(merged)
    .filter(([id]) => !(id in (businessCompanies ?? {})) && !excludeIds.has(id) && (!releasedIds || releasedIds.has(id)))
    .map(([id, w]) => ({ id, url: w.url }))
    .sort((a, b) => a.id.localeCompare(b.id));
  if (shard) entries = entries.filter((_, i) => i % shard.n === shard.i);
  return entries;
}

/**
 * Add an acquisition run's results to the committed business detail (JCE-352). It only ever adds: a company that
 * already has an entry is left exactly as it is, whatever the run found. A company whose address is only a
 * candidate must name itself on the pages read (companyNameConfirmed) — otherwise the address may be
 * someone else's, and it is reported instead — unless the candidate address itself comes from the
 * company's primary disclosure with its corporate number (confirmedIds, PRIMARY_WEBSITE_SOURCES)
 * and the fetched site is still on that domain. Pure.
 * @param {Record<string, any>} previous
 * @param {any[]} cached the run's per-company results
 * @param {{ companyNames: Map<string, string[]>, candidateIds: Set<string>, confirmedIds?: Set<string> }} context
 */
const NAME_GENERIC_TOKENS = new Set([
  "holdings", "group", "company", "limited", "corporation", "japan",
  "nippon", "power", "chain", "industries", "industrial", "international",
  "global", "systems", "system", "technology", "technologies", "electric",
  "electronics", "manufacturing", "mfg", "inc", "ltd", "co", "corp",
]);

/**
 * Does the fetched site name this company? Evidence, strongest first:
 * the Japanese/English name (or a standard variant: holding/group and
 * corporate suffixes dropped, 電気工業→電工 etc.) in the site title or the
 * quoted pages; a distinctive English-name token as a word in the text or
 * as a hostname label; the initials of the English name as a hostname
 * label (jpf-net, npp-web, ocm) or an all-caps word in the text (OCM).
 * Full-width English names are NFKC-folded first (ＤＲＡＦＴ Inc. never
 * tokenised before). Pure.
 * @param {(string | null | undefined)[]} names
 * @param {any} result one cache result (siteTitle/siteUrl/url/businessDetail pages already normalised)
 * @param {any[]} pages normalised business-detail pages
 */
export function companyNameConfirmed(names, result, pages) {
  const plain = (v) =>
    String(v ?? "").normalize("NFKC").replace(/株式会社|有限会社|合同会社|\(株\)|・|\s/g, "").toLowerCase();
  const rawText = [
    result.siteTitle ?? "",
    ...pages.flatMap((pg) => [pg.title, ...(pg.headings ?? []), ...(pg.paragraphs ?? [])]),
  ].join("\n");
  const text = plain(rawText);
  const foldedText = rawText.normalize("NFKC");
  const variants = (names ?? []).filter(Boolean).flatMap((name) => {
    const base = plain(name);
    return [
      base,
      base.replace(/ホールディングス|グループ|holdings|group/g, ""),
      base.replace(/電気工業$/, "電工"),
      base.replace(/製作所$/, ""),
      base.replace(/自動車$/, ""),
      base.replace(/瓦斯/g, "ガス"),
      base.replace(/フィナンシャル/g, ""),
      base.replace(/薬品工業$/, "薬品"),
      base.replace(/工業$/, ""),
    ];
  });
  if (variants.some((name) => name.length >= 2 && text.includes(name)))
    return true;
  const hostname = safeUrl(result.siteUrl ?? result.url ?? "")?.hostname.toLowerCase() ?? "";
  const hostLabels = hostname.split(/[.-]/).filter(Boolean);
  const englishWords = (names ?? [])
    .filter(Boolean)
    .flatMap((name) =>
      String(name).normalize("NFKC").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean),
    );
  const distinctive = [...new Set(englishWords)].filter(
    (t) => t.length >= 3 && !NAME_GENERIC_TOKENS.has(t),
  );
  for (const token of distinctive) {
    if (hostLabels.includes(token)) return true;
    if (hostname.includes(token) && token.length >= 4) return true;
    // A distinctive token as a word in the text; short tokens only when
    // they are the company's own acronym, matched case-sensitively.
    if (token.length >= 4 && new RegExp(`\\b${token}\\b`, "i").test(foldedText))
      return true;
    if (
      token.length === 3 &&
      (names ?? []).some((n) => String(n ?? "").normalize("NFKC").includes(token.toUpperCase())) &&
      new RegExp(`\\b${token.toUpperCase()}\\b`).test(foldedText)
    )
      return true;
  }
  // Initials of the English name (JAPAN POWER FASTENING → jpf,
  // ORIENTAL CHAIN MFG → ocm) as a hostname label or all-caps word.
  for (const name of names ?? []) {
    const words = String(name ?? "")
      .normalize("NFKC")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w && !["co", "ltd", "inc", "corp", "company", "limited", "corporation"].includes(w));
    if (words.length < 2 || words.some((w) => /[ぁ-んァ-ヶ一-龠]/.test(w))) continue;
    const initials = words.map((w) => w[0]).join("");
    if (initials.length < 3) continue;
    if (hostLabels.includes(initials)) return true;
    if (
      hostLabels.some(
        (label) =>
          label.startsWith(initials) &&
          ["hd", "co", "grp", "group", "holdings", "net", "web", "jp"].includes(
            label.slice(initials.length),
          ),
      )
    )
      return true;
    if (new RegExp(`\\b${initials.toUpperCase()}\\b`).test(foldedText))
      return true;
  }
  return false;
}

/** Extra-website sources that are the company's own primary disclosure
 * naming its address (securities-report announcement URL, earnings-release
 * cover, the filing's own homepage mention) with the corporate number
 * recorded. That is stronger evidence than the site naming itself, so the
 * name check is skipped — but only while the fetched site is still on the
 * candidate's own registrable domain: a redirect elsewhere (kushim.co.jp
 * → hodl1.jp after a rename) stays unconfirmed for a human to judge.
 * gBizINFO company_url and inferred addresses (parent domain, logo host)
 * are NOT primary sources and keep the name check. */
export const PRIMARY_WEBSITE_SOURCES = new Set([
  "yuho-koukoku",
  "yuho-homepage",
  "tanshin-cover",
  "company-sources-host",
  "existing-data",
]);

export function addMissingBusinessDetail(previous, cached, { companyNames, candidateIds, confirmedIds = new Set() }) {
  const companies = { ...previous };
  const added = [];
  const unconfirmed = [];
  const blocked = [];
  for (const result of cached) {
    if (result.note === "blocked") blocked.push(result.id);
    const names = companyNames.get(result.id);
    if (!names || result.id in companies) continue;
    const pages = normalizeBusinessDetail(result.businessDetail ?? []);
    if (pages.length === 0) continue;
    if (candidateIds.has(result.id)) {
      const candidateHost = safeUrl(result.url ?? "")?.hostname;
      const finalHost = safeUrl(result.siteUrl ?? result.url ?? "")?.hostname;
      const primaryConfirmed =
        confirmedIds.has(result.id) &&
        candidateHost &&
        finalHost &&
        sameSiteDomain(finalHost, candidateHost);
      if (!primaryConfirmed && !companyNameConfirmed(names, result, pages)) {
        unconfirmed.push(result.id);
        continue;
      }
    }
    companies[result.id] = { fetchedAt: result.businessFetchedAt ?? result.fetchedAt, pages };
    added.push(result.id);
  }
  return { companies, added: added.sort(), unconfirmed: unconfirmed.sort(), blocked: [...new Set(blocked)].sort() };
}

function writeBusinessDetail(businessCompanies, today) {
  const shardPaths = businessDetailShardPaths();
  splitBusinessDetail(businessCompanies).forEach((companies, n) => {
    writeJsonAtomic(shardPaths[n], {
      source:
        "各社の公式サイト（事業・サービス・製品ページ）。見出しと本文段落は公式サイトの記載のままの引用で、日本企業百科事典による検証は行っていない",
      generatedAt: today,
      companies,
    });
  });
}

/** Adds the companies whose site refused us to the no-retry list. @param {string} path @param {string[]} ids */
function recordBlocked(path, ids) {
  const text = readFileSync(path, "utf8").trimEnd();
  const known = new Set(text.split("\n"));
  const fresh = ids.filter((id) => !known.has(id));
  if (fresh.length > 0) writeFileSync(path, `${text}\n# ${todayJst()} の取得で403/429だった会社。再試行しない。\n${fresh.join("\n")}\n`);
}

/** --add-missing: the acquisition run's artifacts (in the cache directory) → src/data and the no-retry list. */
function addMissing() {
  const excludePath = argValue("exclude-file");
  const extraPath = argValue("extra-websites");
  const candidates = extraPath ? (JSON.parse(readFileSync(extraPath, "utf8")).companies ?? {}) : {};
  const registered = JSON.parse(readFileSync(join(process.cwd(), "src/data/websites.json"), "utf8")).companies;
  const companyNames = new Map();
  const dir = join(process.cwd(), "src/data/companies");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    const c = JSON.parse(readFileSync(join(dir, file), "utf8"));
    companyNames.set(c.id, [c.name, c.officialName, c.nameEn, c.shortNameEn]);
  }
  const cached = readdirSync(CACHE_DIR)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(join(CACHE_DIR, f), "utf8")));
  const result = addMissingBusinessDetail(readBusinessDetail()?.companies ?? {}, cached, {
    companyNames,
    candidateIds: new Set(Object.keys(candidates).filter((id) => !(id in registered) || candidates[id]?.override)),
    confirmedIds: new Set(
      Object.entries(candidates)
        .filter(([, w]) => w?.corporateNumber && PRIMARY_WEBSITE_SOURCES.has(w?.source))
        .map(([id]) => id),
    ),
  });
  if (result.added.length > 0) writeBusinessDetail(result.companies, todayJst());
  if (excludePath) recordBlocked(excludePath, result.blocked);
  console.log(
    [
      "## 事業詳細の追加（公式サイトの引用）",
      "",
      `取得した ${cached.length} 社: 追加 ${result.added.length}・使える本文なし ${cached.length - result.added.length - result.unconfirmed.length - result.blocked.length}・公式サイトと確認できず見送り ${result.unconfirmed.length}・403/429で停止（再試行しない） ${result.blocked.length}`,
      "",
      "既に登録のある会社は変更していない。",
      ...(result.unconfirmed.length > 0 ? ["", `公式サイトと確認できなかった候補: ${result.unconfirmed.join("、")}`] : []),
    ].join("\n"),
  );
}

async function main() {
  if (process.argv.includes("--add-missing")) return addMissing();
  const only = argValue("only") ?? "both";
  const limit = Number(argValue("limit") ?? Infinity);
  const concurrency = Number(argValue("concurrency") ?? 6);
  const force = process.argv.includes("--force");
  const dryRun = process.argv.includes("--dry-run");
  const idsArg = argValue("ids");

  const websites = JSON.parse(
    readFileSync(join(process.cwd(), "src/data/websites.json"), "utf8"),
  );
  const websiteIds = new Set(Object.keys(websites.companies));
  const missingBusiness = process.argv.includes("--missing-business-detail");
  const cacheOnly = process.argv.includes("--cache-only");
  let entries;
  if (missingBusiness) {
    const extraPath = argValue("extra-websites");
    const extraCompanies = extraPath
      ? (JSON.parse(readFileSync(extraPath, "utf8")).companies ?? {})
      : {};
    const excludePath = argValue("exclude-file");
    const excludeIds = new Set(
      excludePath
        ? readFileSync(excludePath, "utf8")
            .split("\n")
            .map((line) => line.trim())
            .filter((line) => line && !line.startsWith("#"))
        : [],
    );
    const shardArg = argValue("shard");
    const shard = shardArg
      ? { i: Number(shardArg.split("/")[0]), n: Number(shardArg.split("/")[1]) }
      : null;
    const releasedIds = new Set();
    const releaseLists = [
      ...JSON.parse(readFileSync(join(process.cwd(), "src/data/released-with-notes.json"), "utf8")).companies,
      ...JSON.parse(readFileSync(join(process.cwd(), "src/data/released-with-printed-blanks.json"), "utf8")).companies,
      ...JSON.parse(readFileSync(join(process.cwd(), "src/data/released-figures-only.json"), "utf8")).companies.map((c) => c.id),
    ];
    for (const file of readdirSync(join(process.cwd(), "src/data/companies"))) {
      if (!file.endsWith(".json")) continue;
      const company = JSON.parse(readFileSync(join(process.cwd(), "src/data/companies", file), "utf8"));
      if (company.status?.state === "published" || releaseLists.includes(company.id))
        releasedIds.add(company.id);
    }
    entries = selectMissingBusinessDetailEntries(
      websites.companies,
      readBusinessDetail()?.companies ?? {},
      { extraCompanies, excludeIds, shard, releasedIds },
    );
    if (dryRun) {
      console.log(
        JSON.stringify({ missingBusinessDetail: true, shard, selected: entries.length }),
      );
      return;
    }
  } else {
    entries = Object.entries(websites.companies).map(([id, w]) => ({
      id,
      url: w.url,
    }));
  }
  if (idsArg) {
    const wanted = new Set(idsArg.split(","));
    entries = entries.filter((e) => wanted.has(e.id));
  }
  entries = entries.slice(0, limit);
  mkdirSync(CACHE_DIR, { recursive: true });

  let done = 0;
  let crawled = 0;
  let preserved = 0;
  let blocked = 0;
  if (!dryRun) {
    const queue = [...entries];
    async function worker() {
      for (;;) {
        const entry = queue.shift();
        if (!entry) return;
        const cachePath = join(CACHE_DIR, `${entry.id}.json`);
        if (!force && existsSync(cachePath)) {
          done += 1;
          continue;
        }
        const existing = readJsonIfExists(cachePath);
        let result;
        let crawler = null;
        try {
          crawler = new CompanyCrawler(entry.url, {
            timeBudgetMs: Number(argValue("company-timeout-ms") ?? COMPANY_TIME_BUDGET_MS),
            requestLimit: Number(argValue("company-request-limit") ?? COMPANY_REQUEST_LIMIT),
          });
          result = await crawler.crawl({ only });
        } catch (error) {
          // Keep the requests/diag actually spent: filing requests=0 hid
          // how far the crawl got (birdman Invalid URL, 2026-12-27).
          result = {
            brand: [],
            announcements: [],
            announcementSource: null,
            businessDetail: [],
            requests: crawler?.requests ?? 0,
            ...(crawler ? { diag: crawler.budgetDiag() } : {}),
            note: String(error).slice(0, 120),
          };
        }
        crawled += 1;
        if (result.note === "blocked") blocked += 1;
        if (shouldPreserveCache(existing, result)) {
          preserved += 1;
        } else if (only === "business-detail" && existing) {
          // A business-only crawl must not erase the brand/announcement layers
          // an earlier full crawl put in this cache entry.
          writeFileSync(
            cachePath,
            JSON.stringify({
              ...existing,
              businessDetail: result.businessDetail,
              businessFetchedAt: todayJst(),
              requests: result.requests,
              note: result.note,
            }),
          );
        } else {
          writeFileSync(
            cachePath,
            JSON.stringify({
              id: entry.id,
              url: entry.url,
              fetchedAt: todayJst(),
              businessFetchedAt: todayJst(),
              ...result,
            }),
          );
        }
        done += 1;
        if (done % 100 === 0) console.error(`${done}/${entries.length}`);
      }
    }
    await Promise.all(Array.from({ length: concurrency }, worker));
    console.error(`crawled ${crawled}, preserved ${preserved}, blocked ${blocked}`);
    if (cacheOnly) {
      // Acquisition run (GitHub Actions): per-company cache files are the
      // artifact; committed data is regenerated later, after review, from the
      // merged cache. Nothing under src/data is written here.
      let withBusiness = 0;
      const notes = {};
      for (const entry of entries) {
        const cached = readJsonIfExists(join(CACHE_DIR, `${entry.id}.json`));
        if (!cached) continue;
        if ((cached.businessDetail?.length ?? 0) > 0) withBusiness += 1;
        const note = cached.note ?? "ok";
        notes[note] = (notes[note] ?? 0) + 1;
      }
      console.log(
        JSON.stringify({ cacheOnly: true, selected: entries.length, crawled, preserved, blocked, withBusiness, notes }),
      );
      return;
    }
  }

  // Regenerate from the whole cache, restricted to companies still in websites.json.
  // A cache covering only a fraction of the register (fresh worktree, wrong cache dir)
  // would collapse both layers, so it is refused before anything is written.
  const cacheFiles = readdirSync(CACHE_DIR).filter((f) => f.endsWith(".json"));
  const brandCompanies = {};
  const announcementCompanies = {};
  const businessCompanies = {};
  let rssCount = 0;
  let irCount = 0;
  let cacheCovered = 0;
  for (const file of cacheFiles.sort()) {
    const cached = JSON.parse(readFileSync(join(CACHE_DIR, file), "utf8"));
    if (!websiteIds.has(cached.id)) continue;
    cacheCovered += 1;
    const usableBrand = (cached.brand ?? []).filter((item) => isUsableCatalogTitle(item.title));
    if (usableBrand.length >= 3) brandCompanies[cached.id] = usableBrand;
    if (cached.announcements?.length >= 3) {
      announcementCompanies[cached.id] = {
        source: cached.announcementSource,
        items: cached.announcements.map((item) => ({ ...item, title: cleanHeadline(item.title) })),
      };
      if (cached.announcementSource === "rss") rssCount += 1;
      else irCount += 1;
    }
    const businessPages = normalizeBusinessDetail(cached.businessDetail ?? []);
    if (businessPages.length >= 1) {
      businessCompanies[cached.id] = {
        fetchedAt: cached.businessFetchedAt ?? cached.fetchedAt,
        pages: businessPages,
      };
    }
  }

  // Entries added from an acquisition run elsewhere (--add-missing) are not in this machine's cache. No cache is no
  // evidence that the page is gone, so they stay as committed (JCE-352).
  const cachedIds = new Set(cacheFiles.map((f) => f.replace(/\.json$/, "")));
  for (const [id, entry] of Object.entries(readBusinessDetail()?.companies ?? {})) {
    if (!cachedIds.has(id)) businessCompanies[id] = entry;
  }

  const brandPath = join(process.cwd(), "src/data/brand-catalog.json");
  const announcementsPath = join(process.cwd(), "src/data/announcements.json");
  const previousBrand = readJsonIfExists(brandPath);
  const previousAnnouncements = readJsonIfExists(announcementsPath);
  const previousBusiness = readBusinessDetail();
  const partial = process.argv.includes("--partial");
  if (partial) {
    const cached = new Map(cacheFiles.map((f) => JSON.parse(readFileSync(join(CACHE_DIR, f), "utf8"))).filter((c) => websiteIds.has(c.id)).map((c) => [c.id, c]));
    const replace = (target, previous) => {
      const merged = carryUnread(previous?.companies ?? {}, target, cached);
      for (const id of Object.keys(target)) delete target[id];
      Object.assign(target, merged);
    };
    replace(brandCompanies, previousBrand);
    replace(announcementCompanies, previousAnnouncements);
    replace(businessCompanies, previousBusiness);
    crawled = cached.size;
    blocked = [...cached.values()].filter((c) => c.note === "blocked").length;
  }
  const plan = planOfficialSiteUpdate(
    only !== "both" && only !== "brand"
      ? { companies: brandCompanies }
      : previousBrand,
    only !== "both" && only !== "announcements"
      ? { companies: announcementCompanies }
      : previousAnnouncements,
    brandCompanies,
    announcementCompanies,
    {
      force: process.argv.includes("--force-write"),
      previousBusiness:
        only !== "both" && only !== "business-detail"
          ? { companies: businessCompanies }
          : previousBusiness,
      businessCompanies,
    },
  );
  let refused = plan.refused;
  if (!refused && !partial && cacheCovered < websiteIds.size * 0.9) {
    refused = `cache covers ${cacheCovered}/${websiteIds.size} registered websites`;
  }
  // Many hosts blocking at once means our egress is being rate-limited, not that the
  // companies changed: refuse the write and keep the committed data (429 hard stop).
  if (!refused && crawled >= 50 && blocked > crawled * 0.1) {
    refused = `blocked ${blocked}/${crawled} crawled companies (egress rate limit suspected)`;
  }

  // Many refusals at once are about the runner's address, not about the sites: those are not put on the list.
  const excludePath = argValue("exclude-file");
  if (partial && !refused && excludePath) recordBlocked(excludePath, cacheFiles.map((f) => JSON.parse(readFileSync(join(CACHE_DIR, f), "utf8"))).filter((c) => c.note === "blocked").map((c) => c.id));

  const { writeBrand, writeAnnouncements, writeBusiness, ...summary } = plan;
  console.log(
    JSON.stringify({
      ...summary,
      refused,
      dryRun,
      crawled,
      preserved,
      blocked,
      cacheCovered,
      websites: websiteIds.size,
      rss: rssCount,
      irPage: irCount,
      generatedAt:
        plan.changed && !refused && !dryRun
          ? todayJst()
          : (previousAnnouncements?.generatedAt ?? previousBrand?.generatedAt ?? null),
    }),
  );
  if (refused) {
    throw new Error(`refusing to write official-site data: ${refused}`);
  }
  if (dryRun || !plan.changed) {
    console.error(
      dryRun
        ? "dry-run: nothing crawled, nothing written"
        : "unchanged: official-site data files not rewritten",
    );
    return;
  }
  const today = todayJst();
  if (writeBrand && (only === "both" || only === "brand")) {
    writeJsonAtomic(brandPath, {
      source:
        "各社の公式サイト（sitemap.xmlと各ページのOGP）。公式サイト記載であり、日本企業百科事典による検証は行っていない",
      generatedAt: today,
      companies: brandCompanies,
    });
  }
  if (writeAnnouncements && (only === "both" || only === "announcements")) {
    writeJsonAtomic(announcementsPath, {
      source:
        "各社の公式サイト（自社RSSまたはIR・ニュースページ）。見出し・日付・リンクのみで、本文は取得していない。日本企業百科事典による検証は行っていない",
      generatedAt: today,
      companies: announcementCompanies,
    });
  }
  if (writeBusiness && (only === "both" || only === "business-detail")) {
    writeBusinessDetail(businessCompanies, today);
  }
  console.error(
    `wrote brand-catalog: ${Object.keys(brandCompanies).length} companies, ` +
      `announcements: ${Object.keys(announcementCompanies).length} companies (rss ${rssCount}, ir-page ${irCount}), ` +
      `business-detail: ${Object.keys(businessCompanies).length} companies`,
  );
}

if (
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].split("/").pop())
) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
