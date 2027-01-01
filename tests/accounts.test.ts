import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleAccount, LOGIN_TOKEN_TTL_MS, SESSION_COOKIE } from "../worker/accounts/api";
import { memoryAccountStore } from "../worker/accounts/store";
import { ANALYSIS_PRODUCT_ID, handleBilling } from "../worker/billing/api";
import { memoryBillingStore, type Entitlement } from "../worker/billing/store";
import { accountStateFromAnswer, analysisEntitled, resolvePlan } from "@/lib/plan";
import { accountStore, planStore, type StoredPlan } from "@/lib/storage/stores";

/**
 * JCE-173: accounts — e-mail sign-in by a mailed one-time link, the entitlement an account's
 * subscriptions give it, code binding (stage 2), and the client's merge of the account's answer
 * with the code's. The judgement itself is JCE-100's record and JCE-171's door; only its material
 * widens, and these tests hold that line.
 */

const ORIGIN = "https://kigyo-hyakka.com";
const NOW = new Date("2026-12-02T00:00:00.000Z");
const CODE = "sub_1UbAI9Fm3JfKaAkuMuVK6CZs";
const PERIOD_END_MS = Date.parse("2027-01-01T00:00:00.000Z");

type SentMail = { to: string; subject: string; text: string };

function setup(sendOk = true) {
  const accounts = memoryAccountStore();
  const billing = memoryBillingStore();
  const mails: SentMail[] = [];
  const env = { RESEND_API_KEY: "test-key" };
  const send = async (_env: unknown, mail: SentMail) => {
    if (sendOk) mails.push(mail);
    return sendOk;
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

const get = (path: string, headers: Record<string, string> = {}) => new Request(`${ORIGIN}${path}`, { headers });

async function loginToken(call: ReturnType<typeof setup>["call"], mails: SentMail[], email: string): Promise<string> {
  const response = await call(post("/api/account/login", { email, consent: true }));
  expect(response.status).toBe(200);
  const match = mails.at(-1)?.text.match(/#t=([A-Za-z0-9_-]{43})/);
  expect(match).not.toBeNull();
  return match![1]!;
}

async function verify(call: ReturnType<typeof setup>["call"], token: string) {
  const response = await call(post("/api/account/verify", { token }));
  const cookie = response.headers.get("set-cookie") ?? "";
  const session = cookie.match(new RegExp(`${SESSION_COOKIE}=([A-Za-z0-9_-]{43})`))?.[1];
  return { response, cookie, session, body: (await response.json()) as Record<string, unknown> };
}

/** The six-digit code the latest mail carries (JCE-177), as the reader would read it off the mail. */
function loginCodeOf(mails: SentMail[]): string {
  const match = mails.at(-1)?.text.match(/コード：(\d{6})/);
  expect(match).not.toBeNull();
  return match![1]!;
}

async function verifyCode(call: ReturnType<typeof setup>["call"], email: string, code: string) {
  const response = await call(post("/api/account/verify-code", { email, code }));
  const cookie = response.headers.get("set-cookie") ?? "";
  const session = cookie.match(new RegExp(`${SESSION_COOKIE}=([A-Za-z0-9_-]{43})`))?.[1];
  return { response, cookie, session, body: (await response.json()) as Record<string, unknown> };
}

const seedEntitlement = (billing: ReturnType<typeof memoryBillingStore>, over: Partial<Entitlement> = {}) =>
  billing.upsert({
    code: CODE,
    customerId: "cus_VcP6IAqHA649zF",
    email: null,
    status: "active",
    paidUntil: PERIOD_END_MS,
    source: "stripe",
    productId: ANALYSIS_PRODUCT_ID,
    priceId: null,
    now: NOW.toISOString(),
    ...over,
  });

describe("login links", () => {
  it("mails a one-time link and stores only its hash", async () => {
    const { accounts, mails, call } = setup();
    const token = await loginToken(call, mails, "Reader@Example.com");
    expect(mails[0]?.to).toBe("reader@example.com");
    expect([...accounts.tokens.keys()]).not.toContain(token);
    expect(accounts.accounts.has("reader@example.com")).toBe(true);
  });

  it("answers 502 and leaves no working token when the mail cannot be sent", async () => {
    const { mails, call } = setup(false);
    const response = await call(post("/api/account/login", { email: "reader@example.com", consent: true }));
    expect(response.status).toBe(502);
    expect(mails).toHaveLength(0);
  });

  it("rejects a malformed address and a foreign origin", async () => {
    const { call } = setup();
    expect((await call(post("/api/account/login", { email: "not-an-address", consent: true }))).status).toBe(400);
    const foreign = new Request(`${ORIGIN}/api/account/login`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://example.com" },
      body: JSON.stringify({ email: "reader@example.com" }),
    });
    expect((await call(foreign)).status).toBe(403);
  });
});

describe("verify and sessions", () => {
  it("opens a session for a free account: signed in, no plan", async () => {
    const { mails, call } = setup();
    const token = await loginToken(call, mails, "reader@example.com");
    const { response, cookie, session, body } = await verify(call, token);
    expect(response.status).toBe(200);
    expect(cookie).toContain("HttpOnly");
    expect(session).toBeTruthy();
    expect(body).toMatchObject({ email: "reader@example.com", active: false });

    const state = await call(get("/api/account", { cookie: `${SESSION_COOKIE}=${session}` }));
    expect(await state.json()).toMatchObject({ email: "reader@example.com", active: false });
  });

  it("a link works once, and not after its half hour", async () => {
    const { accounts, billing, mails, call } = setup();
    const token = await loginToken(call, mails, "reader@example.com");
    expect((await verify(call, token)).response.status).toBe(200);
    expect((await call(post("/api/account/verify", { token }))).status).toBe(410);

    const second = await loginToken(call, mails, "reader@example.com");
    const later = new Date(NOW.getTime() + LOGIN_TOKEN_TTL_MS + 1);
    const expired = await handleAccount(post("/api/account/verify", { token: second }), { RESEND_API_KEY: "x" }, accounts, billing, later, (async () => true) as never);
    expect(expired.status).toBe(410);
  });

  it("logout ends the session at once", async () => {
    const { mails, call } = setup();
    const token = await loginToken(call, mails, "reader@example.com");
    const { session } = await verify(call, token);
    const out = await call(post("/api/account/logout", {}, { cookie: `${SESSION_COOKIE}=${session}` }));
    expect(out.status).toBe(200);
    const state = await call(get("/api/account", { cookie: `${SESSION_COOKIE}=${session}` }));
    expect(await state.json()).toMatchObject({ email: null, active: false });
  });
});

describe("login codes (JCE-177)", () => {
  it("mails a six-digit code with the link and stores only its hash", async () => {
    const { accounts, mails, call } = setup();
    await loginToken(call, mails, "reader@example.com");
    const code = loginCodeOf(mails);
    const grants = [...accounts.tokens.values()];
    expect(grants).toHaveLength(1);
    expect(grants[0]?.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(grants[0]?.codeHash).not.toBe(code);
    expect(grants[0]?.codeAttempts).toBe(0);
  });

  it("signs in the context that types the code, with the account's entitlement", async () => {
    const { billing, mails, call } = setup();
    await seedEntitlement(billing, { email: "reader@example.com" });
    await loginToken(call, mails, "Reader@Example.com");
    const { response, cookie, session, body } = await verifyCode(call, "Reader@Example.com", loginCodeOf(mails));
    expect(response.status).toBe(200);
    expect(cookie).toContain("HttpOnly");
    expect(session).toBeTruthy();
    expect(body).toMatchObject({ email: "reader@example.com", active: true, code: CODE, plan: "analysis", paidUntil: PERIOD_END_MS });

    const state = await call(get("/api/account", { cookie: `${SESSION_COOKIE}=${session}` }));
    expect(await state.json()).toMatchObject({ email: "reader@example.com", active: true });
  });

  it("a code works once, and using either door spends the grant for both", async () => {
    const { mails, call } = setup();
    const token = await loginToken(call, mails, "reader@example.com");
    const code = loginCodeOf(mails);
    expect((await verifyCode(call, "reader@example.com", code)).response.status).toBe(200);
    expect((await verifyCode(call, "reader@example.com", code)).response.status).toBe(410);
    expect((await call(post("/api/account/verify", { token }))).status).toBe(410);

    const secondToken = await loginToken(call, mails, "reader@example.com");
    const secondCode = loginCodeOf(mails);
    expect((await verify(call, secondToken)).response.status).toBe(200);
    expect((await verifyCode(call, "reader@example.com", secondCode)).response.status).toBe(410);
  });

  it("a code dies with its half hour, like the link", async () => {
    const { accounts, billing, mails, call } = setup();
    await loginToken(call, mails, "reader@example.com");
    const code = loginCodeOf(mails);
    const later = new Date(NOW.getTime() + LOGIN_TOKEN_TTL_MS + 1);
    const expired = await handleAccount(post("/api/account/verify-code", { email: "reader@example.com", code }), { RESEND_API_KEY: "x" }, accounts, billing, later, (async () => true) as never);
    expect(expired.status).toBe(410);
  });

  it("four wrong tries leave the code working; the fifth kills the code and spares the link", async () => {
    const { mails, call } = setup();
    await loginToken(call, mails, "reader@example.com");
    const code = loginCodeOf(mails);
    const wrong = code === "000000" ? "000001" : "000000";
    for (let i = 0; i < 4; i++) {
      expect((await verifyCode(call, "reader@example.com", wrong)).response.status).toBe(410);
    }
    expect((await verifyCode(call, "reader@example.com", code)).response.status).toBe(200);

    const token = await loginToken(call, mails, "reader@example.com");
    const fresh = loginCodeOf(mails);
    const freshWrong = fresh === "000000" ? "000001" : "000000";
    for (let i = 0; i < 5; i++) {
      expect((await verifyCode(call, "reader@example.com", freshWrong)).response.status).toBe(410);
    }
    expect((await verifyCode(call, "reader@example.com", fresh)).response.status).toBe(410);
    expect((await verify(call, token)).response.status).toBe(200);
  });

  it("a right code under a wrong address answers the same 410, and a malformed code is a 400", async () => {
    const { mails, call } = setup();
    await loginToken(call, mails, "reader@example.com");
    const code = loginCodeOf(mails);
    expect((await verifyCode(call, "someone-else@example.com", code)).response.status).toBe(410);
    expect((await call(post("/api/account/verify-code", { email: "reader@example.com", code: "12345" }))).status).toBe(400);
    expect((await call(post("/api/account/verify-code", { email: "reader@example.com", code: "12a456" }))).status).toBe(400);
    // The wrong-address try spent nothing against the real grant: the code still works.
    expect((await verifyCode(call, "reader@example.com", code)).response.status).toBe(200);
  });

  it("the shared rate limit covers the code door", async () => {
    const { accounts, billing, mails, call } = setup();
    await loginToken(call, mails, "reader@example.com");
    const code = loginCodeOf(mails);
    const limited = { RESEND_API_KEY: "x", ACCOUNT_LIMIT: { limit: async () => ({ success: false }) } };
    const response = await handleAccount(post("/api/account/verify-code", { email: "reader@example.com", code }), limited, accounts, billing, NOW, (async () => true) as never);
    expect(response.status).toBe(429);
  });
});

describe("the account's entitlement", () => {
  it("a subscription Stripe's record ties to the address opens the analysis layer with no code", async () => {
    const { billing, mails, call } = setup();
    await seedEntitlement(billing, { email: "reader@example.com" });
    const token = await loginToken(call, mails, "reader@example.com");
    const { body } = await verify(call, token);
    expect(body).toMatchObject({ email: "reader@example.com", active: true, code: CODE, plan: "analysis", paidUntil: PERIOD_END_MS });
  });

  it("an address with no subscription stays free, signed in or not", async () => {
    const { billing, mails, call } = setup();
    await seedEntitlement(billing, { email: "someone-else@example.com" });
    const token = await loginToken(call, mails, "reader@example.com");
    const { body } = await verify(call, token);
    expect(body).toMatchObject({ active: false });
  });

  it("a lapsed subscription on the address does not open anything", async () => {
    const { billing, mails, call } = setup();
    await seedEntitlement(billing, { email: "reader@example.com", status: "canceled" });
    const token = await loginToken(call, mails, "reader@example.com");
    const { body } = await verify(call, token);
    expect(body).toMatchObject({ active: false });
  });

  it("stage 2: a code bound while signed in opens the layer, and binding needs a session", async () => {
    const { billing, mails, call } = setup();
    await seedEntitlement(billing); // no address on the record: only the holder's binding can tie it
    expect((await call(post("/api/account/bind", { code: CODE }))).status).toBe(401);

    const token = await loginToken(call, mails, "reader@example.com");
    const { session } = await verify(call, token);
    const bound = await call(post("/api/account/bind", { code: CODE }, { cookie: `${SESSION_COOKIE}=${session}` }));
    expect(await bound.json()).toMatchObject({ active: true, plan: "analysis", code: CODE });

    const state = await call(get("/api/account", { cookie: `${SESSION_COOKIE}=${session}` }));
    expect(await state.json()).toMatchObject({ active: true, plan: "analysis" });
  });
});

describe("checkout.session.completed (JCE-173)", () => {
  const SECRET = "whsec_test_secret_for_accounts";
  const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  async function sign(body: string, atMs: number): Promise<string> {
    const t = Math.floor(atMs / 1000);
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const v1 = hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${body}`))));
    return `t=${t},v1=${v1}`;
  }
  const webhook = async (billing: ReturnType<typeof memoryBillingStore>, event: Record<string, unknown>) => {
    const body = JSON.stringify(event);
    return handleBilling(
      new Request(`${ORIGIN}/api/billing/webhook`, { method: "POST", headers: { "stripe-signature": await sign(body, NOW.getTime()) }, body }),
      { STRIPE_WEBHOOK_SECRET: SECRET },
      billing,
      NOW,
    );
  };

  it("fills in the buyer's address on an existing record, and writes nothing for an unknown one", async () => {
    const billing = memoryBillingStore();
    await seedEntitlement(billing);
    const done = await webhook(billing, {
      id: "evt_checkout_1",
      type: "checkout.session.completed",
      data: { object: { subscription: CODE, customer: "cus_VcP6IAqHA649zF", customer_email: "buyer@example.com" } },
    });
    expect(done.status).toBe(200);
    const row = await billing.get(CODE);
    expect(row?.email).toBe("buyer@example.com");
    expect(row?.status).toBe("active"); // the session proves neither status nor period: both stand
    expect(row?.paidUntil).toBe(PERIOD_END_MS);

    const unknown = await webhook(billing, {
      id: "evt_checkout_2",
      type: "checkout.session.completed",
      data: { object: { subscription: "sub_1ZZZZZZZFm3JfKaAkuMuVK6CZs", customer_email: "buyer@example.com" } },
    });
    expect(unknown.status).toBe(200);
    expect(await billing.get("sub_1ZZZZZZZFm3JfKaAkuMuVK6CZs")).toBeNull();
  });
});

describe("the client's merge (src/lib/plan)", () => {
  const plan = (kind: "analysis" | "premium", paidUntil = PERIOD_END_MS): StoredPlan => ({ code: CODE, paidUntil, checkAfter: paidUntil, kind });

  it("settles an account answer into the stored shape", () => {
    expect(accountStateFromAnswer({ email: "r@example.com", active: true, code: CODE, paidUntil: 10, checkAfter: 5, plan: "analysis" }, 7)).toEqual({
      email: "r@example.com",
      plan: { code: CODE, paidUntil: 10, checkAfter: 5, kind: "analysis" },
      checkedAt: 7,
      registeredAt: null,
    });
    expect(accountStateFromAnswer({ email: "r@example.com", active: false }, 7).plan).toBeNull();
    expect(accountStateFromAnswer({ email: null, active: false }, 7).email).toBeNull();
  });

  // resolvePlan reads the clock itself: held at NOW, or the fixture's period ends and the test with it (it did, 2027-01-01).
  beforeEach(() => void vi.useFakeTimers({ now: NOW, toFake: ["Date"] }));
  afterEach(() => void vi.useRealTimers());

  it("an entitled answer from either side opens the layer; neither side entitled keeps the code's plan", () => {
    const accountWith = (p: StoredPlan | null) => ({ email: "r@example.com", plan: p, checkedAt: 0 });
    expect(resolvePlan(null, accountWith(plan("analysis")))).toEqual(plan("analysis"));
    expect(resolvePlan(plan("premium"), accountWith(plan("analysis")))).toEqual(plan("analysis"));
    expect(resolvePlan(plan("analysis"), accountWith(null))).toEqual(plan("analysis"));
    expect(resolvePlan(plan("premium"), accountWith(null))).toEqual(plan("premium"));
    expect(resolvePlan(null, accountWith(plan("premium")))).toEqual(plan("premium"));
    expect(resolvePlan(null, null)).toBeNull();
    expect(analysisEntitled(resolvePlan(null, accountWith(plan("analysis"))), NOW.getTime())).toBe(true);
    expect(analysisEntitled(resolvePlan(null, accountWith(plan("premium"))), NOW.getTime())).toBe(false);
  });
});

describe("the account store's reading of a manual grant (JCE-179)", () => {
  // A manual 学習β grant (source "beta-manual", JCE-178) is keyed in the billing record by an
  // operator-chosen code, not a Stripe subscription id. The server's answer carries it as-is;
  // what this browser stores must survive being read back, or the panel calls an entitled
  // account planless and the report's door — which reads the same stored plan — stays shut.
  const MANUAL_CODE = "beta-manual-admin-sugimoto121807";
  const MANUAL_UNTIL = 4102444800000; // 2100-01-01, the granted row's paid_until

  it("keeps a manual grant's plan when the stored account answer is read back", () => {
    const state = accountStateFromAnswer(
      { email: "sugimoto121807@gmail.com", active: true, code: MANUAL_CODE, paidUntil: MANUAL_UNTIL, checkAfter: MANUAL_UNTIL, plan: "analysis" },
      7,
    );
    const readBack = accountStore.fromRaw(JSON.stringify(state));
    expect(readBack).toEqual(state);
    expect(analysisEntitled(resolvePlan(null, readBack), 8)).toBe(true);
  });

  it("the typed-code store still refuses a code that is not a subscription id", () => {
    expect(planStore.fromRaw(JSON.stringify({ code: MANUAL_CODE, paidUntil: MANUAL_UNTIL, checkAfter: MANUAL_UNTIL, kind: "analysis" }))).toBeNull();
    expect(planStore.fromRaw(JSON.stringify({ code: CODE, paidUntil: PERIOD_END_MS, checkAfter: PERIOD_END_MS, kind: "premium" }))).not.toBeNull();
  });
});
