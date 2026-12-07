import { describe, expect, it } from "vitest";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import {
  catalogCandidates,
  cleanHeadline,
  extractIrItems,
  feedLinks,
  parseFeed,
  parseOgp,
  parseRobots,
  robotsAllows,
  selectAnnouncements,
  trimTitleBreadcrumb,
} from "../scripts/pipeline/official-site.mjs";
import brandCatalogJson from "@/data/brand-catalog.json";
import announcementsJson from "@/data/announcements.json";
import { announcementsSchema, brandCatalogSchema, parseContent } from "@/lib/content/schemas";

/**
 * 公式サイト由来の情報 (JCE-227): stage 2 brand catalog and stage 3 announcement headlines, both
 * from the company's own website only. The pure helpers keep other companies' pages, navigation
 * labels and category links out, and the committed catalog stays attached to real entries.
 */

describe("parseRobots / robotsAllows", () => {
  it("collects Disallow for * and Sitemap lines, and honours the prefixes", () => {
    const robots = parseRobots(
      "User-agent: *\nDisallow: /private/\n\nUser-agent: OtherBot\nDisallow: /all/\n\nSitemap: https://example.co.jp/sitemap.xml\n",
    );
    expect(robots.sitemaps).toEqual(["https://example.co.jp/sitemap.xml"]);
    expect(robotsAllows(robots.disallow, "/private/page")).toBe(false);
    expect(robotsAllows(robots.disallow, "/business/item")).toBe(true);
    expect(robotsAllows(robots.disallow, "/all/page")).toBe(true);
  });

  it("treats /*.exe$ as an extension rule, not a whole-site block (aiphone regression)", () => {
    const robots = parseRobots(
      "User-agent: *\nDisallow: /*.exe$\nDisallow: /*?s=*\nDisallow: /ir/news.html\nAllow: /ir/news.html\n",
    );
    expect(robotsAllows(robots.disallow, "/", robots.allow)).toBe(true);
    expect(robotsAllows(robots.disallow, "/products/item/", robots.allow)).toBe(true);
    expect(robotsAllows(robots.disallow, "/files/setup.exe", robots.allow)).toBe(false);
    expect(robotsAllows(robots.disallow, "/ir/news.html", robots.allow)).toBe(true);
  });
});

describe("catalogCandidates", () => {
  it("keeps same-host item pages under business paths and drops indexes, news and other hosts", () => {
    const candidates = catalogCandidates(
      [
        "https://example.co.jp/business/",
        "https://example.co.jp/business/energy/",
        "https://example.co.jp/products/widget/",
        "https://example.co.jp/brand/alpha/",
        "https://example.co.jp/news/2026/release/",
        "https://example.co.jp/en/products/widget/",
        "https://other.example.com/products/widget/",
        "https://example.co.jp/service/plan/?utm=1",
        "https://example.co.jp/service/plan/",
      ],
      "https://example.co.jp/",
    );
    expect(candidates.map((c: { url: string }) => c.url).sort()).toEqual([
      "https://example.co.jp/brand/alpha/",
      "https://example.co.jp/business/energy/",
      "https://example.co.jp/products/widget/",
      "https://example.co.jp/service/plan/",
    ]);
  });
});

describe("parseOgp / trimTitleBreadcrumb", () => {
  it("reads og:title and og:description and drops the breadcrumb tail", () => {
    const ogp = parseOgp(
      '<meta property="og:title" content="アルファ | ブランド紹介 | 株式会社サンプル">' +
        '<meta property="og:description" content="アルファの説明文です。">' +
        '<meta property="og:site_name" content="株式会社サンプル">',
    );
    expect(ogp).toEqual({ title: "アルファ", description: "アルファの説明文です。" });
    expect(trimTitleBreadcrumb("株式会社サンプル | ベータ", null)).toBe("ベータ");
    expect(trimTitleBreadcrumb("ガンマ", null)).toBe("ガンマ");
  });
});

describe("feedLinks / parseFeed", () => {
  it("prefers an IR feed over the comments feed and parses items verbatim", () => {
    const feeds = feedLinks(
      '<link rel="alternate" type="application/rss+xml" href="/comments/feed/">' +
        '<link rel="alternate" type="application/rss+xml" href="/ir/feed/">',
      "https://example.co.jp/",
    );
    expect(feeds[0]).toBe("https://example.co.jp/ir/feed/");
    const items = parseFeed(
      "<rss><channel><item><title>新製品を発売しました</title><link>https://example.co.jp/news/1</link>" +
        "<pubDate>Mon, 01 Dec 2026 09:00:00 +0900</pubDate></item></channel></rss>",
      "https://example.co.jp/ir/feed/",
    );
    expect(items).toEqual([{ title: "新製品を発売しました", url: "https://example.co.jp/news/1", date: "2026-12-01" }]);
  });
});

describe("extractIrItems / cleanHeadline", () => {
  it("pairs one date with its headline and drops category labels repeated under several dates", () => {
    const html =
      "<ul>" +
      '<li>2026/12/01 <a href="/news/">ニュースリリース</a> <a href="/news/1">新製品を発売しました</a></li>' +
      '<li>2026/11/15 <a href="/news/">ニュースリリース</a> <a href="/news/2">他社と提携しました</a></li>' +
      '<li>2026/11/01 <a href="/news/3">お知らせ 2026.11.01 冬季休業のお知らせ</a></li>' +
      "</ul>";
    const items = extractIrItems(html, "https://example.co.jp/ir/");
    expect(items.map((i: { title: string }) => i.title)).toEqual([
      "新製品を発売しました",
      "他社と提携しました",
      "冬季休業のお知らせ",
    ]);
    expect(cleanHeadline("NEWS 2027年3月期 第2四半期決算短信")).toBe("2027年3月期 第2四半期決算短信");
  });
});

describe("selectAnnouncements", () => {
  const item = (date: string, title = "発表の見出しです") => ({ date, title, url: "https://example.co.jp/" + date });
  it("requires at least three fresh items and caps the list", () => {
    expect(selectAnnouncements([item("2026-12-01"), item("2026-11-01")], { today: "2026-12-07" })).toEqual([]);
    expect(
      selectAnnouncements([item("2025-01-01"), item("2024-12-01"), item("2024-11-01")], { today: "2026-12-07" }),
    ).toEqual([]);
    const many = Array.from({ length: 12 }, (_, i) => item(`2026-${String(12 - i).padStart(2, "0")}-01`, `見出し${i}番目の発表`));
    expect(selectAnnouncements(many, { today: "2026-12-07" })).toHaveLength(8);
  });
});

describe("src/data/brand-catalog.json", () => {
  const data = parseContent(brandCatalogSchema, brandCatalogJson, "src/data/brand-catalog.json");
  const knownIds = new Set(
    readdirSync(join(process.cwd(), "src", "data", "companies"))
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.slice(0, -5)),
  );

  it("attaches catalog pages only to registered companies, three to nine each, no repeated page or title", () => {
    for (const [companyId, items] of Object.entries(data.companies)) {
      expect(knownIds.has(companyId), companyId).toBe(true);
      expect(items.length).toBeGreaterThanOrEqual(3);
      expect(items.length).toBeLessThanOrEqual(9);
      expect(new Set(items.map((i) => i.url)).size).toBe(items.length);
      expect(new Set(items.map((i) => i.title)).size).toBe(items.length);
    }
  });
});

describe("src/data/announcements.json", () => {
  const data = parseContent(announcementsSchema, announcementsJson, "src/data/announcements.json");
  const knownIds = new Set(
    readdirSync(join(process.cwd(), "src", "data", "companies"))
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.slice(0, -5)),
  );

  it("attaches headlines only to registered companies, three to eight each, newest first", () => {
    for (const [companyId, entry] of Object.entries(data.companies)) {
      expect(knownIds.has(companyId), companyId).toBe(true);
      expect(entry.items.length).toBeGreaterThanOrEqual(3);
      expect(entry.items.length).toBeLessThanOrEqual(8);
      const dates = entry.items.map((i) => i.date);
      expect(dates).toEqual([...dates].sort().reverse());
    }
  });
});
