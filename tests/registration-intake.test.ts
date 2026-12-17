import { describe, expect, it } from "vitest";
import { CONSENT_VERSION, handleAccount, SESSION_COOKIE } from "../worker/accounts/api";
import { memoryAccountStore } from "../worker/accounts/store";
import { memoryBillingStore } from "../worker/billing/store";

/**
 * JCE-300: the free registration's receiving side — consent and route recorded at the request,
 * registration completing at the first proven link/code, and the reader's own deletion.
 */

const ORIGIN = "https://kigyo-hyakka.com";
const NOW = new Date("2026-12-17T00:00:00.000Z");
const LATER = new Date("2026-12-20T00:00:00.000Z");

function setup() {
  const accounts = memoryAccountStore();
  const billing = memoryBillingStore();
  const mails: { to: string; subject: string; text: string }[] = [];
  const env = { RESEND_API_KEY: "test" };
  const send = async (_env: unknown, mail: (typeof mails)[number]) => {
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

async function register(call: ReturnType<typeof setup>["call"], mails: { text: string }[], email: string, source?: string, now = NOW) {
  const response = await call(post("/api/account/login", { email, consent: true, ...(source ? { source } : {}) }), now);
  expect(response.status).toBe(200);
  const token = mails.at(-1)?.text.match(/#t=([A-Za-z0-9_-]{43})/)?.[1];
  expect(token).toBeTruthy();
  const verified = await call(post("/api/account/verify", { token }), now);
  expect(verified.status).toBe(200);
  const session = (verified.headers.get("set-cookie") ?? "").match(new RegExp(`${SESSION_COOKIE}=([A-Za-z0-9_-]{43})`))?.[1];
  return { session: session!, body: (await verified.json()) as Record<string, unknown> };
}

describe("registration intake (JCE-300)", () => {
  it("refuses a login request without consent, and records nothing", async () => {
    const { accounts, mails, call } = setup();
    const response = await call(post("/api/account/login", { email: "reader@example.com" }));
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: "consent" });
    expect(mails).toHaveLength(0);
    expect(await accounts.registrationForEmail("reader@example.com")).toBeNull();
  });

  it("records route, consent and completion; the first door stands", async () => {
    const { accounts, mails, call } = setup();
    const { body } = await register(call, mails, "reader@example.com", "report");
    expect(body.registration).toMatchObject({
      email: "reader@example.com",
      source: "report",
      consentAt: NOW.toISOString(),
      consentVersion: CONSENT_VERSION,
      verifiedAt: NOW.toISOString(),
      lastLoginAt: NOW.toISOString(),
    });
    // A later sign-in through another door updates last_login_at only.
    await register(call, mails, "reader@example.com", "learn", LATER);
    const record = await accounts.registrationForEmail("reader@example.com");
    expect(record).toMatchObject({ source: "report", verifiedAt: NOW.toISOString(), lastLoginAt: LATER.toISOString() });
  });

  it("an unknown route records as the account page", async () => {
    const { accounts, mails, call } = setup();
    await register(call, mails, "reader@example.com", "https://evil.example");
    expect((await accounts.registrationForEmail("reader@example.com"))?.source).toBe("account");
  });

  it("deletion removes the account and its records, and ends the session", async () => {
    const { accounts, mails, call } = setup();
    const { session } = await register(call, mails, "reader@example.com");
    await accounts.replaceFavorites("reader@example.com", ["toyota"], NOW.toISOString());
    const response = await call(post("/api/account/delete", {}, { cookie: `${SESSION_COOKIE}=${session}` }));
    expect(response.status).toBe(200);
    expect(await accounts.registrationForEmail("reader@example.com")).toBeNull();
    expect(await accounts.favoritesForEmail("reader@example.com")).toEqual([]);
    const state = await call(new Request(`${ORIGIN}/api/account`, { headers: { cookie: `${SESSION_COOKIE}=${session}` } }));
    expect(await state.json()).toMatchObject({ email: null });
  });

  it("deletion needs a session", async () => {
    const { call } = setup();
    expect((await call(post("/api/account/delete", {}))).status).toBe(401);
  });
});
