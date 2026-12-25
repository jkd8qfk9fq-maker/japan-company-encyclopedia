import { describe, expect, it } from "vitest";
import { countTopics, TOPICS } from "../scripts/filing-text/topics.mjs";
import { SECTIONS } from "../scripts/filing-text/build.mjs";
import { filingTopics, TOPIC_EN, topicSearch, topicShares } from "../src/lib/filing-topics";
import { getIndicator } from "../src/lib/indicators";
import { searchable, termsOf } from "../src/lib/filing-search";

/** JCE-397: counts of who writes a word, made from the filings and opened by the same word. */
describe("counting topics", () => {
  const line = (id: string, risks: string[]) => ({ id, periodEnd: "2026-03-31", sections: { [SECTIONS.risks]: [risks.map((text) => ({ type: "p", text }))] } });

  it("counts a company once, in its own industry, and only where the section was read", () => {
    const industries = new Map([["a", "retail"], ["b", "retail"], ["c", "food"]]);
    const r = countTopics([line("a", ["為替相場の変動は当社の業績に影響します。", "為替の予約を行い影響を抑えています。"]), line("b", ["人手不足が続くと出店が遅れる可能性があります。"]), line("c", []), line("unknown", ["為替の変動が影響する可能性があります。"])], industries);
    expect(r).toMatchObject({ companies: 2, base: { retail: 2 } });
    expect(r.topics.find((t) => t.id === "exchange-rate")!.companies).toEqual({ retail: 1 });
  });

  it("holds the published counts together", () => {
    expect(filingTopics.topics.map((t) => [t.id, t.term, t.indicators])).toEqual(TOPICS.map((t) => [t.id, t.term, t.indicators]));
    expect(Object.values(filingTopics.base).reduce((a, n) => a + n, 0)).toBe(filingTopics.companies);
    for (const t of filingTopics.topics) {
      expect(TOPIC_EN[t.id], t.id).toBeTruthy();
      for (const id of t.indicators) expect(getIndicator(id), id).not.toBeNull();
      for (const s of topicShares(t.id)) expect(s.mentions).toBeLessThanOrEqual(s.companies);
      expect(termsOf(t.term).length === 1 && searchable(termsOf(t.term)[0]!), t.term).toBe(true);
    }
  });

  it("links to the search after the #, so the word reaches no server", () => {
    expect(new URL(topicSearch("為替", "retail"), "https://x.test").search).toBe("");
    expect(new URLSearchParams(topicSearch("為替", "retail").split("#")[1]).get("industry")).toBe("retail");
  });
});
