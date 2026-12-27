import { parseNotebook, type Notebook } from "../../src/lib/notebook";
import type { BillingStore } from "../billing/store";
import { randomKey } from "../sync/api";
import { accountPlan, json, signedInEmail, type AccountEnv } from "./api";
import { ignoreMissingTable, type AccountStore, type D1Like } from "./store";

/**
 * 分析ノート on the account (JCE-445). A notebook holds what the reader wrote, so nothing arrives here until they switch
 * saving on, and nothing is shown to anyone until they agree to share that one notebook.
 *
 * Writing needs an active plan, as the other records an account holds (JCE-174). Reading one's own notebooks back,
 * deleting them and withdrawing a share need only the sign-in: a lapsed plan must not hold a reader's writing, or keep
 * it public.
 */

/** More than one device can hold ten each, and joining them drops none. */
const NOTEBOOKS_LIMIT = 50;
const BODY_BYTES = 4 * 1024 * 1024;
/** D1 refuses a row above 2 MB. */
const RECORD_BYTES = 1_800_000;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

export type NotebookRow = { id: string; version: number; notebook: Notebook };
export type ShareRow = { token: string; notebookId: string; notebook: Notebook; whole: boolean; consentAt: string };

export type NotebookStore = {
  /** Every notebook's version; the body is left out for those the caller already has. */
  list(email: string, have: Map<string, number>): Promise<{ id: string; version: number; notebook: Notebook | null }[]>;
  get(email: string, id: string): Promise<NotebookRow | null>;
  /** Writes only over the version named (null: only where there is none). False when it has moved on. */
  put(email: string, notebook: Notebook, base: number | null, version: number): Promise<boolean>;
  remove(email: string, id: string, base: number): Promise<boolean>;
  removeAll(email: string): Promise<void>;
  shares(email: string): Promise<Omit<ShareRow, "notebook">[]>;
  /** Keeps the token of a notebook already shared, so the link handed out goes on working. */
  share(email: string, row: ShareRow): Promise<string>;
  unshare(email: string, notebookId: string): Promise<void>;
  shared(token: string): Promise<ShareRow | null>;
};

type Raw = { id: string; version: number; record: string | null };
type RawShare = { token: string; notebook_id: string; record: string; whole: number; consent_at: string };
const read = (record: string): Notebook | null => {
  try {
    return parseNotebook(JSON.parse(record));
  } catch {
    return null;
  }
};

export function d1NotebookStore(db: D1Like): NotebookStore {
  const row = (email: string, id: string) =>
    db.prepare("SELECT id, version, record FROM account_notebooks WHERE email = ? AND id = ?").bind(email, id).first<Raw>();
  return {
    async list(email, have) {
      const { results } = await db.prepare("SELECT id, version FROM account_notebooks WHERE email = ? ORDER BY id DESC").bind(email).all<Raw>();
      return Promise.all(
        results.map(async ({ id, version }) => {
          if (have.get(id) === version) return { id, version, notebook: null };
          const full = await row(email, id);
          return { id, version: full?.version ?? version, notebook: full?.record ? read(full.record) : null };
        }),
      );
    },
    async get(email, id) {
      const found = await row(email, id);
      const notebook = found?.record ? read(found.record) : null;
      return found && notebook ? { id, version: found.version, notebook } : null;
    },
    // RETURNING rather than a count of changes: the row comes back only when this statement wrote it.
    async put(email, notebook, base, version) {
      const record = JSON.stringify(notebook);
      const wrote =
        base === null
          ? await db.prepare("INSERT INTO account_notebooks (email, id, record, version) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING id").bind(email, notebook.id, record, version).first()
          : await db.prepare("UPDATE account_notebooks SET record = ?, version = ? WHERE email = ? AND id = ? AND version = ? RETURNING id").bind(record, version, email, notebook.id, base).first();
      return wrote !== null;
    },
    async remove(email, id, base) {
      return (await db.prepare("DELETE FROM account_notebooks WHERE email = ? AND id = ? AND version = ? RETURNING id").bind(email, id, base).first()) !== null;
    },
    async removeAll(email) {
      // Shares first: if the second statement fails, nothing is left public.
      for (const table of ["notebook_shares", "account_notebooks"]) await ignoreMissingTable(() => db.prepare(`DELETE FROM ${table} WHERE email = ?`).bind(email).run());
    },
    async shares(email) {
      const { results } = await db.prepare("SELECT token, notebook_id, whole, consent_at FROM notebook_shares WHERE email = ?").bind(email).all<RawShare>();
      return results.map((r) => ({ token: r.token, notebookId: r.notebook_id, whole: r.whole === 1, consentAt: r.consent_at }));
    },
    async share(email, s) {
      const kept = await db
        .prepare(
          "INSERT INTO notebook_shares (token, email, notebook_id, record, whole, consent_at) VALUES (?, ?, ?, ?, ?, ?) " +
            "ON CONFLICT(email, notebook_id) DO UPDATE SET record = excluded.record, whole = excluded.whole, consent_at = excluded.consent_at RETURNING token",
        )
        .bind(s.token, email, s.notebookId, JSON.stringify(s.notebook), s.whole ? 1 : 0, s.consentAt)
        .first<{ token: string }>();
      return kept?.token ?? s.token;
    },
    async unshare(email, notebookId) {
      await db.prepare("DELETE FROM notebook_shares WHERE email = ? AND notebook_id = ?").bind(email, notebookId).run();
    },
    async shared(token) {
      const r = await db.prepare("SELECT token, notebook_id, record, whole, consent_at FROM notebook_shares WHERE token = ?").bind(token).first<RawShare>();
      const notebook = r ? read(r.record) : null;
      return r && notebook ? { token: r.token, notebookId: r.notebook_id, notebook, whole: r.whole === 1, consentAt: r.consent_at } : null;
    },
  };
}

const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
const isVersion = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v > 0;

export async function handleNotebooks(
  request: Request,
  env: AccountEnv,
  accounts: AccountStore | null,
  billing: BillingStore | null,
  notebooks: NotebookStore | null,
  now = new Date(),
): Promise<Response> {
  const url = new URL(request.url);
  const nowMs = now.getTime();
  if (!accounts || !billing || !notebooks) return json({ error: "not-configured" }, 503);
  const allowed = async (kind: string) =>
    !env.ACCOUNT_LIMIT || (await env.ACCOUNT_LIMIT.limit({ key: `${kind}:${request.headers.get("cf-connecting-ip") ?? "unknown"}` })).success;

  // The one door without a sign-in: a link its owner agreed to hand out. Nothing about the owner is in the answer.
  if (url.pathname.startsWith("/api/notebooks/shared/")) {
    if (request.method !== "GET") return json({ error: "method" }, 405);
    if (!(await allowed("shared"))) return json({ error: "rate" }, 429);
    const token = url.pathname.slice("/api/notebooks/shared/".length);
    const found = TOKEN.test(token) ? await notebooks.shared(token) : null;
    if (!found) return json({ error: "not-found" }, 404);
    return json({ notebook: found.notebook, whole: found.whole, sharedOn: found.consentAt.slice(0, 10) }, 200, { "x-robots-tag": "noindex" });
  }

  const root = url.pathname === "/api/account/notebooks";
  const action = root ? null : url.pathname.slice("/api/account/notebooks/".length);
  if (!root && !["share", "unshare", "clear"].includes(action!)) return json({ error: "not-found" }, 404);
  const email = await signedInEmail(request, accounts, nowMs);

  if (root && request.method === "GET") {
    if (!email) return json({ error: "session" }, 401);
    if (url.searchParams.has("shares")) return json({ shares: await notebooks.shares(email) });
    const have = new Map((url.searchParams.get("have") ?? "").split(",").slice(0, NOTEBOOKS_LIMIT).map((pair) => { const [id, v] = pair.split(":"); return [id!, Number(v)] as const; }));
    const [rows, plan] = await Promise.all([notebooks.list(email, have), accountPlan(billing, accounts, email, nowMs)]);
    return json({ notebooks: rows, canSave: plan.active });
  }

  if (request.method !== (root ? "PUT" : "POST")) return json({ error: "method" }, 405);
  if (request.headers.get("origin") !== url.origin) return json({ error: "origin" }, 403);
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) return json({ error: "content-type" }, 415);
  if (Number(request.headers.get("content-length") ?? "0") > BODY_BYTES) return json({ error: "too-large" }, 413);
  if (!email) return json({ error: "session" }, 401);
  if (!(await allowed("notebooks"))) return json({ error: "rate" }, 429);
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    body = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return json({ error: "body" }, 400);
  }

  if (action === "clear") {
    await notebooks.removeAll(email);
    return json({ cleared: true });
  }
  if (action === "unshare") {
    if (typeof body.id !== "string" || !ID.test(body.id)) return json({ error: "input" }, 400);
    await notebooks.unshare(email, body.id);
    return json({ shares: await notebooks.shares(email) });
  }
  const active = async () => (await accountPlan(billing, accounts, email, nowMs)).active;
  if (action === "share") {
    // The consent is to this very content, so it comes with it each time and is dated by the server.
    if (body.consent !== true) return json({ error: "consent" }, 400);
    const sent = parseNotebook(body.notebook);
    if (!sent || typeof body.whole !== "boolean") return json({ error: "input" }, 400);
    if (!(await active())) return json({ error: "plan" }, 403);
    // `read` is the reader's own reading history; without `whole`, neither is anything they wrote or kept.
    const notebook: Notebook = { ...sent, read: {}, ...(body.whole ? {} : { notes: {}, clips: [] }) };
    if (bytes(notebook) > RECORD_BYTES) return json({ error: "too-large" }, 413);
    const token = await notebooks.share(email, { token: randomKey(), notebookId: sent.id, notebook, whole: body.whole, consentAt: now.toISOString() });
    return json({ token, shares: await notebooks.shares(email) });
  }

  const puts = Array.isArray(body.put) ? (body.put as Record<string, unknown>[]) : [];
  const removes = Array.isArray(body.remove) ? (body.remove as Record<string, unknown>[]) : [];
  if (puts.length + removes.length > NOTEBOOKS_LIMIT) return json({ error: "input" }, 400);
  const writes: { notebook: Notebook; base: number | null }[] = [];
  for (const p of puts) {
    const notebook = parseNotebook(p?.notebook);
    if (!notebook || !(p.base === null || isVersion(p.base))) return json({ error: "input" }, 400);
    if (bytes(notebook) > RECORD_BYTES) return json({ error: "too-large" }, 413);
    writes.push({ notebook, base: p.base });
  }
  if (removes.some((r) => typeof r?.id !== "string" || !ID.test(r.id) || !isVersion(r.base))) return json({ error: "input" }, 400);
  if (writes.length > 0 && !(await active())) return json({ error: "plan" }, 403);

  const saved: Record<string, number> = {};
  const conflicts: string[] = [];
  for (const { id, base } of removes as { id: string; base: number }[]) {
    if (await notebooks.remove(email, id, base)) await notebooks.unshare(email, id);
    else if (await notebooks.get(email, id)) conflicts.push(id);
  }
  let held = writes.some((w) => w.base === null) ? (await notebooks.list(email, new Map())).length : 0;
  for (const { notebook, base } of writes) {
    if (base === null && ++held > NOTEBOOKS_LIMIT) return json({ error: "full", saved, conflicts }, 409);
    // Past the version it replaces even if two writes meet in one millisecond or a clock steps back.
    const version = Math.max(nowMs, (base ?? 0) + 1);
    if (await notebooks.put(email, notebook, base, version)) saved[notebook.id] = version;
    else conflicts.push(notebook.id);
  }
  return json({ saved, conflicts });
}
