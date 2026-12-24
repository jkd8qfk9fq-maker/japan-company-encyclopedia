-- Passkeys (WebAuthn): a reader who signed in by mail may register this device's Face ID /
-- fingerprint, so later sign-ins need no mail. Only the public key is stored; the private key
-- and the biometric never leave the device. The mailed link/code remain the fallback and the
-- recovery path. Challenges are single-use and live five minutes; only their hash is kept.
CREATE TABLE IF NOT EXISTS account_passkeys (
  credential_id TEXT PRIMARY KEY,   -- base64url credential id
  email TEXT NOT NULL,
  public_key_jwk TEXT NOT NULL,     -- public half only
  alg INTEGER NOT NULL,             -- COSE alg: -7 ES256 / -257 RS256
  sign_count INTEGER NOT NULL DEFAULT 0,
  transports TEXT,
  label TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_used_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_account_passkeys_email ON account_passkeys (email);
CREATE TABLE IF NOT EXISTS passkey_challenges (
  challenge_hash TEXT PRIMARY KEY,  -- sha256 of the challenge value
  purpose TEXT NOT NULL,            -- 'register' | 'auth'
  email TEXT,                       -- set for registration (signed-in reader), null for sign-in
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
