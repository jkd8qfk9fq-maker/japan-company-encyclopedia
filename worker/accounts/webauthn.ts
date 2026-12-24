/**
 * Passkeys (WebAuthn) for the account sign-in: Face ID / fingerprint instead of the mailed link,
 * for readers who registered one from the account page. The mailed link and six-digit code stay
 * as the fallback and the recovery path (a lost device loses nothing but convenience).
 *
 * No library: the Worker verifies the two ceremonies itself. Registration accepts attestation
 * "none" only (the public key is taken from the authenticator data, whose rpIdHash, flags and
 * clientData challenge/origin are all checked); authentication verifies the assertion signature
 * (ES256 or RS256) over authenticatorData || sha256(clientDataJSON) with the stored public key.
 * Only the public key is stored — the private key and the biometric never leave the device.
 */

export const PASSKEY_CHALLENGE_TTL_MS = 5 * 60 * 1000;
export const PASSKEY_LIMIT = 10;

export type PasskeyRecord = {
  credentialId: string; // base64url
  email: string;
  publicKeyJwk: string; // JSON Web Key, public half only
  alg: number; // COSE alg: -7 (ES256) or -257 (RS256)
  signCount: number;
  transports: string | null;
  label: string;
  createdAt: string;
  lastUsedAt: string | null;
};

export const b64urlEncode = (bytes: Uint8Array): string => {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

export function b64urlDecode(value: unknown, maxBytes = 4096): Uint8Array | null {
  if (typeof value !== "string" || value.length === 0 || value.length > maxBytes * 2) return null;
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const bin = atob(value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "="));
    if (bin.length > maxBytes) return null;
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

export const randomChallenge = (): string => b64urlEncode(crypto.getRandomValues(new Uint8Array(32)));

const sha256Bytes = async (data: Uint8Array): Promise<Uint8Array> =>
  new Uint8Array(await crypto.subtle.digest("SHA-256", data as BufferSource));

/**
 * The relying party for a request origin, or null when passkeys must not run there. Production is
 * pinned to kigyo-hyakka.com (any subdomain shares the RP ID, so a passkey made on the apex works
 * on www); localhost is allowed for development. Anything else — a preview host, a lookalike —
 * gets no ceremony at all.
 */
export function relyingParty(origin: string): { rpId: string; origin: string } | null {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return null;
  }
  if (url.hostname === "kigyo-hyakka.com" || url.hostname.endsWith(".kigyo-hyakka.com")) {
    if (url.protocol !== "https:") return null;
    return { rpId: "kigyo-hyakka.com", origin: url.origin };
  }
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") {
    return { rpId: url.hostname, origin: url.origin };
  }
  return null;
}

/** Minimal CBOR decoder: enough for attestation objects and COSE keys (maps, arrays, ints, bytes, text). */
export function decodeCbor(bytes: Uint8Array): unknown {
  let pos = 0;
  const read = (): unknown => {
    if (pos >= bytes.length) throw new Error("cbor eof");
    const head = bytes[pos++]!;
    const major = head >> 5;
    let arg = head & 0x1f;
    if (arg === 24) arg = bytes[pos++]!;
    else if (arg === 25) { arg = (bytes[pos]! << 8) | bytes[pos + 1]!; pos += 2; }
    else if (arg === 26) { arg = bytes[pos]! * 2 ** 24 + (bytes[pos + 1]! << 16) + (bytes[pos + 2]! << 8) + bytes[pos + 3]!; pos += 4; }
    else if (arg === 27) {
      let v = 0;
      for (let i = 0; i < 8; i++) v = v * 256 + bytes[pos++]!;
      arg = v;
    } else if (arg > 27) throw new Error("cbor indefinite");
    switch (major) {
      case 0: return arg;
      case 1: return -1 - arg;
      case 2: { const out = bytes.slice(pos, pos + arg); pos += arg; return out; }
      case 3: { const out = new TextDecoder().decode(bytes.slice(pos, pos + arg)); pos += arg; return out; }
      case 4: { const out: unknown[] = []; for (let i = 0; i < arg; i++) out.push(read()); return out; }
      case 5: { const out = new Map<unknown, unknown>(); for (let i = 0; i < arg; i++) { const k = read(); out.set(k, read()); } return out; }
      case 7: return arg === 20 ? false : arg === 21 ? true : arg === 22 ? null : arg;
      default: throw new Error("cbor major");
    }
  };
  const value = read();
  if (pos !== bytes.length) throw new Error("cbor trailing");
  return value;
}

type ClientData = { type?: unknown; challenge?: unknown; origin?: unknown; crossOrigin?: unknown };

function settleClientData(bytes: Uint8Array, expectType: string, challenge: string, origin: string): boolean {
  let data: ClientData;
  try {
    data = JSON.parse(new TextDecoder().decode(bytes)) as ClientData;
  } catch {
    return false;
  }
  return data.type === expectType && data.challenge === challenge && data.origin === origin && data.crossOrigin !== true;
}

type AuthData = { flags: number; signCount: number; credentialId?: Uint8Array; coseKey?: Map<unknown, unknown> };

function parseAuthData(bytes: Uint8Array, withCredential: boolean): AuthData | null {
  if (bytes.length < 37) return null;
  const flags = bytes[32]!;
  const signCount = bytes[33]! * 2 ** 24 + (bytes[34]! << 16) + (bytes[35]! << 8) + bytes[36]!;
  if (!withCredential) return { flags, signCount };
  if (!(flags & 0x40) || bytes.length < 55) return null; // AT flag + AAGUID + credIdLen
  const credLen = (bytes[53]! << 8) | bytes[54]!;
  if (credLen === 0 || 55 + credLen >= bytes.length) return null;
  const credentialId = bytes.slice(55, 55 + credLen);
  try {
    const coseKey = decodeCbor(bytes.slice(55 + credLen)) as Map<unknown, unknown>;
    if (!(coseKey instanceof Map)) return null;
    return { flags, signCount, credentialId, coseKey };
  } catch {
    return null;
  }
}

async function rpIdHashMatches(authData: Uint8Array, rpId: string): Promise<boolean> {
  const expected = await sha256Bytes(new TextEncoder().encode(rpId));
  return expected.every((b, i) => authData[i] === b);
}

/** COSE key -> JWK for ES256 (EC2/P-256) and RS256 (RSA). Anything else is refused. */
function coseToJwk(cose: Map<unknown, unknown>): { jwk: JsonWebKey; alg: number } | null {
  const kty = cose.get(1);
  const alg = cose.get(3);
  if (kty === 2 && alg === -7) {
    const x = cose.get(-2);
    const y = cose.get(-3);
    if (!(x instanceof Uint8Array) || !(y instanceof Uint8Array) || x.length !== 32 || y.length !== 32) return null;
    return { alg, jwk: { kty: "EC", crv: "P-256", x: b64urlEncode(x), y: b64urlEncode(y), ext: true } };
  }
  if (kty === 3 && alg === -257) {
    const n = cose.get(-1);
    const e = cose.get(-2);
    if (!(n instanceof Uint8Array) || !(e instanceof Uint8Array) || n.length < 128 || e.length === 0 || e.length > 8) return null;
    return { alg, jwk: { kty: "RSA", n: b64urlEncode(n), e: b64urlEncode(e), ext: true } };
  }
  return null;
}

export type RegistrationResult = { credentialId: string; publicKeyJwk: string; alg: number; signCount: number };

/** Verifies a registration response (attestation "none"). Null on any mismatch — no partial trust. */
export async function verifyRegistration(input: {
  attestationObject: Uint8Array;
  clientDataJSON: Uint8Array;
  challenge: string;
  rpId: string;
  origin: string;
}): Promise<RegistrationResult | null> {
  if (!settleClientData(input.clientDataJSON, "webauthn.create", input.challenge, input.origin)) return null;
  let att: Map<unknown, unknown>;
  try {
    att = decodeCbor(input.attestationObject) as Map<unknown, unknown>;
  } catch {
    return null;
  }
  if (!(att instanceof Map) || att.get("fmt") !== "none") return null;
  const authData = att.get("authData");
  if (!(authData instanceof Uint8Array)) return null;
  if (!(await rpIdHashMatches(authData, input.rpId))) return null;
  const parsed = parseAuthData(authData, true);
  if (!parsed?.credentialId || !parsed.coseKey) return null;
  if (!(parsed.flags & 0x01) || !(parsed.flags & 0x04)) return null; // user present + user verified (biometric/PIN)
  const key = coseToJwk(parsed.coseKey);
  if (!key) return null;
  return {
    credentialId: b64urlEncode(parsed.credentialId),
    publicKeyJwk: JSON.stringify(key.jwk),
    alg: key.alg,
    signCount: parsed.signCount,
  };
}

/** Verifies an authentication assertion against the stored public key. */
export async function verifyAssertion(input: {
  authenticatorData: Uint8Array;
  clientDataJSON: Uint8Array;
  signature: Uint8Array;
  challenge: string;
  rpId: string;
  origin: string;
  record: PasskeyRecord;
}): Promise<{ signCount: number } | null> {
  if (!settleClientData(input.clientDataJSON, "webauthn.get", input.challenge, input.origin)) return null;
  if (!(await rpIdHashMatches(input.authenticatorData, input.rpId))) return null;
  const parsed = parseAuthData(input.authenticatorData, false);
  if (!parsed || !(parsed.flags & 0x01) || !(parsed.flags & 0x04)) return null;
  // A counter that goes backwards means a cloned authenticator; zero means the device keeps none.
  if (parsed.signCount !== 0 && input.record.signCount !== 0 && parsed.signCount <= input.record.signCount) return null;
  let jwk: JsonWebKey;
  try {
    jwk = JSON.parse(input.record.publicKeyJwk) as JsonWebKey;
  } catch {
    return null;
  }
  const clientHash = await sha256Bytes(input.clientDataJSON);
  const signed = new Uint8Array(input.authenticatorData.length + clientHash.length);
  signed.set(input.authenticatorData);
  signed.set(clientHash, input.authenticatorData.length);
  try {
    if (input.record.alg === -7) {
      const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
      // WebAuthn ES256 signatures are ASN.1 DER; WebCrypto wants raw r||s.
      const raw = derToRaw(input.signature);
      if (!raw) return null;
      const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, raw as BufferSource, signed as BufferSource);
      return ok ? { signCount: parsed.signCount } : null;
    }
    if (input.record.alg === -257) {
      const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
      const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, input.signature as BufferSource, signed as BufferSource);
      return ok ? { signCount: parsed.signCount } : null;
    }
  } catch {
    return null;
  }
  return null;
}

function derToRaw(der: Uint8Array): Uint8Array | null {
  if (der.length < 8 || der[0] !== 0x30) return null;
  let pos = 2;
  if (der[1]! & 0x80) pos = 2 + (der[1]! & 0x7f);
  const readInt = (): Uint8Array | null => {
    if (der[pos] !== 0x02) return null;
    const len = der[pos + 1]!;
    const start = pos + 2;
    if (start + len > der.length) return null;
    let v = der.slice(start, start + len);
    pos = start + len;
    while (v.length > 32 && v[0] === 0) v = v.slice(1);
    if (v.length > 32) return null;
    const out = new Uint8Array(32);
    out.set(v, 32 - v.length);
    return out;
  };
  const r = readInt();
  const s = r ? readInt() : null;
  if (!r || !s || pos !== der.length) return null;
  const raw = new Uint8Array(64);
  raw.set(r);
  raw.set(s, 32);
  return raw;
}
