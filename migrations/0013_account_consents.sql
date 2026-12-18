-- Purpose-separated consents (JCE-313). One row per reader and purpose: the essential
-- registration/login use, the optional profile storage and aggregate analysis, and the
-- optional sharing of profile attributes / reading tendencies with other companies.
-- E-mail addresses and names are never a sharing item; this table only records the choice,
-- the wording version it was made under, and when. Withdrawing flips granted to 0 — the row
-- stays as the record of the withdrawal until the account itself is deleted.
CREATE TABLE IF NOT EXISTS account_consents (
  email TEXT NOT NULL,
  purpose TEXT NOT NULL,
  granted INTEGER NOT NULL,
  version TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (email, purpose)
);
