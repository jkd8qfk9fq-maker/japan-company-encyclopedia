import { describe, expect, it } from "vitest";
import { handleAccount, SESSION_COOKIE } from "../worker/accounts/api";
import { d1AccountStore, memoryAccountStore } from "../worker/accounts/store";
import { memoryBillingStore } from "../worker/billing/store";
import { b64urlDecode, b64urlEncode, relyingParty } from "../worker/accounts/webauthn";

/** Passkey sign-in: register a device while signed in by mail, then sign in with it alone. */

const ORIGIN = "https://kigyo-hyakka.com";
const NOW = new Date("2026-12-22T00:00:00.000Z");

// Minimal CBOR encoder for the attestation object the test authenticator produces.
function cbor(value: unknown): Uint8Array {
  const head = (major: number, arg: number): number[] => {
    if (arg < 24) return [(major << 5) | arg];
    if (arg < 256) return [(major << 5) | 24, arg];
    return [(major << 5) | 25, arg >> 8, arg & 0xff];
  };
  if (typeof value === "number") return Uint8Array.from(value >= 0 ? head(0, value) : head(1, -1 - value));
  if (typeof value === "string") {
    const bytes = new TextEncoder().encode(value);
    return Uint8Array.from([...head(3, bytes.length), ...bytes]);
  }
  if (value instanceof Uint8Array) return Uint8Array.from([...head(2, value.length), ...value]);
  if (value instanceof Map) {
    const parts = [Uint8Array.from(head(5, value.size))];
    for (const [k, v] of value) parts.push(cbor(k) as Uint8Array<ArrayBuffer>, cbor(v) as Uint8Array<ArrayBuffer>);
    return concat(parts);
  }
  throw new Error("cbor test encoder");
}
const concat = (parts: Uint8Array[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let pos = 0;
  for (const p of parts) { out.set(p, pos); pos += p.length; }
  return out;
};

async function makeAuthenticator() {
  const keyPair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
  const credentialId = crypto.getRandomValues(new Uint8Array(32));
  const rpIdHash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("kigyo-hyakka.com")));
  const cose = new Map<unknown, unknown>([
    [1, 2], [3, -7], [-1, 1], [-2, b64urlDecode(jwk.x!)!], [-3, b64urlDecode(jwk.y!)!],
  ]);
  const authData = (flags: number, signCount: number, withCredential: boolean) => {
    const head = new Uint8Array(37);
    head.set(rpIdHash);
    head[32] = flags;
    head[36] = signCount;
    if (!withCredential) return head;
    const credLen = new Uint8Array([(credentialId.length >> 8) & 0xff, credentialId.length & 0xff]);
    return concat([head, new Uint8Array(16), credLen, credentialId, cbor(cose)]);
  };
  const clientData = (type: string, challenge: string, origin = ORIGIN) =>
    new TextEncoder().encode(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  return {
    credentialId: b64urlEncode(credentialId),
    attestation(challenge: string) {
      const att = new Map<unknown, unknown>([["fmt", "none"], ["attStmt", new Map()], ["authData", authData(0x45, 0, true)]]);
      return { attestationObject: b64urlEncode(cbor(att)), clientDataJSON: b64urlEncode(clientData("webauthn.create", challenge)) };
    },
    async assertion(challenge: string, signCount = 1, origin = ORIGIN) {
      const data = authData(0x05, signCount, false);
      const cd = clientData("webauthn.get", challenge, origin);
      const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", cd as BufferSource));
      const raw = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keyPair.privateKey, concat([data, hash]) as BufferSource));
      // raw r||s -> DER, as a real authenticator returns
      const derInt = (v: Uint8Array) => {
        let x = v;
        while (x.length > 1 && x[0] === 0 && !(x[1]! & 0x80)) x = x.slice(1);
        if (x[0]! & 0x80) x = concat([Uint8Array.from([0]), x]);
        return concat([Uint8Array.from([0x02, x.length]), x]);
      };
      const body = concat([derInt(raw.slice(0, 32)), derInt(raw.slice(32))]);
      const der = concat([Uint8Array.from([0x30, body.length]), body]);
      return { authenticatorData: b64urlEncode(data), clientDataJSON: b64urlEncode(cd), signature: b64urlEncode(der) };
    },
  };
}

function setup() {
  const accounts = memoryAccountStore();
  const billing = memoryBillingStore();
  const mails: { text: string }[] = [];
  const env = { RESEND_API_KEY: "test", MAIL_FROM: "test@example.com" };
  const send = async (_env: unknown, mail: { text: string }) => { mails.push(mail); return true; };
  const call = (request: Request) => handleAccount(request, env as never, accounts, billing, NOW, send as never);
  const post = (path: string, body: unknown, cookie?: string) =>
    new Request(`${ORIGIN}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    });
  return { accounts, call, post, mails };
}

async function signInByMail(s: ReturnType<typeof setup>, email: string): Promise<string> {
  await s.call(s.post("/api/account/login", { email, consent: true }));
  const token = s.mails.at(-1)!.text.match(/#t=([A-Za-z0-9_-]{43})/)![1]!;
  const response = await s.call(s.post("/api/account/verify", { token }));
  return response.headers.get("set-cookie")!.split(";")[0]!;
}

describe("passkey sign-in", () => {
  it("registers while signed in, then signs in with the passkey alone", async () => {
    const s = setup();
    const cookie = await signInByMail(s, "reader@example.com");
    const auth = await makeAuthenticator();

    const options = await (await s.call(s.post("/api/account/passkeys/register/options", {}, cookie))).json() as { challenge: string; rp: { id: string } };
    expect(options.rp.id).toBe("kigyo-hyakka.com");
    const registered = await s.call(s.post("/api/account/passkeys/register/verify",
      { challenge: options.challenge, label: "iPhone", transports: ["internal"], ...auth.attestation(options.challenge) }, cookie));
    expect(registered.status).toBe(200);

    const list = await (await s.call(new Request(`${ORIGIN}/api/account/passkeys`, { headers: { cookie } }))).json() as { passkeys: { label: string }[] };
    expect(list.passkeys).toHaveLength(1);
    expect(list.passkeys[0]!.label).toBe("iPhone");

    // No cookie from here: the passkey alone opens a session.
    const authOptions = await (await s.call(s.post("/api/account/passkeys/auth/options", {}))).json() as { challenge: string };
    const signedIn = await s.call(s.post("/api/account/passkeys/auth/verify",
      { id: auth.credentialId, challenge: authOptions.challenge, ...(await auth.assertion(authOptions.challenge)) }));
    expect(signedIn.status).toBe(200);
    expect(signedIn.headers.get("set-cookie")).toContain(SESSION_COOKIE);
    expect(((await signedIn.json()) as { email: string }).email).toBe("reader@example.com");
  });

  it("refuses a replayed challenge, a foreign origin and a backwards counter", async () => {
    const s = setup();
    const cookie = await signInByMail(s, "reader@example.com");
    const auth = await makeAuthenticator();
    const options = await (await s.call(s.post("/api/account/passkeys/register/options", {}, cookie))).json() as { challenge: string };
    await s.call(s.post("/api/account/passkeys/register/verify", { challenge: options.challenge, ...auth.attestation(options.challenge) }, cookie));

    const first = await (await s.call(s.post("/api/account/passkeys/auth/options", {}))).json() as { challenge: string };
    const assertion = await auth.assertion(first.challenge, 5);
    expect((await s.call(s.post("/api/account/passkeys/auth/verify", { id: auth.credentialId, challenge: first.challenge, ...assertion }))).status).toBe(200);
    // Same challenge again: spent.
    expect((await s.call(s.post("/api/account/passkeys/auth/verify", { id: auth.credentialId, challenge: first.challenge, ...assertion }))).status).toBe(410);

    const second = await (await s.call(s.post("/api/account/passkeys/auth/options", {}))).json() as { challenge: string };
    const foreign = await auth.assertion(second.challenge, 6, "https://evil.example.com");
    expect((await s.call(s.post("/api/account/passkeys/auth/verify", { id: auth.credentialId, challenge: second.challenge, ...foreign }))).status).toBe(410);

    const third = await (await s.call(s.post("/api/account/passkeys/auth/options", {}))).json() as { challenge: string };
    const backwards = await auth.assertion(third.challenge, 3);
    expect((await s.call(s.post("/api/account/passkeys/auth/verify", { id: auth.credentialId, challenge: third.challenge, ...backwards }))).status).toBe(410);
  });

  it("deleting the passkey closes that door; mail still works", async () => {
    const s = setup();
    const cookie = await signInByMail(s, "reader@example.com");
    const auth = await makeAuthenticator();
    const options = await (await s.call(s.post("/api/account/passkeys/register/options", {}, cookie))).json() as { challenge: string };
    await s.call(s.post("/api/account/passkeys/register/verify", { challenge: options.challenge, ...auth.attestation(options.challenge) }, cookie));
    expect((await s.call(s.post("/api/account/passkeys/delete", { id: auth.credentialId }, cookie))).status).toBe(200);
    const authOptions = await (await s.call(s.post("/api/account/passkeys/auth/options", {}))).json() as { challenge: string };
    expect((await s.call(s.post("/api/account/passkeys/auth/verify",
      { id: auth.credentialId, challenge: authOptions.challenge, ...(await auth.assertion(authOptions.challenge)) }))).status).toBe(410);
    expect(await signInByMail(s, "reader@example.com")).toContain(SESSION_COOKIE);
  });

  it("registration needs a session; the RP is pinned to the site's domain", async () => {
    const s = setup();
    expect((await s.call(s.post("/api/account/passkeys/register/options", {}))).status).toBe(401);
    expect(relyingParty("https://kigyo-hyakka.com")).toEqual({ rpId: "kigyo-hyakka.com", origin: "https://kigyo-hyakka.com" });
    expect(relyingParty("https://www.kigyo-hyakka.com")?.rpId).toBe("kigyo-hyakka.com");
    expect(relyingParty("https://kigyo-hyakka.com.evil.example.com")).toBeNull();
    expect(relyingParty("http://kigyo-hyakka.com")).toBeNull();
  });

  it("housekeeping survives a Worker shipped before migration 0014", async () => {
    // prune runs on every mail sign-in: a missing passkey table there must not break the mail
    // door, and account deletion must not stop half-way. Other errors still surface.
    const deleted: string[] = [];
    const db = {
      prepare(sql: string) {
        return {
          bind: () => ({
            run: async () => {
              if (/passkey/.test(sql)) throw new Error("D1_ERROR: no such table: passkey_challenges");
              deleted.push(sql);
            },
            first: async () => null,
            all: async () => ({ results: [] }),
          }),
        };
      },
    };
    const store = d1AccountStore(db);
    await expect(store.prune(NOW.getTime())).resolves.toBeUndefined();
    await expect(store.deleteAccount("reader@example.com")).resolves.toBeUndefined();
    expect(deleted.some((sql) => sql.includes("DELETE FROM accounts"))).toBe(true);
  });
});
