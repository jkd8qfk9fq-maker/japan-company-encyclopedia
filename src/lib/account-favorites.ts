"use client";

import { refreshAccount } from "@/lib/plan";
import { accountStore, favoritesStore } from "@/lib/storage/stores";

/**
 * The account's side of the followed companies (JCE-174): for a reader signed in with an active
 * plan, the list this browser keeps is reconciled with the one their account holds, so the
 * マイ企業図鑑 is the same on every device. The browser's store stays the working copy every
 * component reads; this module only moves lists between it and `/api/account/favorites`.
 *
 * The reconciliation is the union merge of JCE-065's move-by-mail: the マイページ joins the two
 * lists (never dropping a company either side holds), and every follow or unfollow while entitled
 * sends the whole list up as a replace, so a removal travels too. A reader without an active
 * plan — or not signed in — simply keeps the list in this browser, exactly as before.
 */

const ENDPOINT = "/api/account/favorites";

/**
 * The union of two lists (kept pure for tests): this browser's order first, then the companies
 * only the other side holds, in its order. No duplicates, nothing dropped.
 */
export function mergeFavoriteIds(local: string[], remote: string[]): string[] {
  const seen = new Set(local);
  const merged = [...local];
  for (const id of remote) {
    if (seen.has(id)) continue;
    seen.add(id);
    merged.push(id);
  }
  return merged;
}

export type AccountFavorites =
  | { status: "ok"; favorites: string[] }
  | { status: "signed-out" }
  | { status: "plan" }
  | { status: "error" };

/** Asks the account for its list; the answer says plainly why not when there is none to give. */
export async function fetchAccountFavorites(): Promise<AccountFavorites> {
  try {
    const response = await fetch(ENDPOINT, { headers: { accept: "application/json" } });
    if (response.status === 401) return { status: "signed-out" };
    if (response.status === 403) return { status: "plan" };
    if (!response.ok) return { status: "error" };
    const body = (await response.json()) as { favorites?: unknown };
    const favorites = Array.isArray(body.favorites) ? body.favorites.filter((id): id is string => typeof id === "string") : [];
    return { status: "ok", favorites };
  } catch {
    return { status: "error" };
  }
}

/** Sends this browser's whole list up as the account's list. False when the account will not take it. */
export async function pushAccountFavorites(favorites: string[]): Promise<boolean> {
  try {
    const response = await fetch(ENDPOINT, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ favorites }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * After a follow or an unfollow: if this browser is signed into an account whose plan is active,
 * the new list goes up so the other devices meet it. Best-effort and silent — the list in this
 * browser already changed, and the マイページ reconciles again on its next open either way. The
 * account answer is refreshed first when this browser has not asked yet, so a subscriber who has
 * only been reading is still recognised.
 */
export async function pushFavoritesIfEntitled(): Promise<void> {
  if (!accountStore.get()) await refreshAccount();
  const account = accountStore.get();
  if (!account?.email || !account.plan || account.plan.paidUntil <= Date.now()) return;
  await pushAccountFavorites(favoritesStore.get());
}

/**
 * The マイページ's reconciliation, run when it opens for a signed-in reader: join this browser's
 * list with the account's, keep the joined list in this browser, and send it up when the account's
 * side differed. Returns the state the page renders by.
 */
export async function reconcileFavorites(): Promise<AccountFavorites> {
  const remote = await fetchAccountFavorites();
  if (remote.status !== "ok") return remote;
  const local = favoritesStore.get();
  const merged = mergeFavoriteIds(local, remote.favorites);
  if (merged.length !== local.length) favoritesStore.set(merged);
  if (merged.length !== remote.favorites.length || merged.some((id, i) => id !== remote.favorites[i])) {
    await pushAccountFavorites(merged);
  }
  return { status: "ok", favorites: merged };
}
