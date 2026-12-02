-- Account collection (JCE-175): the discovery collection record of a signed-in reader whose account
-- holds an active plan — the companies met in DISCOVER, the days they explored, their daily-quiz
-- answers and their explore count, the raw records the streak and the achievements are computed
-- from (src/lib/streak.ts, src/lib/achievements.ts). Keyed by the account's e-mail address so the
-- same record meets them on every device. One row per account, the whole record as JSON: ids,
-- dates, answers and a count only — never what was read. The browser's own copy stays in
-- localStorage as before; this row is the meeting point the entitled browsers reconcile with
-- (union on the collection page, a full replace on every write while entitled).
CREATE TABLE IF NOT EXISTS account_collection (
  email TEXT PRIMARY KEY,       -- the account key: the reader's e-mail address, lowercased
  record TEXT NOT NULL,         -- the settled record as JSON (see settleCollection in worker/accounts/api.ts)
  updated_at TEXT NOT NULL
);
