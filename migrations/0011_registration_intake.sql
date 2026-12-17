-- Registration intake (JCE-300): the free e-mail registration's receiving record. Until now an
-- account row carried only the address and two timestamps, created when a login mail was merely
-- requested — so "registered" could not be told from "asked once and never came back", and neither
-- the route in nor the consent given was on record. These columns are the intake ledger:
-- source (which door the first request came through, allowlisted in the API), the consent given
-- at that request and the terms/privacy version it was given under, verified_at (the first time
-- a mailed link or code was actually proven — the moment registration completes), and
-- last_login_at. Existing rows keep NULLs: nothing is backfilled or guessed about the past.
ALTER TABLE accounts ADD COLUMN source TEXT;
ALTER TABLE accounts ADD COLUMN consent_at TEXT;
ALTER TABLE accounts ADD COLUMN consent_version TEXT;
ALTER TABLE accounts ADD COLUMN verified_at TEXT;
ALTER TABLE accounts ADD COLUMN last_login_at TEXT;
