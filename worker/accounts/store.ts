/** Where accounts live (JCE-173): D1 in production, memory in tests. Tokens and sessions are hashes only. */

import { sha256 } from "../sync/api";
import type { PasskeyRecord } from "./webauthn";

export type { PasskeyRecord };

/** Wrong tries a mailed login code survives (JCE-177); the fifth kills the code, never the link in the same mail. */
export const LOGIN_CODE_MAX_ATTEMPTS = 5;

/** An unverified account row is kept this long; a request never proven within it is not a registration. */
export const UNVERIFIED_ACCOUNT_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * The stored form of a mailed login code. The grant's own token hash is the salt: a six-digit code
 * has only a million values, so a hash keyed by the address alone could be reversed for every row of
 * a leaked table with one precomputed dictionary per address; salted with a 256-bit random value
 * unique to the grant, each row must be attacked on its own. Grants hashed the older way
 * (sha256(email:code)) simply stop matching — they expire within 30 minutes, so nothing is migrated.
 */
export const loginCodeHash = (tokenHash: string, email: string, code: string) => sha256(`${tokenHash}:${email}:${code}`);

/** Who a reader is, as they chose to say (all optional), for the per-segment view counts. */
export const PROFILE_SEGMENTS = ["student", "worker", "other"] as const;
export type ProfileSegment = (typeof PROFILE_SEGMENTS)[number];
export type AccountProfile = {
  segment: ProfileSegment | null;
  university: string | null;
  faculty: string | null;
  grade: string | null;
  graduationYear: number | null;
  targetIndustries: string[];
  industry: string | null;
  jobType: string | null;
  ageBand: string | null;
  consentAt: string;
  updatedAt: string;
};
/**
 * The purposes a reader consents to separately (JCE-313): `essential` is the registration and
 * sign-in itself (required to hold an account at all — withdrawing it is deleting the account),
 * `profile-analytics` is storing the optional profile and counting it in aggregate, and
 * `third-party-sharing` is sharing profile attributes and reading tendencies — never the e-mail
 * address, never a name (none is collected) — with other companies. The two optional purposes
 * start ungranted and can be withdrawn at any time from the account page.
 */
export const CONSENT_PURPOSES = ["essential", "profile-analytics", "third-party-sharing", "diagnosis-personalization"] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];
export type AccountConsent = { purpose: ConsentPurpose; granted: boolean; version: string; updatedAt: string };

/**
 * The 企業タイプ診断 record an account holds (2026-12-28): saved only when the reader
 * explicitly consented on the diagnosis site. Answer codes (the same `b=…` form as a share
 * link), the derived type and axes, and the close industries — never free text.
 */
export type DiagnosisRecord = {
  results: { param: string; savedAt: number }[];
  lastParam: string | null;
  typeCode: string | null;
  typeName: string | null;
  axes: number[] | null;
  topIndustries: { id: string; name: string; category: string }[];
  updatedAt: string;
};

/** A daily view count's segment: a profile's own, or guest for everyone without one. */
export type ViewSegment = ProfileSegment | "guest";

/**
 * The discovery collection record an account holds (JCE-175): the raw records the collection page,
 * the streak and the achievements are computed from — companies met, days explored, the daily quiz's
 * answers (the first of a day counts) and the explore count. Ids, dates, answers and a count only.
 */
export type CollectionRecord = {
  discovered: string[];
  activityDays: string[];
  quizAnswers: Record<string, { id: string; choice: string; correct: boolean }>;
  exploreSteps: number;
};

/**
 * The learning progress an account holds (JCE-276): the micro-lesson record the /learn path, the
 * review queue and the マイページ are drawn from — answers by question id (the chosen option id,
 * whether it was correct, and the day; the option id is what lets another device show the reader
 * their own first answer back, and it is never free text), finished lessons by day, the review
 * queue's schedule, the concept layer's practice facts and the sector tracks' days. The same shape
 * the browser's microProgressStore holds (src/lib/storage/stores.ts), so neither side translates.
 */
export type LearningRecord = {
  answers: Record<string, { choice: string; correct: boolean; day: string }>;
  lessons: Record<string, string>;
  review: Record<string, { stage: number; due: string; sub?: boolean }>;
  concepts: Record<
    string,
    {
      companies: string[];
      authored: string[];
      days: string[];
      totalCorrect: number;
      totalWrong: number;
      streak: number;
      bestStage: number;
      mastered: boolean;
      masteredAt?: string;
    }
  >;
  tracks: Record<string, { started: string; completed?: string }>;
};

/** The registration intake record (JCE-300): what the free registration received, and when. */
export type RegistrationRecord = {
  email: string;
  createdAt: string;
  /** Which door the first request came through (allowlisted in the API); null for pre-JCE-300 rows. */
  source: string | null;
  consentAt: string | null;
  consentVersion: string | null;
  /** The first proven link/code — registration completes here, not when the mail is requested. */
  verifiedAt: string | null;
  lastLoginAt: string | null;
};

export interface AccountStore {
  /**
   * Creates the account row the first time an address asks for a link, recording the intake facts
   * (JCE-300): the door it came through and the consent given. Later calls touch updated_at and
   * fill only intake fields still empty — the first door and first consent are the record.
   */
  ensureAccount(email: string, now: string, intake?: { source: string; consentVersion: string }): Promise<void>;
  /** A proven link/code (JCE-300): verified_at is set once, last_login_at on every sign-in. */
  markVerified(email: string, now: string): Promise<void>;
  /** The intake record for one address; null when no row exists. */
  registrationForEmail(email: string): Promise<RegistrationRecord | null>;
  /**
   * Deletes the account and everything tied to it here (JCE-300): sessions, login grants, bound
   * codes, favorites, collection and learning records. The billing record (entitlements) is not
   * touched — it is the subscription ledger Stripe writes, kept under its own terms.
   */
  deleteAccount(email: string): Promise<void>;
  /**
   * Records a fresh login token, replacing any still-unused ones for the address (one live grant at a
   * time). The grant may carry a login code's hash (JCE-177): the code mailed alongside the link,
   * hashed by `loginCodeHash` (salted with this grant's token hash), typed into the screen the reader wants to sign in on.
   */
  createLoginToken(row: { tokenHash: string; codeHash?: string | null; email: string; expiresAt: number; now: string }): Promise<void>;
  /** Removes a login token (the mail could not be sent, so the link must not work). */
  removeLoginToken(tokenHash: string): Promise<void>;
  /**
   * Opens a login link: returns its address the first time an unexpired token is presented, and marks it
   * used in the same statement, so a second opening — or an expired one — returns null.
   */
  takeLoginToken(tokenHash: string, nowMs: number, now: string): Promise<string | null>;
  /**
   * Tries a mailed login code (JCE-177): on a match it consumes the whole grant — the link in the same
   * mail dies with it — and returns the address. A wrong code counts an attempt against the grant, and
   * the fifth wrong attempt kills the code (the link still works). An unknown address, an expired or
   * used grant, a grant mailed without a code and a killed code all answer null, indistinguishably.
   * The typed code is hashed here, after the grant is found, because its salt is the grant's token hash.
   */
  takeLoginCode(email: string, code: string, nowMs: number, now: string): Promise<string | null>;
  createSession(row: { sessionHash: string; email: string; expiresAt: number; now: string }): Promise<void>;
  /** The address a live session belongs to; null when the session is unknown or expired. */
  sessionEmail(sessionHash: string, nowMs: number): Promise<string | null>;
  deleteSession(sessionHash: string): Promise<void>;
  /** Binds a purchase code to the account (stage 2 of JCE-173); binding the same code twice is a no-op. */
  bindCode(email: string, code: string, now: string): Promise<void>;
  /** The purchase codes bound to this account. */
  codesForEmail(email: string): Promise<string[]>;
  /** The account's followed companies (JCE-174), in the list's own order (newest first). */
  favoritesForEmail(email: string): Promise<string[]>;
  /** Replaces the account's followed companies with the list a browser sent (JCE-174). */
  replaceFavorites(email: string, companyIds: string[], now: string): Promise<void>;
  /** The account's collection record (JCE-175); null when no entitled browser has ever sent one. */
  collectionForEmail(email: string): Promise<CollectionRecord | null>;
  /** Replaces the account's collection record with the one a browser sent (JCE-175). */
  replaceCollection(email: string, record: CollectionRecord, now: string): Promise<void>;
  /** The account's learning progress (JCE-276); null when no entitled browser has ever sent one. */
  learningForEmail(email: string): Promise<LearningRecord | null>;
  /** Replaces the account's learning progress with the one a browser sent (JCE-276). */
  replaceLearning(email: string, record: LearningRecord, now: string): Promise<void>;
  /** The account's profile; null when the reader never gave one. */
  profileForEmail(email: string): Promise<AccountProfile | null>;
  /** Replaces the account's profile with the one the reader sent (already validated by the API). */
  replaceProfile(email: string, profile: AccountProfile): Promise<void>;
  /** Deletes the profile alone (withdrawing the profile-analytics consent, or clearing it). */
  deleteProfile(email: string): Promise<void>;
  /** The saved 企業タイプ診断 record; null when the reader never consented to save one. */
  diagnosisForEmail(email: string): Promise<DiagnosisRecord | null>;
  replaceDiagnosis(email: string, record: DiagnosisRecord): Promise<void>;
  deleteDiagnosis(email: string): Promise<void>;
  /** The reader's purpose-separated consents; a purpose never answered has no row. */
  consentsForEmail(email: string): Promise<AccountConsent[]>;
  /** Records one consent choice under the wording version it was made with. */
  replaceConsent(email: string, consent: AccountConsent): Promise<void>;
  /** Adds one view to the day's count for a company and segment. No address, IP or session is kept. */
  recordView(day: string, companyId: string, segment: ViewSegment): Promise<void>;
  /** Passkeys registered to this account (public keys only), oldest first. */
  passkeysForEmail(email: string): Promise<PasskeyRecord[]>;
  passkeyById(credentialId: string): Promise<PasskeyRecord | null>;
  addPasskey(record: PasskeyRecord): Promise<void>;
  deletePasskey(email: string, credentialId: string): Promise<void>;
  touchPasskey(credentialId: string, signCount: number, now: string): Promise<void>;
  createPasskeyChallenge(row: { challengeHash: string; purpose: "register" | "auth"; email: string | null; expiresAt: number; now: string }): Promise<void>;
  /** Takes a challenge once: returns its row only when purpose (and email, when given) match and it is live. */
  takePasskeyChallenge(challengeHash: string, purpose: "register" | "auth", email: string | null, nowMs: number): Promise<boolean>;
  /**
   * Housekeeping, run on login requests and on the schedule: drops expired login tokens and sessions,
   * and account rows never verified within 30 days of their creation (with their tokens). A verified
   * account is never pruned — only its owner deletes it. An unverified row with a live grant waits for
   * that grant to expire, so a link mailed moments ago is not killed under the reader.
   */
  prune(nowMs: number): Promise<void>;
}

export type D1Like = {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      run(): Promise<unknown>;
      first<T>(): Promise<T | null>;
      all<T>(): Promise<{ results: T[] }>;
    };
  };
};

type PasskeyRow = { credential_id: string; email: string; public_key_jwk: string; alg: number; sign_count: number; transports: string | null; label: string; created_at: string; last_used_at: string | null };
const rowToPasskey = (r: PasskeyRow): PasskeyRecord => ({ credentialId: r.credential_id, email: r.email, publicKeyJwk: r.public_key_jwk, alg: r.alg, signCount: r.sign_count, transports: r.transports, label: r.label, createdAt: r.created_at, lastUsedAt: r.last_used_at });

/**
 * Housekeeping must survive a Worker that ships before migration 0014 (or a rollback after it):
 * prune runs on every mail sign-in and on the schedule, so a missing passkey table there would
 * break the mail door itself, not just passkeys. Only "no such table" is forgiven; the passkey
 * endpoints proper still fail loudly until the migration lands.
 */
export const ignoreMissingTable = async (run: () => Promise<unknown>): Promise<void> => {
  try {
    await run();
  } catch (error) {
    if (!/no such table/i.test(String(error))) throw error;
  }
};

export function d1AccountStore(db: D1Like): AccountStore {
  return {
    async ensureAccount(email, now, intake) {
      await db
        .prepare(
          "INSERT INTO accounts (email, created_at, updated_at, source, consent_at, consent_version) VALUES (?, ?, ?, ?, ?, ?) " +
            "ON CONFLICT(email) DO UPDATE SET updated_at = excluded.updated_at, " +
            "source = COALESCE(accounts.source, excluded.source), " +
            "consent_at = COALESCE(accounts.consent_at, excluded.consent_at), " +
            "consent_version = COALESCE(accounts.consent_version, excluded.consent_version)",
        )
        .bind(email, now, now, intake?.source ?? null, intake ? now : null, intake?.consentVersion ?? null)
        .run();
    },
    async markVerified(email, now) {
      await db
        .prepare("UPDATE accounts SET verified_at = COALESCE(verified_at, ?), last_login_at = ?, updated_at = ? WHERE email = ?")
        .bind(now, now, now, email)
        .run();
    },
    async registrationForEmail(email) {
      const row = await db
        .prepare("SELECT email, created_at, source, consent_at, consent_version, verified_at, last_login_at FROM accounts WHERE email = ?")
        .bind(email)
        .first<{ email: string; created_at: string; source: string | null; consent_at: string | null; consent_version: string | null; verified_at: string | null; last_login_at: string | null }>();
      if (!row) return null;
      return {
        email: row.email,
        createdAt: row.created_at,
        source: row.source,
        consentAt: row.consent_at,
        consentVersion: row.consent_version,
        verifiedAt: row.verified_at,
        lastLoginAt: row.last_login_at,
      };
    },
    async deleteAccount(email) {
      // First, so that a failure further down never leaves a deleted reader's notebook public (JCE-445).
      for (const table of ["notebook_shares", "account_notebooks"]) await ignoreMissingTable(() => db.prepare(`DELETE FROM ${table} WHERE email = ?`).bind(email).run());
      for (const table of ["account_sessions", "login_tokens", "account_codes", "account_favorites", "account_collection", "account_learning", "account_profiles", "account_consents", "accounts"]) {
        await db.prepare(`DELETE FROM ${table} WHERE email = ?`).bind(email).run();
      }
      // Last and forgiving: pre-0014 there is no passkey table, and its absence must not leave
      // a half-deleted account behind.
      await ignoreMissingTable(() => db.prepare("DELETE FROM account_passkeys WHERE email = ?").bind(email).run());
      await ignoreMissingTable(() => db.prepare("DELETE FROM account_diagnosis WHERE email = ?").bind(email).run());
    },
    async createLoginToken(r) {
      await db.prepare("DELETE FROM login_tokens WHERE email = ? AND used_at IS NULL").bind(r.email).run();
      await db
        .prepare("INSERT INTO login_tokens (token_hash, email, expires_at, used_at, created_at, code_hash, code_attempts) VALUES (?, ?, ?, NULL, ?, ?, 0)")
        .bind(r.tokenHash, r.email, r.expiresAt, r.now, r.codeHash ?? null)
        .run();
    },
    async removeLoginToken(tokenHash) {
      await db.prepare("DELETE FROM login_tokens WHERE token_hash = ?").bind(tokenHash).run();
    },
    async takeLoginToken(tokenHash, nowMs, now) {
      const row = await db
        .prepare("UPDATE login_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ? RETURNING email")
        .bind(now, tokenHash, nowMs)
        .first<{ email: string }>();
      return row?.email ?? null;
    },
    async takeLoginCode(email, code, nowMs, now) {
      const grant = await db
        .prepare(
          "SELECT token_hash, code_hash, code_attempts FROM login_tokens WHERE email = ? AND used_at IS NULL AND expires_at > ? AND code_hash IS NOT NULL ORDER BY created_at DESC LIMIT 1",
        )
        .bind(email, nowMs)
        .first<{ token_hash: string; code_hash: string; code_attempts: number }>();
      if (!grant) return null;
      if (grant.code_hash === (await loginCodeHash(grant.token_hash, email, code))) {
        const taken = await db
          .prepare("UPDATE login_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ? RETURNING email")
          .bind(now, grant.token_hash, nowMs)
          .first<{ email: string }>();
        return taken?.email ?? null;
      }
      const attempts = grant.code_attempts + 1;
      await db
        .prepare("UPDATE login_tokens SET code_attempts = ?, code_hash = CASE WHEN ? >= ? THEN NULL ELSE code_hash END WHERE token_hash = ?")
        .bind(attempts, attempts, LOGIN_CODE_MAX_ATTEMPTS, grant.token_hash)
        .run();
      return null;
    },
    async createSession(r) {
      await db
        .prepare("INSERT INTO account_sessions (session_hash, email, expires_at, created_at) VALUES (?, ?, ?, ?)")
        .bind(r.sessionHash, r.email, r.expiresAt, r.now)
        .run();
    },
    async sessionEmail(sessionHash, nowMs) {
      const row = await db
        .prepare("SELECT email FROM account_sessions WHERE session_hash = ? AND expires_at > ?")
        .bind(sessionHash, nowMs)
        .first<{ email: string }>();
      return row?.email ?? null;
    },
    async deleteSession(sessionHash) {
      await db.prepare("DELETE FROM account_sessions WHERE session_hash = ?").bind(sessionHash).run();
    },
    async bindCode(email, code, now) {
      await db
        .prepare("INSERT INTO account_codes (email, code, bound_at) VALUES (?, ?, ?) ON CONFLICT(email, code) DO NOTHING")
        .bind(email, code, now)
        .run();
    },
    async codesForEmail(email) {
      const { results } = await db.prepare("SELECT code FROM account_codes WHERE email = ?").bind(email).all<{ code: string }>();
      return results.map((r) => r.code);
    },
    async favoritesForEmail(email) {
      const { results } = await db
        .prepare("SELECT company_id FROM account_favorites WHERE email = ? ORDER BY seq ASC")
        .bind(email)
        .all<{ company_id: string }>();
      return results.map((r) => r.company_id);
    },
    async replaceFavorites(email, companyIds, now) {
      await db.prepare("DELETE FROM account_favorites WHERE email = ?").bind(email).run();
      for (const [seq, companyId] of companyIds.entries()) {
        await db
          .prepare("INSERT INTO account_favorites (email, company_id, seq, updated_at) VALUES (?, ?, ?, ?)")
          .bind(email, companyId, seq, now)
          .run();
      }
    },
    async collectionForEmail(email) {
      const row = await db
        .prepare("SELECT record FROM account_collection WHERE email = ?")
        .bind(email)
        .first<{ record: string }>();
      if (!row) return null;
      try {
        return JSON.parse(row.record) as CollectionRecord;
      } catch {
        return null; // a row this code did not write reads as no record, never as someone else's
      }
    },
    async replaceCollection(email, record, now) {
      await db
        .prepare("INSERT INTO account_collection (email, record, updated_at) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET record = excluded.record, updated_at = excluded.updated_at")
        .bind(email, JSON.stringify(record), now)
        .run();
    },
    async learningForEmail(email) {
      const row = await db
        .prepare("SELECT record FROM account_learning WHERE email = ?")
        .bind(email)
        .first<{ record: string }>();
      if (!row) return null;
      try {
        return JSON.parse(row.record) as LearningRecord;
      } catch {
        return null; // a row this code did not write reads as no record, never as someone else's
      }
    },
    async replaceLearning(email, record, now) {
      await db
        .prepare("INSERT INTO account_learning (email, record, updated_at) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET record = excluded.record, updated_at = excluded.updated_at")
        .bind(email, JSON.stringify(record), now)
        .run();
    },
    async profileForEmail(email) {
      const row = await db
        .prepare(
          "SELECT segment, university, faculty, grade, graduation_year, target_industries, industry, job_type, age_band, consent_at, updated_at FROM account_profiles WHERE email = ?",
        )
        .bind(email)
        .first<{
          segment: string | null; university: string | null; faculty: string | null; grade: string | null; graduation_year: number | null;
          target_industries: string | null; industry: string | null; job_type: string | null; age_band: string | null; consent_at: string; updated_at: string;
        }>();
      if (!row) return null;
      let targetIndustries: string[] = [];
      try {
        const parsed: unknown = JSON.parse(row.target_industries ?? "[]");
        if (Array.isArray(parsed)) targetIndustries = parsed.filter((x): x is string => typeof x === "string");
      } catch {
        // a value this code did not write reads as no list
      }
      return {
        segment: (PROFILE_SEGMENTS as readonly string[]).includes(row.segment ?? "") ? (row.segment as ProfileSegment) : null,
        university: row.university,
        faculty: row.faculty,
        grade: row.grade,
        graduationYear: row.graduation_year,
        targetIndustries,
        industry: row.industry,
        jobType: row.job_type,
        ageBand: row.age_band,
        consentAt: row.consent_at,
        updatedAt: row.updated_at,
      };
    },
    async replaceProfile(email, p) {
      await db
        .prepare(
          "INSERT INTO account_profiles (email, segment, university, faculty, grade, graduation_year, target_industries, industry, job_type, age_band, consent_at, updated_at) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET " +
            "segment = excluded.segment, university = excluded.university, faculty = excluded.faculty, grade = excluded.grade, " +
            "graduation_year = excluded.graduation_year, target_industries = excluded.target_industries, industry = excluded.industry, " +
            "job_type = excluded.job_type, age_band = excluded.age_band, consent_at = excluded.consent_at, updated_at = excluded.updated_at",
        )
        .bind(email, p.segment, p.university, p.faculty, p.grade, p.graduationYear, JSON.stringify(p.targetIndustries), p.industry, p.jobType, p.ageBand, p.consentAt, p.updatedAt)
        .run();
    },
    async deleteProfile(email) {
      await db.prepare("DELETE FROM account_profiles WHERE email = ?").bind(email).run();
    },
    async diagnosisForEmail(email) {
      try {
        const row = await db.prepare("SELECT record FROM account_diagnosis WHERE email = ?").bind(email).first<{ record: string }>();
        if (!row) return null;
        try { return JSON.parse(row.record) as DiagnosisRecord; } catch { return null; }
      } catch (error) {
        if (/no such table/i.test(String(error))) return null;
        throw error;
      }
    },
    async replaceDiagnosis(email, record) {
      // migration 0016 may not have been applied by hand yet; creating the table
      // here (idempotent) keeps saving working without a manual D1 step.
      await db.prepare("CREATE TABLE IF NOT EXISTS account_diagnosis (email TEXT PRIMARY KEY, record TEXT NOT NULL, updated_at TEXT NOT NULL)").bind().run();
      await db.prepare("INSERT INTO account_diagnosis (email, record, updated_at) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET record = excluded.record, updated_at = excluded.updated_at")
        .bind(email, JSON.stringify(record), record.updatedAt).run();
    },
    async deleteDiagnosis(email) {
      await ignoreMissingTable(() => db.prepare("DELETE FROM account_diagnosis WHERE email = ?").bind(email).run());
    },
    async consentsForEmail(email) {
      const { results } = await db
        .prepare("SELECT purpose, granted, version, updated_at FROM account_consents WHERE email = ?")
        .bind(email)
        .all<{ purpose: string; granted: number; version: string; updated_at: string }>();
      return results
        .filter((r): r is typeof r & { purpose: ConsentPurpose } => (CONSENT_PURPOSES as readonly string[]).includes(r.purpose))
        .map((r) => ({ purpose: r.purpose, granted: r.granted !== 0, version: r.version, updatedAt: r.updated_at }));
    },
    async replaceConsent(email, c) {
      await db
        .prepare(
          "INSERT INTO account_consents (email, purpose, granted, version, updated_at) VALUES (?, ?, ?, ?, ?) " +
            "ON CONFLICT(email, purpose) DO UPDATE SET granted = excluded.granted, version = excluded.version, updated_at = excluded.updated_at",
        )
        .bind(email, c.purpose, c.granted ? 1 : 0, c.version, c.updatedAt)
        .run();
    },
    async recordView(day, companyId, segment) {
      await db
        .prepare("INSERT INTO page_view_daily (day, company_id, segment, views) VALUES (?, ?, ?, 1) ON CONFLICT(day, company_id, segment) DO UPDATE SET views = views + 1")
        .bind(day, companyId, segment)
        .run();
    },
    async passkeysForEmail(email) {
      const { results } = await db.prepare("SELECT credential_id, email, public_key_jwk, alg, sign_count, transports, label, created_at, last_used_at FROM account_passkeys WHERE email = ? ORDER BY created_at ASC").bind(email).all<PasskeyRow>();
      return results.map(rowToPasskey);
    },
    async passkeyById(credentialId) {
      const row = await db.prepare("SELECT credential_id, email, public_key_jwk, alg, sign_count, transports, label, created_at, last_used_at FROM account_passkeys WHERE credential_id = ?").bind(credentialId).first<PasskeyRow>();
      return row ? rowToPasskey(row) : null;
    },
    async addPasskey(r) {
      await db.prepare("INSERT INTO account_passkeys (credential_id, email, public_key_jwk, alg, sign_count, transports, label, created_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(r.credentialId, r.email, r.publicKeyJwk, r.alg, r.signCount, r.transports, r.label, r.createdAt, r.lastUsedAt).run();
    },
    async deletePasskey(email, credentialId) {
      await db.prepare("DELETE FROM account_passkeys WHERE email = ? AND credential_id = ?").bind(email, credentialId).run();
    },
    async touchPasskey(credentialId, signCount, now) {
      await db.prepare("UPDATE account_passkeys SET sign_count = ?, last_used_at = ? WHERE credential_id = ?").bind(signCount, now, credentialId).run();
    },
    async createPasskeyChallenge(r) {
      await db.prepare("INSERT INTO passkey_challenges (challenge_hash, purpose, email, expires_at, created_at) VALUES (?, ?, ?, ?, ?)").bind(r.challengeHash, r.purpose, r.email, r.expiresAt, r.now).run();
    },
    async takePasskeyChallenge(challengeHash, purpose, email, nowMs) {
      const row = await db.prepare("DELETE FROM passkey_challenges WHERE challenge_hash = ? AND purpose = ? AND expires_at > ? AND (email IS NULL OR email = ?) RETURNING challenge_hash").bind(challengeHash, purpose, nowMs, email).first<{ challenge_hash: string }>();
      return !!row;
    },
    async prune(nowMs) {
      await ignoreMissingTable(() => db.prepare("DELETE FROM passkey_challenges WHERE expires_at <= ?").bind(nowMs).run());
      await db.prepare("DELETE FROM login_tokens WHERE expires_at <= ?").bind(nowMs).run();
      await db.prepare("DELETE FROM account_sessions WHERE expires_at <= ?").bind(nowMs).run();
      // created_at is an ISO-8601 UTC string, so the string comparison is the time comparison.
      // Expired grants went just above; what remains for an unverified address is a live grant,
      // which holds the row until it expires — so no token is left pointing at a deleted account.
      const cutoff = new Date(nowMs - UNVERIFIED_ACCOUNT_TTL_MS).toISOString();
      await db
        .prepare("DELETE FROM accounts WHERE verified_at IS NULL AND created_at < ? AND email NOT IN (SELECT email FROM login_tokens)")
        .bind(cutoff)
        .run();
    },
  };
}

/** The same contract in memory, for tests. */
export function memoryAccountStore() {
  const accounts = new Map<string, RegistrationRecord>();
  const tokens = new Map<string, { email: string; expiresAt: number; usedAt: string | null; codeHash: string | null; codeAttempts: number }>();
  const sessions = new Map<string, { email: string; expiresAt: number }>();
  const codes = new Map<string, Set<string>>();
  const favorites = new Map<string, string[]>();
  const collections = new Map<string, CollectionRecord>();
  const learnings = new Map<string, LearningRecord>();
  const profiles = new Map<string, AccountProfile>();
  const diagnoses = new Map<string, DiagnosisRecord>();
  const consents = new Map<string, AccountConsent>();
  /** Keyed `day|companyId|segment`, as the table's primary key. */
  const views = new Map<string, number>();
  const passkeys = new Map<string, PasskeyRecord>();
  const passkeyChallenges = new Map<string, { purpose: string; email: string | null; expiresAt: number }>();
  const store: AccountStore & {
    accounts: typeof accounts; tokens: typeof tokens; sessions: typeof sessions; codes: typeof codes; favorites: typeof favorites;
    collections: typeof collections; learnings: typeof learnings; profiles: typeof profiles; consents: typeof consents; views: typeof views; passkeys: typeof passkeys;
  } = {
    accounts,
    tokens,
    sessions,
    codes,
    favorites,
    collections,
    learnings,
    profiles,
    consents,
    views,
    passkeys,
    async ensureAccount(email, now, intake) {
      const existing = accounts.get(email);
      if (!existing) {
        accounts.set(email, {
          email,
          createdAt: now,
          source: intake?.source ?? null,
          consentAt: intake ? now : null,
          consentVersion: intake?.consentVersion ?? null,
          verifiedAt: null,
          lastLoginAt: null,
        });
      } else if (intake) {
        existing.source ??= intake.source;
        existing.consentAt ??= now;
        existing.consentVersion ??= intake.consentVersion;
      }
    },
    async markVerified(email, now) {
      const record = accounts.get(email);
      if (!record) return;
      record.verifiedAt ??= now;
      record.lastLoginAt = now;
    },
    async registrationForEmail(email) {
      const record = accounts.get(email);
      return record ? { ...record } : null;
    },
    async deleteAccount(email) {
      accounts.delete(email);
      for (const [hash, t] of tokens) if (t.email === email) tokens.delete(hash);
      for (const [hash, s] of sessions) if (s.email === email) sessions.delete(hash);
      codes.delete(email);
      favorites.delete(email);
      collections.delete(email);
      learnings.delete(email);
      profiles.delete(email);
      diagnoses.delete(email);
      for (const key of [...consents.keys()]) if (key.startsWith(`${email}|`)) consents.delete(key);
      for (const [id, r] of passkeys) if (r.email === email) passkeys.delete(id);
    },
    async createLoginToken(r) {
      for (const [hash, t] of tokens) if (t.email === r.email && t.usedAt === null) tokens.delete(hash);
      tokens.set(r.tokenHash, { email: r.email, expiresAt: r.expiresAt, usedAt: null, codeHash: r.codeHash ?? null, codeAttempts: 0 });
    },
    async removeLoginToken(tokenHash) {
      tokens.delete(tokenHash);
    },
    async takeLoginToken(tokenHash, nowMs, now) {
      const t = tokens.get(tokenHash);
      if (!t || t.usedAt !== null || t.expiresAt <= nowMs) return null;
      t.usedAt = now;
      return t.email;
    },
    async takeLoginCode(email, code, nowMs, now) {
      // One live grant per address (createLoginToken replaces the rest), so the first live one is it.
      const found = [...tokens.entries()].find(([, x]) => x.email === email && x.usedAt === null && x.expiresAt > nowMs && x.codeHash !== null);
      if (!found) return null;
      const [tokenHash, t] = found;
      if (t.codeHash === (await loginCodeHash(tokenHash, email, code))) {
        t.usedAt = now;
        return t.email;
      }
      t.codeAttempts += 1;
      if (t.codeAttempts >= LOGIN_CODE_MAX_ATTEMPTS) t.codeHash = null;
      return null;
    },
    async createSession(r) {
      sessions.set(r.sessionHash, { email: r.email, expiresAt: r.expiresAt });
    },
    async sessionEmail(sessionHash, nowMs) {
      const s = sessions.get(sessionHash);
      return s && s.expiresAt > nowMs ? s.email : null;
    },
    async deleteSession(sessionHash) {
      sessions.delete(sessionHash);
    },
    async bindCode(email, code) {
      const set = codes.get(email) ?? new Set<string>();
      set.add(code);
      codes.set(email, set);
    },
    async codesForEmail(email) {
      return [...(codes.get(email) ?? [])];
    },
    async favoritesForEmail(email) {
      return [...(favorites.get(email) ?? [])];
    },
    async replaceFavorites(email, companyIds) {
      favorites.set(email, [...companyIds]);
    },
    async collectionForEmail(email) {
      const record = collections.get(email);
      return record ? (JSON.parse(JSON.stringify(record)) as CollectionRecord) : null;
    },
    async replaceCollection(email, record) {
      collections.set(email, JSON.parse(JSON.stringify(record)) as CollectionRecord);
    },
    async learningForEmail(email) {
      const record = learnings.get(email);
      return record ? (JSON.parse(JSON.stringify(record)) as LearningRecord) : null;
    },
    async replaceLearning(email, record) {
      learnings.set(email, JSON.parse(JSON.stringify(record)) as LearningRecord);
    },
    async profileForEmail(email) {
      const p = profiles.get(email);
      return p ? { ...p, targetIndustries: [...p.targetIndustries] } : null;
    },
    async replaceProfile(email, p) {
      profiles.set(email, { ...p, targetIndustries: [...p.targetIndustries] });
    },
    async deleteProfile(email) {
      profiles.delete(email);
      diagnoses.delete(email);
    },
    async diagnosisForEmail(email) { const r = diagnoses.get(email); return r ? (JSON.parse(JSON.stringify(r)) as DiagnosisRecord) : null; },
    async replaceDiagnosis(email, record) { diagnoses.set(email, JSON.parse(JSON.stringify(record)) as DiagnosisRecord); },
    async deleteDiagnosis(email) { diagnoses.delete(email); },
    async consentsForEmail(email) {
      return [...consents.entries()].filter(([k]) => k.startsWith(`${email}|`)).map(([, v]) => ({ ...v }));
    },
    async replaceConsent(email, c) {
      consents.set(`${email}|${c.purpose}`, { ...c });
    },
    async recordView(day, companyId, segment) {
      const key = `${day}|${companyId}|${segment}`;
      views.set(key, (views.get(key) ?? 0) + 1);
    },
    async passkeysForEmail(email) { return [...passkeys.values()].filter((r) => r.email === email).map((r) => ({ ...r })); },
    async passkeyById(credentialId) { const r = passkeys.get(credentialId); return r ? { ...r } : null; },
    async addPasskey(record) { passkeys.set(record.credentialId, { ...record }); },
    async deletePasskey(email, credentialId) { if (passkeys.get(credentialId)?.email === email) passkeys.delete(credentialId); },
    async touchPasskey(credentialId, signCount, now) { const r = passkeys.get(credentialId); if (r) { r.signCount = signCount; r.lastUsedAt = now; } },
    async createPasskeyChallenge(r) { passkeyChallenges.set(r.challengeHash, { purpose: r.purpose, email: r.email, expiresAt: r.expiresAt }); },
    async takePasskeyChallenge(challengeHash, purpose, email, nowMs) {
      const c = passkeyChallenges.get(challengeHash);
      if (!c) return false;
      passkeyChallenges.delete(challengeHash);
      return c.purpose === purpose && c.expiresAt > nowMs && (c.email === null || c.email === email);
    },
    async prune(nowMs) {
      for (const [hash, c] of passkeyChallenges) if (c.expiresAt <= nowMs) passkeyChallenges.delete(hash);
      for (const [hash, t] of tokens) if (t.expiresAt <= nowMs) tokens.delete(hash);
      for (const [hash, s] of sessions) if (s.expiresAt <= nowMs) sessions.delete(hash);
      const cutoff = new Date(nowMs - UNVERIFIED_ACCOUNT_TTL_MS).toISOString();
      const withGrant = new Set([...tokens.values()].map((t) => t.email));
      for (const [email, a] of accounts) if (a.verifiedAt === null && a.createdAt < cutoff && !withGrant.has(email)) accounts.delete(email);
    },
  };
  return store;
}
