import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { companies } from "@/data/companies";
import { buildArticles } from "@/lib/article-articles";
import { buildDigest } from "@/lib/digest";
import { buildUpdates } from "@/lib/engagement-data";
import { formatIndicatorValue, indicators, latestObservation, observationPeriodLabel, previousObservation } from "@/lib/indicators";
import { isReleased } from "@/lib/release";
import { loadCorrectionRevisions } from "@/lib/repositories/correction-revisions";
import type { ArticleBlock } from "@/types/article";

/**
 * The articles (JCE-180): built from the same data the digest and the indicator pages show. Every figure
 * an article carries is recomputed here from the data files, the way the features' tables are checked —
 * an article's number must be the encyclopedia's number, never a second, hand-kept copy of it.
 */

const released = companies.filter(isReleased);
const revisions = await loadCorrectionRevisions(join(process.cwd(), "src", "data", "revisions"));
const articles = buildArticles(released, revisions);

const tables = (blocks: ArticleBlock[]) => blocks.filter((b): b is Extract<ArticleBlock, { type: "table" }> => b.type === "table");
const statsOf = (blocks: ArticleBlock[]) => blocks.find((b): b is Extract<ArticleBlock, { type: "stats" }> => b.type === "stats");

describe("articles (JCE-180)", () => {
  it("publishes the two Phase 1 articles, newest first", () => {
    expect(articles.map((a) => a.id)).toEqual(["weekly-earnings-2026-11-23", "indicators-digest-2026-11"]);
    expect(articles.map((a) => a.kind)).toEqual(["weekly-earnings", "indicators-digest"]);
  });

  it("weekly earnings: the counts are the digest's own counts for 2026-11-23 – 2026-11-29", () => {
    const weekly = articles[0];
    const digest = buildDigest(buildUpdates(released, revisions, "2026-11-29"), "2026-11-29");
    const events = digest.thisWeek;
    expect(events.length).toBeGreaterThan(0);
    const stats = statsOf(weekly.blocks);
    expect(stats).toBeDefined();
    const byCaption = new Map(stats!.stats.map((s) => [s.caption, s.value]));
    expect(byCaption.get("11月23日〜11月29日の開示（計算値）")).toBe(`${events.length}件`);
    expect(byCaption.get("有価証券報告書（計算値）")).toBe(`${events.filter((e) => e.kind === "yuho").length}件`);
    expect(byCaption.get("半期報告書（計算値）")).toBe(`${events.filter((e) => e.kind === "hanki").length}件`);
    expect(weekly.title).toContain(`${events.length}件`);
    // The per-day table adds up to the same total.
    const dayTable = tables(weekly.blocks).find((t) => t.columns[0] === "日付");
    expect(dayTable).toBeDefined();
    const dayTotal = dayTable!.rows.reduce((n, r) => n + Number(r.cells[0].replace("件", "")), 0);
    expect(dayTotal).toBe(events.length);
  });

  it("weekly earnings: every highlighted figure is the digest summary's own figures", () => {
    const weekly = articles[0];
    const digest = buildDigest(buildUpdates(released, revisions, "2026-11-29"), "2026-11-29");
    const summaryByCompany = new Map(digest.thisWeek.map((e) => [e.companyId, e.summary]));
    const highlights = tables(weekly.blocks).find((t) => t.columns[0] === "会社");
    expect(highlights).toBeDefined();
    expect(highlights!.rows.length).toBeGreaterThan(0);
    for (const row of highlights!.rows) {
      const companyId = row.href?.replace("/companies/", "");
      const summary = summaryByCompany.get(companyId ?? "");
      expect(summary, row.label).toBeDefined();
      // The digest summary is `${period}：${figures}`; the article's figure cell must be exactly those figures.
      expect(row.cells[1]).toBe(summary!.split("：").slice(1).join("："));
    }
  });

  it("indicators digest: every row is the indicator's latest published value, with its source", () => {
    const digest = articles[1];
    expect(digest.publishedAt).toBe(indicators.map((i) => i.updatedAt).sort().at(-1));
    const rows = tables(digest.blocks).flatMap((t) => t.rows);
    expect(rows.length).toBe(indicators.length);
    for (const ind of indicators) {
      const row = rows.find((r) => r.href === `/indicators/${ind.id}`);
      expect(row, ind.id).toBeDefined();
      const latest = latestObservation(ind)!;
      const prev = previousObservation(ind);
      expect(row!.cells[0]).toBe(observationPeriodLabel(ind, latest.date));
      expect(row!.cells[1]).toBe(`${formatIndicatorValue(ind, latest.value)} ${ind.unit}`);
      expect(row!.cells[2]).toContain(prev ? formatIndicatorValue(ind, prev.value) : "—");
      expect(row!.cells[3]).toBe(ind.source.name);
    }
  });

  it("no article carries a market figure or a recommendation", () => {
    const text = JSON.stringify(articles);
    for (const banned of ["株価", "PER", "PBR", "配当利回り", "目標株価", "おすすめ", "買い時"]) {
      expect(text).not.toContain(banned);
    }
  });
});
