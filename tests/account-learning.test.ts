import { describe, expect, it } from "vitest";
import { handleAccount, SESSION_COOKIE } from "../worker/accounts/api";
import { memoryAccountStore, type LearningRecord } from "../worker/accounts/store";
import { ANALYSIS_PRODUCT_ID } from "../worker/billing/api";
import { memoryBillingStore, type Entitlement } from "../worker/billing/store";
import { mergeLearningRecords } from "@/lib/account-learning";
import type { MicroProgress } from "@/lib/storage/stores";

/**
 * JCE-276: the account's learning progress — the meeting point entitled browsers reconcile with.
 * The judgement is JCE-174/175's (signed in, and the account's subscriptions active — either plan
 * kind, because the record is the reader's own), the write is a whole-record replace of a settled
 * record, and the client's merge is the union shaped to each part: the first answer counts, the
 * earliest lesson/track day stands, a review question comes back no later than either device
 * planned, and a concept's counts take the larger rather than double-counting what both share.
 */

const ORIGIN = "https://kigyo-hyakka.com";
const NOW = new Date("2026-12-12T00:00:00.000Z");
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

const RECORD: LearningRecord = {
  answers: { "margin-shift-sony-group": { choice: "sony-group", correct: true, day: "2026-12-10" } },
  lessons: { "what-they-sell": "2026-12-10" },
  review: { "margin-shift-sony-group": { stage: 1, due: "2026-12-13" } },
  concepts: {
    margin: {
      companies: ["sony-group"],
      authored: [],
      days: ["2026-12-10"],
      totalCorrect: 1,
      totalWrong: 0,
      streak: 1,
      bestStage: 1,
      mastered: false,
    },
  },
  tracks: { "food-beverage": { started: "2026-12-11" } },
};

const EMPTY: LearningRecord = { answers: {}, lessons: {}, review: {}, concepts: {}, tracks: {} };

describe("account learning — the judgement", () => {
  it("refuses a reader who is not signed in", async () => {
    const { call } = setup();
    expect((await call(get("/api/account/learning"))).status).toBe(401);
    expect((await call(put("/api/account/learning", { learning: RECORD }))).status).toBe(401);
  });

  it("refuses a signed-in reader whose account holds no active plan", async () => {
    const { mails, call } = setup();
    const cookie = await signIn(call, mails);
    expect((await call(get("/api/account/learning", { cookie }))).status).toBe(403);
    expect((await call(put("/api/account/learning", { learning: RECORD }, { cookie }))).status).toBe(403);
  });

  it("opens for either plan kind: the progress is the reader's own, not the analysis layer", async () => {
    const { billing, mails, call } = setup();
    seedEntitlement(billing, { productId: "prod_other_premium" });
    const cookie = await signIn(call, mails);
    const response = await call(get("/api/account/learning", { cookie }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ learning: null });
  });
});

describe("account learning — the record itself", () => {
  it("round-trips a record whole, and a second write replaces it whole (a clear-all empties it)", async () => {
    const { billing, mails, call } = setup();
    seedEntitlement(billing);
    const cookie = await signIn(call, mails);

    const first = await call(put("/api/account/learning", { learning: RECORD }, { cookie }));
    expect(first.status).toBe(200);
    expect(await (await call(get("/api/account/learning", { cookie }))).json()).toEqual({ learning: RECORD });

    await call(put("/api/account/learning", { learning: EMPTY }, { cookie }));
    expect(await (await call(get("/api/account/learning", { cookie }))).json()).toEqual({ learning: EMPTY });
  });

  it("refuses a malformed write whole: a bad id, a bad day, a bad stage, a negative count, a missing part", async () => {
    const { billing, mails, call } = setup();
    seedEntitlement(billing);
    const cookie = await signIn(call, mails);
    const bad: unknown[] = [
      { ...RECORD, answers: { "Not A Question": { choice: "a-co", correct: true, day: "2026-12-10" } } },
      { ...RECORD, answers: { q1: { choice: "a-co", correct: true, day: "Dec 10" } } },
      { ...RECORD, answers: { q1: { choice: "", correct: true, day: "2026-12-10" } } },
      { ...RECORD, lessons: { "what-they-sell": "yesterday" } },
      { ...RECORD, review: { q1: { stage: -1, due: "2026-12-13" } } },
      { ...RECORD, review: { q1: { stage: 1.5, due: "2026-12-13" } } },
      { ...RECORD, review: { q1: { stage: 1, due: "2026-12-13", sub: "yes" } } },
      { ...RECORD, concepts: { margin: { ...RECORD.concepts.margin, totalCorrect: -1 } } },
      { ...RECORD, concepts: { margin: { ...RECORD.concepts.margin, companies: ["sony-group", "sony-group"] } } },
      { ...RECORD, tracks: { "food-beverage": { started: "2026-12-11", completed: "soon" } } },
      { answers: {}, lessons: {}, review: {}, concepts: {} },
      "not a record",
    ];
    for (const learning of bad) {
      expect((await call(put("/api/account/learning", { learning }, { cookie }))).status).toBe(400);
    }
    // Nothing of the refused writes landed.
    expect(await (await call(get("/api/account/learning", { cookie }))).json()).toEqual({ learning: null });
  });

  it("keeps one reader's progress out of another's", async () => {
    const { billing, mails, call } = setup();
    seedEntitlement(billing);
    seedEntitlement(billing, { code: "sub_2UbAI9Fm3JfKaAkuMuVK6CZt", email: "other@example.com" });
    const mine = await signIn(call, mails);
    const other = await signIn(call, mails, "other@example.com");
    await call(put("/api/account/learning", { learning: RECORD }, { cookie: mine }));
    expect(await (await call(get("/api/account/learning", { cookie: other }))).json()).toEqual({ learning: null });
  });
});

describe("mergeLearningRecords — the union /learn reconciles by", () => {
  const local: MicroProgress = {
    answers: {
      q1: { choice: "a-co", correct: true, day: "2026-12-10" },
      q2: { choice: "b-co", correct: false, day: "2026-12-11" },
    },
    lessons: { "lesson-a": "2026-12-10" },
    review: {
      q1: { stage: 2, due: "2026-12-20" },
      q2: { stage: 0, due: "2026-12-12" },
    },
    concepts: {
      margin: {
        companies: ["a-co"],
        authored: [],
        days: ["2026-12-10"],
        totalCorrect: 3,
        totalWrong: 1,
        streak: 2,
        bestStage: 2,
        mastered: false,
      },
    },
    tracks: { "food-beverage": { started: "2026-12-11" } },
  };
  const remote: MicroProgress = {
    answers: {
      // Earlier than this browser's q1: the first answer counts, so the remote one stands.
      q1: { choice: "b-co", correct: false, day: "2026-12-09" },
      // Same day as this browser's q2: this browser's stands.
      q2: { choice: "a-co", correct: true, day: "2026-12-11" },
      q3: { choice: "c-co", correct: true, day: "2026-12-08" },
    },
    lessons: { "lesson-a": "2026-12-09", "lesson-b": "2026-12-08" },
    review: {
      // Due sooner than this browser's q1: the question comes back no later than either planned.
      q1: { stage: 1, due: "2026-12-13" },
      q3: { stage: 3, due: "2026-12-29" },
    },
    concepts: {
      margin: {
        companies: ["b-co"],
        authored: ["concept-margin"],
        days: ["2026-12-09"],
        totalCorrect: 5,
        totalWrong: 0,
        streak: 5,
        bestStage: 3,
        mastered: true,
        masteredAt: "2026-12-09",
      },
    },
    tracks: { "food-beverage": { started: "2026-12-10", completed: "2026-12-12" } },
  };

  it("joins everything, keeps the first answer and the earliest days, and never postpones a review", () => {
    expect(mergeLearningRecords(local, remote)).toEqual({
      answers: {
        q1: { choice: "b-co", correct: false, day: "2026-12-09" },
        q2: { choice: "b-co", correct: false, day: "2026-12-11" },
        q3: { choice: "c-co", correct: true, day: "2026-12-08" },
      },
      lessons: { "lesson-a": "2026-12-09", "lesson-b": "2026-12-08" },
      review: {
        q1: { stage: 1, due: "2026-12-13" },
        q2: { stage: 0, due: "2026-12-12" },
        q3: { stage: 3, due: "2026-12-29" },
      },
      concepts: {
        margin: {
          companies: ["a-co", "b-co"],
          authored: ["concept-margin"],
          days: ["2026-12-09", "2026-12-10"],
          totalCorrect: 5,
          totalWrong: 1,
          streak: 5,
          bestStage: 3,
          mastered: true,
          masteredAt: "2026-12-09",
        },
      },
      tracks: { "food-beverage": { started: "2026-12-10", completed: "2026-12-12" } },
    });
  });

  it("keeps the higher stage and the substitution mark when both sides agree on the due day", () => {
    const merged = mergeLearningRecords(
      { ...local, review: { q1: { stage: 2, due: "2026-12-13" } } },
      { ...remote, review: { q1: { stage: 1, due: "2026-12-13", sub: true } } },
    );
    expect(merged.review.q1).toEqual({ stage: 2, due: "2026-12-13", sub: true });
  });
});
