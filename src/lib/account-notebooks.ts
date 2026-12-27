"use client";

import { parseNotebook, type Notebook } from "@/lib/notebook";
import { accountStore, notebooksStore, notebookSyncStore, type NotebookSync } from "@/lib/storage/stores";

/**
 * The account's side of the 分析ノート (JCE-445). Off until the reader switches it on, on each device: a notebook holds what
 * they wrote. The browser's store stays the working copy; what travels is only the notebooks that changed.
 *
 * For each notebook this device remembers the account's version it last met and a mark of the content then. That is
 * enough to tell who changed it since: one side → that side's stands; both → both are kept, the device's as a copy of
 * its own. Nothing written is ever overwritten by something written elsewhere.
 */

const ENDPOINT = "/api/account/notebooks";
/** The Worker takes 4 MB a request; a full notebook in Japanese can pass 1 MB. */
const BATCH = 1_200_000;

export type RemoteNotebook = { id: string; version: number; /** null: unchanged since the version this device named. */ notebook: Notebook | null };
export type Share = { token: string; notebookId: string; whole: boolean; consentAt: string };
export type Put = { notebook: Notebook; base: number | null };
export type Plan = { notebooks: Notebook[]; seen: NotebookSync["seen"]; put: Put[]; remove: { id: string; base: number }[]; copies: number };

/** A short mark of the content (FNV-1a over both halves), so the browser need not keep every notebook twice. */
export function markOf(value: unknown): string {
  const text = JSON.stringify(value);
  let [a, b] = [0x811c9dc5, 0x1000193];
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 0x01000193);
    b = Math.imul(b ^ text.charCodeAt(i), 0x5bd1e995) + i;
  }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}${text.length.toString(36)}`;
}

/** What to keep here and what to send, from both sides and what this device last saw. Pure, for tests. */
export function planSync(local: Notebook[], seen: NotebookSync["seen"], remote: RemoteNotebook[], copyName: (name: string) => string, newId: (i: number) => string): Plan {
  const theirs = new Map(remote.map((r) => [r.id, r]));
  const plan: Plan = { notebooks: [], seen: {}, put: [], remove: [], copies: 0 };
  for (const book of local) {
    const r = theirs.get(book.id);
    const s = seen[book.id];
    const mine = markOf(book);
    theirs.delete(book.id);
    if (!r) {
      // Gone from the account: deleted on another device, unless this one has written in it since.
      if (s && s.m === mine) continue;
      plan.notebooks.push(book);
      plan.put.push({ notebook: book, base: null });
      continue;
    }
    const edited = !s || s.m !== mine;
    const moved = r.notebook !== null && (!s || s.v !== r.version);
    if (moved && markOf(r.notebook) !== mine) {
      if (edited) {
        const copy = { ...book, id: newId(plan.copies++), name: copyName(book.name) };
        plan.notebooks.push(copy);
        plan.put.push({ notebook: copy, base: null });
      }
      plan.notebooks.push(r.notebook!);
      plan.seen[book.id] = { v: r.version, m: markOf(r.notebook) };
      continue;
    }
    plan.notebooks.push(book);
    if (moved || !edited) plan.seen[book.id] = { v: r.version, m: mine };
    else {
      plan.seen[book.id] = s ?? { v: r.version, m: "" };
      plan.put.push({ notebook: book, base: r.version });
    }
  }
  for (const r of theirs.values()) {
    const s = seen[r.id];
    // Deleted here, and untouched there since: the deletion goes up. Written in there since: it comes back.
    if (s && s.v === r.version) {
      plan.remove.push({ id: r.id, base: r.version });
      plan.seen[r.id] = s;
    } else if (r.notebook) {
      plan.notebooks.push(r.notebook);
      plan.seen[r.id] = { v: r.version, m: markOf(r.notebook) };
    }
  }
  return plan;
}

export type SyncState = "ok" | "signed-out" | "plan" | "full" | "emptied" | "storage" | "error";
export type SyncResult = { state: SyncState; copies: number };

const send = (path: string, method: "PUT" | "POST", body: unknown) =>
  fetch(`${ENDPOINT}${path}`, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const stateOf = (status: number): SyncState => (status === 401 ? "signed-out" : status === 403 ? "plan" : status === 409 ? "full" : "error");

/** The account this device's record of versions belongs to; another reader signing in here starts from nothing. */
const owner = (): string | null => { const email = accountStore.get()?.email; return email ? markOf(email) : null; };
export const syncOn = (sync: NotebookSync | null, email: string | null | undefined): boolean => !!sync && !!email && sync.account === markOf(email);

async function push(put: Put[], remove: Plan["remove"]): Promise<{ state: SyncState; conflicts: number }> {
  let conflicts = 0;
  const waiting = [...put];
  let removing = remove;
  while (waiting.length > 0 || removing.length > 0) {
    const batch: Put[] = [];
    for (let size = 0; waiting.length > 0; ) {
      size += JSON.stringify(waiting[0]).length;
      if (batch.length > 0 && size > BATCH) break;
      batch.push(waiting.shift()!);
    }
    const response = await send("", "PUT", { put: batch, remove: removing });
    const answer = (await response.json().catch(() => ({}))) as { saved?: Record<string, number>; conflicts?: string[] };
    const sync = notebookSyncStore.get();
    if (!sync) return { state: "ok", conflicts }; // switched off meanwhile
    const seen = { ...sync.seen };
    for (const { notebook } of batch) if (answer.saved?.[notebook.id]) seen[notebook.id] = { v: answer.saved[notebook.id]!, m: markOf(notebook) };
    if (response.ok) for (const { id } of removing) if (!answer.conflicts?.includes(id)) delete seen[id];
    notebookSyncStore.set({ ...sync, seen });
    if (!response.ok) return { state: stateOf(response.status), conflicts };
    conflicts += answer.conflicts?.length ?? 0;
    removing = [];
  }
  return { state: "ok", conflicts };
}

let running: Promise<SyncResult> | null = null;
/** Both directions; one at a time, so two never work from the same remembered versions. */
export function syncNotebooks(copyName: (name: string) => string): Promise<SyncResult> {
  running ??= (async (): Promise<SyncResult> => {
    let copies = 0;
    try {
      // A second round only when another device wrote between the reading and the sending.
      for (let round = 0; round < 3; round++) {
        const before = notebookSyncStore.get();
        if (!before || before.account !== owner()) return { state: "signed-out", copies };
        const have = Object.entries(before.seen).map(([id, s]) => `${id}:${s.v}`).join(",");
        const response = await fetch(`${ENDPOINT}?have=${have}`, { headers: { accept: "application/json" } });
        if (!response.ok) return { state: stateOf(response.status), copies };
        const body = (await response.json()) as { notebooks: { id: string; version: number; notebook: unknown }[]; canSave: boolean };
        const remote = body.notebooks.map((r): RemoteNotebook => ({ id: r.id, version: r.version, notebook: r.notebook ? parseNotebook(r.notebook) : null }));
        // An account emptied as a whole is a reader withdrawing it, not deleting each notebook: this device keeps its own.
        if (remote.length === 0 && Object.keys(before.seen).length > 0) {
          notebookSyncStore.set(null);
          return { state: "emptied", copies };
        }
        // From here to the writes nothing waits, so what the reader typed during the request is in `local`.
        const local = notebooksStore.get();
        const stamp = Date.now().toString(36);
        const plan = planSync(local, before.seen, remote, copyName, (i) => `n${stamp}${i}`);
        if (JSON.stringify(plan.notebooks) !== JSON.stringify(local) && !notebooksStore.set(plan.notebooks)) return { state: "storage", copies };
        notebookSyncStore.set({ ...before, seen: plan.seen });
        copies += plan.copies;
        if (plan.put.length + plan.remove.length === 0) return { state: body.canSave ? "ok" : "plan", copies };
        const sent = await push(plan.put, plan.remove);
        if (sent.state !== "ok" || sent.conflicts === 0) return { state: sent.state, copies };
      }
      return { state: "error", copies };
    } catch {
      return { state: "error", copies };
    }
  })().finally(() => { running = null; });
  return running;
}

/** Whether this device holds something the account does not yet: decides if a pause in typing needs a request at all. */
export function unsent(books: Notebook[], sync: NotebookSync | null): boolean {
  if (!sync) return false;
  return books.some((b) => sync.seen[b.id]?.m !== markOf(b)) || Object.keys(sync.seen).some((id) => !books.some((b) => b.id === id));
}

export function switchOn(): boolean {
  const account = owner();
  return account !== null && notebookSyncStore.set({ account, seen: {} });
}
export const switchOff = () => notebookSyncStore.set(null);

/** Takes every copy and every share off the account. This device's notebooks stay. */
export async function clearAccountNotebooks(): Promise<boolean> {
  try {
    if (!(await send("/clear", "POST", {})).ok) return false;
    switchOff();
    return true;
  } catch {
    return false;
  }
}

// ---- Sharing ---------------------------------------------------------------------------------------------------------

export async function fetchShares(): Promise<Share[] | null> {
  try {
    const response = await fetch(`${ENDPOINT}?shares`);
    return response.ok ? ((await response.json()) as { shares: Share[] }).shares : null;
  } catch {
    return null;
  }
}

/** Shares this copy of the notebook. Called only from the button the reader presses after ticking the consent. */
export async function shareNotebook(notebook: Notebook, whole: boolean): Promise<{ token: string; shares: Share[] } | SyncState> {
  try {
    // What is not to be shown is not sent either.
    const copy: Notebook = { ...notebook, read: {}, ...(whole ? {} : { notes: {}, clips: [] }) };
    const response = await send("/share", "POST", { notebook: copy, whole, consent: true });
    return response.ok ? ((await response.json()) as { token: string; shares: Share[] }) : stateOf(response.status);
  } catch {
    return "error";
  }
}

export async function unshareNotebook(id: string): Promise<Share[] | null> {
  try {
    const response = await send("/unshare", "POST", { id });
    return response.ok ? ((await response.json()) as { shares: Share[] }).shares : null;
  } catch {
    return null;
  }
}

/** The token follows the #, so opening the page tells no server log or analytics which notebook it is. */
export const shareHash = (token: string) => `#s=${token}`;
export const tokenIn = (hash: string): string | null => /^#s=([A-Za-z0-9_-]{43})$/.exec(hash)?.[1] ?? null;

export async function openShared(token: string, id: string): Promise<{ notebook: Notebook; sharedOn: string } | "gone" | "error"> {
  try {
    const response = await fetch(`/api/notebooks/shared/${token}`);
    if (response.status === 404) return "gone";
    if (!response.ok) return "error";
    const body = (await response.json()) as { notebook: Notebook; sharedOn: string };
    const notebook = parseNotebook({ ...body.notebook, id, read: {} });
    return notebook ? { notebook, sharedOn: body.sharedOn } : "error";
  } catch {
    return "error";
  }
}
