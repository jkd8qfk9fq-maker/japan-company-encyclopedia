-- Login codes (JCE-177): the mailed sign-in link opens in whatever browser reads the mail, and a
-- home-screen app's storage is separate from that browser's (on iOS there is no way at all to route
-- an outside link into the app), so the same mail also carries a six-digit code the reader types
-- into the very screen they want to sign in on. The code rides the same login_tokens row as the
-- link — one grant per address, one use, the same 30 minutes — and only its hash is stored, keyed
-- with the address so the stored value is never a bare six-digit dictionary entry. code_attempts
-- counts the wrong tries against the grant; the fifth kills the code (the link in the same mail
-- keeps working). Rows mailed before this migration carry no code (code_hash IS NULL) and simply
-- have nothing to type.
ALTER TABLE login_tokens ADD COLUMN code_hash TEXT;
ALTER TABLE login_tokens ADD COLUMN code_attempts INTEGER NOT NULL DEFAULT 0;
