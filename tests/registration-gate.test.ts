import { describe, expect, it } from "vitest";
import { renderRegistrations } from "../admin-app/src/registrations";
import { handleAccount, SESSION_COOKIE } from "../worker/accounts/api";
import { memoryAccountStore } from "../worker/accounts/store";
import { memoryBillingStore } from "../worker/billing/store";

/** Free-registration gate plan A and the purpose-separated consents (JCE-313). */

const ORIGIN = "https://kigyo-hyakka.com";
const NOW = new Date("2026-12-18T00:00:00.000Z");

function setup() {
  const accounts = memoryAccountStore();
  const billing = memoryBillingStore();
  const mails: { to: string; subject: string; text: string }[] = [];
  const env = { RESEND_API_KEY: "test", MAIL_FROM: "test@example.com" };
  const send = async (_env: unknown, mail: (typeof mails)[number]) => {
    mails.push(mail);
    return true;
  };
  const call = (request: Request, now = NOW) => handleAccount(request, env as never, accounts, billing, now, send as never);
  return { accounts, mails, call };
}

const request = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${path}`, {
    method,
    headers: { "content-type": "application/json", origin: ORIGIN, ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

async function signIn(s: ReturnType<typeof setup>, email = "reader@example.com") {
  await s.call(request("POST", "/api/account/login", { email, consent: true, source: "gate" }));
  const token = s.mails.at(-1)!.text.match(/#t=([A-Za-z0-9_-]{43})/)![1]!;
  const verified = await s.call(request("POST", "/api/account/verify", { token }));
  const session = (verified.headers.get("set-cookie") ?? "").match(new RegExp(`${SESSION_COOKIE}=([A-Za-z0-9_-]{43})`))![1]!;
  return { cookie: `${SESSION_COOKIE}=${session}` };
}

type Consent = { purpose: string; granted: boolean; version: string; updatedAt: string };
const consentsOf = async (s: ReturnType<typeof setup>, cookie: string): Promise<Consent[]> =>
  ((await (await s.call(request("GET", "/api/account/consents", undefined, { cookie }))).json()) as { consents: Consent[] }).consents;

describe("purpose-separated consents", () => {
  it("registration grants only the essential purpose; the optional two start unanswered", async () => {
    const s = setup();
    const { cookie } = await signIn(s);
    const consents = await consentsOf(s, cookie);
    expect(consents).toEqual([
      { purpose: "essential", granted: true, version: "2026-12-18", updatedAt: NOW.toISOString() },
    ]);
    const registration = await s.accounts.registrationForEmail("reader@example.com");
    expect(registration?.source).toBe("gate");
  });

  it("saving a profile grants profile-analytics; withdrawing it deletes the profile", async () => {
    const s = setup();
    const { cookie } = await signIn(s);
    const put = await s.call(request("PUT", "/api/account/profile",
      { consent: true, profile: { segment: "student", university: "東洋大学", grade: "大学2年", targetIndustries: ["IT"] } }, { cookie }));
    expect(put.status).toBe(200);
    expect((await consentsOf(s, cookie)).find((c) => c.purpose === "profile-analytics")?.granted).toBe(true);

    const withdraw = await s.call(request("PUT", "/api/account/consents",
      { purpose: "profile-analytics", granted: false }, { cookie }));
    expect(withdraw.status).toBe(200);
    expect(await s.accounts.profileForEmail("reader@example.com")).toBeNull();
    expect((await consentsOf(s, cookie)).find((c) => c.purpose === "profile-analytics")?.granted).toBe(false);
  });

  it("third-party sharing is opt-in, withdrawable, and the essential purpose cannot be withdrawn", async () => {
    const s = setup();
    const { cookie } = await signIn(s);
    expect((await s.call(request("PUT", "/api/account/consents",
      { purpose: "third-party-sharing", granted: true }, { cookie }))).status).toBe(200);
    expect((await consentsOf(s, cookie)).find((c) => c.purpose === "third-party-sharing")?.granted).toBe(true);
    expect((await s.call(request("PUT", "/api/account/consents",
      { purpose: "third-party-sharing", granted: false }, { cookie }))).status).toBe(200);
    expect((await s.call(request("PUT", "/api/account/consents",
      { purpose: "essential", granted: false }, { cookie }))).status).toBe(400);
    expect((await s.call(request("PUT", "/api/account/consents",
      { purpose: "marketing", granted: true }, { cookie }))).status).toBe(400);
    expect((await s.call(request("GET", "/api/account/consents"))).status).toBe(401);
  });

  it("deleting the registration deletes profile and consents with it", async () => {
    const s = setup();
    const { cookie } = await signIn(s);
    await s.call(request("PUT", "/api/account/profile",
      { consent: true, profile: { segment: "worker", industry: "情報通信" } }, { cookie }));
    await s.call(request("PUT", "/api/account/consents",
      { purpose: "third-party-sharing", granted: true }, { cookie }));
    expect((await s.call(request("POST", "/api/account/delete", {}, { cookie }))).status).toBe(200);
    expect(await s.accounts.profileForEmail("reader@example.com")).toBeNull();
    expect(await s.accounts.consentsForEmail("reader@example.com")).toEqual([]);
  });
});

describe("admin dashboard: suppression floor", () => {
  it("never shows a breakdown cell under five, and keeps addresses masked", () => {
    const html = renderRegistrations({
      total: 20, verified: 18, bySource: [], recent: [], new30: 7, views30: 123,
      bySegment: [{ label: "student", count: 12 }, { label: "worker", count: 3 }],
      byGrade: [{ label: "大学3年", count: 4 }],
      consents: [{ label: "third-party-sharing", count: 6 }],
      topCompanies: [{ label: "toyota", count: 40 }, { label: "tiny-co", count: 2 }],
    });
    expect(html).toContain("学生");
    expect(html).not.toContain("社会人");
    expect(html).not.toContain("大学3年");
    expect(html).toContain("③他企業への共有");
    expect(html).toContain("toyota");
    expect(html).not.toContain("tiny-co");
    expect(html).toContain("母数5未満の区分は表示しません");
  });
});
