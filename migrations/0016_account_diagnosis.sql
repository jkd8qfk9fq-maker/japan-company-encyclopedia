-- 企業タイプ診断の保存 (2026-12-28): a signed-in reader who explicitly consented on the
-- diagnosis site keeps their results (answer codes, type, axes, close industries) on the
-- account, so the encyclopedia can show their type and, only with the separate
-- diagnosis-personalization consent, optimise reading around their interests.
CREATE TABLE IF NOT EXISTS account_diagnosis (
  email TEXT PRIMARY KEY,
  record TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
