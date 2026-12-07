/**
 * 公式サイト由来の情報 (JCE-227): the brand/service catalog (stage 2) and the company-announcement
 * headlines (stage 3) for the company page, collected from each company's own website only —
 * the address registered in src/data/websites.json from its securities report.
 *
 * Stage 2 (brand catalog): sitemap.xml (robots.txt Sitemap lines first, index sitemaps followed)
 * → URLs under a business path (/business/ /service/ /products/ /brand/ and plurals) → each page's
 * og:title / og:description, stored verbatim as 公式サイト記載. og:image is never fetched or shown.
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
 * and a 403/429 stops that company. Per-company results are cached under.cache/official-site/ so a
 * re-run resumes instead of re-crawling; --force ignores the cache.
 *
 * Usage: node scripts/pipeline/official-site.mjs [--only brand|announcements|both]
 * [--ids id,id] [--limit N] [--concurrency 6] [--force]
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { spawn } from "node:child_process";

export const USER_AGENT =
  "Mozilla/5.0 (compatible; KigyoHyakkaBot/1.0; +https://kigyo-hyakka.com/)";
const CACHE_DIR = join(process.cwd(), ".cache", "official-site");
const REQUEST_PAUSE_MS = 200;
const TIMEOUT_MS = 20000;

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
};

export function decodeEntities(text) {
  return String(text ?? "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) =>
      String.fromCodePoint(parseInt(h, 16)),
    )
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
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
  for (const rawLine of String(text ?? "").split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon < 0) continue;
    const field = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (field === "user-agent") {
      applies =
        value === "*" ||
        value.toLowerCase() === "kigyo hyakkabot" ||
        value.toLowerCase() === "kigyo hyakka bot" ||
        value.toLowerCase() === "kigyo hyakkabot/1.0";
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
    metaContent(head, "og:description") ?? metaContent(head, "description");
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
    /<a\s[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
  )) {
    const text = cleanText(match[2]);
    if (!text) continue;
    try {
      anchors.push({
        url: new URL(decodeEntities(match[1]), baseUrl).href,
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
async function fetchRaw(url, maxBytes) {
  if (process.env.OFFICIAL_SITE_TRANSPORT === "curl") {
    return new Promise((resolve) => {
      const child = spawn("curl", [
        "-sS",
        "-L",
        "--max-redirs",
        "5",
        "--max-time",
        String(Math.ceil(TIMEOUT_MS / 1000)),
        "-A",
        USER_AGENT,
        "-H",
        "accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5",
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
      },
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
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
    finalUrl: response.url,
    contentType: response.headers.get("content-type"),
    buffer: Buffer.concat(chunks.map((c) => Buffer.from(c))),
  };
}

class CompanyCrawler {
  constructor(siteUrl) {
    this.site = new URL(siteUrl);
    this.disallow = [];
    this.allow = [];
    this.blocked = false;
    this.requests = 0;
  }

  async fetchText(url, maxBytes = 2_000_000) {
    if (this.blocked) return null;
    const target = new URL(url);
    if (!robotsAllows(this.disallow, target.pathname, this.allow)) return null;
    if (this.requests > 0)
      await new Promise((r) => setTimeout(r, REQUEST_PAUSE_MS));
    this.requests += 1;
    const fetched = await fetchRaw(target.href, maxBytes);
    if (!fetched) return null;
    if (fetched.status === 403 || fetched.status === 429) {
      this.blocked = true;
      return null;
    }
    if (fetched.status < 200 || fetched.status >= 300) return null;
    return {
      text: decodeBody(fetched.buffer, fetched.contentType),
      finalUrl: fetched.finalUrl,
    };
  }

  async crawl() {
    const result = {
      brand: [],
      announcements: [],
      announcementSource: null,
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
    if (!top) {
      result.note = this.blocked ? "blocked" : "top-unreachable";
      result.requests = this.requests;
      return result;
    }
    const baseUrl = top.finalUrl;

    // Stage 2: sitemap → business-path URLs → OGP cards.
    const sitemapUrls = [];
    const sitemapQueue = [
      ...parsed.sitemaps,
      new URL("/sitemap.xml", baseUrl).href,
      new URL("/sitemap_index.xml", baseUrl).href,
      new URL("/wp-sitemap.xml", baseUrl).href,
    ];
    const visitedSitemaps = new Set();
    let childBudget = 6;
    while (sitemapQueue.length > 0 && sitemapUrls.length === 0) {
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
              return sameHost(new URL(u).hostname, this.site.hostname);
            } catch {
              return false;
            }
          })
          .sort((a, b) => {
            const hint = (u) =>
              /business|service|product|brand/i.test(u) ? 0 : 1;
            return hint(a) - hint(b);
          })
          .slice(0, childBudget);
        childBudget -= children.length;
        sitemapQueue.unshift(...children);
      } else {
        sitemapUrls.push(...locs);
      }
      if (visitedSitemaps.size >= 10) break;
    }

    const candidates = catalogCandidates(sitemapUrls, baseUrl, 12);
    result.diag = {
      sitemapUrls: sitemapUrls.length,
      candidates: candidates.length,
    };
    const seenTitles = new Set();
    for (const candidate of candidates) {
      if (result.brand.length >= 9) break;
      const page = await this.fetchText(candidate.url, 384_000);
      if (!page) continue;
      if (!sameHost(new URL(page.finalUrl).hostname, this.site.hostname))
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
    const advertised = feedLinks(top.text, baseUrl);
    if (advertised.length === 0 && /wp-content|wp-includes/.test(top.text))
      advertised.push(new URL("/feed/", baseUrl).href);
    for (const feedUrl of advertised.slice(0, 2)) {
      const feed = await this.fetchText(feedUrl, 2_000_000);
      if (!feed) continue;
      const items = parseFeed(feed.text, feed.finalUrl).filter((item) =>
        sameHost(new URL(item.url).hostname, this.site.hostname),
      );
      const selected = selectAnnouncements(items, { today });
      if (selected.length > 0) {
        result.announcements = selected;
        result.announcementSource = "rss";
        break;
      }
    }
    if (result.announcements.length === 0) {
      for (const irUrl of irCandidates(top.text, baseUrl).slice(0, 2)) {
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

    result.requests = this.requests;
    return result;
  }
}

// ---------------------------------------------------------------------------

function argValue(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : null;
}

async function main() {
  const only = argValue("only") ?? "both";
  const limit = Number(argValue("limit") ?? Infinity);
  const concurrency = Number(argValue("concurrency") ?? 6);
  const force = process.argv.includes("--force");
  const idsArg = argValue("ids");

  const websites = JSON.parse(
    readFileSync(join(process.cwd(), "src/data/websites.json"), "utf8"),
  );
  let entries = Object.entries(websites.companies).map(([id, w]) => ({
    id,
    url: w.url,
  }));
  if (idsArg) {
    const wanted = new Set(idsArg.split(","));
    entries = entries.filter((e) => wanted.has(e.id));
  }
  entries = entries.slice(0, limit);
  mkdirSync(CACHE_DIR, { recursive: true });

  let done = 0;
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
      try {
        const result = await new CompanyCrawler(entry.url).crawl();
        writeFileSync(
          cachePath,
          JSON.stringify({ id: entry.id, url: entry.url, ...result }),
        );
      } catch (error) {
        writeFileSync(
          cachePath,
          JSON.stringify({
            id: entry.id,
            url: entry.url,
            brand: [],
            announcements: [],
            announcementSource: null,
            requests: 0,
            note: String(error).slice(0, 120),
          }),
        );
      }
      done += 1;
      if (done % 100 === 0) console.log(`${done}/${entries.length}`);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  console.log(`crawled ${done}/${entries.length}`);

  const today = new Date().toISOString().slice(0, 10);
  const brandCompanies = {};
  const announcementCompanies = {};
  let rssCount = 0;
  let irCount = 0;
  for (const file of readdirSync(CACHE_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort()) {
    const cached = JSON.parse(readFileSync(join(CACHE_DIR, file), "utf8"));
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
  }
  if (only === "brand" || only === "both") {
    writeFileSync(
      join(process.cwd(), "src/data/brand-catalog.json"),
      JSON.stringify(
        {
          source:
            "各社の公式サイト（sitemap.xmlと各ページのOGP）。公式サイト記載であり、日本企業百科事典による検証は行っていない",
          generatedAt: today,
          companies: brandCompanies,
        },
        null,
        1,
      ) + "\n",
    );
    console.log(
      `brand-catalog: ${Object.keys(brandCompanies).length} companies`,
    );
  }
  if (only === "announcements" || only === "both") {
    writeFileSync(
      join(process.cwd(), "src/data/announcements.json"),
      JSON.stringify(
        {
          source:
            "各社の公式サイト（自社RSSまたはIR・ニュースページ）。見出し・日付・リンクのみで、本文は取得していない。日本企業百科事典による検証は行っていない",
          generatedAt: today,
          companies: announcementCompanies,
        },
        null,
        1,
      ) + "\n",
    );
    console.log(
      `announcements: ${Object.keys(announcementCompanies).length} companies (rss ${rssCount}, ir-page ${irCount})`,
    );
  }
}

if (
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].split("/").pop())
) {
  await main();
}
