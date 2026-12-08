/**
 * The concept layer of the review system (JCE-192, design 2026-12-04 §1.1/§1.4). Until now the review
 * queue held state per question only, so neither the reader nor the record could say "this reading has
 * settled". A concept is a bundle of readings — the kinds (and the authored questions) that practise the
 * same move on a filing — and the concept state is the second layer beside the per-question schedule:
 * it counts the facts of practice (which companies, on which days, how many correct, the best interval
 * any of its questions has reached) and derives one judgement from them, 定着 (mastered), by the fixed
 * rule in `isMastered`. The state is the learner's own record of their practice. It says nothing about
 * any company, and no score is ever combined across concepts (JCE-083: ability is not scored).
 */

export type ConceptId =
  | "shop-basics"
  | "stages-map"
  | "margin"
  | "stage-driver"
  | "yardstick"
  | "segments"
  | "cash-invest"
  | "bs-structure"
  | "details"
  | "direction"
  | "compare"
  | "filing-craft";

export type Concept = {
  id: ConceptId;
  /** The reading's name, as the concept map shows it. */
  label: string;
  /**
   * The generated kinds that practise this reading, gentlest first: the review session's retry loop
   * prefers a variation whose kind stands earlier here when it looks for an easier question.
   */
  kinds: string[];
  /** Authored structure questions that practise this reading (they carry no company). */
  authoredIds: string[];
};

export const CONCEPTS: Concept[] = [
  {
    // Level 0 (JCE-233): the fictional mock shop's readings — sales, costs, what is left, cash
    // timing and borrowing — practised only by the authored story questions, so the concept's
    // mastery is counted over those questions and days, never over companies.
    id: "shop-basics",
    label: "お店の収支（売上・かかったお金・残り・現金・借りるお金）",
    kinds: [],
    authoredIds: [
      "story-sales-total",
      "story-sales-not-profit",
      "story-other-costs",
      "story-sales-up-profit-down",
      "story-cash-timing",
      "story-unsold-stock",
      "story-borrowed-not-sales",
      "story-interest-is-cost",
      "story-shop-to-company",
      "story-what-statements-record",
    ],
  },
  {
    id: "stages-map",
    label: "段階の地図（5つの利益の並びと段の差）",
    kinds: ["relation-stages"],
    authoredIds: ["diagram-first-step", "diff-revenue-gross", "diff-gross-operating", "diff-operating-ordinary", "diff-ordinary-net", "diff-pretax-net", "classify-interest", "concept-red-stage"],
  },
  { id: "margin", label: "利益率とその変化", kinds: ["margin-shift"], authoredIds: [] },
  { id: "stage-driver", label: "どの段が動かしたか", kinds: ["stage-driver"], authoredIds: [] },
  {
    id: "yardstick",
    label: "物差しの識別（連結／単体・基準・行名）",
    kinds: ["label-reading"],
    authoredIds: ["concept-consolidated", "concept-parent-share", "concept-no-ordinary-ifrs", "concept-bank-form"],
  },
  { id: "segments", label: "事業別の読み（最大の事業・動かした事業）", kinds: ["segment-top", "segment-driver"], authoredIds: [] },
  { id: "cash-invest", label: "投資とお金の流れ", kinds: ["cf-investment"], authoredIds: [] },
  {
    id: "bs-structure",
    label: "B/Sの構造と接続（左右・流動固定・純資産）",
    kinds: ["relation-net-assets"],
    authoredIds: [
      "concept-stock-flow",
      "concept-balance",
      "concept-net-assets-vs-equity",
      "concept-retained-earnings",
      "concept-ar-inventory",
      "concept-black-ink",
      "classify-payables-section",
      "classify-receivable",
      "classify-borrowing-due",
      "classify-debt-split",
      "classify-nci",
      "procedure-borrowings",
      "procedure-net-assets-share",
      "procedure-per-employee",
    ],
  },
  {
    id: "details",
    label: "明細の読み（販管費・特別損益・運転資本・借入・のれん・減価償却）",
    kinds: ["detail-sga", "detail-special", "detail-working-capital", "detail-borrowings", "detail-goodwill", "detail-depreciation"],
    authoredIds: ["classify-impairment", "classify-goodwill", "concept-goodwill", "concept-depreciation", "concept-depreciation-pl"],
  },
  { id: "direction", label: "方向の先読み（手がかりから方向を読む）", kinds: ["growth-revenue", "growth-profit", "growth-employees", "quarterly-direction"], authoredIds: [] },
  { id: "compare", label: "2社の比べ方", kinds: ["describe", "revenue", "segment", "overseas", "quarterly", "decompose"], authoredIds: [] },
  {
    id: "filing-craft",
    label: "実物の手順（単位・△・比べられない年・地域）",
    kinds: ["region-find"],
    authoredIds: ["concept-comparability", "procedure-progress-yardstick", "procedure-quarter-compare", "procedure-unit-check", "procedure-where-stages"],
  },
];

const BY_KIND = new Map<string, Concept>();
const BY_AUTHORED_ID = new Map<string, Concept>();
for (const concept of CONCEPTS) {
  for (const kind of concept.kinds) BY_KIND.set(kind, concept);
  for (const id of concept.authoredIds) BY_AUTHORED_ID.set(id, concept);
}

export const CONCEPT_BY_ID = new Map<ConceptId, Concept>(CONCEPTS.map((c) => [c.id, c]));

/**
 * The concept a question practises. An authored structure question (no company) is matched by its id —
 * its kind (concept/classify/procedure) spans several concepts — and a generated or comparison question
 * by its kind. A question no concept claims (the retired order questions, say) returns null and simply
 * never feeds a concept state.
 */
export function conceptOfQuestion(question: { id: string; kind: string; companyId: string | null }): Concept | null {
  if (question.companyId === null) return BY_AUTHORED_ID.get(question.id) ?? null;
  return BY_KIND.get(question.kind) ?? null;
}

// ---------------------------------------------------------------------------------------------------------------
// The concept state: facts of practice, kept in the micro-progress store beside the question schedules.

export type ConceptState = {
  /** Companies a question of this concept was answered correctly for, most recent last, capped. */
  companies: string[];
  /** Authored questions of this concept answered correctly (they have no company), capped. */
  authored: string[];
  /** Days on which a question of this concept was answered correctly, most recent last, capped. */
  days: string[];
  totalCorrect: number;
  totalWrong: number;
  /** Correct answers in a row, across the concept's questions. */
  streak: number;
  /** The highest review interval any question of this concept has ever reached. */
  bestStage: number;
  mastered: boolean;
  masteredAt?: string;
};

export const emptyConceptState = (): ConceptState => ({
  companies: [],
  authored: [],
  days: [],
  totalCorrect: 0,
  totalWrong: 0,
  streak: 0,
  bestStage: 0,
  mastered: false,
});

const COMPANIES_CAP = 16;
const AUTHORED_CAP = 24;
const DAYS_CAP = 12;

const pushCapped = (list: string[], value: string, cap: number): string[] =>
  list.includes(value) ? list : [...list, value].slice(-cap);

/**
 * 定着 (design §1.4): the reading has settled when the practice behind it is varied and kept —
 * (a) correct answers span two or more companies (for a concept practised only by authored questions,
 * two or more different authored questions), (b) the correct answers fall on two or more different
 * days, and (c) some question of the concept has reached the 21-day interval (stage 3), or the concept
 * has five or more correct answers with the last three in a row.
 */
export function isMastered(state: ConceptState): boolean {
  const varied = state.companies.length >= 2 || state.authored.length >= 2;
  const acrossDays = state.days.length >= 2;
  const kept = state.bestStage >= 3 || (state.totalCorrect >= 5 && state.streak >= 3);
  return varied && acrossDays && kept;
}

export type ConceptAnswer = {
  questionId: string;
  companyId: string | null;
  correct: boolean;
  day: string;
  /** The answered question's review stage after this answer was scheduled. */
  stage: number;
};

/** Fold one answer into a concept state. Returns the new state and whether this answer settled the concept. */
export function applyConceptAnswer(prev: ConceptState | undefined, answer: ConceptAnswer): { state: ConceptState; masteredNow: boolean } {
  const state: ConceptState = prev ? { ...prev } : emptyConceptState();
  if (answer.correct) {
    state.totalCorrect += 1;
    state.streak += 1;
    state.days = pushCapped(state.days, answer.day, DAYS_CAP);
    if (answer.companyId) state.companies = pushCapped(state.companies, answer.companyId, COMPANIES_CAP);
    else state.authored = pushCapped(state.authored, answer.questionId, AUTHORED_CAP);
    state.bestStage = Math.max(state.bestStage, answer.stage);
  } else {
    state.totalWrong += 1;
    state.streak = 0;
  }
  const masteredNow = !state.mastered && isMastered(state);
  if (masteredNow) {
    state.mastered = true;
    state.masteredAt = answer.day;
  }
  return { state, masteredNow };
}
