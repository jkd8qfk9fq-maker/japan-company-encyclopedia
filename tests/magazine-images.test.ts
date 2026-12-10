import { describe, expect, it } from "vitest";
import { ARTICLE_IMAGE_POOL, FEATURES_HERO_IMAGE, FEATURE_IMAGES, articleImageFor } from "@/assets/magazine";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * One photograph per piece, never reused (operator instruction, 2026-12-09: 画像は毎回違う
 * ものを使って欲しい). Features carry a fixed assignment each; the recurring articles draw
 * from a separate pool by id, so a new week or month differs from the last and never wears a
 * feature's photograph. The photographs themselves are Pexels files fetched for this purpose
 * (src/assets/magazine/SOURCES.md).
 */


describe("magazine photographs", () => {
  it("give every published feature its own photograph", () => {
    // Feature ids are read from the builders' source rather than importing the built
    // features, which pull in every company's data.
    const source = readFileSync(join(process.cwd(), "src/lib/feature-articles.ts"), "utf8");
    const ids = [...source.matchAll(/^    id: "([a-z0-9-]+)",$/gm)].map((m) => m[1]);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      expect(FEATURE_IMAGES[id], id).toBeDefined();
    }
    expect(Object.keys(FEATURE_IMAGES).sort()).toEqual([...ids].sort());
  });

  it("never reuse a photograph across features, the article pool, or the list header", () => {
    const all = [...Object.values(FEATURE_IMAGES), ...ARTICLE_IMAGE_POOL, FEATURES_HERO_IMAGE];
    expect(new Set(all.map((image) => image.src)).size).toBe(all.length);
  });

  it("pick an article's photograph deterministically from the pool", () => {
    expect(articleImageFor("weekly-earnings-2026-11-23")).toBe(articleImageFor("weekly-earnings-2026-11-23"));
    expect(ARTICLE_IMAGE_POOL).toContain(articleImageFor("weekly-earnings-2026-11-23"));
    expect(ARTICLE_IMAGE_POOL).toContain(articleImageFor("indicators-digest-2026-11"));
  });

  it("spread consecutive weeks across different pool photographs", () => {
    const weeks = [
      "weekly-earnings-2026-11-23",
      "weekly-earnings-2026-11-30",
      "weekly-earnings-2026-12-07",
      "weekly-earnings-2026-12-14",
      "weekly-earnings-2026-12-21",
      "weekly-earnings-2026-12-28",
    ];
    const picks = weeks.map((id) => articleImageFor(id));
    for (let i = 1; i < picks.length; i += 1) {
      expect(picks[i], weeks[i]).not.toBe(picks[i - 1]);
    }
  });

  it("have a photograph file behind every served address", () => {
    const all = [...Object.values(FEATURE_IMAGES), ...ARTICLE_IMAGE_POOL, FEATURES_HERO_IMAGE];
    for (const image of all) {
      const name = image.src.replace("/magazine-images/", "").replace(/\.jpg$/, "");
      expect(existsSync(join(process.cwd(), "src/assets/magazine/data", `${name}.ts`)), name).toBe(true);
    }
  });
});
