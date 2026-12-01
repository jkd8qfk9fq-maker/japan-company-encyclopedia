-- Accounts (JCE-173): signing in by e-mail (a mailed one-time link, no password) so the entitlement
-- judgement can key on the reader's subscription state instead of only on a purchase code held by
-- one browser. The account key is the e-mail address itself, lowercased. Tokens and session ids are
-- stored only as SHA-256 hashes; the values themselves travel once, in the mail and the cookie.
CREATE TABLE IF NOT EXISTS accounts (
  email TEXT PRIMARY KEY,       -- the account key: the reader's e-mail address, lowercased
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS login_tokens (
  token_hash TEXT PRIMARY KEY,  -- sha256 of the mailed token; the token itself is never stored
  email TEXT NOT NULL,
  expires_at INTEGER NOT NULL,  -- ms since the epoch; a link lives 30 minutes
  used_at TEXT,                 -- set when the link is opened; a token works once
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS account_sessions (
  session_hash TEXT PRIMARY KEY, -- sha256 of the session cookie value
  email TEXT NOT NULL,
  expires_at INTEGER NOT NULL,   -- ms since the epoch; a session lives 30 days
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS account_codes (
  email TEXT NOT NULL,
  code TEXT NOT NULL,            -- a purchase code the signed-in reader bound to this account (stage 2)
  bound_at TEXT NOT NULL,
  PRIMARY KEY (email, code)
);
CREATE INDEX IF NOT EXISTS idx_login_tokens_email ON login_tokens (email);
CREATE INDEX IF NOT EXISTS idx_account_sessions_email ON account_sessions (email);
CREATE INDEX IF NOT EXISTS idx_entitlements_email ON entitlements (email);
