import { describe, expect, it } from "vitest";
import type { MicroQuestion } from "../src/lib/micro-lessons";
import { applyConceptAnswer, conceptOfQuestion, emptyConceptState, isMastered } from "../src/lib/review-concepts";
import { hintsForQuestion } from "../src/lib/review-hints";
import { buildReviewSession, pickEasyVariation } from "../src/lib/review-session";
import { microProgressStore, type MicroProgress } from "../src/lib/storage/stores";

/**
 * The review system's second layer (JCE-192): concepts, the mastery rule, the session builder's
 * substitution and interleaving, the retry loop's easier variation, the staged hints, and the store
 * migration that keeps a pre-JCE-192 record's schedules intact.
 */

const q = (over: Partial<MicroQuestion> & { id: string }): MicroQuestion => ({
  kind: "margin-shift",
  prompt: "問い",
  options: [
    { id: "a", label: "あ" },
    { id: "b", label: "い" },
  ],
  answer: "a",
  explain: "解説",
  companyId: "company-a",
  sourceIds: ["s1"],
  sourceTitle: "有価証券報告書",
  period: "2026年3月期",
  ...over,
});

const progress = (over: Partial<MicroProgress>): MicroProgress => ({ answers: {}, lessons: {}, review: {}, concepts: {}, tracks: {}, ...over });

describe("concept mapping", () => {
  it("maps generated kinds to their concept, and authored questions by id", () => {
    expect(conceptOfQuestion(q({ id: "margin-shift-x", kind: "margin-shift", companyId: "c1" }))?.id).toBe("margin");
    expect(conceptOfQuestion(q({ id: "revenue-x", kind: "revenue", companyId: "c1" }))?.id).toBe("compare");
    expect(conceptOfQuestion(q({ id: "diff-revenue-gross", kind: "stage-diff", companyId: null }))?.id).toBe("stages-map");
    expect(conceptOfQuestion(q({ id: "procedure-unit-check", kind: "procedure", companyId: null }))?.id).toBe("filing-craft");
    expect(conceptOfQuestion(q({ id: "order-pl-stages", kind: "order", companyId: null }))).toBeNull();
  });

  it("covers every kind the current course binds", () => {
    for (const kind of ["relation-stages", "margin-shift", "stage-driver", "label-reading", "segment-top", "segment-driver", "cf-investment", "relation-net-assets", "detail-sga", "detail-special", "detail-working-capital", "detail-borrowings", "detail-goodwill", "detail-depreciation", "growth-revenue", "growth-profit", "growth-employees", "quarterly-direction", "region-find", "describe", "revenue", "segment", "overseas", "quarterly", "decompose"]) {
      expect(conceptOfQuestion(q({ id: `x-${kind}`, kind, companyId: "c1" })), kind).not.toBeNull();
    }
  });
});

describe("mastery (定着)", () => {
  it("needs varied companies, separate days, and a held interval", () => {
    let state = emptyConceptState();
    const answer = (companyId: string, day: string, stage: number) =>
      applyConceptAnswer(state, { questionId: `q-${companyId}-${day}`, companyId, correct: true, day, stage }).state;
    state = answer("c1", "2026-11-01", 0);
    expect(isMastered(state)).toBe(false); // one company, one day
    state = answer("c2", "2026-11-01", 1);
    expect(isMastered(state)).toBe(false); // two companies but one day, no held interval
    state = answer("c1", "2026-11-08", 3);
    expect(isMastered(state)).toBe(true); // second day, and a question reached the 21-day interval
  });

  it("also settles by five correct with the last three in a row", () => {
    let state = emptyConceptState();
    for (const [i, day] of ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05"].entries()) {
      state = applyConceptAnswer(state, { questionId: `q${i}`, companyId: i % 2 ? "c2" : "c1", correct: true, day, stage: 1 }).state;
    }
    expect(state.bestStage).toBe(1);
    expect(isMastered(state)).toBe(true);
  });

  it("a miss breaks the streak but keeps the tallies", () => {
    let state = emptyConceptState();
    state = applyConceptAnswer(state, { questionId: "q1", companyId: "c1", correct: true, day: "2026-11-01", stage: 0 }).state;
    const after = applyConceptAnswer(state, { questionId: "q2", companyId: "c1", correct: false, day: "2026-11-01", stage: 0 });
    expect(after.state.streak).toBe(0);
    expect(after.state.totalCorrect).toBe(1);
    expect(after.state.totalWrong).toBe(1);
    expect(after.masteredNow).toBe(false);
  });
});

describe("session builder", () => {
  const universe = [
    q({ id: "m1", kind: "margin-shift", companyId: "c1", industry: "retail" }),
    q({ id: "m2", kind: "margin-shift", companyId: "c2", industry: "it" }),
    q({ id: "m3", kind: "margin-shift", companyId: "c3", industry: "retail" }),
    q({ id: "s1", kind: "stage-driver", companyId: "c1", industry: "retail" }),
  ];

  it("serves a stage-0 question itself (the first return is the same question)", () => {
    const p = progress({ review: { m1: { stage: 0, due: "2026-11-20" } } });
    const session = buildReviewSession(p, "2026-11-21", universe);
    expect(session.items.map((i) => i.q.id)).toEqual(["m1"]);
    expect(session.items[0]!.substitutedFor).toBeUndefined();
  });

  it("substitutes a variation for a mid-interval question, once", () => {
    const p = progress({ review: { m1: { stage: 2, due: "2026-11-20" } } });
    const session = buildReviewSession(p, "2026-11-21", universe);
    expect(session.items).toHaveLength(1);
    expect(session.items[0]!.substitutedFor).toBe("m1");
    expect(session.items[0]!.q.id).not.toBe("m1");
    // After one substitution the question itself is served again.
    const p2 = progress({ review: { m1: { stage: 2, due: "2026-11-20", sub: true } } });
    const again = buildReviewSession(p2, "2026-11-21", universe);
    expect(again.items[0]!.q.id).toBe("m1");
    expect(again.items[0]!.substitutedFor).toBeUndefined();
  });

  it("serves a long-interval question itself (stage 4 is a retention check)", () => {
    const p = progress({ review: { m1: { stage: 4, due: "2026-11-20" } } });
    const session = buildReviewSession(p, "2026-11-21", universe);
    expect(session.items[0]!.q.id).toBe("m1");
  });

  it("caps the session and reports the remainder", () => {
    const review: MicroProgress["review"] = {};
    const many = Array.from({ length: 14 }, (_, i) => q({ id: `x${i}`, kind: i % 2 ? "stage-driver" : "margin-shift", companyId: `c${i}` }));
    for (const item of many) review[item.id] = { stage: 0, due: "2026-11-20" };
    const session = buildReviewSession(progress({ review }), "2026-11-21", many);
    expect(session.items).toHaveLength(10);
    expect(session.dueTotal).toBe(14);
    expect(session.remaining).toBe(4);
  });

  it("never sits the same concept twice in a row when it can help it", () => {
    const review: MicroProgress["review"] = {
      m1: { stage: 0, due: "2026-11-19" },
      m2: { stage: 0, due: "2026-11-20" },
      s1: { stage: 0, due: "2026-11-21" },
    };
    const session = buildReviewSession(progress({ review }), "2026-11-21", universe);
    const concepts = session.items.map((i) => conceptOfQuestion(i.q)?.id);
    for (let i = 1; i < concepts.length; i++) expect(concepts[i]).not.toBe(concepts[i - 1]);
  });
});

describe("the retry loop's easier variation", () => {
  it("prefers an authored question of the same concept", () => {
    const missed = q({ id: "rs-1", kind: "relation-stages", companyId: "c1" });
    const authored = q({ id: "diff-revenue-gross", kind: "stage-diff", companyId: null, sourceIds: [], period: "" });
    const other = q({ id: "rs-2", kind: "relation-stages", companyId: "c2" });
    expect(pickEasyVariation(missed, [missed, other, authored], new Set(["rs-1"]))?.id).toBe("diff-revenue-gross");
  });

  it("returns null when the concept has nothing left", () => {
    const missed = q({ id: "m1", kind: "margin-shift", companyId: "c1" });
    expect(pickEasyVariation(missed, [missed], new Set(["m1"]))).toBeNull();
  });
});

describe("staged hints", () => {
  it("gives two stages for a generated kind and for an authored kind, and none for an unknown kind", () => {
    expect(hintsForQuestion(q({ id: "a", kind: "margin-shift", companyId: "c1" }))).toHaveLength(2);
    expect(hintsForQuestion(q({ id: "b", kind: "concept", companyId: null }))).toHaveLength(2);
    expect(hintsForQuestion(q({ id: "c", kind: "order", companyId: null }))).toHaveLength(0);
  });
});

describe("store migration", () => {
  it("reads a pre-JCE-192 record with its schedules intact and an empty concept layer", () => {
    const raw = JSON.stringify({
      answers: { "margin-shift-x": { choice: "a", correct: true, day: "2026-11-20" } },
      lessons: { "pl-map": "2026-11-20" },
      review: { "margin-shift-x": { stage: 3, due: "2026-12-11" } },
    });
    const parsed = microProgressStore.fromRaw(raw);
    expect(parsed.review["margin-shift-x"]).toEqual({ stage: 3, due: "2026-12-11" });
    expect(parsed.lessons["pl-map"]).toBe("2026-11-20");
    expect(parsed.concepts).toEqual({});
  });

  it("keeps the substituted flag through a parse round", () => {
    const raw = JSON.stringify({ answers: {}, lessons: {}, review: { a: { stage: 2, due: "2026-12-01", sub: true } }, concepts: {} });
    expect(microProgressStore.fromRaw(raw).review["a"]).toEqual({ stage: 2, due: "2026-12-01", sub: true });
  });
});
