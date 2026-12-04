import { addDays } from "@/lib/jst-dates";

/**
 * The review queue (JCE-082, rebuilt in JCE-190): spaced repetition over six intervals. A question
 * answered in a lesson comes back after a day; each time it is answered right it waits longer
 * (1 → 3 → 7 → 21 → 45 → 90 days), so a question that has been remembered for three weeks still
 * returns four times a year instead of graduating out of the reader's life. A wrong answer no longer
 * sends the question back to the start: it drops two intervals and returns the next day, because
 * re-climbing from zero after one miss made the total re-learning load explode (design 2026-12-04 §1.2).
 * A correct answer that needed a staged hint keeps its interval and waits only half as long: the
 * reading was found, but with scaffolding, so the next meeting comes sooner without pretending the
 * hint was never opened. Nothing about the queue punishes: a question that waits is not lost, lateness
 * is never penalised, and the queue simply holds what is due, however long the reader was away.
 */

export const REVIEW_INTERVALS_DAYS = [1, 3, 7, 21, 45, 90] as const;

export type ReviewState = {
  /** How many intervals the question has climbed, capped at the last one. */
  stage: number;
  /** The JST day (YYYY-MM-DD) from which the question is due again. */
  due: string;
  /**
   * A variation of this question was served in its place once (JCE-190, design §1.3): until the
   * question itself is answered again, the session builder will not substitute for it a second time,
   * so a question and its variations alternate instead of the question starving behind its own pool.
   */
  sub?: boolean;
};

export type ScheduleOptions = {
  /** The answer was reached with a staged hint open. */
  hintUsed?: boolean;
  /**
   * The answer belongs to the in-session retry loop (the same question re-asked at the end of the
   * session it was missed in): the schedule the miss set stands, and this answer moves nothing.
   */
  freeze?: boolean;
};

export function scheduleReview(prev: ReviewState | undefined, correct: boolean, day: string, opts: ScheduleOptions = {}): ReviewState {
  if (opts.freeze) return prev ?? { stage: 0, due: addDays(day, REVIEW_INTERVALS_DAYS[0]) };
  if (!correct) {
    const stage = Math.max(0, (prev?.stage ?? 0) - 2);
    return { stage, due: addDays(day, REVIEW_INTERVALS_DAYS[0]) };
  }
  if (opts.hintUsed) {
    const stage = prev?.stage ?? 0;
    const wait = Math.max(1, Math.ceil(REVIEW_INTERVALS_DAYS[stage]! / 2));
    return { stage, due: addDays(day, wait) };
  }
  const stage = prev ? Math.min(prev.stage + 1, REVIEW_INTERVALS_DAYS.length - 1) : 0;
  return { stage, due: addDays(day, REVIEW_INTERVALS_DAYS[stage]) };
}

/** The ids due on or before `today`, most overdue first. */
export function dueReviewIds(review: Record<string, ReviewState>, today: string): string[] {
  return Object.entries(review)
    .filter(([, s]) => s.due <= today)
    .sort((a, b) => a[1].due.localeCompare(b[1].due) || a[0].localeCompare(b[0]))
    .map(([id]) => id);
}
