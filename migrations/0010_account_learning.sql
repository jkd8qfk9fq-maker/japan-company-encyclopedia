-- Account learning progress (JCE-276): the micro-lesson record of a signed-in reader whose account
-- holds an active plan — answers by question id (the chosen option id, whether it was correct, and
-- the day), finished lessons, the review queue's schedule, the concept layer's practice facts and
-- the sector tracks' start/completion days (src/lib/storage/stores.ts MicroProgress). Keyed by the
-- account's e-mail address so the same progress meets them on every device. One row per account,
-- the whole record as JSON: question/lesson/concept/track ids, option ids, dates and counts only —
-- no free text, never what was read. The browser's own copy stays in localStorage as before; this
-- row is the meeting point the entitled browsers reconcile with (union on /learn and the マイページ,
-- a full replace on every write while entitled).
CREATE TABLE IF NOT EXISTS account_learning (
  email TEXT PRIMARY KEY,       -- the account key: the reader's e-mail address, lowercased
  record TEXT NOT NULL,         -- the settled record as JSON (see settleLearning in worker/accounts/api.ts)
  updated_at TEXT NOT NULL
);
