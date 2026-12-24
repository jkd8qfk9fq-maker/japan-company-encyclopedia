import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { companies } from "@/data/companies";
import { buildArticles } from "@/lib/article-articles";
import { buildDigest } from "@/lib/digest";
import { buildUpdates } from "@/lib/engagement-data";
import { formatIndicatorValue, indicators, latestObservation, observationPeriodLabel, previousObservation } from "@/lib/indicators";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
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
const barChartOf = (blocks: ArticleBlock[]) => blocks.find((b): b is Extract<ArticleBlock, { type: "bar-chart" }> => b.type === "bar-chart");
const rowChartOf = (blocks: ArticleBlock[]) => blocks.find((b): b is Extract<ArticleBlock, { type: "row-chart" }> => b.type === "row-chart");
const lineChartsOf = (blocks: ArticleBlock[]) => blocks.filter((b): b is Extract<ArticleBlock, { type: "line-chart" }> => b.type === "line-chart");

describe("articles (JCE-180)", () => {
  it("publishes the two Phase 1 articles, newest first", () => {
    expect(articles.map((a) => a.id)).toEqual(["weekly-earnings-2026-11-23", "indicators-digest-2026-11"]);
    expect(articles.map((a) => a.kind)).toEqual(["weekly-earnings", "indicators-digest"]);
    // JCE-299: last substantive revision (the JCE-183 charts), not the byline addition.
    // The digest is rebuilt with the indicators, so it is as new as they are.
    const latestIndicator = indicators.map((i) => i.updatedAt).sort().at(-1)!;
    expect(articles.map((a) => a.updatedAt)).toEqual(["2026-12-25", latestIndicator > "2026-12-03" ? latestIndicator : "2026-12-03"]);
    for (const a of articles) {
      expect(a.updatedAt >= a.publishedAt, a.id).toBe(true);
    }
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
    // Every filing counted is listed, so the counts can be made again (JCE-374).
    const all = tables(weekly.blocks).find((t) => t.folded)!;
    expect(weekly.title).toContain(`開示${all.rows.length}件`);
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

  it("weekly earnings: the bar chart is the digest's per-day counts, stacked by kind (JCE-183)", () => {
    const weekly = articles[0];
    const digest = buildDigest(buildUpdates(released, revisions, "2026-11-29"), "2026-11-29");
    const events = digest.thisWeek;
    const chart = barChartOf(weekly.blocks);
    expect(chart).toBeDefined();
    const days = [...new Set(events.map((e) => e.date))].sort();
    expect(chart!.bars.map((b) => b.label)).toEqual(days.map((d) => `${Number(d.slice(8, 10))}日`));
    const KIND_JA: Record<string, string> = { yuho: "有価証券報告書", hanki: "半期報告書", tanshin: "決算短信", correction: "訂正" };
    for (const [i, d] of days.entries()) {
      const dayEvents = events.filter((e) => e.date === d);
      const bar = chart!.bars[i];
      expect(bar.segments.reduce((n, s) => n + s.value, 0), d).toBe(dayEvents.length);
      for (const seg of bar.segments) {
        const kind = Object.keys(KIND_JA).find((k) => KIND_JA[k] === seg.label);
        expect(seg.value, `${d} ${seg.label}`).toBe(dayEvents.filter((e) => e.kind === kind).length);
      }
    }
    // The legend names exactly the kinds that occur in the week.
    const kindsInWeek = [...new Set(events.map((e) => KIND_JA[e.kind]))].sort();
    expect([...(chart!.legend ?? [])].sort()).toEqual(kindsInWeek);
  });

  it("weekly earnings: the row chart is the week's filings counted by primary industry (JCE-183)", () => {
    const weekly = articles[0];
    const digest = buildDigest(buildUpdates(released, revisions, "2026-11-29"), "2026-11-29");
    const byId = new Map(released.map((c) => [c.id, c]));
    const counts = new Map<string, number>();
    for (const e of digest.thisWeek) {
      const c = byId.get(e.companyId);
      const primary = c?.industries.find((i) => i.primary) ?? c?.industries[0];
      if (primary) counts.set(primary.industryId, (counts.get(primary.industryId) ?? 0) + 1);
    }
    const expected = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
    const chart = rowChartOf(weekly.blocks);
    expect(chart).toBeDefined();
    expect(chart!.rows.length).toBe(expected.length);
    for (const [i, [industryId, n]] of expected.entries()) {
      const row = chart!.rows[i];
      expect(row.label).toBe(INDUSTRY_LABELS[industryId as keyof typeof INDUSTRY_LABELS]?.name ?? industryId);
      expect(row.href).toBe(`/industries/${industryId}`);
      expect(row.value).toBe(n);
      expect(row.valueText).toBe(`${n}件`);
    }
  });

  it("indicators digest: every indicator carries a line chart of its own recent observations (JCE-183)", () => {
    const digest = articles[1];
    const charts = lineChartsOf(digest.blocks);
    expect(charts.length).toBe(indicators.length);
    for (const ind of indicators) {
      const chart = charts.find((c) => c.href === `/indicators/${ind.id}`);
      expect(chart, ind.id).toBeDefined();
      const windowSize = ind.frequency === "monthly" ? 24 : 12;
      const tail = ind.observations.slice(-windowSize);
      expect(chart!.title).toBe(ind.name);
      expect(chart!.unit).toBe(ind.unit);
      expect(chart!.points.length).toBe(tail.length);
      for (const [i, o] of tail.entries()) {
        expect(chart!.points[i].value, `${ind.id} ${o.date}`).toBe(o.value);
        expect(chart!.points[i].valueText).toBe(formatIndicatorValue(ind, o.value));
        expect(chart!.points[i].label).toBe(observationPeriodLabel(ind, o.date));
      }
      expect(chart!.note).toContain(ind.source.name);
      expect(chart!.note).toContain(observationPeriodLabel(ind, tail[0].date));
      expect(chart!.note).toContain(observationPeriodLabel(ind, tail.at(-1)!.date));
    }
  });

  it("indicators digest: every row is the indicator's latest published value, with its source", () => {
    const digest = articles[1];
    expect(digest.publishedAt).toBe("2026-11-24");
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
