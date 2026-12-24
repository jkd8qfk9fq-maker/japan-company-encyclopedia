"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useLocalStore } from "@/hooks/use-local-store";
import { accountStore, planStore, type AccountState, type PlanKind, type StoredPlan } from "@/lib/storage/stores";
import { trackEvent } from "@/lib/analytics/runtime";

/**
 * The YUGENQ premium plan on this site (JCE-043). The plan is sold on the 企業タイプ診断 site; the code reaches
 * this site in one of two ways: the reader types it in, or the 診断 site left it in a cookie on the parent
 * domain after a successful check (`yugenq_plan`). What comes back from a check is kept in localStorage
 * through the storage layer (invariant 7). Nothing about the reader is sent.
 *
 * JCE-100: the check itself moved here. This site's own Worker now keeps the billing record (Stripe webhooks
 * write entitlements into D1) and answers at `/api/plan` on this origin, with the same shape and rule as the
 * borrowed check. During the move a code is asked in both places and either "paid" answer wins: a code the
 * new record does not hold yet is still answered by the 診断 site exactly as before, so no reader's plan
 * closes while the record fills in. The fallback goes away once the webhook is live and the held codes are
 * recorded here (SaaS Step 2).
 *
 * JCE-140: the answer now also says which plan a code is, and the two plans are judged separately. This
 * site's own record knows the subscription's product and answers "analysis" only for the ¥1,100 学習β
 * product; the borrowed check exists for the ¥390 plan, so a code only it confirms counts as "premium" and
 * never opens the analysis layer. Everything else about the union rule is unchanged: either "paid" answer
 * still counts as paid for the premium benefits and for ad suppression.
 */

export const OWN_PLAN_ENDPOINT = "/api/plan";
/** This site's account endpoint (JCE-173): who is signed in here, and what their subscriptions give them. */
export const ACCOUNT_ENDPOINT = "/api/account";
/** The borrowed check on the 企業タイプ診断 site — the migration fallback of JCE-100, asked second. */
export const PLAN_ENDPOINT = "https://shindan.kigyo-hyakka.com/api/plan";
export const CHECKOUT_ENDPOINT = "https://shindan.kigyo-hyakka.com/api/checkout";
export const PLAN_PAGE = "https://shindan.kigyo-hyakka.com/plan/";
/**
 * The free trial the plan's Checkout gives (P2-1, JCE-064). The Checkout is the 企業タイプ診断 site's; this number is
 * only what this site says about it, so it must follow that site's trial (its CTS-044). 0 = no trial.
 */
export const PLAN_TRIAL_DAYS = 7;
/**
 * JCE-075's open-features flag, defined in src/lib/premium-open.ts (a module without "use client") so Server
 * Components can read it for the labels beside the gates; re-exported here for the gate and the tools.
 */
export { PREMIUM_FEATURES_OPEN } from "@/lib/premium-open";
/**
 * JCE-078: the analysis layer (5観点の分析レポート) is a NEW paid layer, gated independently of
 * PREMIUM_FEATURES_OPEN. JCE-075 opened this site's existing features for good; this flag never
 * re-closes them.
 *
 * JCE-101 (SaaS Step 2): the layer is live. This flag is now the layer's on/off switch — while it
 * is true, the full analysis (distributions, trends, indicator links and the printable full
 * report) opens only for a reader whose purchase code the billing record (JCE-100: this site's
 * own entitlements, with the 診断 site's check as the migration fallback) says is paid, through
 * `analysisEntitled` below. The free part — each perspective's own values and the industry
 * median — stays open to every reader either way. Setting this flag back to false returns the
 * layer to its "in preparation" note without touching the entitlement record.
 */
export const ANALYSIS_FEATURES_OPEN = true;

/**
 * Whether this browser's stored plan opens the analysis layer (JCE-101): the layer must be live, the
 * stored plan must still be within its paid period, and — since JCE-140 — the plan must be the ¥1,100
 * 学習β plan itself. A ¥390 premium code is still a paid plan (it suppresses ads and opens the premium
 * features), but it no longer opens this layer. `usePlan` already clears a plan the moment it lapses,
 * so this is the same truth the gate renders by, kept pure for tests.
 */
export function analysisEntitled(plan: StoredPlan | null, now = Date.now()): boolean {
  return ANALYSIS_FEATURES_OPEN && plan !== null && plan.kind === "analysis" && plan.paidUntil > now;
}

/**
 * Whether this browser's stored plan removes ads (the rule of JCE-064, named in JCE-153): any real paid
 * plan counts — the ¥1,100 analysis plan and the ¥390 premium plan alike, the union rule of JCE-140 —
 * while it is still within its paid period. Unlike the analysis layer, the plan KIND does not matter
 * here: paying is what removes ads. PREMIUM_FEATURES_OPEN never enters into it — that flag opens the
 * gated features to everyone, it does not make a reader a payer, so a reader who has not paid keeps
 * seeing ads while the gates stand open. Kept pure, like `analysisEntitled`, so the rule the ad unit
 * renders and loads its script by is the rule the tests hold.
 */
export function adsSuppressed(plan: StoredPlan | null, now = Date.now()): boolean {
  return plan !== null && plan.paidUntil > now;
}
const COOKIE = "yugenq_plan";
const CODE_PATTERN = /^sub_[A-Za-z0-9]{8,64}$/;

/** A check's answer, with the plan kind settled (JCE-140): every active answer carries one. */
type PlanResponse = { active: false } | { active: true; code: string; paidUntil: number; checkAfter: number; plan: PlanKind };

/** An answer as it arrives on the wire: only this site's own check prints `plan`, and only since JCE-140. */
type RawPlanResponse = { active: false } | { active: true; code: string; paidUntil: number; checkAfter: number; plan?: string };

async function askPlan(endpoint: string, code: string): Promise<RawPlanResponse> {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ code }),
  });
  if (!response.ok) throw new Error(`plan check failed: ${response.status}`);
  return (await response.json()) as RawPlanResponse;
}

/**
 * Whether the code is paid for now (JCE-100), and which plan it is (JCE-140): this site's own record
 * first, the 診断 site's borrowed check second, and either "paid" answer wins. The kind comes from this
 * site's own record alone — its answer is trusted as printed, and anything it does not call "analysis"
 * (an older answer with no plan field, the ¥390 product, an unrecorded product) counts as "premium". A
 * code only the borrowed check confirms is the ¥390 plan it exists for, so it too counts as "premium":
 * the borrowed check can keep a premium plan open, never the analysis layer. An unreachable own endpoint
 * (not live yet, no record) simply leaves the answer to the borrowed check, whose failure still throws as
 * it always did — a failed check keeps the stored plan until it is no longer paid for.
 */
export async function checkPlan(code: string): Promise<PlanResponse> {
  let own: PlanResponse | null = null;
  try {
    const raw = await askPlan(OWN_PLAN_ENDPOINT, code);
    own = raw.active
      ? { active: true, code: raw.code, paidUntil: raw.paidUntil, checkAfter: raw.checkAfter, plan: raw.plan === "analysis" ? "analysis" : "premium" }
      : { active: false };
  } catch {
    own = null;
  }
  if (own?.active) return own;
  const rawLegacy = await askPlan(PLAN_ENDPOINT, code);
  const legacy: PlanResponse = rawLegacy.active
    ? { active: true, code: rawLegacy.code, paidUntil: rawLegacy.paidUntil, checkAfter: rawLegacy.checkAfter, plan: "premium" }
    : { active: false };
  return legacy.active ? legacy : (own ?? legacy);
}

/**
 * Starts Stripe Checkout for the plan from this site (JCE-043 / the 診断 site's CTS-024): the 診断 site's worker creates
 * the session and sends the buyer back to `returnTo` (this page) once the code is saved there — and, through the
 * parent-domain cookie, here. Card details never touch either site.
 */
export async function startCheckout(returnTo: string): Promise<void> {
  trackEvent("begin_checkout");
  const response = await fetch(CHECKOUT_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ returnTo }),
  });
  const body = (await response.json().catch(() => ({}))) as { url?: string };
  if (!response.ok || !body.url) throw new Error(`checkout failed: ${response.status}`);
  window.location.assign(body.url);
}

export function applyPlan(result: PlanResponse): StoredPlan | null {
  const plan: StoredPlan | null = result.active
    ? { code: result.code, paidUntil: result.paidUntil, checkAfter: result.checkAfter, kind: result.plan }
    : null;
  if (plan) planStore.set(plan);
  else planStore.clear();
  return plan;
}

/** The code the 診断 site left on the parent domain, if any and well-formed. */
export function codeFromCookie(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split(";").map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  const code = match ? decodeURIComponent(match.slice(COOKIE.length + 1)) : "";
  return CODE_PATTERN.test(code) ? code : null;
}

export const isValidCode = (code: string) => CODE_PATTERN.test(code.trim());

/**
 * Accounts (JCE-173): a reader may sign in with their e-mail address (a mailed one-time link, no
 * password). The mail also carries a six-digit code (JCE-177) typed into the screen at hand — the
 * only door into a home-screen app, whose storage no browser shares. The session is the Worker's httpOnly cookie; /api/account answers who is signed in and
 * what that account's subscriptions give them, in the same shape a code check answers, and the answer
 * is stored as the same StoredPlan — so every gate reads the account exactly as it reads a code. The
 * judgement does not move: only its material widens, from "a code this browser holds" to "also the
 * subscriptions tied to the signed-in address". Signing in is never required to read the free site.
 */

/** An account answer as it arrives on the wire: /api/plan's shape plus the signed-in address. */
type RawAccountResponse = { email?: unknown; active?: unknown; code?: unknown; paidUntil?: unknown; checkAfter?: unknown; plan?: unknown; registration?: { verifiedAt?: unknown } | null };

/** An account answer settled into what this browser stores (kept pure for tests). */
export function accountStateFromAnswer(raw: RawAccountResponse, now = Date.now()): AccountState {
  const plan: StoredPlan | null =
    raw.active === true && typeof raw.code === "string" && typeof raw.paidUntil === "number" && typeof raw.checkAfter === "number"
      ? { code: raw.code, paidUntil: raw.paidUntil, checkAfter: raw.checkAfter, kind: raw.plan === "analysis" ? "analysis" : "premium" }
      : null;
  const verifiedAt = raw.registration && typeof raw.registration.verifiedAt === "string" ? raw.registration.verifiedAt : null;
  return { email: typeof raw.email === "string" ? raw.email : null, plan, checkedAt: now, registeredAt: verifiedAt };
}

/**
 * The plan the gates judge by (kept pure for tests): a code this browser holds and an account it is
 * signed into are the same kind of fact, so an entitled one wins over an unentitled one — an
 * "analysis" answer from either side opens the analysis layer — and with neither entitled, the
 * code's stored plan keeps its old precedence (it is the one this browser has been rendering by).
 */
export function resolvePlan(stored: StoredPlan | null, account: AccountState | null): StoredPlan | null {
  if (analysisEntitled(stored)) return stored;
  if (account?.plan && analysisEntitled(account.plan)) return account.plan;
  return stored ?? account?.plan ?? null;
}

/** How long an account answer is trusted before this browser asks again, when nothing else prompts it. */
const ACCOUNT_REASK_MS = 5 * 60 * 1000;

/**
 * Whether this page session is still waiting for its first account answer. The report's door reads
 * it the way it reads the not-yet-checked code cookie (JCE-171): while an answer may still be
 * arriving, a signed-in subscriber must not be sent to /premium by mistake. True on the server and
 * until the first ask settles, in flight or failed alike.
 */
let accountPending = true;
const pendingListeners = new Set<() => void>();
function setAccountPending(next: boolean) {
  if (accountPending === next) return;
  accountPending = next;
  pendingListeners.forEach((listener) => listener());
}

export function useAccountPending(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      pendingListeners.add(onChange);
      return () => {
        pendingListeners.delete(onChange);
      };
    },
    () => accountPending,
    () => true,
  );
}

let accountRequest: Promise<void> | null = null;

/** Asks /api/account once at a time and stores the answer; a failed ask changes nothing this browser holds. */
export function refreshAccount(): Promise<void> {
  if (accountRequest) return accountRequest;
  accountRequest = (async () => {
    try {
      const response = await fetch(ACCOUNT_ENDPOINT, { headers: { accept: "application/json" } });
      if (!response.ok) throw new Error(`account check failed: ${response.status}`);
      accountStore.set(accountStateFromAnswer((await response.json()) as RawAccountResponse));
      void bindStoredCode();
    } catch {
      // The same rule as a failed code check: what this browser already holds stands.
    } finally {
      accountRequest = null;
      setAccountPending(false);
    }
  })();
  return accountRequest;
}

async function postAccount(path: string, body: unknown): Promise<RawAccountResponse> {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const parsed = (await response.json().catch(() => ({}))) as RawAccountResponse;
  if (!response.ok) {
    const error = new Error(`account request failed: ${response.status}`) as Error & { status?: number };
    error.status = response.status;
    throw error;
  }
  return parsed;
}

/**
 * Sends the sign-in link to an address (JCE-300): the request carries the reader's consent to the
 * terms and privacy policy and which door it came through, and the Worker records both on the
 * account row. The Worker answers the same whether or not the address has an account.
 */
export async function requestLoginLink(email: string, source = "account"): Promise<void> {
  await postAccount(`${ACCOUNT_ENDPOINT}/login`, { email, consent: true, source });
}

/** Deletes the free registration and everything tied to it (JCE-300); the billing record stays. */
export async function deleteAccount(): Promise<void> {
  try {
    await postAccount(`${ACCOUNT_ENDPOINT}/delete`, {});
  } finally {
    accountStore.set({ email: null, plan: null, checkedAt: Date.now(), registeredAt: null });
  }
}

/** Opens a mailed sign-in link: the Worker sets the session cookie and answers the account's state. */
export async function verifyLoginToken(token: string): Promise<AccountState> {
  const state = accountStateFromAnswer(await postAccount(`${ACCOUNT_ENDPOINT}/verify`, { token }));
  accountStore.set(state);
  setAccountPending(false);
  return state;
}

/**
 * Enters the login code mailed with the link (JCE-177), in this very screen: a link can only sign in
 * the browser that opens it, and a home-screen app shares no storage with any browser, so the code
 * is the door that works there — the Worker sets the session on this context and answers as verify
 * does.
 */
export async function verifyLoginCode(email: string, code: string): Promise<AccountState> {
  const state = accountStateFromAnswer(await postAccount(`${ACCOUNT_ENDPOINT}/verify-code`, { email, code }));
  accountStore.set(state);
  setAccountPending(false);
  return state;
}


/** Passkeys: Face ID / fingerprint sign-in on a device the signed-in reader registered. */
export type PasskeyInfo = { id: string; label: string; createdAt: string; lastUsedAt: string | null };
export const passkeySupported = (): boolean =>
  typeof window !== "undefined" && "PublicKeyCredential" in window && !!navigator.credentials;

const b64urlToBytes = (value: string): Uint8Array => {
  const bin = atob(value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "="));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const bytesToB64url = (buffer: ArrayBuffer): string => {
  let bin = "";
  for (const b of new Uint8Array(buffer)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

export async function listPasskeys(): Promise<PasskeyInfo[]> {
  const response = await fetch(`${ACCOUNT_ENDPOINT}/passkeys`, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`passkeys: ${response.status}`);
  return ((await response.json()) as { passkeys: PasskeyInfo[] }).passkeys;
}

export async function registerPasskey(label: string): Promise<void> {
  const options = (await postAccount(`${ACCOUNT_ENDPOINT}/passkeys/register/options`, {})) as unknown as {
    challenge: string; rp: { id: string; name: string };
    user: { id: string; name: string; displayName: string };
    pubKeyCredParams: { type: "public-key"; alg: number }[];
    authenticatorSelection: AuthenticatorSelectionCriteria; attestation: AttestationConveyancePreference;
    excludeCredentials: { type: "public-key"; id: string }[]; timeout: number;
  };
  const credential = (await navigator.credentials.create({
    publicKey: {
      ...options,
      challenge: b64urlToBytes(options.challenge) as BufferSource,
      user: { ...options.user, id: b64urlToBytes(options.user.id) as BufferSource },
      excludeCredentials: options.excludeCredentials.map((c) => ({ ...c, id: b64urlToBytes(c.id) as BufferSource })),
    },
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error("passkey cancelled");
  const response = credential.response as AuthenticatorAttestationResponse;
  await postAccount(`${ACCOUNT_ENDPOINT}/passkeys/register/verify`, {
    challenge: options.challenge,
    label,
    transports: response.getTransports?.() ?? [],
    attestationObject: bytesToB64url(response.attestationObject),
    clientDataJSON: bytesToB64url(response.clientDataJSON),
  });
}

export async function deletePasskey(id: string): Promise<void> {
  await postAccount(`${ACCOUNT_ENDPOINT}/passkeys/delete`, { id });
}

/** Signs in with this device's passkey; the Worker sets the same session cookie as the mail doors. */
export async function loginWithPasskey(): Promise<AccountState> {
  const options = (await postAccount(`${ACCOUNT_ENDPOINT}/passkeys/auth/options`, {})) as unknown as {
    challenge: string; rpId: string; userVerification: UserVerificationRequirement; timeout: number;
  };
  const credential = (await navigator.credentials.get({
    publicKey: { challenge: b64urlToBytes(options.challenge) as BufferSource, rpId: options.rpId, userVerification: options.userVerification, timeout: options.timeout },
  })) as PublicKeyCredential | null;
  if (!credential) throw new Error("passkey cancelled");
  const response = credential.response as AuthenticatorAssertionResponse;
  const state = accountStateFromAnswer(await postAccount(`${ACCOUNT_ENDPOINT}/passkeys/auth/verify`, {
    id: credential.id,
    challenge: options.challenge,
    authenticatorData: bytesToB64url(response.authenticatorData),
    clientDataJSON: bytesToB64url(response.clientDataJSON),
    signature: bytesToB64url(response.signature),
  }));
  accountStore.set(state);
  setAccountPending(false);
  return state;
}

/** Binds a purchase code to the signed-in account (JCE-173 stage 2), and stores the fresh answer. */
export async function bindCodeToAccount(code: string): Promise<AccountState> {
  const state = accountStateFromAnswer(await postAccount(`${ACCOUNT_ENDPOINT}/bind`, { code }));
  accountStore.set(state);
  return state;
}

/** Signs this browser out: the Worker ends the session, and the stored answer forgets the account. */
export async function logoutAccount(): Promise<void> {
  try {
    await postAccount(`${ACCOUNT_ENDPOINT}/logout`, {});
  } finally {
    accountStore.set({ email: null, plan: null, checkedAt: Date.now() });
  }
}

/** A code typed into a gate while signed in is bound to the account (stage 2), best-effort and silent. */
export function bindEnteredCode(code: string): void {
  if (!accountStore.get()?.email) return;
  void bindCodeToAccount(code).catch(() => {
    // The code itself already opened this browser; the binding can be retried from the account page.
  });
}

let bindAttempted = false;

/**
 * Stage 2's quiet half: a code this browser already holds belongs to the reader who holds it, so once
 * they sign in, the code is bound to their account without being typed again. Best-effort, once per
 * page session — the code keeps working in this browser whether or not the binding lands.
 */
async function bindStoredCode(): Promise<void> {
  if (bindAttempted) return;
  const account = accountStore.get();
  const plan = planStore.get();
  if (!account?.email || !plan?.code) return;
  bindAttempted = true;
  try {
    await bindCodeToAccount(plan.code);
  } catch {
    bindAttempted = false;
  }
}

/** The account this browser is signed into, as last answered; null before the first answer. */
export function useAccount(): AccountState | null {
  return useLocalStore(accountStore);
}

/**
 * The plan this browser holds; null on the server and before hydration, so the static page is always the free
 * page. The clock is read only inside the effect (render stays pure): there an expired plan is cleared, a due
 * plan is re-checked once, and a cookie from the 診断 site is tried when nothing is stored yet. A failed check
 * keeps the plan until it is no longer paid for.
 *
 * JCE-173: the signed-in account's answer rides alongside the code's (`resolvePlan`), refreshed when
 * this browser has never asked, when the last answer has had time to change, or when a stored account
 * plan is due its re-check.
 */
export function usePlan(): StoredPlan | null {
  const stored = useLocalStore(planStore);
  const account = useLocalStore(accountStore);

  useEffect(() => {
    const now = Date.now();
    if (stored && now >= stored.paidUntil) {
      planStore.clear();
      return;
    }
    const code = stored?.code ?? codeFromCookie();
    if (!code || (stored && now < stored.checkAfter)) return;
    let cancelled = false;
    checkPlan(code).then(
      (result) => {
        if (!cancelled) applyPlan(result);
      },
      () => {
        if (!cancelled && stored && Date.now() >= stored.paidUntil) planStore.clear();
      },
    );
    return () => {
      cancelled = true;
    };
  }, [stored]);

  useEffect(() => {
    const now = Date.now();
    if (!account || now - account.checkedAt > ACCOUNT_REASK_MS || (account.plan && now >= account.plan.checkAfter)) {
      void refreshAccount();
    }
  }, [account]);

  return resolvePlan(stored, account);
}

/**
 * Whether this account has completed the free registration (the 無料登録 gate): a signed-in address is the
 * whole condition. Kept pure for tests, like `analysisEntitled`.
 */
export function registrationEntitled(account: AccountState | null): boolean {
  return !!account?.email;
}

/** The registration gate's judge: false on the server and before the first account answer, so the static page is the gated one. */
export function useRegistration(): boolean {
  const account = useLocalStore(accountStore);

  useEffect(() => {
    const now = Date.now();
    if (!account || now - account.checkedAt > ACCOUNT_REASK_MS || (account.plan && now >= account.plan.checkAfter)) {
      void refreshAccount();
    }
  }, [account]);

  return registrationEntitled(account);
}
