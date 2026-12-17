import { describe, expect, it } from "vitest";
import { handleAccount, SESSION_COOKIE } from "../worker/accounts/api";
import { memoryAccountStore, type CollectionRecord } from "../worker/accounts/store";
import { ANALYSIS_PRODUCT_ID } from "../worker/billing/api";
import { memoryBillingStore, type Entitlement } from "../worker/billing/store";
import { mergeCollectionRecords } from "@/lib/account-collection";

/**
 * JCE-175: the account's collection record — the meeting point entitled browsers reconcile with.
 * The judgement is JCE-174's (signed in, and the account's subscriptions active — either plan
 * kind, because the record is the reader's own), the write is a whole-record replace of a settled
 * record, and the client's merge is the union of JCE-065 shaped to each part. The achievements and
 * the streak are computed from this record and stored nowhere; these tests hold the record's line.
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

const RECORD: CollectionRecord = {
  discovered: ["misumi-group", "sony-group"],
  activityDays: ["2026-11-30", "2026-12-01"],
  quizAnswers: { "2026-12-01": { id: "revenue-a-b", choice: "a-co", correct: true } },
  exploreSteps: 7,
};

describe("account collection — the judgement", () => {
  it("refuses a reader who is not signed in", async () => {
    const { call } = setup();
    expect((await call(get("/api/account/collection"))).status).toBe(401);
    expect((await call(put("/api/account/collection", { collection: RECORD }))).status).toBe(401);
  });

  it("refuses a signed-in reader whose account holds no active plan", async () => {
    const { mails, call } = setup();
    const cookie = await signIn(call, mails);
    expect((await call(get("/api/account/collection", { cookie }))).status).toBe(403);
    expect((await call(put("/api/account/collection", { collection: RECORD }, { cookie }))).status).toBe(403);
  });

  it("opens for either plan kind: the record is the reader's own, not the analysis layer", async () => {
    const { billing, mails, call } = setup();
    seedEntitlement(billing, { productId: "prod_other_premium" });
    const cookie = await signIn(call, mails);
    const response = await call(get("/api/account/collection", { cookie }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ collection: null });
  });
});

describe("account collection — the record itself", () => {
  it("round-trips a record whole, and a second write replaces it whole (a clear-all empties it)", async () => {
    const { billing, mails, call } = setup();
    seedEntitlement(billing);
    const cookie = await signIn(call, mails);

    const first = await call(put("/api/account/collection", { collection: RECORD }, { cookie }));
    expect(first.status).toBe(200);
    expect(await (await call(get("/api/account/collection", { cookie }))).json()).toEqual({ collection: RECORD });

    const empty: CollectionRecord = { discovered: [], activityDays: [], quizAnswers: {}, exploreSteps: 0 };
    await call(put("/api/account/collection", { collection: empty }, { cookie }));
    expect(await (await call(get("/api/account/collection", { cookie }))).json()).toEqual({ collection: empty });
  });

  it("refuses a malformed write whole: a bad id, a duplicated day, a bad answer, a negative count", async () => {
    const { billing, mails, call } = setup();
    seedEntitlement(billing);
    const cookie = await signIn(call, mails);
    const bad: unknown[] = [
      { ...RECORD, discovered: ["Not A Company"] },
      { ...RECORD, discovered: ["misumi-group", "misumi-group"] },
      { ...RECORD, activityDays: ["2026-12-01", "2026-12-01"] },
      { ...RECORD, activityDays: ["Dec 1"] },
      { ...RECORD, quizAnswers: { "2026-12-01": { id: "q", choice: "a-co", correct: "yes" } } },
      { ...RECORD, quizAnswers: { "Dec 1": { id: "q", choice: "a-co", correct: true } } },
      { ...RECORD, exploreSteps: -1 },
      { ...RECORD, exploreSteps: 1.5 },
      "not a record",
    ];
    for (const collection of bad) {
      expect((await call(put("/api/account/collection", { collection }, { cookie }))).status).toBe(400);
    }
    // Nothing of the refused writes landed.
    expect(await (await call(get("/api/account/collection", { cookie }))).json()).toEqual({ collection: null });
  });

  it("keeps one reader's record out of another's", async () => {
    const { billing, mails, call } = setup();
    seedEntitlement(billing);
    seedEntitlement(billing, { code: "sub_2UbAI9Fm3JfKaAkuMuVK6CZt", email: "other@example.com" });
    const mine = await signIn(call, mails);
    const other = await signIn(call, mails, "other@example.com");
    await call(put("/api/account/collection", { collection: RECORD }, { cookie: mine }));
    expect(await (await call(get("/api/account/collection", { cookie: other }))).json()).toEqual({ collection: null });
  });
});

describe("mergeCollectionRecords — the union the collection page reconciles by", () => {
  const local: CollectionRecord = {
    discovered: ["a-co", "b-co"],
    activityDays: ["2026-11-29", "2026-12-01"],
    quizAnswers: { "2026-12-01": { id: "q1", choice: "a-co", correct: true } },
    exploreSteps: 3,
  };
  const remote: CollectionRecord = {
    discovered: ["b-co", "c-co"],
    activityDays: ["2026-11-30", "2026-12-01"],
    quizAnswers: {
      "2026-11-30": { id: "q0", choice: "b-co", correct: false },
      "2026-12-01": { id: "q1", choice: "b-co", correct: false },
    },
    exploreSteps: 9,
  };

  it("joins the companies and the days, keeps this browser's answer for a shared day, and takes the larger count", () => {
    expect(mergeCollectionRecords(local, remote)).toEqual({
      discovered: ["a-co", "b-co", "c-co"],
      activityDays: ["2026-11-29", "2026-11-30", "2026-12-01"],
      quizAnswers: {
        "2026-11-30": { id: "q0", choice: "b-co", correct: false },
        "2026-12-01": { id: "q1", choice: "a-co", correct: true },
      },
      exploreSteps: 9,
    });
  });

  it("keeps the days to the store's own last 400", () => {
    const days = Array.from({ length: 500 }, (_, i) => new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10));
    const merged = mergeCollectionRecords({ ...local, activityDays: days.slice(0, 250) }, { ...remote, activityDays: days.slice(250) });
    expect(merged.activityDays).toHaveLength(400);
    expect(merged.activityDays[0]).toBe(days[100]);
    expect(merged.activityDays.at(-1)).toBe(days[499]);
  });
});
