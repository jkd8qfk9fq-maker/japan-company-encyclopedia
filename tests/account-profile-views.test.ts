import { describe, expect, it } from "vitest";
import { maskEmail, renderRegistrations } from "../admin-app/src/registrations";
import { handleAccount, handleViews, SESSION_COOKIE } from "../worker/accounts/api";
import { loginCodeHash, memoryAccountStore, UNVERIFIED_ACCOUNT_TTL_MS } from "../worker/accounts/store";
import { memoryBillingStore } from "../worker/billing/store";
import { sha256 } from "../worker/sync/api";

/** Salted login codes, the unverified-account retention, profiles, daily view counts and the admin mask. */

const ORIGIN = "https://kigyo-hyakka.com";
const NOW = new Date("2026-12-17T00:00:00.000Z");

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
  return { accounts, mails, call };
}

const request = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${path}`, {
    method,
    headers: { "content-type": "application/json", origin: ORIGIN, ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const codeOf = (mails: { text: string }[]) => mails.at(-1)!.text.match(/コード：(\d{6})/)![1]!;
const tokenOf = (mails: { text: string }[]) => mails.at(-1)!.text.match(/#t=([A-Za-z0-9_-]{43})/)![1]!;

async function signIn(s: ReturnType<typeof setup>, email = "reader@example.com") {
  await s.call(request("POST", "/api/account/login", { email, consent: true }));
  const verified = await s.call(request("POST", "/api/account/verify", { token: tokenOf(s.mails) }));
  const session = (verified.headers.get("set-cookie") ?? "").match(new RegExp(`${SESSION_COOKIE}=([A-Za-z0-9_-]{43})`))![1]!;
  return { cookie: `${SESSION_COOKIE}=${session}` };
}

describe("login code hash salted with the grant's token hash", () => {
  it("stores sha256(tokenHash:email:code), and the typed code signs in", async () => {
    const s = setup();
    await s.call(request("POST", "/api/account/login", { email: "reader@example.com", consent: true }));
    const code = codeOf(s.mails);
    const tokenHash = await sha256(tokenOf(s.mails));
    const grant = s.accounts.tokens.get(tokenHash)!;
    expect(grant.codeHash).toBe(await loginCodeHash(tokenHash, "reader@example.com", code));
    const response = await s.call(request("POST", "/api/account/verify-code", { email: "reader@example.com", code }));
    expect(response.status).toBe(200);
  });

  it("a grant hashed the old way (sha256(email:code)) no longer matches", async () => {
    const s = setup();
    await s.call(request("POST", "/api/account/login", { email: "reader@example.com", consent: true }));
    const code = codeOf(s.mails);
    const grant = s.accounts.tokens.get(await sha256(tokenOf(s.mails)))!;
    grant.codeHash = await sha256(`reader@example.com:${code}`);
    const response = await s.call(request("POST", "/api/account/verify-code", { email: "reader@example.com", code }));
    expect(response.status).toBe(410);
  });
});

describe("prune: unverified accounts older than 30 days", () => {
  it("drops an unverified row past 30 days with its tokens, keeps verified and recent rows", async () => {
    const accounts = memoryAccountStore();
    const old = "2026-11-01T00:00:00.000Z";
    await accounts.ensureAccount("stale@example.com", old);
    await accounts.createLoginToken({ tokenHash: "t-stale", email: "stale@example.com", expiresAt: Date.parse(old) + 1000, now: old });
    await accounts.ensureAccount("verified@example.com", old);
    await accounts.markVerified("verified@example.com", old);
    await accounts.ensureAccount("recent@example.com", "2026-12-10T00:00:00.000Z");
    const nowMs = Date.parse(old) + UNVERIFIED_ACCOUNT_TTL_MS + 1;
    await accounts.prune(nowMs);
    expect(await accounts.registrationForEmail("stale@example.com")).toBeNull();
    expect(accounts.tokens.has("t-stale")).toBe(false);
    expect(await accounts.registrationForEmail("verified@example.com")).not.toBeNull();
    expect(await accounts.registrationForEmail("recent@example.com")).not.toBeNull();
  });

  it("a row with a live grant waits for the grant to expire", async () => {
    const accounts = memoryAccountStore();
    const old = "2026-11-01T00:00:00.000Z";
    const nowMs = Date.parse(old) + UNVERIFIED_ACCOUNT_TTL_MS + 1;
    await accounts.ensureAccount("pending@example.com", old);
    await accounts.createLoginToken({ tokenHash: "t-live", email: "pending@example.com", expiresAt: nowMs + 60_000, now: old });
    await accounts.prune(nowMs);
    expect(await accounts.registrationForEmail("pending@example.com")).not.toBeNull();
    await accounts.prune(nowMs + 120_000);
    expect(await accounts.registrationForEmail("pending@example.com")).toBeNull();
  });
});

describe("account profile", () => {
  const profile = { segment: "student", university: "東京大学", faculty: "経済学部", grade: "3年", graduationYear: 2028, targetIndustries: ["電気機器", "銀行業"] };

  it("needs a session, reads null before a write, and stamps consent", async () => {
    const s = setup();
    expect((await s.call(request("GET", "/api/account/profile"))).status).toBe(401);
    const { cookie } = await signIn(s);
    expect(await (await s.call(request("GET", "/api/account/profile", undefined, { cookie }))).json()).toEqual({ profile: null });
    const put = await s.call(request("PUT", "/api/account/profile", { consent: true, profile }, { cookie }));
    expect(put.status).toBe(200);
    const read = (await (await s.call(request("GET", "/api/account/profile", undefined, { cookie }))).json()) as { profile: Record<string, unknown> };
    expect(read.profile).toMatchObject({ ...profile, industry: null, jobType: null, ageBand: null, consentAt: NOW.toISOString() });
  });

  it("refuses without consent, without a session, and every malformed field", async () => {
    const s = setup();
    expect((await s.call(request("PUT", "/api/account/profile", { consent: true, profile }))).status).toBe(401);
    const { cookie } = await signIn(s);
    const put = (body: unknown) => s.call(request("PUT", "/api/account/profile", body, { cookie }));
    expect((await put({ profile })).status).toBe(400);
    for (const bad of [
      { segment: "teacher" },
      { university: "x".repeat(101) },
      { graduationYear: 1800 },
      { graduationYear: 2027.5 },
      { targetIndustries: "電気機器" },
      { targetIndustries: Array.from({ length: 21 }, (_, i) => `業種${i}`) },
      { targetIndustries: [42] },
      { email: "other@example.com" },
      { faculty: 3 },
    ]) {
      expect((await put({ consent: true, profile: bad })).status, JSON.stringify(bad)).toBe(400);
    }
    expect(s.accounts.profiles.size).toBe(0);
  });

  it("is deleted with the account", async () => {
    const s = setup();
    const { cookie } = await signIn(s);
    await s.call(request("PUT", "/api/account/profile", { consent: true, profile }, { cookie }));
    expect(s.accounts.profiles.has("reader@example.com")).toBe(true);
    expect((await s.call(request("POST", "/api/account/delete", {}, { cookie }))).status).toBe(200);
    expect(s.accounts.profiles.has("reader@example.com")).toBe(false);
  });
});

describe("daily view counts", () => {
  it("counts guests and profile segments per JST day, keeping no address", async () => {
    const s = setup();
    const view = (companyId: unknown, headers: Record<string, string> = {}, now = NOW) =>
      handleViews(request("POST", "/api/views", { companyId }, headers), {}, s.accounts, now);
    expect((await view("toyota-motor")).status).toBe(200);
    expect((await view("toyota-motor")).status).toBe(200);
    const { cookie } = await signIn(s);
    expect((await view("toyota-motor", { cookie })).status).toBe(200); // signed in, no profile: guest
    await s.call(request("PUT", "/api/account/profile", { consent: true, profile: { segment: "worker" } }, { cookie }));
    expect((await view("toyota-motor", { cookie })).status).toBe(200);
    // 2026-12-17T15:00Z is already the 18th in Japan.
    expect((await view("toyota-motor", {}, new Date("2026-12-17T15:00:00.000Z"))).status).toBe(200);
    expect(Object.fromEntries(s.accounts.views)).toEqual({
      "2026-12-17|toyota-motor|guest": 3,
      "2026-12-17|toyota-motor|worker": 1,
      "2026-12-18|toyota-motor|guest": 1,
    });
    expect(JSON.stringify([...s.accounts.views.keys()])).not.toContain("@");
  });

  it("refuses a foreign origin, a malformed id and other methods", async () => {
    const s = setup();
    const foreign = new Request(`${ORIGIN}/api/views`, { method: "POST", headers: { "content-type": "application/json", origin: "https://evil.example" }, body: JSON.stringify({ companyId: "toyota-motor" }) });
    expect((await handleViews(foreign, {}, s.accounts, NOW)).status).toBe(403);
    const noOrigin = new Request(`${ORIGIN}/api/views`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ companyId: "toyota-motor" }) });
    expect((await handleViews(noOrigin, {}, s.accounts, NOW)).status).toBe(403);
    for (const companyId of ["Toyota", "../etc", "", 7, "a".repeat(81)]) {
      expect((await handleViews(request("POST", "/api/views", { companyId }), {}, s.accounts, NOW)).status).toBe(400);
    }
    expect((await handleViews(request("GET", "/api/views"), {}, s.accounts, NOW)).status).toBe(405);
    expect(s.accounts.views.size).toBe(0);
  });
});

describe("admin registrations: masked addresses", () => {
  it("shows the first character and the domain only", () => {
    expect(maskEmail("reader@example.com")).toBe("r***@example.com");
    expect(maskEmail("not-an-address")).toBe("***");
    const html = renderRegistrations({
      total: 1,
      verified: 0,
      bySource: [],
      recent: [{ email: "reader@example.com", created_at: NOW.toISOString(), source: "account", consent_at: null, consent_version: null, verified_at: null, last_login_at: null }],
    });
    expect(html).toContain("r***@example.com");
    expect(html).not.toContain("reader@example.com");
  });
});
