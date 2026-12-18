-- Account profiles and daily company view counts. The profile is what a signed-in reader chose to
-- say about themselves — every field optional, each held to an allowlist by the API — given with
-- consent (consent_at, stamped on every write) and deleted with the account. segment is one of
-- student / worker / other; target_industries is a JSON array of short strings.
CREATE TABLE IF NOT EXISTS account_profiles (
  email TEXT PRIMARY KEY,
  segment TEXT,
  university TEXT,
  faculty TEXT,
  grade TEXT,
  graduation_year INTEGER,
  target_industries TEXT,
  industry TEXT,
  job_type TEXT,
  age_band TEXT,
  consent_at TEXT,
  updated_at TEXT
);
-- Views per JST day, company and segment (a profile's segment, or 'guest'): a count only. No
-- address, IP or session is stored, so a row can never be traced back to a reader.
CREATE TABLE IF NOT EXISTS page_view_daily (
  day TEXT NOT NULL,
  company_id TEXT NOT NULL,
  segment TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, company_id, segment)
);
