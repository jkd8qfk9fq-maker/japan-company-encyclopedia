"use client";

import { refreshAccount } from "@/lib/plan";
import { accountStore, microProgressStore, type MicroProgress } from "@/lib/storage/stores";
import type { ConceptState } from "@/lib/review-concepts";
import type { ReviewState } from "@/lib/review-queue";

/**
 * The account's side of the learning progress (JCE-276): for a reader signed in with an active
 * plan, the micro-lesson record this browser keeps — answers, finished lessons, the review queue's
 * schedule, the concept layer's practice facts, the sector tracks' days — is reconciled with the
 * one their account holds, so /learn continues on every device. The browser's store stays the
 * working copy every component reads; this module only moves records between it and
 * `/api/account/learning`. The judgement is JCE-174/175's unchanged (signed in, an active plan of
 * either kind): the record is the reader's own, and what the plan opens does not move.
 *
 * The reconciliation is the union merge of JCE-065/174/175, shaped to each part, and it never
 * drops what either side holds:
 * - an answer keeps the earlier day's (the first answer counts); the same day on both sides keeps
 *   this browser's, as the daily quiz's does;
 * - a finished lesson and a track's start/completion keep the earliest day they stand on;
 * - a review schedule keeps the earlier due day (the question comes back no later than either
 *   device had planned — a wrong answer's next-day return is never postponed by a stale device,
 *   and a correct answer's longer wait simply returns a little early), the higher stage on a tie;
 * - a concept joins its companies, authored questions and days (to the store's own caps), takes
 *   the larger of each count (a sum would count what both sides share twice, as the explore count
 *   does), and keeps mastery once either side has it, from the earliest day it was reached.
 * Every write while entitled — an answer, a finished lesson, the settings' clear-all, the
 * reconciliation itself — sends the whole record up as a replace, so a clear-all empties the
 * account too. A reader without an active plan — or not signed in — simply keeps the progress in
 * this browser, exactly as before. What travels is ids, option ids, days and counts only: no
 * question takes typed input, so an answer's choice is an option id, never free text.
 */

const ENDPOINT = "/api/account/learning";

/** This browser's record, read from the store /learn itself reads. */
export function readLocalLearning(): MicroProgress {
  return microProgressStore.get();
}

/** The union of two id/day lists: this browser's order first, then what only the other side holds, capped from the front. */
function mergeCapped(local: string[], remote: string[], cap: number): string[] {
  const seen = new Set(local);
  const merged = [...local];
  for (const id of remote) {
    if (seen.has(id)) continue;
    seen.add(id);
    merged.push(id);
  }
  return merged.slice(-cap);
}

function mergeReview(local: ReviewState, remote: ReviewState): ReviewState {
  if (local.due !== remote.due) return local.due < remote.due ? local : remote;
  const stage = Math.max(local.stage, remote.stage);
  return { stage, due: local.due, ...(local.sub || remote.sub ? { sub: true } : {}) };
}

function mergeConcept(local: ConceptState, remote: ConceptState): ConceptState {
  const masteredAt = [local.masteredAt, remote.masteredAt].filter((d): d is string => Boolean(d)).sort()[0];
  return {
    companies: mergeCapped(local.companies, remote.companies, 16),
    authored: mergeCapped(local.authored, remote.authored, 24),
    days: [...new Set([...local.days, ...remote.days])].sort().slice(-12),
    totalCorrect: Math.max(local.totalCorrect, remote.totalCorrect),
    totalWrong: Math.max(local.totalWrong, remote.totalWrong),
    streak: Math.max(local.streak, remote.streak),
    bestStage: Math.max(local.bestStage, remote.bestStage),
    mastered: local.mastered || remote.mastered,
    ...(masteredAt ? { masteredAt } : {}),
  };
}

/** The union of two records (kept pure for tests): nothing either side holds is dropped. */
export function mergeLearningRecords(local: MicroProgress, remote: MicroProgress): MicroProgress {
  const answers: MicroProgress["answers"] = { ...remote.answers };
  for (const [id, answer] of Object.entries(local.answers)) {
    const other = answers[id];
    // The first answer counts: the earlier day stands, and this browser's on the same day.
    if (!other || answer.day <= other.day) answers[id] = answer;
  }
  const lessons: MicroProgress["lessons"] = { ...remote.lessons };
  for (const [id, day] of Object.entries(local.lessons)) {
    if (!lessons[id] || day < lessons[id]!) lessons[id] = day;
  }
  const review: MicroProgress["review"] = { ...remote.review };
  for (const [id, state] of Object.entries(local.review)) {
    review[id] = review[id] ? mergeReview(state, review[id]!) : state;
  }
  const concepts: MicroProgress["concepts"] = { ...remote.concepts };
  for (const [id, state] of Object.entries(local.concepts)) {
    concepts[id] = concepts[id] ? mergeConcept(state, concepts[id]!) : state;
  }
  const tracks: MicroProgress["tracks"] = { ...remote.tracks };
  for (const [id, state] of Object.entries(local.tracks)) {
    const other = tracks[id];
    if (!other) {
      tracks[id] = state;
      continue;
    }
    const completed = [state.completed, other.completed].filter((d): d is string => Boolean(d)).sort()[0];
    tracks[id] = {
      started: state.started < other.started ? state.started : other.started,
      ...(completed ? { completed } : {}),
    };
  }
  return { answers, lessons, review, concepts, tracks };
}

export type AccountLearning =
  | { status: "ok"; learning: MicroProgress | null }
  | { status: "signed-out" }
  | { status: "plan" }
  | { status: "error" };

const isRecord = (value: unknown): value is MicroProgress => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Partial<MicroProgress>;
  const part = (x: unknown) => !!x && typeof x === "object" && !Array.isArray(x);
  return part(v.answers) && part(v.lessons) && part(v.review) && part(v.concepts) && part(v.tracks);
};

/** Asks the account for its record; the answer says plainly why not when there is none to give. */
export async function fetchAccountLearning(): Promise<AccountLearning> {
  try {
    const response = await fetch(ENDPOINT, { headers: { accept: "application/json" } });
    if (response.status === 401) return { status: "signed-out" };
    if (response.status === 403) return { status: "plan" };
    if (!response.ok) return { status: "error" };
    const body = (await response.json()) as { learning?: unknown };
    if (!isRecord(body.learning)) return { status: "ok", learning: null };
    // Through the store's own parser, so a record this code did not write degrades part by part
    // to the shapes /learn reads, never into the store whole.
    return { status: "ok", learning: microProgressStore.parse(body.learning) };
  } catch {
    return { status: "error" };
  }
}

/** Sends this browser's whole record up as the account's record. False when the account will not take it. */
export async function pushAccountLearning(learning: MicroProgress): Promise<boolean> {
  try {
    const response = await fetch(ENDPOINT, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ learning }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * After a write to the record (an answer, a finished lesson, the settings' clear-all): if this
 * browser is signed into an account whose plan is active, the new record goes up so the other
 * devices meet it. Best-effort and silent — the record in this browser already changed, and the
 * next /learn or マイページ open reconciles again either way. The account answer is refreshed
 * first when this browser has not asked yet, as with the favorites (JCE-174).
 */
export async function pushLearningIfEntitled(): Promise<void> {
  if (!accountStore.get()) await refreshAccount();
  const account = accountStore.get();
  if (!account?.email || !account.plan || account.plan.paidUntil <= Date.now()) return;
  await pushAccountLearning(readLocalLearning());
}

/**
 * The reconciliation, run when /learn or the マイページ opens: join this browser's record with
 * the account's, keep the joined record in this browser, and send it up when the account's side
 * differed. Returns the state the page renders by.
 */
export async function reconcileLearning(): Promise<AccountLearning> {
  const remote = await fetchAccountLearning();
  if (remote.status !== "ok") return remote;
  const local = readLocalLearning();
  const merged = remote.learning ? mergeLearningRecords(local, remote.learning) : local;
  if (remote.learning && JSON.stringify(merged) !== JSON.stringify(local)) microProgressStore.set(merged);
  if (!remote.learning || JSON.stringify(merged) !== JSON.stringify(remote.learning)) {
    await pushAccountLearning(merged);
  }
  return { status: "ok", learning: merged };
}
