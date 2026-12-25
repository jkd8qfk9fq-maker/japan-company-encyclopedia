import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * App-shell indexing (JCE-162): the interactive tools whose server-rendered HTML is
 * navigation around a client-side app (/discover, /quiz, /explore, /network,
 * /compare, /screening, /filing-search, /audit-matters) stay usable but are not indexable content — they are out
 * of the sitemap and carry noindex, so query variants (e.g. /screening?…,
 * /compare?ids=…) inherit the same treatment from the page itself.
 */
const APP_SHELLS = ["discover", "quiz", "explore", "network", "compare", "screening", "filing-search", "audit-matters"] as const;

describe("app shells are excluded from indexing", () => {
  const sitemap = readFileSync("src/app/sitemap.ts", "utf8");

  it.each(APP_SHELLS)("keeps /%s/ out of the sitemap", (route) => {
    expect(sitemap).not.toContain(`url("/${route}/")`);
  });

  it.each(APP_SHELLS)("marks /%s noindex with follow kept", (route) => {
    const page = readFileSync(`src/app/${route}/page.tsx`, "utf8");
    expect(page).toContain("robots: { index: false, follow: true }");
    expect(page).toContain(`canonical: "/${route}"`);
  });

  it("keeps the content routes in the sitemap", () => {
    for (const kept of ["/companies/", "/learn/", "/prefectures/", "/rankings/", "/terms/", "/about/", "/privacy/", "/indicators/"]) {
      expect(sitemap).toContain(`url("${kept}")`);
    }
  });

  // JCE-232: figures-only pages (no written sections) are out of the sitemap and noindex.
  it("keeps figures-only company pages out of the sitemap", () => {
    expect(sitemap).toContain("isFiguresOnlyReleased");
    const page = readFileSync("src/app/companies/[company-id]/page.tsx", "utf8");
    expect(page).toContain("isFiguresOnlyReleased(company)");
    expect(page).toContain("robots: { index: false, follow: true }");
  });

  // JCE-297 (AdSense low-value-content, third rejection): templated and utility pages leave the
  // sitemap; the feature×industry rankings, thin prefectures and /digest/ also carry noindex.
  it("keeps templated and utility pages out of the sitemap", () => {
    expect(sitemap).not.toContain("featureRankingLinks");
    for (const excluded of ["/digest/", "/contact/", "/help/", "/terms-of-use/", "/tokushoho/"]) {
      expect(sitemap).not.toContain(`url("${excluded}")`);
    }
    expect(sitemap).toContain("isPrefectureIndexable");
  });

  it("marks the feature ranking pages and /digest noindex with follow kept", () => {
    const ranking = readFileSync("src/app/features/[feature-id]/rankings/[industry-id]/page.tsx", "utf8");
    expect(ranking).toContain("robots: { index: false, follow: true }");
    const digest = readFileSync("src/app/digest/page.tsx", "utf8");
    expect(digest).toContain("robots: { index: false, follow: true }");
  });

  it("noindexes prefecture pages at ten or fewer listed companies, from the shared rule", () => {
    const page = readFileSync("src/app/prefectures/[prefecture-id]/page.tsx", "utf8");
    expect(page).toContain("isPrefectureIndexable");
    expect(page).toContain("{ index: false, follow: true }");
    const rule = readFileSync("src/lib/prefectures.ts", "utf8");
    expect(rule).toContain("PREFECTURE_INDEX_MIN_COMPANIES = 11");
  });
});
