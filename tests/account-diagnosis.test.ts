import { describe, expect, it } from "vitest";
import { handleAccount, SESSION_COOKIE } from "../worker/accounts/api";
import { memoryAccountStore } from "../worker/accounts/store";
import { memoryBillingStore } from "../worker/billing/store";

/** 企業タイプ診断のログイン保存 (2026-12-28): consent-gated save, shindan-origin CORS. */

const ORIGIN = "https://kigyo-hyakka.com";
const SHINDAN = "https://shindan.kigyo-hyakka.com";
const NOW = new Date("2026-12-28T00:00:00.000Z");

function setup() {
  const accounts = memoryAccountStore();
  const billing = memoryBillingStore();
  const mails: { to: string; subject: string; text: string }[] = [];
  const env = { RESEND_API_KEY: "test", MAIL_FROM: "test@example.com" } as never;
  const send = async (_env: unknown, mail: { to: string; subject: string; text: string }) => {
    mails.push(mail);
    return true;
  };
  const call = (request: Request) => handleAccount(request, env, accounts, billing, NOW, send as never);
  return { accounts, billing, mails, call };
}
const req = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${path}`, {
    method,
    headers: { "content-type": "application/json", origin: ORIGIN, ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

async function login(s: ReturnType<typeof setup>, email = "reader@example.com") {
  expect((await s.call(req("POST", "/api/account/login", { email, consent: true }))).status).toBe(200);
  const token = s.mails.at(-1)!.text.match(/#t=([A-Za-z0-9_-]{43})/)![1]!;
  const verified = await s.call(req("POST", "/api/account/verify", { token }));
  const cookie = verified.headers.get("set-cookie") ?? "";
  const session = cookie.match(new RegExp(`${SESSION_COOKIE}=([A-Za-z0-9_-]{43})`))![1]!;
  return { cookie: `${SESSION_COOKIE}=${session}`, setCookie: cookie };
}

const DIAGNOSIS = {
  results: [{ param: "b=0a1b", savedAt: 1767000000000 }],
  lastParam: "b=0a1b",
  typeCode: "ABCD",
  typeName: "開拓者タイプ",
  axes: [0.5, -0.2, 0.1, 0.9],
  topIndustries: [{ id: "auto-makers", name: "完成車メーカー", category: "automotive" }],
};

describe("account diagnosis", () => {
  it("session cookie is scoped to .kigyo-hyakka.com", async () => {
    const s = setup();
    const { setCookie } = await login(s);
    expect(setCookie).toContain("Domain=.kigyo-hyakka.com");
  });

  it("saves only with explicit consent, from the shindan origin, and reads back", async () => {
    const s = setup();
    const { cookie } = await login(s);
    const noConsent = await s.call(req("PUT", "/api/account/diagnosis", { diagnosis: DIAGNOSIS }, { cookie, origin: SHINDAN }));
    expect(noConsent.status).toBe(400);
    const saved = await s.call(
      req("PUT", "/api/account/diagnosis", { consent: true, personalizationConsent: true, diagnosis: DIAGNOSIS }, { cookie, origin: SHINDAN }),
    );
    expect(saved.status).toBe(200);
    expect(saved.headers.get("access-control-allow-origin")).toBe(SHINDAN);
    const body = (await saved.json()) as { diagnosis: { typeName: string }; personalizationConsent: boolean };
    expect(body.diagnosis.typeName).toBe("開拓者タイプ");
    expect(body.personalizationConsent).toBe(true);
    const read = await s.call(req("GET", "/api/account/diagnosis", undefined, { cookie, origin: SHINDAN }));
    expect(read.status).toBe(200);
    expect(((await read.json()) as { diagnosis: { typeCode: string } }).diagnosis.typeCode).toBe("ABCD");
  });

  it("refuses other origins and malformed records, and deletes on request", async () => {
    const s = setup();
    const { cookie } = await login(s);
    expect((await s.call(req("PUT", "/api/account/diagnosis", { consent: true, diagnosis: DIAGNOSIS }, { cookie, origin: "https://evil.example" }))).status).toBe(403);
    expect(
      (await s.call(req("PUT", "/api/account/diagnosis", { consent: true, diagnosis: { ...DIAGNOSIS, axes: [2, 0, 0, 0] } }, { cookie, origin: SHINDAN }))).status,
    ).toBe(400);
    await s.call(req("PUT", "/api/account/diagnosis", { consent: true, diagnosis: DIAGNOSIS }, { cookie, origin: SHINDAN }));
    expect((await s.call(req("POST", "/api/account/diagnosis/delete", {}, { cookie, origin: SHINDAN }))).status).toBe(200);
    const read = await s.call(req("GET", "/api/account/diagnosis", undefined, { cookie }));
    expect(((await read.json()) as { diagnosis: unknown }).diagnosis).toBeNull();
  });

  it("guests get 401 and preflight answers for the shindan origin", async () => {
    const s = setup();
    expect((await s.call(req("GET", "/api/account/diagnosis"))).status).toBe(401);
    const preflight = await s.call(req("OPTIONS", "/api/account/diagnosis", undefined, { origin: SHINDAN }));
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-credentials")).toBe("true");
  });
});
