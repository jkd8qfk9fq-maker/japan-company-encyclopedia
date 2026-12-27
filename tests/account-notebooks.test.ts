import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { handleAccount, SESSION_COOKIE } from "../worker/accounts/api";
import { d1NotebookStore, handleNotebooks } from "../worker/accounts/notebooks";
import { d1AccountStore, type D1Like } from "../worker/accounts/store";
import { ANALYSIS_PRODUCT_ID } from "../worker/billing/api";
import { memoryBillingStore } from "../worker/billing/store";
import { sha256 } from "../worker/sync/api";
import { markOf, planSync, tokenIn, shareHash, unsent } from "@/lib/account-notebooks";
import { newNotebook, type Notebook } from "@/lib/notebook";

/**
 * JCE-445: notebooks on the account. Run against the real SQL and the real migrations, because what matters here is that
 * a write never lands on a version it was not based on, and that nothing is public without the consent.
 */

// By hand: the installed Node types predate this built-in module.
type Database = { exec(sql: string): void; prepare(sql: string): { run(...a: unknown[]): unknown; get(...a: unknown[]): unknown; all(...a: unknown[]): unknown[] } };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Database };

const ORIGIN = "https://kigyo-hyakka.com";
const NOW = new Date("2026-12-27T00:00:00.000Z");
const later = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);
const A = "a@example.com";
const B = "b@example.com";

function d1(): { db: D1Like; raw: Database } {
  const raw = new DatabaseSync(":memory:");
  for (const file of readdirSync("migrations").sort()) raw.exec(readFileSync(`migrations/${file}`, "utf8"));
  const db: D1Like = {
    prepare: (sql) => ({
      bind: (...values) => {
        return {
          run: async () => raw.prepare(sql).run(...values),
          first: async <T,>() => (raw.prepare(sql).get(...values) ?? null) as T | null,
          all: async <T,>() => ({ results: raw.prepare(sql).all(...values) as T[] }),
        };
      },
    }),
  };
  return { db, raw };
}

async function setup() {
  const { db, raw } = d1();
  const accounts = d1AccountStore(db);
  const billing = memoryBillingStore();
  const store = d1NotebookStore(db);
  for (const [email, token] of [[A, "a"], [B, "b"]] as const) {
    await accounts.ensureAccount(email, NOW.toISOString());
    await accounts.createSession({ sessionHash: await sha256(token.repeat(43)), email, now: NOW.toISOString(), expiresAt: later(86400).getTime() });
  }
  const plan = async (email: string, active: boolean) =>
    billing.upsert({ code: `cs_live_${email[0]!.repeat(24)}`, customerId: null, email, status: active ? "active" : "canceled", paidUntil: later(active ? 86400 * 20 : -86400).getTime(), source: "stripe", productId: ANALYSIS_PRODUCT_ID, priceId: null, now: NOW.toISOString() });
  const call = async (who: "a" | "b" | null, method: string, path: string, body?: unknown, now = NOW, headers: Record<string, string> = {}) => {
    const response = await handleNotebooks(
      new Request(`${ORIGIN}${path}`, { method, headers: { origin: ORIGIN, "content-type": "application/json", ...(who ? { cookie: `${SESSION_COOKIE}=${who.repeat(43)}` } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }),
      {}, accounts, billing, store, now,
    );
    return { status: response.status, body: (await response.json()) as Record<string, never> & { [k: string]: unknown } };
  };
  return { accounts, billing, store, raw, plan, call };
}

const book = (id: string, note = ""): Notebook => ({ ...newNotebook(`ノート${id}`), id, companies: ["toyota-motor"], notes: note ? { hypothesis: note } : {}, read: { "toyota-motor": "2026年3月期" } });
const ROOT = "/api/account/notebooks";

describe("keeping notebooks on the account", () => {
  it("needs a sign-in, and a plan to write", async () => {
    const { call, plan } = await setup();
    expect((await call(null, "GET", ROOT)).status).toBe(401);
    expect((await call(null, "PUT", ROOT, { put: [] })).status).toBe(401);
    expect((await call("a", "PUT", ROOT, { put: [{ notebook: book("n1"), base: null }] })).status).toBe(403);
    await plan(A, true);
    expect((await call("a", "PUT", ROOT, { put: [{ notebook: book("n1"), base: null }] })).status).toBe(200);
    expect((await call("a", "PUT", ROOT, { put: [] }, NOW, { origin: "https://example.com" })).status).toBe(403);
  });

  it("writes only over the version it was based on, and sends only what changed", async () => {
    const { call, plan } = await setup();
    await plan(A, true);
    const v1 = ((await call("a", "PUT", ROOT, { put: [{ notebook: book("n1"), base: null }] })).body.saved as Record<string, number>).n1!;
    expect((await call("a", "GET", `${ROOT}?have=n1:${v1}`)).body.notebooks).toEqual([{ id: "n1", version: v1, notebook: null }]);
    const second = await call("a", "PUT", ROOT, { put: [{ notebook: book("n1", "一台目"), base: v1 }] });
    const v2 = (second.body.saved as Record<string, number>).n1!;
    expect(v2).toBeGreaterThan(v1); // same millisecond, still a new version
    const stale = await call("a", "PUT", ROOT, { put: [{ notebook: book("n1", "二台目"), base: v1 }], remove: [{ id: "n1", base: v1 }] });
    expect(stale.body).toEqual({ saved: {}, conflicts: ["n1", "n1"] });
    expect((await call("a", "GET", `${ROOT}?have=n1:${v1}`)).body.notebooks).toMatchObject([{ version: v2, notebook: { notes: { hypothesis: "一台目" } } }]);
  });

  it("keeps readers apart, and a lapsed plan from holding their writing", async () => {
    const { call, plan } = await setup();
    await plan(A, true);
    await plan(B, true);
    const v = ((await call("a", "PUT", ROOT, { put: [{ notebook: book("n1", "秘密"), base: null }] })).body.saved as Record<string, number>).n1!;
    expect((await call("b", "GET", ROOT)).body.notebooks).toEqual([]);
    await call("b", "PUT", ROOT, { remove: [{ id: "n1", base: v }] });
    await call("b", "POST", `${ROOT}/clear`, {});
    await plan(A, false);
    const own = (await call("a", "GET", ROOT)).body;
    expect(own.canSave).toBe(false);
    expect(own.notebooks).toMatchObject([{ notebook: { notes: { hypothesis: "秘密" } } }]);
    expect((await call("a", "PUT", ROOT, { remove: [{ id: "n1", base: v }] })).status).toBe(200);
    expect((await call("a", "GET", ROOT)).body.notebooks).toEqual([]);
  });
});

describe("sharing", () => {
  const share = (whole: boolean, consent: unknown = true, note = "自分の仮説") => ({ notebook: book("n1", note), whole, consent });

  it("is off until agreed to, and shows only what was chosen, without the owner", async () => {
    const { call, plan, raw } = await setup();
    await plan(A, true);
    await call("a", "PUT", ROOT, { put: [{ notebook: book("n1", "自分の仮説"), base: null }] });
    expect(raw.prepare("SELECT COUNT(*) AS n FROM notebook_shares").get()).toEqual({ n: 0 });
    for (const consent of [undefined, false, "true"]) expect((await call("a", "POST", `${ROOT}/share`, { ...share(true), consent })).status).toBe(400);
    const { token } = (await call("a", "POST", `${ROOT}/share`, share(false))).body as unknown as { token: string };
    const seen = await call(null, "GET", `/api/notebooks/shared/${token}`);
    expect(seen.body).toMatchObject({ whole: false, sharedOn: "2026-12-27", notebook: { companies: ["toyota-motor"], notes: {}, clips: [], read: {} } });
    expect(JSON.stringify(seen.body)).not.toContain(A);
    expect(JSON.stringify(seen.body)).not.toContain("自分の仮説");
  });

  it("shows the copy agreed to, not later edits, and keeps the link when updated", async () => {
    const { call, plan } = await setup();
    await plan(A, true);
    const { token } = (await call("a", "POST", `${ROOT}/share`, share(true))).body as unknown as { token: string };
    await call("a", "PUT", ROOT, { put: [{ notebook: book("n1", "あとの書き込み"), base: null }] });
    expect((await call(null, "GET", `/api/notebooks/shared/${token}`)).body).toMatchObject({ notebook: { notes: { hypothesis: "自分の仮説" } } });
    expect((await call("a", "POST", `${ROOT}/share`, share(true, true, "更新"))).body.token).toBe(token);
    expect((await call(null, "GET", `/api/notebooks/shared/${token}`)).body).toMatchObject({ notebook: { notes: { hypothesis: "更新" } } });
  });

  it("ends when stopped, when the notebook goes, and when the registration is deleted", async () => {
    const { call, plan, accounts, billing, raw } = await setup();
    await plan(A, true);
    const open = async () => (await call("a", "POST", `${ROOT}/share`, share(true))).body.token as unknown as string;
    const status = async (token: string) => (await call(null, "GET", `/api/notebooks/shared/${token}`)).status;
    let token = await open();
    await call("b", "POST", `${ROOT}/unshare`, { id: "n1" });
    expect(await status(token)).toBe(200); // not someone else's to stop
    await plan(A, false);
    await call("a", "POST", `${ROOT}/unshare`, { id: "n1" });
    expect(await status(token)).toBe(404);

    await plan(A, true);
    token = await open();
    const v = ((await call("a", "PUT", ROOT, { put: [{ notebook: book("n1"), base: null }] })).body.saved as Record<string, number>).n1!;
    await call("a", "PUT", ROOT, { remove: [{ id: "n1", base: v }] });
    expect(await status(token)).toBe(404);

    token = await open();
    await call("a", "PUT", ROOT, { put: [{ notebook: book("n2"), base: null }] });
    await handleAccount(new Request(`${ORIGIN}/api/account/delete`, { method: "POST", headers: { origin: ORIGIN, "content-type": "application/json", cookie: `${SESSION_COOKIE}=${"a".repeat(43)}` }, body: "{}" }), {}, accounts, billing, NOW);
    expect(await status(token)).toBe(404);
    expect(raw.prepare("SELECT COUNT(*) AS n FROM account_notebooks").get()).toEqual({ n: 0 });
  });

  it("answers a wrong or malformed link with nothing", async () => {
    const { call } = await setup();
    for (const t of ["x".repeat(43), "", "%27", "n1"]) expect((await call(null, "GET", `/api/notebooks/shared/${t}`)).status).toBe(404);
    expect(tokenIn(shareHash("x".repeat(43)))).toBe("x".repeat(43));
    expect(tokenIn("#n=1")).toBeNull();
  });
});

describe("planSync", () => {
  const plan = (local: Notebook[], seen: Record<string, { v: number; m: string }>, remote: Parameters<typeof planSync>[2]) => planSync(local, seen, remote, (n) => `${n}（この端末の版）`, (i) => `copy${i}`);
  const met = (n: Notebook, v = 1) => ({ [n.id]: { v, m: markOf(n) } });
  const old = book("n1", "前");
  const mine = book("n1", "この端末");
  const theirs = book("n1", "別の端末");

  it("takes the side that changed", () => {
    expect(plan([old], met(old), [{ id: "n1", version: 2, notebook: theirs }])).toMatchObject({ notebooks: [theirs], put: [], copies: 0 });
    expect(plan([mine], met(old), [{ id: "n1", version: 1, notebook: null }])).toMatchObject({ notebooks: [mine], put: [{ notebook: mine, base: 1 }] });
    expect(plan([old], met(old), [{ id: "n1", version: 1, notebook: null }])).toMatchObject({ notebooks: [old], put: [], remove: [] });
  });

  it("keeps both when both changed, and one when both wrote the same", () => {
    const both = plan([mine], met(old), [{ id: "n1", version: 2, notebook: theirs }]);
    expect(both.notebooks.map((n) => [n.id, n.notes.hypothesis])).toEqual([["copy0", "この端末"], ["n1", "別の端末"]]);
    expect(both.put).toMatchObject([{ base: null, notebook: { id: "copy0" } }]);
    expect(plan([mine], met(old), [{ id: "n1", version: 2, notebook: mine }])).toMatchObject({ notebooks: [mine], put: [], copies: 0 });
  });

  it("joins two devices on the first meeting", () => {
    const other = book("n2");
    expect(plan([mine], {}, [{ id: "n2", version: 1, notebook: other }])).toMatchObject({ notebooks: [mine, other], put: [{ notebook: mine, base: null }] });
  });

  it("carries a deletion, but never over something written since", () => {
    expect(plan([], met(old), [{ id: "n1", version: 1, notebook: null }])).toMatchObject({ notebooks: [], remove: [{ id: "n1", base: 1 }] });
    expect(plan([], met(old), [{ id: "n1", version: 2, notebook: theirs }])).toMatchObject({ notebooks: [theirs], remove: [] });
    expect(plan([old], met(old), [])).toMatchObject({ notebooks: [], put: [] });
    expect(plan([mine], met(old), [])).toMatchObject({ notebooks: [mine], put: [{ base: null }] });
  });

  it("knows when nothing needs sending", () => {
    expect(unsent([old], { account: "x", seen: met(old) })).toBe(false);
    expect(unsent([mine], { account: "x", seen: met(old) })).toBe(true);
    expect(unsent([], { account: "x", seen: met(old) })).toBe(true);
  });
});
