import { planOfEntitlement } from "../billing/api";
import type { BillingStore } from "../billing/store";
import { mailOn, sendMail, type MailEnv, type Mailer } from "../mail/api";
import type { RateLimit } from "../push/api";
import { randomKey, sha256 } from "../sync/api";
import { CONSENT_PURPOSES, loginCodeHash, PROFILE_SEGMENTS, type AccountProfile, type AccountStore, type CollectionRecord, type ConsentPurpose, type DiagnosisRecord, type LearningRecord, type ProfileSegment } from "./store";
import { b64urlDecode, b64urlEncode, PASSKEY_CHALLENGE_TTL_MS, PASSKEY_LIMIT, randomChallenge, relyingParty, verifyAssertion, verifyRegistration } from "./webauthn";

/**
 * Accounts (JCE-173): signing in by e-mail — a mailed one-time link, no password — so the entitlement
 * judgement can key on the reader's own subscription state instead of only on a purchase code one
 * browser happens to hold. The judgement itself does not move: an account's plan is answered by the
 * same `planOfEntitlement` over the same billing record (JCE-100), from the subscriptions the record
 * ties to the account's address (the e-mail Stripe's events print, JCE-173) plus any code the
 * signed-in reader bound to the account (stage 2). The client stores the answer as the same
 * StoredPlan a code check produces, so `analysisEntitled` and the gates read it unchanged.
 *
 * Signing in is never required to read the free site; it is asked for only where a paid feature is.
 * Mail goes through the notification mailer of JCE-069 (the Resend path already configured for this
 * Worker) — no new sending service.
 *
 * JCE-174 adds the followed companies to what an account holds: a reader signed in with an active
 * plan (either kind — the list is their own, not the paid content layer) keeps one list on the
 * account, so the マイ企業図鑑 meets them on every device. The browser's local list stays the working
 * copy; the account's list is the meeting point it reconciles with.
 *
 * JCE-175 adds the discovery collection record the same way: the companies met, the days explored,
 * the daily quiz's answers and the explore count — the raw records the streak and the achievements
 * are computed from. The achievements themselves are never stored, here or in the browser; carrying
 * the records carries them.
 *
 * JCE-276 adds the learning progress the same way: the micro-lesson record (answers, finished
 * lessons, the review queue's schedule, the concept layer's facts, the sector tracks' days), so
 * /learn continues on another device. The judgement is JCE-174's unchanged — signed in, and an
 * active plan of either kind — because the record is the reader's own; what the plan opens does
 * not move.
 *
 * JCE-177: the mail now also carries a six-digit code. A link can only sign in the browser that opens
 * it, and a home-screen app's storage is separate from every browser's — on iOS no outside link can
 * be routed into the app at all — so a reader who reads from the home screen could never sign in.
 * The code is typed into the very screen they want to sign in on, and the session is set on that
 * request's context instead. Code and link are one grant (one row, one use, the same half hour);
 * five wrong tries kill the code and leave the link working.
 *
 * JCE-300 is the free registration's receiving side: a login request now carries the reader's
 * consent to the terms and privacy policy (required — no consent, no mail) and which door it came
 * through, and both are recorded on the account row (first door, first consent). Registration
 * completes when a mailed link or code is first proven (verified_at), not when the mail is
 * requested; every sign-in stamps last_login_at. Which features will ask for this free
 * registration is not decided here — no gate moves in this change.
 */

export type AccountEnv = MailEnv & {
  ACCOUNT_LIMIT?: RateLimit;
};

/** A login link lives half an hour: long enough for a slow mailbox, short enough to be worthless later. */
export const LOGIN_TOKEN_TTL_MS = 30 * 60 * 1000;
/** A session lives a month, like the plan's own re-check rhythm; signing out ends it at once. */
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const SESSION_COOKIE = "yugenq_session";
/** The borrowed check of JCE-100, asked server-side for a bound code this site's record does not hold. */
const BORROWED_PLAN_ENDPOINT = "https://shindan.kigyo-hyakka.com/api/plan";

const MAX_BODY_BYTES = 64 * 1024;
const EMAIL = /^[^\s@"<>,;]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;
const KEY = /^[A-Za-z0-9_-]{43}$/;
/** A login code as typed (JCE-177): six digits, leading zeros kept — it is transcribed, not remembered. */
const LOGIN_CODE = /^\d{6}$/;

/**
 * Draws a six-digit login code (JCE-177). Bytes at or above 250 are rejected so every digit is
 * equally likely (250 is the largest multiple of ten a byte can hold); the string keeps leading
 * zeros, because "012345" is a different code from "12345" to the reader typing it.
 */
function loginCode(): string {
  let code = "";
  while (code.length < 6) {
    const byte = crypto.getRandomValues(new Uint8Array(1))[0]!;
    if (byte < 250) code += String(byte % 10);
  }
  return code;
}
/** The terms/privacy version consent is recorded under (JCE-300); bump when either text changes materially. */
export const CONSENT_VERSION = "2026-12-18";
/** The doors a registration request may name (JCE-300); anything else records as the account page. */
const REGISTRATION_SOURCES = new Set(["account", "premium", "report", "learn", "diagnosis", "gate", "other"]);
const SUBSCRIPTION_ID = /^sub_[A-Za-z0-9]{8,64}$/;
/** The same id shape the browser's store accepts back (JCE-174): a stale or hostile value never becomes a route. */
const COMPANY_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Far above any real reading list; a longer write is not a list, it is an error. */
const FAVORITES_LIMIT = 500;
/** The collection record's bounds (JCE-175): every company there is to meet, a year and a bit of days. */
const DISCOVERED_LIMIT = 10000;
const ACTIVITY_LIMIT = 400;
const QUIZ_LIMIT = 1000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** A record is bigger than a code or a list — thousands of ids — so its writes get a larger body cap. */
const COLLECTION_BODY_BYTES = 512 * 1024;
/** The learning record's bounds (JCE-276): every question there is to answer, and then some. */
const LEARNING_ANSWERS_LIMIT = 20000;
const LEARNING_LESSONS_LIMIT = 1000;
const LEARNING_CONCEPTS_LIMIT = 100;
const LEARNING_TRACKS_LIMIT = 100;
const LEARNING_COUNT_LIMIT = 1_000_000;
/** Answers carry an option id each, so the record is the largest of the three; its cap follows. */
const LEARNING_BODY_BYTES = 1024 * 1024;

/** An id list as it may be stored: well-formed ids only, no duplicates, the sender's order kept. */
function settleIdList(value: unknown, limit: number): string[] | null {
  if (!Array.isArray(value) || value.length > limit) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string" || !COMPANY_ID.test(item) || seen.has(item)) return null;
    seen.add(item);
    out.push(item);
  }
  return out;
}

/**
 * A followed-companies list as it may be stored (JCE-174): anything malformed is refused whole —
 * the browser only ever sends what its own store parsed, so a malformed write is not a reader's list.
 */
function settleFavorites(value: unknown): string[] | null {
  return settleIdList(value, FAVORITES_LIMIT);
}

/**
 * A collection record as it may be stored (JCE-175): the same shapes the browser's own stores parse
 * (src/lib/storage/stores.ts), held to the same bounds. Anything malformed refuses the write whole —
 * the browser only ever sends what its stores parsed, so a malformed write is not a reader's record.
 */
function settleCollection(value: unknown): CollectionRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Partial<CollectionRecord>;
  const discovered = settleIdList(v.discovered, DISCOVERED_LIMIT);
  if (!discovered) return null;
  if (!Array.isArray(v.activityDays) || v.activityDays.length > ACTIVITY_LIMIT) return null;
  const seenDays = new Set<string>();
  for (const day of v.activityDays) {
    if (typeof day !== "string" || !DAY.test(day) || seenDays.has(day)) return null;
    seenDays.add(day);
  }
  if (!v.quizAnswers || typeof v.quizAnswers !== "object" || Array.isArray(v.quizAnswers)) return null;
  const quizAnswers: CollectionRecord["quizAnswers"] = {};
  for (const [day, a] of Object.entries(v.quizAnswers)) {
    const x = a as Partial<CollectionRecord["quizAnswers"][string]>;
    if (!DAY.test(day) || typeof x?.id !== "string" || x.id.length > 200 || typeof x.choice !== "string" || x.choice.length > 200 || typeof x.correct !== "boolean") return null;
    quizAnswers[day] = { id: x.id, choice: x.choice, correct: x.correct };
  }
  if (Object.keys(quizAnswers).length > QUIZ_LIMIT) return null;
  if (typeof v.exploreSteps !== "number" || !Number.isInteger(v.exploreSteps) || v.exploreSteps < 0 || v.exploreSteps > 1_000_000_000) return null;
  return { discovered, activityDays: [...v.activityDays], quizAnswers, exploreSteps: v.exploreSteps };
}

const isRecordOf = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

const settleCount = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= LEARNING_COUNT_LIMIT ? value : null;

/** A capped id/day list inside a concept state, held to the browser store's own caps (JCE-192). */
function settleCappedList(value: unknown, limit: number, pattern: RegExp): string[] | null {
  if (!Array.isArray(value) || value.length > limit) return null;
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string" || !pattern.test(item) || seen.has(item)) return null;
    seen.add(item);
  }
  return [...value] as string[];
}

/**
 * A learning record as it may be stored (JCE-276): the same shapes the browser's microProgressStore
 * parses (src/lib/storage/stores.ts), held to the same bounds — kebab-case ids, JST days, the
 * concept lists' caps. Anything malformed refuses the write whole: the browser only ever sends
 * what its store parsed, so a malformed write is not a reader's progress. The answer's `choice`
 * is an option id (an ordering answer joins option ids with commas); it is length-capped and
 * never free text the reader typed, because no question here takes typed input.
 */
function settleLearning(value: unknown): LearningRecord | null {
  if (!isRecordOf(value)) return null;
  const v = value as Partial<LearningRecord>;

  if (!isRecordOf(v.answers) || Object.keys(v.answers).length > LEARNING_ANSWERS_LIMIT) return null;
  const answers: LearningRecord["answers"] = {};
  for (const [id, a] of Object.entries(v.answers)) {
    const x = a as Partial<LearningRecord["answers"][string]>;
    if (!COMPANY_ID.test(id) || typeof x?.choice !== "string" || x.choice.length === 0 || x.choice.length > 500 || typeof x.correct !== "boolean" || typeof x.day !== "string" || !DAY.test(x.day)) return null;
    answers[id] = { choice: x.choice, correct: x.correct, day: x.day };
  }

  if (!isRecordOf(v.lessons) || Object.keys(v.lessons).length > LEARNING_LESSONS_LIMIT) return null;
  const lessons: LearningRecord["lessons"] = {};
  for (const [id, day] of Object.entries(v.lessons)) {
    if (!COMPANY_ID.test(id) || typeof day !== "string" || !DAY.test(day)) return null;
    lessons[id] = day;
  }

  if (!isRecordOf(v.review) || Object.keys(v.review).length > LEARNING_ANSWERS_LIMIT) return null;
  const review: LearningRecord["review"] = {};
  for (const [id, s] of Object.entries(v.review)) {
    const x = s as Partial<LearningRecord["review"][string]>;
    const stage = settleCount(x?.stage);
    if (!COMPANY_ID.test(id) || stage === null || stage > 99 || typeof x?.due !== "string" || !DAY.test(x.due) || (x.sub !== undefined && x.sub !== true)) return null;
    review[id] = { stage, due: x.due, ...(x.sub === true ? { sub: true } : {}) };
  }

  if (!isRecordOf(v.concepts) || Object.keys(v.concepts).length > LEARNING_CONCEPTS_LIMIT) return null;
  const concepts: LearningRecord["concepts"] = {};
  for (const [id, s] of Object.entries(v.concepts)) {
    const x = s as Partial<LearningRecord["concepts"][string]>;
    const companies = settleCappedList(x?.companies, 16, COMPANY_ID);
    const authored = settleCappedList(x?.authored, 24, COMPANY_ID);
    const days = settleCappedList(x?.days, 12, DAY);
    const totalCorrect = settleCount(x?.totalCorrect);
    const totalWrong = settleCount(x?.totalWrong);
    const streak = settleCount(x?.streak);
    const bestStage = settleCount(x?.bestStage);
    if (
      !COMPANY_ID.test(id) || !companies || !authored || !days ||
      totalCorrect === null || totalWrong === null || streak === null || bestStage === null || bestStage > 99 ||
      typeof x?.mastered !== "boolean" ||
      (x.masteredAt !== undefined && (typeof x.masteredAt !== "string" || !DAY.test(x.masteredAt)))
    ) return null;
    concepts[id] = {
      companies, authored, days, totalCorrect, totalWrong, streak, bestStage,
      mastered: x.mastered,
      ...(x.masteredAt ? { masteredAt: x.masteredAt } : {}),
    };
  }

  if (!isRecordOf(v.tracks) || Object.keys(v.tracks).length > LEARNING_TRACKS_LIMIT) return null;
  const tracks: LearningRecord["tracks"] = {};
  for (const [id, s] of Object.entries(v.tracks)) {
    const x = s as Partial<LearningRecord["tracks"][string]>;
    if (!COMPANY_ID.test(id) || typeof x?.started !== "string" || !DAY.test(x.started) || (x.completed !== undefined && (typeof x.completed !== "string" || !DAY.test(x.completed)))) return null;
    tracks[id] = { started: x.started, ...(x.completed ? { completed: x.completed } : {}) };
  }

  return { answers, lessons, review, concepts, tracks };
}

/** The profile's free-text bounds: a university or faculty name fits, an essay does not. */
const PROFILE_TEXT_LIMIT = 100;
const PROFILE_TARGET_INDUSTRIES_LIMIT = 20;
const GRADUATION_YEAR_MIN = 1950;
const GRADUATION_YEAR_MAX = 2100;
const PROFILE_TEXT_FIELDS = ["university", "faculty", "grade", "industry", "jobType", "ageBand"] as const;
const PROFILE_FIELDS = new Set<string>(["segment", "graduationYear", "targetIndustries", ...PROFILE_TEXT_FIELDS]);

/** An optional text field: absent, null or blank is null; anything else must be a string within bounds. */
function settleProfileText(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (trimmed.length > PROFILE_TEXT_LIMIT) return undefined;
  return trimmed === "" ? null : trimmed;
}

/**
 * A profile as it may be stored: every field optional, every field held to an allowlist — the
 * segment to its three values, text to a length, the graduation year to a range, the target
 * industries to a bounded list of short strings. An unknown field or a malformed value refuses the
 * write whole, so nothing this code does not know of is ever kept about a reader.
 */
function settleProfile(value: unknown, now: string): AccountProfile | null {
  if (!isRecordOf(value)) return null;
  if (Object.keys(value).some((k) => !PROFILE_FIELDS.has(k))) return null;
  const segment = value.segment ?? null;
  if (segment !== null && !(PROFILE_SEGMENTS as readonly unknown[]).includes(segment)) return null;
  const graduationYear = value.graduationYear ?? null;
  if (graduationYear !== null && (typeof graduationYear !== "number" || !Number.isInteger(graduationYear) || graduationYear < GRADUATION_YEAR_MIN || graduationYear > GRADUATION_YEAR_MAX)) return null;
  const rawTargets = value.targetIndustries ?? [];
  if (!Array.isArray(rawTargets) || rawTargets.length > PROFILE_TARGET_INDUSTRIES_LIMIT) return null;
  const targetIndustries: string[] = [];
  for (const item of rawTargets) {
    const text = settleProfileText(item);
    if (typeof text !== "string") return null;
    if (!targetIndustries.includes(text)) targetIndustries.push(text);
  }
  const text: Partial<Record<(typeof PROFILE_TEXT_FIELDS)[number], string | null>> = {};
  for (const field of PROFILE_TEXT_FIELDS) {
    const settled = settleProfileText(value[field]);
    if (settled === undefined) return null;
    text[field] = settled;
  }
  return {
    segment: segment as ProfileSegment | null,
    university: text.university ?? null,
    faculty: text.faculty ?? null,
    grade: text.grade ?? null,
    graduationYear: graduationYear as number | null,
    targetIndustries,
    industry: text.industry ?? null,
    jobType: text.jobType ?? null,
    ageBand: text.ageBand ?? null,
    consentAt: now,
    updatedAt: now,
  };
}

const DIAGNOSIS_PARAM = /^[ab]=[0-9A-Za-z]{2,160}$/;
const shortText = (v: unknown, limit: number): string | null | undefined =>
  v === null || v === undefined ? null : typeof v === "string" && v.trim().length > 0 && v.trim().length <= limit ? v.trim() : undefined;
/** A diagnosis record as it may be stored: answer codes and derived labels only, bounded. */
function settleDiagnosis(value: unknown, now: string): DiagnosisRecord | null {
  if (!isRecordOf(value)) return null;
  if (!Array.isArray(value.results) || value.results.length > 20) return null;
  const results: DiagnosisRecord["results"] = [];
  const seen = new Set<string>();
  for (const item of value.results) {
    if (!isRecordOf(item) || typeof item.param !== "string" || !DIAGNOSIS_PARAM.test(item.param)) return null;
    if (typeof item.savedAt !== "number" || !Number.isFinite(item.savedAt) || item.savedAt < 0) return null;
    if (!seen.has(item.param)) { seen.add(item.param); results.push({ param: item.param, savedAt: Math.floor(item.savedAt) }); }
  }
  const lastParam = value.lastParam ?? null;
  if (lastParam !== null && (typeof lastParam !== "string" || !DIAGNOSIS_PARAM.test(lastParam))) return null;
  const typeCode = shortText(value.typeCode, 16);
  const typeName = shortText(value.typeName, 80);
  if (typeCode === undefined || typeName === undefined) return null;
  let axes: number[] | null = null;
  if (value.axes !== null && value.axes !== undefined) {
    if (!Array.isArray(value.axes) || value.axes.length !== 4) return null;
    if (!value.axes.every((x) => typeof x === "number" && Number.isFinite(x) && x >= -1 && x <= 1)) return null;
    axes = [...value.axes] as number[];
  }
  if (!Array.isArray(value.topIndustries) || value.topIndustries.length > 10) return null;
  const topIndustries: DiagnosisRecord["topIndustries"] = [];
  for (const item of value.topIndustries) {
    if (!isRecordOf(item)) return null;
    const id = shortText(item.id, 80), name = shortText(item.name, 80), category = shortText(item.category, 80);
    if (!id || !name || category === undefined || (category !== null && category !== "" && !COMPANY_ID.test(category))) return null;
    topIndustries.push({ id, name, category: category ?? "" });
  }
  return { results, lastParam, typeCode, typeName, axes, topIndustries, updatedAt: now };
}

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });

export const normalizeEmail = (value: string) => value.trim().toLowerCase();

const SHINDAN_ORIGIN = "https://shindan.kigyo-hyakka.com";
/**
 * The session cookie is scoped to .kigyo-hyakka.com on the real hosts (2026-12-28) so the
 * 企業タイプ診断 subdomain can ask this API, with credentials, whether the reader is signed
 * in and save a consented result to the account. Local/dev hosts keep a host-only cookie.
 */
const cookieDomain = (hostname: string) =>
  hostname === "kigyo-hyakka.com" || hostname.endsWith(".kigyo-hyakka.com") ? "; Domain=.kigyo-hyakka.com" : "";
const sessionCookie = (value: string, maxAgeSeconds: number, hostname = "") =>
  `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}${cookieDomain(hostname)}`;
const corsHeaders = (request: Request): Record<string, string> =>
  request.headers.get("origin") === SHINDAN_ORIGIN
    ? { "access-control-allow-origin": SHINDAN_ORIGIN, "access-control-allow-credentials": "true", vary: "Origin" }
    : {};

function sessionTokenOf(request: Request): string | null {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() !== SESSION_COOKIE) continue;
    const value = part.slice(eq + 1).trim();
    return KEY.test(value) ? value : null;
  }
  return null;
}

type PlanAnswer =
  | { active: false }
  | { active: true; code: string; paidUntil: number; checkAfter: number; plan: "analysis" | "premium" };

/** The better of two answers: an analysis plan beats a premium one; between equals, the longer period wins. */
function better(a: PlanAnswer, b: PlanAnswer): PlanAnswer {
  if (!a.active) return b;
  if (!b.active) return a;
  if (a.plan !== b.plan) return a.plan === "analysis" ? a : b;
  return a.paidUntil >= b.paidUntil ? a : b;
}

/**
 * What the account's subscriptions say, in /api/plan's shape (JCE-173): every entitlement the billing
 * record ties to this address, plus every bound code, judged by the record; a bound code the record
 * does not hold yet is asked of the borrowed check, exactly as the client's union rule does (JCE-100) —
 * it can confirm the ¥390 premium plan, never the analysis layer.
 */
export async function accountPlan(billing: BillingStore, accounts: AccountStore, email: string, nowMs: number): Promise<PlanAnswer> {
  const bound = await accounts.codesForEmail(email);
  const codes = new Set<string>(bound);
  for (const ent of await billing.listByEmail(email)) codes.add(ent.code);
  let best: PlanAnswer = { active: false };
  for (const code of codes) {
    const ent = await billing.get(code);
    if (ent) best = better(best, planOfEntitlement(ent, nowMs));
  }
  if (!best.active) {
    for (const code of bound) {
      if (await billing.get(code)) continue; // the record already answered for this code
      try {
        const response = await fetch(BORROWED_PLAN_ENDPOINT, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ code }),
        });
        if (!response.ok) continue;
        const raw = (await response.json()) as { active?: boolean; paidUntil?: number; checkAfter?: number };
        if (raw.active && typeof raw.paidUntil === "number" && raw.paidUntil > nowMs) {
          best = better(best, {
            active: true,
            code,
            paidUntil: raw.paidUntil,
            checkAfter: typeof raw.checkAfter === "number" ? raw.checkAfter : raw.paidUntil,
            plan: "premium",
          });
        }
      } catch {
        // An unreachable borrowed check answers nothing; the record's answer stands.
      }
    }
  }
  return best;
}

const answerBody = (email: string | null, plan: PlanAnswer) => ({ email, ...plan });

export async function signedInEmail(request: Request, accounts: AccountStore, nowMs: number): Promise<string | null> {
  const token = sessionTokenOf(request);
  return token ? accounts.sessionEmail(await sha256(token), nowMs) : null;
}

export async function handleAccount(
  request: Request,
  env: AccountEnv,
  accounts: AccountStore | null,
  billing: BillingStore | null,
  now = new Date(),
  send: Mailer = sendMail,
): Promise<Response> {
  const url = new URL(request.url);
  const nowMs = now.getTime();
  const iso = now.toISOString();
  if (!accounts || !billing) return json({ error: "not-configured" }, 503);

  if (request.method === "GET" && url.pathname === "/api/account") {
    const email = await signedInEmail(request, accounts, nowMs);
    if (!email) return json(answerBody(null, { active: false }));
    const registration = await accounts.registrationForEmail(email);
    return json({ ...answerBody(email, await accountPlan(billing, accounts, email, nowMs)), registration });
  }
  // The account's followed companies (JCE-174): the meeting point entitled browsers reconcile with.
  // Both the reading and the writing judge the same way — signed in, and the account's own
  // subscriptions active (either plan kind: the list is the reader's own, not the paid content layer).
  if (request.method === "GET" && url.pathname === "/api/account/favorites") {
    const email = await signedInEmail(request, accounts, nowMs);
    if (!email) return json({ error: "session" }, 401);
    const plan = await accountPlan(billing, accounts, email, nowMs);
    if (!plan.active) return json({ error: "plan" }, 403);
    return json({ favorites: await accounts.favoritesForEmail(email) });
  }
  // The account's collection record (JCE-175): the same judgement as the favorites — signed in, and
  // the account's own subscriptions active (either plan kind: the record is the reader's own).
  if (request.method === "GET" && url.pathname === "/api/account/collection") {
    const email = await signedInEmail(request, accounts, nowMs);
    if (!email) return json({ error: "session" }, 401);
    const plan = await accountPlan(billing, accounts, email, nowMs);
    if (!plan.active) return json({ error: "plan" }, 403);
    return json({ collection: await accounts.collectionForEmail(email) });
  }
  // The account's learning progress (JCE-276): the same judgement as the favorites and the
  // collection — signed in, and the account's own subscriptions active (either plan kind: the
  // progress is the reader's own record, not the paid content layer).
  if (request.method === "GET" && url.pathname === "/api/account/learning") {
    const email = await signedInEmail(request, accounts, nowMs);
    if (!email) return json({ error: "session" }, 401);
    const plan = await accountPlan(billing, accounts, email, nowMs);
    if (!plan.active) return json({ error: "plan" }, 403);
    return json({ learning: await accounts.learningForEmail(email) });
  }
  // The reader's own profile: signed in is enough — it is what they chose to say, not a paid layer.
  if (request.method === "GET" && url.pathname === "/api/account/profile") {
    const email = await signedInEmail(request, accounts, nowMs);
    if (!email) return json({ error: "session" }, 401);
    return json({ profile: await accounts.profileForEmail(email) });
  }
  // The purpose-separated consents (JCE-313): what this reader has agreed to, purpose by purpose.
  if (request.method === "GET" && url.pathname === "/api/account/consents") {
    const email = await signedInEmail(request, accounts, nowMs);
    if (!email) return json({ error: "session" }, 401);
    return json({ consents: await accounts.consentsForEmail(email), version: CONSENT_VERSION });
  }
  if (request.method === "GET" && url.pathname === "/api/account/passkeys") {
    const email = await signedInEmail(request, accounts, nowMs);
    if (!email) return json({ error: "session" }, 401);
    const passkeys = await accounts.passkeysForEmail(email);
    return json({ passkeys: passkeys.map((r) => ({ id: r.credentialId, label: r.label, createdAt: r.createdAt, lastUsedAt: r.lastUsedAt })) });
  }
  if (url.pathname === "/api/account/diagnosis" && request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: { ...corsHeaders(request), "access-control-allow-methods": "GET, PUT, POST", "access-control-allow-headers": "content-type", "access-control-max-age": "86400" } });
  }
  if (request.method === "GET" && url.pathname === "/api/account/diagnosis") {
    const email = await signedInEmail(request, accounts, nowMs);
    if (!email) return json({ error: "session" }, 401, corsHeaders(request));
    const consents = await accounts.consentsForEmail(email);
    const plan = await accountPlan(billing, accounts, email, nowMs);
    return json({
      diagnosis: await accounts.diagnosisForEmail(email),
      personalizationConsent: consents.some((c) => c.purpose === "diagnosis-personalization" && c.granted),
      premium: plan.active,
    }, 200, corsHeaders(request));
  }
  const putPaths = ["/api/account/favorites", "/api/account/collection", "/api/account/learning", "/api/account/profile", "/api/account/consents", "/api/account/diagnosis"];
  if (request.method !== "POST" && !(request.method === "PUT" && putPaths.includes(url.pathname))) {
    return json({ error: "method" }, 405);
  }
  const origin = request.headers.get("origin");
  const diagnosisCrossOrigin = url.pathname.startsWith("/api/account/diagnosis") && origin === SHINDAN_ORIGIN;
  if (origin !== url.origin && !diagnosisCrossOrigin) return json({ error: "origin" }, 403);
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) return json({ error: "content-type" }, 415);
  const bodyLimit = url.pathname === "/api/account/learning" ? LEARNING_BODY_BYTES : url.pathname === "/api/account/collection" ? COLLECTION_BODY_BYTES : MAX_BODY_BYTES;
  if (Number(request.headers.get("content-length") ?? "0") > bodyLimit) return json({ error: "too-large" }, 413);
  if (env.ACCOUNT_LIMIT) {
    const { success } = await env.ACCOUNT_LIMIT.limit({ key: request.headers.get("cf-connecting-ip") ?? "unknown" });
    if (!success) return json({ error: "rate" }, 429);
  }
  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    body = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return json({ error: "body" }, 400);
  }

  if (url.pathname === "/api/account/login") {
    if (!mailOn(env)) return json({ error: "not-configured" }, 503);
    const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    if (!EMAIL.test(email)) return json({ error: "input" }, 400);
    // The intake record needs the consent it stands on (JCE-300): no consent, no mail, no row.
    if (body.consent !== true) return json({ error: "consent" }, 400);
    const source = typeof body.source === "string" && REGISTRATION_SOURCES.has(body.source) ? body.source : "account";
    // Mailing is the costly and abusable step: each address may be sent a link only a few times a minute.
    if (env.MAIL_LIMIT) {
      const { success } = await env.MAIL_LIMIT.limit({ key: `to:${(await sha256(email)).slice(0, 32)}` });
      if (!success) return json({ error: "rate" }, 429);
    }
    await accounts.prune(nowMs);
    await accounts.ensureAccount(email, iso, { source, consentVersion: CONSENT_VERSION });
    // The consent this request carries is the essential one (JCE-313): registration and sign-in.
    // The optional purposes are never granted here — they start unanswered.
    await accounts.replaceConsent(email, { purpose: "essential", granted: true, version: CONSENT_VERSION, updatedAt: iso });
    const token = randomKey();
    const tokenHash = await sha256(token);
    // The code rides the same grant as the link (JCE-177) and is hashed with the grant's own token
    // hash as salt (`loginCodeHash`), so a leaked table gives no shared dictionary to reverse it by.
    const code = loginCode();
    const codeHash = await loginCodeHash(tokenHash, email, code);
    await accounts.createLoginToken({ tokenHash, codeHash, email, expiresAt: nowMs + LOGIN_TOKEN_TTL_MS, now: iso });
    const sent = await send(env, {
      to: email,
      subject: "ログインリンク（日本企業百科事典）",
      text: [
        "日本企業百科事典へのログイン手続きがありました。",
        "",
        "【ブラウザでこのメールを読んでいる方】",
        "次のリンクを開くとログインできます（30分以内・1回だけ有効）。",
        "",
        `${url.origin}/account/#t=${token}`,
        "",
        "【ホーム画面のアプリで開いている方】",
        "アプリのログイン画面で、次の6桁のコードを入力してください（30分以内・1回だけ有効）。",
        "",
        `コード：${code}`,
        "",
        "リンクとコードはどちらか一方だけ使えます。心当たりがない場合は、このメールを削除してください。どちらも使わなければ、何も起こりません。",
      ].join("\n"),
    });
    if (!sent) {
      await accounts.removeLoginToken(tokenHash);
      return json({ error: "mail" }, 502);
    }
    return json({ ok: true });
  }

  // A grant proven — by link or by code — becomes a session on this request's context, answered
  // with the account's state. Both doors end here so they can never drift apart.
  const openSession = async (email: string): Promise<Response> => {
    await accounts.markVerified(email, iso);
    const session = randomKey();
    await accounts.createSession({ sessionHash: await sha256(session), email, expiresAt: nowMs + SESSION_TTL_MS, now: iso });
    const plan = await accountPlan(billing, accounts, email, nowMs);
    const registration = await accounts.registrationForEmail(email);
    return json({ ...answerBody(email, plan), registration }, 200, { "set-cookie": sessionCookie(session, SESSION_TTL_MS / 1000, url.hostname) });
  };

  if (url.pathname === "/api/account/verify") {
    if (typeof body.token !== "string" || !KEY.test(body.token)) return json({ error: "input" }, 400);
    const email = await accounts.takeLoginToken(await sha256(body.token), nowMs, iso);
    if (!email) return json({ error: "gone" }, 410);
    return openSession(email);
  }

  // The code door (JCE-177): the session is set on the context that typed the code — the home-screen
  // app itself, which no mailed link can reach. A wrong address, a wrong or spent code, an expired
  // grant and a code killed by wrong tries all answer the same 410: nothing here says which.
  if (url.pathname === "/api/account/verify-code") {
    const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    const code = typeof body.code === "string" ? body.code.trim() : "";
    if (!EMAIL.test(email) || !LOGIN_CODE.test(code)) return json({ error: "input" }, 400);
    const signedIn = await accounts.takeLoginCode(email, code, nowMs, iso);
    if (!signedIn) return json({ error: "gone" }, 410);
    return openSession(signedIn);
  }

  if (url.pathname === "/api/account/logout") {
    const token = sessionTokenOf(request);
    if (token) await accounts.deleteSession(await sha256(token));
    return json({ ok: true }, 200, { "set-cookie": sessionCookie("", 0, url.hostname) });
  }

  // Deleting the registration (JCE-300): the signed-in reader removes the account and everything
  // tied to it here. The billing record stays — it is the subscription ledger, not the account.
  if (url.pathname === "/api/account/delete") {
    const email = await signedInEmail(request, accounts, nowMs);
    if (!email) return json({ error: "session" }, 401);
    await accounts.deleteAccount(email);
    return json({ ok: true }, 200, { "set-cookie": sessionCookie("", 0, url.hostname) });
  }

  if (url.pathname === "/api/account/favorites") {
    if (request.method !== "PUT") return json({ error: "method" }, 405);
    const email = await signedInEmail(request, accounts, nowMs);
    if (!email) return json({ error: "session" }, 401);
    const plan = await accountPlan(billing, accounts, email, nowMs);
    if (!plan.active) return json({ error: "plan" }, 403);
    const favorites = settleFavorites(body.favorites);
    if (!favorites) return json({ error: "input" }, 400);
    await accounts.replaceFavorites(email, favorites, iso);
    return json({ favorites });
  }

  if (url.pathname === "/api/account/collection") {
    if (request.method !== "PUT") return json({ error: "method" }, 405);
    const email = await signedInEmail(request, accounts, nowMs);
    if (!email) return json({ error: "session" }, 401);
    const plan = await accountPlan(billing, accounts, email, nowMs);
    if (!plan.active) return json({ error: "plan" }, 403);
    const collection = settleCollection(body.collection);
    if (!collection) return json({ error: "input" }, 400);
    await accounts.replaceCollection(email, collection, iso);
    return json({ collection });
  }

  if (url.pathname === "/api/account/learning") {
    if (request.method !== "PUT") return json({ error: "method" }, 405);
    const email = await signedInEmail(request, accounts, nowMs);
    if (!email) return json({ error: "session" }, 401);
    const plan = await accountPlan(billing, accounts, email, nowMs);
    if (!plan.active) return json({ error: "plan" }, 403);
    const learning = settleLearning(body.learning);
    if (!learning) return json({ error: "input" }, 400);
    await accounts.replaceLearning(email, learning, iso);
    return json({ learning });
  }

  // Writing the profile needs the reader's consent each time (the stamp is the consent to this
  // content), and replaces the whole profile: a field left out is a field the reader withdrew.
  if (url.pathname === "/api/account/profile") {
    if (request.method !== "PUT") return json({ error: "method" }, 405);
    const email = await signedInEmail(request, accounts, nowMs);
    if (!email) return json({ error: "session" }, 401);
    if (body.consent !== true) return json({ error: "consent" }, 400);
    const profile = settleProfile(body.profile, iso);
    if (!profile) return json({ error: "input" }, 400);
    await accounts.replaceProfile(email, profile);
    // Saving a profile is the profile-analytics consent, given in the same act (JCE-313).
    await accounts.replaceConsent(email, { purpose: "profile-analytics", granted: true, version: CONSENT_VERSION, updatedAt: iso });
    return json({ profile });
  }

  // Changing one consent (JCE-313). The essential purpose cannot be withdrawn while the account
  // stands — that withdrawal is deleting the registration. Withdrawing profile-analytics also
  // deletes the stored profile, so nothing it covered is kept. Withdrawing third-party-sharing
  // stops any future sharing; nothing is shared in the first place without this grant.
  if (url.pathname === "/api/account/consents") {
    if (request.method !== "PUT") return json({ error: "method" }, 405);
    const email = await signedInEmail(request, accounts, nowMs);
    if (!email) return json({ error: "session" }, 401);
    const purpose = body.purpose;
    if (typeof purpose !== "string" || !(CONSENT_PURPOSES as readonly string[]).includes(purpose)) return json({ error: "input" }, 400);
    if (typeof body.granted !== "boolean") return json({ error: "input" }, 400);
    if (purpose === "essential" && !body.granted) return json({ error: "essential" }, 400);
    await accounts.replaceConsent(email, { purpose: purpose as ConsentPurpose, granted: body.granted, version: CONSENT_VERSION, updatedAt: iso });
    if (purpose === "profile-analytics" && !body.granted) await accounts.deleteProfile(email);
    return json({ consents: await accounts.consentsForEmail(email), version: CONSENT_VERSION });
  }

  // Passkeys: Face ID / fingerprint sign-in for a device the signed-in reader registered.
  // The mailed link/code above stay the fallback and the recovery path.
  if (url.pathname.startsWith("/api/account/passkeys/")) {
    const rp = relyingParty(url.origin);
    if (!rp) return json({ error: "origin" }, 403);
    const issueChallenge = async (purpose: "register" | "auth", email: string | null) => {
      const challenge = randomChallenge();
      await accounts.createPasskeyChallenge({ challengeHash: await sha256(challenge), purpose, email, expiresAt: nowMs + PASSKEY_CHALLENGE_TTL_MS, now: iso });
      return challenge;
    };
    if (url.pathname === "/api/account/passkeys/register/options") {
      const email = await signedInEmail(request, accounts, nowMs);
      if (!email) return json({ error: "session" }, 401);
      const existing = await accounts.passkeysForEmail(email);
      if (existing.length >= PASSKEY_LIMIT) return json({ error: "limit" }, 400);
      return json({
        challenge: await issueChallenge("register", email),
        rp: { id: rp.rpId, name: "日本企業百科事典" },
        user: { id: b64urlEncode(new TextEncoder().encode(await sha256(email))).slice(0, 43), name: email, displayName: email },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
        attestation: "none",
        excludeCredentials: existing.map((r) => ({ type: "public-key", id: r.credentialId })),
        timeout: PASSKEY_CHALLENGE_TTL_MS,
      });
    }
    if (url.pathname === "/api/account/passkeys/register/verify") {
      const email = await signedInEmail(request, accounts, nowMs);
      if (!email) return json({ error: "session" }, 401);
      const attestationObject = b64urlDecode(body.attestationObject, 16384);
      const clientDataJSON = b64urlDecode(body.clientDataJSON, 4096);
      const challenge = typeof body.challenge === "string" ? body.challenge : "";
      if (!attestationObject || !clientDataJSON || !challenge) return json({ error: "input" }, 400);
      if (!(await accounts.takePasskeyChallenge(await sha256(challenge), "register", email, nowMs))) return json({ error: "gone" }, 410);
      const result = await verifyRegistration({ attestationObject, clientDataJSON, challenge, rpId: rp.rpId, origin: rp.origin });
      if (!result) return json({ error: "verify" }, 400);
      if (await accounts.passkeyById(result.credentialId)) return json({ error: "exists" }, 409);
      // The limit is checked again here: options alone would let parallel ceremonies overshoot it.
      if ((await accounts.passkeysForEmail(email)).length >= PASSKEY_LIMIT) return json({ error: "limit" }, 400);
      const label = typeof body.label === "string" && body.label.trim() ? body.label.trim().slice(0, 60) : "この端末";
      const transports = Array.isArray(body.transports) ? body.transports.filter((t): t is string => typeof t === "string").slice(0, 5).join(",") : null;
      await accounts.addPasskey({ ...result, email, transports: transports || null, label, createdAt: iso, lastUsedAt: null });
      return json({ ok: true, id: result.credentialId, label });
    }
    if (url.pathname === "/api/account/passkeys/delete") {
      const email = await signedInEmail(request, accounts, nowMs);
      if (!email) return json({ error: "session" }, 401);
      if (typeof body.id !== "string" || !body.id) return json({ error: "input" }, 400);
      await accounts.deletePasskey(email, body.id);
      return json({ ok: true });
    }
    if (url.pathname === "/api/account/passkeys/auth/options") {
      return json({ challenge: await issueChallenge("auth", null), rpId: rp.rpId, userVerification: "required", timeout: PASSKEY_CHALLENGE_TTL_MS });
    }
    if (url.pathname === "/api/account/passkeys/auth/verify") {
      const credentialId = typeof body.id === "string" ? body.id : "";
      const record = credentialId ? await accounts.passkeyById(credentialId) : null;
      const authenticatorData = b64urlDecode(body.authenticatorData, 4096);
      const clientDataJSON = b64urlDecode(body.clientDataJSON, 4096);
      const signature = b64urlDecode(body.signature, 4096);
      const challenge = typeof body.challenge === "string" ? body.challenge : "";
      if (!record || !authenticatorData || !clientDataJSON || !signature || !challenge) return json({ error: "gone" }, 410);
      if (!(await accounts.takePasskeyChallenge(await sha256(challenge), "auth", null, nowMs))) return json({ error: "gone" }, 410);
      const result = await verifyAssertion({ authenticatorData, clientDataJSON, signature, challenge, rpId: rp.rpId, origin: rp.origin, record });
      if (!result) return json({ error: "gone" }, 410);
      await accounts.touchPasskey(record.credentialId, result.signCount, iso);
      return openSession(record.email);
    }
    return json({ error: "not-found" }, 404);
  }

  // Saving a diagnosis (2026-12-28): only with the explicit consent given on the diagnosis
  // site; the personalization consent is separate, optional, and recorded only when sent.
  if (url.pathname === "/api/account/diagnosis") {
    if (request.method !== "PUT") return json({ error: "method" }, 405, corsHeaders(request));
    const email = await signedInEmail(request, accounts, nowMs);
    if (!email) return json({ error: "session" }, 401, corsHeaders(request));
    if (body.consent !== true) return json({ error: "consent" }, 400, corsHeaders(request));
    const diagnosis = settleDiagnosis(body.diagnosis, iso);
    if (!diagnosis) return json({ error: "input" }, 400, corsHeaders(request));
    await accounts.replaceDiagnosis(email, diagnosis);
    if (typeof body.personalizationConsent === "boolean") {
      await accounts.replaceConsent(email, { purpose: "diagnosis-personalization", granted: body.personalizationConsent, version: CONSENT_VERSION, updatedAt: iso });
    }
    const consents = await accounts.consentsForEmail(email);
    const plan = await accountPlan(billing, accounts, email, nowMs);
    return json({ diagnosis, personalizationConsent: consents.some((c) => c.purpose === "diagnosis-personalization" && c.granted), premium: plan.active }, 200, corsHeaders(request));
  }
  if (url.pathname === "/api/account/diagnosis/delete") {
    const email = await signedInEmail(request, accounts, nowMs);
    if (!email) return json({ error: "session" }, 401, corsHeaders(request));
    await accounts.deleteDiagnosis(email);
    return json({ ok: true }, 200, corsHeaders(request));
  }

  if (url.pathname === "/api/account/bind") {
    const email = await signedInEmail(request, accounts, nowMs);
    if (!email) return json({ error: "session" }, 401);
    const code = typeof body.code === "string" ? body.code.trim() : "";
    if (!SUBSCRIPTION_ID.test(code)) return json({ error: "input" }, 400);
    await accounts.bindCode(email, code, iso);
    return json(answerBody(email, await accountPlan(billing, accounts, email, nowMs)));
  }

  return json({ error: "not-found" }, 404);
}

/** A view beacon carries one id; anything larger is not a view. */
const VIEW_BODY_BYTES = 1024;
/** The day a view counts on: Japan's calendar, the one the site's other days (DAY) are kept in. */
const jstDay = (nowMs: number) => new Date(nowMs + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);

/**
 * Company page views by day and reader segment (POST /api/views). Only the count is kept — day,
 * company id, segment — never an address, an IP or a session: a signed-in reader with a profile
 * counts under their profile's segment, everyone else under 'guest'. The IP is read only as the
 * rate limiter's key and is not written anywhere.
 *
 * The company page sends this beacon once per view (JCE-313). The id is checked for shape only
 * (the Worker does not hold the company list),
 * so the counts are a signal, not a ledger — the rate limit is what keeps them from being flooded.
 */
export async function handleViews(request: Request, env: AccountEnv, accounts: AccountStore | null, now = new Date()): Promise<Response> {
  const url = new URL(request.url);
  if (request.method !== "POST") return json({ error: "method" }, 405);
  if (!accounts) return json({ error: "not-configured" }, 503);
  const origin = request.headers.get("origin");
  const diagnosisCrossOrigin = url.pathname.startsWith("/api/account/diagnosis") && origin === SHINDAN_ORIGIN;
  if (origin !== url.origin && !diagnosisCrossOrigin) return json({ error: "origin" }, 403);
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) return json({ error: "content-type" }, 415);
  if (Number(request.headers.get("content-length") ?? "0") > VIEW_BODY_BYTES) return json({ error: "too-large" }, 413);
  if (env.ACCOUNT_LIMIT) {
    const { success } = await env.ACCOUNT_LIMIT.limit({ key: `views:${request.headers.get("cf-connecting-ip") ?? "unknown"}` });
    if (!success) return json({ error: "rate" }, 429);
  }
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    body = isRecordOf(parsed) ? parsed : {};
  } catch {
    return json({ error: "body" }, 400);
  }
  const companyId = body.companyId;
  if (typeof companyId !== "string" || companyId.length > 80 || !COMPANY_ID.test(companyId)) return json({ error: "input" }, 400);
  const nowMs = now.getTime();
  const email = await signedInEmail(request, accounts, nowMs);
  const segment = (email ? (await accounts.profileForEmail(email))?.segment : null) ?? "guest";
  await accounts.recordView(jstDay(nowMs), companyId, segment);
  return json({ ok: true });
}
