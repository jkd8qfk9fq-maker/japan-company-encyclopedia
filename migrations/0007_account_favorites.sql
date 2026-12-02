-- Account favorites (JCE-174): the followed companies of a signed-in reader whose account holds an
-- active plan, keyed by the account's e-mail address so the same list meets them on every device.
-- Only company ids and their order — the list is a reading list, never a portfolio: no quantities,
-- no prices, no dates of purchase. The browser's own copy stays in localStorage as before; this
-- table is the meeting point the entitled browsers reconcile with (union on the マイページ, a full
-- replace on every follow/unfollow while entitled).
CREATE TABLE IF NOT EXISTS account_favorites (
  email TEXT NOT NULL,          -- the account key: the reader's e-mail address, lowercased
  company_id TEXT NOT NULL,     -- the company's kebab-case id, as the browser's store holds it
  seq INTEGER NOT NULL,         -- the list's order (newest first, as the browser keeps it)
  updated_at TEXT NOT NULL,
  PRIMARY KEY (email, company_id)
);
CREATE INDEX IF NOT EXISTS idx_account_favorites_email_seq ON account_favorites (email, seq);
