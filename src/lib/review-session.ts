import type { MicroQuestion } from "@/lib/micro-lessons";
import { conceptOfQuestion, CONCEPT_BY_ID, type Concept } from "@/lib/review-concepts";
import { dueReviewIds, type ReviewState } from "@/lib/review-queue";
import type { MicroProgress } from "@/lib/storage/stores";

/**
 * The review session builder (JCE-190, design 2026-12-04 §1.3/§1.5/§2.5). The queue used to be a list
 * of questions: everything due, in one sitting, the same question asked again. It is now a queue of
 * concepts with the pools as its supply. A session takes at most `limit` due questions, most overdue
 * first; a due question in the middle intervals is met by a variation of the same reading — a different
 * company, a different period, a different way of asking — so what is practised is the reading, not the
 * memory of one question. The question itself is served on the first return (the day after it was
 * learned), at the long intervals (stage 4 and beyond, where the check is retention of that question),
 * and whenever a variation already stood in for it once. Among substitutions, roughly every other one
 * prefers a company from a different industry than the original question's, so the reading is also
 * practised across sectors (the transfer share of design §2.5). The chosen items are then interleaved:
 * the same concept never sits twice in a row, and the same kind never three times.
 */

export const REVIEW_SESSION_LIMIT = 10;

export type ReviewSessionItem = {
  q: MicroQuestion;
  /** The due question this variation stands in for, when the item is a substitution. */
  substitutedFor?: string;
};

export type ReviewSession = {
  items: ReviewSessionItem[];
  /** How many questions were due when the session was built. */
  dueTotal: number;
  /** Due questions this session did not take; they wait for the next session, today or later. */
  remaining: number;
};

const conceptKey = (q: MicroQuestion): string => conceptOfQuestion(q)?.id ?? `kind:${q.kind}`;

function interleave(items: ReviewSessionItem[]): ReviewSessionItem[] {
  const rest = [...items];
  const out: ReviewSessionItem[] = [];
  while (rest.length > 0) {
    const last = out.at(-1);
    const lastKind = last?.q.kind;
    const kindRun = lastKind ? out.slice(-2).filter((x) => x.q.kind === lastKind).length : 0;
    const pick = rest.findIndex((item) => {
      if (last && conceptKey(item.q) === conceptKey(last.q)) return false;
      if (lastKind && item.q.kind === lastKind && kindRun >= 2) return false;
      return true;
    });
    out.push(rest.splice(pick >= 0 ? pick : 0, 1)[0]!);
  }
  return out;
}

export function buildReviewSession(
  progress: MicroProgress,
  today: string,
  universe: MicroQuestion[],
  limit: number = REVIEW_SESSION_LIMIT,
): ReviewSession {
  const byId = new Map(universe.map((q) => [q.id, q]));
  const dueIds = dueReviewIds(progress.review, today).filter((id) => byId.has(id));
  const taken = new Set<string>();
  const items: ReviewSessionItem[] = [];
  let substitutions = 0;

  const findVariation = (original: MicroQuestion, concept: Concept): MicroQuestion | null => {
    const candidates = universe.filter((q) => {
      if (q.id === original.id || taken.has(q.id)) return false;
      return conceptOfQuestion(q)?.id === concept.id;
    });
    if (candidates.length === 0) return null;
    // Transfer across sectors (design §2.5): substitutions alternate their industry preference, so
    // about a third of the session's meetings happen away from the company — and the industry — the
    // reading was learned on. The first substitution keeps the original's industry when it can.
    const preferOtherIndustry = substitutions % 3 === 2;
    const rank = (q: MicroQuestion): number => {
      let score = 0;
      if (original.companyId !== null && q.companyId !== null && q.companyId !== original.companyId) score -= 4;
      if (original.companyId === null && q.companyId === null && q.id !== original.id) score -= 4;
      const otherIndustry = q.industry != null && original.industry != null && q.industry !== original.industry;
      if (preferOtherIndustry ? otherIndustry : !otherIndustry) score -= 2;
      if (!progress.answers[q.id] && !progress.review[q.id]) score -= 1; // a question never met yet, before one already in rotation
      return score;
    };
    return [...candidates].sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))[0] ?? null;
  };

  for (const id of dueIds) {
    if (items.length >= limit) break;
    const q = byId.get(id)!;
    const state: ReviewState = progress.review[id]!;
    const serveSelf = state.stage === 0 || state.stage >= 4 || state.sub === true;
    const concept = conceptOfQuestion(q);
    const variation = !serveSelf && concept ? findVariation(q, concept) : null;
    if (variation) {
      items.push({ q: variation, substitutedFor: id });
      taken.add(variation.id);
      substitutions += 1;
    } else {
      items.push({ q });
      taken.add(id);
    }
  }

  return { items: interleave(items), dueTotal: dueIds.length, remaining: dueIds.length - items.length };
}

/**
 * The easier variation the retry loop serves right after a miss (design §1.5): a question of the same
 * reading, gentler than the one missed — an authored question of the concept first (it teaches the
 * reading with no company's figures in the way), then a kind that stands earlier in the concept's own
 * order, then any other question of the concept. Null when the pools have nothing of the concept left.
 */
export function pickEasyVariation(missed: MicroQuestion, universe: MicroQuestion[], excludeIds: ReadonlySet<string>): MicroQuestion | null {
  const concept = conceptOfQuestion(missed);
  if (!concept) return null;
  const missedKindAt = concept.kinds.indexOf(missed.kind);
  const candidates = universe.filter((q) => q.id !== missed.id && !excludeIds.has(q.id) && conceptOfQuestion(q)?.id === concept.id);
  const rank = (q: MicroQuestion): number => {
    if (q.companyId === null) return 0; // an authored question of the concept
    const at = concept.kinds.indexOf(q.kind);
    if (missedKindAt >= 0 && at >= 0 && at < missedKindAt) return 1; // a gentler kind of the same reading
    if (q.companyId !== missed.companyId) return 2;
    return 3;
  };
  return [...candidates].sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id))[0] ?? null;
}

/** The concept a session item practises, for the caller's own bookkeeping. */
export const sessionConceptOf = (q: MicroQuestion) => {
  const concept = conceptOfQuestion(q);
  return concept ? CONCEPT_BY_ID.get(concept.id) : undefined;
};
