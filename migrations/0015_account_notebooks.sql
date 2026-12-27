-- 分析ノート on the account (JCE-445). Two tables with two different consents behind them:
-- `account_notebooks` is the reader's private copy, written only after they switched saving on;
-- `notebook_shares` is what they agreed to show to whoever has the link — a copy made at that moment,
-- so a later edit never becomes public by itself. Deleting the registration deletes both.
CREATE TABLE IF NOT EXISTS account_notebooks (
  email TEXT NOT NULL,          -- the account key, lowercased
  id TEXT NOT NULL,             -- the notebook's own id
  record TEXT NOT NULL,         -- the notebook as JSON (src/lib/notebook.ts parseNotebook)
  version INTEGER NOT NULL,     -- raised by every write; a write must name the one it was based on
  PRIMARY KEY (email, id)
);
CREATE TABLE IF NOT EXISTS notebook_shares (
  token TEXT PRIMARY KEY,       -- 256 random bits; the link is the only way in
  email TEXT NOT NULL,          -- the owner; never sent to a reader of the link
  notebook_id TEXT NOT NULL,
  record TEXT NOT NULL,         -- the copy the owner agreed to show
  whole INTEGER NOT NULL,       -- 1: notes and materials are in it
  consent_at TEXT NOT NULL,     -- when they agreed to show this copy
  UNIQUE (email, notebook_id)
);
