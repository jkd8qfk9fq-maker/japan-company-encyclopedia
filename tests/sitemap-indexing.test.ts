import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * App-shell indexing (JCE-162): the interactive tools whose server-rendered HTML is
 * navigation around a client-side app (/discover, /quiz, /explore, /network,
 * /compare, /screening) stay usable but are not indexable content — they are out
 * of the sitemap and carry noindex, so query variants (e.g. /screening?…,
 * /compare?ids=…) inherit the same treatment from the page itself.
 */
const APP_SHELLS = ["discover", "quiz", "explore", "network", "compare", "screening"] as const;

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
    for (const kept of ["/companies/", "/learn/", "/prefectures/", "/rankings/", "/terms/", "/terms-of-use/", "/indicators/"]) {
      expect(sitemap).toContain(`url("${kept}")`);
    }
  });

  // JCE-232: figures-only pages (no written sections) are out of the sitemap and noindex, and the
  // feature×industry ranking pages are listed.
  it("keeps figures-only company pages out of the sitemap", () => {
    expect(sitemap).toContain("isFiguresOnlyReleased");
    const page = readFileSync("src/app/companies/[company-id]/page.tsx", "utf8");
    expect(page).toContain("isFiguresOnlyReleased(company)");
    expect(page).toContain("robots: { index: false, follow: true }");
  });

  it("lists the feature ranking pages in the sitemap", () => {
    expect(sitemap).toContain("featureRankingLinks(features)");
  });
});
