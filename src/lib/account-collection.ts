"use client";

import { refreshAccount } from "@/lib/plan";
import { mergeFavoriteIds } from "@/lib/account-favorites";
import {
  accountStore,
  activityStore,
  discoveredStore,
  exploreStepsStore,
  quizStore,
  type QuizAnswer,
} from "@/lib/storage/stores";

/**
 * The account's side of the discovery collection record (JCE-175): for a reader signed in with an
 * active plan, the raw records the collection page is drawn from — the companies met in DISCOVER,
 * the days explored, the daily quiz's answers and the explore count — are reconciled with the one
 * their account holds, so the マイ企業図鑑 collection, the streak and the achievements are the same
 * on every device. The streak and the achievements are computed from these records (src/lib/streak.ts,
 * src/lib/achievements.ts) and stored nowhere; carrying the records carries them. The browser's
 * stores stay the working copies every component reads; this module only moves records between
 * them and `/api/account/collection`.
 *
 * The reconciliation is the union merge of JCE-065/174, shaped to each record: the met companies
 * and the explored days join (never dropping what either side holds), a day's quiz answer keeps
 * this browser's (the first answer counts, per browser), and the explore count takes the larger
 * (it only grows; a sum would count what both sides share twice). Every write while entitled —
 * a company met, the settings' clear-all, the reconciliation itself — sends the whole record up
 * as a replace, so a clear-all empties the account too. A reader without an active plan — or not
 * signed in — simply keeps the record in this browser, exactly as before.
 */

const ENDPOINT = "/api/account/collection";

/** The record as both sides hold it: the four stores' contents, nothing else. */
export type CollectionRecord = {
  discovered: string[];
  activityDays: string[];
  quizAnswers: Record<string, QuizAnswer>;
  exploreSteps: number;
};

/** This browser's record, read from the stores the collection page reads. */
export function readLocalCollection(): CollectionRecord {
  return {
    discovered: discoveredStore.get(),
    activityDays: activityStore.get(),
    quizAnswers: quizStore.get(),
    exploreSteps: exploreStepsStore.get(),
  };
}

/** Keeps a merged record in this browser's stores, writing only what actually changed. */
export function applyCollection(record: CollectionRecord): void {
  if (JSON.stringify(record.discovered) !== JSON.stringify(discoveredStore.get())) discoveredStore.set(record.discovered);
  if (JSON.stringify(record.activityDays) !== JSON.stringify(activityStore.get())) activityStore.set(record.activityDays);
  if (JSON.stringify(record.quizAnswers) !== JSON.stringify(quizStore.get())) quizStore.set(record.quizAnswers);
  if (record.exploreSteps !== exploreStepsStore.get()) exploreStepsStore.set(record.exploreSteps);
}

/**
 * The union of two records (kept pure for tests): this browser's order first for the companies met,
 * the days joined and kept to the store's own last-400, this browser's answer where both hold a
 * day's, and the larger explore count.
 */
export function mergeCollectionRecords(local: CollectionRecord, remote: CollectionRecord): CollectionRecord {
  return {
    discovered: mergeFavoriteIds(local.discovered, remote.discovered),
    activityDays: [...new Set([...local.activityDays, ...remote.activityDays])].sort().slice(-400),
    quizAnswers: { ...remote.quizAnswers, ...local.quizAnswers },
    exploreSteps: Math.max(local.exploreSteps, remote.exploreSteps),
  };
}

export type AccountCollection =
  | { status: "ok"; collection: CollectionRecord | null }
  | { status: "signed-out" }
  | { status: "plan" }
  | { status: "error" };

const isRecord = (value: unknown): value is CollectionRecord => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Partial<CollectionRecord>;
  return (
    Array.isArray(v.discovered) &&
    Array.isArray(v.activityDays) &&
    !!v.quizAnswers &&
    typeof v.quizAnswers === "object" &&
    !Array.isArray(v.quizAnswers) &&
    typeof v.exploreSteps === "number"
  );
};

/** Asks the account for its record; the answer says plainly why not when there is none to give. */
export async function fetchAccountCollection(): Promise<AccountCollection> {
  try {
    const response = await fetch(ENDPOINT, { headers: { accept: "application/json" } });
    if (response.status === 401) return { status: "signed-out" };
    if (response.status === 403) return { status: "plan" };
    if (!response.ok) return { status: "error" };
    const body = (await response.json()) as { collection?: unknown };
    return { status: "ok", collection: isRecord(body.collection) ? body.collection : null };
  } catch {
    return { status: "error" };
  }
}

/** Sends this browser's whole record up as the account's record. False when the account will not take it. */
export async function pushAccountCollection(collection: CollectionRecord): Promise<boolean> {
  try {
    const response = await fetch(ENDPOINT, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ collection }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * After a write to the record (a company met, the settings' clear-all): if this browser is signed
 * into an account whose plan is active, the new record goes up so the other devices meet it.
 * Best-effort and silent — the record in this browser already changed, and the collection page
 * reconciles again on its next open either way. The account answer is refreshed first when this
 * browser has not asked yet, as with the favorites (JCE-174).
 */
export async function pushCollectionIfEntitled(): Promise<void> {
  if (!accountStore.get()) await refreshAccount();
  const account = accountStore.get();
  if (!account?.email || !account.plan || account.plan.paidUntil <= Date.now()) return;
  await pushAccountCollection(readLocalCollection());
}

/**
 * The collection page's reconciliation, run when it opens for a signed-in reader: join this
 * browser's record with the account's, keep the joined record in this browser, and send it up
 * when the account's side differed. Returns the state the page renders by.
 */
export async function reconcileCollection(): Promise<AccountCollection> {
  const remote = await fetchAccountCollection();
  if (remote.status !== "ok") return remote;
  const local = readLocalCollection();
  const merged = remote.collection ? mergeCollectionRecords(local, remote.collection) : local;
  if (remote.collection && JSON.stringify(merged) !== JSON.stringify(local)) applyCollection(merged);
  if (!remote.collection || JSON.stringify(merged) !== JSON.stringify(remote.collection)) {
    await pushAccountCollection(merged);
  }
  return { status: "ok", collection: merged };
}
