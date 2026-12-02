/** Where accounts live (JCE-173): D1 in production, memory in tests. Tokens and sessions are hashes only. */

export interface AccountStore {
  /** Creates the account row the first time an address asks for a link; later calls only touch updated_at. */
  ensureAccount(email: string, now: string): Promise<void>;
  /** Records a fresh login token, replacing any still-unused ones for the address (one live link at a time). */
  createLoginToken(row: { tokenHash: string; email: string; expiresAt: number; now: string }): Promise<void>;
  /** Removes a login token (the mail could not be sent, so the link must not work). */
  removeLoginToken(tokenHash: string): Promise<void>;
  /**
   * Opens a login link: returns its address the first time an unexpired token is presented, and marks it
   * used in the same statement, so a second opening — or an expired one — returns null.
   */
  takeLoginToken(tokenHash: string, nowMs: number, now: string): Promise<string | null>;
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
  /** Drops expired login tokens and sessions. Opportunistic housekeeping, run on login requests. */
  prune(nowMs: number): Promise<void>;
}

type D1Like = {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      run(): Promise<unknown>;
      first<T>(): Promise<T | null>;
      all<T>(): Promise<{ results: T[] }>;
    };
  };
};

export function d1AccountStore(db: D1Like): AccountStore {
  return {
    async ensureAccount(email, now) {
      await db
        .prepare("INSERT INTO accounts (email, created_at, updated_at) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET updated_at = excluded.updated_at")
        .bind(email, now, now)
        .run();
    },
    async createLoginToken(r) {
      await db.prepare("DELETE FROM login_tokens WHERE email = ? AND used_at IS NULL").bind(r.email).run();
      await db
        .prepare("INSERT INTO login_tokens (token_hash, email, expires_at, used_at, created_at) VALUES (?, ?, ?, NULL, ?)")
        .bind(r.tokenHash, r.email, r.expiresAt, r.now)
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
    async prune(nowMs) {
      await db.prepare("DELETE FROM login_tokens WHERE expires_at <= ?").bind(nowMs).run();
      await db.prepare("DELETE FROM account_sessions WHERE expires_at <= ?").bind(nowMs).run();
    },
  };
}

/** The same contract in memory, for tests. */
export function memoryAccountStore() {
  const accounts = new Set<string>();
  const tokens = new Map<string, { email: string; expiresAt: number; usedAt: string | null }>();
  const sessions = new Map<string, { email: string; expiresAt: number }>();
  const codes = new Map<string, Set<string>>();
  const favorites = new Map<string, string[]>();
  const store: AccountStore & { accounts: typeof accounts; tokens: typeof tokens; sessions: typeof sessions; codes: typeof codes; favorites: typeof favorites } = {
    accounts,
    tokens,
    sessions,
    codes,
    favorites,
    async ensureAccount(email) {
      accounts.add(email);
    },
    async createLoginToken(r) {
      for (const [hash, t] of tokens) if (t.email === r.email && t.usedAt === null) tokens.delete(hash);
      tokens.set(r.tokenHash, { email: r.email, expiresAt: r.expiresAt, usedAt: null });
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
    async prune(nowMs) {
      for (const [hash, t] of tokens) if (t.expiresAt <= nowMs) tokens.delete(hash);
      for (const [hash, s] of sessions) if (s.expiresAt <= nowMs) sessions.delete(hash);
    },
  };
  return store;
}
