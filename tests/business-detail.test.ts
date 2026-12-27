import { describe, expect, it, vi } from "vitest";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import {
  businessDetailCandidates,
  businessPageTitle,
  extractBusinessBody,
  isBusinessDetailUrl,
  isDatedPage,
  normalizeBusinessDetail,
  planOfficialSiteUpdate,
  addMissingBusinessDetail,
  selectMissingBusinessDetailEntries,
  shouldPreserveCache,
  usableDescriptionParagraph,
  businessPdfCandidates,
  businessSitemapScore,
  extractPdfParagraphs,
  sitemapChildScore,
  parseRobots,
  sameSiteDomain,
  safeUrl,
  extractRscParagraphs,
  companyNameConfirmed,
  CompanyCrawler,
} from "../scripts/pipeline/official-site.mjs";
import { selectWeeklyIds } from "../scripts/pipeline/official-site-weekly.mjs";
import { businessDetailJson } from "@/lib/business-detail-data";
import { businessDetailSchema, parseContent } from "@/lib/content/schemas";
import { businessIconFor } from "@/components/company/business-detail";

/**
 * 事業の詳細（公式サイト）(JCE-274): business pages quoted verbatim from the
 * company's own website, capped and deduplicated, kept apart from the
 * filing-verified sections. The pure helpers keep navigation, boilerplate
 * and other companies' pages out; the committed layer stays attached to
 * real entries within the display caps.
 */

const para = (n: number, chars = 200) =>
  `事業${n}の説明です。` + "あ".repeat(Math.max(0, chars - 10));

describe("extractBusinessBody", () => {
  it("leaves out news lines, cookie notices and contact addresses, and decodes ¥ and → (JCE-361)", () => {
    const line = (s: string) => `<p>${s}</p>`;
    const html = `<main>${line("2026.12.22 使用部品変更のお知らせ 対象：丸形LED表示灯と丸形防水LED表示灯の全機種について、部品を変更します。")}${line("当ウェブサイトでは、サイトの利便性向上のためにクッキーを利用しています。引き続き閲覧する場合は利用に同意したものとします。")}${line("ご注文の受付はメールでも承ります。担当者の折り返しをお待ちください。 order@example.co.jp までご連絡ください。")}${line("建設中のマンションを、上層階&rarr;中層階&rarr;下層階の順に見学できます。基本料金は&yen;748で、2026年7月から始めたサービスです。")}</main>`;
    expect(extractBusinessBody(html).paragraphs).toEqual(["建設中のマンションを、上層階→中層階→下層階の順に見学できます。基本料金は¥748で、2026年7月から始めたサービスです。"]);
  });

  it("reads headings and paragraphs from main, dropping nav, footer and boilerplate", () => {
    const html =
      "<header><h1>ヘッダー見出し</h1></header><nav><p>" +
      para(0) +
      "</p></nav><main><h1>物流カンパニー</h1><h2>倉庫事業</h2><p>" +
      para(1) +
      "</p><p>Cookieの利用について同意する場合はこちらをご覧ください。詳しくはプライバシーポリシーを確認してください。</p><p>短い文。</p></main><footer><p>" +
      para(2) +
      "</p></footer>";
    const { headings, paragraphs } = extractBusinessBody(html);
    expect(headings).toEqual(["物流カンパニー", "倉庫事業"]);
    expect(paragraphs).toHaveLength(1);
    expect(paragraphs[0]).toContain("事業1の説明です");
  });

  it("drops paragraphs that are mostly not Japanese", () => {
    const html =
      "<main><h1>Business</h1><p>" +
      "This paragraph is written entirely in English and carries no Japanese text at all, so it is not quoted.".repeat(2) +
      "</p></main>";
    expect(extractBusinessBody(html).paragraphs).toEqual([]);
  });
});

describe("businessDetailCandidates / isBusinessDetailUrl", () => {
  it("prefers top-page index links, then sitemap business paths, then probes", () => {
    const top =
      '<a href="/business/">事業紹介</a><a href="/ir/">IR情報</a><a href="/company/">会社情報</a>';
    const candidates = businessDetailCandidates(top, "https://example.co.jp/", [
      "https://example.co.jp/business/logistics/",
      "https://example.co.jp/news/2026/release/",
      "https://other.example.com/business/x/",
      "https://example.co.jp/en/business/global/",
    ]);
    expect(candidates[0]).toEqual({ url: "https://example.co.jp/business/", probe: false });
    expect(candidates.map((c: { url: string }) => c.url)).toContain(
      "https://example.co.jp/business/logistics/",
    );
    expect(candidates.map((c: { url: string }) => c.url)).not.toContain(
      "https://example.co.jp/news/2026/release/",
    );
    expect(candidates.some((c: { probe: boolean }) => c.probe)).toBe(true);
  });

  it("rejects IR, recruiting and English paths", () => {
    expect(isBusinessDetailUrl("https://example.co.jp/business/food/")).toBe(true);
    expect(isBusinessDetailUrl("https://example.co.jp/ir/business/")).toBe(false);
    expect(isBusinessDetailUrl("https://example.co.jp/en/products/x/")).toBe(false);
    expect(isBusinessDetailUrl("https://example.co.jp/company/outline/")).toBe(false);
  });
});

describe("normalizeBusinessDetail", () => {
  it("caps pages, headings, paragraphs and paragraph length, and dedupes within the company", () => {
    const shared = para(99, 300);
    const pages = Array.from({ length: 8 }, (_, i) => ({
      url: `https://example.co.jp/business/${i}/`,
      title: `事業${i}`,
      headings: Array.from({ length: 9 }, (_, j) => `見出し${j}`),
      paragraphs: [shared, para(i, 900), para(100 + i), para(200 + i), para(300 + i)],
    }));
    const kept = normalizeBusinessDetail(pages);
    expect(kept.length).toBeLessThanOrEqual(6);
    for (const page of kept) {
      expect(page.headings.length).toBeLessThanOrEqual(6);
      expect(page.paragraphs.length).toBeLessThanOrEqual(4);
      for (const p of page.paragraphs) expect(p.length).toBeLessThanOrEqual(421);
    }
    const all = kept.flatMap((p: { paragraphs: string[] }) => p.paragraphs);
    expect(all.filter((p: string) => p === shared)).toHaveLength(1);
    expect(all.some((p: string) => p.endsWith("…"))).toBe(true);
    expect(all.join("").length).toBeLessThanOrEqual(6000 + 421);
  });

  it("leaves out news and notices, keeps businesses whose path only looks like it (JCE-361)", () => {
    const at = (path: string, title = "製品情報") => isDatedPage({ url: `https://example.co.jp${path}`, title });
    expect(at("/404.html")).toBe(true);
    expect(at("/product/x", "ご指定のページが見つかりません")).toBe(true);
    for (const path of ["/news-cat/product-info/", "/news/2016/05/businessshow/", "/newstopic/", "/service/topics/2025/", "/press_release/", "/blog/1/"]) expect(at(path)).toBe(true);
    for (const path of ["/product/paper/newspaper/", "/products/press_systems/", "/business/information/", "/products/column/"]) expect(at(path)).toBe(false);
    expect(at("/information/business_2022/", "年末年始休業のご案内")).toBe(true);
  });

  it("decodes entities left in text already read", () => {
    const [page] = normalizeBusinessDetail([{ url: "https://example.co.jp/business/", title: "A&middot;B", headings: [], paragraphs: [`&ldquo;使う&rdquo;${para(1)}`] }]);
    expect(page!.title).toBe("A·B");
    expect(page!.paragraphs[0]).toContain("“使う”");
  });

  it("drops pages with too little body and repeated titles", () => {
    const kept = normalizeBusinessDetail([
      { url: "https://example.co.jp/business/a/", title: "薄い事業", headings: [], paragraphs: [para(1, 60)] },
      { url: "https://example.co.jp/business/b/", title: "厚い事業", headings: [], paragraphs: [para(2, 300)] },
      { url: "https://example.co.jp/business/c/", title: "厚い事業", headings: [], paragraphs: [para(3, 300)] },
    ]);
    expect(kept.map((p: { title: string }) => p.title)).toEqual(["厚い事業"]);
  });
});

describe("businessPageTitle / quality gates", () => {
  it("keeps the business part of an official page title", () => {
    expect(businessPageTitle("半導体関連事業 – A&D HOLON Holdings Company, Limited")).toBe("半導体関連事業");
    expect(businessPageTitle("アクモス株式会社 / 製品・サービス")).toBe("製品・サービス");
    expect(businessPageTitle("物流カンパニー")).toBe("物流カンパニー");
  });

  it("drops mojibake, boilerplate headings and same-body pages", () => {
    const kept = normalizeBusinessDetail([
      {
        url: "https://example.co.jp/business/a/",
        title: "物流事業 | 例示株式会社",
        headings: ["物流事業", "ニュースリリース", "壊れた�見出し"],
        paragraphs: [para(1, 300), "壊れた�段落です。" + "あ".repeat(100)],
      },
      {
        url: "https://example.co.jp/business/b/",
        title: "倉庫事業",
        headings: ["倉庫事業"],
        paragraphs: [para(1, 300)],
      },
    ]);
    expect(kept).toHaveLength(1);
    expect(kept[0].title).toBe("物流事業");
    expect(kept[0].headings).toEqual(["物流事業"]);
    expect(kept[0].paragraphs).toHaveLength(1);
  });
});

describe("planOfficialSiteUpdate with the business layer", () => {
  const businessOf = (ids: string[]) => ({
    companies: Object.fromEntries(
      ids.map((id) => [
        id,
        {
          fetchedAt: "2026-12-12",
          pages: [{ url: `https://${id}.example/business/`, title: id, headings: [], paragraphs: [para(1)] }],
        },
      ]),
    ),
  });
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `company-${i}`);

  it("refuses a collapse of the business layer and writes nothing", () => {
    const plan = planOfficialSiteUpdate(
      { companies: {} },
      { companies: {} },
      {},
      {},
      { previousBusiness: businessOf(ids(100)), businessCompanies: businessOf(ids(50)).companies },
    );
    expect(plan.refused).toContain("business-detail companies 100 -> 50");
    expect(plan.writeBusiness).toBe(false);
  });

  it("writes only the business layer when only it changed", () => {
    const plan = planOfficialSiteUpdate(
      { companies: {} },
      { companies: {} },
      {},
      {},
      { previousBusiness: businessOf(ids(10)), businessCompanies: businessOf(ids(11)).companies },
    );
    expect(plan.changed).toBe(true);
    expect(plan.writeBusiness).toBe(true);
    expect(plan.writeBrand).toBe(false);
    expect(plan.writeAnnouncements).toBe(false);
  });

  it("preserves a cache entry holding only business detail on a blocked refresh", () => {
    expect(
      shouldPreserveCache(
        { brand: [], announcements: [], businessDetail: [{}] },
        { note: "blocked" },
      ),
    ).toBe(true);
  });
});

describe("selectWeeklyIds with business detail", () => {
  it("refreshes business-displayed companies weekly", () => {
    const websiteIds = Array.from({ length: 40 }, (_, i) => `company-${i}`);
    const selection = selectWeeklyIds({
      websiteIds,
      brandIds: [],
      announcementIds: [],
      businessIds: ["company-39"],
      cachedIds: new Set(websiteIds),
      shard: 0,
      shards: 4,
    });
    expect(selection.ids).toContain("company-39");
    expect(selection.displayed).toBe(1);
  });
});

describe("businessIconFor", () => {
  it("matches generic line icons mechanically from the business name", () => {
    expect(businessIconFor("物流カンパニー")).not.toBe(businessIconFor("食品カンパニー"));
    expect(businessIconFor("情報カンパニー")).not.toBe(businessIconFor("不動産カンパニー"));
    // No keyword match falls back to the same generic mark.
    expect(businessIconFor("KSG-14")).toBe(businessIconFor("事業紹介"));
  });
});

describe("src/data/business-detail-*.json", () => {
  const data = parseContent(businessDetailSchema, businessDetailJson, "src/data/business-detail-*.json");
  const knownIds = new Set(
    readdirSync(join(process.cwd(), "src", "data", "companies"))
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.slice(0, -5)),
  );

  it("attaches pages only to registered companies, within the JCE-274 caps, no repeated page or paragraph", () => {
    for (const [companyId, entry] of Object.entries(data.companies)) {
      expect(knownIds.has(companyId), companyId).toBe(true);
      expect(entry.pages.length).toBeGreaterThanOrEqual(1);
      expect(entry.pages.length).toBeLessThanOrEqual(6);
      expect(new Set(entry.pages.map((p) => p.url)).size).toBe(entry.pages.length);
      const paragraphs = entry.pages.flatMap((p) => p.paragraphs);
      expect(new Set(paragraphs).size).toBe(paragraphs.length);
      expect(paragraphs.join("").length).toBeLessThanOrEqual(6000 + 421);
      for (const page of entry.pages) {
        expect(page.headings.length).toBeLessThanOrEqual(6);
        expect(page.paragraphs.length).toBeLessThanOrEqual(4);
        expect(page.paragraphs.join("").length).toBeGreaterThanOrEqual(120);
        for (const p of page.paragraphs) expect(p.length).toBeLessThanOrEqual(421);
      }
    }
  });
});

describe("business detail rendering", () => {
  it("band shows tiles, the unverified notice and the way in; cards quote with source and date", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { BusinessDetailBand, BusinessDetailCards, BusinessDetailNotice } = await import(
      "@/components/company/business-detail"
    );
    const detail = {
      fetchedAt: "2026-12-12",
      pages: [
        {
          url: "https://example.co.jp/business/logistics/",
          title: "物流カンパニー",
          headings: ["物流カンパニー", "倉庫事業"],
          paragraphs: [para(1, 300)],
        },
      ],
    };
    const band = renderToStaticMarkup(
      createElement(BusinessDetailBand, {
        companyId: "example",
        companyName: "サンプル",
        detail,
      }),
    );
    expect(band).toContain("物流カンパニー");
    expect(band).toContain("倉庫事業");
    expect(band).toContain("検証は行っていません");
    expect(band).toContain('href="/companies/example/business"');
    expect(band).toContain("事業の詳細を見る（1件）");

    const cards = renderToStaticMarkup(createElement(BusinessDetailCards, { detail }));
    expect(cards).toContain("01");
    expect(cards).toContain("事業1の説明です");
    expect(cards).toContain("https://example.co.jp/business/logistics/");
    expect(cards).toContain("公式サイトで詳しく見る");

    const notice = renderToStaticMarkup(
      createElement(BusinessDetailNotice, { companyName: "サンプル" }),
    );
    expect(notice).toContain("公式サイトに記載された内容の引用です");
    expect(notice).toContain("有価証券報告書の数値とは分けて読んでください");
  });
});

describe("missing-business-detail acquisition selection (Actions)", () => {
  it("selects only released companies without an entry, minus blocked, sharded", () => {
    const websites = {
      a: { url: "https://a.example/" },
      b: { url: "https://b.example/" },
      c: { url: "https://c.example/" },
      d: { url: "https://d.example/" },
    };
    const entries = selectMissingBusinessDetailEntries(
      websites,
      { a: { pages: [] } },
      {
        extraCompanies: { e: { url: "https://e.example/" } },
        excludeIds: new Set(["c"]),
        releasedIds: new Set(["a", "b", "c", "e"]),
      },
    );
    expect(entries.map((e) => e.id)).toEqual(["b", "e"]);
    const shard = selectMissingBusinessDetailEntries(websites, {}, {
      shard: { i: 1, n: 2 },
    });
    expect(shard.map((e) => e.id)).toEqual(["b", "d"]);
  });

  it("adds only what is missing, and a candidate address only when its pages name the company", () => {
    const body = "精密部品の設計から量産までを国内の工場で一貫して行い、自動車と医療機器の会社に納めています。".repeat(4);
    const page = (title: string) => [{ url: "https://x.example/business/", title, headings: [title], paragraphs: [body] }];
    const previous = { a: { fetchedAt: "2026-12-01", pages: page("前からある") } };
    const result = addMissingBusinessDetail(
      previous,
      [
        { id: "a", fetchedAt: "2026-12-25", businessDetail: page("別の内容") },
        { id: "b", fetchedAt: "2026-12-25", businessDetail: page("事業紹介") },
        { id: "c", fetchedAt: "2026-12-25", businessDetail: page("事業紹介｜(株)シー精工") },
        { id: "d", fetchedAt: "2026-12-25", businessDetail: page("事業紹介｜別の会社") },
        { id: "e", fetchedAt: "2026-12-25", businessDetail: [], note: "blocked" },
        { id: "gone", fetchedAt: "2026-12-25", businessDetail: page("事業紹介") },
      ],
      {
        companyNames: new Map([["a", ["エー"]], ["b", ["ビー"]], ["c", ["シー精工", "株式会社シー精工"]], ["d", ["ディー精工"]], ["e", ["イー"]]]),
        candidateIds: new Set(["c", "d"]),
      },
    );
    expect(result.added).toEqual(["b", "c"]);
    expect(result.unconfirmed).toEqual(["d"]);
    expect(result.blocked).toEqual(["e"]);
    expect(result.companies.a).toBe(previous.a);
  });

  it("accepts a Japanese og:description as fallback paragraph, rejects boilerplate", () => {
    const good = "当社は物流事業と倉庫事業を中心に、全国の拠点で保管・配送・流通加工を一体で提供しています。" .repeat(2);
    expect(usableDescriptionParagraph(good)).toContain("物流事業");
    expect(usableDescriptionParagraph("Cookieの利用について同意する場合はこちらをご覧ください。詳しくはプライバシーポリシーを確認してください。".repeat(2))).toBeNull();
    expect(usableDescriptionParagraph("短い説明です。")).toBeNull();
  });

  it("recognises solution/jigyo path segments as business pages", () => {
    expect(isBusinessDetailUrl("https://example.co.jp/solutions/logistics/")).toBe(true);
    expect(isBusinessDetailUrl("https://example.co.jp/jigyo/")).toBe(true);
    expect(isBusinessDetailUrl("https://example.co.jp/ir/solutions/")).toBe(false);
  });
});

describe("business-detail candidates under company/profile parents (JCE-432)", () => {
  it("accepts business pages kept under /company/ /about/ /profile/", () => {
    expect(isBusinessDetailUrl("https://example.co.jp/company/business/")).toBe(true);
    expect(isBusinessDetailUrl("https://example.co.jp/profile/segment/")).toBe(true);
    expect(isBusinessDetailUrl("https://example.co.jp/about/division/retail/")).toBe(true);
    expect(isBusinessDetailUrl("https://example.co.jp/profile/")).toBe(false);
    expect(isBusinessDetailUrl("https://example.co.jp/ir/business/")).toBe(false);
    expect(isBusinessDetailUrl("https://example.co.jp/news/business/")).toBe(false);
  });

  it("finds a 事業内容 index link under /profile/ from the top page", () => {
    const top = `<a href="/profile/biz_and_network/index.html">事業内容</a>`;
    const candidates = businessDetailCandidates(top, "https://example.co.jp/", []);
    expect(candidates[0]).toEqual({
      url: "https://example.co.jp/profile/biz_and_network/index.html",
      probe: false,
    });
  });

  it("reads table-cell body text as paragraphs", () => {
    const cell = "個人のお客さまを一体で所管し、リアルとデジタルの各チャネルを通じてお客さまとの接点を広げ、生涯提供価値と顧客基盤を最大化していきます。";
    const { paragraphs } = extractBusinessBody(
      `<main><table><tr><td>リテール事業本部</td><td>${cell}</td></tr></table></main>`,
    );
    expect(paragraphs).toContain(cell);
  });
});

describe("business-detail fill v2", () => {
  it("recognises compound and Japanese business path segments", () => {
    expect(isBusinessDetailUrl("https://example.co.jp/business-introduction/")).toBe(true);
    expect(isBusinessDetailUrl("https://example.co.jp/company/jigyo-naiyo/")).toBe(true);
    expect(isBusinessDetailUrl("https://example.co.jp/%E4%BA%8B%E6%A5%AD%E7%B4%B9%E4%BB%8B/")).toBe(true);
    expect(isBusinessDetailUrl("https://example.co.jp/ir/business-introduction/")).toBe(false);
  });
  it("finds an image-only 事業紹介 index link by its alt text", () => {
    const top = `<a href="/company/business/"><img alt="事業紹介"></a>`;
    const candidates = businessDetailCandidates(top, "https://example.co.jp/", []);
    expect(candidates[0]).toEqual({ url: "https://example.co.jp/company/business/", probe: false });
  });
  it("reads body text held in div elements", () => {
    const cell = "当社は物流事業と倉庫事業を中心に、全国の拠点で保管と配送と流通加工を一体で提供し、顧客の供給網を支えています。";
    const { paragraphs } = extractBusinessBody(`<main><div class="lead">${cell}</div></main>`);
    expect(paragraphs).toContain(cell);
  });
});

describe("business-detail fill v3 (JCE-436)", () => {
  it("probes .html business paths and company/about outlines last", () => {
    const candidates = businessDetailCandidates("<p>top</p>", "https://example.co.jp/", []);
    const urls = candidates.map((c) => c.url);
    expect(urls).toContain("https://example.co.jp/business.html");
    expect(urls).toContain("https://example.co.jp/company/business.html");
    expect(urls.indexOf("https://example.co.jp/about/")).toBeGreaterThan(
      urls.indexOf("https://example.co.jp/business/"),
    );
    expect(candidates.every((c) => c.probe)).toBe(true);
  });
  it("reads dt/dd and th/td pairs as one paragraph", () => {
    const body = "精密部品の設計から量産までを国内の工場で一貫して行い、自動車と医療機器の会社へ納めています。";
    const { paragraphs } = extractBusinessBody(
      `<main><dl><dt>事業内容</dt><dd>${body}</dd></dl></main>`,
    );
    expect(paragraphs.some((p) => p.includes("事業内容") && p.includes(body))).toBe(true);
  });
  it("reads h4 headings", () => {
    const { headings } = extractBusinessBody(`<main><h4>物流事業</h4></main>`);
    expect(headings).toContain("物流事業");
  });
});

describe("candidate confirmation variants (JCE-436)", () => {
  it("accepts a gBiz candidate when the hostname carries the English name", () => {
    const body = "精密部品の設計から量産までを国内の工場で一貫して行い、自動車と医療機器の会社に納めています。".repeat(4);
    const result = addMissingBusinessDetail(
      {},
      [{ id: "h", fetchedAt: "2026-12-27", url: "https://www.hitachi.example/", businessDetail: [{ url: "https://www.hitachi.example/products/", title: "製品・ソリューション", headings: [], paragraphs: [body] }] }],
      { companyNames: new Map([["h", ["日立製作所", "Hitachi, Ltd."]]]), candidateIds: new Set(["h"]) },
    );
    expect(result.added).toEqual(["h"]);
  });
});

describe("JCE-437 fill", () => {
  it("robots: a group naming us or * applies, other groups do not", () => {
    const r = parseRobots("User-agent: Googlebot\nUser-agent: *\nDisallow: /private/\n\nUser-agent: KigyoHyakkaBot\nDisallow: /bot-only/\n\nUser-agent: OtherBot\nDisallow: /other/");
    expect(r.disallow).toContain("/private/");
    expect(r.disallow).toContain("/bot-only/");
    expect(r.disallow).not.toContain("/other/");
  });
  it("same registrable domain across subdomains", () => {
    expect(sameSiteDomain("ir.example.co.jp", "www.example.co.jp")).toBe(true);
    expect(sameSiteDomain("global.example.com", "www.example.com")).toBe(true);
    expect(sameSiteDomain("www.example.co.jp", "www.other.co.jp")).toBe(false);
  });
  it("pdf is not a business detail candidate", () => {
    expect(isBusinessDetailUrl("https://example.co.jp/business/intro.pdf")).toBe(false);
  });
  it("long paragraphs are quoted sentence by sentence", () => {
    const sent = "当社は物流事業を営み、全国の拠点から配送サービスを提供しています。";
    const { paragraphs } = extractBusinessBody(`<main><p>${sent.repeat(80)}</p></main>`);
    expect(paragraphs.length).toBeGreaterThan(0);
    expect(paragraphs.join("").length).toBeGreaterThan(120);
  });
  it("override extra candidate wins over the registered address", () => {
    const entries = selectMissingBusinessDetailEntries(
      { a: { url: "https://old.example.co.jp/" } },
      {},
      { extraCompanies: { a: { url: "https://www.example.co.jp/", override: true } } },
    );
    expect(entries).toEqual([{ id: "a", url: "https://www.example.co.jp/" }]);
  });
});

describe("business-detail fill v6 (body extraction)", () => {
  const body =
    "当社は物流事業と倉庫事業を中心に、全国の拠点で保管と配送と流通加工を一体で提供し、顧客の供給網を支えています。";
  it("quotes body text from __NEXT_DATA__ when static HTML is an empty shell", () => {
    const html = `<div id="__next"></div><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(
      { props: { pageProps: { description: body, nav: [{ label: "事業紹介" }] } } },
    )}</script>`;
    expect(extractBusinessBody(html).paragraphs).toEqual([body]);
  });
  it("quotes JSON-LD description, but not navigation labels from embedded JSON", () => {
    const html = `<main><p>短い。</p></main><script type="application/ld+json">${JSON.stringify(
      { "@type": "Organization", description: body, name: "例示株式会社" },
    )}</script>`;
    expect(extractBusinessBody(html).paragraphs).toContain(body);
    const labels = `<script type="application/json">${JSON.stringify({
      items: [{ label: "事業紹介です。詳しくはこちらをご覧ください。お問い合わせはこちらからどうぞ。" }],
    })}</script>`;
    expect(extractBusinessBody(labels).paragraphs).toEqual([]);
  });
  it("reads wrapper-less main text and drops ruby readings and hidden text", () => {
    expect(
      extractBusinessBody(`<main><section>${body}</section></main>`).paragraphs,
    ).toContain(body);
    const ruby = extractBusinessBody(
      `<main><p><ruby>物流<rt>ぶつりゅう</rt></ruby>事業を営んでいます。${body}</p></main>`,
    ).paragraphs;
    expect(ruby[0]).not.toContain("ぶつりゅう");
    expect(
      extractBusinessBody(`<main><div style="display:none"><p>${body}</p></div></main>`)
        .paragraphs,
    ).toEqual([]);
  });
  it("scores sitemap section/segment pages before deep product items", () => {
    const sitemap = [
      ...Array.from({ length: 20 }, (_, i) => `https://example.co.jp/products/item-${i}/`),
      "https://example.co.jp/business/logistics/",
      "https://example.co.jp/business/",
    ];
    const urls = businessDetailCandidates("<p>top</p>", "https://example.co.jp/", sitemap)
      .filter((c: { probe: boolean }) => !c.probe)
      .map((c: { url: string }) => c.url);
    expect(urls[0]).toBe("https://example.co.jp/business/");
    expect(urls[1]).toBe("https://example.co.jp/business/logistics/");
    expect(businessSitemapScore("https://example.co.jp/business/")).toBeGreaterThan(
      businessSitemapScore("https://example.co.jp/products/item-1/"),
    );
    expect(sitemapChildScore("https://example.co.jp/business-sitemap.xml")).toBeLessThan(
      sitemapChildScore("https://example.co.jp/post-sitemap.xml"),
    );
  });
  it("finds frame and unquoted-href business links, and probes Japanese entrances", () => {
    expect(
      businessDetailCandidates('<frameset><frame src="/business/">', "https://example.co.jp/", [])[0],
    ).toEqual({ url: "https://example.co.jp/business/", probe: false });
    expect(
      businessDetailCandidates("<a href=/business/>事業紹介</a>", "https://example.co.jp/", [])[0],
    ).toEqual({ url: "https://example.co.jp/business/", probe: false });
    const probes = businessDetailCandidates("<p>top</p>", "https://example.co.jp/", []).map(
      (c: { url: string }) => c.url,
    );
    expect(probes).toContain("https://example.co.jp/ja/business/");
    expect(probes).toContain("https://example.co.jp/corporate/business/");
  });
  it("selects only same-site business PDFs and extracts their sentences verbatim", () => {
    const html =
      '<a href="/company/business.pdf">事業紹介PDF</a><a href="/ir/kessan.pdf">決算短信</a>' +
      '<a href="https://other.example/business.pdf">事業紹介</a>';
    expect(businessPdfCandidates(html, "https://example.co.jp/")).toEqual([
      { url: "https://example.co.jp/company/business.pdf", title: "事業紹介PDF" },
    ]);
    const hex = Buffer.from(body, "utf16le").swap16().toString("hex");
    const content = `BT <FEFF${hex}> Tj ET`;
    const pdf = Buffer.from(
      `%PDF-1.4\n1 0 obj<</Length ${content.length}>>stream\n${content}\nendstream endobj %%EOF`,
      "latin1",
    );
    expect(extractPdfParagraphs(pdf)).toEqual([body]);
    expect(extractPdfParagraphs(Buffer.from("not a pdf"))).toEqual([]);
  });
  it("reports why normalize dropped usable-looking pages", () => {
    const diag: Record<string, number> = {};
    const kept = normalizeBusinessDetail(
      [{ url: "https://example.co.jp/news/x/", title: "事業", headings: [], paragraphs: [body.repeat(3)] }],
      diag,
    );
    expect(kept).toEqual([]);
    expect(diag).toEqual({ dated: 1 });
  });
});

describe("business-detail fill v7 (body-less companies, name confirmation, budget)", () => {
  const body =
    "当社は物流事業と倉庫事業を中心に、全国の拠点で保管と配送と流通加工を一体で提供し、顧客の供給網を支えています。";
  it("safeUrl rejects malformed and non-http URLs instead of throwing", () => {
    expect(safeUrl("https://example.co.jp/")?.hostname).toBe("example.co.jp");
    expect(safeUrl("/sitemap.xml", "https://example.co.jp/")?.href).toBe(
      "https://example.co.jp/sitemap.xml",
    );
    expect(safeUrl("http://[invalid")).toBeNull();
    expect(safeUrl("javascript:alert(1)", "https://example.co.jp/")).toBeNull();
    expect(safeUrl("")).toBeNull();
  });
  it("quotes body text from a Next.js RSC stream, not its labels", () => {
    const payload = `1:["$","div",null,{"children":"${body}"}]\n2:["$","span",null,{"className":"nav-label","children":"事業紹介"}]`;
    const html = `<div id="__next"></div><script>self.__next_f.push([1,${JSON.stringify(payload)}])</script>`;
    expect(extractRscParagraphs(html)).toContain(body);
    expect(extractBusinessBody(html).paragraphs).toContain(body);
  });
  it("joins adjacent short spec lines on a thin page, in page order", () => {
    const lines = [
      "プラスチック製パレットのレンタル事業",
      "全国の拠点から配送と回収を行います",
      "物流の効率化とコスト削減を支援",
      "環境負荷の低減にも取り組んでいます",
      "共同利用による資源の有効活用です",
    ];
    const html = `<main><ul>${lines.map((l) => `<li>${l}</li>`).join("")}</ul></main>`;
    const { paragraphs } = extractBusinessBody(html);
    expect(paragraphs.join("").length).toBeGreaterThanOrEqual(80);
    expect(paragraphs[0]).toContain(lines[0]);
    expect(paragraphs[0]).toContain(lines[4]);
  });
  it("seeds candidates from company/group section links and sitemap, before probes", () => {
    const top = '<a href="/company/">会社情報</a><a href="/ir/">IR情報</a>';
    const candidates = businessDetailCandidates(top, "https://example.co.jp/", [
      "https://example.co.jp/group/",
      "https://example.co.jp/news/2026/",
    ]);
    const urls = candidates.map((c: { url: string }) => c.url);
    expect(urls.indexOf("https://example.co.jp/company/")).toBeLessThan(
      urls.indexOf("https://example.co.jp/business/"),
    );
    expect(urls).toContain("https://example.co.jp/group/");
    expect(urls).not.toContain("https://example.co.jp/news/2026/");
    expect(candidates.find((c: { url: string }) => c.url.endsWith("/company/"))?.probe).toBe(true);
  });
  it("finds business links in area maps and data-href attributes", () => {
    const top =
      '<map><area href="/business/" alt="事業紹介"></map><div data-href="/services/">x</div>';
    const urls = businessDetailCandidates(top, "https://example.co.jp/", []).map(
      (c: { url: string }) => c.url,
    );
    expect(urls.slice(0, 2)).toEqual([
      "https://example.co.jp/business/",
      "https://example.co.jp/services/",
    ]);
  });
  it("confirms candidates by NFKC-folded English name, host label and initials", () => {
    const page = (url: string, title = "事業紹介") => [
      { url, title, headings: [], paragraphs: [body.repeat(3)] },
    ];
    // Full-width English name (draft): DRAFT is the site title and host label.
    expect(
      companyNameConfirmed(
        ["ドラフト", "株式会社ドラフト", "ＤＲＡＦＴ　Ｉｎｃ．"],
        { siteTitle: "DRAFT", siteUrl: "https://draft.co.jp/", url: "https://www.draft.co.jp/" },
        page("https://draft.co.jp/projects/"),
      ),
    ).toBe(true);
    // Initials of the English name as a hostname label (jpf-net / npp-web / ocm).
    expect(
      companyNameConfirmed(
        ["日本パワーファスニング", "JAPAN POWER FASTENING CO.,LTD."],
        { siteTitle: "製品案内", siteUrl: "https://www.jpf-net.co.jp/", url: "https://www.jpf-net.co.jp/" },
        page("https://www.jpf-net.co.jp/product.html", "製品案内"),
      ),
    ).toBe(true);
    // A different company's site still fails.
    expect(
      companyNameConfirmed(
        ["電気興業", "DKK Co., Ltd."],
        { siteTitle: "別の会社", siteUrl: "https://other.example.co.jp/", url: "https://other.example.co.jp/" },
        page("https://other.example.co.jp/business/"),
      ),
    ).toBe(false);
  });
  it("adds a primary-source-confirmed candidate only on its own domain", () => {
    const page = (url: string) => [
      { url, title: "事業紹介", headings: [], paragraphs: [body.repeat(3)] },
    ];
    const result = addMissingBusinessDetail(
      {},
      [
        // 有報公告URLが候補で、取得先も同じドメイン: 会社名が本文に無くても追加。
        { id: "a", fetchedAt: "2026-12-28", url: "https://denkikogyo.example/", siteUrl: "https://denkikogyo.example/", siteTitle: "未来の当たり前", businessDetail: page("https://denkikogyo.example/elec/") },
        // 別ドメインへリダイレクト（改名等）: 一次情報があっても見送り。
        { id: "b", fetchedAt: "2026-12-28", url: "https://kushim.example/", siteUrl: "https://hodl1.example/", siteTitle: "株式会社HODL1", businessDetail: page("https://hodl1.example/business/") },
        // gBiz候補（confirmedIdsに無い）で会社名も無い: 見送り。
        { id: "c", fetchedAt: "2026-12-28", url: "https://unknown.example/", siteUrl: "https://unknown.example/", siteTitle: "事業紹介", businessDetail: page("https://unknown.example/business/") },
      ],
      {
        companyNames: new Map([
          ["a", ["電気興業", "DKK Co., Ltd."]],
          ["b", ["クシム", "Kushim, Inc."]],
          ["c", ["シー精工"]],
        ]),
        candidateIds: new Set(["a", "b", "c"]),
        confirmedIds: new Set(["a", "b"]),
      },
    );
    expect(result.added).toEqual(["a"]);
    expect(result.unconfirmed).toEqual(["b", "c"]);
  });
});

describe("CompanyCrawler budget / blocked / invalid URL (v7)", () => {
  const body =
    "当社は物流事業と倉庫事業を中心に、全国の拠点で保管と配送と流通加工を一体で提供し、顧客の供給網を支えています。";
  const page = (title: string, inner: string) =>
    `<html><head><title>${title}</title></head><body><main>${inner}</main></body></html>`;
  function stubFetch(routes: Record<string, { status?: number; text: string }>) {
    vi.stubGlobal("fetch", async (url: string) => {
      const route = routes[new URL(url).pathname] ?? { status: 404, text: "not found" };
      return new Response(route.text, {
        status: route.status ?? 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    });
  }
  it("skips a malformed robots Sitemap line and still crawls (birdman)", async () => {
    stubFetch({
      "/robots.txt": { text: "User-agent: *\nSitemap: http://[invalid\nSitemap: /sitemap.xml\n" },
      "/": { text: page("例示株式会社", '<a href="/business/">事業紹介</a>') },
      "/sitemap.xml": { text: "<urlset></urlset>" },
      "/business/": { text: page("事業紹介", `<p>${body.repeat(3)}</p>`) },
    });
    const result = await new CompanyCrawler("https://example.co.jp/", {
      requestLimit: 25,
    }).crawl({ only: "business-detail" });
    expect(result.note).toBeNull();
    expect(result.businessDetail).toHaveLength(1);
    vi.unstubAllGlobals();
  }, 30000);
  it("keeps searching past dated pages that normalize would drop", async () => {
    const dated = Array.from({ length: 6 }, (_, i) => `<a href="/news/item-${i}/">事業紹介</a>`).join("");
    const routes: Record<string, { status?: number; text: string }> = {
      "/robots.txt": { text: "User-agent: *\n" },
      "/": { text: page("例示株式会社", `${dated}<a href="/business/real/">事業紹介</a>`) },
      "/business/real/": { text: page("物流事業", `<p>${body.repeat(3)}</p>`) },
    };
    for (let i = 0; i < 6; i += 1)
      routes[`/news/item-${i}/`] = { text: page(`お知らせ${i}`, `<p>${body.repeat(3)}</p>`) };
    stubFetch(routes);
    const result = await new CompanyCrawler("https://example.co.jp/", {
      requestLimit: 30,
    }).crawl({ only: "business-detail" });
    expect(result.businessDetail.map((p: { url: string }) => p.url)).toEqual([
      "https://example.co.jp/business/real/",
    ]);
    vi.unstubAllGlobals();
  }, 30000);
  it("records a mid-crawl 403 as blocked and stops", async () => {
    stubFetch({
      "/robots.txt": { text: "User-agent: *\n" },
      "/": { text: page("例示株式会社", '<a href="/business/">事業紹介</a>') },
      "/business/": { status: 403, text: "forbidden" },
    });
    const result = await new CompanyCrawler("https://example.co.jp/").crawl({
      only: "business-detail",
    });
    expect(result.note).toBe("blocked");
    expect(result.diag.blocked).toBe(true);
    expect(result.requests).toBeLessThanOrEqual(6);
    vi.unstubAllGlobals();
  }, 30000);
  it("stops at the per-company request budget and records it in diag", async () => {
    stubFetch({
      "/robots.txt": { text: "User-agent: *\n" },
      "/": { text: page("例示株式会社", "<p>トップ</p>") },
    });
    const result = await new CompanyCrawler("https://example.co.jp/", {
      requestLimit: 5,
      timeBudgetMs: 60_000,
    }).crawl({ only: "business-detail" });
    expect(result.requests).toBe(5);
    expect(result.diag.budgetExceeded).toBe(true);
    expect(result.diag.budgetReason).toBe("requests");
    expect(result.note).toBe("budget-exceeded");
    vi.unstubAllGlobals();
  }, 30000);
});
