import { describe, expect, it } from "vitest";
import {
  businessDetailAnchor,
  businessDetailHref,
  matchedBusinessDetailPage,
} from "@/lib/business-detail-link";
import type { Business } from "@/types/company";
import type { CompanyBusinessDetail } from "@/types/business-detail";

/**
 * JCE-291: a branch of the business structure diagram links into the
 * official-site detail page (JCE-274). A branch whose disclosed name is
 * printed in a page title or heading lands on that card; any other branch
 * lands at the top. The match stays mechanical — no similarity scoring —
 * so the diagram never asserts a correspondence neither source states.
 */

const branch = (name: string, shortName?: string): Business => ({
  id: name,
  name,
  shortName,
  description: "",
  sourceIds: [],
});

const detail: CompanyBusinessDetail = {
  fetchedAt: "2026-12-12",
  pages: [
    {
      url: "https://example.co.jp/business/airport/",
      title: "空港施設株式会社 空港内不動産事業",
      headings: ["空港内不動産事業", "羽田空港"],
      paragraphs: [],
    },
    {
      url: "https://example.co.jp/business/outside/",
      title: "空港施設株式会社 空港外不動産事業",
      headings: ["空港外不動産事業", "不動産賃貸"],
      paragraphs: [],
    },
    {
      url: "https://example.co.jp/business/other/",
      title: "空港施設株式会社 その他事業",
      headings: ["その他の事業", "海外事業"],
      paragraphs: [],
    },
  ],
};

describe("matchedBusinessDetailPage", () => {
  it("matches a disclosed name printed inside a page title or heading", () => {
    expect(matchedBusinessDetailPage(branch("空港内不動産"), detail)).toBe(0);
    expect(matchedBusinessDetailPage(branch("空港外不動産事業"), detail)).toBe(1);
  });

  it("matches through the short name and ignores spacing and punctuation", () => {
    expect(
      matchedBusinessDetailPage(branch("空港内不動産セグメント", "空港内 不動産"), detail),
    ).toBe(0);
  });

  it("does not match a name no page prints, however close it reads", () => {
    expect(matchedBusinessDetailPage(branch("空港内インフラ"), detail)).toBeNull();
    expect(matchedBusinessDetailPage(branch("不動産賃貸事業"), detail)).toBe(1);
  });

  it("never matches a generic name", () => {
    expect(matchedBusinessDetailPage(branch("その他"), detail)).toBeNull();
    expect(matchedBusinessDetailPage(branch("その他事業"), detail)).toBeNull();
  });
});

describe("businessDetailHref", () => {
  it("lands a matched branch on its card and any other at the page top", () => {
    expect(businessDetailHref("airport-facilities", branch("空港外不動産"), detail)).toBe(
      "/companies/airport-facilities#business-2",
    );
    expect(businessDetailHref("airport-facilities", branch("空港内インフラ"), detail)).toBe(
      "/companies/airport-facilities#business-detail-official",
    );
  });

  it("anchors are 1-based in page order", () => {
    expect(businessDetailAnchor(0)).toBe("business-1");
    expect(businessDetailAnchor(5)).toBe("business-6");
  });
});

describe("business structure rendering", () => {
  it("detail cards carry the anchor ids the diagram links to", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { BusinessDetailCards } = await import(
      "@/components/company/business-detail"
    );
    const cards = renderToStaticMarkup(
      createElement(BusinessDetailCards, { detail }),
    );
    expect(cards).toContain('id="business-1"');
    expect(cards).toContain('id="business-2"');
    expect(cards).toContain('id="business-3"');
  }, 30_000);
});
