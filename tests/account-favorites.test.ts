import { describe, expect, it } from "vitest";
import { handleAccount, SESSION_COOKIE } from "../worker/accounts/api";
import { memoryAccountStore } from "../worker/accounts/store";
import { ANALYSIS_PRODUCT_ID } from "../worker/billing/api";
import { memoryBillingStore, type Entitlement } from "../worker/billing/store";
import { mergeFavoriteIds } from "@/lib/account-favorites";

/**
 * JCE-174: the account's followed companies — the meeting point entitled browsers reconcile with.
 * The judgement is JCE-173's accountPlan (signed in, and the account's subscriptions active —
 * either plan kind, because the list is the reader's own), the write is a whole-list replace of
 * well-formed ids, and the client's merge is the union of JCE-065. These tests hold that line.
 */

const ORIGIN = "https://kigyo-hyakka.com";
const NOW = new Date("2026-12-02T00:00:00.000Z");
const PERIOD_END_MS = Date.parse("2027-01-01T00:00:00.000Z");
const EMAIL = "reader@example.com";

type SentMail = { to: string; subject: string; text: string };

function setup() {
  const accounts = memoryAccountStore();
  const billing = memoryBillingStore();
  const mails: SentMail[] = [];
  const env = { RESEND_API_KEY: "test-resend-key" };
  const send = async (_env: unknown, mail: SentMail) => {
    mails.push(mail);
    return true;
  };
  const call = (request: Request, now = NOW) => handleAccount(request, env, accounts, billing, now, send as never);
  return { accounts, billing, mails, call };
}

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, ...headers },
    body: JSON.stringify(body),
  });

const put = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${path}`, {
    method: "PUT",
    headers: { "content-type": "application/json", origin: ORIGIN, ...headers },
    body: JSON.stringify(body),
  });

const get = (path: string, headers: Record<string, string> = {}) => new Request(`${ORIGIN}${path}`, { headers });

async function signIn(call: ReturnType<typeof setup>["call"], mails: SentMail[], email = EMAIL): Promise<string> {
  await call(post("/api/account/login", { email, consent: true }));
  const token = mails.at(-1)?.text.match(/#t=([A-Za-z0-9_-]{43})/)?.[1];
  expect(token).toBeTruthy();
  const response = await call(post("/api/account/verify", { token }));
  const session = (response.headers.get("set-cookie") ?? "").match(new RegExp(`${SESSION_COOKIE}=([A-Za-z0-9_-]{43})`))?.[1];
  expect(session).toBeTruthy();
  return `${SESSION_COOKIE}=${session}`;
}

const seedEntitlement = (billing: ReturnType<typeof memoryBillingStore>, over: Partial<Entitlement> = {}) =>
  billing.upsert({
    code: "sub_1UbAI9Fm3JfKaAkuMuVK6CZs",
    customerId: "cus_VcP6IAqHA649zF",
    email: EMAIL,
    status: "active",
    paidUntil: PERIOD_END_MS,
    source: "stripe",
    productId: ANALYSIS_PRODUCT_ID,
    priceId: null,
    now: NOW.toISOString(),
    ...over,
  });

describe("account favorites — the judgement", () => {
  it("refuses a reader who is not signed in", async () => {
    const { call } = setup();
    expect((await call(get("/api/account/favorites"))).status).toBe(401);
    expect((await call(put("/api/account/favorites", { favorites: [] }))).status).toBe(401);
  });

  it("refuses a signed-in reader whose account holds no active plan", async () => {
    const { mails, call } = setup();
    const cookie = await signIn(call, mails);
    expect((await call(get("/api/account/favorites", { cookie }))).status).toBe(403);
    expect((await call(put("/api/account/favorites", { favorites: ["misumi-group"] }, { cookie }))).status).toBe(403);
  });

  it("opens for either plan kind: the list is the reader's own, not the analysis layer", async () => {
    const { billing, mails, call } = setup();
    seedEntitlement(billing, { productId: "prod_other_premium" });
    const cookie = await signIn(call, mails);
    const response = await call(get("/api/account/favorites", { cookie }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ favorites: [] });
  });
});

describe("account favorites — the list itself", () => {
  it("round-trips a list in its own order, and a second write replaces it whole", async () => {
    const { billing, mails, call } = setup();
    seedEntitlement(billing);
    const cookie = await signIn(call, mails);

    const first = await call(put("/api/account/favorites", { favorites: ["sony-group", "misumi-group"] }, { cookie }));
    expect(first.status).toBe(200);
    expect(await (await call(get("/api/account/favorites", { cookie }))).json()).toEqual({ favorites: ["sony-group", "misumi-group"] });

    await call(put("/api/account/favorites", { favorites: ["misumi-group"] }, { cookie }));
    expect(await (await call(get("/api/account/favorites", { cookie }))).json()).toEqual({ favorites: ["misumi-group"] });
  });

  it("refuses a malformed write whole: duplicates, bad ids, a non-list", async () => {
    const { billing, mails, call } = setup();
    seedEntitlement(billing);
    const cookie = await signIn(call, mails);
    expect((await call(put("/api/account/favorites", { favorites: ["misumi-group", "misumi-group"] }, { cookie }))).status).toBe(400);
    expect((await call(put("/api/account/favorites", { favorites: ["Not A Company"] }, { cookie }))).status).toBe(400);
    expect((await call(put("/api/account/favorites", { favorites: "misumi-group" }, { cookie }))).status).toBe(400);
    // Nothing of the refused writes landed.
    expect(await (await call(get("/api/account/favorites", { cookie }))).json()).toEqual({ favorites: [] });
  });

  it("keeps one reader's list out of another's", async () => {
    const { billing, mails, call } = setup();
    seedEntitlement(billing);
    seedEntitlement(billing, { code: "sub_2UbAI9Fm3JfKaAkuMuVK6CZt", email: "other@example.com" });
    const mine = await signIn(call, mails);
    const other = await signIn(call, mails, "other@example.com");
    await call(put("/api/account/favorites", { favorites: ["sony-group"] }, { cookie: mine }));
    expect(await (await call(get("/api/account/favorites", { cookie: other }))).json()).toEqual({ favorites: [] });
  });
});

describe("mergeFavoriteIds — the union the マイページ reconciles by", () => {
  it("keeps the local order, appends what only the account holds, and never duplicates", () => {
    expect(mergeFavoriteIds(["a-co", "b-co"], ["b-co", "c-co"])).toEqual(["a-co", "b-co", "c-co"]);
    expect(mergeFavoriteIds([], ["a-co"])).toEqual(["a-co"]);
    expect(mergeFavoriteIds(["a-co"], [])).toEqual(["a-co"]);
    expect(mergeFavoriteIds([], [])).toEqual([]);
  });
});
