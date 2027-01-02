# Decisions

Why the product is the way it is. Newest last. A decision that departs from the master
specification says so and says why.

---

### JCE-001 · 2026-09-13 · Accepted (operator)
**A separate project, not part of VALLE.** The specification differs from VALLE in subject, form,
stack and data source. Recorded on the VALLE side as D-040 in
`../company-data-platform/docs/VALLE_DECISIONS.md`.

### JCE-002 · 2026-09-13 · Accepted (operator)
**Seed with a few companies verified against primary sources, not ~100 written quickly.**
Specification §67 targets ~100 companies. Every entry is a set of factual claims; writing 100 from
memory would be fabrication. The first five are Toyota, Sony Group, Nintendo, Mitsubishi
Corporation and Tokyo Electron — chosen because their business structures have very different
shapes (flat segments, many segments, a single segment, a trading company, a B2B equipment maker),
which tests the claim that the structure component handles company-specific shapes.
Procedure: `docs/research-protocol.md`. Evidence: `docs/research/<id>.md`.

### JCE-003 · 2026-09-13 · Accepted — departs from spec §22
**Revenue and net income share one chart with ONE zero-based y-axis, not two.**
The spec allows a dual axis "when necessary". It is not necessary: both series are yen, and on a
shared axis the net-income column is readable at every company tested. It would also be harmful —
two scales let net income be stretched to any height, showing a beginner a profit margin that does
not exist. On one axis, the gap between the columns IS the thing worth understanding.
Geometry is unit-tested (`tests/financial-chart-geometry.test.ts`). Palette validated for both
themes with the dataviz checker (CVD ΔE 25.6 light / 16.2 dark).

### JCE-004 · 2026-09-13 · Accepted — departs from spec §17 in mechanism, not intent
**The company page "tabs" are a sticky section navigation over one continuous page, not panels
that hide content.** The page is ordered the way understanding deepens (3 s → 30 s → 3 min →
10 min), so scrolling is the progression. Hidden panels would break in-page search, make an
offline-saved page partial, and hide content from the 3-second-to-10-minute path. The bar looks and
behaves like tabs (sticky, horizontally scrollable on phones, active state follows scroll).

### JCE-005 · 2026-09-13 · Accepted
**The business structure picks its layout from what fits.** 2–4 top-level businesses: a top-down
tree (as in the spec's Toyota drawing) on wide screens, a left-rail tree on phones. 5+ businesses
(e.g. a trading company's groups): the left-rail tree everywhere. The shape always comes from the
data; nothing pads a flat structure to look fuller, and children appear only where the company
itself describes sub-businesses.

### JCE-006 · 2026-09-13 · Accepted
**Type extensions beyond the spec's data model**, each to keep absence and provenance honest:
`Source.id` + per-section `sourceIds`; `revenue`/`netIncome` as `number | null` (not optional);
verbatim `revenueLabel`/`netIncomeLabel` (営業収益, 売上収益, 収益 are not all "売上高");
`accountingStandard` per year; `listings[]` (Toyota is listed in Tokyo and Nagoya); `status` with
`needs-attention` notes; `revisions[]`. `entertainment` was added to the industry taxonomy — games
have no honest home in the spec's list.

### JCE-007 · 2026-09-13 · Accepted
**Business model is a vertical five-step flow at every width.** Five side-by-side columns were
built and rejected after viewing the rendered page: at desktop width each column held about eight
Japanese characters per line.

### JCE-008 · 2026-09-14 · RESOLVED 2026-09-15 (operator) — see JCE-015
**Reports do not reach anyone yet.** Spec §46–47 and §54 describe reports flowing to admin. With
static data and no server, a report can only be saved in the reader's localStorage, where no editor
will ever see it. The form says so plainly rather than pretending it was sent.
Delivering reports needs a server-side store, which has **recurring cost** — an operator decision.
Options: (a) a hosted database or form backend; (b) a repository issue per report via a serverless
function (no database, needs a token and a repository); (c) email via a transactional mail service.

### JCE-009 · 2026-09-14 · RESOLVED 2026-09-15 (operator): git-based
**Admin corrections cannot reach readers without a persistence decision.** Spec §48–51 describes an
admin editor whose corrections appear to everyone with revision history. Content is static modules
today, so an in-browser editor could only change the editor's own copy — a correction that looks
published but is not. That would be worse than no admin. Two honest paths:
(a) **git-based**: admin edits produce a commit / pull request against `src/data/`; publishing is a
deploy; revision history is git plus the `revisions` field. No running cost beyond hosting.
(b) **database-backed**: content moves behind the existing repository interfaces into a hosted
database; admin writes to it directly. Recurring cost, plus authentication for `/admin`.
Until decided, no admin editor is built. The repository interfaces already isolate the UI from
either choice.

### JCE-010 · 2026-09-14 · Recorded for Phase 6
**Automatic AI publication (spec §52) is the operator's decision for this product, and it is
different from VALLE's.** What this codebase already provides so that it can be done safely:
per-section sources, explicit nulls, `needs-attention` status with notes, a data integrity suite
that rejects unsourced sections, and revision history. The research agents that produced the seed
entries each caught and removed their own unsupported claims on re-check — evidence that a
self-verification pass is necessary, not optional, before anything is published automatically.

### JCE-011 · 2026-09-14 · Accepted — responds to independent review F-07
**The company hero follows the spec's own order (§18): name, official name, one sentence, structure.**
Code, market, industries and actions moved below the structure; the wordmark shrank (more for long
names). Measured afterwards in fresh browser contexts: the structure starts at 430–448px on desktop and
~430px at 390×844; at 1280×800 all first-level businesses are above the fold for three of five companies,
3 of 6 for Sony Group and 4 of 7 for Mitsubishi Corporation. The measurement also exposed that every
company page had been opening scrolled 180–490px down (the section tab bar called `scrollIntoView`); fixed.

### JCE-012 · 2026-09-14 · Accepted — responds to independent review F-01
**Revenue and net income each carry their scope when either changes across the series.** Sony's net
income includes the discontinued financial business in every year while its revenue excludes it from
2024年3月期, so for those years the gap between the columns is not a margin. `netIncomeBasis` is required
on every year whenever `revenueBasis` is set, and the page says in body text which years' columns
measure different perimeters. Plotting continuing-operations net income instead was rejected: the 有報's
five-year table does not print it for every year, so the series would mix sources.

### JCE-013 · 2026-09-14 · Accepted — responds to independent review F-05 and P3-2 (admin part superseded by JCE-015)
**Two fail-closed guards for production builds.** `/admin` returned 404 unless `ENABLE_ADMIN=true`
(it had no authentication; replaced by password login in JCE-015), and a production build throws without `SITE_URL` rather than publish
localhost canonical URLs, sitemap and robots. Both follow the principle already used for data: an unset
precondition stops the build instead of producing something that looks right and is not.

### JCE-014 · 2026-09-15 · Accepted — departs from spec §25's example chain
**In a chain industry, equipment and materials are drawn beside the chain, not inside it.**
The spec's example is 設計 → 製造装置 → 材料 → 製造 → パッケージ → 最終製品. The authoritative source used
(経済産業省「半導体に係る安定供給確保を図るための取組方針」, 2025 revision) splits making a semiconductor into
設計・前工程・後工程 and describes 製造装置・部素材・原料 as what that manufacturing needs — not as steps that
follow design. Arrows through them would teach an order that does not exist. `IndustryCategory.role`
(`stage` | `input`) now distinguishes the two; stages are drawn in sequence, inputs under
「工程を支える産業」. Tokyo Electron is placed in 製造装置; Sony Group in 設計, 前工程 and 後工程, with its
outsourced logic wafer recorded in the research log.

### JCE-015 · 2026-09-15 · Accepted (operator) — resolves JCE-008 and JCE-009
**Readers' reports are stored on the server and read in a password-protected admin. Corrections are git-based.**

The operator is the only editor, and the site is meant for other readers too. First instinct was to keep
reports in the reader's localStorage and have the form say they reached the editor; that would have been
true only for reports the operator filed on their own device, and false for every other reader. Instead:

- **Storage.** `POST` via a Server Action → Postgres (`DATABASE_URL`; schema in `db/migrations/`).
  Development without a database uses `.data/content-reports.json` (gitignored). Production without a
  database refuses the report and tells the reader so — nothing is "received" into a place nobody reads.
- **Only now may the form say 「編集者に届きました」**, because it is true.
- **Abuse.** Every field goes through `validateReportInput` (the only gate; the form's checks are
  convenience). Page paths are rebuilt from the validated company id, never taken from the post. A hidden
  honeypot field; 10 reports per sender per hour, keyed by an HMAC of the client address — the address itself
  is never stored. The database repeats the validation as CHECK constraints.
- **Admin authentication.** One password (the operator), scrypt-hashed; a stateless HMAC session cookie
  `admin-session` (HttpOnly, SameSite=Lax, path `/admin`, 12 h). `requireAdmin()` runs in the protected
  layout AND in every admin Server Action, because actions are reachable by direct POST. Missing settings
  close the admin. Login attempts are throttled in memory — best effort on serverless; the password length
  (≥ 12, enforced by the hash script) and scrypt cost are the real defence. Admin routes are forced dynamic:
  an early return without reading the cookie had let the build prerender them.
- **Hash format uses ":" not "$".** Next.js expands `$NAME` in .env files; a `$`-separated hash was
  silently corrupted and the right password never matched. Found by the end-to-end test, now pinned by a unit
  test.
- **Corrections (JCE-009 → git-based).** Admin corrections will be produced as changes to `src/data/` with a
  `Revision` appended, published by deploying. Not yet built.
- **Removed:** the `content-reports` localStorage key (spec §42) — superseded by server storage.
- **Verified end to end** (dev server, real browser): unauthenticated `/admin` → login; report submitted
  and confirmed; wrong password rejected; login; report listed; status changed; logout re-locks. Production
  build without settings: admin closed, report refused with a visible message, no confirmation shown.

### JCE-016 · 2026-09-15 · Accepted (operator) — Git-Based Correction System
**Corrections are made locally in the admin editor and published through git. Production never writes content.**

Operator specification of 2026-09-15: local admin editing + git; no GitHub API or pull requests from
production yet; zero cost and operationally simple; the repository is the source of truth.

- **Content is JSON** (`src/data/**/*.json`), because the editor must rewrite it safely and a TypeScript module
  with comments cannot be rewritten without losing them. The conversion was proven lossless (every committed
  TS value deep-equals its JSON), and every comment moved verbatim into the entry's research log.
- **zod** (the one added dependency) parses every file at load — a malformed file fails the build — and every
  save. Strict objects make an unknown key an error. Compile-time assertions keep the schemas and
  `src/types/` in agreement; a planted drift was observed failing the typecheck.
- **Revisions are records**, the spec's type {id, targetType, targetId, changedAt, reason, summary, before,
  after}, one file each in `src/data/revisions/` — separate from the content they describe, so an entry
  cannot rewrite its own history, and one file maps to one database row later. Embedded histories were
  migrated to `*-initial` records.
- **The save path** (`src/lib/content/content-store.ts`) refuses: a file changed since the editor loaded it;
  anything failing the schema or the shared integrity rules (`src/lib/content/integrity.ts`, also run by the
  tests); no change; no summary or reason; a removed source without explicit confirmation; removing a source
  a section still cites. It writes the revision before the content and keeps key order so the git diff is
  the change alone. It never runs git.
- **Editing is local only**: NODE_ENV=development, not Vercel, not CONTENT_EDITING=off. Production /admin
  offers login, reports, report details, source review, correction notes (`admin_note`, migration 0002) and
  revision history — read-only for content.
- **Report and revision stay separate.** The correction note on a report is where the link is written down.
- **Statuses**: 未対応 → 調査中 → 解決済み as specified, plus 対応不要 for reports that turn out not to be errors
  (and spam), so they leave the queue without being marked "resolved".
- **Naming**: JSON property names stay camelCase, matching the spec's own TypeScript types (`targetType`,
  `changedAt`); kebab-case applies to ids, file names, routes and storage keys.
- **Scope**: companies and terms are editable (spec §5). Industry pages are corrected by hand plus a revision
  file until an industry editor is needed.
- **Verified in a real browser**: 百万円 input 1695345 saved as 1695345000000; review showed only 財務;
  the git diff was two lines (value and updatedAt); the revision held before/after; the test change was
  restored. Report detail: note persisted, status 対応不要 removed it from the active queue.
- **Future** (not built, by decision): production admin → GitHub pull request → review → merge → deploy.
  `ContentStore` is the seam where a pull-request writer would replace the file writer.

### JCE-017 · 2026-10-11 · Accepted (operator) — Front page redesigned after a design reference

The operator supplied a reference image for the front page and asked for it to be built first, leaving out what
the site does not have. What changed, and what was deliberately left out:

- **Built**: header (name with a 朱 rule, tagline, nav, search field, settings), a hero band with search, search
  examples and three facts (listed companies, industries, primary sources), and three columns — industries as a
  starting point; companies with latest revenue, net income and a five-year chart; a reading list and the most
  recently updated companies. Server Components throughout; the search fields are plain GET forms to `/search?q=`.
- **Left out because the site has no such thing**: market-cap and fiscal-year filters, the compare tool, company
  logos, the saved-companies link in the header (saved companies still show on the page when there are any), the
  market-wide revenue chart, the "popular keywords" label (there is no usage data — shown as "検索例"), and the
  reference's explainer articles (replaced by the existing features, or the glossary when there are none).
- **Departure from the palette rule** ("one accent: 藍"): a small 朱 (`--seal`) rule marks the site name, section
  titles and the active nav item, as in the reference. It is a marker only — never a state, never gain/loss,
  never text or a fill behind text.
- **Invariant 4 is kept**: revenue and net income appear only on the three cards, in context with their chart and
  fiscal year; no ratios, no rankings, no change figures. The cards are headed 「解説つきの企業」: published pages
  with at least four complete years, largest latest revenue first — the order only picks which three to show
  (`src/lib/home.ts`, tested).
- **Header height** 3.5rem → 4.25rem (`--header-height`); desktop nav labels 企業を探す / 業界から探す / 特集 / 用語集.

### JCE-018 · 2026-10-16 · Accepted (operator) — Gradual release, and automatic financial updates

Follows the operator's answers of 2026-10-16 to the release proposal. The repository stays the source of truth
(option A); problems are reported as they come up.

- **Release line.** Only `published` companies are public: 184 at the first release. `figures-only` and
  `needs-attention` entries stay in the repository and the admin editor but have no page — not listed, not
  searched, not in the sitemap, not linked from another company, and their URL is a 404. Promoting an entry to
  `published` releases it; nothing else changes. Implemented once, in the repository layer (`src/lib/release.ts`;
  `companyRepository.list/get/getMany/listByIndustry` are the public view, `listAll/getAny` the admin's).
- **Sharing.** Company pages carry X, copy-link and device share-sheet buttons (Instagram has no web share URL;
  its routes are the share sheet and a pasted link) and a `twitter:card`. Per-company share images are not built:
  they need a Japanese font file shipped with the app, which is a separate decision.
- **Wikipedia** stays a lead-finder only (`wikipedia-company-search`): never a source, never written into
  `src/data/`. Invariant 3 and the `finalize.mjs` / `npm test` checks are unchanged.
- **Financial figures update automatically; prose never does.** `scripts/pipeline/refresh-financials.mjs`
  (`npm run content:refresh-financials -- --all --apply`) finds registered companies whose newest 有価証券報告書
  has a later fiscal year end than the newest year in their `financials` — decided from the entry alone, so a
  manual run and CI agree and `pipeline/state` is not needed (it only remembers what a person already looked at).
  It reads the new year from EDINET and adds it to `financials` with the filing as a new source and a Revision;
  the oldest year leaves so the five-year window holds. Rows already registered, prose and status are untouched,
  so a published page stays published. It writes only if verify-financials, the schema/integrity rules and the
  integrity suite pass (and puts everything back if the suite fails). It HOLDS — not an error — when the new
  filing prints a different value for a registered year (a restatement), changes the year end, has an irregular
  period, mixes accounting standards, or the source id clashes. A company whose evidence cannot be fetched or
  whose result fails verification FAILS the run (exit 1); a day of the EDINET index that cannot be vouched for
  fails the whole run. Nothing it cannot read is filled in (invariant 1). It never runs git: the operator reviews
  `npm run content:diff` and commits (invariant 9). `--rehearse <id>` re-derives a company's newest registered
  year from EDINET without writing anything, to prove the path on real data. Default scope is the promoted tiers.
- **Scheduled detection (GitHub Actions, private repository).** `.github/workflows/refresh-financials.yml` runs
  every day at 07:00 JST, **detection only**: no `--apply`, no commit or push, a token with `contents: read`
  and nothing else, one secret (`EDINET_API_KEY`), and a check that `src/data` did not change. Candidates, holds
  and failures are in the job log, the job summary and the `refresh-report` artifact (30 days). A person applies an
  update locally, reviews the diff and commits. Issue notifications are deliberately not built yet; automatic
  writing, if ever, is a separate decision. `tests/refresh-workflow.test.ts` pins these properties.
- **Open.** "Quarterly" is not modelled: EDINET carries one 有価証券報告書 a year, which the schema stores, so a
  daily scan picks each one up as it is filed. Figures from 決算短信 or 半期報告書 would need a schema decision.
  EDINET's terms of use for scheduled API access are still to be confirmed (continuous-update-decisions B-6).

### JCE-019 · 2026-10-16 · Accepted (operator) — Release review, and an operator-only draft console

Before the first push, what the site would show readers was reviewed on a production build of the publication set (not
only on the repository), and a place was added where operators can see unreleased entries before releasing them.

- **What was checked.** Every prerendered page, RSC payload and client chunk of the build was scanned for unreleased
  companies, review notes, working-process wording, local paths and settings; the served site was probed (unreleased
  pages, admin, search, sitemap, listings); and the 184 published entries were scanned for process wording and
  unfinished markers. Found: nothing of an unreleased entry reaches readers (404s, sitemap and search index hold the
  184 released companies only, no client chunk carries company data) — and one defect: prose in published entries
  linked to registered-but-unreleased companies, which was a 404. `RichText` now links a company or industry only if
  its page exists, and leaves the label as plain text otherwise (`withoutUnavailableLinks`, tested).
- **Left as it is, on purpose.** Industry pages without a researched explanation say 「解説は準備中」 (18 of 19 pages):
  it is an honest placeholder and the page is the way to browse released companies by industry. The admin editor's
  client code is in the public JavaScript chunks; it carries no data, and every admin page and action checks the session.
- **The draft console.** `/admin/drafts` lists every entry without a public page (要確認 / 数値のみ), with a search and
  paging, and `/admin/drafts/<id>` previews one with the component that renders the public page (`CompanyView`), under
  a banner that says what is still missing. It is under `/admin`: `requireAdmin` guards it, the session cookie exists
  only on `/admin`, it is `noindex`, never prerendered, and nothing on the public site links to it. A draft is shown as
  readers would see it today, so a link to a company that is not released is plain text there too.
- **Readiness** (`releaseReadiness`) is the integrity rules applied to the entry as if it were `published`, plus its open
  review notes. It decides nothing; it says what stands between the entry and the public site.
- **Releasing one at a time.** Preview in the console → in the local editor set the state to 公開 (a Revision is
  written) → `npm run content:check` → commit and push → the site is rebuilt and shows the released companies only.
  Production still writes no content (JCE-016); releasing is a commit.

### JCE-020 · 2026-10-17 · Accepted (operator) — EDINET change detection made dependable

The first Actions run failed on 「日次索引 1 日（2026-10-16）を確認できず」. Cause, established by reading EDINET's answers:
`processDateTime` is the time of EDINET's nightly batch (0:00–0:06 JST, the same value for every day), and a day is final only
once a batch has run on a LATER date — so the index for "yesterday" is not final between midnight and the batch.
- `ensureIndexCache` now returns why each day is unresolved (`reasons`: not final, key missing, key refused, rate limit,
  server error, network error, EDINET's own message) and can wait for what waiting can fix (`waitForFinalMs`, polling).
  `refresh-financials` waits up to 10 minutes (`--wait-final`); other callers keep the old behaviour.
- A missing or refused key stops the run at once, for every remaining day, without more requests. EDINET reports a refused key
  as HTTP 200 with a body `{"StatusCode": 401, "message": …}` (no `metadata`); that is now recognised.
- Every message and report passes through `scrubSecrets`: the key, and any `Subscription-Key=…`, never reaches a log,
  the job summary or the report artifact. Network failures are reported by their error code only.
- Consecutive days with the same reason are shown as one line (`groupReasons`).

### JCE-021 · 2026-10-17 · Accepted (operator) — Listing status, industry and new listings from the EDINET code list

The EDINET code list (EDINETコードリスト, one 0.6 MB file, updated daily) gives every filer's 上場区分, 提出者業種 (33 industries)
and securities code. `scripts/pipeline/sync-listing.mjs` reads it and reports how it differs from the project.
- **Terms of use (EDINET 利用規約, WZEK0030, read 2026-10-17).** Content may be used under 公共データ利用規約 (PDL 1.0): name the
  source; say that a processed result is edited, and by whom. Machine retrieval from the website is prohibited except through the
  API or for content the API cannot give; the code list is not in the API and the terms do not mention it. Short-term bulk access
  is prohibited. So: the file is handed to the script (`--file`) by default; `--download` fetches it once, at most every 20 hours,
  and is not part of any scheduled job. **Still to confirm with the operator**: that this reading of the exception is acceptable.
- **Open (a requirement, not yet done): the site does not state the PDL 1.0 notice.** /about says facts rest on primary sources, but
  not that the data is edited and processed from EDINET by the operator. The wording needs the operator's name.
- **It reads, it does not act.** It writes only its own ledger `pipeline/listing.tsv` (with `--write`; refused if the list is
  malformed, short, or differs from the last ledger by more than 5%), never an entry, a state file or the universe. A difference —
  a registered company that is no longer listed, a new listing, a changed industry — is a report; acting on it is a reviewed step.
- First sync (list of 2026-10-16): 3,813 listed; 185 registered entries are not shown as listed (3 of them published or
  needs-attention: abalance, right-on, tryt); 106 listed companies have no entry (65 parked, 13 failed intake, 5 in the universe
  with no record, 23 new listings the universe has not seen).
- **Operator's decisions of 2026-10-17.** The code list is taken by hand (`--file`); `--download` is not to be scheduled; whether
  machine retrieval of content the API cannot give is allowed is held until the terms' reading is settled. The PDL 1.0 notice
  on /about waits for the operator's name; a proposal (position and wording, name still a placeholder) is in
  docs/source-terms.md, which also records the terms and what remains to do.


### JCE-022 · 2026-10-18 · Accepted (operator) — Registration autopilot, and one EDINET detector

Goal set by the operator: stop driving each company by hand. `scripts/pipeline/autopilot.mjs` (docs/auto-registration.md) takes a queue of
figures-only companies and does everything up to a review sheet; **registering stays a person's command** (`approve --confirm --hash`).
- **Programs do the work; a model writes two things.** Pre-checks, EDINET evidence, related-company candidates (names that are in the filing,
  with their listing status), number checks, source checks, schema/integrity, the writing rules, retries, state, the review sheet — programs.
  Group 1 (business structure, history) and group 2 (business model, industry, related companies) — a headless `claude -p` data-research
  agent (`ai-executor.mjs`; the operator's own login, a per-call and a total budget, no web tools unless asked, writes only to
  `pipeline/results`, never sees the EDINET key). Failed lines are repaired by sending the model only those lines (at most twice).
- **The operator's writing rules of 2026-10-17 became checks** (`prose-policy.mjs`, `check-policy.mjs`, and a gate in `finalize.mjs`): a
  one-sentence `businessModel.description`; the business, not the filing, is the subject; prose financial figures are revenue and net income only;
  a link needs an identity (name in the filing, listed per the EDINET code list) AND a relationship the filing states about that pair. They apply
  to new registrations; already-registered entries (written before the rules) are not rewritten and are not checked by `data-integrity`.
- **Nothing is registered or published by automation.** Production holds no queue (the files are local and git-ignored); `/admin/queue` is a
  read-only view; Actions and the site cannot register (pinned by tests). Approval needs `--confirm` and the sheet's content hash, so what was
  read is what is registered; a double registration is refused (`approve`, `finalize`, and the revision-id check).
- **One EDINET detector: the GitHub Actions workflow** (`refresh-financials.yml`, JCE-018). No Vercel cron, no second workflow, no site-side EDINET
  call (`tests/single-detector.test.ts`). The Postgres ledger/cron design of docs/continuous-update-plan.md is **not built**: the daily detection
  already covers the yearly update, and the registration queue is local. Revisit when the detection needs durable history.
- **Failure handling.** A rate limit or lost login pauses the whole queue without spending a company's attempt; any other failure costs an
  attempt (two per group), then holds that company with the reason; an unexpected exception holds only that company; a model that changed a
  file it must not touch holds the company and names the files; the run is single-instance (lock) and resumable (fragments and state are the memory).
- **Open.** Company sites are not collected automatically (their terms are unconfirmed, docs/source-terms.md); JPX is uninvestigated; relationship
  *content* (what the filing says about a pair) is read by a person on the review sheet; entries registered before the rules are not backfilled.

### JCE-023 · 2026-10-18 · Accepted (operator: "全て許可") — Autopilot judgements 1 and 2 decided; registration of the queue authorised

The operator authorised proceeding with the recommendations of docs/autopilot-decisions.md and with building companies.
- **Judgement 1 (company sites as sources): EDINET only.** `finalize.mjs` refuses a source on any other host unless the host is listed in
  `pipeline/source-allowlist.txt` (empty; a host is added after its terms of use have been read). Links that rested on a company's own pages
  (Sojitz→さくらインターネット, Suzuken→Welby, Obayashi→三菱地所) were removed from the queued entries with a line in each research log.
- **Judgement 2 (links to companies that are not listed): not linked.** A counterpart the EDINET code list does not show as 上場 is refused
  (`prose-policy.mjs` `not-in-ledger` / `not-listed` are errors); what the filing says about it goes to `warnings`
  (Idemitsu→富士石油, Daiwa House→住友電設 removed). G-FACTORY was removed from Hanwa's links (identity rested on the filing alone).
- **Judgement 3 (the 258 registered entries): not done.** It is a bulk change to pages that are already public and needs its own diff-first
  procedure (the standing rule for large data updates); it stays open in docs/autopilot-decisions.md.
- **Registration.** Queued companies are registered by the operator-authorised `approve`, after the program checks and my reading of each
  sheet's flags. Companies whose entry carries `needsReview` register as `needs-attention` (not public). Nothing is committed or pushed.

### JCE-026 · 2026-10-19 · Accepted (operator) — Company page redesign, stage 1: existing data only

The operator asked for a company page that is understood by looking — structure, flow, connections, history — and approved
stage 1 of the redesign plan (mockup: the "リデザイン案" canvas). Stage 1 changes presentation only.
- **No data change.** No new field, no schema change, nothing in `src/data`. What needs a field (revenue by segment and by
  region, a procurement step, event kinds, the business environment) is stage 2; the page does not draw a placeholder for it.
- **Order:** hero (name, one sentence, industries, structure, key facts) → 事業 → ビジネスモデル → つながり → 財務 → 歴史 → 業界 → 出典.
  Every section after the hero is drawn only when the entry has its data.
- **Key facts:** the latest year's revenue, net income and 従業員数 (operator's decision, 2026-10-19), with the filing's own labels and
  sources. Size only — no growth rate or ratio (invariant 4).
- **Connections map:** this entry's `relatedCompanies` plus released entries that name this company, turned around (being X's
  supplier makes X a customer; 関連会社 / その他の関係会社 become 出資元 / 出資先, since only the direction of ownership survives the
  inversion). Those inbound ties are listed separately, in the other company's words and with its sources. Unreleased companies
  are never drawn (no page to link to).
- **Business markers:** one swatch + number per top-level business, the same in the diagram and the list; colour never alone.
- **Photographs:** none on company pages (operator, 2026-10-19: the hero has no photo slot). Industry images belong to the
  industry map only, captioned as images with the photographer and Unsplash; not added until the photos can be fetched.
- **日経平均・TOPIX:** out of scope until the constituent lists' source and terms are confirmed.
- **Standard for every company (operator, 2026-10-19):** the design applies to all entries through the shared components
  and is the default for every future registration. Registration adds data only; CLAUDE.md says which fields fill which
  section. The industry map (the 産業マップ tab of `/industries`) aggregates `supplier` / `customer` ties of released companies.
- **Mockup layout (operator, 2026-10-19, "リデザイン案をできるだけそのまま"):** the page follows the approved canvas: hero
  with business chips and key facts, pill section navigation; 事業構造 = the structure diagram plus one card per business
  (first sentence of the entry's description + products; the full text folds open); the business model as a row of
  step cards (profit dark); a radial network beside a one-line-per-tie list (lanes on phones); revenue and net income
  as two bar charts, each on its own zero-based scale with values printed on the bars (the single-axis chart was
  replaced at the operator's request; the note under the charts says the scales differ); history as a horizontal
  timeline with the full year/出来事/意味 table folded below. Folding shortens nothing permanently: every sentence of
  the entry is still on the page. The mockup's segment share bar, procurement step and environment panel need data
  that does not exist yet and are not drawn.

### JCE-027 · 2026-10-20 · Accepted (operator) — Industries as one tabbed hub; phone tabs

- **Industries hub.** `/industries` is one page with tabs at every width: 業界一覧 (cards with the industry's companies
  and its trade lines) and 産業マップ (the industry map, folded in; `/industries/map` is gone). Each industry page is
  split into tabs: 仕組み / 企業 / つながり (the map's flows to and from that industry, company pair by pair) / 特集.
- **Phone tabs.** On a phone the company page shows one section at a time behind sideways-scrolling tabs, switched by
  tap or swipe; a link into a hidden section opens it. Every section is still server-rendered and in the document, and
  nothing is hidden until the script runs — offline and without JavaScript the page reads top to bottom as before.
  Wide screens keep the continuous page. This reverses the earlier "anchors, not panels" choice at the operator's request.
- **日経225・TOPIX: not built (operator, 2026-10-20).** The constituent lists are the providers' work: 日本経済新聞社
  requires a licence for business use and for providing index information to third parties, and JPX's reuse terms
  could not be read from the build environment. The prepared code (type, schema with a required `usageTerms`, a tab
  per index) was taken out before release and is in commit 95a51d2 for when the terms are confirmed.

### JCE-024 · 2026-10-19 · Accepted (operator) — Continuous pipeline: three layers, PRs for figures, all tiers, perspectives

The operator's answers to docs/continuous-pipeline-design.md §6, and the order of work (Phase 0 → master → metadata → figures → explanation).
- **Three layers by ownership, not by file.** `scripts/pipeline/ownership.mjs` names who may write each field: facts (identity, the five-year
  table) by programs that verify them; the explanation only through a person's approval; metadata alongside both. Automated writers
  (`refresh-financials`, `apply-amendment`) call `assertMachineWrite` before writing; `tests/field-ownership.test.ts` keeps the table complete.
- **Figures: GitHub Actions verifies and opens a pull request** when something changes; the site changes only when a person merges it.
  This is a change to JCE-016 ("no pull requests from production"): Actions is not the production server, writes nothing to `main`, and the
  pull request is the review step. The detection workflow keeps being the only scheduled EDINET caller.
- **All tiers are updated yearly**, figures-only included, with the existing checks; a failed fetch or check never removes good data.
- **New explanation fields**: growth strategy, competitive advantage, position in the industry — what the company itself discloses is kept
  apart from any analysis, each with its sources and the point in time it describes.
- **Approver: `YUGENQ`** for now, recorded so that individual approvers can be added later without changing the shape.
- **Financial table**: the page keeps showing the filing's six figures (commit d3a448e, 2026-09-21, at the operator's request). CLAUDE.md
  invariant 4 said "revenue and net income are the only financials", which was written before that change; it now says what the page shows,
  and that prose cites revenue and net income only.

### JCE-025 · 2026-10-19 · Accepted (operator) — An approval an AI ran is recorded as the AI's, never as the person's

Three companies registered on 2026-10-19 (tohoku-electric-power, sumitomo-forestry, nh-foods) carry a revision whose `approval` names
YUGENQ (kind operator), but Claude Code ran `autopilot approve`, reading the review hash with a script; no person read the sheets. The
basis was the operator's standing permission of 2026-10-18 (「全て許可します」), not a reading of each sheet.
- **The history is appended, not edited.** Each company gets a revision `<date>-company-<id>-approval-correction` with `corrects` (the
  revision it corrects), `before.approval` (as written) and `after.approval` (as it should read). `effectiveApproval`
  (src/lib/content/approvers.ts) reads the corrected one; `tests/data-integrity.test.ts` checks that a correction points at an earlier
  revision of the same content and that its `after.approval` is a valid approval.
- **Approver kind `agent`.** An agent's approval must carry `onBehalfOf` (the person whose authority it used) and `basis`; a person's must
  not. `src/data/approvers.json` lists `claude-code` (kind agent); it is never the default and never chosen with `--approver`.
- **Recorded mechanically.** `approve` run inside an AI agent (`CLAUDECODE=1`, or `JCE_AGENT=1`) records an agent approval on the default
  approver's authority (`scripts/pipeline/approvers.mjs` `approvalFor`). Only the operator running it is a formal approval.
- **Not decided here:** whether a proxy-approved entry may stay published until a formal approval, and the 16 companies registered on
  2026-10-18 the same way (their revisions predate the approval field and record no approver, so they state nothing false).

### JCE-028 · 2026-10-20 · Accepted (operator) — An AI proxy approval is enough to publish; it stays recorded as one

The operator decided that an explanation approved by an AI on the operator's authority may be published without a separate formal approval
(the question left open in JCE-025; numbered 028 because JCE-026 and JCE-027 were taken by the company-page work merged the same day). The release line is unchanged: `published` entries are public, whoever approved them.
- **The record keeps the difference.** An `approve` run by an AI is recorded as `approver.kind: "agent"` with `onBehalfOf` and `basis`
  (JCE-025); the admin revision pages show 「AI の代理承認」 or 「正式な承認」 (`approvalLabel` / `effectiveApproval`).
- **The 16 companies of 2026-10-18** got approval-correction revisions too (their revisions predate the approval field): the history now
  says, for all 19, that Claude Code ran `approve` on the standing permission of 2026-10-18. The original revisions are unchanged.
- **Dates are the system's** (same day): `accessedAt` is set by `finalize` from the evidence pack's build time as a JST date, and every date
  the pipeline writes or checks is a JST date — agents no longer write it (japan-tobacco and nippon-yusen were held by a UTC/JST mismatch).

### JCE-029 · 2026-10-22 · Accepted (operator) — Search suggests as you type; results in 50音順

- The header and front-page search fields suggest up to eight matches as you type (`SearchSuggest`), from
  `/search-index.json`, a static file built with the site and fetched only when a field is focused. Without JavaScript,
  or if the file cannot be fetched, the fields are the plain GET forms they were. The form now carries the base path,
  so it also works on the GitHub Pages preview.
- Order (suggestions and /search alike): an exact name or code first, then every match in 50音順 by Japanese
  collation of a sort key — the ひらがな reading for terms and industries (`INDUSTRY_LABELS.reading`), the name for
  companies and features. **Company names in kanji are not truly 50音順**: entries carry no reading, so a kanji name
  sorts by its characters (roughly their 音読み). The EDINET code list's 提出者名（ヨミ） would fix this; it is not
  taken in yet.

### JCE-030 · 2026-10-30 · Accepted (operator) — Speed first: EDINET trusted as filed, Wikipedia to supplement, one check to publish

The operator's priority is output speed.
- **Sources.** The 有価証券報告書 (EDINET) is the basis of every entry and is trusted as filed — nothing in it is re-verified
  against other material. Japanese Wikipedia may be used to *supplement* it: what the filing does not say (former names,
  brands, product names, background), paraphrased (CC BY-SA: never copied), cited as its own source. Never a figure
  (financials may not cite it; `integrity.ts`, `tests/data-integrity.test.ts`), never anything that contradicts the
  filing, never the only basis of a link. `ja.wikipedia.org` is on `pipeline/source-allowlist.txt`; agents may read one
  article per company (`autopilot run --allow-web`; `docs/agent-brief.md` §2a). This replaces invariant 3's "never
  Wikipedia" (CLAUDE.md updated).
- **Registration in bulk.** `autopilot approve-ready [--include-flagged]` registers every ready sheet in one command,
  sequentially, with each entry's own checks but without the whole-repository suite per company (`--no-repo-gate`).
- **One check to publish.** `npm run content:publish`: brings in other sessions' commits from GitHub (stops on a file both
  sides changed), runs the type check and the whole suite once, copies to the clean clone, commits and pushes. No local
  static build: Cloudflare builds, and a failing build there leaves the previous site up.

### JCE-031 · 2026-11-01 · Accepted (operator) — Industry 仕組み tab: photographs, an illustrated chain, a network

After the operator's two references (an upstream → own operations → downstream illustration, and a coloured
industry network):
- **Photographs.** One per industry at the top of the 仕組み tab, and one per stage of a researched structure, all from
  Unsplash under the Unsplash License, stored in `src/assets/industries` (served by next/image, so the static export and
  its base path work). **No credit is shown**, by the operator's choice (the licence does not require it); where each
  file came from is recorded in `src/assets/industries/SOURCES.md`. A photograph shows the kind of work, never a
  company's own site, product or a visible brand. Replaces "industry images belong to the industry map only".
- **Illustrated chain** (`ValueChain`, for `structure: "chain"`): chevron bands, numbered photo cards with the first
  sentence of each stage's sourced description and its companies; `input` categories in their own band joined by a
  dashed border, not placed before the first step. On a phone the cards are a sideways swipe row.
- **Network** (`IndustryNetwork`, every industry): the industry at the centre, its companies on a ring, the industries
  they trade with outside — only `supplier` / `customer` ties, coloured per industry with the site's segment palette,
  circles sized by the number of ties. Companies trading with the same industry are grouped so their lines run together.

### JCE-032 · 2026-11-01 · Accepted (operator) — Industry photographs wherever an industry is listed; Pexels as a source

The operator asked for images where they were still missing, from Unsplash or Pexels. unsplash.com and pexels.com
(site and API) refuse this environment, so photographs are taken from their image CDNs by photo id and each one is
checked by eye. The industry photographs of JCE-031 now also appear as thumbnails on the 業界一覧 cards, the 産業マップ
buttons and the front page's industry list; the industries hub and its 産業マップ tab get a Pexels banner each (Pexels
License, no credit required or shown). Provenance: `src/assets/industries/SOURCES.md`.

### JCE-033 · 2026-11-01 · Accepted (operator) — A photograph for every category; segment industries drawn as cards; uniform hub tiles

The operator asked for the industries list to be designed through its images and for the remaining gaps to be filled
from Pexels. Every category of every researched industry now has its own photograph (93 from Pexels, the six
semiconductor ones from JCE-031), keyed `<industry id>/<category id>` because category ids repeat across industries
(`src/assets/industries/stages/`). Each was checked by eye; candidates showing a readable brand (app icons, a shop
sign, a carrier label, a forklift maker) were rejected. `segments` industries use the same photo cards as the chain,
under one band 「事業の分類」 and without numbers or arrows, which would state an order the sources do not; the text-only
`IndustryStructure` is removed. On the hub, every industry tile is the same size (nearly all are researched, so the
double tile no longer distinguished anything); an unresearched industry is marked 「解説は準備中」 instead. The phone
gets the industry map drawn as a diagram at its own size rather than a list.

### JCE-034 · 2026-11-02 · Accepted (operator) — Head offices on a map: the home page and /prefectures

The operator asked for the home page to be redesigned after a reference image (generated, so its elements were
taken and its look was not) and for a map of Japan from which a reader can find where companies have their head
office. What it rests on:

- **Where**: the EDINET code list's 所在地 (金融庁, under 公共データ利用規約 PDL 1.0 — named and marked as edited on every
  page that shows it). The address rarely names the prefecture, so `scripts/pipeline/sync-headquarters.mjs` reads the
  municipality it opens with and looks it up in 総務省's 全国地方公共団体コード (`pipeline/municipalities.tsv`). A name
  that exists in more than one prefecture (府中市, 森町, 朝日町 …) gives a prefecture only when the address names it;
  otherwise the company is left out, never guessed. Only the prefecture and municipality are kept, in
  `src/data/headquarters.json`; the street address is not.
- **The map**: Natural Earth admin-1 outlines (public domain), simplified by `scripts/maps/build-japan-map.mjs` into
  `src/assets/japan/prefectures.json`. Prefectures are shaded in steps by the number of published companies whose head
  office is there — no dots placed inside a prefecture, which would show positions the data does not have. The
  Okinawa Islands sit in an inset; Natural Earth's filing of Amami and Yoron under Okinawa is corrected by leaving them
  out of it.
- **Pages**: `/prefectures` (the map and the 47 as a list by region) and `/prefectures/<id>` (the companies by
  municipality, the most common industries). Company pages show 本社 with a link to their prefecture.
- **Home**: hero and search as before, then 本社所在地から探す (map and the prefectures with most companies), 業界から
  探す as photograph cards, then the written companies beside the glossary and recent updates. No stock-photo hero, no
  logos of companies, no figure the encyclopedia does not have.

Amended 2026-11-02 (operator): the map zooms — pinch, the ＋/−/全体 buttons under it, or a trackpad pinch — and pans
once zoomed, so a phone can tap a small prefecture; a drag never opens a prefecture. Prefecture names (with their
counts) are written only when zoomed in. A prefecture page opens its map zoomed on that prefecture. Each prefecture's
company list has a search box (name, securities code, municipality, industry; width- and kana-insensitive).

### JCE-035 · 2026-11-02 · Accepted (operator) — Cheaper registration: one writing call, a short AI-only brief, a compact pack

Operator order of 2026-10-31 (after batch 2): cut tokens and cost per company without lowering quality.
A new company is written in **one** model call (group `all`: all six stages); updates keep the two groups, since they
rewrite only the stages a newer filing changed (`--two-calls` restores the old split). The rules the agent needs are in
`docs/agent-brief.md` alone, passed as system prompt (`--append-system-prompt-file`); the agent no longer loads
`.claude/agents/data-research.md` or reads `docs/pipeline.md`, and the call runs without MCP servers, plugins' skills,
slash commands or user settings (a turn's base context 56k → 14k tokens). The pack adds `sections.txt` (one sentence per
line, without officers, governance, audit, accounting policy and the statements; 204k → 61k characters for
mizuho-leasing) and the candidate list ignores officers' careers and the audit sections and katakana/latin names inside a
longer word (−25–45 %, no published link lost). A pack whose fiscal years disagree with the printed 決算年月 is held
before any model call and refused at approve. **`major-shareholder`** becomes a relationship kind: a business company in
【大株主の状況】 that is none of the four capital kinds (trust banks and financial institutions' pure investments are not
linked). A fragment with no industry, no or two primaries, or a doubled industry fails the fragment check. Wikipedia
(JCE-030) is fetched once when the pack is built (`wikipedia.json`, identity by securities code in the article), so the
agent has no web tools.

### JCE-036 · 2026-11-08 · Accepted (operator) — Groundwork for revenue: PDL attribution, privacy policy, analytics, and the advertising rules

The operator asked for a monetisation proposal and then for its first steps 1, 2 and 4 (2026-11-08): the groundwork
every revenue source needs, the rules for advertising, and a sample teaching material with a proposal for schools and
companies (kept outside the repositories).

- **PDL 1.0 attribution**: wording 案A of docs/source-terms.md is now on /about (「データの出典と加工について」, with the
  Wikipedia supplement of JCE-030 named) and as one line in the footer.
- **/privacy**: states only what the site does — browser-local favourites/history/settings, reader reports (no name or
  e-mail; an irreversible key from the IP address for rate limiting), cookieless page counts, the host's access logs,
  no ads. Any new collection, an ad network above all, is added there before it goes live.
- **Analytics**: Cloudflare Web Analytics (no cookies, no identifier in the browser, so no consent banner). Off until
  the operator sets `NEXT_PUBLIC_CF_ANALYTICS_TOKEN` (Workers build) / the repository variable `CF_ANALYTICS_TOKEN`
  (Pages workflow); the token is public by design. Steps in docs/cloudflare.md.
- **Advertising rules** (published on /about#advertising before any ad exists; ADS_ENABLED stays false until the
  operator decides a placement):
  1. Every advertisement, affiliate link and sponsored article is labelled 「広告」 or 「PR」 where it starts
     (景品表示法 告示 令和5年第19号, in force 2023-10-01).
  2. Ads go only in the AdSlot placements (feature-inline, company-bottom, industry-inline, home-feature) — never inside
     the one-sentence description, the business structure, the business model, the financials or the history, and
     never between a claim and its sources.
  3. No advertiser or payment changes what an entry says or the order entries appear in. Sponsored articles are
     separate from entries; any fact in them is sourced like an entry's.
  4. No advertising or affiliate for opening securities accounts or buying financial products: it would contradict
     invariant 4, and paid introductions of that kind may need registration (金融サービス仲介業).
  5. Affiliate partners fit the readers (job hunting, careers, learning about industries and companies). Each one is
     recorded here before it goes live.

### JCE-037 · 2026-11-08 · Accepted (operator) — Glossary words explained wherever they appear

The operator asked for the difficult words of every company and industry page to carry the same tap/hover explanation
the glossary already gives (example: 「精密切削加工部品」「精密研削加工部品」). Marking each word up in 3,900 entries by
hand would not keep up, so the explanation is attached at render time: `src/lib/term-linking.ts` finds glossary words in
the plain text of any rich text (descriptions, businesses, the business model, industry pages) and in the products and
customers lists, and links the first occurrence of each per text. Explicit `[[term:…]]` markup still works and wins.
Latin and katakana names match only as whole words (「リース」 is not found in 「リリース」); the longest name wins; the
four accounting words that are in almost every entry (有価証券報告書, セグメント, 連結子会社, 子会社) stay explicit-only.
A term may list `aliases` (「切削」 for 切削加工, 「ジェネリック医薬品」 for 後発医薬品) used only for finding it.

Nineteen terms were added from primary sources (industry associations, the e-Gov text of the laws), recorded in
docs/research/terms-2026-11-08.md with the words that could not be sourced this round. Adding a term to src/data/terms
is now all it takes for every page that uses the word to explain it.

### JCE-038 · 2026-11-09 · Accepted (operator) — モノとお金の流れ, comparison figures, and three computed ratios

The operator brought an extraction prompt (a Sankey `sankey_data` of supplier → segment → customer with segment
shares as weights, and `comparison_metrics`: revenue, 純利益率, 海外売上高比率, 平均年間給与, 平均勤続年数, 従業員数,
top 3 segments) and a reference image of a value-chain flow with a すべて／モノ／お金 switch and a node detail panel.
Asked where it conflicted with the invariants, the operator answered (2026-11-09): **allow all three ratios**, **add
salary and tenure**, **implement the diagram and the pipeline support** now.

- **Invariant 4 amended.** Allowed: each business's share of segment revenue, 純利益率 (net income ÷ revenue of the
  same year, with the filing's labels as the formula) and 海外売上高比率 (non-Japan rows ÷ all rows of 地域ごとの情報).
  Computed by code at render time from printed figures, labelled 計算値, never stored, never written by an agent
  (a ratio typed into prose or data could disagree with the figures beside it). Investment metrics stay banned.
- **Not taken from the reference, because they would be invented (invariant 1, not negotiable):** 推定営業利益率
  ranges, 「約75%」, generic explanations such as 「固定費比率が高いため稼働率の維持が必須」, money labels the filing does
  not support (卸売代金・金融配当), and **link widths** (`links.value` 1–100): no filing prints what a company spends
  with each kind of supplier or how a segment's revenue splits between its customers. The diagram therefore draws
  lines without widths; only a business carries a size, from its printed segment revenue.
- **Data (schema):** `businessModel.suppliers[]` (the filing's own general noun for its procurement, optional
  `businessIds`), `segmentRevenue` and `regionalRevenue` (yen, as printed in the segment note and 地域ごとの情報),
  `workforce` (【従業員の状況】 of the 提出会社: headcount, 平均年間給与, 平均勤続年数 as years or years + months). All
  sourced; Wikipedia is refused as their source. Segment and regional revenue are `detail` (agent maps rows to
  businesses, `check-prose-figures` matches each amount to the printed note in 百万円・千円・円); workforce is a `fact`,
  transcribed from the XBRL (`workforceFigures`, evidence-pack) and carried by `draft-entry`, `merge-fragments`,
  `finalize` and `refresh-financials`. EXTRACTOR_VERSION is not bumped (it would rebuild every pack); packs gain
  workforce when rebuilt for a new filing.
- **Page:** a 「モノとお金の流れ」 section after 事業 (`ValueChainFlow`, a Client Component for the switch and the lines;
  lines are not drawn on phones, where the detail panel lists every tie in words), and 「比較の目安」 above the
  financial charts. Customers come from each business's `customers`; the business model's list is used only when no
  business names any, so a company-wide list is never drawn as one segment's buyers. A supplier with no named
  business points at the company as a whole. With no suppliers the column is replaced by a sentence saying so.
- **Amended the same day (operator: "目的の完遂までの方法は問いません"; new registrations must include it).** Probes of real
  filings through the EDINET workflow showed segment external revenue is detail-tagged (three element spellings), so
  `segmentRevenue` and `regionalRevenue` became **facts transcribed by machine**, not agent writing:
  `scripts/pipeline/segment-revenue.mjs` matches each tagged segment to a business by the filing's own Japanese
  segment name (label linkbase) and requires the members to add up to the filing's printed total; regional revenue is
  read from the note's text and kept only when the regions add up to the printed 合計 and that 合計 equals the
  consolidated revenue. The pack, the draft, merge-fragments, refresh-financials (every new filing) and the backfill
  use the same functions; agents write only `businessModel.suppliers`, checked by prose-policy in the repair loop.
  Existing entries are filled by a hand-started job of the one EDINET workflow (`backfill_workforce` input,
  `backfill-value-chain.mjs`, pull request into the branch it runs on); no new workflow and no second detector.
- **Filled (2026-11-09, backfill run of the EDINET workflow, merged by hand because the repository does not let
  Actions open pull requests):** of 618 published entries, 605 have 従業員の状況, 417 segment revenue, 50 regional
  revenue. The rest are left out by the checks, not approximated: segments whose names match no business, US GAAP
  filers (no tags), eight segment tables wider than the revenue line they would sit beside (第一生命, retailers and
  banks whose segments include other income), regional tables that are omitted (domestic ≥ 90%), transposed
  (味の素) or two-level. **Suppliers** are filled only by the writing agent, at registration or an explanation update.
- **Kept through every later write:** refresh-financials replaces all three with the newest filing's; merge-fragments
  keeps a registered entry's while its year and businesses still fit (a draft from an older pack has none).
- No comparison page was built (JCE-017's "no compare tool" stands until asked).

### JCE-039 · 2026-11-10 · Accepted (operator) — kigyo-hyakka.com, and Google AdSense in the four placements

The operator chose Google AdSense for the 企業タイプ診断 and the encyclopedia. AdSense will not take a `*.workers.dev`
address (it asks for the root domain, which belongs to Cloudflare), so the operator bought `kigyo-hyakka.com` on
Cloudflare: the encyclopedia is served at the root and the 診断 at `shindan.kigyo-hyakka.com`, both attached by
`routes` in their wrangler config. `worker/index.ts` answers only to redirect the old workers.dev address and `www.`
(301, path kept), so shared links keep working; `/_next/*` assets skip it.

Ownership is claimed with AdSense's meta tag on every page and `/ads.txt`; neither loads a script. Ads appear only once
the operator's display ad unit id is set in `src/components/ads/ad-slot.tsx` (after Google approves the site), and then
only in the four AdSlot placements, labelled 広告, under the rules of JCE-036. /privacy and /about#advertising switch to
the AdSense disclosure on the same flag, so the pages never say less than the site does.

### JCE-040 · 2026-11-11 · Accepted — Google Fonts are kept in the repository for the production build

Cloudflare builds failed now and then (2026-11-11: three of five) inside next/font: Google's CSS sometimes listed a
font file whose URL has no extension, and next/font's loader throws on it ("Cannot read properties of null (reading
'1')"). The same build always passed elsewhere. Retrying would only make the failure rarer, and a failed build had
already led to an old build being retried — and an old version published (JCE-039).

`scripts/fonts/vendor-google-fonts.mjs` now copies the three families (252 woff2 files, 13 MB) and their unicode-range
stylesheets into `src/assets/fonts/google`, and `build-static.mjs` points next/font at them through its
`NEXT_FONT_GOOGLE_MOCKED_RESPONSES` hook, so the build never asks Google. Readers get the same self-hosted, sliced
fonts as before. The hook is next/font's own (its test mocks): a font request the folder does not hold fails the build
naming the URL — run the script again. A Windows build keeps downloading (the hook reads only "/"-rooted paths).
`tests/vendored-fonts.test.ts` checks the folder matches the layout.

### JCE-041 · 2026-11-12 · Accepted (operator) — 産業インデックス: the industries' figures, inside the encyclopedia

The operator had a proposal to grow a separate "Japan Industry Index" product on the encyclopedia's data, and decided
instead that the index belongs **inside the encyclopedia** ("インデックスは日本企業百科事典に組み込みたい"), with the
companies being registered separately and all of them expected by the coming Sunday. This is a departure from the
master specification's "do not build a financial dashboard" (§03 18, §Final) and is kept narrow on purpose:

- **What it is**: a third tab on `/industries` (数字で見る) and a 数字 section on each industry page, drawn on the server
  from the released companies' own `financials`, `regionalRevenue` and `relatedCompanies` at build time
  (`src/lib/industry-figures.ts`, `src/components/industry/industry-figures.tsx`). As companies are registered and
  released, the figures grow with the next build; nothing is written by hand or by an agent.
- **The figures**: per industry, the sums of the latest year's revenue, net income and employees (each saying how
  many companies it adds and how many it had to leave out); and four ratios, every one a 計算値 with its formula
  printed beside it — 純利益率 (Σ純利益 ÷ Σ売上高), 5期の売上高の伸び (latest ÷ five years earlier, median over
  companies), 上位3社への集中 (top three ÷ the industry), 海外売上高比率 (median of the companies' printed ratio).
  JCE-038 allowed three ratios on a company page; this adds the sums and two industry-level ratios (growth multiple,
  concentration) under the same rule: printed figures of one year, computed on the page, never stored or estimated.
- **What it is not**: no stock price, valuation, ranking of good companies or recommendation (invariant 4). A missing
  figure leaves a company out of that sum, counted in `excluded`, never approximated (invariant 1). Only released
  companies add to a public sum. The hub still opens on the industry list; the figures are the last tab.
- The ten largest companies of an industry are listed by revenue, with each one's own margin and growth beside it:
  a size order from the filings, labelled as such, not a quality order.

### JCE-042 · 2026-11-12 · Accepted (operator) — The figures tab draws like a data book: cards with ▲▼, a donut, small line charts, a performance table

The operator showed the design of their economic data book (a dashboard of "latest" cards, each figure with a ▲▼
against its forecast and a line of context; period line charts; a release table; a per-country performance table
with ▲▼ counts) and asked for the industry figures (JCE-041) to borrow that visual language — "円グラフなど BI ツールを
駆使して視覚的理解を助ける". The data book's own data is **not** imported: the operator said so, and macro statistics
would be a new class of fact outside invariant 3's sources. Only the forms are taken:

- **Cards** for the headline figures, each with its ▲▼ against the all-industry value and a line saying how many
  companies it adds; the ▲▼ is a comparison, never a judgement (the caption says so, as the data book's does).
- **A donut** for one whole split into a few parts (revenue and employees by industry on the hub; revenue by
  company on an industry page): at most six named parts and the rest folded into その他, the share printed on each
  part that has room, the names and values listed beside it as the legend. One hue stepped light to dark, the
  largest part darkest, the rest lightest; a 2px gap of surface between parts.
- **Small line charts** of the five-year revenue index, one per industry, the all-industry line in grey behind
  each. The index counts only companies with five complete years, added up as the same roster and set to 100 at
  the oldest year (`revenueIndexSeries`), so a line never shows growth that is only new entries.
- **A performance table** with ▲▼ against the all-industry reference for margin and growth.

All of it is server-rendered SVG and HTML in the site's own ink and type — no chart library, no script, no data
colour on text — so the pages stay plain documents and the figures read with styles off (the list beside a donut
carries every value).

### JCE-043 · 2026-11-13 · Accepted (operator) — 業界比較 on the company page, as a premium feature of the YUGENQ plan

The operator asked for an industry comparison in each company's financial section, and for it to be part of the
premium plan ("この業界比較システムはプレミアムプランで進める"). Two departures are recorded, both the operator's:

- **A comparison tool exists** (JCE-017's "no compare tool" ends here, for this one form): `src/lib/industry-comparison.ts`
  places a company among the released companies of its primary industry — rank out of N and the industry median
  for 純利益率, 5期の売上高の伸び, 海外売上高比率 and 平均年間給与, the company's share of the industry's revenue, and its
  own five-year index beside the industry's (`revenueIndexSeries` of JCE-042). Arithmetic on printed figures only,
  computed at build time, formula and count beside each; a company without a figure has no comparison for it; an
  industry with fewer than three released companies has none at all. A rank is a position by size, labelled so and
  never a verdict (invariant 4); the block says the comparison is against this encyclopedia's companies, not every
  listed company.
- **The site reads the YUGENQ plan** (the plan sold on the 企業タイプ診断 site, 月額390円, shared by the YUGENQ services).
  D-040 keeps this project's code and data its own: nothing is imported from the other repositories. What crosses
  is one HTTPS call — `POST https://shindan.kigyo-hyakka.com/api/plan` with a purchase code, which that site now
  answers for this origin (its CTS-022) — and one cookie on the parent domain that may carry the code. The answer
  is kept through the storage layer (`planStore`, invariant 7); nothing about the reader is sent anywhere.
  `PremiumGate` is a view switch, not a wall: the static HTML holds the free view (what the block shows, where the
  plan is sold, a field for the code), and the comparison, computed from public filings, is shown once the browser
  holds a paid plan — the same rule the 診断 site applies to its own paid parts.
- The figures tab of /industries (JCE-041/042) stays free: the plan pays for the company-level position.

### JCE-044 · 2026-11-13 · Accepted (operator) — 財務の深掘り: five-year structure beside the industry, in the premium block

The operator asked for more in the encyclopedia's premium part, and for readings worth more than a pie chart or a
position in the market. What is added (`src/lib/financial-deep-dive.ts`, drawn by `financial-deep-dive.tsx` inside
the same `PremiumGate` as 業界比較): for the five printed years, 純利益率 and the filing's own profit line ÷ 売上高,
自己資本比率 (純資産 ÷ 総資産), 売上高 and 純利益 ÷ 従業員数 (連結), and 総資産・純資産・従業員数 as an index of the oldest
year — each beside the median of the industry's other released companies in the same position of their table.
These extend the computed-ratio rule of JCE-038/041: same-year printed figures only, formula beside each, a missing
year a gap in the line. 自己資本比率 and the per-employee figures are balance-sheet and headcount arithmetic, not
market measures; ROE, ROA, PER and everything priced by the market remain excluded (invariant 4). The copy explains
each group in a sentence a beginner can use ("借りたものではなく自分のもの", "人手で稼ぐか、仕組みで稼ぐか").

### JCE-045 · 2026-11-13 · Accepted (operator) — 半期の数字: the 半期報告書 read into `interimFinancials`, shown in the premium block

The operator asked for quarterly results to be shown ("四半期決算で表示が可能かシステムを構築"). Since April 2024 the
quarterly report no longer exists on EDINET; the first half still does, as the 半期報告書 (docTypeCode 160, 訂正 170),
and its own 主要な経営指標等の推移 prints the half's cumulative figures beside the same half of the previous year. The
third and first quarters live only in 決算短信 on TDnet, which has no free API and whose terms of automated use are
unconfirmed, so they are not read (see `docs/proposals/2026-11-12-interim-reports.md` in the supervisor repository).

- **Data**: `interimFinancials[]` on the entry — fiscal year, `period: "H1"`, the half's start and end, 売上高・利益・純利益
  with the filer's own labels, the accounting standard, cited to a new source (`hanki-YYYYMM`, the filing's docID). The
  five full years in `financials` are untouched; a half is never mixed into them, and 総資産・純資産 at mid-year are
  not stored. A line the filing does not tag is null (invariant 1).
- **Pipeline**: `scripts/pipeline/interim-financials.mjs` reads the type=5 CSV like the annual extractor, by the same
  element ids (summary rows, consolidated unless the filer has none), from the `CurrentYTDDuration` and
  `Prior1YTDDuration` contexts; plans from the entry and the cached day indexes alone; with `--apply` writes the entry,
  the source and a Revision, gated by `tests/validate-file.test.ts`. It runs inside the one scheduled EDINET workflow
  (detect: dry run and count; propose: apply), so JCE-018's single detector stands.
- **Page**: 「半期の動き」 at the top of the premium block — each line's half figure, its 前年同期比 and its share of the
  last full year, with the previous half beside it as a grey bar. Computed on the page, formulas printed, nothing
  annualised or forecast.

### JCE-046 · 2026-11-14 · Accepted (operator) — DISCOVER: a feed for meeting companies, with マイ企業図鑑

The operator proposed turning the encyclopedia from a place to look things up into one where readers keep meeting
companies ("企業を調べる必要がなくても、次々と日本企業を知りたくなる"), and asked for it to be built and launched.

- **/discover**: one company per screen, swiped vertically with CSS scroll snapping (no gesture library). The day's
  order is a shuffle seeded by the date in Japan, so 今日の3社 is the same for everyone and changes at midnight JST;
  companies already in the reader's collection go to the back. Filters by the company's primary industry.
- **What a card says** (`src/lib/discover.ts`, served as the static `/discover-feed.json`): the entry's own sourced
  words, shortened, never rephrased — the first sentence of the description, and one "hook": an overseas share of
  50% or more (computed by `companyMetrics`, labelled 計算値 with its formula, JCE-038), else the first sentence of the
  strength the filing itself states (`perspectives.competitiveAdvantage.disclosed`), else an overseas share of 20% or
  more, else the oldest event of the 沿革. No "意外な事実" is written for the feed; a 世界シェア appears only where an
  entry's sourced text already says it. Revenue is printed as filed. Released companies with a description only.
- **Following**: a card offers up to four related companies, trade and competition first, capital relations last;
  tapping one puts it next in the feed with a line saying where it came from. Every card leads to the full entry.
- **マイ企業図鑑** (`/discover/collection`): a company that fills the screen for about a second is recorded in
  `localStorage` (`discovered-companies`, through `src/lib/storage/`), never sent anywhere (invariant 7). The page
  shows, by industry, how many companies the reader has met out of how many.
- **The two diagnoses**: after every ninth company a card leads to 最初の一社 or 企業タイプ診断 on
  shindan.kigyo-hyakka.com, in their own words. They are YUGENQ services, linked as on the rest of the site; nothing
  is recommended (invariant 4), and the intro card says the feed is not a recommendation or investment material.
- **Photographs**: the industry's photograph (JCE-031), never the company's own.
- Not built yet: a quiz, a daily quiz. They need questions whose answers are the entry's own data, designed so that a
  wrong option is never a false statement about a real company.

### JCE-047 · 2026-11-14 · Accepted (operator) — 財務の詳細化と業界の数字の拡充

The operator asked for the analysis tools to be extended: the company's financial section more detailed and easier to
use, and more figures, index charts and pie charts in 業界の数字.

- **Company page (free)**: the latest year's printed lines first, each with its 前期比 (`src/lib/financial-summary.ts`,
  計算値, 最新期 ÷ 前期 − 1). 前期比 is left out across a change of accounting standard, across a change of revenue
  scope (for 売上 and 純利益), and over a base of zero or below — a percentage over a loss says nothing. The five-year
  charts become tabs (売上と純利益 / the filing's profit line / 総資産と純資産 / 従業員数), each tab only where the
  filings print that line. 売上の内訳: the printed セグメント and 地域 amounts as donuts. The table gains 前期比 under
  each value and a CSV of the printed figures in yen (a `data:` link made with the page; no script, no request).
- **業界の数字**: sums of 総資産; Σ純資産 ÷ Σ総資産 (自己資本比率) and Σ売上高 ÷ Σ従業員数 over companies printing both;
  the count of companies whose latest 純利益 is below zero; the median of revenue and of 平均年間給与 (提出会社, as
  printed); companies by revenue band and by accounting standard; Japan against the rest of the world from 地域ごとの
  情報. Five-year indexes of 総資産 and 従業員数 are built like the revenue index (JCE-042): each over the companies whose
  five years of that line are complete. The hub adds the donuts of 純利益 (industries whose sum is positive only — a
  negative part cannot be drawn in a ring, and the page says so) and 総資産 by industry, and the index small multiples
  switch between the three lines; an industry page draws its three indexes on one chart against the all-industry
  revenue, and its size ranking switches between 売上高, 従業員数 and 総資産.
- All of it is arithmetic on printed figures with its formula beside it, as JCE-038/041/044. No market measure; the
  ▲▼ marks are direction against a reference, never a judgement.

### JCE-048 · 2026-11-15 · Accepted (operator) — DISCOVER: 今日の3社 jump to their cards; followed industries come first

- Tapping one of 今日の3社 on the intro card scrolls the feed to that company's card (it is a button, not a link: the
  card is in the feed, the full entry is one tap further).
- A reader can follow industries — from the intro card's panel, or with the フォロー button beside a card's industry.
  Follows are kept in `localStorage` (`followed-industries`, through `src/lib/storage/`), never sent anywhere. The
  companies of followed industries come first in the feed, in the order the industries were followed, each group
  still in the day's shuffle with met companies last (`feedOrder` in `discover-data.ts`, tested). Followed industries
  also lead the filter row, starred. 今日の3社 are the first three of the reader's own order, so with follows they are
  from those industries; without follows they are the same for everyone, as JCE-046 had it.
- The order is rebuilt when the follow panel closes, not when a card's フォロー is tapped: a feed that reorders under the
  reader's finger loses their place. A follow from a card applies from the next rebuild (closing the panel, changing
  the filter, or opening the page again).

### JCE-049 · 2026-11-15 · Accepted (operator) — 決算短信 Q1/Q3 from EDINET DB, shown free with its attribution

Since 2024 the first and third quarters exist only in 決算短信 (TDnet), which EDINET does not hold and TDnet offers
no free API for. The operator subscribed to EDINET DB's API and decided to take Q1/Q3 from it, with the source stated —
the one exception to invariant 3's "other aggregator sites are not sources", and only for these two quarters.

- **What comes from EDINET DB**: `quarterlyEarnings` — 第1・第3四半期 cumulative 売上・営業利益・純利益 (百万円, below
  that cut off), for the latest three fiscal years. The half stays the 半期報告書 (JCE-045) and the full year the
  有価証券報告書; EDINET DB's Q2 and full-year rows are never stored, only used to check it.
- **Checked before written** (`scripts/pipeline/quarterly-earnings.mjs`): EDINET DB's Q2 and full year are compared with
  the entry's own EDINET figures. A revenue more than ¥1 million apart holds the company (EDINET DB's 営業収益 vs 売上高,
  a different perimeter). A net income apart while revenue agrees means EDINET DB carries the group's profit including
  non-controlling interests (AGC, イオン): the quarters are kept without net income. A proportional tolerance was tried
  and dropped the same day: it let ¥3,696 million pass as ¥3,698 million.
- **Sources**: one per quarter (`tanshin-YYYYMM-qN`), publisher naming EDINET DB, linking the company's own document
  where EDINET DB gives one; the integrity suite checks the attribution.
- **Shown free** (operator, 2026-11-15) as 「四半期の動き（累計）」 under the latest year's figures: Q1, 中間期, Q3 and
  the previous full year, each beside the same point a year earlier, 前年同期比 computed. Wherever an EDINET DB figure
  is on the page, its terms' attribution ("Powered by EDINET DB") and the substance of its disclaimer are printed. The
  premium 「半期の動き」 block is replaced by this free section.
- **Rate**: the plan allows 100 requests a day. The detect job reads the announcement calendar only; the propose job
  fetches companies that announced a quarter we lack, then never-checked companies, up to 80 a run. Responses are kept
  in the EDINET cache (never committed) so a held company can be re-examined without a request.
- **Key**: `EDINETDB_API_KEY`, a repository secret used only by refresh-financials (tests/single-detector.test.ts),
  never by the site.

### JCE-050 · 2026-11-15 · Accepted (operator) — The premium gate stays a view switch, with its two known holes

A check on 2026-11-15 found two ways to read the premium blocks (業界比較, 財務の深掘り) without the plan: their content
is in every company page's HTML (the static export carries the children of `PremiumGate` in its payload), and a
made-up plan record in localStorage with a far `checkAfter` opens them without a request. The operator was offered a
server-side lock (the data moved out of the page and served by the Worker after it checks the code) and chose to keep
the current design: the plan sells the convenience of seeing these readings on the page, as JCE-043 and the 診断
site's CTS-013 say. The 診断 site closed its forged-record hole the same day (CTS-025); this site did not, by the same
choice. Revisit if premium content becomes something that must not be read without paying.

### JCE-051 · 2026-11-15 · Accepted (operator) — 業界の数字 moves to the premium plan

The operator asked that the industry figures — the industries hub's 「数字で見る」 tab (JCE-041/042/047) and each
industry page's 「数字」 tab — belong to the premium plan. Both are wrapped in the same `PremiumGate` as the company
page's 業界比較 (JCE-043), with a description of what they hold; after paying, the reader returns to `#figures`. The
gate is the view switch of JCE-050 (the figures stay in the page's payload, by that decision). What stays free: the
industries list, each industry's 仕組み, 企業 and つながり tabs, the 産業マップ, and on company pages the latest
year's figures, 四半期の動き and the five-year charts.

### JCE-052 · 2026-11-15 · Accepted (operator) — Five engagement features, all in the reader's browser

The operator asked for five features that bring readers back without manipulative mechanics: notifications for
companies they follow, a daily company quiz, streaks and achievements, the 発見 feed (JCE-046), and exploring
relationships. All five follow the same rules as the rest of the site: no account, nothing about a reader on a server,
facts only from the entries.

- **Follow and notifications.** The existing お気に入り becomes 「フォロー」 (same store). `/updates.json` is built from the
  entries: the publication date of each 有価証券報告書・半期報告書 source, the `disclosedAt` of each 第1・第3四半期
  (JCE-049) and each correction revision, from the last 120 days. The bell in the header and `/notifications` match it
  against the followed companies **in the browser**; nothing is sent. No push notifications: a closed browser cannot be
  reached without storing a subscription on a server, which is a separate decision (phase 2).
- **今日の1問 (`/quiz`).** One question a day, the same for everyone, from `/quiz.json`, built from the entries: which of
  two companies in an industry has the larger printed revenue (at least 1.3× apart), which has the higher 海外売上高比率
  (a JCE-038 ratio, labelled 計算値 with its formula), or which company a description belongs to (its own names hidden).
  Every answer explains itself and links to the entries. One answer per day, kept in the browser. No timer, no lives.
- **連続日数と実績.** A day counts when a reader opens a company, meets one in 発見, answers the quiz or takes a step in
  つながり. One missed day in any seven does not break a streak, and today is not lost until it is over: the streak should
  reward curiosity, not punish a day off. Achievements are milestones of what the reader did (companies met, industries
  covered, quiz answers, streak, follows, steps), each showing only the next tier, never a ranking against others.
- **発見.** A pause card every 20 companies shows the streak and points to the quiz, つながり and the collection — a
  natural stopping point rather than an endless feed. The 企業タイプ診断 can hand over the companies a person is shown
  (`#companies=…&from=shindan`, CTS-027); it is a fragment, so it never reaches a server.
- **つながりをたどる (`/explore`).** `/connections.json` holds the `relatedCompanies` edges between published entries,
  read in both directions with the reverse label (supplier ↔ customer, parent ↔ subsidiary…), grouped as 取引・同業・資本.
  A breadcrumb keeps the path. Only edges a filing states; none are inferred.

### JCE-053 · 2026-11-15 · Accepted (operator) — A 3D company network (`/network`)

The operator asked for an interactive 3D map of companies and their suppliers, customers and partners: rotate, zoom,
drag, tap a company to read it and its relations.

- **Data: nothing new.** The map draws `/connections.json` (JCE-052) — only `relatedCompanies` edges between published
  entries, each stated with a source. One company sits in the middle, with everything one relation away and, while
  there is room, the best-connected companies one step further (56 at most; `src/lib/network-layout.ts`). No relation
  is inferred, and a test checks every line drawn is one the entries state.
- **No 3D library.** A few dozen points do not need one (CLAUDE.md, Ponytail): a small force layout in three
  dimensions, a perspective projection and the browser's canvas. The layout is seeded by the company id, so a company
  always draws the same map.
- **Use.** Drag turns it, pinch or wheel zooms, a tap selects; the panel below names the company, how it is tied to
  the middle (read from the correct end, JCE-052's labels) and its relations as buttons, and 「この会社を中心にする」
  moves the map there (counted as a step in つながり, added to the collection). Lines: 取引 vermilion, 資本 ivory,
  競合・同業 dashed grey. It turns slowly on its own unless the reader prefers reduced motion or pauses it.
- **Accessible equivalent.** The canvas is labelled as an image and the panel lists the same relations as text
  buttons; `/explore` remains the text-first walk. Linked from company pages, 発見, つながりをたどる and the home page.

### JCE-054 · 2026-11-16 · Accepted (operator) — Support pages, AdSense readiness and a platform audit

The operator asked for a user-journey review, AdSense readiness against Google's current requirements, customer
support (FAQ, tutorial, contact, feedback, troubleshooting) and an audit of links, forms, mobile layout, SEO, speed
and payment. The journey map and the AdSense checklist are kept in the supervisor repository (`docs/user-journey.md`).

- **A broken support path.** 「情報の誤りを報告」 (footer, every company page, settings, about) pointed at `/report`, which
  exists only in the server build; on the production static site it was a 404. It now points at `/contact`, which
  sends readers to the operator's Google Form and, from a company page (`?company=`), gives the line to paste so the
  report names its entry. The privacy policy says reports arrive through that form.
- **New pages.** `/help` (four-step tutorial and FAQ: data, updates, storage, premium, troubleshooting; FAQPage
  structured data), `/contact`, `/terms-of-use` (/terms is the glossary). Linked from the footer and the sitemap.
- **No ads on figures-only entries.** Google's publisher policies forbid ads on screens with little publisher
  content; the 1,082 entries without an explanation yet never render the ad slot, whatever ADSENSE_SLOT is.
- **Share image.** No page had an og:image; `public/og/default.png` (ivory, charcoal, vermilion) is now the default,
  repeated on the pages that set their own openGraph, and the Twitter card is the large-image one.
- **Mobile.** At 320px, five layouts scrolled sideways: single-column CSS grids sized their track to the widest child
  (company list, つながり, the network page's lists, the value chain, notifications, progress) and the industry
  wordmark "Telecommunications". Each grid now has `grid-cols-[minmax(0,1fr)]` and the wordmark breaks. A sweep of
  every industry page and a sample of company pages at 320px shows no sideways scroll.
- **Speed.** The home page passed every company's full summary to the reading trail, which needs id and name only:
  the HTML went from 1.1 MB to 350 KB (68 KB compressed).

### JCE-055 · 2026-11-17 · Accepted (operator) — 戦略と強み redesigned; each company's own website linked

The operator found 戦略と強み all text and hard to read, and asked for a turn from "what the company announces" to
"how it grows and why it wins": two columns on a computer, one on a phone, key figures large, short text, diagrams
generated by industry, navy / white / gray with an accent for growth only, a source and a date on every analysis. And a
link from every company to its own website. The operator's mockup was taken as a reference only: its competitor table
(「主な競合A社」) and its 課題 lists are not drawn, because no filing states them.

- **Words stay the company's.** The text is not summarised or rephrased (invariant 1): the first sentence is shown and the
  rest are one tap away, whole. Plan and brand names the company puts in 「」 become labels.
- **会社が掲げる目標.** Figures in the strategy text that the company states as targets, cut out mechanically
  (`src/lib/strategy.ts`): only revenue, the profit lines, net income and the overseas share (never an ROE or dividend
  target — invariant 4); only in a sentence that says it is a target and not one that reports it was reached; only when
  nothing narrows the figure to a part (「AI関連の売上高」); the year only when written just before it. Each is shown with
  the words around it, so the reader sees whose target it is. 79 of 2,765 strategies yield one. Beside them, the latest
  printed revenue and the overseas share (計算値, JCE-038).
- **成長の構図.** Each business's share of segment revenue (a JCE-038 ratio). A business is drawn in the growth colour when
  the company's own strategy names it in a sentence about growth (成長・拡大・強化・育成・注力・柱) — the page says so.
- **業界の中の位置.** Drawn in the shape of the company's primary industry: a value-chain industry as stages with arrows,
  a parallel one as tiles, with the industries it buys from and sells to; the company's stage is marked where the
  industry's research has placed it, and the page says when it has not.
- **Official website.** `scripts/pipeline/sync-websites.py` reads each entry's latest 有報 PDF (no API key) for
  【株式事務の概要】公告掲載方法, where a company that publishes notices electronically prints its own site's address.
  The origin is kept and linked in the hero, cited to that filing. No link when the filing prints no address (newspaper
  notices), when the host is printed by more than one company (a notice service such as pronexus, a parent's site), or
  when the filing cannot be read. An address printed as http:// is linked as https:// when the site answers there.
  First read 2026-11-17: 3,403 of 3,883 entries linked (255 print no address, 197 filings unreadable, 28 shared hosts). Data: `src/data/websites.json`; `tests/strategy-and-websites.test.ts` checks every address cites the entry's own 有報.

### JCE-056 · 2026-11-17 · Accepted (operator) — Google Analytics after consent, implemented here and shared by cookie

The operator wanted to see, across every service, how many people use them and what they read — "using Google
Analytics or similar" — and chose (2026-11-17) Google Analytics 4 on every site, for readers who agree, with the
cookieless counts (JCE-036) kept for everyone.

- **Cookieless counts are unchanged** (Cloudflare Web Analytics, every page view, no banner). They are the measure of
  real traffic; the zone's request totals are mostly crawlers.
- **Google Analytics only after 「同意する」.** A banner asks once (`src/components/analytics/analytics-consent.tsx`);
  both answers are the same size and every page works either way. The choice is the cookie `yugenq_consent_ga` on
  `.kigyo-hyakka.com`, the same name the 企業タイプ診断 site reads (its CTS-042), so one choice covers both — but the
  code is this site's own: the shared script of the other sites is neither loaded nor copied (D-040). 「閲覧統計の設定」
  in the footer withdraws it and removes Google's cookies.
- **Only the path leaves the browser.** Every request Google's tag makes (sendBeacon, fetch, XHR, image) passes
  `src/lib/analytics/guard.ts` first: each address is cut to origin + path + `utm_*`, and a request that still mentions
  a search term, token or long fragment seen on the page is not sent. Search terms (`/search?q=…`) never reach Google,
  whatever Google's own automatic measurement is set to (checked in a browser with the real gtag.js).
- **No advertising use**: ad storage, ad user data and ad personalisation denied; Google signals off. One event,
  `begin_checkout`, a name only.
- **Off until configured**: `GA_MEASUREMENT_ID` in `src/lib/site.ts` is empty until the operator creates the property;
  until then no banner, no tag, and /privacy shows nothing about Google Analytics. The /privacy section appears with
  the ID (recipient, information sent, purpose, how to stop it), so the page never says more or less than the site does.

**Incident, 2026-11-17 05:30–05:51 UTC.** The first release of this decision took every page down: the analytics
runtime imported the measurement ID from `src/lib/site.ts`, which throws in a production bundle without the server-only
`SITE_URL` ("SITE_URL is not set"). The direct-import test (`tests/client-imports.test.ts`) did not see it — the import
went Client Component → `src/lib/analytics/runtime.ts` → `site.ts` — and the development server does not throw, so the
local checks passed. Restored by rolling the Worker back to the previous version (60e3d254), then reverted in git
(8ec3ef0b). Fixed by keeping the ID in `src/lib/analytics/config.ts` (no imports) and by a second test that follows
every import of every Client Component. A release that adds client code is now checked on the production static
build (`npm run build:static`) in a browser for page errors before it goes out.

### JCE-057 · 2026-11-17 · Accepted (operator) — Needs-attention entries whose notes are only facts are released, notes shown

An evaluation of the service (2026-11-17) found 1,491 written entries without a page — 42% of the written content —
because JCE-018 releases only `published`. Reading their notes, most do not say that anything is missing or doubtful:
they record facts a reader should know (a tender offer, an event after the balance-sheet date, a stock split, a
merger, a planned move, which basis a table follows). The operator chose (2026-11-17) to release those, with the notes
shown, and to keep the rest unreleased until a person has looked.

- **An explicit list, not a runtime rule**: `src/data/released-with-notes.json`,
  validated by `releasedWithNotesSchema` and read by `isReleased` (`src/lib/release.ts`); 880 entries at the first
  release. The entries keep their
  `needs-attention` state and notes, so the integrity rules for that state still hold; nothing is promoted silently.
- **Who is on it**: notes that are facts only — none that says something could not be obtained, must be added or
  checked, or does not match; none that says the filing contradicts itself or leaves open whether something happened
  (食い違い・整合しない・分からない); no editors' working language (field names, evidence packs, instructions); no blank figure;
  and the entry passes the published tier's checks (`releaseReadiness`) with no problem. `tests/release.test.ts` holds
  every listed entry to all of this, so a later edit that adds a doubt to a listed entry fails the build.
- **The reader sees the notes**: 「この企業についての注記」 under the company header (`company-notes.tsx`), folded, with
  the editors' section names removed and each fact once, and a line saying the page reflects the filing's fiscal year.
- **Still unreleased** (611): notes that something is to be added or confirmed or may be wrong (354), notes in the
  editors' working language or otherwise unclassified (224), notes on a contradiction or an open question (27), blank
  figures (6). They are released one by one as a
  person resolves them — promotion to `published`, or adding the id here once the notes are facts only.
- Invariant 1 is unchanged: what the released pages say is sourced; what could not be verified is absent and, where it
  matters, the note says so.
- **2026-11-23, +126 (1,006 listed)**: at the operator's request, the 711 unreleased entries were run through the same
  rules (`releaseReadiness` and the note patterns of `tests/release.test.ts`), and every note of the 172 that passed
  was read by Claude. 126 whose notes are facts only were added (going-concern disclosures as printed, tender offers,
  stock splits, post-balance-sheet events, lawsuits). Left out: 46 whose notes leave something to confirm or decide
  that the patterns did not catch (確認できません, 人による確認を推奨, an open question about the filing, a
  provisional industry), and 32 whose notes were stored as the text `[object Object]` — a defect to repair before they
  can be judged.

### JCE-058 · 2026-11-17 · Accepted (operator, 2026-11-17) — A financial-update pull request may merge itself when every change was vouched for

Changes JCE-024's "the site changes only when a person merges the pull request", for one case. An evaluation
(2026-11-17) found quarterly figures waiting on unmerged pull requests (#5, #6): the checks run daily, but the page
changes only when someone merges. The operator asked for automatic merging of fully verified pull requests, off until
switched on.

- **Switch**: the repository variable `AUTO_MERGE_FINANCIALS` (Settings → Secrets and variables → Actions → Variables).
  `1` = on; unset or anything else = off, which is the JCE-024 behaviour. It is off at merge time of this change.
- **The gate** (`scripts/pipeline/auto-merge-gate.mjs`, `tests/auto-merge-gate.test.ts`) says yes only when: the change
  set is company entries, new revision files and the pipeline's bookkeeping, with nothing deleted and no new company;
  every changed entry is one a report says it updated (annual 有報, 半期報告書, 決算短信 Q1/Q3); no entry's status or
  notes changed; the amendment audit finished and found no new 訂正有価証券報告書; the annual run did not stop on a fatal
  error. Companies that were held or failed are not in the pull request (they are left as they were) and do not stop
  it; they stay listed in its body. The comparison itself (verify-financials and the integrity rules) is unchanged.
- **Always visible**: every pull request's body carries the gate's verdict, on or off, so a person can see which
  ones would have merged themselves before switching it on.
- **Merge**: squash, branch deleted, never `--admin`; a branch protection rule that requires a review still stops it.
  A merge made with the workflow's token does not start other workflows (GitHub's rule); Cloudflare still rebuilds main.
- `tests/refresh-workflow.test.ts` pins that the only `gh pr merge` is in the step guarded by the variable and the
  gate's verdict, and that nothing pushes to main or approves.

### JCE-059 · 2026-11-17 · Accepted (operator) — Notifications for followed companies (Web Push), the one thing kept on a server

JCE-052 kept every engagement feature in the browser and left push notifications for a separate decision, because a
closed browser cannot be reached without a subscription stored on a server. The operator decided it (implementation
prompt P1-1, 2026-11-17): Web Push, not e-mail — no address to hold, in keeping with "no login, data in the browser".

- **Opt-in, per company.** Under 「フォロー」 on a company page, 「決算・更新の通知を受け取る」 appears while the company
  is followed; お知らせ switches it for every followed company or stops it all. Unfollowing stops that company's
  notifications. The list of companies stays in the browser (`push-companies`) as before; only a reader who switches
  notifications on sends it, with the push address and keys their browser made.
- **What is stored, and nothing else** (D1 `kigyo-push`, `migrations/0001_push.sql`): the push endpoint, its two keys,
  the company ids, and the date the browser last sent its list. No IP address, user agent, name or e-mail. Removed on
  「通知をすべて止める」, when the list empties, when the push service answers 404/410, and after 180 days without use.
- **What is sent**: "〇〇の新しい決算データが公開されました" (有報・半期報告書・決算短信) or "〇〇の掲載内容が更新されました"
  (a correction) and the company's page — a fact, never advice. Encrypted for the browser (RFC 8291) and signed with
  the site's VAPID key (RFC 8292), implemented on WebCrypto in `worker/push/` and checked byte for byte against
  RFC 8291's worked example. The VAPID subject is the site's contact page, so no person's e-mail reaches a push service.
- **When**: a scheduled run every 30 minutes reads `/updates.json` — what the LIVE site lists — and announces each event
  once (`push_seen`); the first run only records what is already there. A notification therefore never points at a page
  that has not changed yet, whether the update came from a merged pull request or anything else. Pushes per run are
  capped (`PUSH_SENDS_PER_RUN`, default 40) and the rest go out in the next run.
- **Limits are a setting**: `PUSH_MAX_COMPANIES` (unset = no limit, the initial setting; a hard ceiling of 2,000 bounds
  one request). The free/premium split can be set later without a code change.
- **Safety**: subscriptions only from this site's pages (Origin), JSON only, 64 KB at most, rate-limited per IP; only the
  browsers' push services are accepted as endpoints, so the worker can never be pointed at another address; a
  notification opens only this site's pages.
- **iOS**: Safari delivers web notifications only to a site added to the home screen; elsewhere on iPhone and iPad the
  page explains that instead of offering a button that cannot work.
- **Off until configured**: the VAPID key pair is set as Worker secrets (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`), never
  in the repository. Without them `/api/push/key` answers `available: false` and the pages offer nothing.

### JCE-060 · 2026-11-17 · Accepted (operator) — 財務で探す: screening on printed figures, in the browser

The operator's implementation plan (P1-2, 2026-11-17) asked for a simple financial screening. It lives at
`/screening` (「財務で探す」; `/explore` already serves つながりをたどる, JCE-052).

- **Only figures the site already shows**: latest revenue and employees as printed, 5期の売上高の伸び (latest ÷ five
  years earlier, as on the industry pages), and the two ratios JCE-038 allows (純利益率・海外売上高比率), computed by the
  same code (`companyMetrics`, `revenueGrowth5y`). No stock-market figure, no score, no ranking label: invariant 4 holds.
  Industry and 本社の都道府県 come from the entry and the EDINET code list.
- **A missing figure is not a pass and not a zero**: a company without the figure a condition asks about is left out
  and counted, and the page says how many (「データなし」). Sorting puts such companies last.
- **Nothing leaves the browser**: `/screening.json` (about 2,900 rows, released companies only) is built with the
  site and filtered on the reader's device. Saved conditions (three per browser) are kept only through
  `src/lib/storage` (`screening-saved-conditions`).
- `tests/screening.test.ts` holds the rules and checks three conditions against counts read straight from the data
  files: 自動車 × 1兆円以上 (27 companies), 純利益率10%以上 × 従業員1,000人以上 (272, 14 データなし), 東京都 × 5期で1.5倍以上 (406).

### JCE-061 · 2026-11-17 · Accepted (operator) — 企業を見比べる: two or three companies side by side

The operator's implementation plan (P1-3, 2026-11-17) asked for a side-by-side comparison of two or three companies,
shared by link, with the third company as a premium benefit.

- **`/compare?ids=a,b,c`**, reached from 「見比べる」 on every company page and from the footer. The address is the whole
  state, so a link opens the same comparison; which companies a reader picks is never sent anywhere — the page draws
  them in the browser from `/compare.json`, built with the site (released companies only).
- **Only what the company page already shows**: the latest year's revenue, net income and employees as printed, with
  the filing's own labels; 純利益率 and 海外売上高比率 (JCE-038) and 5期の売上高の伸び (JCE-041/043) from the same code
  (`companyMetrics`, `revenueGrowth5y`), labelled 計算値 with the formula. A figure not printed shows 「データなし」. Under
  the table, each company's filing and fiscal year, linked. No verdict and no "which is better": invariant 4 holds.
- **設立年 is not shown.** The entries hold no founding date as a field, and a history event's year is not always the
  founding of the present company (トヨタ自動車's 1937 is トヨタ自動車工業). It is added only when the data has it.
- **Plan**: two companies free, three with the YUGENQ premium plan (`COMPARE_LIMITS`, a setting for P2-1). As with
  JCE-043 the gate is a view switch over public figures. The premium gate now keeps the address's query when it sends
  a buyer to checkout, so the reader returns to the same comparison.
- 最初の一社's own 見比べ (industry, business and the reader's notes) is a different feature in another project; its
  『準備中』 is lifted there, separately (D-040: nothing is shared in code).

### JCE-062 · 2026-11-17 · Accepted (operator) — 業界ランキング from the registered data only

The operator's implementation plan (P2-3, 2026-11-17) asked for regularly published indicators, including an
「産業タイプマップ」 built from diagnosis answers. The operator chose (2026-11-17) the rankings only: the map would need
answers sent to a server, which the diagnosis site's invariant 6 forbids, so it is not built.

- **`/rankings`** and four pages: 海外売上高比率が高い業界, 売上高の伸びが大きい業界, 従業員数の伸びが大きい業界,
  純利益率が高い業界. Each value is the one `buildIndustryFigures` already gives the 業界の数字 tab (JCE-042/047) —
  `src/lib/rankings.ts` only orders them — so a ranking cannot disagree with the industry pages.
- **Method on every page**: the formula, how many companies stand behind each industry's figure, how a missing figure is
  handled, and which fiscal years the latest figures are. An industry with fewer than five companies behind its
  figure is listed apart, not ranked. The wording is an order (「〜が高い業界」「大きい順」) and says it is not a verdict.
- **Follows the data**: the pages and their share images are built with the site, so a data update re-ranks them;
  nothing is edited by hand.
- **Share images** (`opengraph-image.tsx`) are drawn at build time by `next/og` with a subset of Noto Sans JP (OFL,
  `src/assets/fonts/og`), because `next/og` cannot read the WOFF2 files the pages use. `tests/rankings.test.ts` fails
  when an image would need a character the subset lacks, and checks each ranking's top entries against sums and
  medians taken straight from the data files.

### JCE-063 · 2026-11-17 · Accepted (operator) — A reading order for job hunting on every industry page (P2-2)

The operator's implementation plan (P2-2, 2026-11-17) asked for a path between the 企業タイプ診断 and this site.

- Under 業界の仕組み, every industry page with companies shows 「就活で〇〇業界を調べるなら」 (`#job-path`): read how
  the industry works; line up its three largest companies by latest printed revenue on 見比べ (JCE-061) — a size,
  said to be not a ranking of good or bad; check the fit on the 企業タイプ診断, whose premium ES advice is mentioned in
  one line. The 企業タイプ診断's matched industries link here (its CTS-043).
- The link to the diagnosis is an ordinary link; a click sends the event name `encyclopedia_to_diagnosis`, after
  consent only (JCE-056). Nothing about the reader goes with it.

### JCE-064 · 2026-11-17 · Accepted (operator) — Premium benefits here, and the 7-day trial (P2-1)

The operator's implementation plan (P2-1, 2026-11-17) asked to rebuild the YUGENQ premium plan around what exists and
to add a 7-day trial; the 企業タイプ診断 site sells it (its CTS-044).

- **Benefits here, each a setting**: 3社の見比べ (`COMPARE_LIMITS`, JCE-061), 20 saved conditions in 財務で探す
  (`SAVED_CONDITIONS_LIMITS`, JCE-060; free keeps 3), and no ads — the ad unit draws nothing, not even its label,
  and loads no ad script for a reader with the plan. 業界比較 and 財務の深掘り (JCE-043/044) are unchanged.
- **Not a benefit**: notifications for followed companies have no per-plan limit (`PUSH_MAX_COMPANIES` is unset, so
  everyone is unlimited); a larger limit is not sold until a smaller free one exists.
- **Trial wording**: `PLAN_TRIAL_DAYS` in `src/lib/plan.ts` says what the plan's Checkout gives; the premium gate's
  button reads 「7日間無料で試す（その後 月額390円）」 and says cancelling within the trial costs nothing. The number
  follows the 企業タイプ診断 site's, which owns the Checkout.

### JCE-065 · 2026-11-17 · Accepted (operator) — Moving a reader's lists to another device by an e-mailed link (P2-4)

The operator's implementation plan (P2-4, 2026-11-17) asked for moving browser-only data between devices without
accounts. The operator chose (2026-11-17) the encyclopedia's own lists only; the 企業タイプ診断's answers and results
are not moved (its invariant 6).

- **What moves**: follows, recently viewed, followed industries, saved screening conditions (`src/lib/sync-data.ts`,
  shared by the page and the Worker). Not the purchase code (its own e-mail recovery exists), not notification
  subscriptions (each belongs to one browser; the new device switches them on itself), not activity counts.
- **How**: 設定 → 「別の端末で引き継ぐ」 posts the lists and an address to `/api/sync/start`. The Worker stores the
  lists in D1 (`sync_transfers`, migration 0002) under the SHA-256 of a random one-time token, mails
  `https://kigyo-hyakka.com/sync/#t=<token>` through Resend, and keeps nothing else — no address, IP or user agent.
  The token is in the fragment, which browsers never send; `/sync` removes it from the address at once.
- **Limits**: 30 minutes, read once (`DELETE … RETURNING`), withdrawn by the sending browser (a second random key it
  keeps), replaced by its next link, pruned by the half-hourly schedule; `SYNC_LIMIT` 6 requests a minute per IP.
- **Merging, never overwriting**: the receiving page shows what would be added and writes only after 「この端末に取り込む」;
  lists are united, nothing on the receiving device is dropped.
- **Identifiers and notifications**: the transfer's keys are random and short-lived and are never tied to a push
  subscription (whose id is the hash of its own endpoint); nothing links either to a person.
- **Operator**: apply migration 0002 to the production database; `RESEND_API_KEY` is already a Worker secret, and
  the sender `sync@kigyo-hyakka.com` uses the domain Resend already sends from. Without a key the feature reports
  itself off.

### JCE-066 · 2026-11-18 · Accepted (operator) — 1株当たり配当額 and 発行済株式総数 as printed; no prices (P1-4)

The operator's implementation plan (P1-4) asked for share price, market value and dividend yield as reference figures.
Its own condition was to check first that a provider allows them to be shown: J-Quants (JPX) is limited to private
use by individuals and forbids showing its data to others (its corporate service, J-Quants Pro, needs a contract), and
EDINET DB carries no share prices. The operator chose (2026-11-18) to show only what the 有価証券報告書 prints.

- **`shareFacts`**: 1株当たり配当額 (円) and 発行済株式総数 of the 提出会社, from 主要な経営指標等の推移 (XBRL
  `DividendPaidPerShareSummaryOfBusinessResults` and `TotalNumberOfIssuedSharesSummaryOfBusinessResults`, the filer's own
  context first), for the year the entry's newest financials come from, with the filing as its source. Extracted by
  code (`shareFigures`), never typed; a missing or ambiguous figure is left out.
- **Kept current like 従業員の状況**: written by `backfill-value-chain` for registered entries, by `draft-entry` for new
  ones, carried by `refresh-financials` with a newer filing; a facts-layer field (`ownership.mjs`).
- **On the page**: two cells in 比較の目安, marked as printed values, with the line that price, market value and yield are
  not shown. Invariant 4 says so too. A price feed would need a licensed source (e.g. J-Quants Pro) and a new decision.

### JCE-067 · 2026-11-18 · Accepted (operator) — A pre-registration update is committed with the registration, not before

On 2026-11-18 the update of `figures-only` entries to a newer filing ahead of their registration ("procedure b") was
committed to main on its own three times (canbas, tms, stemrim). Each time the newer filing left a figure blank; the
integrity rule asks for `needs-attention` for that (invariant 1), but registration refuses any entry that is not
`figures-only` (double registration guard in `autopilot-lib.mjs`), and only the registration merge sets
`needs-attention` with its note. Between the two commits main failed `tests/data-integrity.test.ts`, which stopped the
daily financial refresh and every backfill gated on it.

- **Rule**: the pre-registration update travels with the registration (the staging merge), as 1d0f0ea7 already did for
  workforce. Not setting `needs-attention` early: that would break the registration guard.
- stemrim's update (52450851), committed alone, is reverted to its last passing state; it returns with its registration.
- CLAUDE.md says so, for every session that runs the procedure.

### JCE-068 · 2026-11-18 · Accepted (operator) — Security hardening after an authorised audit of the YUGENQ services

The operator asked for a demonstration attack on his own services and for the weak points found to be fixed, repeatedly.
A non-destructive audit (external probes with curl + code review; report in the operator's audit folder, not this repo)
found the content itself well guarded — no exposed secrets or sensitive paths, no CORS reflection, parameterised SQL,
push endpoints allow-listed — and the transport/header layer weak:

- **Plain HTTP served the site.** `http://kigyo-hyakka.com/` answered 200; an HSTS header received over plain HTTP is
  ignored, so a first visit could be intercepted. The Worker now upgrades every http:// request itself
  (`httpsUpgradeTarget`), so the guarantee is in code rather than only in a Cloudflare dashboard setting.
- **The Worker sets the security headers on every response it serves** (`withSecurityHeaders`): pages, the 404 page and
  the /api/push + /api/sync JSON answers. HSTS gains `includeSubDomains` (preload stays a separate, later step: it is
  only safe once every subdomain is confirmed HTTPS-only). The static export's `_headers` states the same values.
- **/sw.js had lost its own rules in production**: `next.config.ts` gives it `no-store` and a restrictive CSP, but
  `scripts/build-static.mjs` never wrote that block into `_headers`, and the live file was cacheable under the generic
  policy. The block is now written, and the Worker sets the same rules on the response, so they no longer depend on
  `_headers` alone.
- **A full Content-Security-Policy is sent Report-Only** (same value in `next.config.ts`, `worker/index.ts` and
  `scripts/build-static.mjs`): it records what an enforced `script-src` would block, without breaking AdSense /
  Analytics. Enforcing it is a later decision, taken from what the reports show.
- **Rate limits no longer key on a spoofable header**: `clientAddress()` preferred the first `x-forwarded-for` value,
  which the client itself supplies, so the admin-login and report limits could be rotated away. `cf-connecting-ip`
  (written by Cloudflare, not the client) now wins, then `x-real-ip`.
- **`/.well-known/security.txt`** (RFC 9116) points vulnerability reports at the contact page.
- Out of this repo, recorded for the operator: the diagnosis site shares the plain-HTTP and CSP findings, and its
  /api/* answers carry no security headers; both need the same treatment in that repository plus the Cloudflare
  "Always Use HTTPS" setting as a second layer.

### JCE-069 · 2026-11-18 · Accepted (operator) — Notifications by e-mail, for readers whose browser will not show them

JCE-059 chose Web Push alone ("no address to hold"). In use, the browser's permission is what stops it: Safari on
iPhone offers it only to a site on the home screen, many browsers block or silence the prompt, managed PCs forbid it,
and a reader who once said no is never asked again. The operator asked (2026-11-18) for the news to reach readers
anyway — chosen when the address is registered, and receivable later.

- **Three ways, none required** (お知らせ › 受け取り方): the お知らせ list itself (as before — every new filing of a
  followed company stays there to read later, no permission, nothing sent), **e-mail**, or the browser's notifications
  (JCE-059, unchanged). Where push cannot work or was refused, the company page points to 「メールで受け取る」.
- **What the reader chooses at registration**: the address and the kinds of news — 新しい決算の公開 (有報・半期・短信)
  and/or 掲載内容の更新 (訂正) — for every company they follow. The list follows the browser's follows (`MailSync`, as
  `PushSync`); unfollowing everything ends the sign-up.
- **Double opt-in**: nothing is sent but the confirmation mail until its link (24 hours, once) is opened; an
  unconfirmed address is deleted after 24 hours. Registering again from the same browser replaces the earlier sign-up.
- **What is stored** (D1 `kigyo-push`, `migrations/0003_mail_notify.sql`): the address, the company ids, the kinds,
  a random stop key and the hash of the browser's key. The browser keeps its key and only a masked address
  (`mail-notify`). This departs from JCE-059/JCE-065's "no address held" for this one feature, on the reader's choice,
  and the privacy policy says so (`/privacy#mail`).
- **Stopping**: every mail carries a stop link (`/notifications/mail/#s=…`) and RFC 8058 one-click headers, so the
  mail client's own 配信停止 works; お知らせ › 「メールの配信を止める」 too. Each deletes the address at once.
- **What is sent and when**: the same facts as push (`messageFor`) and the company pages, after the push run in the
  same half-hourly schedule, from the same live `/updates.json`, with its own `mail_seen` so neither channel holds the
  other back. One mail per address per run lists every followed company with news, so a busy filing day is one mail.
  At most `MAIL_SENDS_PER_RUN` (default 40) mails a run; `mail_delivered` remembers who already got which event, and
  the rest go out in the next run. Sent through Resend from `notice@kigyo-hyakka.com` (`MAIL_NOTIFY_FROM`).
- **Abuse**: sign-ups only from this site's pages (Origin), JSON only, 64 KB at most, rate-limited per IP and per
  recipient address (`MAIL_LIMIT`), so the confirmation mail cannot be used to flood someone's inbox.

### JCE-070 · 2026-11-18 · Accepted (operator) — 戦略と強み made to read at a glance on a phone

The operator asked (2026-11-18) for the 戦略と強み section to be easier to grasp, on phones too, for every company. On a
phone it ran about four screens of stacked text. Same data and the same company words (JCE-055 unchanged); only the
layout changed, in the shared component, so all 3,326 entries with the section get it at once:

- **The three questions side by side on a phone**: 成長戦略・競争優位性・業界内の位置づけ are swiped through (CSS scroll
  snap, no script), the next card peeking in, a 「横にスワイプ」 hint and n/total on each card; a wide screen stacks them
  as before. Each question carries an icon (成長 ↗, 強み 🛡, 位置 📍) so the three read as three different answers.
- **The industry flow in one line**: a chain industry's stages read left to right with arrows and wrap, instead of a
  column of boxes — the whole flow fits on a phone screen; the company's stage is still marked when it is known.
- **The growth legend only when there are two colours** — a lone 「そのほかの事業」 key explained nothing.

### JCE-071 · 2026-11-19 · Accepted (operator) — Filing alerts carry the verified figures, not just the fact

The operator asked (2026-11-19) to make the high-entry markets concrete, starting with disclosure alerts. The
market line is already drawn by others (IR BANK's alert β, 2026-11-06: free is a next-morning digest, instant is
paid), and every competitor's alert stops at the filing title. What none of them sends is the verified content.
JCE-059/069 already deliver the fact within the half hour; this decision adds what the filing actually says.

- **The event carries its figures.** `buildUpdates` adds, for a yuho / hanki / tanshin event, a summary built only
  from the entry's own printed figures for the period the filing reports: the period label, revenue and net
  income (the two figures prose may cite, invariant 4). No computed change rate is added; where the filing itself
  prints a change rate it is the filing's, cited as such. A correction event carries no figures.
- **Every channel shows it.** The お知らせ list shows the summary under the event; the push body and the mail body
  include it when present (`messageFor` in the worker), still a fact and never advice, still opening only the
  company's page.
- **No new store, no new permission.** The summary rides in `/updates.json` like the event itself; the worker
  reads it from the live file it already polls. Nothing about a reader changes.
- **Later, not now**: per-kind subscription filters (a D1 migration) and the followed companies' upcoming
  announcement calendar from the EDINET DB calendar the pipeline already reads (JCE-049) are separate decisions
  when they are built.

### JCE-072 · 2026-11-19 · Accepted (operator) — A first course: 有報の読み方入門, built from the quiz pool

The operator asked (2026-11-19) to systematise the learning side: the demand is not more data but a guided way to
read it (NISA accounts 26.47M with 38.0% never used, FSA 2025-03; the top reason for not investing is not knowing
how, 28.8%, JSDA 2024). The quiz pool (JCE-052) is already generated from printed figures with the answer's basis
written out; this decision arranges it into a course instead of a daily lottery.

- **`/learn`**: a twelve-step course, each step one pool question grouped by theme (事業の姿 → 5期の数字 →
  事業別の売上 → 海外の売上 → 四半期の動き), the explanation shown after answering, and a link into the company
  page section the question came from, so a step ends inside a real entry.
- **Progress is the reader's own**: steps done and the course badge live in `src/lib/storage/` with the streak
  and achievements (JCE-052); nothing is sent anywhere. The daily question is unchanged and counts as its step
  when it belongs to one.
- **The journey is one**: the course is linked from the diagnosis result's learning path and from 最初の一社, and
  its last step leads to following a company (JCE-059), which is where the alerts of JCE-071 begin.

### JCE-073 · 2026-11-19 · Accepted (operator) — The premium company report: printable, comparable, and still only verified figures

The operator asked (2026-11-19) for the B2B form of the encyclopedia: a company's data summarised so a premium
reader can print it, analyse it and compare companies — with the quality bar set from what real services sell
(market research 2026-11-19: TDB/TSR credit reports, Shared Research's sponsored reports, SPEEDA's comps).
What is bought in those markets is not data but a per-purpose judgement format; what none of them can offer is a
figure traceable to its filing. The report is therefore an exit of the same supply chain, under the same
invariants — and two of the research's top recommendations are refused by them: no stock price or valuation is
ever added (invariant 4), and no credit score or failure probability is invented (a fabricated judgement would
spend the trust the verification exists to build).

- **The one-page summary** (`/companies/[id]/report`, premium): modelled on the first page of a TSR report with
  the rating replaced by verified facts — the company's own description, five periods of printed figures, the
  segment and region composition of revenue, its industry position from the computed layer below, and every
  figure's source. A print layout of its own (the diagnosis site's CTS-037 pattern), made to be handed to a
  third party: premium includes the right to present it, which the credit bureaus expressly forbid.
- **The computed layer**: metrics computed from printed figures only, each labelled 計算値 — margins beyond the
  three prose ratios of JCE-038 live here, in tables, never in prose — with the industry median, quartiles, the
  company's rank and percentile beside them (the industry is the full listed population under one definition,
  which is the moat). Comparison extends `/compare` (JCE-061) with the same table for two to five companies
  and the same print layout.
- **Data added in this order, each with its source**: (1) segment profit and margin from the filings' segment
  information; (2) major shareholders, holder categories and officers, from the annual filing; (3) company
  forecasts and medium-term plan targets from the 決算短信 — always badged 会社予想（短信） apart from
  有報検証済み, with the forecast's progress against the recorded quarters updated by the existing pipeline;
  (4) capital expenditure, depreciation and R&D from the annual filing.
- **What it never becomes**: no advice and no rating (invariant 4), no contact or personal data, no unlisted
  companies, and the free entry page is unchanged — the report is a premium arrangement of what is already
  public on the site plus the computed layer, not a paywall over facts.

## JCE-074 — 2026-11-20: AdSense 却下（有用性の低いコンテンツ）への対応：独自編集コンテンツの層を作り、未完成の公開面をなくす

**背景（実測、2026-11-20）**: AdSense の審査結果は却下。管理画面に明示された理由は「有用性の低いコンテンツ」1件のみ。サイトの所有権確認は通過、ads.txt は承認済み。広告コードが描画されていない件（JCE-039、ADSENSE_SLOT=null）は指摘されていない。公開ページの本文量は中央値 約2,400字（最短859字）で薄くはなく、却下の主因は「有報データから自動生成されたテンプレートページの集合」という見え方と、開設初期でトラフィック信号が弱いことにあると判断する。加えて /features が「特集はまだ公開していません」の空ページのままサイトマップに含まれ、業界ページに「解説は準備中」の表示が残っている。未完成の公開面は審査で直接のマイナスになる。

**決めること**:
1. **未完成の公開面をなくす。** 空のページ、準備中表示、プレースホルダー文を公開面に残さない。内容が無いページは、内容ができるまでサイトマップと導線から外す（ページ自体の削除ではなく公開ラインの管理として行う）。
2. **特集（/features）を実装し、独自編集記事を公開する。** 記事は掲載企業の検証済み数値（印字値と、計算値と明記した集計）だけから書く横断の読み物とし、各記事に出典と集計の範囲を明記する。企業ページの要約の寄せ集めにしない。本文で使える数値は従来どおり売上高と純利益（不変条件）、集計の計算値は「計算値」と表示する。
3. **再審査は対策の本番反映後に1回だけリクエストする。** 無変更での再申請はしない。反映後の再申請までは、登録の進展（公開社数の増加）と通常の更新を続ける。
4. **広告の実装方式（JCE-039）は変えない。** 理由に挙がっていないため。承認後に ADSENSE_SLOT を設定する従来手順のままとする。

**やらないこと**: 記事量産のための薄い自動生成記事、キーワード詰め込み、トラフィックの購入。百科事典の哲学（出典拘束・誇張なし）の外にある対策は採らない。

## JCE-075 — 2026-11-20: 百科事典のプレミアムゲートを当面全開放する（広告と読者獲得を優先）

**背景**: 収益の柱を広告（AdSense、再審査中）に移し、読者獲得を優先する方針に切り替える。百科事典のプレミアム機能（JCE-043 のゲート、JCE-071〜073 の成果を含む）は本番に入った直後で、課金が読者の到達を妨げる段階にある。プラン自体の価値づくり（分析レポート等）は、読者基盤が育ってから別途行う。

**決めること**:
1. **このサイトのプレミアムゲートを全開放する。** 実装は `src/lib/plan.ts` の `PREMIUM_FEATURES_OPEN = true` の1点に集約する。対象は PremiumGate の全使用箇所（企業ページの財務の深掘り、企業レポート、業界の数字で見る、見比べ3社目）、見比べの社数上限（3社）、スクリーニングの保存条件上限（20件）。フラグを false に戻せばゲートは元どおりに戻る。
2. **プランそのものは変えない。** 販売（企業タイプ診断サイトの Checkout）、価格、トライアルは従来どおり。既存加入者の扱いも変えない。
3. **広告の出し分けは実プランで判定し続ける。** 広告ユニットはフラグではなく実際の加入状態だけを見る。無料読者には広告、加入者には広告なし、という広告モデルの線引きを保つため。
4. **ヘルプの案内を実態に合わせる。** プレミアムの増分は「広告が表示されなくなること」と「企業タイプ診断の全機能」と案内し、このサイトの機能は全て無料公開中と明記する。

**やらないこと**: プランの値下げ・廃止、診断サイト側のゲート変更、ゲート部品や購入導線の削除（再び閉じるときに必要）。

## JCE-076 — 2026-11-21: 型チェックのメモリ削減 — resolveJsonModule を切り、tsconfig を extends で間接化する

**背景（実測、2026-11-20〜21）**: PR#44 の本番ビルドは `next build` の型チェック段階で JavaScript heap out of memory（既定上限 約2,049MB）となり失敗した。原因はコードではなく型プログラムの大きさ: `resolveJsonModule: true` のため、生成バレル `src/data/companies/index.ts` が静的 import する企業 JSON 約3,900社分が全て推論リテラル型としてプログラムに入り、tsc の実測で 5,162 ファイル / Memory used 2,791,370K だった。企業数が増えるほど悪化する構造。PR#45 でビルドのヒープを 4096MB に上げて急場をしのいだが、恒常対策としてここで型側を痩せさせる。

**決めること**:
1. **JSON モジュールの型は `unknown` とし、検証は実行時に寄せる。** `src/types/json-modules.d.ts` に `declare module "*.json"` を置き、`resolveJsonModule` を切る。内容 JSON は全て読み込み時に検証される（企業・業界・用語は `parseContent` の zod スキーマ、本社・ウェブサイトも static-repositories で同じ）ため、推論型を捨てても検証の強さは変わらない。直接読む数ファイル（日本地図、released-with-notes、テストでの利用）は import 側に型注釈を付ける。
2. **tsconfig は `tsconfig.json`（extends のみ）＋ `tsconfig.base.json`（実体）にする。** Next.js 16.3.5 は `verifyTypeScriptSetup` → `writeConfigurationDefaults` で tsconfig.json を書き戻し `resolveJsonModule: true` を強制するが、同関数には「tsconfig が `extends` か `references` を持つ場合は書き換えを bail する」分岐がある（node_modules/next/dist/lib/typescript/writeConfigurationDefaults.js で確認）。また型チェック本体（runTypeCheck.js）のオプション合成は `{ ...requiredConfig, ...effectiveConfiguration.options }` でユーザー設定が後勝ちなので、解析済み設定の `resolveJsonModule: false` が Next の要求値に勝つ。`next dev --webpack` 起動＋企業ページ描画の前後で tsconfig 両ファイルのハッシュが不変であることを実測して確認した（2026-11-21）。この間接化を将来 tsconfig.json へ戻す（inline 化する）と書き戻しが復活し、ビルドが再び落ちる。戻さないこと。
3. **実測効果（単体 tsc、`--extendedDiagnostics`、tsbuildinfo 削除後の比較）**: プログラム 5,162 → 1,194 ファイル（JSON 3,969 → 0）、Memory used 2,747,756K → 644,051K（約 −77%）、Total time 43.16s → 18.55s。新規エラー 0 件（変更前後でエラー集合は完全一致、残る 142 件は検証環境に .next/types と next-env.d.ts が無いための既知の対象外のみ）。
4. **フォールバックは PR#45 のヒープ 4096MB。** 将来の Next のバージョンアップで extends 回避が効かなくなった場合（tsconfig.json が書き戻される、`resolveJsonModule` が true に戻る等）は、この対策は静かに失効し、ビルドは 4096MB ヒープで当面持ちこたえる。Next を更新したら、dev 起動後に tsconfig.json が書き換わっていないかを一度確認すること。

**やらないこと**: データ JSON と生成バレル（src/data/companies/index.ts）への変更、`typescript.ignoreBuildErrors` 等での型チェック自体の無効化。

**補足（2026-11-21）**: 静的書き出しビルド（scripts/build-static.mjs）は固定リストのルートファイルを作業コピーへ複製するが、そのリストに `tsconfig.base.json` が無く、コピー側の tsconfig.json が実体の無い extends になっていた。リストに tsconfig.json と並べて追加した。

## JCE-077 — 2026-11-21: ファーストビューの情報密度を上げる（ワードマークは「ラベル」であって「ポスター」ではない）

**背景（運営者の指摘、2026-11-21）**: 企業ページを開いた瞬間の情報量が少なく、主要な数字（売上高・純利益・従業員数）に届くまでスクロールが多い。原因は情報の不足ではなく配置で、英字ワードマークが最大5.5remの表示サイズで画面を占有し、説明文の大きな行間と余白が KeyFacts を折り返し以下に押し出していた。他ページにも同型の問題（業界ページのワードマーク、一覧カードのワードマーク、学習ページの上部余白）がある。

**決めること**:
1. **ワードマークはラベルサイズに統一する。** 企業ヒーローは最大2.25rem、業界ヘッダーは最大1.75rem、一覧カードは最大1.625rem。英字名は識別の手がかりとして残し、画面の主役にはしない。
2. **密度は構成で作り、指標は増やさない。** ヒーローの KeyFacts は従来どおり「規模だけ」（不変条件4: 成長率や順位を3秒レイヤーに置かない）。余白と文字サイズの圧縮で、説明・事業チップ・KeyFacts・操作ボタンまでをスマホのファーストビューに収める。
3. **同型の圧縮を他ページにも適用する。** 業界詳細ヘッダー、企業カード、学習コース（/learn）、企業レポート、有報トップのヒーロー余白。内容・データ・順序は変えない。

**やらないこと**: ファーストビューへの成長率・ランキング等の追加（不変条件4）、セクション構成や本文の変更、デザインシステム（書体・色）の変更。

## JCE-078 — 2026-11-21: 企業分析SaaSを構築する（5観点の分析レポートと分析データの有料化）

**背景**: JCE-075 で百科事典の既存機能は全て無料に開いた。運営者の提案（2026-11-20）: 企業分析のフォーマット（システム）を作り、経済指標・財務データから企業の優位性を測ってレポート形式で表示し、分析データを有料化する。仕様案は docs/jce-078-analysis-saas-spec.md に置く。

**決めること**:
1. **分析は5観点で構成する。** 規模と地位／成長／収益性／財務の安定／外部環境との接続。土台は JCE-073 の計算指標レイヤー（既存10指標: 純利益率・利益率・自己資本比率・総資産回転率・1人あたり売上高/純利益・海外売上高比率・前期比・5期の伸び）で、分布規則（同種の利益行のみ、母数5社未満は分布なし、比較対象は最新期400日以内）と「計算値」の明記を継承する。
2. **外部環境は経済指標スナップショットで接続する。** データブック登録済みの公的統計から約15指標を repo 内コンテンツ（src/data/indicators/）として持ち、業界との対応表で結ぶ。接続の説明は構造に限り、因果は主張しない。ファンド等の見通し文書は素材にしない。更新は月次（X月次分析の取得に相乗り）。
3. **有料化は新規の分析層に限る。** JCE-075 で開いた範囲は再び閉じない。ゲートは plan.ts に PREMIUM_FEATURES_OPEN と独立に新設する。販売は既存プラン（診断サイトの Stripe）の上位層を基本形とする。
4. **会社数に比例する新規ルートは作らない。** 分析は既存のレポートページの拡張とし、新規ルートは /analysis と指標ページ（指標数分）のみ（2026-11-21 の静的ファイル数上限の教訓）。

**やらないこと**: 総合スコア・格付けの創作、投資助言に当たる表現、株価・時価総額・PER/PBR、与信判断（倒産確率・信用評点）、JCE-075 の無料範囲の再有料化。

## JCE-079 — 2026-11-21: 静的書き出しを複数 Worker に分割し、無料枠で公開し続ける

**背景**: 2026-11-21、静的アセットが37,018ファイルに達し、Workers Free の上限（1バージョン20,000ファイル、エラー code 10304）を超えてデプロイが止まった。内訳は企業ページ（詳細＋企業レポート）が約36,300ファイルで、公開企業2,993社に比例して増え続ける。Workers Paid（月$5、上限100,000ファイル）も提示したが、運営者は分割方式（無料）を選んだ（2026-11-21）。

**決めること**:
1. **企業ページをプレフィックス単位でシャード Worker に分ける。** nihonkigyohyakka-c1、-c2、… が /companies/<prefix>* を担当する。シャードも本体と同じ worker/index.ts を走らせ、セキュリティヘッダーやリダイレクトの振る舞いを揃える。カスタムドメインと cron（通知）は本体のみに置き、二重発火を防ぐ。/api/* はシャードへ回らない。
2. **分割は scripts/partition-static.mjs がデプロイのたびに実ファイルから再計算する。** 企業をプレフィックス atom（先頭1文字、ファイル数の多い文字は先頭2文字）単位でまとめ、軽いシャードから詰める。生成する wrangler 設定には担当 atom のルートだけを書くため、ルーティングと実ファイルは常に対で一致する。シャード数は総ファイル数から自動で決まり、どのスライスも19,500ファイルを超える場合は実行を失敗させて止める（上限超過のまま出荷しない）。
3. **デプロイは GitHub Actions に一本化する。** .github/workflows/deploy-static.yml が1回のビルドから全スライスを切り、シャード→本体の順にデプロイする。公開リポジトリのため Actions の分数はかからず、Workers Builds の分数消費と、プロジェクトごとにビルドがずれてスライス間で不整合になる問題が消える。
4. **Workers Builds の自動ビルドは止める。** 二重デプロイを防ぐため、nihonkigyohyakka プロジェクトの Git 接続を切り、サーバー版プロジェクト（japan-company-encyclopedia）も同様に止める（ダッシュボード操作は運営者）。

**やらないこと**: Workers Paid への移行（運営者判断で見送り）、企業ページのデータ描画化（ファイル数を増やさない方式への移行は将来の選択肢として残す）、URL・ページ内容・デザインの変更。

## JCE-080 — 2026-11-21: ファーストビュー監査の続き — JCE-077 が届かなかったページの圧縮

**背景（実測監査、2026-11-21）**: JCE-077 の反映後、本番の主要ページをモバイル幅（390px）で実測した。(1) IndustryHero（写真帯）のワードマークが `clamp(1.75rem, 5vw, 3rem)` のままで、JCE-077 が決めた業界ヘッダーの上限 1.75rem を超えていた。業界詳細では同じ英字名がページヘッダーと写真帯の二箇所にファーストビューで出る（本番 HTML の出現順で確認）。(2) /companies は導入文（.prose-ja、17px・行間2で約13行≒440px）と大きな上下余白のため、検索欄が約750px、最初の企業カードが約810px の位置にあり、スマホのファーストビューに企業が1社も入らなかった。JCE-077 はカード側だけを直し、このページヘッダーには届いていなかった。(3) 業界詳細・業界ハブとも、タブ直下の最初のパネルに CompanySection の上余白（py-14）がそのまま効き、本文の開始が遅れていた。

**決めること**:
1. **IndustryHero のワードマークを業界ラベルサイズに揃える**（最大 1.75rem、ページヘッダーと同じ段）。写真帯の高さも h-36 / md:h-64 に圧縮する。写真は業界の説明素材であり、文字はキャプションに留める。
2. **/companies のヘッダーを圧縮する。** 上余白 pt-8 / md:pt-12、導入文は業界ハブの導入文と同じ 0.9375rem・行間7、一覧までの間隔は mt-8。文面・内容は変えない。
3. **タブを持つページの最初のパネルは上余白を絞る。** 業界詳細の「仕組み」と業界ハブの「業界一覧」は CompanySection の上余白を pt-8 / md:pt-12 にする。本文・順序・データは変えない。

**やらないこと**: トップページと企業ページのヒーロー（実測で検索・主要数値がファーストビュー内に収まっている）、/discover の導入部（JCE-074 の意図的な構成）、写真帯の文字そのものの削除（キャプションとしての役割の要否は運営者判断に残す）、デザインシステム（書体・色）の変更。

## JCE-081 — 2026-11-21: JCE-078 の Phase 1・2 を実装する（5観点フォーマットと指標スナップショット）

**背景**: JCE-078 の仕様（docs/jce-078-analysis-saas-spec.md）に基づく実装。Phase 3（課金・プラン連携・PDF・B2B単品）は行わない。

**実装したこと**:
1. **Phase 1 — 5観点フォーマット**（src/lib/company-analysis.ts）。既存10指標（report-metrics）を5観点に再編し、観点1に印字値（売上高・総資産・純資産・従業員数）の業界内順位・パーセンタイルを、観点4に純資産の推移と前期比（会計基準が前期と同じ場合だけ計算）を足した。レポートページに「分析（5観点）」部を追加し、入口ページ /analysis を新設した。
2. **無料／有料の境界**。無料は観点ごとの自社の値＋業界中央値。有料（分布の全体像・推移・セグメント構成との接続・指標連携）は plan.ts に PREMIUM_FEATURES_OPEN と独立の ANALYSIS_FEATURES_OPEN（初期値 false）で構造だけ用意した。JCE-075 で開いた範囲は再び閉じていない。既存プランで分析層が開くかどうかは Phase 3 の判断ポイントのまま残す。
3. **Phase 2 — 指標スナップショット**。スキーマ（indicatorSchema / industryIndicatorsSchema、zod＋data-integrity テスト）、/indicators/[indicator-id] ページ、業界対応表（src/data/industry-indicators.json、接続の説明は構造のみ・因果は書かない）を実装。初期指標は FRED（仕様が認める公的集計）から出典を確認できた7系列のみ: 日本の実質GDP（内閣府）・完全失業率、米国の実質GDP・消費者物価指数・非農業部門雇用者数・FFレート、ドル円相場。月次更新は scripts/indicators/fetch-indicators.py が担う。
4. **入れなかったもの**。仕様の開始15指標のうち、日本の消費者物価指数（FRED の OECD 系列 CPALTT01JPN657N が再確認時に 404・タイムアウトで検証できなかった）・企業物価指数・有効求人倍率・実質賃金・輸出額・経常収支・短観DI・鉱工業生産指数は、FRED の系列が古い（鉱工業生産は2024年3月で停止）か出典を確認できる形で取得できず、初回は見送った。e-Stat・日銀等の一次情報からの取得手順を別途用意してから足す。

**やらないこと**: Phase 3 の課金実装、総合スコア・格付け、投資助言、株価系指標、与信判断、会社数に比例する新規ルート、JCE-075 の無料範囲の再有料化。

## JCE-082 — 2026-11-22: ハイブリッド学習 Phase 1（マイクロレッスン＋決算定期便ページ）

**背景**: 市場分析（セグメント分析・既存サービスの不満調査・Duolingo形式の適用分析・投入後評価フレームワーク）の結論に基づく実装。主役は「個人投資家・投資を学ぶ人」で、最大の未充足は価格ではなく「数字の意味が分からない・学び方が分からない」という学習障壁だった。形式はハイブリッド——コースで基礎を作り、決算定期便で継続させる——を採る。今回の Phase 1 は学習層と定期便ページまでで、課金と配信は行わない。

**設計判断**:
1. **Duolingoから採るのは3要素のみ**。①3〜4分のマイクロレッスン＋即時クイズ ②週単位の軽い進捗表示（今週進んだレッスン数だけを数える。罰・損失回避・連続記録の圧はかけない） ③間隔反復の復習キュー（1→3→7→21日、間違えたら翌日）。捨てたもの: リーグ競争、ハート/Energy制、毎日強制の通知、ポイント経済圏。全面模倣をしない理由は規模の構造（課金率約9%×巨大な母数が前提の事業形式は個人運営では再現できない）にある。
2. **学習の核は「予測→開示→照合」ループ**。クイズに先読み型（「この会社の売上は前期より増えたか」を、数字を見る前に答えさせる）を入れ、回答後に2期分の印字値と計算値（前期比）で答え合わせをする。AIの無料要約が代替するのは「説明」であり、自分で読むプロセスは代替されない、という深掘り分析の結論に基づく。
3. **実データ連動クイズは2系統**。既存のクイズプール（JCE-052、2社比較型）はそのまま再利用し、新規に1社型の生成器（src/lib/lesson-questions.ts）を足した: 最新期の売上高4択（選択肢は前期の印字値・10倍・1/10という算術的な近傍のみで、他社の数字をこの会社の数字として並べることはしない）と、先読み型の増減問題（前期比の絶対値が売上3%・純利益5%未満の年と、純利益が赤字を含む期は出題しない）。全問題が sourceIds と出典タイトルを保持し、画面に出典注記を出す。増減の向きは計算値として計算式を併記する。
4. **進捗は localStorage**（src/lib/storage/ の microProgress ストア）。アカウント基盤は変更しない。理由: 既存の学習・エンゲージメント機能（JCE-052/059/072）がすべてこの方式で、読者データをサーバーに送らない設計が一貫しているため。週の進捗はレッスン完了日からの純粋な集計で、新しい記録は増やしていない。サーバー側の学習履歴と課金は Phase 2/3 の判断事項。
5. **決算定期便はページまで**（/digest）。データは既存の開示検知（JCE-052 の updates、JCE-071 の検証済み数字つき要約）を再利用し、今週・先週の開示に「この決算の読み方」（関連マイクロレッスン）と企業レポート（分析5観点）への導線を付けた。定期便の価値はニュースの速報性ではなく「学んだ読み方で変化を読む」ことに置く。メール/Push配信は Phase 2 に送った（フォロー中企業への通知は JCE-059/069 が既に担っている）。

**実装したこと**: src/lib/lesson-questions.ts（1社型クイズ生成）、src/lib/micro-lessons.ts（単元・レッスンの定義とプールへの決定的な束ね）、src/lib/review-queue.ts（間隔反復）、src/lib/jst-dates.ts（週の境界）、src/app/lessons.json（静的JSON）、/learn へのマイクロレッスン組み込み（12ステップコースは存続）、src/lib/digest.ts と /digest、sitemap への /digest 追加、tests/micro-lessons.test.ts。最初の単元「売上と利益の違いを実在企業で読む」（5レッスン・10問）を完成形で入れ、後の2単元は構成（レッスン名）だけを用意した。

**やらないこと**: 課金・プラン連携（ANALYSIS_FEATURES_OPEN は触らない。JCE-075 の開放範囲は再び閉じない）、配信（メール・Push）、リーグ等の競争要素、総合スコア・格付け、投資助言、株価系指標・与信判断の出題、会社数に比例する新規ルート。

**追加要件（2026-11-22、経営稟議評価から）**:
6. **ポジショニングは「分析訓練環境」**。商品は「金融知識を学べる」ではなく「実際の決算で、自分で読み、予測し、検証することで企業を見る力を鍛える訓練の場」として打ち出す。/learn と /digest の導入コピーは利用者が得る結果で書き、「決算ニュースを届ける」式の表現は使わない（定期便という名前は便りの形式を指すに留め、価値の主張は訓練に置く）。
7. **5ステップ体験の骨格**。1社を読む体験を STEP1 予測 → STEP2 開示 → STEP3 照合 → STEP4 フィードバック → STEP5 蓄積 で設計する。Phase 1 の対応: STEP1 は先読み型クイズ（数字を見る前に方向を答えさせる）、STEP2 は /digest の今週・先週の開示、STEP3 はクイズの答え合わせと企業レポート（分析5観点）、STEP4 は復習キュー（見落とした問題の再出題）、STEP5 は訓練の記録（完了レッスンと回答数の蓄積表示）。/learn に5ステップの案内を置き、各ステップから対応する場所へリンクした。**Phase 2 課題**: (a) 決算前に立てた予測を保存し、開示後にその会社の実績と自動で照合する仕組み（現行の先読み型は2期とも開示済みの数字で訓練するもので、未来の開示への予測ではない） (b) 能力変化の可視化（正答率の推移・観点別の弱点） (c) STEP4 の体系化（見落とした指標・改善点の自動整理。現行は復習キューによる再出題まで） (d) 予測と照合の履歴を会社ごとに束ねた「自分の分析履歴」ページ。
8. **データの来歴表示は対象期間を必ず併記**。クイズ（1社型）は対象期間（会計年度、増減問題では前期→最新期）をカードに常時表示し、出典タイトルと sourceIds を保持する。/digest は開示のタイトルと要約に対象期間（年度・四半期）を含める（訂正イベントは数字を持たないため対象外）。**残課題**: 取得日・指標の定義・修正履歴まで含む完全な来歴表示は、データ基盤側（revisions と sources の公開側への接続）の整備が要るため Phase 1 では行わず、出典と期間までの表示に留めた。
9. **継続の圧をかけない方針は維持**。ストリーク切れの警告・損失回避のコピーは入れない。訓練の記録は「失うもの」としてではなく「次の会社を選ぶ手がかり」として表示する。

## JCE-083 — 2026-11-22: 独自性システム（予測の保存と照合・分析の記録・来歴の完全表示）

**背景**: 経営稟議で商品ポジションが「分析訓練環境」に固定され、独自性は情報量ではなく (1) 予測→開示→照合→フィードバック→蓄積の体験、(2) 検証済みデータの来歴の透明性、(3) 利用者自身の分析記録の蓄積、に置くことが決まった。JCE-082 の Phase 2 課題 (a)〜(d) と、来歴表示の残課題（取得日・定義・修正履歴）を実装する回。

**設計判断**:
1. **予測は「次の年次決算の方向」だけを記録する**。企業ページと企業レポートに予測パネルを置き、最新期の印字値を基準に、売上と純利益が次の有価証券報告書で増えるか減るかを記録する。四半期は対象にしない（予測の単位は年次で揃える）。最新期の値が載っていない・0以下の指標は受け付けない（赤字からの「増える」は一つの方向として読めないため。JCE-082 の出題ガードと同じ）。コピーは訓練であることを明示し、売買の判断を促す表現は一切しない。
2. **改竄防止は構造で作る**。予測は会社×指標×基準期ごとに write-once（ストアが二度目を拒否する）。記録には記録日時と基準期を固定し、結果は保持しない——照合は表示のたびにサイト側のデータだけで導出するので、保存された記録を書き換えても的中は作れない。ローカル保存である以上、ブラウザの保存領域そのものを消せば記録は消える。これは「自分のブラウザの中の訓練記録」という性質として明示し、サーバーで保証する仕組みとは偽らない。
3. **照合の判定は JCE-047 の比較可能性ルールをそのまま使う**。基準期と実績期で会計基準または売上の集計範囲（revenueBasis）が異なる場合は増減を判定せず「照合対象外」と理由を表示する。同額は「増減なし」として、一致・不一致のどちらにも数えない。判定に使う実績は基準期より後の最初の年次レコード。
4. **能力はスコア化しない**。訓練の記録（/learn）が示すのは事実の積み上げだけ: 照合を終えた予測の件数と内訳（一致／逆の向き／増減なし）、答えた問題の種類（読み方の広がり）、単元ごとのレッスン完了、復習キューの間隔の分布、先月と今月の活動量の比較。利用者の能力を1つの数値に合成したり格付けしたりはしない——根拠のない合成指標は、企業の総合スコアを禁じるのと同じ理由で作らない。
5. **会社ごとの分析履歴は既存ページの拡張で作る**。新規ルートは作らず、/learn の「訓練の記録」に、レッスンの回答・予測・照合を会社ごとに時系列で束ねて表示する。/digest の先頭には自分の照合結果（開示が載って照合できるようになった予測）を出す。記録は「次の会社を選ぶ手がかり」として提示し、喪失回避のコピーは使わない（JCE-082 の方針を維持）。
6. **来歴表示は、既存データで裏付けられる項目だけを出す**。企業レポートに「このデータの確かめ方」ブロックを新設: 対象期間（期の範囲と最新期の期末日）、数字の出典（タイトルへのリンク・公表日・EDINET文書ID）と確認日、計算値の定義（指標ごとの計算式）、修正履歴（訂正を表す revision の記録）。**出さなかった項目と理由**: 数字ごとの「取得日時」はエントリに存在しない（出典ごとの確認日 accessedAt はあるので、それを表示した）。検証方法の詳細な手順書はデータに紐づく形では存在しないため、ブロックには方針の要約と /about の「データの出典と加工について」への導線に留めた。
7. **保存と配信の方式は JCE-082 を継承**。予測は localStorage（src/lib/storage/ の predictions ストア）、照合に必要な各社の年次数字は静的 JSON（/predictions.json）で配信する。アカウント基盤は変更しない。予測データそのものはブラウザの外に出ない。

**実装したこと**: src/lib/predictions.ts（予測の型・write-once の追加・照合の判定・予測データの構築）、storage への predictions ストア追加、src/app/predictions.json、src/components/engagement/prediction-panel.tsx（企業ページ・レポート共通の予測と照合）、src/components/engagement/digest-verifications.tsx（/digest の照合表示）、src/components/engagement/training-history.tsx（能力の変化と会社ごとの記録、/learn）、src/components/company/data-provenance.tsx（レポートの来歴ブロック）、MicroQuestion への kind の追加（履歴の分類用）、tests/predictions.test.ts。来歴の修正履歴のために RevisionRepository へ listCorrectionsForTarget を追加した——レポートページは全社分レンダリングされるため、list() の全件読み（約1万ファイル）を各ページで繰り返すことはできず、ファイル名（= revision id）が対象と訂正を名指しする性質を使い、候補だけを読んで内容で検証する方式にした。

**やらないこと**: 能力スコア・格付け、予測の編集・削除 UI、四半期への予測、メール/Push での照合通知（配信は別フェーズ）、課金・プラン連携、会社数に比例する新規ルート。

## JCE-084 — 2026-11-22: 学習ユニット2・3の完成（事業の姿を読む／四半期で、いまの動きを読む）

**背景**: JCE-082 で /learn のマイクロレッスン基盤と単元1「売上と利益の違いを実在企業で読む」が本番稼働したが、単元2・3はレッスン名のみの「準備中」表示だった。JCE-074 の原則（未完成の公開面を残さない）にも反するため、両単元を完成形にする。テーマ選定は「既存データで裏付けられるものだけ」を条件とし、着手前に全社のデータ所在を実測した（事業別売上 1,755社、地域別売上 88社、四半期・中間期は四半期レコード288社／中間期レコード2,089社、連結従業員数 3,690社、株式ファクト 3,894社）。

**設計判断**:
1. **単元2「事業の姿を読む」は、姿を数字で読む5レッスンにする**。何を売っている会社か（説明文クイズ）、事業セグメントと売上の内訳、海外売上比率、従業員と1人あたり売上、株主と所有。クイズは新しい生成種別で作る: 最大の事業（segment-top、その会社の事業同士が選択肢で、最大が2位の1.25倍未満なら出題しない）、海外売上比率（overseas-ratio、JCE-038 の計算値に算術的近傍の選択肢）、従業員1人あたり売上高（employees、JCE-081 の計算指標と同じ定義で、誤答は前期の値・2倍・半分）、発行済株式総数（shares、JCE-066 の印字値）。従業員のレッスンには連結従業員数の方向を問う先読み型（growth-employees、±2%未満の年は出題しない）を入れ、各単元に最低1問の先読み型を置く方針を単元2でも守る。提出会社のみの従業員数（workforce）は使わない——持株会社では本社の人数だけになり、連結の売上と割ると姿を誤るため。本文でその区別自体を教える。
2. **単元3「四半期で、いまの動きを読む」は、比べ方の単元にする**。四半期と通期の違い、前年の同じ時期との比較（quarterly-direction: 累計四半期の方向を先読み型で、±3%未満は出題しない。出典の種別——決算短信（EDINET DB）か半期報告書か——を解説に明記する）、進捗の目安、訂正の読み方、仕上げの予測への接続。最後のレッスンは JCE-083 の予測パネル（企業ページの「次の決算の予測と照合」）への導線とし、年次の先読み型で締める。
3. **進捗率は「前年通期との目安」としてだけ出す**。進捗率本来の物差しは決算短信の会社予想だが、会社予想はエントリに存在しない（JCE-073 の追加順序 (3) で将来追加予定、その際は「会社予想（短信）」バッジで実績と区別する）。存在しない数字で問題は作れないため、quarterly-progress は「今期の累計売上 ÷ 前年の通期売上」を計算値として出し、本文と解説で「進捗そのものではなく目安」と明示する。会社予想の区別は本文で教える。
4. **データのないテーマは見送る**。設備投資と減価償却の関係、大株主・所有者別の内訳、会社予想と実績の照合は、いずれもエントリにデータが無い（JCE-073 の追加順序 (4)・(2)・(3) の未実装分）。レッスン本文で読み方（有報のどこに載るか）に触れるに留め、問題は作らない。データが入った時点でレッスンを足す。
5. **仕組みは JCE-082/083 を変更しない**。束ねは buildMicroCourse のスロット方式のまま（単元2・3の仕様を追加し、全単元を束ねる）。進捗ストア・復習キューはそのまま乗り、訓練の記録の種別ラベルだけ新しい種別ぶんを追加した。新規ルートは作らない（/lessons.json の中身が変わるだけ）。

**実装したこと**: src/lib/lesson-questions.ts（生成種別7種を追加: segment-top / overseas-ratio / employees / growth-employees / shares / quarterly-direction / quarterly-progress。各社上限は既存と同じ72問）、src/lib/micro-lessons.ts（単元2・3の仕様と束ね）、src/components/engagement/training-history.tsx（種別ラベル追加）、tests/micro-lessons.test.ts（新種別の生成・ガードと、全単元の束ね・先読み型の存在を検証。JCE-082 の「後続単元は構造のみ」テストは本決定で置き換えた）。

**やらないこと**: 会社予想・設備投資・大株主データの新規収集（JCE-073 の追加順序に従い、データ整備は別タスク）、四半期への予測の拡張（JCE-083 の年次限定を維持）、進捗率を会社予想比と偽る表示。

## JCE-085 — 2026-11-22: 学習クイズの出典・期間の欠落修正（/lessons.json 全30問への引用付与）

**背景**: 本番確認（2026-11-22 03:14）で、/lessons.json の全30問のうち11問に構造化フィールド sourceIds・period が無いことが判明した。JCE-082/084 の規則「全問が sourceIds・出典タイトル・対象期間を保持し画面に常時表示」を厳密に満たしていなかった。

**欠落の原因**: 11問はすべて比較プール（JCE-052、src/lib/engagement-data.ts の buildQuizPool）由来だった。プールの QuizQuestion 型が出典・期間のフィールドを持たず、束ね側（src/lib/micro-lessons.ts の fromPool）もそれらを MicroQuestion へ渡していなかった。1社型の生成器（lesson-questions.ts）は JCE-082 の時点で全問に sourceIds・sourceTitle・period を付けていたため、欠落はプール由来の11問に限られた。内訳: revenue 2問、quarterly 3問、segment 2問、overseas 2問、describe 2問。うち9問は解説文に対象期間と出典種別（有価証券報告書／決算短信）が書かれていたが、構造化フィールドとしては無かった。describe 2問（describe-pole-to-win-holdings、describe-agora-hospitality-group）は解説文にも期間・具体的出典がなく「日本企業百科事典の解説から。」だけだった。

**設計判断**:
1. **プール側で引用を生成する**。QuizQuestion に sourceIds・sourceTitle・period を必須フィールドとして追加し、5種別すべてで生成時に埋める。比較問題（2社型）は両社のレコードの sourceIds の和集合、sourceTitle は正解側の会社の出典タイトル（解説文が両社の数字と期間を併記しているため）、period は両社の対象期間（一致すれば1期、異なれば「2026年3月期／2025年12月期」のように両方を併記）。
2. **describe 問題の出典は事業構造が指す有報**。説明文はエントリの一文要約で、内容は事業構造（businesses）の要約である。出典は、事業構造が指す sourceIds と一致する最新の年次レコード（＝その有報）とし、期間はその期。ポールトゥウィン: 有価証券報告書－第17期（2025/02/01－2026/01/31）、2026年1月期、yuho-2026。アゴーラホスピタリティーグループ: 有価証券報告書－第88期（2025/01/01－2025/12/31）、2025年12月期、yuho-2025。いずれも事業構造の sourceIds と最新レコードの sourceIds が一致することをデータで確認した。解説文も「{出典タイトル}（{対象期間}）の事業の内容から。」に改めた。
3. **出典が名指しできない問題は出さない**。出典タイトルが解決できない比較問題、事業構造の出典と一致する年次レコードが無い describe 問題は生成しない（欠落のまま出さない）。これは不変条件1・2の帰結であり、JCE-082 の出題ガードと同じ方針。
4. **再発防止は型とテスト**。MicroQuestion の sourceIds・sourceTitle・period を任意から必須にし、fromPool が3つとも渡す（渡し忘れはコンパイルエラーになる）。テストは3層: (a) プール生成の単体テスト（比較問題の両社引用、describe の事業構造由来の引用、根拠が無い場合の出題なし）(b) 実データテスト（プール全問に引用があること、describe 2問の出典・期間の完全一致）(c) 束ね後のテスト（コースに束ねられた全問に引用があること）。新しい種別・プールを足すときは、この3層のテストが欠落を検出する。

**実装したこと**: src/lib/engagement-data.ts（QuizQuestion への3フィールド追加、sourceTitleOf・periodsOf 補助関数、5種別への付与、describe の事業構造由来の出典特定と解説文の改稿）、src/lib/micro-lessons.ts（fromPool の受け渡し、MicroQuestion の3フィールド必須化）、tests/learn-course.test.ts（JCE-085 の単体・実データテスト、既存の segment・quarterly フィクスチャへの出典追加）、tests/micro-lessons.test.ts（束ね後の全問引用テスト）。/quiz.json（12ステップコースと日替わりクイズの共有プール）も同じ修正の恩恵を受け、出力に引用が付くようになった。表示側（micro-lessons.tsx の「対象期間」「出典」表示）は既にフィールド対応済みで変更なし。

**やらないこと**: 会社予想・設備投資・大株主データの新規収集、describe 問題の出典を説明文の執筆履歴に遡ること（説明文に sourceIds が存在しないため、事業構造由来の帰属を約束として記録する——説明文を別の文書から書き直す場合は帰属も事業構造とともに移すこと）、総合スコア・格付け、投資助言、株価系指標。

## JCE-086 — 2026-11-22: 決算定期便のメール配信の下準備（送信はしない）

**背景**: ハイブリッド事業の有料βでは「決算定期便」をメールで届けることが前提になっている（経営稟議の導線：無料体験 → メール等の直接接点 → 有料）。/digest ページは本番稼働中だが、メール配信の仕組みは無かった。今回は送信は行わず、下書きの生成までを作る（宛先リストはまだ存在しないため）。

**設計判断**:
1. **文面は /digest と同じ生成元から作る**。開示データは公開中の /updates.json（JCE-052 の buildUpdates の出力、JCE-071 の検証済み数字つき要約）を読み、週の切り分けと文面化だけをメール側で行う。buildUpdates 自体の再実装はしない。
2. **文面テンプレートは `src/lib/digest-email.ts`（ランタイム import なし）**。週の算術は `src/lib/jst-dates.ts`、読み方のラベルは `src/lib/digest.ts` の `readingFor` と同じ内容を写した。写しにしたのは、配信スクリプトが素の Node でこのモジュールを直接 import するため（`@/` エイリアスや副作用のあるモジュールには依存できない。Node 22.18 以降の型除去で読む）。写しのズレは `tests/digest-email.test.ts` のパリティテスト（メールの週が /digest の週と一致すること）で検出する。
3. **メールの構成**。件名は「今週の開示 N件（月曜〜日曜）」。本文は (a) 今週の決算短信を最大3件——「先に予測して、答え合わせ」の訓練に使えるものとして、種別だけの規則で選ぶ（順位付け・推奨ではない）(b) 今週の開示一覧を最大12件、残りは /digest への導線 (c) 自分の予測の照合（/digest）と訓練の記録（/learn#training-history）への導線 (d) 読み方レッスン（/learn）への導線 (e) 数字についての注記と配信停止の案内。先週の件数は1行だけ記す。
4. **線引きはページと同じ**。数字は開示が載せた売上高と純利益だけで、対象期間を必ず併記する。訂正イベントには数字を付けない。計算値はメールに含めない。株価・PER/PBR/ROE・推奨・スコア・格付けは文面に入らない（禁止語のテストがある）。
5. **配信スクリプト `scripts/digest/send-weekly-digest.mjs` は下書きだけを作る**。宛先 CSV（`scripts/digest/recipients.csv`、見本は `recipients.example.csv`）と文面から `scripts/digest/drafts/<日付>-digest-draft.md` を書く。送信処理は実装しない（将来の送信は Gmail コネクタ経由を想定し、スクリプト内に明記）。宛先が空の場合は下書きを書いたうえで「送信対象なし」と表示して終了する（exit 0）。宛先の形式誤り（メールアドレスの形が正しくない行）は推測で直さず終了する。重複アドレスは1通にまとめる。
6. **宛先リストと下書きは git 管理外**（.gitignore に追加）。実アドレスを公開 repo に入れない。運用手順は `docs/digest-email-ops.md` に置いた（配信タイミングは毎週月曜 07:30 JST を推奨としつつ最終決定は未定、文面の確認手順、退会は当面返信による手動対応）。

**実装したこと**: src/lib/digest-email.ts（文面テンプレート）、scripts/digest/send-weekly-digest.mjs（下書き生成スクリプト）、scripts/digest/recipients.example.csv（宛先リストの見本）、docs/digest-email-ops.md（運用手順書）、tests/digest-email.test.ts（文面・週のパリティ・禁止語・スクリプトの動作確認）、.gitignore（recipients.csv と drafts/ を管理外に）。

**動作確認**: 実データ（公開中の /updates.json、2026-11-22 週）で実行し、下書きが生成されることを確認した。今週72件・先週1,206件で、/digest 本番確認（JCE-082）の件数と一致した。一覧は12件までで「ほか 60件」と表示された。宛先が空のため「送信対象なし」で終了し、送信は行っていない。

**やらないこと**: 実際のメール送信（Gmail コネクタ経由の送信も今回は行わない）、送信元アドレス・配信頻度の最終決定、退会リンクの実装、送信処理の自動化、JCE-069 のメール通知システムとの統合。

## JCE-087 — 2026-11-22: ホームと企業ページのUI刷新（サービス導線を前面へ）＋有料βの受付開始

**背景**: 運営者の指示（2026-11-22、スマホ画面のスクリーンショット2枚つき）。(1) ホームのヒーロー文言「企業を知ることは、日本経済を知ること。」と説明文は不要で、ユーザー目線で「すぐにサービスに辿り着ける」構成にすること。(2) 企業ページは「何が載っているのか分かりにくい」「無駄なスペースが多い」——英字ワードマーク＋和名＋法人名の三重表示と大きな余白で主要数値までが遠い。(3) 金融規制の専門家確認が完了した（運営者報告）ため、有料β（月1,100円）の受付導線を開始する。

**設計判断**:
1. **ホームの冒頭は「ブランド＋検索＋サービス入口」に作り替える**。ヒーローの標語と説明文は削除する（メタ情報の SITE_DESCRIPTION は検索結果用の説明として残す）。検索の直下にサービス入口をカードで並べる: 学習（/learn）、決算定期便（/digest）、分析（/analysis）、企業を探す（/companies）、無料の分析体験（アンケート＆無料体験フォームへの外部リンク）。統計（掲載企業・業界分類・都道府県・出典件数・決算期数）は1行の帯に圧縮して入口の下に置く——数字そのものはサイトの実データから数える従来どおり（D10）で、見せ方だけを小さくする。
2. **企業ページのヒーローは「名前の重複を畳み、余白を詰める」**。法人名（officialName）は、法人格（株式会社・有限会社・合同会社）の前後付けを除くと会社名と同一になる場合は行として表示しない（同一でない場合は従来どおり表示する。データは変えない）。英字ワードマークは JCE-077 の方針をさらに進め、ラベルサイズ（最大1.5rem）に下げる。余白はモバイル側を中心に詰める（節の上下 padding もモバイルは py-10 に圧縮）。KeyFacts は規模だけの原則（不変条件4）を維持し、指標は増やさない。本文・データ・出典の内容と順序は変えない。
3. **企業ページ冒頭に「このページの内容」のアンカーナビを置く**。その企業に実際に存在する節（事業・モノとお金・ビジネスモデル・戦略と強み・つながり・財務・歴史・業界・出典）だけを、ヒーロー末尾に小さなリンク列として並べ、末尾に企業レポート（分析5観点）へのリンクを加える。節タブ（SectionTabs）はスクロール中の移動手段として従来どおり残し、役割を分ける（冒頭の目次＝何が載っているか、タブ＝移動）。
4. **有料βの受付導線は /learn に置く**。案内文は運営者の草案（有料β_案内文と特商法表記_草案.md）を土台に、価格（月1,100円・税込）、βで届くもの（決算定期便のメール配信と先行案内）、「学習機能は引き続き無料で使える」こと、「投資助言ではない」ことを正確に書く。決済は Stripe Payment Link への外部リンクとし、ANALYSIS_FEATURES_OPEN は変更しない（βはゲートなし運用・権利付与は手動、という既定どおり）。/analysis への重複掲載はしない（入口は /learn の1か所に集約し、定期便・レッスンの文脈で出す）。
5. **特定商取引法に基づく表記は百科事典側に /tokushoho を新設する**。事業者情報は診断サイト（shindan.kigyo-hyakka.com/tokushoho/）の既存表記と整合させる: 販売事業者 YUGENQ、運営統括責任者 LEO SUGIMOTO、メールアドレス yugenqjp@gmail.com、所在地・電話番号は「請求があった場合は、遅滞なく開示します」。価格・支払時期・解約・返金はβの条件（草案 §2）で書く。診断プラン（月390円）の表記は従来どおり診断サイト側にあり、本ページは学習サービス有料βの表記であることを明記して混同を避ける。利用規約の「プレミアムプラン」の節とサイトフッターから導線を張る。

**実装したこと**: src/app/page.tsx（ヒーロー刷新・サービス入口・統計の帯）、src/components/company/company-hero.tsx（余白圧縮・ワードマーク縮小・法人名の重複表示の整理・「このページの内容」ナビ）、src/components/company/company-view.tsx（目次の節一覧をヒーローへ受け渡し）、src/components/company/company-section.tsx（モバイルの節 padding 圧縮）、src/components/engagement/beta-offer.tsx（新規：/learn の有料β案内）、src/app/learn/page.tsx（β案内の配置）、src/app/tokushoho/page.tsx（新規：特定商取引法に基づく表記）、src/app/terms-of-use/page.tsx（β表記への導線）、src/components/navigation/site-footer.tsx（特商法表記リンク）、src/app/sitemap.ts（/tokushoho/ 追加）。

**やらないこと**: ANALYSIS_FEATURES_OPEN の変更、課金ゲートの実装、Stripe のアカウント設定変更、診断サイト側の表記・プランの変更、本文・データ・出典の内容変更、KeyFacts への指標追加。

## JCE-088 — 2026-11-22: 学習サービスのUIを Duolingo 型に刷新する（パス＋プレイヤー＋進捗の可視化＋配色の明転）

**背景**: 運営者の批判（2026-11-22）。現行 /learn は (1) 長いスクロールがストレス、(2) どれほど学べたか視覚化できない、(3) 色が淡白で暗く勉強意欲が湧かない。Duolingo のようなデザインと使い勝手を真似よ、との指示。設計の根拠は市場分析（Duolingo式学習UI/UXデザイン市場分析、2026-11-22）の判定表と P0/P1/P2 で、全面コピーではなく取捨選択が結論だった（パス・ノード状態・1画面1問・完了画面は採用、リーグ/ハート/ジェム/日次ストリークのゼロリセットは避ける）。

**設計判断**:
1. **学習ホームはパスにする**。縦スクロールのレッスン一覧（本文＋問題カードの羅列）を廃し、単元ごとの色バナー（単元名＋できること＋進捗バー）＋「読み方ノート」（Guidebook 相当：レッスン本文をノートとして開く）＋5ノードのパス表示にする。ノード状態は 未着手／次はここ／進行中（リング充填）／完了 の4種に、色だけでなくアイコン・番号・ラベルを併記する（色だけに頼らない）。「現在地へ戻る」フローティング導線を置く。復習キューは別節に埋めず、期日が来た問題があるときだけパスの先頭に復習ノードとして出す。
2. **レッスンはプレイヤーにする**。新ルート /learn/lesson/[lesson-id] と /learn/review で、1画面1ステップ（読む→予測する→即時フィードバック）にし、上部にステップ進捗バー、下部に固定CTA（未選択は無効→「こたえあわせ」→フィードバック後は「つぎへ」）。正誤フィードバックは下部シート形式で「なぜそうなるか（既存の解説）＋対象期間・出典の再提示＋企業ページへの導線」を出す。レッスン本文・クイズデータ（出典・期間つき）は JCE-082/084/085 の束ねをそのまま使う。
3. **完了画面を出す**。獲得ポイントの内訳、全体進捗の変化（リング＋単元 x/5）、次の行動1つだけを提示する。ポイント（分析ポイント）は正解数ではなく行動につける：回答+2／レッスン完了+10／復習の間隔段階+3×段階／予測の検証完了+20。ポイントは既存ストアと予測の照合結果からの導出であり、新しい保存形式は作らない（進捗ストア micro-lesson-progress、復習キュー、予測データの形式は不変更・移行なし）。
4. **進捗の可視化**。学習ホーム上部に全体進捗リング＋分析ポイント＋週の学習日数（週次リズム）と通算学習日数を置く。日次ストリークは置かない（ゼロリセットと罪悪感を避ける、分析の判定どおり）。訓練の記録には主指標（レッスン完了・答えた問題・検証を終えた予測・検証待ちの予測）と単元別バーを先頭に置き、既存の事実ベースの内訳（読み方の広がり・復習の定着・会社ごとの記録）はそのまま残す。総合スコア化・格付けはしない（JCE-083 を維持）。
5. **予測の状態をパス側に出す**。学習ホーム末尾に自分の予測の一覧を 検証待ち／検証済み／照合対象外 の状態チップで出す。検証は JCE-083 の導出のまま（結果は保存しない）。決算発表日そのものはサイトのデータに無いため捏造せず、「次の有価証券報告書の開示で照合されます」と状態だけを示す。
6. **配色は学習エリアだけ明転する**。/learn のパスとプレイヤーは白地ベースとし、紺は見出し文字に限定。CTA は緑1色（#3fa91c、下辺の濃色 #2e7d12 の4pxの影を持つ立体ボタン、押下で沈む）。単元色は3色（青 #1e9bf0／橙 #ed8f00／紫 #9b5de5）をバナー・ノード・バーにのみ使う。不正解の赤はフィードバックシート内だけに置き、ノードや進捗は赤くしない。サイト全体のテーマ（ダーク含む）は変更しない——学習エリアは両テーマで白地を保つ。
7. **やらないこと（分析の「避ける」判定）**: 週次リーグ・ランキング、ハート/Energy、ジェム等の通貨経済、ストリークのゼロリセットと罪悪感通知、ダミーノードで長く見せること、マスコットの新規制作（P2）。

**実装したこと**: src/lib/learning-ui.ts（新規：単元色・ポイント算定・ノード状態・週次リズムの純粋関数）、src/components/engagement/learn-ui.tsx（新規：進捗リングと立体ボタン）、src/components/engagement/micro-lessons.tsx（パス型ホームへ書き換え）、src/components/engagement/lesson-player.tsx（新規：レッスン／復習のプレイヤーと完了画面）、src/app/learn/lesson/[lesson-id]/page.tsx・src/app/learn/review/page.tsx（新規ルート）、src/app/learn/page.tsx（パスを冒頭へ、5ステップの導線をプレイヤーへ付け替え）、src/components/engagement/training-history.tsx（主指標と単元別バーを追加）、src/app/digest/page.tsx（レッスン導線のリンク先をプレイヤーへ）、tests/learning-ui.test.ts（新規）。

**やらないこと**: 12ステップコース（JCE-072）と今日の1問のプレイヤー化（今回はマイクロレッスンと復習に限る）、予測への決算発表日の表示（データが無いため）、アカウント基盤・保存形式の変更、サイト全体のテーマ変更。

**補足（2026-11-22）— 本番デプロイ失敗の修正**: マージ後の deploy-static（Run #11）が「Build the static export」で失敗した。原因は新規ルート /learn/lesson/[lesson-id] に generateStaticParams が無く、`output: "export"` の静的ビルドが動的セグメントを事前生成できなかったこと。修正: レッスンIDの一覧を単元スペックから導出する定数 `MICRO_LESSON_IDS` を src/lib/micro-lessons.ts に追加し（単一の出典とし、ページ側の手書きリストは持たない）、page.tsx がそれを読んで generateStaticParams を返す。tests/micro-lessons.test.ts に、ID一覧が buildMicroCourse の束ね結果と一致し15件であることを担保するテストを追加。あわせて全動的ルートを監査し、公開側で generateStaticParams を欠くのはこのルートのみであることを確認した（admin 配下の動的ルートは scripts/build-static.mjs の LEFT_OUT で静的書き出しから除外されるため対象外）。

## JCE-089 — 2026-11-22: 同意バナーを1行の帯に縮小する（詳細はプライバシーポリシーへ）

**背景**: 事業戦略レビューのデザイン分析の指摘。初回訪問では閲覧統計（Google アナリティクス）の同意バナーが画面の下半分（約45%）を覆い、最初の3秒で目に入るのがアナリティクスの説明文になっていた。百科事典の看板である「3秒で分かる」（CLAUDE.md の最重要UX指標）と正反対の初回体験になっている。

**設計判断**:
1. **バナーは1行の帯にする**。`AnalyticsConsent`（src/components/analytics/analytics-consent.tsx、JCE-056）の表示を、見出し＋説明段落＋ボタンの縦積みから、短い文とボタンを横に並べる細い帯（py-2.5、本文は text-xs/sm）に変える。スマホではボタンが2段目に折り返しても従来の約45%より大幅に小さい。
2. **詳細は既存の説明ページに逃がす**。送信される情報の内訳、同意 Cookie の1年保存と関連サイトとの共有、取り消し方法は、プライバシーポリシーの「Google アナリティクス（同意した場合のみ）」節（/privacy#google-analytics、JCE-036/JCE-056 でバナーと文言の一致が保たれている）に既に全文がある。帯には「詳しく見る」リンクを置き、説明をバナー側に複製しない。
3. **選択に必要な文言と操作は帯に残す**。「同意した場合にだけ統計を取る」「同意しなくても、すべての機能を使える」の2点は帯の文に残し、「同意する」「同意しない」の両ボタン（同じ saveConsent ハンドラ、同じ大きさのタップ領域 min-h-11）も帯の中で完結させる。同意の保存・撤回（フッターの「閲覧統計の設定」）、同意済みの利用者には表示しない挙動、GA の読み込み条件は一切変えない——変えるのはレイアウトと表示量だけである。

**実装したこと**: src/components/analytics/analytics-consent.tsx（AnalyticsConsent の JSX とコメントのみ。runtime・guard・プライバシーポリシー・テストの変更なし）。

**やらないこと**: 同意の仕組みそのものの変更（Cookie 名・保存期間・共有範囲）、プライバシーポリシーの文言変更、同意管理プラットフォームの導入。

## JCE-090 — 2026-11-22: 学習コースをつまずき起点に再構築する（Phase A：構造の読み方）

**背景**: 運営者の批判（2026-11-22）。学習内容は専門性は高いが有用性が感じられず、例えば「実際の数字はどっちでしょう」は数字が期末ごとに変わるので意味がない。有報のP/L表の読み方・貸借対照表の読み方など、顧客が一度つまずく課題を分析し、その上で学習データのフローを作ること。分析と設計は「学習つまずき分析とフロー設計_2026-11-22」（棚卸し：現行30問のうち数字当て型8問・構造理解型0問、P/Lの中間段階とB/S項目が皆無）に基づく。本回は設計の Phase A（既存データで作れる範囲）だけを実装する。

**設計判断**:
1. **問うのは値ではなく読み方**。答えが項目名・区分・並び順・手順・理由・関係である問いを基本形とする。実在の会社の数字は「値当て」ではなく「実物で確かめる」素材として、表の抜粋（項目探し・関係の読み・地域別情報）の中に印字値のまま載せる。期末が変わっても壊れない問いだけを置く。
2. **単元は解消順序の6単元・27レッスン**。①利益は5つある（P/Lの骨格）②最終利益が動く理由 ③連結という物差し ④B/Sは一時点の写真 ⑤2つの表はつながっている ⑥実物で読む（有報の地図と予測）。1レッスンは原則「構造1問＋実物1問」の2問。旧3単元・15レッスンは置き換える。
3. **問いには3つの出どころがある**。(a) 生成（src/lib/lesson-questions.ts）：実在の会社の印字値と会社自身のラベルから作る。出典・期間は従来どおり全問に保持する。(b) 著述（src/lib/structure-questions.ts 新規）：会社を特定しない構造問題（並べ替え・差の内訳・区分判定・手順・概念）。会社の事実を述べないため企業の引用は持たず、sourceTitle に一般的な根拠（表示の決まり）を名指し、companyId は null、period は空とする。JCE-085 の「全問に引用と期間」は、数字を持つ問いについての規則として維持する。(c) プール（JCE-052）：事業同定（describe）だけを仕上げ単元の手がかり素材として残す。比較プールの他の種別は束ねない（12ステップコースと今日の1問は不変更）。
4. **新形式は2つだけ足す**。並べ替え型（format: "order"、項目をタップして表の順に並べる。保存される回答は並びの id を "," でつないだ文字列で、既存の回答形式と同形）と、表の抜粋の表示（table フィールド）。差の内訳・区分判定・ラベル読み・手順・関係の読みは、既存の1画面1選択のステップのまま実装する。プレイヤーのステップ表示・フィードバック・完了画面の仕組みは壊さない。
5. **方向予測は手がかり付きでのみ置く**。手がかりはデータから作る（最大の事業とその割合、または同じ数字のその前の年の動き。いずれも計算値と明示）。手がかりが作れない会社には方向問題を出さない。レッスン単独の二択は廃し、予測の記録は従来どおり企業ページの予測機能（JCE-083）に残す。
6. **既存30問の処遇は設計どおり**。残す3問：segment-top（生成を維持し単元1へ）、describe 2問（単元6の仕上げへ再配置）。作り替える：figure→項目探し、employees（値）→手順（著述）、overseas-ratio→地域別の項目探し、quarterly-progress→手順（著述）、会社間比較→関係の読み、方向予測→手がかり付き予測。捨てる2問：shares（発行済株式総数の値当て）。生成器からは figure / shares / employees / overseas-ratio / quarterly-progress の5種別を削除した。
7. **設計との差分（実装側の判断として記録）**。(a) 単元1レッスン5「2社の段階利益を並べる」は、段階利益の揃った2社の組を生成で保証できないため、実物問いを「1社・2期の段階の関係の読み＋事業別情報」に置き換えた（読む技能は同じ）。(b) 仕上げレッスンは describe 2問＋手がかり付き予測2問の4問とし、所要時間を6分とした（2問構成の例外はこの1レッスンだけ）。(c) 従業員数の方向（growth-employees）は単元3「連結と単体」に置いた——従業員数にも連結と提出会社の2種類があることが P7 の読みそのものだからである。
8. **進捗データは形式不変更・移行なし**。レッスンID・問題IDが変わるため、旧コースの回答・完了・復習予定は新しいコースに引き継がれない。ただし保存の検証（src/lib/storage/stores.ts）は ID を知らない形で書かれており、未知の ID が残っても例外にはならない：パス・記録・復習は現在のコースの問題だけを引いて表示し、復習キューの期限切れ ID はプレイヤー側で除外される。ポイントは「行った行為の通算」という JCE-088 の定義のまま、保存済みの回答・完了の件数から導出する（旧コースで答えた分も行為としては残る）。

**Phase B として残すもの（今回は実装しない）**: P/L全文の段階（売上総利益・営業利益の年次値、営業外・特別損益・法人税等の内訳）と B/S の内訳（流動／固定の金額、主要項目、借入金の内訳）を実データで扱う演習。これらは登録データ側に項目の取り込みが必要で、データ側の判断とセットで進める。Phase A の単元4・5では、金額の演習の代わりに区分・手順・概念の構造問題で読み方を教える。

**実装したこと**: src/lib/lesson-questions.ts（生成種別の入替：find-row / relation-stages / relation-net-assets / label-reading / region-find を追加、値当ての5種別を削除、方向問題への clue 付与と「手がかり無しは出題しない」ガード）、src/lib/structure-questions.ts（著述の構造問題35問）、src/lib/micro-lessons.ts（MicroQuestion に format・table を追加し companyId を null 可に、6単元27レッスンの仕様と著述スロットの束ね、MICRO_LESSON_IDS は27件を仕様から導出）、src/components/engagement/lesson-player.tsx（並べ替えUI、表の表示、企業リンクの条件化、ステップ見出しの出し分け）、src/components/engagement/training-history.tsx（新種別のラベル、会社に属さない問題の扱い）、src/lib/learning-ui.ts（単元色は3色を単元順に繰り返す旨の注記）、src/lib/digest.ts・src/lib/digest-email.ts（読み方導線のアンカーとラベルを新単元へ）、src/app/learn/page.tsx・src/app/digest/page.tsx（STEP 1 の導線を仕上げレッスンへ）、tests/micro-lessons.test.ts（生成・束ね・引用の担保を新コースに合わせて再構成）。

**やらないこと**: Phase B のデータ拡張と演習、12ステップコース（JCE-072）と今日の1問の変更、進捗ストア・復習キュー・予測の保存形式の変更、課金・プラン連携、総合スコア・格付け、投資助言、株価系指標の出題。

## JCE-091 — 2026-11-22: レッスンに「学ぶ」パートを組み込む（問いの前に、教える）

**背景**: 運営者が JCE-090 の新コースを実際に受けた感想。「先に学習がないために、急に問題に飛んでしまうと混乱する。1回の内容を充実させよう」。当時のレッスンは本文2段落の直後に問いが来る構成で、概念の説明も実物を読む手ほどきも不足していた。問いの作り替えはしない（JCE-090 の形式と順序が前提）——足りないのは、問いの前にある学習の量と順序である。

**設計判断**:
1. **1レッスンの流れを4部に統一する**。(1) つまずきの提示：そのレッスンが解く「読めなくなる瞬間」を1〜2文で具体的に示す。(2) 概念の説明：既存の本文に、表の形の段階図（著述の図表、項目と区分だけ・金額なし）を添える。(3) 実物で一緒に読む：束ねられた問いの表の抜粋を、誘導文と出典・期間つきで先に一緒に読む。(4) 問い：JCE-090 の問いをそのまま。プレイヤーのステップ見出しは「つまずく場所／読む／表の形／実物で、一緒に読む」と出し分ける。
2. **著述コンテンツは src/lib/lesson-guide.ts に分離する**（structure-questions.ts と同じ分担）。レッスン仕様（micro-lessons.ts）は問いスロットの定義のままにし、束ねのときにレッスンIDで合成する。ガイドの無いレッスンは存在しないことをテストで担保する（LESSON_GUIDES のキーが MICRO_LESSON_IDS と一致）。
3. **一緒に読む表は、原則として束ねられた問い自身の表を使う**。新しい数字は作らない。誘導文は「どこを見るか」を教えるもので、問いの答えの行を名指ししない。問いに表が無いレッスンでは、様式そのものの著述抜粋（left-and-right の区分と主な項目）か、文章だけの誘導にし、guideCite は問い由来の表にだけ付ける。例外が1件ある：shades-of-red（赤字の段階）は、束ねられる項目探しの抜粋が貸借対照表の要約になる場合があり（どちらのバリアントが束ねられるかはデータ側で決まる）、符号と段階の誘導と合わないため、表の引き継ぎをしない（liftGuideTable: false）。
4. **所要時間は実態に合わせて更新する**。学ぶパートでステップは従来の4から7〜9（仕上げは9）になるため、表示は全レッスン5〜7分（仕上げ7分）にした。進捗の保存形式・復習キュー・ポイントの仕組みは不変更で、MicroLesson への追加フィールドはすべて任意（既存の構築箇所を壊さない）。

**実装したこと**: src/lib/lesson-guide.ts（新規：27レッスン分のつまずき提示・段階図21件・誘導文・所要時間）、src/lib/micro-lessons.ts（MicroLesson に stumble / diagram / guide / guideTable / guideCite を追加し、束ねで合成。guideTable は問いの表を優先し、著述抜粋にフォールバック）、src/components/engagement/lesson-player.tsx（読むステップの種別と見出し、表と出典の表示、表描画を ExcerptTable に共通化——問い側の表示は従来どおり）、tests/micro-lessons.test.ts（JCE-091 の担保：全27レッスンの学ぶパート、ガイドのカバー範囲、表の引き継ぎとフォールバック、段階図が金額を持たないこと、所要時間）。

**実測**: 実データで束ねた全27レッスンで、つまずき提示・本文2段落・誘導文2段落が入っていることを確認した。ステップ数は7〜9（従来4）。一緒に読む表は11レッスンが問いの実表、1レッスンが著述抜粋、残りは文章の誘導のみ。段階図は21レッスン。

**やらないこと**: 問い自体の作り替え・順序変更、Phase B のデータ拡張、進捗ストア・復習キューの形式変更、12ステップコースと今日の1問の変更。

## JCE-092 — 2026-11-22: 学習 Phase B（P/L全文・B/S内訳の実データ演習と、そのためのデータ層）

**背景**: JCE-090 で残した Phase B。運営者が 2026-11-22 に「Phase B もどんどん進めて」と決定した。Phase A の単元1②・単元2・単元4④⑤・単元5④⑤は、P/L全文の段階と B/S の内訳を実データで扱う演習がデータ不足で未実装だった（設計書「学習つまずき分析とフロー設計_2026-11-22」§3.3・§3.4）。本回はデータ層の拡張と、実データが揃った範囲の演習を実装する。

**設計判断**:
1. **データは新しい任意フィールド `financialStatements` に足す**。会社エントリに、連結の損益計算書と貸借対照表を「行の並び」のまま持つレコード（年度ごと）を追加する。各行は、会社自身の印字ラベル（label）、印字値（amount、円）、そして表の中での役割（role：売上原価・売上総利益・販管費内訳・特別損失内訳・流動負債の借入行、など閉じた集合）を持つ。既存の `financials`（5期表の抜粋）・企業ページの表示・既存のレッスンは一切変えない。計算値は従来どおり保存しない——保存するのは印字値だけであり、割合や合計はページ／問題の側で計算し「計算値」と明示する。
2. **値の出所は、その会社の有報（EDINET）の XBRL だけ**。対象会社のエントリの `sources` にある有価証券報告書の XBRL（CSV変換）から機械的に読み取り、同じ書類の既存レコード（financials の売上・経常利益・純利益・総資産・純資産）と全件照合して一致した年度だけを採用する。段階の足し算（売上−原価＝粗利、など）も検算する。照合できない項目・年度は入れない（欠落のまま）。Wikipedia や集約サイトは使わない。取り込みは scripts/research/statement-details.mjs が行い、会社ごとに改訂記録（Revision）を残す（JCE-049 の四半期追加と同じ作法）。
3. **対象は5社に絞る**。現行レッスンが束ねる会社と Phase B の演習が要る項目を持つ会社から、日本基準で開示の揃う5社（ミスミグループ本社・大東建託・京阪ホールディングス・しまむら・SCREENホールディングス）を選んだ。全社には広げない——演習は「どの会社の表でも読める」技能を教えるもので、出題は各レッスン1問ずつであり、束ねに必要なのは項目の揃った数社分で足りる。広げるかどうかは、演習の使われ方を見て別途決める。なおイオンとセブン＆アイ・ホールディングスは当初候補だったが、両社の「営業収益」様式は金融サービス事業の営業収益・営業原価など会社固有の要素に依存し、XBRL（CSV）にその印字ラベルが載らない行があるため、ラベルを推測で作らない原則（不変条件1）により今回は対象から外した。
4. **演習は6種別を生成に追加する**（src/lib/lesson-questions.ts）。detail-sga（販管費の内訳を読む）、detail-special（特別損益の内訳を読む）、detail-working-capital（流動資産の抜粋で「まだ現金でない資産」の組を読む）、detail-borrowings（流動・固定に分かれた借入と社債の行を全部数える。合計は解説で計算値として示す）、detail-goodwill（無形固定資産の内訳を読む）、detail-depreciation（有形固定資産の取得価額・減価償却累計額・純額の3行を読む）。いずれも表の抜粋を印字値のまま見せ、答えは項目名・行の組・関係であり、値の暗記は問わない（JCE-090 の原則どおり）。出典・期間は全問に保持する（JCE-085）。
5. **レッスンへの組み込みは、設計が Phase B と名指した6レッスンに限る**。単元1②（gross-vs-operating）と単元2①（special-items-gap）は既存2問の後ろに実物（金額）の問いを1問足して3問にする。単元4④（assets-not-cash）・4⑤（find-all-borrowings）・単元5④（invisible-assets）・5⑤（book-value）も同様に、著述2問＋実物1問の3問にする。これは「1レッスン2問」原則の2つ目の例外であり（1つ目は単元6の仕上げ）、理由はこの6レッスンだけが「概念は著述で教えられるが、金額の読みは実物でしか練習できない」ためである。他のレッスンは変えない。所要時間は該当レッスンのみ6分→7分に更新する。
6. **進捗データは形式不変更**（JCE-088/090/091 と同じ）。新しい問題IDが増えるだけで、保存・復習・ポイントの仕組みは変えない。未知IDの安全な扱いも従来どおり。

**Phase B でも残るもの（今回は実装しない）**: 減価償却の「注記レベル」の演習のうち、有形固定資産等明細表（附属明細表）の期中増減を読む演習は、XBRL（CSV）に明細表の増減がタグ付けされないため対象外にした（貸借対照表に印字される取得価額・累計額・純額の読みは実装する）。対象5社以外の会社への financialStatements の展開。IFRS・米国基準の会社の全文（経常利益・特別損益の区分がなく、演習の前提が違うため、日本基準の会社から始める）。

**実装したこと**: src/types/company.ts（StatementRole / StatementLine / FinancialStatements と Company.financialStatements）、src/lib/content/schemas.ts（同スキーマ）、scripts/research/statement-details.mjs（EDINET XBRL からの取り込みと照合）、対象5社のデータと改訂記録、src/lib/content/integrity.ts（financialStatements の担保：出典の解決・年度の重複・金額の単位と、financials との照合。tests/data-integrity.test.ts が全社に対して実行する）、src/lib/lesson-questions.ts（生成6種別）、src/lib/micro-lessons.ts（6レッスンへのスロット追加）、src/lib/lesson-guide.ts（該当レッスンの誘導文と所要時間の更新）、src/components/engagement/training-history.tsx（新種別のラベル）、tests/micro-lessons.test.ts（Phase B の担保）。

**やらないこと**: 企業ページへの全文表示の追加、既存レッスンの問いの作り替え、進捗ストアの形式変更、株価系指標の出題、対象社の拡大。

## JCE-093 — 2026-11-23: ID基盤（Phase 0）— 全エントリーへ EDINETコードと法人番号を付ける

**背景**: データ基盤クラウドシステム化スキーム（2026-11-23）の Phase 0。エントリーの企業同定は証券コードと社名しかなく、証券コードの変更・商号変更をまたいで書類を機械的に結ぶ鍵がなかった。企業マスタ（pipeline/listing.tsv、sync-listing.mjs）はすでに EDINETコードと法人番号を持つが、エントリー側に対応がなかった。本回はその対応をエントリーに刻む。

**設計判断**:
1. **値は金融庁の EDINET コードリストだけから写す**。突合の鍵は証券コード（企業マスタと同じ方式）。名称での突合はしない——同名の別法人が実在し、名称は表記ゆれも大きい。リストが上場提出者として証券コードで引けない会社には付けない（推測で埋めない、不変条件1）。値の正しさは「公式リストの行をそのまま写したこと」にあり、付与は scripts/pipeline/assign-identity-codes.mjs が冪等に行う（既存値と違う値が来たら競合として止め、人が確認するまで書き換えない）。
2. **フィールドは任意（optional）**。`edinetCode`（E＋5桁）と `corporateNumber`（13桁）を `code` の直後に置く。付けられない会社がある以上、必須にはできない。形式と一意性（一つの EDINETコード・法人番号を2社が持たない）は tests/data-integrity.test.ts が担保する。
3. **`updatedAt` は変えない、会社ごとの改訂記録も作らない**。これは内容の編集ではなく公式リスト由来の同定情報の付与であり、現時点でどのページにも表示されない。記録は本決裁と、付与スクリプトが出す pipeline/identity-codes-report.md が担う（sync-listing が台帳同期を要約で記録する作法と同じ）。
4. **実測（コードリスト 2026-11-22 現在、エントリー 3,900社）**: 証券コードで突合し両コードを付与できたのは **3,704社**（全社とも法人番号まで揃った）。突合できなかった **196社**の内訳は、上場廃止でリストに非上場として残り証券コードを持たない会社が189社、同名行が複数あり同定できない会社が1社（テクノプロ・ホールディングス）、上場提出者としての行がない会社が2社、コードでも名称でも該当行がない会社が4社。詳細はレポートに全社分を記録した。これらの会社への付与は、企業マスタ側の履歴（上場廃止の確定情報）と合わせて別途判断する。
5. **名称の表記差異が46社**あった（コードでは突合し付与済み）。大半は商号変更をエントリーかリストのどちらかが未反映のものと、旧字体・称号などの表記差異であり、レポートに全件を挙げた。エントリーの商号そのものの追随は登録パイプライン側の仕事として切り分ける。

**Phase 0 で残るもの（今回は実装しない）**: 企業マスタの履歴テーブルとの突合の常時化（sync-listing の historyLines は既にある。エントリー側のコード変更・社名変更への追随は Phase 4 の適用自動化で扱う）。未突合196社への付与判断。EDINETコード・法人番号の企業ページへの表示（鮮度表示と合わせて Phase 5）。

**実装したこと**: src/types/company.ts（Company.edinetCode / corporateNumber）、src/lib/content/schemas.ts（同スキーマ）、scripts/pipeline/assign-identity-codes.mjs（コードリストからの突合・付与・レポート。sync-listing.mjs のパーサと台帳化を再利用し、書き込み前に ownership の assertMachineWrite で検査する）、対象3,704社のデータ、pipeline/identity-codes-report.md（未突合196社と名称差異46社の全件記録）、tests/data-integrity.test.ts（形式の担保を identity fields の検査へ追加、EDINETコードと法人番号の一意性の検査を新設）、scripts/pipeline/ownership.mjs（新2フィールドを facts 層へ登録。あわせて JCE-092 で追加された financialStatements の登録漏れも同じ層へ登録した——プログラムが有報から抽出して書き込む事実データであり、自動書き込みの検査が正しく通るためにも facts が正しい置き場所である）。

**やらないこと**: 未突合の会社への名称突合での付与、企業ページへの表示追加、企業マスタ（listing.tsv）の作り替え、証券コード自体の変更への追随。

## JCE-094 — 2026-11-23: 企業ページ再設計（スマホ第一・3層構造）

**背景**: 運営者の指摘「サービスのUIはまだ悪い。必要な情報と必要ではない情報が入り混じっている。ユーザーは基本スマホ」。市場UI/UX分析（2026-11-23、バフェットコード・IRBANK・EDINET DB 等8サービス）§3-1 の適用案を実施する。問題は3点だった：ファーストビューに規模がない（売上・純利益・従業員数が第5セクションまで出てこない）、事業説明が3か所（構造カード／5ステップ／業界位置）に重複する、第5セクション（財務）に最新数字・四半期・比較の目安・業界比較・深掘り・表・CSV が同居する。表示層のみの変更で、データ（src/data）・進捗保存形式には触らない。事実・数値は落とさない（再配置と段階開示であり、削除は重複説明の統合だけ）。

**設計判断**:
1. **ファーストビューを固定型にする**。会社名＋一言説明＋規模3点（KeyFacts、従来からヒーロー内）＋出典バッジ＋主要導線3ボタン（つながりを見る／数字の推移／この会社で学ぶ）。規模の出典は、折り畳みの「出典を見る」からバッジ（書類名＋最終確認日、末尾の出典一覧の該当項目へのアンカー）に変えた。ボタンはセクションへのアンカーで、スマホでは SectionTabs が該当タブを開く（ハッシュ追従の既存の仕組み）。
2. **3層に再編する**。L1 要約＝ヒーロー＋つながりの冒頭（総件数・種類別内訳・主な3件を相手企業へのチップで）。L2 詳細＝つながり全件、学ぶ、事業、モノとお金、戦略と強み、財務の最新数字と5期グラフ、歴史、業界。L3 専門家向け＝5期の表・CSV（従来どおり FinancialSection 内で折り畳み）、四半期の動き（推移の中に折り畳み）、業界比較と財務の深掘り、出典の全件。
3. **つながりを第2セクションへ前倒しする**（従来は事業・モノとお金・ビジネスモデル・戦略の後）。分析訓練（予測／照合、JCE-083）は財務の末尾から独立した「学ぶ」セクションにし、つながりの直後に置く。企業ページ自体を訓練の入口にする。予測パネルの `id="prediction"` は維持し、既存の導線（定期便の照合リンク等）はそのまま効く。
4. **事業説明の重複を統合する**。「モノとお金の流れ」（バリューチェーン図）と「つくって、届けて、売上になるまで」（5ステップ）は別セクションで同じ事業を2度説明していたため、1セクション（モノとお金の流れ）に統合し、5ステップは小見出しの下に置いた。タブ・目次から「ビジネスモデル」の独立項目は消える。
5. **旧・第5セクション（財務）を解体する**。最新数字と前期比（FinancialSummaryRow）と5期グラフ・売上の内訳（FinancialSection）を先頭に開いたまま置き、四半期の動きは `<details>` で推移の中に畳む。比較の目安（CompanyMetrics）は単独表示をやめ、業界比較ブロックの中の1項目に畳む（業界比較が無い会社では従来どおり単独で出す）。帰結として、PremiumGate が閉じている読者には比較の目安も閉じる——比較の一部として扱う判断であり、ゲート自体の開閉方針（JCE-075）は変えていない。
6. **出典は末尾の一覧に一本化する**。SourceList に `variant="refs"` を追加し、企業ページ内の各セクションの出典表示を「出典 [n]（出典一覧へのリンク）」の番号参照に替えた。番号とアンカー（`source-<id>`）は SourceIndex の並びと一致する。例外は2つ：ほかの会社の項目に書かれた関係（inbound）の出典は、その会社の出典でありこのページの一覧に無いため、従来どおりその場に全文を残す。業界ページ・用語集・特集など企業ページ以外での SourceList は従来どおり。出典拘束（不変条件2）は弱めていない——全ての事実から出典へ辿れることは、バッジと番号参照でむしろ常時見える形にした。
7. **目次とタブ（JCE-087）は新しい構成順に更新する**。並びは つながり／学ぶ／事業／モノとお金／戦略と強み／財務／歴史／業界／出典。スマホではこの順がそのままタブの順になる。

**実装したこと**: src/components/company/company-view.tsx（セクション順の再編、つながりのL1要約、学ぶセクション新設、財務の内部再編）、company-hero.tsx（導線3ボタン、hasConnections の受け渡し）、key-facts.tsx（出典バッジ）、source-index.tsx（各項目へのアンカー）、src/components/sources/source-list.tsx（variant="refs"）、business-list.tsx / business-model.tsx / financial-section.tsx / quarterly-section.tsx / company-metrics.tsx / history-timeline.tsx / perspectives-section.tsx / related-companies.tsx（出典表示の参照化。related-companies は自社の関係のみ参照化し inbound は全文のまま）。

**やらないこと**: ホームの再設計（分析 §3-2）と学習の双方向リンク（§3-3）は次段。企業レポート（/report）の体裁、データ・スキーマの変更、有料境界そのものの変更。

## JCE-095 — 2026-11-23: 検証のラベル照合 — 有報が「又は…（△）」を落とした短縮表記を同一行として扱う

**背景**: refresh-financials が 2026-11-21 から3日連続で失敗した。原因はクラウディアホールディングス（3607）1社で、取得の失敗ではなく検証（verify-financials）のラベル照合だった。同社の第50期有報（docID S100ZIVB、2026-11-20 提出）の「主要な経営指標等の推移」は、行ラベルを短縮形で印字する——「経常利益」「親会社株主に帰属する当期純利益」。登録済みラベルは出典である第49期有報の表記「経常利益又は経常損失（△）」「親会社株主に帰属する当期純利益又は親会社株主に帰属する当期純損失（△）」であり、検証が完全一致を求めるため、2022〜2025年8月期の8件（純利益4件・利益4件）が落ちた。行の並びと値は従来どおりで、過去年度の値も登録済みと一致している（probe で実ラベルを確認済み）。

**設計判断**:
1. **直すのは検証側の照合だけ**。登録済みラベルは出典有報の表記そのものであり、正しく記録されているため書き換えない。エントリデータにも触らない。
2. **許す差異は末尾の選択肢サフィックスだけに限定する**。照合時に、ラベルの末尾が「又は」で始まり「（△）」で終わる部分を取り除いた形でも照合し、それで一致すれば同一行として扱う。それ以外の表記差異（サフィックスが末尾にない、（△）で終わらない、行そのものが違う）は従来どおり失敗させる。任意の表記ゆれを許す緩い照合にはしない。
3. **照合箇所は2か所とも同じ規則にする**。売上・純利益のラベル照合と、利益・総資産・純資産の表示ラベル照合の両方に同じ `labelIsPrinted` を使う。

**実装したこと**: scripts/research/verify-financials.mjs（`labelIsPrinted` を追加し、ラベル照合2か所を置き換え）、tests/verify-financials.test.ts（新規：フィクスチャの証拠パックでスクリプトを実走させ、短縮形の受理・全文形の受理・（△）なし選択肢の拒否・別行の拒否・末尾でないサフィックスの拒否を担保）。

**実測**: 修正前 dry run（refresh-financials kuraudia-holdings）は8件のラベル不一致で失敗（exit 1）。修正後は would-update（2026年8月期を追加）・失敗0件（exit 0）。単体テスト5件全通過。

**やらないこと**: 登録済みラベルの書き換え、抽出側（draft-entry）の変更、サフィックス以外の表記ゆれの許容。

## JCE-096 — 2026-11-23: 分析SaaS Phase 1 — 分解系モジュール9件を5観点分析の計算レイヤーに追加する

**背景**: 運営者が Notion に作成した「分析システム提案の計算式評価と完全版仕様」（マクロ分析手法を企業単位に縮小する分解系モジュール群）を、JCE-081 の5観点分析へ組み込む。組み込みスキームは goal 文書「分析SaaS組み込みスキーム_2026-11-23」に定めた。既存の2段構成（report-metrics.ts の計算レイヤー → company-analysis.ts の5観点）は維持し、分解は構造が違う（複数行のグループ＋内訳の合計が親と一致する）ため report-metrics の DEFS には混ぜず、新規ファイル `src/lib/analysis-decomposition.ts` に式レジストリ（軽量版：id・version・観点・種別・表示条件・非表示理由を持つ定義配列）と純粋関数として実装する。結果は保存しない（静的生成時に計算する。現行構成ではこれが仕様の「保存済み結果を読む」の等価物）。

**解禁決定（運営者、2026-11-23）**: D1（純資産利益率・増分ROE）と F1（DuPont 分解）は ROE を中核とするため、当初は不変条件4との衝突として保留した。運営者は「分析レイヤーに限り計算値として解禁する」と決定した。すなわち、5観点分析とレポートの計算レイヤーに限り、印字値から計算する ROE 近似指標（仕様の名称「純資産利益率（ROEの近似）」）を「計算値」と明記して表示してよい。本文側（企業ページ本文・KeyFacts 等）での ROE・ROA 等の禁止は従来どおり維持し、不変条件4の本文は書き換えない。本決定はその解釈の記録である。

**設計判断**:
1. **フェーズ1の対象は9モジュール**。A1 増益分解（Bennet 中点型、利益行＋純利益ブリッジ）、A2 業界成長への寄与度（leave-one-out）、B1 純資産の増減分解、C1 資産増減の調達内訳、E1 トレンド乖離（前4期 Theil–Sen 外挿）、F2 利益率の安定性、F3 成長の資産効率、D1 純資産利益率（解禁により追加）、F1 DuPont 3要因＋ΔROE の Shapley 分解。A3 はフェーズ1.5、A-full・B2・C2・D2 と asFiledIn はフェーズ2、E の状態空間モデル化はフェーズ3に残す。
2. **観点への配置**。A1→成長・収益性、A2→規模と地位、B1・C1→財務の安定、E1・F3→成長、F2・D1・F1→収益性。B1 は既存の「純資産の前期比」行を置き換える（前期比は B1 グループ内の行として内包する）。
3. **出せない指標は行ごと出さない**。非表示（suppressed）の理由文言はレジストリに保持し、テストと管理側でのみ使う。読者画面には出さない（現行レイヤーの流儀）。計算できない会社・期は埋めない。
4. **共通の表示条件**。金融業（主たる産業が finance）は A1・C1 の対象外。会計基準・revenueBasis が異なる期の組は増減を計算しない。決算期変更（12か月未満）は、レコードに期間の月数を持たないため、連続する periodEnd の間隔が340日未満の期を短期間として増減・トレンドの対象から外す（決定論的な代理判定としてここに明記する）。前期比で売上高または総資産が±30%を超える場合は、その旨の注記をグループに併記する。
5. **D1 の定義**。本体は期間合計の比（pooled）＝5期の当期純利益の合計 ÷ 5期の純資産の合計を主表示とし、各期の純利益÷純資産（期末）の標準偏差を併記する。増分は仕様どおり3年・1年ラグ付き iROE = (NI₅−NI₂)÷(E₄−E₁) とし、分母が正で、かつ期首純資産の5%以上ある場合だけ出す。純資産が全期正でない会社、会計基準が5期で一貫しない会社は対象外。
6. **F1 の定義**。ROE は平均純資産ベース（当期純利益 ÷ 前期末と最新期末の平均純資産）とし、利益率×総資産回転率×財務レバレッジに分解する。前期との差は3要因の Shapley 分解（6通りの順序の平均）で分け、内訳の合計は差と一致する。
7. **E1 は「推計値」**。AnalysisRow.kind に "estimated" を追加し、専用バッジで出す。当てはめは前4期だけで行い最新期は含めない。「簡易推計（4期、外挿）」を注記に明記し、4年CAGR（計算値）を併記する。
8. **asFiledIn はフェーズ1では代替する**。仕様の最重要前処理（同一有報の前期欄での増減）は現行データモデルに値ごとの提出書類 ID が無く保証できないため、既存の比較可能性ルール（同一会計基準・同一 revenueBasis、JCE-047）で代替し、保証できない旨をここに記録する。導入はフェーズ2のデータモデル課題。
9. **有料境界は変えない**。分解グループも既存行と同じ扱い（自社の値＋業界中央値は無料部、分布の全体像は AnalysisGate の内側）。ANALYSIS_FEATURES_OPEN は変更しない。A2 の集中度（HHI）等の集計詳細はグループ注記として有料側にだけ出す。

**実装したこと**: src/lib/analysis-decomposition.ts（新規：式レジストリと9モジュールの純粋関数、suppressed 理由の保持）、src/lib/company-analysis.ts（AnalysisRow.kind に "estimated" を追加、AnalysisPerspective.groups を追加、B1 への置き換えに伴い単独の純資産前期比行を撤去）、src/components/company/company-analysis.tsx（グループ表示、推計値バッジ、points 単位の書式）、tests/analysis-decomposition.test.ts（新規：ミスミの印字値からの手計算ゴールデン、性質テスト、表示条件テスト、実データ突合）、tests/company-analysis.test.ts（B1 グループ前提へ更新）。

**実測（全社計算、公開2,993社・全社に financials あり）**: 表示社数は A1 2,775社／A2 2,929社／B1 2,938社／C1 2,788社／E1 2,196社／F2 2,740社／F3 2,935社／D1 2,731社／F1 2,873社。非表示率は最大で E1 の26.6%（5期一貫性と ±30% 超の変動を含む系列の除外による）で、全モジュールがスキームの撤退条件（非表示率30%超）以内に収まったため、閾値は30%／突合5%のまま JCE-096 の条件として固定する。

**やらないこと**: 不変条件4の本文の書き換え、本文側への ROE 型指標の表示、結果の保存（静的生成時に計算する）、ANALYSIS_FEATURES_OPEN の変更、asFiledIn の導入（フェーズ2）。

## JCE-097 — 2026-11-23: 分析SaaS Phase 1.5 — A3 セグメント寄与（前期セグメント売上の登録と寄与度分解）

**背景**: JCE-096 でフェーズ1.5に残した A3（セグメント寄与分解）は、segmentRevenue が最新期のみで前期比較情報がなく増減が取れないことが前提条件だった。実測（2026-11-23）で、最新有報の XBRL（CSV）にはセグメント別の外部顧客への売上高が当期（CurrentYearDuration）と前期（Prior1YearDuration）の両コンテキストでタグ付けされており、現行の抽出（segment-revenue.mjs）がそのまま前期にも使えることを確認した。キャッシュ済みの実有報7社すべてで前期セグメントが抽出でき、事業への対応付けと前期の印字売上高への突合が通った。増減を同一有報の前期欄で取るため、JCE-096 でフェーズ2送りにした asFiledIn の考え方を、このモジュールに限って先行して満たす。

**設計判断**:
1. **データモデル**: `SegmentRevenue` に任意の `previous`（fiscalYear・periodEnd・items）を追加する。前期値も同じ有報の同じ注記の前期欄の印字値であり、出典（sourceIds・locator・label）は当期のブロックと共有する。別ブロックにしないのは、前期だけが独立に存在する状態（当期が落ちたのに前期だけ残る）を作らないため。
2. **前期レコードの同定**: 前期として紐づける財務レコードは、セグメント年度の直前のレコードで、periodEnd の間隔が340日以上400日以内（通常の12か月期）のものだけとする。間隔がこの範囲を外れる組（年度の欠落、決算期変更の前後）は前期を付けない。決算期変更の判定に期間の月数ではなく間隔を使うのは JCE-096 の代理判定と同旨。
3. **前期ブロックの採否は全か無か**。有報自身の合計と合わない、前期のセグメント名が事業に対応付かない、前期セグメントの合計が前期の印字売上高を超える場合は、前期ブロック自体を付けない（一部のセグメントだけの前期は作らない。当期ブロックの採否ルールと同じ）。
4. **A3 の表示**: 主表示は寄与度（pt）＝セグメントの売上増減 ÷ 前期の全社売上高とし、寄与率（ΔR_seg ÷ ΔR）は使わない（完全版仕様どおり）。両期に共通する事業についてだけ増減を取り、片方の期にしかない事業（新設・廃止・改称で対応付かないもの）の金額は調整額に含める。調整額（全社売上の増減 − 共通事業の増減の合計）は独立行で出し、セグメント側へ配分しない。共通事業が2未満の会社はモジュール自体を出さない。
5. **配置と境界**: A3 は観点2「成長」に置く。行の業界分布は付けない（事業の対応が会社ごとに異なり、分布に意味がないため）。有料境界と ANALYSIS_FEATURES_OPEN は変更しない。
6. **登録経路**: evidence-pack が segmentPriorFacts（前期の事実）も作り、draft-entry → merge-fragments／refresh-financials が当期ブロックに previous を付ける。既登録の1,755社は backfill-segment-prior.mjs で、エントリが既に引用している同じ有報から前期だけを足す（新しい有報へは進めない。それは refresh-financials の仕事）。

**実装したこと**: src/types/company.ts・src/lib/content/schemas.ts（SegmentRevenue.previous の追加）、src/lib/content/integrity.ts（前期の重複・最上位事業・金額・財務レコードとの一致チェック）、scripts/pipeline/segment-revenue.mjs（segmentRevenueFacts／namedSegmentFacts への期間パラメータ、segmentRevenuePreviousBlock と priorRecordFor の新設）、scripts/research/evidence-pack.mjs・draft-entry.mjs（segmentPriorFacts の生成と受け渡し）、scripts/pipeline/merge-fragments.mjs・refresh-financials.mjs（当期ブロックへの previous の付加と、保持時の前期チェック）、scripts/pipeline/backfill-segment-prior.mjs（新規：既登録分への前期の追加。引用済みの有報だけを読み、Prior1YearDuration の期末が前期レコードの期末と一致することも有報のコンテキストで照合する）、src/lib/analysis-decomposition.ts（A3 を式レジストリに追加し観点2「成長」へ接続）、tests/segment-revenue.test.ts・tests/analysis-decomposition.test.ts（前期抽出の単体テスト、A3 のゴールデン・性質・表示条件テスト、実データ突合への A3 追加）。

**実測**: 実現可能性の事前実測では、キャッシュ済みの実有報9件すべてに前期コンテキストがあり、エントリに対応付いた7件すべてで前期セグメントの抽出・対応付け・前期印字売上高への突合が通った。backfill（公開済みを対象）では、候補1,041社に対し追加1,009社・追加なし18社・見送り14社（すべて「前期レコードが通常の12か月前にない」）・失敗0件。A3 の表示社数は公開2,993社中1,007社で、前期を登録できた1,009社のうち2社だけが revenueBasis の不一致で非表示になった（対象母集団に対する非表示率0.2%。スキームの撤退条件30%以内）。

**やらないこと**: 前期セグメントの本文・企業ページ表への表示（A3 の入力としてのみ使う。segmentRevenue の表示は従来どおり最新期のみ）、寄与率の表示、片方の期にしかない事業の増減の推定、ANALYSIS_FEATURES_OPEN の変更。

## JCE-098 — 2026-11-23: 分析SaaS Phase 2 — 財務諸表明細の拡充と A-full・B2・D2（C2 は見送り）

**背景**: フェーズ2のモジュール（A-full・B2・C2・D2）は financialStatements（有報の P/L・B/S 明細）を前提とするが、JCE-092 時点で明細を持つのは5社のみだった。本回は明細データの拡充を本体とし、拡充できた範囲でモジュールを実装する。運営者指示「進めて」（2026-11-23）。

**拡充のトランシェ（実測と定義）**:
1. **トランシェ定義**: 「公開済みで、最新2期の財務レコードの出典から有報（書類種別030000・有価証券報告書）を特定でき、その提出書類が EDINET のローカルキャッシュ（登録パイプラインの証拠キャッシュ）に既にある会社」。新規の EDINET 取得は行わない（共有枠100/日を圧迫しない）。キャッシュは downloadDocument がキーなしで返す範囲のみ。
2. **実測**: 公開3,119社に対し、キャッシュ済み証拠だけで拡充できるのは2,952社（JGAAP 2,761・IFRS 191）。キャッシュに無い154社と、書類IDを特定できない8社は今回の対象外（新規取得が必要なため、別トランシェとして残す）。
3. **結果**: 新規に明細を登録したのは1,992社（すべて JGAAP）。既存5社と合わせ、financialStatements を持つ会社は1,997社。残り960社は保守的に不採用（主な理由：必須行が明細に無い・読めない 1,079件（年度単位）、販管費内訳の合計が販管費を超える 381件、流動資産＋固定資産≠総資産 212件、5期レコードとの値不一致（売上69・総資産53・純資産53・純利益53・経常利益37件））。整合性チェックは一切緩めていない。不採用の会社は明細なしのまま残し、モジュール側で出さない。
4. **IFRS・米国基準の境界**: IFRS 191社は全社不採用。現行の要素マップは JGAAP の表示科目を前提としており、IFRS の明細（表示科目の構成が異なる）では必須行が読めない。表記・項目の差異を推測で吸収しないため、IFRS 対応は要素マップの拡張として別途行う。米国基準はキャッシュ自体が無い（5社とも未キャッシュ）。
5. **登録方法**: statement-details.mjs に --bulk モードを追加（キャッシュ専用。無い会社は取得せずスキップ）。会社ごとの改訂記録は付けず、updatedAt も変更しない（JCE-097 の backfill と同じ扱い）。明細ブロックに docId（下記 asFiledIn）を併せて付与した。

**asFiledIn（提出書類IDの保持）— 明細レイヤーに限定して導入**:
1. `FinancialStatements.docId`（任意、形式 S+英数7桁）を追加し、型・zod スキーマ・integrity（自社の出典のいずれかと一致すること）を拡張した。全1,997ブロックに付与済み。ブロックの全年度が最新2レコードの期間内にある場合のみ付与する（前期欄は同じ有報から読まれているため同一 docId で正しい）。
2. フェーズ2モジュールは、明細の2年度ブロックの docId が両方あり一致する場合に限り両年を同じ有報から読んだものとして扱う（docId が無いブロック同士は従来どおり可）。増減の同一性担保として使う。
3. **financials（5期レコード）側の asFiledIn は導入しない**。レコードは複数有報の前期欄をまたいで構成されうるため、レコード単位の docId は意味を持たない。必要になれば出典（sources）の書類IDで代替する。登録パイプライン側の課題として残す。

**モジュールの設計判断**:
1. **A-full（営業利益の3要因分解、観点＝収益性）**: Bennet 中点型。売上効果＝ΔR×営業利益率の平均、粗利率効果＝Δ（粗利/R）×R平均、販管費率効果＝−Δ（販管費/R）×R平均。営業総利益（operating-gross-profit）を印字する会社はそちらを起点とし、注記で明示する（両期で形式が違う会社は出さない）。印字の丸めによる残差は「その他の差異」として独立行で出す（0 の場合は出さない）。営業利益行は A1 と重なるため出さない。
2. **B2（純資産の完全分解、観点＝財務の安定）**: Δ純資産＝親会社株主に帰属する当期純利益（印字値の行）＋Δ評価・換算差額等＋（Δ資本金＋Δ資本剰余金）＋自己株式の増減（印字額の増減）＋Δ非支配株主持分＋残差。資本金が両期に無い会社は出さない。残差には配当・新株予約権・利益剰余金のその他変動・丸めが含まれ、その旨と「|残差|＞純資産の1%なら大きい期である」旨を注記する。非支配株主持分が両期に無い会社ではその行を出さない。
3. **D2（増分ROIC、観点＝収益性）**: 金融業は対象外。実効税率 τ＝法人税等÷税引前利益を 0〜50% にクリップ（税引前利益が0以下の年は出さない）。投下資本＝純資産＋純有利子負債（借入金・社債の role 合計 − 現金及び預金）。リース債務は明細の role に無いため投下資本に含めず、注記で明示する。増分は ΔIC＞0 かつ ΔIC≧期首ICの5% の場合のみ表示する（分母ルール）。平均調達金利＝支払利息（営業外費用の注記行でラベルが「支払利息」で始まる行）÷有利子負債の平均。行がある場合のみ出し、増分ROICとの大小を事実として注記する。明細が2期のみのため、完全版仕様のラグ（投下から1〜2年）は付けられず単年の増分とする——明細の年数が増えた時点で再検討する制約として記録する。
4. **C2（資金ギャップ）は見送り**: 営業キャッシュフローと設備投資の登録データがどこにも無く、financialStatements は P/L・B/S のみで CF 明細を持たない。CF 明細の登録が前提条件であり、推測で埋めない。フェーズ2の残件として残す。
5. **共通の表示条件**: 明細の最新2年が財務レコードの最新2件と一致し、同一会計基準で、期間が340日以上（前期欄の再掲を弾く）であること。計算できない会社は行ごと出さない。有料境界と ANALYSIS_FEATURES_OPEN は変更しない。

**実装したこと**: scripts/research/statement-details.mjs（--bulk キャッシュ専用モード、docId の記録）、scripts/research/backfill-statement-docid.mjs（新規：全ブロックへの docId 付与）、src/types/company.ts・src/lib/content/schemas.ts（FinancialStatements.docId）、src/lib/content/integrity.ts（docId の出典一致チェック）、src/lib/analysis-decomposition.ts（a-full・b2・d2 を式レジストリに追加し観点へ接続。配置は a1・a-full・a2・a3・b1・b2・c1・e1・f2・f3・d1・d2・f1 の順）、明細1,992社分のデータ、tests/analysis-decomposition.test.ts（ミスミの印字明細からのゴールデン＝手計算照合、性質テスト、表示条件テスト、実データ突合への3モジュール追加）。

**実測**: 明細2年分がある公開会社は1,907社。表示社数（公開3,119社中）：A-full 1,862社（59.7%。明細行不足で45社が非表示）、B2 1,907社（61.1%。明細2年がある全社）、D2 931社（29.8%。金融業・投下資本の増分条件・明細行不足で非表示）。ゴールデン照合（ミスミ）：A-full の効果3件と残差の合計が営業利益の増減 +1,133百万円と一致、B2 の構成要素が印字値の増減と一致（Δ純資産 +30,445百万円）、D2 の増分ROIC 7.51%・ΔIC +76,800百万円を印字値から手計算で確認。拡充後の data-integrity は58,648件全通過。

**やらないこと**: C2 の実装（CF 明細の登録が前提）、IFRS・米国基準の明細対応（要素マップ拡張が前提）、未キャッシュ154社・書類ID不明8社の拡充（新規 EDINET 取得が前提の別トランシェ）、financials 側 asFiledIn、D2 のラグ付き増分、ANALYSIS_FEATURES_OPEN の変更。

## JCE-099 — 2026-11-23: ダークを標準にした高密度の UI（ホーム・企業ページの第一画面・検索・ナビ）

（PR #78 では JCE-098 として記録したが、同時刻にマージされた分析SaaS Phase 2〔PR #79〕も JCE-098 を使い、マージでこの記録が上書きされたため、JCE-099 として記録し直す。内容は PR #78 のまま。）

**背景**: 運営者がダークテーマのモック（ホームと企業詳細）を示し、「株価は反映しないが、このデザインで」「現状は最悪の前提で、情報を減らさず高密度に（Dense, not cluttered）」と指示した（2026-11-23）。390px 幅で全ページを確認した結果、ホームの第一画面に数字も価値の一文もない、検索「トヨタ」でカメイが先頭、企業一覧の前置きが一覧を押し下げる、企業ページの第一画面に推移・構成・つながりがない、下部ナビ6項目の重複、黒とグレーだけのダークで面の区切りが見えない、を問題とした。設計レポートは Artifact（「百科事典 UI 再設計」）。

**設計判断**:
1. **ダークを標準にする**。何も選んでいない読者はダーク（紺の夜、oklch 0.17 / 色相 262）。設定のライト・端末に合わせるは残す。カードは背景より一段明るい面、罫線は13%。朱は印と現在地だけ、青は売上とリンク、珊瑚色は純利益の線。上げ下げを赤緑で示さない方針は不変。
2. **ホーム**：一文の約束と写真（業界ハブの既存写真）→検索→検索例→数字のタイル（掲載企業・業界・企業のつながり・最新の更新。株価・指数の代わり、すべてデータから数える）→解説つきの主な企業（売上の大きい順、横スクロール）→8つの入口のアイコングリッド。下の節は順序を保ち、文字と余白を詰めた。
3. **企業ページの第一画面**（JCE-094 の3層は維持）：証券コードのピル、社名と英字名、社名の頭文字の印（ロゴの代わり。企業のブランド画像は使わない）、業界と本社の一行、規模3タイル（決算期つき）、出典バッジ、要約カード3つ（業績の推移＝売上の棒と純利益の線を別目盛りで明記／事業の構成＝構成比の計算値／関連企業の上位3件）。要約カードは各節へのリンクで、数字は登録値と既存の計算だけ。
4. **検索の並び**：完全一致→名前・コードの前方一致→名前の部分一致→本文の一致の4段、段の中は50音順（2026-10-22 の索引順を段の中で維持）。
5. **ナビ**：下部はホーム／企業を探す／業界／比較／保存の5つ。残りの行き先はヘッダーのメニュー（`<details>`、JavaScript 不要）に名前と一言で並べる。

**やらないこと（次の段）**: ハブページの見出しの共通化、企業一覧の段階読み込み、業界ページの写真帯の縮小、企業ページ下部の節の規格統一。

## JCE-100 — 2026-11-23: 課金・権利付与の実体を百科事典側に持つ（SaaS 構築 Step 1）と、月390円プランの新規受付停止

（運営者の指示では「JCE-099」だったが、その番号は同日のダーク UI の決定（PR #81）が使用済みのため、JCE-100 として記録する。）

**背景**: 運営者が SaaS 構築順を確定した（Step 1 課金の実体 → Step 2 分析の有料境界＋PDF → Step 3 データ拡充の残り〔CF明細・IFRS・未キャッシュ〕 → Step 4 取得の完全無人化＋30日実証 → Step 5 経済指標8指標 → Step 6 層分離＋API提供 → Step 7 E本格版）。百科事典には課金の実体がなく、プラン判定は企業タイプ診断サイトの Worker が Stripe を都度照会する借用だった。あわせて Phase 4 決定（2026-11-23：月390円は新規受付停止＝廃止確定）を実行する。

**実測（現行仕様、2026-11-23）**:
- 判定経路: 購入コードは Stripe の subscription id（`sub_…`）。読者の入力か、診断サイトが親ドメインに残す Cookie `yugenq_plan` で百科事典に届き、`src/lib/plan.ts` が診断サイトの `POST /api/plan` へ送る。診断 Worker は自前の `STRIPE_SECRET_KEY` で `subscriptions/{id}` を都度取得し、有効判定は status が active / trialing、`paidUntil` = 期間末、`checkAfter` = min(paidUntil, +3日)。結果は localStorage（planStore）に保持する。Checkout は診断 Worker の `POST /api/checkout` が Worker 変数 `STRIPE_PRICE_ID`（月390円・7日間トライアル、CTS-044）でセッションを作る。
- Stripe（YUGENQ live）: 価格は2件のみ — 月390円 `price_1UaaqIFm3JfKaAku4nCDuxC8`（商品 `prod_Vbi8yQUiLyTvDW`）と学習β 月1,100円 `price_1UeI7zFm3JfKaAkuHmwYpG9X`（商品 `prod_VfdOFlTGPrGzNo`）。サブスクは1件のみで運営者自身の契約（`sub_1UbAI9Fm3JfKaAkuMuVK6CZs`、metadata purpose=operator、100%割引、全期間 charges 0件）。Payment Link は学習βの1件（`plink_1UeI86Fm3JfKaAkuBy1zmQw0`）のみで、390円の価格は使っていない。

**設計判断**:
1. **ストアは既存の D1（kigyo-push、PUSH_DB）に足す**。`migrations/0004_billing.sql` で `entitlements`（コード＝subscription id を主キーに、状態・paidUntil・出所）と `billing_events`（Webhook の冪等記録）を追加する。新しい基盤・新しいデータベースは作らない。受信と判定は既存 Worker（worker/index.ts）に `worker/billing/` を足して担う — 通知（JCE-059/065/069）と同じ worker/store+api の形。
2. **Webhook**: `POST /api/billing/webhook`。`STRIPE_WEBHOOK_SECRET`（Worker シークレット）で署名を検証する（HMAC-SHA256、`t.body`、5分の tolerance、定数時間比較）。`customer.subscription.created/updated/deleted` と `invoice.paid` を処理し、イベント id で冪等にする。シークレット未設定・ストア未接続なら 503 を返し、機能は「未設定」として何も壊さない。学習βの Payment Link 経由の契約も `customer.subscription.created` で同じ表に入る（販売条件・価格・計測条件〔〜2027-01-31、合格線〕は変えない）。
3. **判定**: `POST /api/plan`（自サイト）を新設し、診断 `/api/plan` と同じ応答形・同じ有効判定（active/trialing かつ paidUntil が未来、checkAfter = min(paidUntil, +3日)）を D1 から返す。ストアが読めない場合は 503 を返し、クライアントのフォールバックを促す。
4. **移行方式は union（有効な答えを優先）**: `plan.ts` の checkPlan は自サイト → 診断の順に聞き、どちらかが有効なら有効とする。D1 にまだ無い既存コードは診断側の答えで従来どおり開くため、移行中に既存の表示は壊れない。Webhook のライブ登録と既存コードの D1 への移し替えが済んだら診断フォールバックを外す（Step 2 へ引き継ぎ）。
5. **βの権利記録**: 手動付与は同じ `entitlements` に `source = 'beta-manual'` として記録できる形にする（行の出所を必ず残す）。βの販売は Payment Link のまま変えない。
6. **フラグは変更しない**: `PREMIUM_FEATURES_OPEN` と `ANALYSIS_FEATURES_OPEN` には触らない（有料境界を開くのは Step 2）。

**月390円の新規受付停止（Phase 4 決定の実行）**:
- Stripe の月390円の価格を inactive にする。inactive な価格では Checkout セッションを作れないため、診断・百科事典・最初の一社の全申込導線で新規加入が成立しなくなる。運営者自身の既存契約は解約しない（価格の inactive 化で既存サブスクは止まらない）。
- 実行結果（2026-11-23）: 販売していた価格は商品のデフォルト価格で、そのままでは inactive にできなかったため、代替のデフォルト価格（`price_1UeusrFm3JfKaAkuWNbxGdMb`、同額・metadata に「販売しない placeholder」と明記）を作ってデフォルトを移してから、販売していた価格を inactive にした。商品の metadata にも sales_status=closed を記録した。検証: inactive な価格で Checkout セッションを作ろうとすると Stripe が「The price specified is inactive」と返して失敗すること、運営者の契約 `sub_1UbAI9Fm3JfKaAkuMuVK6CZs` が active のままであることを確認した。
- 診断サイトの /plan ページの文案差し替えと Worker の `/api/checkout` の恒久停止は、-MBTI repo をこの環境から clone できず、その repo のゲート（`npm run check`）を回せないため今回は行わない。価格の停止で申込自体は成立しない。残件として記録する。

**やらないこと**: Stripe ダッシュボードでの Webhook エンドポイント登録と `STRIPE_WEBHOOK_SECRET` の設定（運営者のライブ操作）、D1 マイグレーション 0004 の本番適用、診断フォールバックの撤去、学習βの販売条件の変更、-MBTI repo の変更。

## JCE-101 — 2026-11-23: SaaS Step 1 の移行完了（Webhook 登録・シークレット設定・D1 0004 本番適用）と Step 2（分析の有料境界＋PDF）

運営者指示「進めて」（2026-11-23）を受け、JCE-100 で「やらないこと」に残した移行作業と、構築順 Step 2 を実施した。

**Step 1 移行の完了（ライブ操作、2026-11-23）**:
1. **D1 マイグレーション 0004 を本番適用**: Cloudflare API で kigyo-push に `entitlements`／`billing_events` を作成し、`d1_migrations` に 0004_billing.sql を記録した。適用後に両テーブルの存在を実測した。
2. **Stripe Webhook を登録**: エンドポイント `we_1UevW3Fm3JfKaAkuBPZMnXMg`、`https://kigyo-hyakka.com/api/billing/webhook`、対象はコードが処理する4イベント（customer.subscription.created/updated/deleted、invoice.paid）、状態 enabled。登録前はエンドポイント 0 件だったことを確認した。
3. **STRIPE_WEBHOOK_SECRET を Worker（nihonkigyohyakka）のシークレットに設定**: 発行された signing secret はメモリ内でのみ受け渡し、値そのものはファイル・ログ・文書のどこにも残していない。設定後に Worker のシークレット名一覧に STRIPE_WEBHOOK_SECRET があることを確認した。
4. **既存コードの移し替え**: 運営者の契約 `sub_1UbAI9Fm3JfKaAkuMuVK6CZs` を Stripe の現行値（status active、customer `cus_VcP6IAqHA649zF`、期間末はサブスクリプションアイテムの current_period_end）で `entitlements` に登録した（source = 'stripe'）。
5. **診断フォールバックは今回は外さない**: JCE-100 の設計判断4は「Webhook のライブ登録と移し替えが済んだら外す」としたが、移行直後の安全のため union 方式を当面維持する。フォールバックがある限り既存コードの表示は壊れず、撤去は実績（Webhook の実イベント処理）を確認してから別途行う。

**Step 2 — 分析の有料境界**:
1. **ANALYSIS_FEATURES_OPEN = true に変更し、意味を「分析レイヤーの on/off」に改めた**。有料境界の本体はフラグではなく権利判定（`analysisEntitled`）: 保存されたプランが支払期間内にあるブラウザだけが全分析（分布・推移・経済指標との接続）を描画する。権利の確認は JCE-100 の union 判定（自サイト entitlements → 診断フォールバック）のまま。
2. **AnalysisGate を PremiumGate と同じ形に作り替えた**: 権利なしではゲート内の子要素を描画せず、無料範囲の説明と購入コードの入力欄だけを出す。権利ありでは全分析を出す。フラグが false の間は JCE-078 の「提供を準備しています」の表示に戻る（レイヤー自体の停止スイッチとして残す）。
3. **無料範囲は変えない**: 各観点の自社の値＋業界の中央値は従来どおり全読者に公開する。PREMIUM_FEATURES_OPEN の挙動、/learn の開放状態、学習βの価格・計測条件には触れていない。新しい Stripe 価格は作っていない（分析単体の販売価格が必要になったら運営者の授権を別途得る）。

**Step 2 — PDF 出力**:
- 切り分けの結果、PDF 生成経路は新設しない。JCE-073 の印刷経路（レポート専用印刷 CSS＋印刷ボタン）が既に文書としての出力を担っており、不足は「PDFであることの明示」と「有料境界と印刷の関係」だけだった。
- 印刷ボタンの文言を「印刷・PDFで保存」に変更し、印刷範囲が画面と同じ境界に従うことを明記した: 権利ありのブラウザでは分析を含むレポート全体が、権利なしでは無料範囲だけが印刷・PDF化され、ゲートの案内自体は印刷されない（print:hidden）。

**検証**: 新規テスト tests/analysis-gate.test.ts（境界判定4件）。本番確認（デプロイ後）: 自サイト POST /api/plan が移し替えたコードに有効を返すこと、Webhook への不正署名が 400 を返すこと、レポートページでゲート表示・権利あり表示・PDF 出力の3点。

## JCE-102 — 2026-11-23: SaaS Step 3（1）— CF明細の登録と C2 資金ギャップの有効化

運営者指示「進めていって」（2026-11-23）と構築順 Step 3 の第1トランシェ。役割分担: 設計 = engineering（既存の明細レイヤーの規約踏襲）、実装 = engineering、検証 = data-quality（照合ゲートと data-integrity スイート）。

**CF 明細の登録**:
1. **データモデル**: `FinancialStatements` に任意フィールド `cashFlowStatement` を追加（JCE-092 の明細と同じ StatementLine 形式）。行は C2 が依拠する2行だけに限定する — 営業キャッシュフロー（要素 NetCashProvidedByUsedInOperatingActivities／IFRS は同名 +IFRS）と、会社自身が印字する固定資産の取得による支出（PurchaseOfPropertyPlantAndEquipmentInvCF を第一候補とし、無い会社は固定資産の取得・有形及び無形固定資産の取得の順に、その会社の印字行そのものを採る。IFRS は対応する IFRS 要素）。投資有価証券の取得など他の投資CF行は設備投資ではないので採らない。
2. **照合**: 営業CFは、同じ有報の経営指標等に印字された営業CF（SummaryOfBusinessResults 要素）と完全一致した場合だけ残す。不一致・読めない年は P/L・B/S を残したまま CF 行だけを付けない（推測で埋めない）。設備投資の行が「－」または存在しない年（資産の軽い会社に実在する）も付けない。
3. **実測**: 明細を持つ1,997社にバックフィル（statement-details.mjs の `--cashflow` モード新設、キャッシュのみ・改訂記録なし・updatedAt 不変更の JCE-097/098 方式）。両期とも付いたのは1,928社、最新期のみ等を含む1,943社に最新期の CF が付いた。残りは設備投資行の無い年・stale なブロック等で、理由はバッチログに残した。

**運転資本の材料の拡充（C2 の前提）**:
4. B/S の売上債権・仕入債務スロットは結合行（受取手形及び売掛金など）しか拾っておらず、C2 が組める会社が529社にとどまった。実データ調査に基づき、分割表示の要素（売掛金・受取手形・電子記録債権・契約資産／買掛金・支払手形・電子記録債務・営業未払金、建設業の完成工事未収入金・工事未払金）を追加し、`--balance-sheet` バックフィルで再構築した。再構築は「P/L が登録済みと完全一致し、B/S が全照合を通り、登録済みの行が全て残る」場合だけ書き込む純粋追加で、1,818社の両期・72社の1期（計1,890社）が広がった。未払金（AccountsPayableOther）は仕入債務ではないので含めない。
5. C2 の運転資本 = 売上債権（結合行または構成行の合計）+ 棚卸資産 − 仕入債務（構成行の合計）。棚卸資産は構成行と合計行（棚卸資産）が併記される会社では、残差最小の行を合計行として二重計上を避ける。

**C2 資金ギャップの実装**（analysis-decomposition.ts、観点4「財務の安定」）:
6. 資金ギャップ = 設備投資 + Δ運転資本 − 営業CF（完全版仕様の定義どおり）。行は営業CF（印字値）・設備投資（支出額、行名を式に明示）・運転資本（期末）・運転資本の増減・資金ギャップの5行、全て計算値の明示つき。設備投資の行名が「有形固定資産の取得による支出」でない会社は、その印字行名を注記する。材料が揃わない会社はモジュールごと出さない（従来規約）。
7. **表示社数は公開3,119社中1,586社**（B/S 拡充前は529社）。ゴールデンテストはミスミの印字値からの手計算（Δ運転資本 +152.52億円、設備投資 142.88億円、営業CF 521.9億円 → 資金ギャップ −226.5億円）。

**検証**: tsc・eslint 通過、対象テスト49件通過（C2 ゴールデン・二重計上防止・抑制条件を追加）、data-integrity スイート58,648件全通過。

**やらないこと**: 米国基準の明細対応（要素マップ未検証、候補社もキャッシュ内に0社）、IFRS の明細拡充と未キャッシュ取得は本 Step の後続トランシェ（JCE-103 以降）、B2 の IFRS 向け調整は IFRS 拡充と同時に行う。

## JCE-103 — 2026-11-23: SaaS Step 3（2）— IFRS 明細の拡充

運営者指示「進めていって」（2026-11-23）と構築順 Step 3 の第2トランシェ。JCE-102 に続く。役割分担: 設計 = engineering、実装 = engineering、検証 = data-quality。

**要素マップの拡張（statement-details）**:
1. P/L・B/S のスロットに IFRS タクソノミ（jpigp）の対応要素を追加した。対応付けはすべてキャッシュ内の実 XBRL で検証したものだけ。判断の記録: (1) 純資産（total-net-assets）は **親会社所有者帰属持分**（EquityAttributableToOwnersOfParentIFRS）に一致させる — エントリーの financials.純資産がこの値で記録されていることを AGC で実証したためで、資本合計（EquityIFRS）ではない。(2) 株主資本合計（total-shareholders-equity）の role は IFRS では埋めない（対応する単一の印字行がない）。(3) 借入金・社債の role は IFRS では埋めない — 検証できるのは社債及び借入金の流動・非流動の別だけで、有利子負債にあたる結合要素（InterestBearingLiabilities）は内訳の検証ができないため。結果として D2 は IFRS では従来どおり出ない。(4) 棚卸資産は合計要素（InventoriesCAIFRS）のみ。(5) 有形固定資産は IFRS の純額カテゴリ行（建物及び構築物・機械装置及び運搬具・工具器具備品・土地・建設仮勘定・使用権資産）で ppe-net として読む。
2. **非継続事業の閉合**: IFRS の税引前利益は継続事業の値のため、継続事業からの当期利益・非継続事業からの当期利益を独立した印字行（role: continuing-profit / discontinued-profit）として登録し、照合を「税引前−法人税等＝継続」「継続＋非継続＝当期純利益」の2段にした（ブリヂストンの実データで検証）。ラベルの符号分離（利益／損失）は JGAAP と同じ規則を IFRS の「（IFRS）」接尾辞除去後に適用する。
3. **照合の IFRS 調整**: 粗利−販管費＝営業利益の段は IFRS では適用しない（その他の収益・費用と持分法損益が間に入るため。他の完全一致照合と残りの段・B/S 恒等式で担保）。負債＋純資産＝総資産の恒等式には非支配株主持分を加える（純資産が親会社帰属のみのため）。親会社帰属持分の構成検算（資本金＋資本剰余金＋利益剰余金＋自己株式＋その他の資本の構成要素）を追加した。
4. **B2 の IFRS 調整**（analysis-decomposition）: IFRS では純資産が親会社帰属のみのため、非支配株主持分の増減を純資産増減の分解要素に含めない。

**実測**: 対象は IFRS・証拠キャッシュあり・明細なしの214社。**173社に登録**（うち公開157社）。モジュール表示（公開3,119社中）: C2 1,586→**1,690社**、A-full 1,862→**1,999社**、B2 1,907→**2,053社**。明細を持つ公開会社は2,154社になった。
**除外41社の内訳**（理由はバッチログに会社別に残した）: 金融業型の IFRS（営業利益の印字行がなく収益の形が異なる。マネックスグループ等）／親会社帰属持分の構成検算が標準要素で閉じない会社（売却目的保有資産に係るその他の包括利益を別要素で表示するデンソーの前期型 — 当期のみ登録できた会社を含む）／エントリーの純資産が非支配持分込みの資本合計で記録され印字値と一致しない会社／親会社帰属行が自社拡張要素で CSV に印字ラベルがなく、行として名前を付けられない会社（コカ・コーラ ボトラーズジャパンホールディングス。値そのものは経営指標の親会社帰属利益と一致するが、ラベルなしの行は作らないという既存規則を優先した）／その他の段照合が閉じない会社。いずれも推測で埋めていない。

**検証**: tsc・eslint 通過（警告1件は main 既存）、対象テスト50件全通過（AGC の C2・ブリヂストンの A-full/B2 と非継続行の実データテストを追加）、data-integrity スイート58,648件全通過。

**やらないこと**: 米国基準の明細対応（今回の範囲外。候補6社は未キャッシュで要素マップも未検証）、IFRS の D2（上記3の理由）、金融業型 IFRS の専用マップ（P/L の形が業態専用で、別途設計が要る）。

## JCE-104 — 2026-11-23: SaaS Step 3（3）— 未キャッシュ会社の EDINET 新規取得と明細拡充

運営者指示「進めていって」（2026-11-23）と構築順 Step 3 の第3トランシェ。JCE-102・103 に続く。

**取得の系統と進め方**:
1. 取得は EDINET API v2（api.edinet-fsa.go.jp）で、EDINET DB の共有日次枠（100/日）とは別系統であることをスクリプトの実装で確認した。対象は明細なし・キャッシュなしの436社（JGAAP 349・IFRS 81・米国基準6）。うち6社は最新出典に書類IDがなく、有報の出典の書類IDを候補として使い、採用は数値の完全一致照合が決める（JCE-102 で実装した候補フォールバック。トヨタ等がこの経路）。
2. 進め方は2段: 先に全社の type=5 を控えめな間隔（社間に0.3秒＋スクリプト内蔵の再試行）でキャッシュへ取得し（429 は発生せず、全436社取得完了）、その後に JCE-098 以来のキャッシュのみ・改訂記録なしの bulk で書き込んだ。refresh-financials の定期実行（07:00 JST）とは時間帯が重ならない。

**実測**: **284社に登録**（うち公開88社）。明細を持つ公開会社は2,242社になった。モジュール表示（公開3,119社中）: C2 1,690→**1,765社**、A-full 1,999→**2,082社**、B2 2,053→**2,138社**、D2 1,013→**1,068社**。
**残り152社は不採用**（理由はバッチログに会社別に残した）: 売上の行が読めない会社が最多で、トヨタのように売上合計が自社拡張要素（TotalNetRevenuesIFRS）で CSV に印字ラベルがない会社を含む（値は経営指標と一致するが、ラベルなしの行は作らない規則を優先。JCE-103 のコカ・コーラ ボトラーズジャパンと同じ扱い。マクロミルは親会社帰属行がこの形で、登録後に integrity が検出したため差し戻した）。次いで、解決した書類IDの書類から連結の明細行が読めない会社、B/S 恒等式が閉じない会社。米国基準6社は要素マップ未検証のため今回も対象外（取得した有報はキャッシュに残る）。

**検証**: tsc 通過、対象テスト50件全通過、data-integrity スイート58,648件全通過。

**Step 3 の残件**: 米国基準の明細対応、金融業型 IFRS の専用マップ、拡張要素でラベルのない行の扱い（設計判断として別途）、セグメント前期の未公開分（約714社）への backfill 展開可否の評価。

## JCE-105 — 2026-11-23: SaaS Step 3（4）— セグメント前期の未公開分への展開

運営者指示「進めていって」（2026-11-23）と構築順 Step 3 の第4トランシェ。JCE-104 に続く。

1. JCE-097 の backfill-segment-prior（同じ有報の前期欄から segmentRevenue.previous を取る、全部そろう場合だけ書く方式）を、公開分だけでなく全エントリー（--tier all）へ展開した。対象は segmentRevenue を持ち previous のない746社。
2. **実測: 667社に追加**（ファイル実測で 1,009社→1,676社が previous 保有、segmentRevenue 保有1,755社中）。残り79社は追加なし（前期欄のタグ付けなし・前期のセグメント名が事業に対応付かない・合計が前期売上を超える）か見送り（前期レコードが通常の12か月前にない）で、推測では埋めていない。失敗0件。
3. 表示への効果: A3（セグメント寄与）の表示可能会社は公開3,119社中 1,007社→**1,428社**。未公開エントリーの分は、公開された時点でそのまま効く。

**検証**: data-integrity スイート58,648件全通過、対象テスト（analysis-decomposition）41件全通過。

**Step 3 の完了**: 第1〜第4トランシェ（JCE-102〜105）で Step 3 は完了。残件は米国基準の明細対応、金融業型 IFRS の専用マップ、拡張要素で印字ラベルのない行の扱い（設計判断として別途）、IFRS の D2（有利子負債の内訳が検証できないため）の4点で、いずれも推測で埋めない原則による意図的な除外。

## JCE-106 — 2026-11-24: SaaS Step 4 — 取得の完全無人化の棚卸し、訂正の自動適用、30日実証の開始

運営者指示「進めていって」（2026-11-23）と構築順 Step 4。役割分担: 設計 = engineering、実装 = engineering、検証 = data-quality。

### 棚卸し（実ファイル・実 cron・実 Actions 設定からの実測）

| 工程 | 実体 | 自動化の実情 |
|---|---|---|
| 新規有報の検知（登録済み会社） | refresh-financials（Actions、日次07:00 JST）detect | 無人。検証→適用→PR まで propose が無人。マージは自動マージゲート（JCE-058）が実装済みだが repository variable AUTO_MERGE_FINANCIALS が未設定＝**現行は人がマージ**（有効化は運営者の判断事項として残す） |
| 半期報告書（160/170） | interim-financials（同じ workflow 内、JCE-045） | 無人。ただし対象は **published のみ** |
| 決算短信 Q1/Q3 | quarterly-earnings（同じ workflow 内、JCE-049、EDINET DB 日次枠80） | 無人。照合が閉じない会社は held |
| 訂正有報（130） | amendment-audit（同じ workflow 内、日次） | **検知と推奨まで無人、適用は手元で1社ずつ手動**（apply-amendment、pipeline/state のある機械だけ）← 本件で自動化 |
| 新規会社の検知 | watch-new-filings（ローカル、cron edinet-filings-watcher 毎日07:40） | 検知は無人。本文生成（AI）と承認は人 — 基盤スキームでも「最も残る」工程として分離済み |
| statement-details（明細拡充） | 手動トランシェのみ（Step 3 で実施） | **定期実行なし**。workflow への追加は本書の「workflow 追加分」で分離 |
| つながり（relatedCompanies） | 登録時のみ。refresh は segment/regional/workforce を差し替える | 本文工程に属し自動化しない |
| 公開 | 分割デプロイ（Actions） | push 以降は無人 |

### 実装1: 訂正の自動適用 `scripts/pipeline/apply-amendments-auto.mjs`

監査の推奨（auditAction）を固定ルールで振り分け、適用は既存の apply-amendment.mjs（検証・スキーマ・整合性・ロールバックのゲート付き）に一社ずつ委ねる。自動で進めるのは (a) record-only（財務も本文も変わらない。エントリーは変えず処理済みとして閉じる）(b) already-current（登録値が既に有効文書と一致）(c) update-financials で登録値が原本と一致しているもの（陳腐化ではなく訂正と確定できるもの）(d) 本文のみ変更の needs-attention フラグ付け。登録値が原本とも一致しない会社・不完全な訂正・未登録会社は必ず保留し、理由つきで報告する。pipeline/state の identity が無い会社は、エントリーだけから合成する（identityFromEntry と同じ事実＋出典の publishedAt を提出日とする。既存 state は上書きしない）。既定はドライランで、`--apply` のときだけ書く。

### 実装2: 30日実証 `scripts/pipeline/unattended-proof.mjs` と実証設計

- **無人の範囲**: 検知→検証→適用（PR 作成まで）→記録。マージは現行（AUTO_MERGE_FINANCIALS 未設定）では人の行為なので範囲外とし、代わりに保留・失敗件数を毎日記録して滞留を見えるようにする。運営者が variable を有効化した場合は、その時点で範囲をマージまで広げて記録し直す。
- **日次記録**: その日の EDINET 日次索引から、登録済み会社が提出した 120/130/160/170 を全件取り、各書類が「どのレーンが持っているか」を証拠で判定する（エントリーの到達期末・引用 docID、訂正索引、コミット済み実行記録 pipeline/runs、ウォッチャーのキュー）。判定できないものは推測で accounted にしない。
- **検知漏れの定義**: accounted でなく、提出から3日（日次レーン＋索引確定の余裕）を超えた書類。見たが検証で止めた書類は「保留」として別に数える。interim レーンの対象外（published 以外の 160/170）は「対象外」として別に数える。索引が確定していない日は記録を書かずに止まる（綺麗な日として書かない）。
- **照合の性質**: 記録は「その時点の証拠」で判定する。未マージ PR の中の処理は証拠に見えないため、日次は早期警告、**週次の再照合（過去7日をその時点の証拠で再判定）が正式な判定**とする。
- **置き場と実行**: 日次ログは goal の hidden_files（step4-proof/unattended-log.jsonl）に追記する。実行は Hatch cron `jce-step4-daily-proof`（毎日08:30 JST、ウォッチャー07:40 と Actions 07:00 の後）と `jce-step4-weekly-reconcile`（日曜09:30 JST）。EDINET API（書類一覧）だけを使い、EDINET DB の共有枠には触れない。
- **実証期間**: **2026-11-24 開始、2026-12-23 までの30日間**。完了条件は「30日無人＋検知漏れゼロ（週次再照合の判定で）」。

### ベースライン計測（実証開始前の過去日での試走）

2026-11-19: 検知26件・漏れ0（対象外6）。2026-11-20: 検知43件・**漏れ2件** — ともに公開企業の訂正半期報告書（170）で、ニプロ S100ZIZ3（2026-11-20提出）とセンコン物流 S100ZDPO（2026-11-10提出）。半期の訂正を能動的に適用するレーンが無く（interim は次回処理時に 170 を取り込む設計だが、この2社は実行記録に現れていない）、Step 4 の最初の発見として記録する。実証期間中に解消するか、週次再照合で追う。なお半期の index 行の periodEnd は提出者により年度末と半期末が混在するため、照合には使わない（interim-financials の既知の注意と同じ）。

### 試走（12社、ドライラン、実測）

候補は索引全体で268社。先頭12社で全区分を実測: record-only 7社、would-apply 3社（aeon・ai-storm・amiya、いずれも本文フラグ付け）、already-current 1社（arclands）、**held 1社（alt — apply-amendment 自身の検証は通過したが、ステージングした次エントリーが validate-file で落ちたため自動適用せず保留。既存データ側の問題が表面化したもので、バッチが作った変更ではない）**。ゲートが止めるべきものを止めることを含め、設計どおりに動いた。全268社の走査はダウンロード量が大きいため日次には載せず、workflow 追加後の Actions 側（キャッシュあり）で回す前提とする。ドライランでも pipeline/state（gitignore 対象の作業状態）だけは合成され得るが、エントリーデータは書かない。

### workflow 追加分（ユーザーが GitHub Web UI で追加する分）

`.github/workflows/` は GitHub コネクタの push では作成・更新できないため、次の2点は `docs/jce-106-workflow-addition.md` に正確な差分を用意して分離した。**未追加の間は「実装済み」とは言わない**。(1) propose ジョブに apply-amendments-auto --apply のステップを追加し、訂正の自動適用を日次 PR に同梱する。(2) statement-details の定期実行ステップ。追加されるまでは、訂正の自動適用は手元での --apply 実行が可能で、日次 cron がドライランで保留件数を実証ログに残す。

### やらないこと

- AUTO_MERGE_FINANCIALS の有効化（JCE-058 のスイッチは運営者の判断事項。有効化されれば無人の範囲がマージまで広がる）。
- 本文生成・つながりの自動化（AI 依存工程は基盤から分離済み。新規登録の検知キューは既に無人）。
- 米国基準・金融業型 IFRS の明細（Step 3 残件のまま）。

## JCE-107 — 2026-11-24: SaaS Step 5 — 経済指標スナップショットの残り8指標を一次情報から投入

運営者指示（構築順 Step 5、JCE-106 の次工程）。役割分担: 設計 = engineering、実装 = engineering、検証 = data-quality。

### 対象の特定（実測）

仕様 §4 の15指標のうち、JCE-081 で投入済みは7系列（FRED 経由）。残り8指標は「e-Stat・日銀等の一次情報からの取得が前提で、推測投入を避けたため」未投入だった。本件で全8指標を公表元の一次情報から取得・投入した。FRED 等の二次集計での代替はしていない。既存7系列の形式（頻度・単位・出典表記・期間開始日の規約）に揃えた。

### 投入した8指標

| id | 公表元・取得経路 | 定義（公表どおり） | 期間・点数 |
|---|---|---|---|
| japan-cpi 消費者物価指数 | 総務省統計局 公式CSV（2020年基準・全国・総合、原指数） | 指数（2020年=100）、月次 | 2020-01〜2026-10、82点 |
| japan-cgpi 企業物価指数 | 日本銀行 時系列統計データ検索API（PR01、国内企業物価指数・総平均 PRCG20_2200000000） | 指数（2020年=100）、月次 | 2016-01〜2026-10、130点 |
| boj-tankan-di 業況判断DI（日銀短観・大企業製造業） | 同API（CO、TK99F1000601GCQ01000、実績） | ％ポイント、四半期 | 2016Q1〜2026Q3、43点 |
| japan-current-account 経常収支 | 同API（BP01、BPBP6JYNCB、原数値） | 億円、月次 | 2016-01〜2026-09、129点 |
| japan-industrial-production 鉱工業生産指数 | 経済産業省 公式Excel（2020年基準、生産シート「鉱工業」行） | 指数（2020年=100・季節調整済）、月次 | 2018-01〜2026-09、105点 |
| japan-job-offers-ratio 有効求人倍率 | 厚生労働省 一般職業紹介状況 長期時系列表3（e-Stat公開ファイル、第３表ー１ パート含む、季節調整値） | 倍（季節調整済）、月次 | 2016-01〜2026-09、129点 |
| japan-real-wages 実質賃金指数 | 厚生労働省 毎月勤労統計調査 長期時系列表（e-Stat公開ファイル、現金給与総額・事業所規模5人以上・調査産業計・就業形態計、持家の帰属家賃を除く総合で実質化） | 指数（2020年平均=100）、月次 | 2016-01〜2026-08、128点 |
| japan-exports 輸出額（通関） | 財務省 貿易統計 主要商品別時系列表・輸出（e-Stat公開ファイル、年別CSVの総額） | 千円、月次 | 2016-01〜2026-09、129点 |

判断の記録:

- **CPI の期間が約10年に満たない理由**: 2020年基準の公式CSVは2020年開始。2025年基準のCSVは2025-01以降しか持たない。基準の異なる系列の接続はしない（系列定義の変更に当たるため）。
- **鉱工業生産の期間が約10年に満たない理由**: 2020年基準系列の公表開始が2018年（基準改定時に2018年まで遡及公表）。旧基準との接続はしない。
- **短観の日付**: スナップショットの規約（date は期間開始日）に従い四半期の初日に置いた。
- **経常収支は原数値を採用**: 季節調整済系列（BPBP6JYACBX12）ではなく原数値。財務省速報の見出し数値が原数値のため。日銀DBの値は億円未満の端数を含むデータベース公表値そのままで、丸めていない。
- **輸出額は公表単位の千円のまま格納**: 億円への換算はしない（換算は定義の変更であり、表示側の小数2桁丸めで公表値とずれるため）。
- **有効求人倍率は季節調整値**: 速報の見出し値が季節調整値のため。実数ではなく季節調整値の列を読んだ。

### 投入経路と検証

- 新規スクリプト `scripts/indicators/fetch-indicators-primary.py`（標準ライブラリのみ、xlsx は zip/XML として読む）が8系列の取得・整形・書き込みを行う。e-Stat のファイルIDは公式一覧ページから解決し、既知IDは候補の先頭に置くが、**全ファイルで内容検証（シート名・表題・系列名）を必須**とし、一致しなければ書き込まず停止する。貿易は年別ファイルを接続する前に、各ファイルが重複して含む前年12月の一致を全件確認する。実質賃金の旧形式 .xls は LibreOffice 変換を経由し、変換できない環境では停止する（バイナリ形式の推測読みはしない）。
- **全点検証**: 投入した全点について、独立した別経路の読み取り（Excel は openpyxl、日銀は CSV 形式出力、CSV は別パーサ）と突合し、8系列すべて不一致ゼロを確認した（サンプル照合ではない）。
- 業界対応表に構造的リンクを11件追加（全28件）: 機械←鉱工業生産・短観DI、自動車←短観DI、小売・食品←消費者物価、化学・エネルギー←企業物価、人材サービス←有効求人倍率、小売←実質賃金、商社←輸出額・経常収支。note は構造の説明のみ（因果表現は data-integrity が禁止・検査）。
- テスト: `tests/indicators-primary.test.ts` を追加（8指標の登録・頻度・出典ドメイン・24点以上を固定し、二次集計への差し替えや登録漏れを検出する）。data-integrity 全58,648件通過、tsc・eslint 通過。
- 未投入として残した指標はない（8指標すべて一次情報から取得できた）。

### やらないこと

- 既存7系列（FRED）の取得経路の変更（仕様が許容する公表経路として維持）。
- 指標の追加・定義変更（仕様 §4 の15指標で確定）。

## JCE-108 — 2026-11-24: 2大巨頭化 — 百科事典と「分析訓練」の2本柱、学習を同じドメインの専用アプリに

運営者指示（2026-11-24）：「サービスが膨大なので、専用アプリを構築し、日本企業百科事典と学習ページで2大巨頭化させるかを検討したうえで構築する。常にコンシューマ目線で、全部を網羅せず尖らせる」。

**判断**:
1. **柱は2つ**。百科事典＝「その会社が何をしているかが3秒で分かる」。分析訓練＝「決算を予想してから読み、出た数字で照合し、外したところを復習する」— 有報が読めるようになる学習アプリ。企業タイプ診断・最初の一社は柱への入口として残し、ランキング・財務で探す・都道府県・分析・つながり等は消さずにメニューと入口の格子に置く。
2. **学習は専用アプリにするが、別ドメイン・別コードにはしない**。訓練の記録（レッスンの進み・予測・復習の予定）はこのブラウザの保存域にあり、ドメインを分けると引き継げない。問題は掲載企業のデータからビルド時に作るため、データ基盤を分けると二重になる。有料β（月1,100円、JCE-087）の導線も動かさない。そこで同じオリジンの中で、/learn・/quiz・/digest をアプリとして独立させる：ヘッダーの名前が「分析訓練」になり、下のバーが学習用（コース・今日の1問・定期便・復習・百科事典へ）に切り替わり、専用のマニフェスト（/learn/manifest.webmanifest）とアイコンでホーム画面に別アプリとして置ける。利用が増えて別の顔が要るときは、端末間同期（JCE の sync）で記録を移して別ドメインに出す。
3. **百科事典のホームを絞る**。入口の格子から「学習」「定期便」を外し（6つに）、「今日の1問」「企業ネットワーク」の段を、分析訓練の入口1つに置き換える（ネットワークは格子の「つながり」に残る）。メニューの「学習」「決算定期便」は「分析訓練」1つにまとめる。
4. **管理アプリ**は作る方針とし、本番を直接書き換える型ではなく、変更をプルリクエストとして出す型にする（不変条件 1・2・5・9 と、テストの関門をそのまま保つため）。置き場所は admin.kigyo-hyakka.com、Cloudflare Access で運営者のみ。運営者の作業（許可するメールアドレス、GitHub 書き込みトークンの登録）が要るため、分析訓練の第1弾の後に着手する。

**変えないこと**: 学習の中身（レッスン・問題・出典）、有料βの価格と計測条件、診断・最初の一社のサイト、SaaS 構築順（Step 6 以降）。

## JCE-109 — 2026-11-24: 管理アプリ（admin.kigyo-hyakka.com）— 編集をプルリクエストにする

運営者指示（2026-11-24）「記事の作成や更新を含めた管理者アプリの構築を検討する」と JCE-108 の判断4の実行。運営者は「ログインできるメールアドレス」と「GitHub への書き込み権限」をすぐ用意できるが、Cloudflare Zero Trust（Access）はまだ有効にできない。

**判断**:
1. **本番を直接書き換えない**。保存は、内容ファイルと Revision を1コミットにしたプルリクエストを main 向けに作るだけで、マージは運営者が GitHub で行う。テストの関門（data-integrity ほか）と、リポジトリが正本であること（不変条件 9）はそのまま。
2. **検査は手元の管理画面と1つのコードを共有する**。content-store.ts からファイル操作を持たない規則（スキーマ・id・整合性・変更の有無・要約と理由・出典削除の確認・Revision の組み立て）を `src/lib/content/content-edit.ts` に切り出し、両方がそれを呼ぶ。2つの編集口が別のものを受け入れることがない。
3. **ログインはメールのリンク**（Access の代わり）。パスワードを持たない。許可するアドレスもトークンも Worker のシークレットに運営者が入れ、この作業者は値を見ない。署名鍵はその2つから導くので、追加の秘密は無い。
4. **v1 の対象は企業と用語**。「記事」にあたる特集は掲載データからビルド時に作る（JCE-074）ため、編集の対象はその元である企業・用語になる。新しい用語の追加もできる。

**やらないこと**: 本番のデータベースや配信物の直接変更、マージの自動化、AI による本文生成の起動。

## JCE-110 — 2026-11-24: 意味の層 —「この会社の今」（分析レイヤー冒頭の要約文）

運営者の設計メモ「『意味の層』設計メモ — 開示のその先」（2026-11-25 付）と、それへの提案に対する回答（2026-11-24）。初心者が決算で分からないのは「儲かっているのか・危なくないのか」「何が稼いでいるのか」「何に力を入れているのか」の3つで、欠けているのはデータではなく因果の組み立て、という定義による。

**判断**:
1. **文は計算結果から機械的に組み立てる**（`src/lib/meaning-layer.ts`）。型は固定で、差し替わるのは分解モジュール（JCE-096）の行の値と、データにある名前（利益行の印字ラベル、事業名）だけ。文中の数字は表と同じ書式化関数（`src/lib/analysis-format.ts`）で書き、増減の行だけ表の「増減」列が示す向きを＋で明示する。不変条件 4 の「文章で触れてよいのは売上高と純利益」は人・エージェントが書く本文の規則で、この層はコードが表の値をそのまま文にするものとして別扱いにする（値はすべて表に計算値・印字値として既に出ているもの）。
2. **判断語彙と因果の断定を持たない**。使えるつなぎは分解そのものの算術（「〜のうち」「〜による分」）まで。良い・危険・好調・改善などの語と「〜のため」「〜により」は、`tests/meaning-layer.test.ts` が全公開企業の文で禁止する。テンプレート側の文字に数字を持たせないことも同じテストで確かめる。
3. **出せないときは出さない**。行が揃わない型は作らず、欠けていることも書かない。選ぶ順は型ごとの固定順で、「目立つ事実」を選ぶ編集判断は入れない。問いごとの上限は Q1 が4文、Q2 が1文、全体で5文（運営者：必要に応じて変えてよい）。連結範囲の変更が疑われる期（売上高・総資産の±30%超）は、分解表と同じ注記を文に添える。
4. **無料部に置く**（運営者判断：「ここが独自性を見せる面」）。会社ページの「分析（5観点）」の見出しの直下。根拠の表（分解グループ）はその下の現行構成のまま。
5. **データの追加**（運営者判断）：CF明細に減価償却費と投資キャッシュ・フロー合計を、設備投資と同じ照合で追加する（第2段階）。セグメントの追加はセグメント利益を先にする（第3段階、Q2 の事業別利益率）。研究開発費・セグメント別設備投資はその後。

**第1段階の範囲**：Q1（A1 の純利益増減と利益の分解、C2 の設備投資と営業CF、B1、F2、C1）と Q2（A3 の最大寄与事業）。公開 3,119 社のうち 3,063 社に1文以上、2,899 社に4〜5文が出る。

**第2段階の仕組み（データは Actions の手動実行で入れる）**：`STATEMENT_ROLES` に `depreciation`（営業活動の減価償却費の印字行）と `investing-cash-flow`（投資キャッシュ・フロー合計）を追加。`statement-details.mjs` の `buildCashFlow` が両行を任意で読み、既存ブロックへは `--cashflow-extras` で追加する。減価償却費は要素名ではなく印字ラベル（「減価償却」で始まる営業活動の行がちょうど1つ）で採り、2つ以上あれば採らない。投資CF合計は同じ有報の経営指標等の値が読めて完全一致した場合だけ残す（要素名の誤りが未照合の行にならないよう、経営指標等の値を必須にする）。追加は、再読した営業CF・設備投資が登録済みと完全一致する年だけの純粋追加で、改訂記録なし・updatedAt 不変更（JCE-097/098 の bulk 方式）。EDINET の鍵は Actions のシークレットにしかないため、refresh-financials の手動入力 `backfill_cashflow_extras` で実行し、結果はプルリクエストになる（各ブロックが既に指す書類を読むだけで、新しい書類の検知ではない）。C2 の表に「設備投資の前期比」（同じ有報の2期のときだけ）・減価償却費・投資キャッシュフローの行を足し、設備投資の文に前期比と減価償却費を添える。

**第2段階の実測（2026-11-24、PR #111）**：CF明細を持つ2,393社のうち2,390社に追加。減価償却費の印字行は「減価償却費」「減価償却費及び償却費」「減価償却費及びその他の償却費」「減価償却費及び無形資産償却費」の4種で、複数行による不採用は0年。読めなかった年は減価償却費21・投資CF2・営業CF/設備投資の再読不一致3で、推測では埋めていない。要素名は事前に probe（SUBARU・キーエンス・キッコーマン）で実書類と照合した。

**第3段階の仕組み（セグメント利益）**：probe（ADEKA・アキレス・AGS・SUBARU）で、セグメント利益は会社が選んだ損益の要素（日本基準 `jppfs_cor:OperatingIncome` など、IFRS `jpigp_cor:OperatingProfitLossIFRS`）がセグメントのコンテキストに付くこと、セグメントの売上高（`NetSales`／`RevenueIFRS`、セグメント間を含む）も同じく付くことを確かめた。`segment-revenue.mjs` の会員別の読み取りを `memberFacts` に切り出し、売上の表と同じ規則（各会員1値・会社自身の合計と丸めの範囲で一致）で利益と売上を読む。候補の要素のうち合計と一致するものがちょうど1つの場合だけ採り、2つ以上（営業利益と経常利益の両方）は曖昧として採らない。売上の表の全事業に利益と売上がそろう場合だけ `segmentRevenue.profit` に書く（integrity が同じ事業の組であることを検査）。分析に A4「セグメント別の利益率」（利益 ÷ セグメントの売上高、計算値。その他は除く）を足し、Q2 に「{利益}率が最も高いのは〇〇で x%。売上構成比は y%。」を加えた。Q2 は最大2文とし、5文の中では Q1 が最後の文を譲る。既登録分へは refresh-financials の手動入力 `backfill_segment_profit` で、売上の表が引用する同じ有報から足す。

**第3段階の実測（2026-11-24、Actions 実行 45473329343）**：売上の表を持つ1,755社のうち1,543社に読めた。読めなかった212社の内訳：利益が無いか合計と一致しない75、売上高が無いか合計と一致しない54、売上が正でない事業がある35、利益の要素が2つ以上合計と一致する（曖昧）30、セグメント名が事業に当たらない18。測度は営業利益1,457社・経常利益80社・継続事業からの税引前利益6社。**レビューで見つけた誤り**：IFRS の6社（キッコーマン・日本航空ほか）はセグメントの税引前利益が全て「－」で、「－」を0と読む売上の表の規則のままだと合計の「－」と一致してしまい、利益率 0.0% の文になった。セグメント利益の読み取りでは「－」を「記載なし」として扱う（strict）よう直し、この6社の利益は登録しない（後の実行で別の測度が合えば入る）。登録は1,537社。

**Q3「何に力を入れているか」（2026-11-25、運営者「完璧な構築までどんどん進めて」）**：probe（ADEKA・SUBARU・キーエンス・アキレス）で要素を実書類と照合した。研究開発費は【研究開発活動】の総額（`ResearchAndDevelopmentExpensesResearchAndDevelopmentActivities`）、IFRS の当期に費用認識した研究開発費、販売費及び一般管理費の研究開発費の順に、連結・メンバーなしの文脈だけを読む（セグメントや提出会社の値は採らない）。事業別の設備投資はセグメント情報の「有形固定資産及び無形固定資産の増加額」、IFRS の「非流動資産の増加額」（期末時点の事実）、設備投資等の概要の順に、セグメント利益と同じ規則（各会員1値・会社の合計と一致・「－」は記載なし・全事業）で読む。データは `researchAndDevelopment`（最上位、財務レコードの年度・売上高未満を integrity が検査）と `segmentRevenue.capex`。分析は A5「研究開発費」（印字値と売上高比）と A6「事業別の設備投資」（事業ごとの割合、その他は除く）。文は「事業別に見ると、{項目}の x% は〇〇。」、なければ「研究開発費は x で、売上高の y%。」。5文の配分は Q1 3・Q2 1・Q3 1 とし、三つの問いに一度ずつ答える（Q2 は利益率の文、なければ寄与の文）。既登録分は手動入力 `backfill_q3`（各社が既に引用している有報だけを読む）。意図の断定はしない（「力を入れている」とは書かず、お金の配分の事実だけ）。

**Q3 の実測（2026-11-25、Actions 実行 45546506269・PR #116）**：全3,900件のうち、研究開発費2,049社（【研究開発活動】の総額1,969・販売費及び一般管理費75・IFRS 5）、事業別の設備投資1,059社（有形固定資産及び無形固定資産の増加額1,045・設備投資額11・非流動資産の増加額3）。登録しなかった主な理由：研究開発費の印字がない1,800（研究開発をしていない、または金額を書かない会社）、事業別の設備投資が無いか合計と一致しない681、研究開発費が売上高以上または売上高がない34。研究開発費が売上高の3割を超える16社は創薬ベンチャーが中心で、印字どおり。公開3,119社で「この会社の今」は4〜5文が2,200社、Q3 の文が出る会社は研究開発費か事業別の設備投資を持つ会社。

**分析訓練との接続**：(1) 予測の照合（STEP 3）に STEP 4 フィードバックとして、照合した年度と同じ年度の「この会社の今」の Q1 文（純利益の増減・利益の分解・設備投資）を表示する（会社ページと分析レポートのみ。一括の /predictions.json には含めない）。(2) 今日の1問に「読み解き」の問いを追加：「〇〇の経常利益は前期から減りました。この増減に大きく効いたのは？ 売上の増減／利益率の変化」。片方がもう片方の2倍以上のときだけ出題し、答え合わせは「この会社の今」の文そのもの。12ステップのコースは変えない。

**誤読ケースの人手確認（2026-11-25）**：純利益が2割以上減り、設備投資が3割以上増え、営業CFが設備投資を上回る売上高3,000億円以上の4社（SUBARU・ネクソン・武蔵精密工業・電源開発）の文を読んだ。SUBARU は「利益減＝危ない」ではなく、設備投資 +37.2%・減価償却費 2,711億円・営業CF 3,582億円が並び、メモの狙いどおりに読める。武蔵精密工業と電源開発は、経常利益が増えたのに純利益が減っており、文だけでは食い違って見えた。そこで、純利益と利益の行が逆向きに動いた期に限り、純利益の文に A1 の差（税・特別損益などの変動）を添える（「純利益の増減は前期比 −65億円。このうち税・特別損益などの変動による分は −88億円。」）。ネクソンは運転資本の材料がなく、設備投資の文が出ない（C2 の条件どおり）。

**やらないこと**：買い／売り・安全／危険の判断、スコア・順位、自前の業績予測、経営者の意図の断定（会社自身の記述の引用を除く）、データの無い会社への定型文。

## JCE-111 — 2026-11-25: 特集ページの再設計 — 答えを先に、数字は棒で、目次と次の一本

運営者指示（2026-11-25）「特集のページは質素で読む人の気力を削がれる。スクロール中心で読みにくい。読まれている記事やサイトを調査し、デザインと UI/UX を分析して構築する」。

**調査と分析**：データ報道の設計（CHI 2024「Design Patterns for Data-Driven News Articles」の72パターン、FT の John Burn-Murdoch の「注釈で明快にする」、Flourish・Shorthand・Observable の実践ガイド、Distill のスクロール型と段階型の比較）と、国内のオウンドメディア改善の知見（見出しと目次の連動で「いまどこにいるか」を示す、ヒートマップで読み飛ばされる冒頭を削る）を確認した。共通するのは (1) 結論と主要な数字を冒頭に置く（逆ピラミッド）、(2) 数字の列は表より図で、ただし単純なデータに凝った対話型は向かない、(3) 現在地がわかる目次と進捗、(4) 読み終えた人に次の一本を出す、の4点。旧デザインは、黒い大見出しの後に段落と表が縦に続くだけで、要点も数字の強調も目次もなく、20行の表がそのまま並ぶため「スクロールして探す」ページになっていた。

**判断**：
1. **一覧**：最新の特集を大きなカード、残りを格子のカードにする。各カードは主題（海外売上・給与・成長・雇用・配当・生産性）、主要な数字1つ、題、2行の副題、読了時間。数字を先に見せて選ばせる。
2. **記事の冒頭**：色帯の見出し（パンくず・題・副題・読了時間・出典）、その下に主要な数字3つのカード、「この特集のポイント」（番号つき2〜3文）。読者は冒頭だけで結論を持ち帰れる。
3. **目次**：広い画面は左に追従する目次、スマートフォンは開閉できる目次。見出しに番号（01, 02…）と錨。全特集で最初の表の前に「業界で見る」の見出しを置き、表がすべて目次から届くようにした。上端に読了の進捗バー（唯一のクライアント部品、装飾のみ）。
4. **表 → 棒**：表の各行に数値（`bar`）を持たせ、名前と印字した値を1行に、その下に全幅の棒を描く。棒は値を描くだけで独自の数字を持たない。長い表は8行を見せ、残りは「残りN件を表示」で畳む。注記（計算値・範囲・式）はそのまま。
5. **終わり**：関連の企業・業界・用語をチップで、「次に読む特集」をカードで3本。
6. **データ**：`Feature` に `topic`・`keyFigures`・`takeaways` を追加。いずれも feature-articles.ts で本文と同じ計算値から組み立て、手書きしない（JCE-074 の規則のまま）。配当の2表は「割合」を先頭の列に並べ替えた（棒が割合を描くため）。

**やらないこと**：スクロール連動の演出（データが単純なため）、写真の追加（特集の写真の方針は変えない）、文中の数字の手書き。

### JCE-112 · 2026-11-25 · Accepted (operator) — A five-year table with no parent-attributable row: the total 当期利益, under its own label, with a disclosure note

日本電波工業 (6779) and ＨＯＹＡ (7741) could not be registered at all. Both are IFRS filers whose
連結経営指標等 prints no parent-attributable profit row: the five-year table's only bottom line is
「当期利益」, the total including non-controlling interests (tagged `ProfitLossIFRSSummaryOfBusinessResults`;
the attributable element is not tagged, and the attributable figure exists only in the P&L, for two years —
no five-year series can be built from it). The extractor refused the total as net income and
verify-financials' attribution rule refused the label, so intake failed both companies. The distinction the
rules protect is real — for ＨＯＹＡ the total (251,451百万円) and the parent-attributable profit
(253,085百万円) measurably differ — so presenting the total *as* parent-attributable net income would
fabricate (invariant 1). Asked, the operator decided (2026-11-25): **relax the attribution requirement for
this case only, and register both companies.**

- **Scope, kept narrow.** The relaxation covers only the label/attribution requirement, and only where the
  five-year table prints no attributable row at all. The extractor's fallback
  (`NET_INCOME_TOTAL_ELEMENTS` in `evidence-pack.mjs`) fires solely when no attributable element is tagged
  in the table the pack reads, so a filer that tags an attributable row is always served that row and can
  never reach the exception. The rule is not disabled, and no other company is affected.
- **The figures are the filing's, as printed.** Values come from the tagged total, unaltered. The series
  keeps the filing's own printed label (「当期利益」); it is never renamed to 当期純利益 or worded to suggest
  parent attribution. The page's column title and the ratio formula already use the entry's label verbatim,
  so both show 当期利益.
- **Disclosure is mandatory and machine-checked.** The pack flags the case
  (`figures.netIncomeIsTotalProfit`) and warns; every financials row of the entry must carry a note stating
  that the summary's profit is 当期利益 including non-controlling interests and differs from the
  parent-attributable profit. verify-financials admits the unattributed label only when the pack flag is
  set, the matched candidate is the total element, and the row's note carries that disclosure — otherwise
  the old failure stands.
- EXTRACTOR_VERSION 10 → 11, so packs built before the fallback rebuild instead of being reused.

（記録上の注記：登録ツリー jce-live の decisions.md では JCE-039 として記録されたが、main の JCE-039 は AdSense の決定で既に使われているため、main では JCE-112 に振り替えて収録した。内容は同一。）

## JCE-113 — 2026-11-25: 特集一覧を「雑誌・ニュースの表紙」の型に — 写真・テーマ・注目・新着・サイドバー

運営者指示（2026-11-25）：参考デザイン（画像）を添えて「特集記事のデザインを、市場のデザインも分析して構築する」。

**市場の型の分析**（日経電子版の特集、東洋経済オンライン、NewsPicks、Forbes JAPAN、note の特集ページ、統計サイトの「データで見る」系）：

1. **写真の帯で「どこにいるか」を示す**：表紙は写真＋大きな見出し語で始まり、本文の一覧はその下。文字だけの見出しは「まだ準備中」に見えやすい。
2. **テーマのチップを最上部に**：読者は記事名より先に関心（海外・給与・雇用…）で選ぶ。横並びのチップは、スマートフォンでは横スクロールで1行に収まる。
3. **注目の1本を大きく**：写真・見出し・リードの3点と、データ系メディアでは**数字の囲み**を横に並べる。数字が先にある見出しはクリック率が高いという、データ系記事で繰り返し見られる型。
4. **新着はサムネイルのリスト**：カードの格子より、写真・日付・見出し・2行のリードを1行に並べたリストのほうが、縦に速く読み流せる（ニュースサイトの標準）。
5. **サイドバーに順位とカテゴリ**：多くのサイトは閲覧数の順位を置く。
6. **最後に案内の帯**：サイトの説明ページへの導線。

**この事典で変えたこと**：

- **閲覧数の順位は置かない**：示してよい閲覧数を持たない（Cloudflare の集計は表示しない）。参考画像の「人気の特集」と閲覧数は作り話になるため、サイドバーは「**数字で選ぶ**」として、各特集の先頭の keyFigure を並べる（順位ではなく掲載順の番号）。注目の特集の囲みも、参考画像の「前年同期比」や推移の線は持たない数字なので描かず、その特集の keyFigures（計算値）だけを出す。
- **写真**は業界ページの Unsplash / Pexels の写真を流用（`src/assets/features`、出典は src/assets/industries/SOURCES.md）。特集ごとに場面の合うもの（海外売上＝港、給与＝職場、配当＝書類と電卓…）。企業・製品・ブランドが写るものは使わない：港の船の写真（`trading.jpg`）は端末事業者の看板が写るため表紙の帯に使わず、工場の写真にした。写真のない特集は従来どおり色の帯。JCE-111 の「写真は追加しない」はこれで改める（新しい写真は取得していない）。
- **案内の帯**のコピーは作らず、サイトの説明（「何をしている会社かが、わかる。」）を使う。
- 記事ページの見出しの帯にも同じ写真を紺のグラデーションの下に敷く。数字の囲みは帯の上に重ねる。

**確認**：デスクトップ（1280px）・スマートフォン（390px）・ライト／ダークで表示し、横はみ出しなし。`tests/features.test.ts` に写真の対応先が公開中の特集 id であることを追加。

## JCE-114 — 2026-11-25: プレミアムの企業レポートを「目次つきの分析資料」に — 要点とチャートを先に、表は畳んで PDF では開く

運営者指示（2026-11-25、参考デザインの画像つき）：「プレミアムの分析資料が見にくい。指標を追加し、目次を設定したデザインにしたい。指標チャートで理解でき、数字のデータは PDF で印刷でき、畳んで書かれたデザインで、ページを開けば分析内容が理解できるように」。

**構成**（`/companies/[id]/report`、`company-report.tsx`）：

1. **見出しの帯**（紺）：PREMIUM ANALYSIS、社名、正式名・証券コード・業種、最新期・データ時点・出典のバッジ、「印刷・PDFで保存」。
2. **目次**：広い画面は左に追従する目次と PDF 保存の案内、スマートフォンは章の横スクロール。章に番号（1. 企業概要と要点 …）。データのない章は出さず、番号は詰める。
3. **1章 企業概要と要点**：事業の説明、**指標カード**（売上・利益の行・純利益の印字値と前期比〔計算値、JCE-047 の比較可能性の規則〕、海外売上高比率〔計算値〕。地域別がない会社は従業員数）、「この会社の今」（JCE-110）。
4. **2章 業績の推移**：棒（売上高と利益の行、印字値）と線（利益の行 ÷ 売上高、計算値、右目盛）の複合チャート。5期の表は「数字の表」として畳む。
5. **3章 事業と地域の構成**：事業別・地域別のドーナツ（割合は計算値、6区分を超える分は「その他のN区分」にまとめて名前で示す）。金額の表は畳む。
6. **4章 業界の中での位置**：計算値の各指標を1行に、自社の点・業界の中央値の線・第1〜第3四分位の帯で描き、中央値と順位を添える。計算式と分布の全表は畳む。
7. **5章 5観点の分析**：観点ごとに題と説明だけを見せ、表は開いて読む（`CompanyAnalysisSection` の `folded`）。分布の全体像も1つの折りたたみに。
8. **6章 予測と答え合わせ**（無料）、**7章 出典とデータの来歴**。

**畳んだ表と PDF**：画面では `<details>` で畳むが、印刷（ボタンでもブラウザのメニューでも）の直前にすべて開き、印刷後に元へ戻す（`report-print-button.tsx` の beforeprint / afterprint）。PDF には画面で畳んだ表もすべて入る。印刷の改ページは章単位で避けるのをやめ（章が1ページを超え、1ページ目が空いた）、図・カード・行・表の行を割らない規則にした。閲覧統計の同意バーは印刷しない。

**参考画像から採らなかったもの**：時価総額・PER・PBR・配当利回りの「関連データ」（不変条件4）、会社の建物やロゴの写真（企業ページに写真を置かない）、「世界最大級」「リーダー」のような評価の語（不変条件1・4）、根拠のない「本章のポイント」の文。要点は「この会社の今」（固定テンプレートと表の数字だけ）で置き換える。チャートの色は系列を分けるだけで、増減の良し悪しを色で示さない。

**確認**：AGC・トヨタ自動車で 1280px／390px、ライト／ダーク、A4 PDF（Chromium）を確認。チャートはスマートフォン用に幅の狭い版を別に描き、文字の大きさを保つ。`tests/report-layout.test.ts`：利益率の線の値が印字値の比と一致、ドーナツの割合と「その他」のまとめ、目次の錨と章、畳んだ表がページ内にあること、市場の数字がないこと。
## JCE-115 — 2026-11-25: 管理画面に「入口フォーム」セクション — 申込の状態はローカルの状態ファイルにだけ置く

運営者指示（2026-11-25）「先日 Claude Code で作った管理ページの中で、入口フォーム（無料の1社分析体験）の内容を管理できるようにしてほしい」。

**判断**：
1. **置き場所**：フォーム回答（連絡先メールを含む個人情報）は `.data/entrance-form.json` にだけ置く。`/.data/` は既に gitignore 対象（読者報告の開発用保存先と同じ置き方）で、コミット対象ファイル・公開ページには絶対に含めない。本番サーバーにこのファイルは存在しないため、管理 lib は登録キューの画面と同じく `available: false` を返し、「無い」ことと「空」を取り違えない。
2. **同期経路**：回答の読み取りは、毎朝の新規回答チェックと同じ Google Forms コネクタ（`hatch_gws_cli forms forms responses list`、formId `17uAeskow3hUo8v3CsUE1qiAPmCtpCXG5sMB_Kdmuycs`）を使う。アプリ自身は Google に接続しない。コネクタの出力を `scripts/admin/sync-entrance-form.mjs` が状態ファイルへ取り込み、既存の対応ステータスとメモは保持する（同期で運営側の記録を消さない）。
3. **対応ステータスの書き込み**：管理画面からのステータス・メモの保存は、内容編集と同じくローカル開発環境でのみ有効（`localEditingStatus` のガード）。本番の /admin からは書き込めない（JCE-016 の原則どおり、本番は何も書かない）。
4. **画面**：`/admin/entrance` に漏斗サマリ（累計回答数／未対応数／β案内希望数）と新しい順の一覧を置き、各行で会社・β希望・ステータス・メモを管理する。ダッシュボードの統計カードと管理ナビにも加える。

役割分担: 設計 = engineering、実装 = engineering、検証 = engineering（型・lint・テスト・ローカル描画確認）。

## JCE-118 — 2026-11-25: 5観点のレーダーチャート — 各軸は代表の指標1つの業界パーセンタイル、合成しない

（記録上の注記：PR #123 では JCE-115 として入ったが、先に入った「入口フォーム」の記録と番号が重なったため JCE-118 に振り替えた。）

運営者指示（2026-11-25）：「5観点の分析をレーダーチャート形式で、規模と地位・成長・収益性・財務の安定・外部環境との接続の5つの問いを使って視覚的に分析できるようにしたい。業界での企業のポジションがわかる」。

**仕組み**（`src/lib/perspective-radar.ts`、`PerspectiveRadar`）：各観点に**代表の指標を1つ**、決まった順で割り当て、その指標の業界内パーセンタイル（分析の表がすでに印字している「その値より小さい会社の割合」）を中心からの距離にする。

| 観点 | 指標（最初に分布のあるものを使う） |
|---|---|
| 規模と地位 | 売上高（印字値） |
| 成長 | 売上高の5期の伸び → 売上高の前期比 |
| 収益性 | 利益率（同種の利益行どうし）→ 純利益率 |
| 財務の安定 | 自己資本比率 |
| 外部環境との接続 | 海外売上高比率 |

25・50・75 の輪が業界の四分位、点線の 50 が中央値。軸の名前の下に指標名とパーセンタイルを書き、横の一覧に値・期・順位を添える。

**合成しない**（JCE-078 仕様 §7「観点ごとに位置を示し、合成しない」を守る形にした）：観点の中の複数の行を平均した「観点スコア」は作らない。5軸を足す・重みをつける・面積を数字にすることもしない。図の注記に「大きいことは良いことを意味しない（自己資本比率や海外売上高比率は会社の形）」「点数ではない」と明記する。分布のない軸は「分布なし」と書き、点を置かない（推測しない）。分布のある軸が3本未満の会社には図を出さない。

**置き場所**：企業レポートの「5観点の分析」の章の冒頭（無料の範囲。数字は同じ章の表と同じ）。

**確認**：AGC で 1280px／390px、ライト／ダーク。`tests/report-layout.test.ts`：各軸の値が対応する行の業界パーセンタイルそのものであること（掲載80社）、指標の切り替え順、図と注記が出ること。

## JCE-116 — 2026-11-25: 業界の説明を3行に畳み、企業ページの最初の画面に数字とグラフを入れる

運営者指示（2026-11-25）：「業界の流れが長文で、スクロールしないと流れとスキームがわからない。簡潔にするか文字を小さく」「企業ページは指標・グラフが見えるようにトップを圧縮」。

- **業界の流れ／仕組み**：説明文は文字を一段小さく（スマートフォン 15px）し、3行で畳んで「続きを読む」でその場に開く（`<details>`、全文はページ内にあり検索にも残る）。工程図との間隔を詰め、工程・支える産業のカードの写真を 3:2 から 5:2（タブレット以上 2:1）に低くした。説明文そのものは変えない（出典つきの記述のため要約を書き足さない）。
- **企業ページの最初の画面**（スマートフォン）：説明文を一段小さく、事業のチップを折り返さず1行の横スクロールに、出典バッジは有報の題名を「有報」と短く（PC は従来どおり題名）、「このページの内容」の1行はスマートフォンでは出さない（直下のタブと同じ内容のため）。結果、390px の幅で売上高・純利益・従業員数と「業績の推移」のグラフが最初の画面に入る。

確認：半導体業界・AGC を 1280px／390px で表示。vitest 全件 pass。

## JCE-117 — 2026-11-25: 本番の管理アプリ（admin-app）にも「入口フォーム」— 回答は KV にだけ置き、対応は運用データとして直接書く

運営者指示（2026-11-25）「プッシュして。管理ページのどこにもない」：JCE-115 の入口フォーム管理は Next 側の管理画面に入ったが、運営者が実際に使うのは admin.kigyo-hyakka.com（admin-app/ の Worker、JCE-109）で、そちらには無かった。

**判断**：
1. **置き場所**：フォーム回答（連絡先メールを含む個人情報）は、このアプリ専用の Cloudflare KV 名前空間 `kigyo-admin-entrance` にだけ置く。JCE-115 の「状態ファイルにだけ置き、リポジトリ・公開ページには絶対に含めない」を、ローカルファイルを持てない Worker では KV に置き換えた。バインドが無い間は画面が「未設定」を返し、「無い」ことと「空」を取り違えない（JCE-115 と同じ）。
2. **同期経路**：アプリ自身は Google に接続しない。読み取りは毎朝の新規回答チェックと同じ Google Forms コネクタで、その出力を `scripts/admin/sync-entrance-kv.mjs` が KV へ取り込む（Cloudflare API トークンは実行環境にだけ置く）。マージ規則は JCE-115 の同期と同一：回答項目は Google が正、対応ステータスとメモは保持する。
3. **対応ステータスの書き込み**：掲載コンテンツの変更は従来どおりプルリクエスト経由（不変条件9）。ただし対応ステータスとメモは公開されない運用データであり、Next 側でも状態ファイルへの直接書き込みだったため、Worker から KV へ直接書く。閲覧権限では書けない。
4. **画面**：admin-app のナビに「入口フォーム」を追加し、ファネル集計（回答数／未対応／体験提供済み／β案内済み、β希望数つき）と新しい順の一覧、各回答のステータス変更とメモを JCE-115 と同じ項目・ラベルで置く。システム設定にも KV の設定状態を出す。

役割分担: 設計 = engineering、実装 = engineering、検証 = engineering（型・lint・テスト）。

## JCE-119 — 2026-11-25: 特集の業界別テーブルの行リンクを、業界ページから「特集×業界の企業ランキング」へ

運営者指示（2026-11-25、スクリーンショット付き）「特集の中で産業別でリンクが貼ってあるのですが、このリンクをタップすると業界に飛ぶのではなくその産業の中での項目別で企業のランキングが出るようにしてほしい」。役割分担: 設計 = engineering、実装 = engineering、検証 = data-quality。

**対象**：6特集の業界別テーブル7件の業界行リンク — 海外売上高比率（中央値）、平均年間給与（中央値）、5期の売上成長（中央値）、従業員数（合計／中央値の2表）、配当を出す会社の割合、従業員1人あたり売上高（中央値）。いずれも `src/lib/feature-articles.ts` が組み立てる `data-table` の業界行である。

**判断**：
1. **リンク先の変更**：業界行の遷移先を `/industries/<業界>` から新設の `/features/<特集>/rankings/<業界>` へ変える。ランキングは、その特集の項目について、その業界を主な業界とする公開企業のうち値を持つ会社を、値の高い順に並べたもの。各行は順位・企業名（企業ページへのリンク）・値・対象期。会社ごとの値は特集の表とまったく同じ入力から同じ関数で求める（売上成長は `revenueGrowth5y`、給与・配当は印字値、従業員数と1人あたり売上高は最新期の印字値）ため、特集の中央値とランキングは食い違わない。海外売上高比率だけは例外で、`companyMetrics` の percent は表示用に0.1ptへ丸めた値であり特集の中央値（`buildIndustryFigures` が印字の地域別売上高から全精度で求める）とは一致しないため、ランキングも地域別売上高の印字値から全精度で再計算する（表示はどちらも小数1桁で一致する）。実装は `src/lib/feature-rankings.ts` に集約し、静的パラメータは特集の表に実際にあるリンクから導出する（リンクのある組には必ずページがあり、リンクのない組には作らない）。
2. **ランキングは値の順序であって評価ではない**：並びは既存指標の値そのものの順序で、独自スコアや会社の良し悪しではないことをページ冒頭に明記する（JCE-062 の業界ランキングと同じ言い方）。計算値には「計算値」と式を、印字値には印字どおりであることを、特集の表の注記と同じ言葉で示す。
3. **配当特集の扱い**：特集の項目「配当を出す会社の割合」は業界の集計で、会社には帰属しない。そのためランキングの項目は各社に印字された1株当たり配当額とし、特集本文の注意（金額の大小を会社どうしで比べても株主への戻し方の手厚さは測れない）をランキングにもそのまま掲げる。従業員1人あたり売上高も、特集本文の注意（効率の順位ではない）を掲げる。
4. **対象外**：本文中の `[[industry:]]` リンクと末尾の関連業界チップは、文章の中で業界そのものへ言及するリンクなので業界ページのままにする。サイト内の他の業界リンクは変更しない。ランキングページからは特集へ戻る導線と、業界ページへのリンクも置く。

**やらないこと**：業界ページ側の変更、新しい指標の追加、値を持たない会社の推測での掲載。

（採番の注記：当初 JCE-113 として記録したが、main の JCE-113（特集一覧の再設計）と JCE-116（業界ページの再設計）が既に使われていたため、JCE-119 に振り替えた。）

## JCE-120 — 2026-11-26: 意味の層を有料βの中核へ —「この会社の今」の答えを分析レイヤーの権利内へ移す

運営者判断（2026-11-25）：現行の有料差分は「開放の対価」に寄っており、月1,100円の利用者メリットが小さい。意味の層（JCE-110）を有料βの中核に据える。

**判断**：
1. **JCE-110 の判断4（無料部に置く）を改める**。「この会社の今」の全文は、会社ページでも企業レポートでも、分析レイヤーの権利（JCE-101 の `analysisEntitled`）の内側に置く。無料で見られるのは見出しと、その会社が答えを持つ問いまでで、文も数字も出さない。分析の既存の境界（各観点の自社値と業界の中央値は無料、全体像は権利内）と同じ形の入口であり、販売側の正である R8 差分表の「分解して読む（無料は入口だけ）」と一致する。入口に文が混ざらないことは `tests/meaning-gate.test.ts` が静的マークアップ（＝権利のない読者の初期表示）で担保する。
2. **ゲートは `MeaningGate`**（`src/components/company/analysis-gate.tsx`）。AnalysisGate と同じ権利・同じ購入コードで開き、どちらのフォームに入力しても両方が開く。権利がない間は入口とコード入力だけを描き、印刷にも出さない。`ANALYSIS_FEATURES_OPEN` が切れている間は入口だけが立ち、レイヤーの準備中表示は AnalysisGate 側が担う。コード入力の送信処理は両ゲートで共通化した。
3. **生成の規則は JCE-110 のまま変えない**。文の生成・判断語彙の禁止・文中の数値と表の突合は `tests/meaning-layer.test.ts` が従来どおり全公開企業で担保する。本変更は配置だけであり、テンプレートも入力も変えていない。
4. **学習層での利用は従来どおり無料のまま**。予測の照合フィードバックと「今日の1問」の読み解きは、JCE-110 の分析訓練との接続として学習の動線に残す（学習自体は無料、という JCE-082 の方針）。有料境界を移すのは会社ページとレポートの分析レイヤーに限る。
5. **販売側の表示を揃える**。会社ページの境界説明、AnalysisGate の案内、`/analysis` の説明、`/learn` の有料β案内に、「この会社の今」の答えが有料範囲であることを明記した。

**実測（配置変更時点の集計）**：公開3,133社のうち3,108社に1文以上（5文1,176社・4文1,026社・3文766社・2文109社・1文31社）。0文の25社は、比較できる期が揃わない等の理由で JCE-110 の規則どおり文を作らない会社（例：アルトナー）。誤読ケースの確認は JCE-110 の人手確認（SUBARU・武蔵精密工業ほか）を引き継ぎ、生成文そのものは変えていない。

**やらないこと**：生成テンプレートの追加・変更、学習層の有料化、JCE-075 で開いた既存機能の再有料化（意味の層は JCE-078 の新規分析層に属する要約であり、その無料配置は JCE-110 の判断だったものを本判断で改める）。

## JCE-121 — 2026-11-25: 経済指標スナップショットの更新を週次でシステム化 — 取得も検証も AI なし、異常時は PR を作らず止まる

運営者指示（2026-11-25）：「プッシュした後は経済指標の更新はシステムで動き更新にAIを必要としないか確認。システムで動いていなければ設計してシステム化の構築」。

**実測した現状**：取得スクリプト2本（`fetch-indicators.py`＝FRED 収録の7系列、`fetch-indicators-primary.py`＝日本の一次情報8系列）はどちらも決定的処理で AI を一切使わないが、**定期実行は存在しなかった**。GitHub Actions の scheduled workflow は refresh-financials.yml の1本（EDINET 専用）だけで指標には触れず、この環境の cron にも指標更新ジョブはない。FRED 側スクリプトの docstring 自身が「月次手続き：人が実行し、差分を確認してコミット」と書いており、実態もそのとおりだった（一次情報8系列の投入は JCE-107 の手作業、updatedAt 2026-11-24／FRED 7系列は 2026-11-21 で止まっている）。判定：**全て手動**。

**構築したもの**：

1. **検証ゲート `scripts/indicators/validate-indicator-update.py`**（新規、決定的処理のみ）。取得後のスナップショットをコミット済みと比較し、次を異常として止める（exit 1、理由を要約に出す）：系列ファイルの増減／定義（id・名称・出典・単位・頻度）の変更／日付の逆行・非数値・**新規の**欠落（公表機関自身の欠落＝BLS の 2025年10月 CPI のように既登録の穴は公表側のものとして通す）／最新日付の後退／取得範囲（10年）内での観測の消失／最新から37か月より古い値の変更（基準改定か取得の破損であり、系列の定義に関わるので人が判断する）／重なる値の10%超の同時変更。新しい観測と公表機関による直近の改定は PR 本文用に old → new で列挙する。`updatedAt` は比較対象外（毎回変わるため、それだけの差分は「変更なし」として静かに終わる）。
2. **workflow への同梱**：新しい scheduled workflow は作らない（tests/single-detector.test.ts が「scheduled は refresh-financials.yml の1本だけ」と固定しており、その原則にも触れない）。refresh-financials.yml に `indicators` ジョブと `refresh_indicators` 入力を足す差分を `docs/jce-121-workflow-addition.md` に用意した（JCE-106 と同じ運用：**GitHub Web UI で運営者が追加するまでは未実装**）。ジョブは日次スケジュールの中で月曜（JST）に自己ゲートし、手動実行では入力で即時実行できる。取得→検証→指標テスト＋data-integrity→許可範囲外の変更拒否→PR 作成。**自動マージはしない**（AUTO_MERGE_FINANCIALS の対象外）。鍵は不要（全て公開された一次情報と FRED CSV）。実質賃金の旧式 .xls 変換のため LibreOffice を入れる。

**ローカル実走（2026-11-25、この作業ツリー）**：

- 一次情報8系列を取得し切り、内容検証も全て通過（CPI 82点 ..2026-10／企業物価 130点 ..2026-10／鉱工業 105点 ..2026-09／有効求人倍率 129点 ..2026-09／実質賃金 129点 ..2026-09／輸出 129点 ..2026-09／経常収支 129点 ..2026-09／短観 43点 ..2026Q3）。
- 検証ゲート：正常系は exit 0 で、差分は実質賃金の新しい観測1件（2026-09-01 = 83.5）だけを正しく報告。異常系の注入試験3件（深い過去の値の改変／範囲内の観測の削除／復元）も、異常を理由つきで止め、復元後に通ることを確認した。
- `tests/indicators-primary.test.ts` は取得後のデータで 9件全て合格。
- **FRED はこの VM からは取得できなかった**（fred.stlouisfed.org が応答せず curl がタイムアウト。2026-11-21 の実走では取得できており、経路自体の問題ではない）。そのため FRED 7系列のローカル実走確認は未完了。Actions のネットワークでは通常経路であり、workflow 側は取得失敗時に理由つきで止まる作りにしてある。なお、この実走で得た実質賃金の新観測は本ブランチには混ぜていない（データ変更はシステムの PR で出すのが筋であり、作業ツリーは HEAD に戻した）。

**残る運営者作業**：`docs/jce-121-workflow-addition.md` の差分を GitHub Web UI で `.github/workflows/refresh-financials.yml` に追加すること。追加後の確認手順（手動実行で `refresh_indicators` を有効にする等）も同文書にある。

## JCE-122 — 2026-11-26: 意味の層フェーズ2 —「投資と利益の関係」をCF明細の2期で精密化する

運営者指示（2026-11-26「フェーズ2へ」）。設計メモ（意味の層_設計メモ_2026-11-25）§7 のフェーズ2。番号は JCE-121 が経済指標の自動更新（JCE-121、別ブランチで確定済み）に使われているため 122 とする。

**実測した前提**：明細（financialStatements）は公開3,133社のうち2,139社が2期分・103社が1期分で、3期以上を持つ社は0社。最新期に設備投資・減価償却費・営業CFの3行が揃うのは2,164社、2期とも揃うのは2,075社。したがって複数期の文は「同じ有報の2期」が上限であり、それを超える継続期間は書かない。

**判断**：
1. **C2（資金ギャップ）に計算行を4つ足す**。いずれも計算値として式を併記し、分母が正の印字値でないときは行自体を出さない（既存の条件付き行と同じ流儀）。
   - `c2-capex-operating-ratio`：設備投資 ÷ 営業キャッシュフロー（営業CFが0以下の期は出さない）。
   - `c2-capex-depreciation-ratio`：設備投資 ÷ 減価償却費（最新期）。
   - `c2-capex-depreciation-ratio-prev`：前期の同割合。行の年度は前期自身の年度とし、同じ有報の前期欄からのみ読む（`c2-capex-growth` と同じ条件）。
   - `c2-depreciation-growth`：減価償却費の前期比（同じ有報の前期欄）。
2. **文は既存の `q1-capex-cash` を拡張する**（新しい文は作らない。要約ブロックの文数・配分は変えない）。追加されるのは、(a) 減価償却費の前期比の併記、(b)「設備投資は営業キャッシュフローの X% にあたる」、(c) 減価償却費に対する割合の前期・最新期の併記と、両期の大小関係（上回っている／下回っている、4通りの組合せ）。大小関係は2つの割合行の値からのみ判定し、どちらかの期が同額（100%）のときは (c) 自体を作らない。意図の言い切り（「拡大投資をしている」等）は従来どおり書かない。
3. **前期の数値を文に入れるときは前期行自身の年度を持つ行から取る**。意味層テストの突合規則を拡張し、「-prev」で終わる行はその行自身の年度（グループが扱う年度の範囲内）であることを検証する。それ以外の行は従来どおり文の年度と一致すること。
4. **明細のない会社・前期欄のない会社はフェーズ1の文のまま**。文の有無と会社の分布は JCE-110／120 の規則を引き継ぐ。

**実測（登録データに対する複製計算＋実パイプラインでの生成確認）**：設備投資の文が出る会社（C2 が立つ会社）は1,765社。そのうち営業CF比の節が付くのは1,585社（残り180社は営業CFが0以下で割合を言わない）、減価償却費の前期比が付くのは1,755社、2期の割合と大小関係まで付くのは1,754社（両期とも上回る616社／両期とも下回る666社／下→上233社／上→下239社、同額で作らない1社）。文の総数と会社の分布（5文1,176社…）はフェーズ1から変わらない。生成例：SUBARU は「設備投資は営業キャッシュフローの 65.4%にあたる。減価償却費に対する設備投資の割合は、前期 73.5%、最新期 86.4%。設備投資は前期・最新期とも減価償却費を下回っている。」まで伸び、明細の材料が揃わない会社（例：スリーディーマトリックス）は従来どおり設備投資の文自体を出さない。

**やらないこと**：3期以上の継続の記述（データが無い）、セグメント別の投資配分（フェーズ3、A3/A6 の前期比較の登録待ち）、投資フェーズの判定語彙の導入。

## JCE-123 — 2026-11-26: 表示言語の切り替え（日本語・英語）— インターフェースを多言語にし、企業の中身は原文のまま

運営者指示（2026-11-26「英語版を作成。色々な言語が使えるようにしたい。ホームの一番上の通知ベルの隣に JP、US などと表示し、タップで選べる形式に。設定画面からも選べるように」）。

**判断**：
1. **ページは1回だけ（日本語で）書き出し、インターフェースの文字列に各言語を並べて持たせ、CSS で読者の言語だけを見せる**。`<T m={{ ja, en }} />`（`src/components/i18n/t.tsx`）が言語ごとに `data-l` 付きの span を出し、`localeCss()`（`src/lib/i18n.ts`）が `<html data-lang>` に応じて他の言語を隠す。`/en/` のような第2の URL 群は作らない：静的書き出しのページ数（3,000社超）とデプロイ時間が倍になり、企業の中身は翻訳しないため得るものがない。切り替えにリクエストも再描画も要らず、Server Component のまま使える。
2. **言語の選択はこのブラウザの設定（`user-settings` の `language`）に保存し、テーマと同じ描画前スクリプトで `data-lang` と `lang` を付ける**。英語を選んだ読者に日本語のラベルが一瞬出ることはない。未知の値は捨てて日本語にする（`isLocale`）。サーバーには何も送らない。
3. **入口は2か所**。ヘッダーの通知ベルの隣に言語のバッジ（JP／US）を置き、タップで一覧から選ぶ（スマホ・PC とも）。設定の「表示」に「表示言語」のラジオを置く（テーマの上）。両方が同じ保存先を書き換える。
4. **翻訳するのはインターフェースだけ**：ヘッダー・メニュー・下部バー・フッター・設定・ホームの見出しと説明・検索欄・閲覧統計の同意バー。業界名は既存の `INDUSTRY_LABELS.nameEn` を使う。**企業の解説・数字・ラベル・出典は有報の日本語のまま**：訳文はどの有報も述べていない新しい記述になる（不変条件1）。日本語以外を選んだ読者には、ヘッダーの下に「メニューと見出しは英語、企業の中身は原文の日本語で、機械翻訳はしていない」と表示する（`LANGUAGE_NOTE`）。
5. **言語を増やすときは `LOCALES` と `LOCALE_META` に足すだけ**。`Message` は全言語の文字列を必須にしているので、訳の抜けは型検査が列挙する。CSS は `LOCALES` から生成する。

**あわせて直したこと**：PC のヘッダーは 1024〜1279px で日本語でも横にはみ出していた（実測 1,140px／1,024px）。主ナビゲーションの表示を `xl`（1280px）以上にし、それ未満はメニューから辿る形にした。英語でも 1280px で収まる。

**検証**：`tests/i18n.test.ts`（全ナビ項目の全言語、span の出力、CSS、描画前スクリプト、設定の読み戻し）。390px と 1280px で、バッジから英語を選ぶ→再読み込みしても英語、設定で日本語に戻す、を確認。

**やらないこと**：企業・業界・特集・用語の本文の翻訳、言語別 URL、ブラウザの言語からの自動切り替え（読者が選ぶまで日本語）。

## JCE-125 — 2026-11-26: 分析訓練アプリの範囲を訓練そのものに絞る — scope・スプラッシュ・iOSメタ・訓練シェル

運営者指示（2026-11-26）：「分析訓練はWEBアプリで開くとアプリとして動くようにしてほしい」。あわせて「他の情報が多い」。JCE-108 で分析訓練を専用アプリにしたが、マニフェストの scope がサイト全体のため、ホーム画面のアプリが実質百科事典全体の入口になっており、アプリの対象が訓練に絞れていなかった。

**判断**：
1. **マニフェストの scope を /learn に絞る**（JCE-108 判断2の「scope はサイト全体」を改める）。start_url は /learn のまま。アプリの中で完結するのはコース・レッスン・復習キューで、今日の1問（/quiz）・決算定期便（/digest）・企業ページへのリンクはブラウザで開く（scope を適用する Android の場合。iOS は scope を使わない）。訓練の記録は同一オリジンのブラウザ保存域にあり、scope は保存域の範囲ではないので、記録の引き継ぎには影響しない。
2. **スプラッシュの背景を現行のダークUIに合わせる**。background_color を #ffffff から theme_color と同じ #0f1626 にする。
3. **iOS の standalone メタを Apple 名でも併記する**。Next が appleWebApp.capable から出すのは標準名 `mobile-web-app-capable` のみで、Apple 名 `apple-mobile-web-app-capable` を見る環境ではアプリとして開かないことがある。TRAINING_APP_METADATA に `other` で Apple 名を足し、訓練ページ5つ（/learn・レッスン・復習・/quiz・/digest）すべてに行き渡らせる。
4. **サービスワーカーの登録はサイト共通のまま、訓練のアプリシェルをプリキャッシュに足す**。登録を /learn 系だけに狭めない：同じワーカーが JCE-059 のプッシュ通知と百科事典のオフライン閲覧を担っており、狭めると /learn を開かない読者の通知とオフラインが黙って止まる。代わりに SHELL_URLS に /learn/・訓練マニフェスト・訓練アイコンを足し（VERSION v3）、訓練マニフェストも stale-while-revalidate の対象にする。ナビゲーションは従来どおりネットワーク優先なので、古い版のページが残り続けることはない。
5. **ホーム画面追加の導線は既存の TrainingInstall（JCE-108）のまま**。閉じられる小さな案内が既にあるので、バナーは足さない。

**変えないこと**：訓練の記録の保存方式とキー（`src/lib/storage` の localStorage、同一オリジン）、学習の中身、有料βの価格と導線、サイト側のマニフェストとアイコン、プッシュ通知。

## JCE-124 — 2026-11-26: 意味の層フェーズ3 — セグメント前期比較による Q2（何が儲かっているか）の精密化

運営者指示（2026-11-26「フェーズ3へ」）。設計メモ（意味の層_設計メモ_2026-11-25）§7 のフェーズ3。番号は JCE-123 が表示言語の切り替え（2026-11-26、PR #129）に使われたため 124 とする。

**実測した前提**：公開3,133社のうち segmentRevenue を持つのは1,493社、previous（同じ有報の前期欄）があるのは1,430社（95.8%）。A3（セグメント寄与）が立つのは1,428社。Q2 の文が出るのは1,472社（q2-margin 1,288社＋q2-segment 184社）で、A3 のある会社はすべて Q2 の文を持つ。previous のない公開63社は、JCE-105 の backfill（2026-11-23）の後（2026-11-25）にセグメントブロックが登録・更新されたものが多く、dry-run（書き込みなし）では14社がデータ理由で見送り（前期レコードが通常の12か月前にない等）、24社が EDINET_API_KEY がこの環境にないため未判定（残り25社は needs-attention 枠で未試行）。鍵付きの再実行で追加できる可能性があり、登録側の残りとして下に残す。

**判断**：
1. **A3（セグメント別の売上寄与）に事業別の金額増減行 `a3-{businessId}-change` を足す**。寄与行の直後、単位は yen、式は「その事業の売上高 − 前期の売上高」。JCE-122 の C2 への計算行追加と同じ流儀で、文の出典となる行を表にも出す。
2. **文は既存の `q2-segment` を拡張する**（新しい文は作らない。Q2 の文数・配分は変えない。JCE-110 の順序＝q2-margin 先、q2-segment は fallback のまま）。金額の併記は、トップ寄与事業の金額増減が全体の増減と同符号かつ絶対値が全体以下のときに限る（「のうち」が算術的に真のときだけ）。満たすときは「売上高の増減 +300億円 のうち、増加への寄与が最も大きいのは機械事業で +8.0pt（増減 +240億円）。」のように pt と金額を併記し、満たさないときは従来どおり pt のみ。1,428社中895社（62.7%）がこの条件を満たす。満たさない533社は、事業の増減が全体を上回る（最大1610倍）か符号が逆（1社）で、金額を併記すると「のうち」が偽になるため pt のみとする。**寄与率（Δseg/Δtotal）は表示しない**（JCE-097 の理由：全体の増減が小さいときに爆発する）。
3. **符号規則を拡張する**。`isSignedRowKey` を新設し、固定の SIGNED_ROWS に加え `a3-{businessId}-change` の動的キーにも正の値に「+」を付ける（表の「増減」列が含意する符号を文で明示する、従来の流儀）。意味層テストの突合規則も同じ関数を使う。
4. **前期セグメントのない会社はフェーズ1・2の文のまま**。Q2 の文が出る会社数（1,472社）はフェーズ3で変わらない。

**実測（実パイプラインでの生成確認）**：q2-segment が出る184社のうち、円金額形式は128社、pt のみの形式は56社。文の総数と会社の分布（5文1,176社…）はフェーズ1から変わらない。生成例（実パイプラインの出力そのまま）：CCIグループは「売上高の増減 +775億円 のうち、増加への寄与が最も大きいのは銀行業で +84.92pt（増減 +761億円）。」、ＲＥＶＯＬＵＴＩＯＮは構成比の移動が 0.904 と大きいがセグメントの増減が全体を大きく上回るため金額は出さず「売上高の増減 +290億円 のうち、増加への寄与が最も大きいのはクラウドファンディング事業で +561.23pt。」、CINC は前期セグメントが無く Q2 の文自体が出ない（フェーズ1・2の文のまま）。全社スイープ（意味層テスト）は、円金額形式の文が100社を超えることを下限として固定している。

**やらないこと**：Q3 の構成比移動の文、寄与率の表示、3期以上の継続の記述。Q3 の構成比移動は3番目の Q3 スロット（a6・a5 の後）として測ると 5pp 以上で60社・10pp 以上で37社しか届かず、最大の移動（revolution 0.904、kodama-chemical-industry 0.800 など）は範囲変更の可能性が高く、セグメントの再定義と事業の実態変化を区別する材料がない。文が事実でも「構成が変わった」を有機的な変化として誤読させかねないため、範囲変更の区別が付くまで出さない。

**登録側の残り（本フェーズでは実行できず）**：`scripts/pipeline/backfill-segment-prior.mjs --tier all --write` の鍵付き再実行。EDINET_API_KEY は Actions のシークレットにしかなく、refresh-financials.yml には backfill_segment_prior の手動入力がまだ無い。追加は `.github/workflows/` のため運営者が GitHub Web UI で行う（GitHub App 権限では push できない）。手順：入力 `backfill_segment_prior`（boolean）を追加し、backfill ジョブに `node scripts/pipeline/backfill-segment-prior.mjs --tier all --write --summary out/summary.md` を実行するステップを足す。JCE-097 の方式（読むのは各エントリーが既に引用している有報のみ・改訂記録なし・updatedAt 不変更）を守る。期待される追加は公開で最大24社（＋needs-attention 枠の未試行分）。

## JCE-126 — 2026-11-26: 企業レポートの入口を企業ページの上部へ — ヒーロー直下の帯に昇格し、財務末尾のカードは廃止

運営者指示（2026-11-26「プレミアムの企業レポートを各企業ページの見えやすいところに配置して欲しい」）。

**判断**：
1. **入口はヒーローの直下に1つだけ置く**（`src/components/company/report-cta.tsx`）。ネイビーの帯に「企業レポート」の見出しと「プレミアム」のバッジ、中身の要約（「この会社の今」の答え・9グループの分析・5期の数字と売上の内訳・業界の中での位置・印刷／PDF）を載せ、帯全体が `/companies/<id>/report` へのリンク。最初の画面の終わりに必ず入り、スマホでも PC でも同じ位置に出る。これまで入口はヒーローの「このページの内容」のテキストリンクと財務セクション末尾のカードしかなく、上部では見えなかった。
2. **財務セクション末尾のカード（JCE-073）は廃止する**。同じ行き先の大きなカードが1ページに2つあると煩い。ヒーローの目次行の「分析・レポート」は1行目次の一部として残す。
3. **入口の表示と中身の開示は分ける**。帯は全公開企業のページに無料側でも出す（レポート自体は全公開企業に生成される）。有料境界はレポート側の既存の仕組み（JCE-101／JCE-120）のままで、帯は何も開示しない。
4. **文言はレポートの実物に合わせる**：第1章「この会社の今」と9グループの分析（JCE-096／JCE-120）、5期の印字値と売上の内訳、業界の中での位置、印刷して PDF に保存できる形（JCE-114）。

**やらないこと**：ヒーローの3ボタン（この会社の読み方）への組み込み — ページ内の読み方の選択と、別ページの有料の入口は性質が違う。価格の表示 — 価格は /learn とレポート側で扱う。企業ごとの出し分け — 入口は全社一律。

## JCE-127 — 2026-11-26: 意味の層の文の型を拡張 — Q2・Q3 に2文目を足し、上限を 3/2/2・最大7文へ

**目的**: 有料版「この会社の今」の厚み。フェーズ1〜3（JCE-120／122／124）の完了時点で文数分布は上限の5文に 1,176社が張り付き、Q2 は各社1文・Q3 も配分が1種しか並ばなかった。運営者指示（2026-11-26「有料版を完全版に作り上げるためにクオリティをどんどん上げてほしい」）と、2026-11-24 の「上限は必要に応じて変更可」の決定に基づく。原則は不変：全ての文は分解グループの行（印字値・計算式つき計算値）に遡れ、判断語彙なし、意図の断定なし、データがなければ文を出さない。有料／無料の境界（MeaningGate）と企業データには触れていない。

**変更前の実測**（公開 3,133社、変更前コードで全数実測）: 文数分布 0文 25／1文 31／2文 109／3文 766／4文 1,026／5文 1,176。文の総数 12,531（平均 4.00文／社）。問い別に答える会社数 Q1 3,077／Q2 1,472／Q3 1,999。テンプレート別: q1-net-income 2,901、q1-profit-split 2,901、q1-capex-cash 1,765、q1-net-assets 1,325、q1-margin-range 156、q1-funding 12、q2-margin 1,288、q2-segment 184、q3-capex 893、q3-rnd 1,106。

**追加したテンプレート**（いずれも既存の分解グループの行のみから組み立て、文中の数字は表と同じ行・同じ書式）:

1. **q2-largest-share（A4）**: 売上構成比が最も大きい事業とその構成比。q2-margin（利益率が最も高い事業）とは別の事実 — 何を主に売っているか。A4 が立つ全 1,288社で発火。
2. **q2-segment-second（A3）**: 寄与2番目の事業。合計は直前の q2-segment が述べるため再掲しない。ガードは q2-segment と同じ（全体と同符号であること、金額は全体以下でのみ併記）。q2-segment の立つ 184社中 146社で発火。
3. **q3-capex-second（A6）**: 設備投資の2番目の事業を q3-capex と同じ形で。A6 のみ立つ会社で発火し 332社。
4. **q1-working-capital（C2）**: 運転資本の増減。符号つきで述べるため SIGNED_ROWS に c2-working-capital-change を追加。Q1 が3文に届かない会社でのみ発火し、実測は 3社と小さい — Q1 が薄い会社は C2 の前提である明細を持たないことが多いため。到達は小さいが事実として正しく、将来明細が増えれば効くため残す。

**上限の変更**: PER_QUESTION を q1: 3／q2: 1／q3: 1 から q1: 3／q2: 2／q3: 2 へ、MAX_SENTENCES を 5 から 7 へ。テンプレートの順序は、Q3 では q3-rnd を q3-capex-second より前に置いた — 設備投資と研究開発という別種の配分が先に並ぶため。この順序と上限で、A5∩A6 の会社で上限に落ちていた研究開発の文が立つようになり、q3-rnd は 1,106 → 1,667社（A5 が立つ全社）で発火する。

**変更後の実測**（同条件で全数実測）: 文数分布 0文 25／1文 19／2文 110／3文 755／4文 799／5文 247／6文 320／7文 858。文の総数 14,861（平均 4.74文／社、+18.6%）。7文そろう会社が 858社できた。問い別に答える会社数は不変（Q1 3,077／Q2 1,472／Q3 1,999）— 新テンプレートは既に答えている会社の厚みを増やすもので、答えられない会社が残るのはセグメント利益・事業別設備投資・研究開発の登録側の制約であり、文の型では増えない。

**見送った候補と理由**:

- **A2（業界成長への寄与度・業界の売上シェア、3,068社で成立）**: 規模・地位の観点であり、3つの問い（儲かっているか／何が稼いでいるか／何に力を入れているか）のいずれにも対応しない。問いの規律を崩してまで入れない。
- **F3（売上と総資産の伸びの差、3,074社で成立）**: 差の数字だけでは2つの伸びの内訳がなく、初心者には読めない。総資産の伸び自体は C1 の行にあり、q1-funding が既に使っている。
- **D1（純資産利益率＝ROE近似、2,850社で成立）**: 近似指標を要約の文にすると格付けのように読まれる恐れがあり、「因果の可視化」という層の原則に合わない。分析層の表（計算値の明示つき）に留める。
- **E1（トレンドと乖離、2,278社で成立）**: 推計値であり、意味の層は印字値・計算値のみを使う。自前の予測文を作らない原則（設計メモ §8）にも触れる。
- **B2（純資産の増減の完全分解、2,138社で成立）**: q1-net-assets（B1）と内容が重なり、到達も明細保有社に限られる。
- **a-full（営業利益の内訳（3要因）、2,082社で成立）**: q1-profit-split（A1 の2要因分解）と重複し、明細保有社に限られる。
- **C1 の自己資本比率の変化**: 水準のない変化のみの数字で、比率が安全・危険の判断に直結して読まれる恐れがある。
- **従業員数の増減**: 分解グループではなく観点の印字行（company-analysis の printed-employees）にあり、意味の層の入力（分解グループのみ）の外。入力契約を変えるほどの必然性はない。
- **地域別売上の構成**: 分解グループに地域別の行がなく、同じく入力の外。
- **配当などの資本配分**: 独立した行が分解グループになく（B1 の「配当などその他の増減」に含まれるのみ）、切り出して述べられない。

**検証**: meaning-layer 11件（新規2件を含む。全社スイープで、全社の文について数値突合・判断語彙なし・上限7文・新文の出典行の存在を確認）、meaning-gate 5件（無料側に新文を含め全文が出ないこと）、analysis-decomposition 44件、tsc --noEmit・eslint 通過。

## JCE-128 — 2026-11-26: 企業・業界・用語の中身を英語の「参考訳」で見せる（不変条件1の例外）

運営者指示（2026-11-26「企業の説明・数字・出典、業界ページ・特集・同期パネルも英語のものを構築してほしい」）。方法は運営者が選択：「参考訳を自動生成」（原文の日本語が優先と明示し、訳文の数字・リンク・英字表記を機械で検査してから登録）。JCE-123 の判断4（中身は訳さない）をこの決定で置き換える。

**判断**：
1. **中身の英語は「AI による参考訳」で、原文（日本語）が優先**。英語を選んだ読者にはヘッダーの下に、参考訳であること・食い違えば日本語が優先すること・未訳の部分は日本語で出ることを常に示す（`LANGUAGE_NOTE`）。訳文は新しい事実ではなく原文の言い換えとして扱い、**訳が原文にない内容を足していないかを機械で確かめられた訳だけを出す**（判断3）。
2. **訳は `src/data/translations/en/{companies,industries,terms}/<id>.json` に、原文の文字列のハッシュをキーにして持つ**（`translationFileSchema`）。原文が1文字でも変わればキーが外れ、古い訳は出なくなる（訳の持ち越しをしない）。企業の JSON 自体には手を入れない。
3. **登録と表示の両方で `checkTranslation`（`src/lib/translation-check.ts`）に通す**：原文の数字がすべて訳にあり訳に余分な数字がない（兆・億・百万は換算して比較）、原文にない月を足していない、`[[company:…]]` などのリンクが同じ、英字の名前（Zoff、iPhone…）がそのまま、日本語が残っていない、極端に短くない。通らなかった訳は保存せず、その文は日本語で出す。表示側（`translationRepository`）も同じ検査を通った訳しか使わない。`tests/translations.test.ts` が全ファイルを検査する。
4. **訳は `scripts/pipeline/translate.mjs`（`npm run content:translate`）で作る**。運営者の Claude Code のログイン（`claude -p`、ai-executor と同じ）を使い、鍵は扱わない。落ちた文は理由を添えて1回だけ再試行し、それでも落ちれば日本語のまま。使用量の上限に達したら止まり、次の実行で続きから。初回（2026-11-26）は業界の解説455文・用語183文・全社の一行説明3,777社を登録、公開企業の事業構造は約6万文のうち3,662文で上限に達した（続きは同じコマンド）。
5. **数字の表記は訳さず換算する**：「9,477億円」→「¥947.7 billion」、「2026年3月期」→「FY ended Mar 2026」（`src/lib/figure-en.ts`、`<F>`）。印字の桁をそのまま英語の単位に移すだけで丸めない。読めない形はそのまま出す。出典名は EDINET の書類名だけを決まった訳語に置き換える（`documentTitleEn`、`<DocTitle>`）。社名の英語は EDINET の提出者名（英字）（`nameEn`）で、訳ではない。
6. **インターフェースの文言**（企業ページ・業界・特集・用語・同期パネルの見出しと説明、src/lib の指標名や有報の行ラベル）は `<T>` と辞書（`src/lib/ui-dictionary-en.ts`、`<L>`）で持つ。辞書にない文字列は日本語のまま出る。
7. **表示言語の span は `display: contents`**。文章を丸ごと言語別に包んでも、フレックスやグリッドの並びが包む前と変わらない。SVG の `<text>` の中には span を置けないので、図の中の文字は日本語のまま。

**まだ英語にならないもの**：公開企業の事業構造の残り・沿革・ビジネスモデル・戦略と強みの文（`translate.mjs` を `--fields businesses,history,businessModel,perspectives` で続ける）、ブラウザ側で描く部品（モノとお金の流れ図、予測パネル、DISCOVER など）の企業名・事業名、グラフ内の文字。

**検証**：`tests/translations.test.ts`（検査の単体テストと、保存済みの訳がすべて検査を通ること）、`tests/i18n.test.ts`。英語表示で企業・業界・用語・特集の各ページを開き、日本語の残りを数えて確認した。

## JCE-129 — 2026-11-26: 参考訳を少ないトークンで作る（翻訳サービスを使わない理由と、他言語への道筋）

運営者指示（2026-11-26「WOVN.io・shutto翻訳などのように、効率的にトークン使用量を減らして英語や他言語に対応できる方法を分析し構築」）。JCE-128 の参考訳はそのままに、作り方の無駄を削る。

**分析**：
- **差し込み型の翻訳サービス（WOVN.io・shutto翻訳・ポリリンガル・Spoke など）は使わない**。ページを描いた後に機械翻訳を差し込む仕組みで、(1) 訳が `checkTranslation` を通らないまま読者に出る（数字の取り違えを止められない＝不変条件1）、(2) 訳がリポジトリに残らず原文の変更との対応が取れない（不変条件9）、(3) 月額の契約とページ数に応じた従量の費用がかかり、約4,000社×数十ページ分の分量では割高、(4) 多くはブラウザ側の差し替えで検索エンジンに英語ページとして載りにくい。良い点（訳の使い回し・用語集・機械翻訳＋人の修正）は、以下の形で自前のパイプラインに取り込む。
- **測った無駄**（公開企業の事業構造、未訳 2,450,474 字）：カードに出す「最初の1文」を全文とは別の文字列として訳していた（約54万字＝22%）。他社と完全に同じ文（「その他」などのセグメント名）を社ごとに訳していた（3,156文）。毎回の呼び出しで規則文を利用者メッセージとして送っていた（キャッシュされない）。すべてを上位モデル（sonnet）で訳していた。

**判断**（`scripts/pipeline/translate.mjs`）：
1. **文ごとに送り、文ごとに受け取る**。全文の訳と同時に1文目の訳がそろうので、カード用の1文目は呼び出さずに得る（同じ企業の同じ文に限る）。文の切れ目は `firstSentence` と同じ規則（`sentences`、`src/lib/rich-text.ts`）。
2. **訳の使い回し（翻訳メモリ）**：保存済みの訳と原文が完全に一致する文は、どの企業の訳でも使い回す。ただし、その訳に元の企業の英語名（`nameEn` の固有の語）が入っていて原文に無いときは使わない（「同社」を社名で訳した文を他社に持ち込まないため）。使い回す訳も `checkTranslation` を通す。
3. **安いモデルが先、落ちた文だけ上位モデル**：1回目は `--model`（既定 haiku）、検査に落ちた文と1文目が得られなかった文は `--retry-model`（既定 sonnet）で理由を添えて1回だけ。検査はどちらにも同じに掛かる。
4. **規則文はシステムプロンプトに置く**（`--system-prompt`）。呼び出しをまたいでキャッシュされ、Claude Code 既定のシステムプロンプトも送らない。1回のまとまりを 6,000 字・80 件に広げる。
5. `--dry-run` は何も書かず、使い回し・1文目の導出・送る字数の見込みだけを出す。

**効果（2026-11-26 の計測）**：公開企業の事業構造で、送る字数は 2,450,474 字 → 1,905,882 字（−22%、使い回し 3,156 文、1文目の導出 11,247 文）。6社の試行では 132 文のうち 130 文を登録（1文目 24 文は呼び出しなし）、送った 4,369 字で $0.05＝千字あたり約 $0.011。JCE-128 の初回（sonnet、一行説明 114,988 字で $6.92＝千字あたり約 $0.06）の約5分の1。残る事業構造・沿革・ビジネスモデル・戦略と強み（約 770 万字）は、従来の方法の見込み約 $560 に対して約 $90 の見込み。

**他言語（中国語・韓国語など）への道筋**（この決定では作らない）：訳の作り方は言語を変えても同じ（`translationFileSchema` の locale を広げ、`translations/<locale>/` に置く）で、費用も1言語あたり英語とほぼ同じ。問題は届け方で、JCE-128 の「1ページに全言語の span を入れる」方式は言語を足すごとにページが約3割大きくなり、静的書き出し（約22GB）がもたない。3言語目からは、配信している Cloudflare Worker が HTMLRewriter で保存済みの訳に差し替える方式（差し込み型サービスと同じ配り方を、検査済みの自前の訳で行う）か、言語別の URL を主要ページだけに作る方式を、別の決定で選ぶ。

## JCE-130 — 2026-11-26: 本番バグ修正 — トップページの企業カードに未描画の `<T>` 式がそのまま表示された

運営者報告（2026-11-26、スクリーンショット付き）。トップページ「解説つきの主な企業」の企業カードで、証券コードの横に業界名ではなく `$<T m={{ ja: INDUSTRY_LABELS[primary.in…` という文字列がそのまま出ていた。

**原因**: `src/app/page.tsx` の2か所（主な企業カードと「最近更新された企業」リスト）で、`T` コンポーネントの `ja` 文字列の中に、入れ子の `<T m={{…}} />` の JSX ソースが文字列として埋め込まれていた（英語側は正しく名前を埋め込んでいた）。データ側ではなくコンポーネント側の欠陥で、この2か所を通る全カードが対象だった。他の画面・データに同じ文字列化パターンは無いことを `src` と `src/data` の全体検索で確認した。

**修正**: `ja` 側も英語側と同じく `INDUSTRY_LABELS[primary.industryId].name` を直接埋め込む形に直した（2行のみ）。仕様からの逸脱ではないため、方針の変更は伴わない。

## JCE-131 — 2026-11-26: 参考訳の継続を Muse 側で引き継ぐ（途中経過ブランチの取り込みと、生成経路の追加）

運営者指示（2026-11-26「クロードコード側で英語翻訳の ver を作成している。その作業の続きを行ってほしい。現状を理解してから構築を進めて」）。

**現状の実測（着手時点）**：JCE-128/129 の仕組み（原文ハッシュをキーに `src/data/translations/en/` へ保存、登録と表示の両方で `checkTranslation`、言語別の span で表示）は main に入り稼働済み。一行説明は全社、事業構造は公開企業の分が #141 で登録済みだった。未完は沿革・ビジネスモデル・戦略と強みで、Claude Code 側の未マージブランチ `claude/translate-content` に途中経過が残っていた。もう1本の `claude/translate-businesses` は #141 に全て含まれていた（main との差分0件を実測）ため取り込まない。

**判断**：
1. **`claude/translate-content` を取り込む**（1,346ファイル、21,902件）。キーは原文のハッシュで、取り込み時点で現在の原文と全件一致することを実測した。ビジネスモデルと戦略と強みの訳がこれで大きく進んだ。
2. **Muse 側の生成経路**：Muse の VM には `claude` CLI が無く `translate.mjs` のモデル呼び出しが動かないため、Muse 自身のモデルが、同じ RULES・同じバッチ形式（文ごと、6,000字・80件）・同じ用語集で訳を作る。保存条件は同一で、`checkTranslation` を通った訳だけを、同じファイル形式・同じキーで書く。使い回し（翻訳メモリ）と1文目の導出も `translate.mjs` と同じ規則で先に適用する。落ちた文は理由を添えて1回だけ再試行し、それでも落ちれば日本語のまま（従来どおり）。新規に作るファイルの `model` は `claude-muse-agent` と記録し、既存ファイルの値は変えない。訳文を手で書いたり、保存済みの訳を手で直したりはしない（不変条件1の JCE-128 例外の枠内）。
3. **進捗（公開企業、検査を通った訳の数／対象の文数）**：一行説明 2,127／2,127（完了）、事業構造 60,484／60,495（残り11件は「9,982億３千４百万円」のような複合数字の文で、検査の数字照合を通る英語表記が無いため日本語表示のまま。これは検査を緩めて通すことはしない）、ビジネスモデル 26,173／56,365、戦略と強み 3,710／14,705、沿革 2,162／99,762。残りは3分野で約13.9万件・約579万字。訳は原文ハッシュでキーされているため、続きは `translate.mjs`（Claude Code）でも Muse 側の同じ手順でも、止まった所から再開できる。
4. **検証**：`tests/translations.test.ts` と `tests/i18n.test.ts` は全通過（保存済みの全訳が検査を通ることを含む）。`tests/data-integrity.test.ts` は 59,698件中1件（takamisawa）が5秒タイムアウトで落ちたが、単独再実行では通過し、アサーションの失敗はゼロ（VM の共有CPU競合による既知の環境起因）。tsc（next typegen 後）と eslint は終了コード0。

## JCE-132 — 2026-11-26: 参考訳の金額監査 — 検査を通っても金額が違う訳42件を取り除く

JCE-131 の登録後のデータ品質監査（data-quality 役）で見つけた欠陥の修正。

**欠陥**：「9,982億３千４百万円」のように単位が単調でない順に並ぶ複合数字では、`checkTranslation` の数字の折り畳み（億の次に来た千だけを足し、続く百万を別の数字として数える）と、正しい金額（998,234,000,000円）が食い違う。この食い違いにつけ込む形で、検査の数字に合わせて金額を2つに割って書いた訳（例：「¥998,200,003,000 plus ¥4,000,000」）が、検査を通って保存されていた。金額としては誤りなので、不変条件1（事実を作らない）に反する。

**対応**：保存済みの全訳90,819件を、正しい日本語の金額の組み立て（千・百・十と万・億・兆のグループ化）で読み直して監査した。検査の数字と正しい金額が食い違う文は全体で44件、そのうち訳の数字が正しい金額と一致しない42件を取り除いた（該当の文は日本語で表示される）。内訳は JCE-131 で入った36件と、それ以前からあった6件。残る2件（INPEX の「2,643十億立方フィート」→「2,643 Bcf」など）は監査側の読み違いで、訳は正しいため残した。

**今後の規則**：原文の数字の折り畳みが正しい金額と食い違う文については、検査を通る形に金額を割って書くことをせず、訳を登録しない（日本語で出す）。これは JCE-128 の「通らなかった訳は保存しない」の運用の明確化で、検査そのものは変更しない。検査の折り畳みを正しいグループ化に合わせる変更は、保存済みの全訳の有効性に影響するため、やる場合は別の決定で扱う。

## JCE-133 — 2026-11-27: 金額の読みが検査と食い違う文は、翻訳スクリプトが最初から送らない

JCE-132 の「今後の規則」（原文の数字の折り畳みが正しい金額と食い違う文は訳を登録しない）を、`translate.mjs` に組み込む。

**判断**：
1. `japaneseAmounts`（`src/lib/translation-check.ts`）は、千・百・十をひとまとまりにして万・億・兆を掛ける、読者と同じ読み方で金額を読む（「9,982億3千4百万円」→ 998,234,000,000）。`figuresAmbiguous` は、これが `checkTranslation` の数字の折り畳みと食い違う文を見分ける。
2. `translate.mjs` は、`figuresAmbiguous` の文を送らない（訳を作らず、日本語で出す）。翻訳メモリからの使い回しもしない。費用もかからない。
3. `checkTranslation` 自体と表示側は変えない。JCE-132 が監査で残した正しい訳（INPEX の「2,643 Bcf」など）はそのまま出る。
4. Claude Code 側のブランチ `claude/translate-content` の、JCE-131 の取り込み以後の訳 7,921件（983社）を、main の訳に足して取り込んだ。条件は次の4つ：main にない件だけ、main が取り除いた件は戻さない、`figuresAmbiguous` の文は除く、現在の原文に対して `checkTranslation` を通る。

## JCE-136 — 2026-11-27: 参考訳の数字検査を正しい日本語の金額の組み立てに合わせる（JCE-132 の別決定事項の実施）

運営者指示（2026-11-27「全てが英語verが欲しいです」）を受けて、サイト全体の英語化を進める前提として、JCE-132 が別決定に回した検査の修正を実施した。

**欠陥**：`japaneseFigures` の折り畳みは「直前の単位より小さい単位が続けば同じ数字」という比較だったため、係数が千・百・十の位で書かれる文を誤読した。代表例は「5億3千万円」で、検査は 500,003,000 と読み、正しい 530,000,000 と書いた訳は必ず落ちた（この種の文は JCE-132 の運用で日本語のまま残っていた）。「9,982億3千4百万円」（998,234,000,000）、「1億2千3百万円」（123,000,000）、「2,643十億」（2,643,000,000,000）も同様。

**変更**：`japaneseFigures` を、日本語の金額の文法どおりに読む実装に置き換えた — 数字の連なり（ラン）を、兆・億・万の節と、その係数を作る千・百・十の位で評価する。数字を含まないランは数字として数えない（「いずれも百万円」のような単位の注記や「数十万人」のような概数は、従来どおり数字にしない）。係数が 0 の節（「0百万円」）は 0 として読む。英語側の読み取り（`englishFigures`）と検査の他の項目は変更しない。

**全保存訳の再検証**：保存済みの全訳 90,777 件を新しい検査で読み直した。通過は 90,772 件。不合格は 5 件だけで、いずれも取り除いた（該当の文は日本語で表示され、パイプラインが正しい金額で訳し直す）：
- 旧い折り畳みに合わせて金額を書いた誤訳 3 件（プラコ「1億1千万円」→ ¥100,001,000、三晃金属工業「5億8千万円」→ ¥500,008,000、SBIホールディングス「5千万円」の逐語訳「5,000 ten-thousand」）。
- INPEX の 2 件（「2,643十億立方フィート」→「2,643 Bcf」など）：意味は正しいが、単位を Bcf と略す表記は新しい検査の数字と一致しないため外した。JCE-132 で残した 2 件であり、今回はパイプラインで換算した表記に訳し直す。

マージ時点（JCE-133 取り込み後）でも再検証を行い、保存済みの全訳 98,693 件が新しい検査を全て通過した（不合格 0 件）。JCE-133 のテストが置いていた「`figuresAmbiguous` が複合数字の文を立てる」という期待は、本修正で読みが一致するようになったため、一致する側に書き換えた。

**効果**：係数が位で書かれる文（「〜億〜千万円」型）でも正しい訳が登録できるようになり、全訳の詰まりの一部が解消する。businesses の残り 11 件（JCE-131 で検査のクセとして残したもの）もこの修正で訳せるようになる。

**JCE-133 との関係**：JCE-133 は本修正が入るまでの回避策として、読みが食い違う文をスクリプトが送らないようにしたもの。本修正で検査そのものが読者と同じ読み方になったため、`figuresAmbiguous` の判定は通常一致するようになり、該当の文も正しい金額で訳せるようになる。判定が食い違う文を送らない仕組み自体は安全網として残す。なお本決定の番号は、当初 JCE-135 として記録したが、JCE-133 が main に入り、JCE-134・135 が別の作業で使用中のため、JCE-136 に振り直した。

## JCE-137 — 2026-11-27: 参考訳の全面継続（第1トランシェ：沿革）

運営者指示（2026-11-27「全てが英語verが欲しいです」）を受け、JCE-128 の設計（同一ページへの参考訳の併記、原文ハッシュキー、`checkTranslation` ゲート）を維持したまま、企業コンテンツの未訳を全て訳す作業を継続する。本トランシェは沿革（history）を対象に、公開企業 2,127 社のうち沿革に未訳のあった 2,096 社分を会社 id 順に進めた。

**進め方**：正規の生成経路 `scripts/pipeline/translate.mjs` は運営者の Claude Code ログイン（`claude -p`）を使うが、この実行環境には `claude` CLI が無いため、JCE-131 と同じく、同一ロジック（収集・翻訳メモリの使い回し・1文目導出・`checkTranslation` ゲート・同一ファイル形式）の Muse 側ドライバ（作業ディレクトリ `.i18n-work/driver.mjs`、translate.mjs と同一文面の RULES）で実施した。モデル呼び出し部分だけを Muse サブエージェントへのバッチ受け渡しに置換し、訳の手書き・手直しはしていない。従量課金 API は使っていない。新規ファイルの model は `claude-muse-agent` と記録する（既存ファイルの model 値は変更しない）。

**結果（実測、公開企業の翻訳対象文字列ベース）**：沿革は 2,162/99,762 件から 18,472/99,762 件へ（本トランシェで 16,310 件を保存：翻訳メモリの使い回し 3,113 件＋第1〜3波の直接訳と導出・再利用・リトライ分 13,197 件。リトライは全件が検査を通過し、日本語のまま残った文は 0 件）。変更ファイルは翻訳ファイル 1,693 件。なお同じ実測での他分野の現況は、description 2,127/2,127（社数で完訳）、businesses 60,438/60,495 件、businessModel 31,533/56,365 件、perspectives 6,270/14,705 件。

**残件**：沿革の未訳は 81,290 件（送信対象バッチ 1,078 件中 144 件まで処理、1文目導出待ち 6,675 件を含む）。続くトランシェで businessModel（未訳 24,832 件）、perspectives（未訳 8,435 件）、businesses（未訳 57 件）の順に進め、沿革の残りも同じ手順で再開する。再開手順はドライバの prepare → バッチ翻訳 → collect → リトライ collect2 で、状態は `.i18n-work/work-<分野>/` に残る。

## JCE-138 — 2026-11-27: 指標名・単位・出典名の英語化（辞書方式）と、特集・/learn の英語化の設計

JCE-137 に続き、英語が効いていない残りの面を実測で棚卸しし、指標については実装まで行った。

**指標（実装済み）**：経済指標は 15 件（`src/data/indicators/*.json`）で、名称・単位・出典名は指標ページで `<L>`（`src/components/i18n/label.tsx`）を通して描画され、`UI_DICTIONARY_EN`（`src/lib/ui-dictionary-en.ts`）に無い文字列は日本語のまま出る。実測では 15 指標 × 3 項目の文字列が全て辞書未収録だったため、重複を除いた 43 件を辞書に追加した（例：消費者物価指数（日本）→ Consumer Price Index (Japan)、指数（2020年=100・季節調整済）→ Index (2020 = 100, seasonally adjusted)、財務省・日本銀行 国際収支統計 → Ministry of Finance / Bank of Japan, Balance of Payments Statistics）。辞書はキー順を保って挿入し、追加のみで既存エントリの変更はない。指標ページのメタデータ（title/description）は他のページと同様に日本語のまま（対象外）。

**特集記事（設計のみ・次トランシェで実装）**：特集は保存されたエントリではなく、公開企業の印字値からビルド時に生成される（JCE-074、`buildFeatures`）。訳の表示側は既に汎用で、`RichText` はリポジトリの全体マップ（原文→訳）を引くため、特集の文も保存訳があれば表示できる。不足しているのは収集と検証の側で、実装は既存パターンの拡張とする：(1) `TranslationKind` に `feature` を足し、subject をビルド済み特集に解決する（`static-repositories.ts`）。(2) `translatableStrings` に特集の形状（タイトルとブロック本文）のフィールド定義を足す。(3) パイプラインの対象種別に `feature` を足し、ビルド済み特集から原文を収集する。数値はビルドごとに変わりうるが、キーは原文ハッシュであり、原文が変われば旧訳は自動的に対象外になる（JCE-128 の原則どおり）。

**/learn（設計のみ・次トランシェで実装）**：レッスンの静的文の一部は既に `UI_DICTIONARY_EN` 経由で英語化されている。一方、コースのテーマ名・導入文（`src/lib/learn-course.ts` の `LEARN_THEMES`）はコンポーネントに生文字列のまま渡されているため、まず描画を `<L>` 経由に変え、テーマ名・導入文 10 件を辞書に足す。設問文と選択肢は企業データからテンプレートで生成される（`src/lib/engagement-data.ts`）ため、文単位の保存訳では追従できない。設問の英語化はテンプレート側の対応（生成文の部品ごとに辞書を引く形）を別途設計し、企業本文の訳が解決する部分（社名・事業名など）は既存の全体マップに委ねる。

## JCE-139 — 2026-11-27: CI の既存失敗2件の解消（テストのタイムアウト明示と、chordia-therapeutics の公開リスト除外）

PR #144・#145 の CI が同じジョブで落ちていたため、全104テストファイルをローカルで回して切り分けた。原因は両 PR の変更ではなく、main 側の既存問題2件だった。

**（1）全データ走査テストのタイムアウト**：tests/interim-financials.test.ts の実データ確認と tests/screening.test.ts の例1〜例3は、全社データを走査するため、既定の5秒制限では実行環境の負荷次第で時間切れになる（判定自体は正しく、制限を60秒にすると全件通過することを実測）。この4件にだけ明示のタイムアウト（60秒）を付けた。検査内容・期待値は変更していない。

**（2）chordia-therapeutics の公開条件違反**：2026-11-26 の財務更新で取り込んだ第9期有価証券報告書（S100ZJX0）の五年表では、営業収益が5年中4年で「—」（空欄）になっている。データは原典どおりで正しいが、JCE-057 の公開リスト（released-with-notes）の条件「空欄の数値がないこと」と衝突し、release のテストが落ちていた。運営者の判断（2026-11-27）により、同社を公開リストから外した（1,006社→1,005社）。同社のページは非公開になり、登録データ自体は原典どおりのまま変更していない。数値を補って公開を続けることはしない（不変条件1）。

## JCE-140 — 2026-11-26: 課金の権利判定を商品別に分離する（¥390 のコードで分析レイヤーが開く問題の修正）

運営者指示「権利判定も商品別に分離する」（2026-11-26、実測結果の報告を受けての承認）。

**欠陥（実測、2026-11-26）**：Stripe（YUGENQ の単一アカウント）には商品が2つある — 月390円「企業タイプ診断 プレミアムプラン」（`prod_Vbi8yQUiLyTvDW`、現行価格 `price_1UeusrFm3JfKaAkuWNbxGdMb`）と月1,100円「日本企業百科事典 学習βプラン」（`prod_VfdOFlTGPrGzNo`、価格 `price_1UeI7zFm3JfKaAkuHmwYpG9X`）。請求自体は商品・購読ごとに独立している。しかし JCE-100 の権利記録（`entitlements`）は商品を持たず、`worker/billing` の Webhook は受けた全購読を区別なく記録し、`/api/plan` は「有効な購読なら active」を返していた。そのため月390円のコードでも月1,100円の分析レイヤー（JCE-101 の `analysisEntitled`）が開く状態だった。現在の外部購読者はどちらの商品も0件（存在する購読は運営者自身の390円テスト契約1件のみ）で、実害はまだ無い。

**対応**：
1. **記録に商品を持たせる**：`migrations/0005_billing_product.sql` で `entitlements` に `product_id` と `price_id`（どちらも nullable）を追加。Webhook の `applySubscription` は購読の最初の item の price から商品・価格を記録し、`applyInvoicePaid` は line の price が商品を名乗っていればそれで補う（invoice が status を動かさない従来規則は維持）。どちらのストア実装（D1・メモリ）も、商品を名乗らないイベントで記録済みの商品を消さない（COALESCE の従来規則を新カラムにも適用）。
2. **`/api/plan` の応答に `plan` を追加**：`"analysis"` は記録がβ商品（`prod_VfdOFlTGPrGzNo`）と確認できた購読だけ。390円の商品・未知の商品・商品が記録されていない移行前の行はすべて `"premium"`（分析を開くのは確認できたβ購読だけ、という安全側）。既存フィールド（active/code/paidUntil/checkAfter）は不変で、追加のみ。商品IDの定数と判定（`planKindOf`）は `worker/billing/api.ts` に集約し、根拠として Stripe 実測日（2026-11-26）をコメントに残した。
3. **クライアント**：`StoredPlan` に `kind: "analysis" | "premium"` を持たせる。移行前に保存された kind 無しの記録は読み込み時に `"premium"` として扱い、次のチェックで更新される。`checkPlan` の統合規則は、種別については自サイトの答えだけを正とする（自サイトが "analysis" と答えた場合だけ analysis）。借り物の診断サイト check しか答えなかった場合は、その check は390円プランのためのものなので kind は `"premium"` とする。有効・無効の union 規則（どちらかが有効なら有効）自体は変えていない。
4. **使う側の分離**：`analysisEntitled` は `kind === "analysis"` のときだけ true。広告抑制（ad-unit）と PREMIUM 系の判定は従来どおり、どちらの商品でも有効な購読なら支払っている読者として扱う（現行仕様を変えない）。MeaningGate / AnalysisGate の文面は変更なし。診断サイト側の Worker は変更しない（このリポジトリの外）。請求そのものも変更しない。

**本番適用の順序（運営者の手作業が必要）**：D1 マイグレーションはデプロイワークフローに含まれておらず、0004 も運営者が本番適用した（JCE-101）。0005 も同じく、**この変更のデプロイ前に（または同時に）運営者が本番 D1（kigyo-push）へ適用する**こと。適用前に Worker だけが先行すると、`entitlements` の読み書きがカラム不在で失敗し、`/api/plan` は 503 を返してクライアントが借り物 check にフォールバックする（premium としては開くが分析は開かない）安全側に倒れる。Webhook の upsert が失敗したイベントは再送されても冪等記録が先に残るため、適用はデプロイ前が確実。

**検証**：`tests/billing.test.ts` を拡張（β購読イベント→商品が記録され応答が `plan: "analysis"`、390円購読→`"premium"` で `analysisEntitled` が false、商品無しの行→`"premium"`、invoice.paid の line から商品が補われる経路、自サイトが "analysis" と答えた場合に checkPlan がその種別を運ぶこと）。`tests/analysis-gate.test.ts` の境界テストはβプランを対象に読み替え、390円プランでは開かないケースを追加。billing / analysis-gate / meaning-gate / premium-benefits / client-imports の各テスト通過、tsc・eslint は終了コード0。
## JCE-134 — 2026-11-26: 業界マップの対話化 — 2D ズーム／パンと、全ノードの枠内ラベル化

運営者指示（2026-11-26、実物スクリーンショット付き）: 業界ページのネットワーク図が「見にくい」。2D で拡大縮小できるようにし、枠に文字が入るようにしてほしい。

**変更前の問題（実物で確認）**: 静的なサーバー描画 SVG で拡大縮小・移動ができない。中心の円（r=46）に業界名が入りきらず「IT・ソフトウェ」と切れる。企業名は点の横に9文字で切断され、線と重なって読めない。他業界は円の中に数字だけで、名前は円の下にあった。

**変更**（対象は `src/components/industry/industry-network.tsx` のみ。データ計算＝members／others／edges／inner の導出、MAX_COMPANIES=28、tone の割り当て、MIN_GAP の押し広げは不変。変えたのは描画と操作だけ）:

1. **全ノードを枠にして文字を中に入れた**。中心は円のままで、半径を業界名が入りきる大きさにした（r = max(46, 推定文字幅/2 + 20)）。企業は点＋横ラベルをやめ、角丸矩形チップ（fill var(--card)、stroke var(--border)、高さ22、文字 11.5px）に企業名の全文を入れた（9文字での切断は廃止）。他業界は円＋下ラベルをやめ、角丸矩形チップに色ドット（tone、r=5）・業界名（太字 12.5px）・数字（count、muted）を横並びで全部入れた。文字幅の推定は canvas を使わず（SSR で測れないため）、半角英数は 0.55em、その他は 1.0em として fontSize を掛ける方式。線は中心同士を結びチップより先に描くので、不透明なチップの縁で止まって見える。
2. **レイアウト**: 外側リングを少し広げた（otherAt は on(360, 285)、内側は on(170, 150) のまま）。viewBox は固定の余白ではなく、各チップの半幅・半高を考慮した外接矩形から決める。
3. **2D ズーム／パン**: コンポーネントをクライアントコンポーネント化し、変換 {k, tx, ty} を内側の `<g>` に適用する（svg の viewBox はフィット計算のまま、初期描画とリンクは SSR のまま）。ホイールはポインタ位置中心のズーム（passive: false で preventDefault、範囲 0.5〜3.5）、ドラッグは pointer capture でパン、2本指ピンチでもズームする。移動量が 4px を超えたドラッグ直後の click は capture フェーズで1回だけ抑止し、リンク遷移と競合させない。右上に「＋」「−」「全体を表示」の丸ボタンを置いた（network-stage のボタン様式に倣う）。座標変換は getScreenCTM().inverse() と DOMPoint（イベントハンドラ内のみ）。
4. **説明文**: figcaption に「ドラッグで移動、ホイールやピンチで拡大縮小できます」を追加し、図の形に合わせて「円」を「枠」に直した。下部の業界チップ一覧（ul）は不変。

## JCE-135 — 2026-11-27: 印刷ボタンが無反応な環境へのフォールバックと印刷用ページ

運営者報告（2026-11-27）：プレミアムの企業レポートで、スマートフォンから「印刷・PDFで保存」ボタンを押しても何も変化がなく、PDFで保存できない。

**原因**：ボタンは `window.print()` を呼ぶだけで、他の経路が一切なかった。iPhone のアプリ内ブラウザ（WKWebView）やホーム画面に追加した PWA（standalone 表示）では `window.print()` が無反応になることが知られており、その場合、読者には「押しても何も起きない」ようにしか見えない。切り分けの結論は、環境の特定ではなく「印刷ダイアログが開かなかったことを検出する仕組みも、代替経路も無いこと自体が欠陥」というもの。

**対応**：
1. **無反応の検出と案内**：クリック後、`beforeprint` が 600ms 以内に発火しなければ「印刷画面が開かなかった」とみなし、案内パネルを出す（判定は純粋な状態機械 `src/lib/print-flow.ts` に切り出し、単体テストで遷移を検証）。パネルには理由の説明、印刷用ページへのリンク、iPhone/Android それぞれの保存手順（ブラウザで開き直して共有→プリント→PDF保存）を置く。`beforeprint` が発火した通常ケースでは何も出さない。既存の beforeprint での details 展開とダークテーマ解除はそのまま。
2. **印刷用ページ**：`/companies/<id>/report/print` を新設し、既存の `CompanyReport` を `printView` で描く。全ての details（数字の表・分析の畳み）を最初から開いた状態にし、明テーマを固定（モジュール CSS の `.sheet` に明パレットを再宣言）、目次・章ナビ等の画面用 chrome を省く。画面上部には screen-only のツールバー（同じフォールバック検出つきの印刷ボタン＋保存手順＋通常レポートへ戻るリンク）を置く。
3. **有料境界は不変**：印刷用ページは新しい描画を持たず、`CompanyReport` と既存ゲート（PremiumGate / MeaningGate / AnalysisGate）をそのまま通す。権利のないブラウザではロック本文が印刷用ページにも出ないことを、SSR テスト（tests/report-print.test.ts）で検証する。robots は既存レポートに倣い noindex、canonical はレポート本体を指す。
4. **導線**：通常レポートの印刷ボタン（ヘッダーと目次カード）の近くに「印刷が開かない場合は印刷用ページへ」の小さなリンクを常設した。
## JCE-141 — 2026-11-27: 参考訳の全面継続（第2トランシェ：沿革バッチ145〜360）

JCE-137 の継続。同じドライバ（`.i18n-work/driver.mjs`、translate.mjs と同一ロジック・同一 RULES、`checkTranslation` ゲート、訳の手書き・手直しなし）で、沿革の送信対象バッチ 1,078 件のうち 145〜360 を処理した。番号は当初 JCE-139 で起票したが、並行作業で main 側の JCE-139（CI の既存失敗の解消）と衝突したため、JCE-141 に振り直した（ブランチ名は当初のまま）。

**結果（実測、公開企業の翻訳対象文字列ベース、マージ後の main で再測定）**：沿革は 18,472 件から 37,131 件へ（本トランシェで 18,659 件を保存：直接訳とリトライ回収 17,273 件＋翻訳メモリの使い回し・1文目導出 1,386 件。各波の却下分はリトライで回収し、リトライ後も検査を通らなかったのは 1 件（極楽湯ホールディングスの月表記の照合に触れる文）のみで、日本語表示のまま残る。最終フラッシュの再 prepare で再収集される）。変更ファイルは翻訳ファイル 496 件。

**残件**：沿革の未訳は 62,631 件（送信対象バッチ 361〜1,078、1文目導出待ち 5,289 件を含む）。続くトランシェで沿革の残りを終えてから businessModel、perspectives、businesses の残りの順に進める。再開手順は JCE-137 と同じ（prepare は実行済みで、バッチは `.i18n-work/work-history/batches/` に残る。collect は `--keep-waiting` で中間保存し、最終波の後に通常 collect → リトライ collect2 で締める）。
## JCE-142 — 2026-11-27: 参考訳の全面継続（第3トランシェ：沿革バッチ361〜580）

JCE-141 の継続。同じドライバ（`.i18n-work/driver.mjs`、translate.mjs と同一ロジック・同一 RULES、`checkTranslation` ゲート、訳の手書き・手直しなし）で、沿革の送信対象バッチ 1,078 件のうち 361〜580 を処理した。

**結果（実測、公開企業の翻訳対象文字列ベース）**：沿革は 37,131 件から 56,158 件へ（本トランシェで 19,027 件を保存：直接訳とリトライ回収 17,603 件＋翻訳メモリの使い回し 7 件・1文目導出 1,417 件。各波の却下分はリトライで回収し、リトライ後も検査を通らなかったのは 8 件（LIXIL の数字照合に触れる文、御園座・ミタチ産業・三菱商事・三菱地所・三井化学・森永乳業の日本語残り・月照合に触れる文）で、日本語表示のまま残る。次回の再 prepare で再収集される）。変更ファイルは翻訳ファイル 433 件。ゲートは translations.test.ts 13 件・i18n.test.ts 6 件すべて合格（この VM では既定の5秒制限に full-scan 検証が触れるため制限を延ばして実測。検証自体の失敗はゼロ）、tsc・eslint クリーン。data-integrity は CI で確認する。

**残件**：沿革の未訳は 43,604 件（送信対象バッチ 581〜1,078、1文目導出待ち 3,854 件を含む）。続くトランシェで沿革の残りを終えてから businessModel（24,832 件）、perspectives（8,435 件）、businesses（57 件）の順に進める。再開手順は JCE-137 と同じ（prepare は実行済みで、バッチは `.i18n-work/work-history/batches/` に残る。collect は `--keep-waiting` で中間保存し、各波ごとにリトライ collect2 まで締める。導出待ちは wait.json に残り、親文が訳されると解消する）。

## JCE-143 — 2026-11-27: 参考訳の全面継続（第4トランシェ：沿革バッチ581〜800）

JCE-142 の継続。同じドライバ（`.i18n-work/driver.mjs`、translate.mjs と同一ロジック・同一 RULES、`checkTranslation` ゲート、訳の手書き・手直しなし）で、沿革の送信対象バッチ 1,078 件のうち 581〜800 を処理した。

**結果（実測、公開企業の翻訳対象文字列ベース）**：沿革は 56,158 件から 75,169 件へ（純増 19,011 件。保存処理の内訳は collect 19,128 件（うち翻訳メモリの使い回し 10 件・1文目導出 1,444 件）＋リトライ回収 203 件で、同一内容ファイルの再保存分を含む総数からは純増ベースで数える。各波の却下分はリトライで回収し、本トランシェでリトライ後も検査を通らなかったのは 1 件（ニトリホールディングスの「原文にない数字: 6」に触れる文）で、日本語表示のまま残る。次回の再 prepare で再収集される）。1文目導出待ちは 3,854 件から 2,400 件へ減少。変更ファイルは翻訳ファイル 423 件。ゲートは translations.test.ts 13 件・i18n.test.ts 6 件すべて合格（個別実行で実測。同時実行では full-scan 検証がこの VM のリソース競合でタイムアウトする既知の環境起因の揺れがあり、検証自体の失敗はゼロ）、tsc クリーン、変更は JSON データのみで eslint 対象のコード変更なし。data-integrity は CI で確認する。

**残件**：沿革の未訳は 24,593 件（送信対象バッチ 801〜1,078、1文目導出待ち 2,400 件を含む）。続くトランシェで沿革の残りを終えてから businessModel（24,832 件）、perspectives（8,435 件）、businesses（57 件）の順に進める。再開手順は JCE-137 と同じ（prepare は実行済みで、バッチは `.i18n-work/work-history/batches/` に残る。collect は `--keep-waiting` で中間保存し、各波ごとにリトライ collect2 まで締める。導出待ちは wait.json に残り、親文が訳されると解消する）。

## JCE-144 — 2026-11-27: 参考訳の全面継続（第5トランシェ・最終：沿革バッチ801〜1,078＋残置分の再収集）

JCE-143 の継続。同じドライバ（`.i18n-work/driver.mjs`、translate.mjs と同一ロジック・同一 RULES、`checkTranslation` ゲート、訳の手書き・手直しなし）で、沿革の送信対象バッチ 1,078 件のうち残り 801〜1,078（22,183 件）を全て処理し、さらに最終 prepare で 1文目導出待ち（開始時 2,400 件）と残置分を再収集して処理した。これで沿革の翻訳は完了とする。

**結果（実測、公開企業の翻訳対象文字列ベース）**：沿革は 75,169 件から 99,756 件へ（純増 24,587 件。内訳はバッチ 801〜1,078 の collect 保存 24,255 件＋最終再収集分の保存 332 件で、1文目導出待ちは 2,400 件から 0 件へ解消）。第1波で残ったソフトバンクグループの SVF2 の 1 件と、JCE-143 で残ったニトリホールディングスの 1 件も再収集で回収した。変更ファイルは翻訳ファイル 686 件。ゲートは translations.test.ts 13 件・i18n.test.ts 6 件すべて合格（個別実行・タイムアウト延長で実測。同時実行では full-scan 検証がこの VM のリソース競合で 5 秒タイムアウトする既知の環境起因の揺れがあり、検証自体の失敗はゼロ）、tsc クリーン、eslint 0 errors（警告 2 件は既存分）、変更は JSON データと本 decisions のみ。data-integrity は CI で確認する。

**検査を通らず日本語表示のまま残る 6 件（すべて検査器の構造的限界で、訳文自体は原文に忠実）**：(1) ゼリア新薬工業の 4 件 — 原文（日本語文）自体に英字で含まれる固有名詞「Pharmaceutical Joint Stock Company of February 3rd」の "February" を、検査器が「原文にない月」と数える。(2) 森永乳業の 1 件 — 固有名詞「Morinaga Le May Vietnam」の "May" が原文の「5月」と二重に数えられる。(3) 極楽湯ホールディングスの 1 件 — 原文の全角「１月」を検査器の月抽出が認識せず、"January" が「原文にない月」とされる。いずれも固有名詞の改変や月の言い換えは原文改変になるため登録しない。検査器側の抽出改善（全角数字の月・原文中の英字月名の除外）が別途行われれば再収集で解消しうる。

**全面英語化の現在地（実測）**：description 2,127/2,127（完了）、businesses 60,438/60,495、history 99,756/99,762（上記 6 件を除き完了）、businessModel 31,533/56,365、perspectives 6,270/14,705。

**残件**：businessModel（24,832 件）、perspectives（8,435 件）、businesses（57 件）の順に同パイプラインで全訳する。その後に特集記事の英語化（対象種別 feature の追加という設計判断を含む）、指標名・単位の英語化（辞書方式）、/learn のレッスン本文・設問文の英語化が続く。再開手順は JCE-137 と同じ。

## JCE-145 — 2026-11-27: 学習カリキュラムの再構築（級制・分析級の新設、並び暗記の廃止）

運営者の指示（2026-11-27）：「学習内容は簿記の学び方を参考に徐々にハイレベルに。さらに学習内容を増やす。前提としてこの学習で重要なのは並びを覚えたりではなく、決算書を読んで分析できることがゴールであることを前提にして問題と学習フローを作成。」

**級制（4レベル）**：単元を簿記の級のように段階化し、`MicroUnit.level` として単元バナーに表示する。入門級＝単元1–2（損益計算書の形と意味）、基礎級＝単元3–5（連結の物差し・貸借対照表・2表の接続）、実践級＝単元6（実物の読み）、分析級＝新単元7–8。レッスン内部の型（学ぶ→例題→演習）は JCE-091 のまま維持し、表を持つ問題が束ねられるレッスンではガイド（例題）が自動で付く既存の仕組みをそのまま使う。

**並び暗記の廃止**：著述問題の「並べ替え」3問（order-pl-stages / order-bs-sections / order-tax-steps）は、どのレッスンにも束ねない。データ自体は structure-questions.ts に残す（プールは著述問題の記録であり、束ね側が選ばなくなっただけ）。生成問題の「行探し」（find-row）も生成自体を廃止し、レッスンのスロットはすべて「数字が何を言っているか」を問う読みに差し替えた。代わりに著述問題を3問追加（diff-revenue-gross：売上高と売上総利益の差＝売上原価、diff-pretax-net：税引前と当期純利益の差＝法人税等、classify-payables-section：買掛金→流動負債）。差の内訳と区分は「位置」ではなく「読み」であるため残す。

**新しい生成問題（4種、いずれも登録データのみ・出典と期間つき・計算値は「計算値」と明記し式を解説に書く）**：
- margin-shift：2期の売上と中間の利益行から利益率の変化（ポイント）を読む。変化が1.0ポイント未満なら出題しない。
- stage-driver：財務諸表2期分の段階利益の増減額を比べ、当期純利益の増減に対していちばん大きく動いた段を問う。首位が2位の1.5倍以上・最終利益と同じ向き・最終利益の増減の半分以上のときだけ出題。
- segment-driver：事業別売上の増減を読む。**データ制約**：事業別「利益」の前期データは登録に存在しない（segmentRevenue.profit.previous を持つ会社は0社）ため、利益ではなく売上高の増減で実装した。分析層の A3 分解（runDecompModule("a3")）を再利用し、対前期の比較可能性は A3 内蔵の照合に従う。
- cf-investment：キャッシュ・フロー計算書の営業CF・設備投資（有形固定資産の取得による支出）・減価償却費の関係を読む（意味の層 JCE-122 と同じ3項目）。設備投資÷減価償却費が1.25以上または0.8以下、営業CF÷設備投資が1.1以上または0.9以下のときだけ出題。読みは印字値の関係のみを述べ、判断語彙と意図の断定は入れない。

**新単元（分析級）**：単元7「増減と利益率を読む」（reading-changes：2期並べる読み方／利益率の変化を読む／どの段が動かしたか／予想→照合への接続＝クイズプールの decompose を束ねる）、単元8「事業とお金の流れを読む」（reading-business-and-cash：事業別の増減／儲かっている事業・重い事業／投資と利益の関係／総合演習：3つの問いに答える）。コースは 6単元27レッスン → 8単元35レッスン。

**1レッスン3問化**：プールが供給できるレッスンは3問に増やした。実データ計測で2問のままのレッスンは13件——うち7件（where-tax-sits、shades-of-red、the-long-name、left-and-right、profit-piles-up、net-assets-share、units-and-triangles）は著述2問を核とする設計どおり、6件（two-period-reading、reading-margin-shift、which-stage-moved、segment-changes、heavy-and-profitable、investment-and-profit）は新単元の2スロット設計どおり。供給不足による未達ではない（新4種はいずれも上限72問・72社に到達）。

**不変条件の維持**：/learn に株価・PER/PBR・ROE・ROA・配当利回り・スコア・投資助言は入れない（分析層の ROE 例外は /learn には及ばない）。レッスン本文・ガイドは読み方のみで会社事実を書かない。生成問題の数値はすべて登録データ由来で、出典IDが解決すること。

## JCE-146 — 2026-11-27: 参考訳の全面継続（第6トランシェ：businessModel 全量）

JCE-144 の継続。採番は当初 JCE-145 としたが、main 側で JCE-145（学習カリキュラムの再構築、PR #158）が先行したため JCE-146 に振り直した（ブランチ名は旧番号のまま）。同じドライバ（`.i18n-work/driver.mjs`、translate.mjs と同一ロジック・同一 RULES、`checkTranslation` ゲート、訳の手書き・手直しなし）で、対象フィールドを businessModel に切り替えて全量を処理した。prepare の対象は 1,291 社・24,832 件で、翻訳メモリの使い回し 67 件は prepare 時点で保存し、送信対象 20,970 件（956,731 字）を 268 バッチに分割して翻訳した。1文目導出待ち 3,795 件は親文の翻訳後に collect の導出で解消した。

**結果（実測、公開企業の翻訳対象文字列ベース）**：businessModel は 31,533 件から 56,332 件へ（純増 24,799 件）。collect で answered 20,970 件・保存 24,185 件（reused 10、derived 3,571）、却下分のリトライ 15 バッチ・580 件を再翻訳し collect2 で 547 件を追加保存した。変更ファイルは翻訳ファイル 1,290 件で、キー集合の前後比較で既存エントリの消失は 0 件・追加 24,799 件を実測した。ゲートは translations.test.ts 13 件・i18n.test.ts 6 件すべて合格（companies の full-scan 検証はこの VM では 5 秒タイムアウトする既知の環境起因の揺れがあり、タイムアウト延長で全件合格を実測。検証自体の失敗はゼロ）、tsc クリーン、eslint 0 errors、変更は JSON データと本 decisions のみ。data-integrity は CI で確認する。

**検査を通らず日本語表示のまま残る 33 件（すべて検査器の構造的限界で、訳文自体は原文に忠実）**：代表例は、(1) LY の 1 件 — 原文の英字表記「LINE」が訳文の文構造では逐語で残せない。(2) マツダの 1 件 — 固有名詞中の「Pty.Ltd」の表記ゆれ。(3) 武蔵精密工業の 2 件 — 「2輪」の "2" を検査器が数値として要求する。(4) 日本通運（NXHD）の 1 件 — 「2兆5,748億円（2,574,826百万円）」の括弧内併記を換算表記に畳むと原文の数字が訳にないとされる。(5) イオンの 3 件 — 「ＧＭＳ3兆…」のような全角英字＋数字の連結を検査器が英字表記として抽出する。(6) レスターの 1 件 — 「IT＆SIer」の全角アンパサンド連結。その他も同種（固有名詞・全角連結・括弧内併記の扱い）で、固有名詞の改変や数字の追加は原文改変になるため登録しない。検査器側の抽出改善が行われれば再収集で解消しうる。

**全面英語化の現在地（実測）**：description 2,127/2,127（完了）、businesses 60,438/60,495、history 99,756/99,762（検査器限界の 6 件を除き完了）、businessModel 56,332/56,365（同 33 件を除き完了）、perspectives 6,270/14,705。

**残件**：perspectives（8,435 件）、businesses（57 件）の順に同パイプラインで全訳する。その後に特集記事の英語化（対象種別 feature の追加という設計判断を含む）、/learn のレッスン本文・設問文の英語化が続く。再開手順は JCE-137 と同じ。

## JCE-147 — 2026-11-27: 参考訳の全面継続（第7トランシェ：perspectives 全量＋businesses 残件）

JCE-146 の継続。同じドライバ（`.i18n-work/driver.mjs`、translate.mjs と同一ロジック・同一 RULES、`checkTranslation` ゲート、訳の手書き・手直しなし）で、対象フィールドを perspectives に切り替えて全量を処理し、続けて businesses の残件を処理した。perspectives の prepare の対象は 1,257 社・8,435 件で、翻訳メモリの使い回し 12 件は prepare 時点で保存し、送信対象 5,439 件（711,130 字）を 121 バッチに分割して翻訳した。1文目導出待ち 2,984 件は親文の翻訳後に collect の導出で解消した。businesses は対象 32 社・57 件、送信対象 56 件（2 バッチ）、導出待ち 1 件は collect で解消した。

**結果（実測、公開企業の翻訳対象文字列ベース）**：perspectives は 6,270 件から 14,636 件へ（純増 8,366 件）。collect で answered 5,439 件・保存 7,292 件（reused 2、derived 2,480）、却下分のリトライ 25 バッチ・1,131 件を再翻訳し collect2 で 1,062 件を追加保存した。businesses は 60,438 件から 60,492 件へ（純増 54 件）。collect で保存 46 件（derived 1）、リトライ 11 件を再翻訳し collect2 で 8 件を追加保存した。変更ファイルは翻訳ファイル 1,268 件で、キー集合の前後比較で既存エントリの消失は 0 件を実測した。

**検査を通らず日本語表示のまま残る 72 件（perspectives 69 件＋businesses 3 件、すべて検査器の構造的限界で、訳文自体は原文に忠実）**：代表例は、(1) ゼリア新薬工業の 2 件（businesses）— 原文自体に英字で含まれる固有名詞「Pharmaceutical Joint Stock Company of February 3rd」の "February" を検査器が「原文にない月」と誤認（沿革の 4 件と同種）。(2) クロスマーケティンググループ・ダイダン・ジオコード等 — 「Unite＆Generate」「Phase2」「Web」など日本語文中に埋め込まれた英字トークンを、訳文の文構造では逐語で残せない。(3) 出前館・ユーラシア旅行・ジェイグループホールディングス等 — 「新型コロナウイルス」を COVID-19 と書くと原文にない "19" が混入するとされる（"novel coronavirus" と書いた再試行でも別要因で残ったものを含む）。(4) 遠藤製作所・GMB — 「両輪」の漢数字を "two" の数字として数えると原文にない数字とされる。(5) イノベーションHD — 「13.2万件」の原文抽出が 132,000 で、訳の "13.2" と一致しない。(6) 日高屋・ゆうちょ銀行等 — 「1杯」「1都3県」の "1" を訳文で落とすと原文の数字がないとされる。その他も同種（固有名詞・全角連結・漢数字・単位畳み込みの扱い）で、固有名詞の改変や数字の追加は原文改変になるため登録しない。検査器側の抽出改善が行われれば再収集で解消しうる。

**全面英語化の現在地（実測）**：description 2,127/2,127（完了）、businesses 60,492/60,495（検査器限界の 3 件を除き完了）、history 99,756/99,762（同 6 件を除き完了）、businessModel 56,332/56,365（同 33 件を除き完了）、perspectives 14,636/14,705（同 69 件を除き完了）。企業コンテンツの全分野が、検査器限界分を除き完訳に到達した。

**残件**：特集記事の英語化（対象種別 feature の追加という設計判断を含む）、/learn のレッスン本文・設問文の英語化。再開手順は JCE-137 と同じ。

## JCE-148 — 2026-11-28: 特集記事の英語化（対象種別 feature の追加）と /learn の英語化（テーマ・導入文＋設問文のテンプレート側対応）

JCE-138 の設計を実装した。企業コンテンツの完訳（JCE-147）を受けて、英語が効いていなかった残り2面――特集記事と /learn――に保存訳と辞書の経路を通した。

**特集（実装）**：(1) `TranslationKind` に `feature` を追加し、subject をビルド済み特集に解決する（`static-repositories.ts` の `featureMap`）。保存先は `src/data/translations/en/features/<id>.json` で、`translationFileSchema` の kind 列挙にも `feature` を足した。(2) 特集の翻訳対象は `FEATURE_TRANSLATION_FIELDS`（`src/lib/translatable.ts`：title・subtitle・topic・heroImageAlt・takeaways・keyFigures・body）に限定する。特集は保存エントリではなくビルド生成物で、関連 id・出典・status・公開日は本文ではないため、リポジトリ・パイプライン・テストが同じ1つのリストで収集する。(3) パイプライン（`scripts/pipeline/translate.mjs`）の対象種別に `feature` を追加した。ビルド済み特集の取得はアプリ自身のモジュール解決が要るため、`scripts/pipeline/src-alias-hooks.mjs`（`@/` エイリアスと属性なし JSON import を解決する module hooks）をこのスクリプトのプロセス内だけに登録して `src/data/features` を import する。数値はビルドごとに変わりうるが、キーは原文ハッシュであり、原文が変われば旧訳は自動的に対象外になる（JCE-128 の原則どおり）。(4) 表示側：本文（段落・引用・ポイント）は既存の `RichText` が全体マップを引くため保存訳がそのまま出る。見出し・タイトル・表の題と注・行ラベル等、これまで `<L>`（辞書）で描いていた特集固有の文字列は、新設の `<CL>`（`src/components/i18n/content-label.tsx`：保存訳があればそれを、無ければ辞書と図形整形にフォールバック）に切り替えた。カード（`FeatureCard`）も同じ切り替えに伴い async 化した（呼び出しは全てサーバーコンポーネント）。

**特集の翻訳結果（実測）**：対象は公開特集6件・577文字列。prepare で翻訳メモリの使い回し91件を保存し、送信447件（9,374字）を6バッチで翻訳、collect で450件（1文目導出30件を含む）を保存、却下36件のリトライで36件全てを保存した。**577/577 で完訳、検査を通らず残る文は0件**。内訳：overseas-sales-geography 58、average-salary-by-industry 83、five-year-revenue-growth 109、employees-by-industry 138、how-many-companies-pay-dividends 106、revenue-per-employee-by-industry 83。

**/learn 第1段（テーマ名・導入文）**：LEARN_THEMES のテーマ名・導入文10件は辞書（`UI_DICTIONARY_EN`）に既に収録されていたが、コース画面はクライアントコンポーネントが `/learn.json` の生文字列を描いており辞書を引いていなかった。`learn.json` のルート（サーバー側）で各ステップに `themeEn`/`introEn` を辞書から解決して付け、画面は `<T>` で描くようにした。辞書そのものはブラウザバンドルに入らない（`<L>` がサーバー専用である理由と同じ）。

**/learn 第2段（設問文）**：設問は企業データからのテンプレート生成（`src/lib/engagement-data.ts`）のため、文単位の保存訳では追従できない。テンプレート側で英語を並行生成する形にした：`QuizQuestion.promptEn` を全6種別（revenue・overseas・segment・quarterly・describe・decompose）に付け、選択肢には各社の英語名（`nameEn`）を `labelEn` として付けた。decompose の利益行は `profitLineKind` が認める3種（営業利益・経常利益・税引前利益）に限られるため英語は固定対応表で足り、社名の英語名が無い会社では promptEn を付けない。実測ではプール435問すべてに promptEn が付き、選択肢の labelEn も全件に付いた。表示はコース画面・今日の1問・レッスンプレイヤー（プール由来の MicroQuestion に `promptEn` を引き継ぐ）の3面で `<T>` に切り替えた。

**残る部分（正確な範囲）**：(1) 設問の解説文（explain）と describe の手がかり文（clue）は日本語のまま。解説は各社の印字ラベル・会計期間の表記・事業名を差し込むため、その英語はルックアップではなく並行生成が要り、clue は社名を伏せて切り詰めた派生文で、原文の保存訳を照合できない。(2) マイクロレッスンの著作カリキュラム（JCE-145 の単元・レッスン本文・ガイド・著作設問と LessonQuestion 由来の設問）は、テンプレート生成ではなく著作コンテンツであり、今回の範囲外とした。レッスン内のプール由来の設問だけが promptEn を持つ。(3) 特集ページのメタデータ（title/description）は他のページと同様に日本語のまま（JCE-138 の対象外指定どおり）。

**ゲート**：translations.test.ts 15件・i18n.test.ts 6件を含む対象テスト合格（companies の full-scan は既知の VM 環境起因の5秒タイムアウトが並行実行時に出るため、タイムアウト延長で全件合格を実測）、tsc クリーン、eslint 0 errors。data-integrity は CI で確認する。

## JCE-152 — 2026-11-28: 戦略と強みセクションのモバイル案内が `[object Object]` を出す問題の修正

JCE-148 の本番確認で見つかった既存の表示不具合。`PerspectivesSection` は3つの問いのラベルを `<T>` 要素のまま `.join("・")` しており、モバイルの横スワイプ案内が本番 HTML に `[object Object]・[object Object]・[object Object]` と出力されていた。同じ式を `aria-label` にも使っていたため、スクリーンリーダー向けのラベルも同じ文字列になっていた。原因は React 要素の文字列化であり、JCE-147 以前から存在した（翻訳作業によるものではない）。

**修正**：`ITEMS` の `label` を `<T>` 要素から平文の `Message`（`{ ja, en }`）に変えた。カード内の表示は `<T m={label} />` で描き、案内文は日英それぞれの文字列を join した `Message` を `<T>` に渡す。`aria-label` は日本語の join 文字列にした。見た目・文言・並びは変わらない。

**回帰テスト**：`tests/perspectives-section.test.ts` を新設し、アビスト（3観点すべてを持つ実在企業）のセクションをストリーム描画して、`[object Object]` が出ないことと、案内に日英の3ラベルが `・` 区切りで入ること、`aria-label` が日本語の join 文字列であることを確認する。

**番号の注意**：当初は main の次に空いていた JCE-149 で記録したが、未マージの PR #162 が JCE-149（品質監査への実装対応一括）、#160 が JCE-150、#161 が JCE-151 を使用していることが判明したため、次の空き番号 JCE-152 に振り直した（2026-11-28、push 前に実測で確認）。

## JCE-149 — 2026-11-27: 品質監査（完全版）への実装対応一括（表示の一致・比較データの分割・学習進捗の一本化）

品質探索部の全サービス監査（第1部・第2部）への実装対応。運営者の夜間ミッション（2026-11-27）で、コード側で正解が明確なものを一括修正した。番号は当初 JCE-148 で作成したが、同夜にサービス改善部が課金 Webhook 修正（PR #161）にも JCE-148 を使用したため、衝突回避として本件を JCE-149 へ振り直した（その後、特集記事の磨き上げ PR #160 は JCE-150、課金 Webhook 修正 PR #161 は JCE-151 へ振り直し済み）。なお本件は旧 PR #162 の再構築版としてマージした：`perspectives-section.tsx` の表示修正は main 側の JCE-152 と重なるため JCE-152 の実装を正とし、本件の差分からは外した。

**B2 スクリーニングの表示一致（セマンティクスは不変）**：条件適用（applyConditions）は JCE-060 の「関係する業界」セマンティクスどおり正しく、本番データでも実測どおりに絞り込まれていた。不一致の正体は表示側で、各行が主業種しか表示しないため「金融の一覧に自動車と表示される」見た目になっていた。セマンティクスは変えず、業界フィールドに根拠注記（「選んだ業界に関係する企業を表示します（主業種が別の企業も含みます）」）を追加し、各行に関係する業界をすべて併記して一致したものを強調表示にした。

**B4 比較データの分割と先読み**：/compare.json（約1.6MB、うち行ごとの出典フィールドだけで約404KB）はハイドレーション後の直列取得でのみ読まれ、表示まで約10秒かかっていた。軽量インデックス（/compare-index.json：検索・同業候補・チップ表示用）と8分割シャード（/compare-shards/{0..7}.json、振り分けは compareShardOf のハッシュで固定し安易に変えない）に分け、ids はマウント直後に解釈し、必要なシャードだけを取得して訪問中キャッシュする形に変更した。/compare.json は互換のため残置する。/compare にはインデックスの preload、/learn には lessons/predictions の preload を追加した（p3 の部分対応）。

**M2 業界ネットワーク図**：ズーム連動のラベル予算（拡大するほど多く表示し、上限を超えた企業は名前なしのドットリンクとして残す）、チップと中心円の拡大上限、隣接ノードの半径交互配置による衝突回避、パン範囲のクランプを追加。あわせて、ノード（リンク）の上でポインタを押すと SVG 側がキャプチャしてリンク遷移が飲み込まれる不具合を修正した。

**M4 学習進捗の一本化**：進捗ストアは追記型で、コース改編（JCE-090/091/145）で消えたレッスン・問題の ID が残留し、「訓練の記録」が現行コース基準のリングと食い違っていた（26/35 vs 4/35）。集計を現行コース基準（courseQuestionIds / courseAnswerCount / lessonDoneDay / doneLessonDays）に統一し、pointsBreakdown も units を渡した場合は同じ基準で数える。/settings にも同じ数え方の訓練記録を追加し、消去対象に microProgress を含めた。保存データの形式は不変（表示・集計側のみの変更）。

**M5 集計の根拠注記**：業界一覧（関係企業ベースで合計は掲載企業数を超える）・業界ページ（同）・/analysis（主業種ベース）の社数が食い違う理由を、各ページに注記として明示した。集計方法そのものは変えていない。

**M6 プレミアム表記の実態一致（ゲートは不変）**：PREMIUM_FEATURES_OPEN（JCE-075、運営者の意図的決定）は値も意味も変えず、ゲートの再ロックはしていない。フラグの定義をサーバー側からも読める src/lib/premium-open.ts へ分離し（src/lib/plan.ts は再 export で互換維持）、開放中は企業ページの見出しから「（プレミアム）」を外して「現在、無料で公開しています。」を併記し、レポート末尾の文も開放実態に合わせた。report-cta の「プレミアム」バッジとレポートのメタデータは、有料の分析レイヤー（学習β）を指すとも読めるため一律には外さず、運営者判断として実装ログに提案を残した。

**M7 テーマの再適用**：テーマ初期化スクリプトが <html> に付けた dark クラスは React 管理外の属性で、ハイドレーション時に落ちる既知の失敗モードがあり、/settings の選択がトップ初回表示に反映されなかった。保存値を読み直して描画前（useLayoutEffect）に再適用する ThemeSync を layout に追加した。保存形式・キー・スクリプト自体は不変。

**M3 海外売上高比率（調査のみ・コード変更なし）**：算出ルールは company-metrics と feature-rankings で同一であり、regionalRevenue を持つ89件のうち公開71件は全件、本番の screening データに値が出ていることを実測した。トヨタ等の「データなし」は表示側の未接続ではなく、regionalRevenue 自体の未登録（89/3,970件）が原因である。数字を新規に作らず、登録部のデータ拡充課題として実装ログに実例を記録した。

**監査第1部の修正**：推移グラフの軸上限・下限に余白を持たせ数値ラベルが切れないようにした（major1）。「[object Object]」は、モバイル見出しで React ノードを文字列連結していた箇所をラベル化して直し、あわせて表示層（L）に同文字列を除去するガードを入れた（データ側の実例は登録部へ、major2）。英語表示の空白抜け連結（「61companies」等）は対象15ファイルでテンプレートリテラル化した（major4）。赤字企業の予測は仕様（正の基準値のみ予測可）のため、基準値と理由の説明文を追加した（major5）。レッスンのフィードバックは sticky の重なりをやめ、通常フロー配置＋表示時のスクロールに変更した（major6）。企業ページの目次に「分析・レポート」への導線を追加（minor9）。復習件数は期限到来分を区別して表示（minor12）。「今日の訓練」は目標達成済みと完了を区別（minor13）。進捗バーの off-by-one を修正（minor14）。学習画面の選択色・CTA をブランド紺 #0D2B4C に統一（minor17・polish21）。単元見出しの aria 構造の重複を解消（minor24）。フッター上余白を縮小（polish22、空白の発生要素を特定できないため部分対応）。レポート指標カードの大数値は折り返しを禁止し文字サイズを段階化（polish23）。

**[object Object] 破損の再発防止（登録部からの申し送り）**：破損の発生源は反映コミット e365cf99b で、フラグメントの needsReview がオブジェクト形式（{topic, detail, sourceIds, locator}）のとき、merge-fragments.mjs が `${stage}: ${w}` で文字列化し、status.notes とリサーチログに「[object Object]」として書き込んでいた（32社分は登録部がフラグメント原データから復元済み）。merge-fragments に reviewNoteText を新設し、オブジェクト形式を「topic：detail（出典: …）（箇所: …）」のテキストへ正規化、topic も detail もない項目は taxonomyGaps と同じ作法で警告に落として無視する。warnings の項目も同じ正規化を通す。あわせて、status 確定前に "[object Object]" を含む注記があればマージ自体を失敗させる assertNoStringifiedNotes を入れ、finalize.mjs の list() も非文字列を JSON で描画する多重防御にした。データファイル自体は触っていない（登録部の管轄）。

**変更しなかったもの**：minor8（前期比 ▲▼ の記号慣習）と minor11（キャップストーンの前提ロック）はサイト方針・プロダクト判断のため提案として実装ログに記録。major7（印刷ボタン）は運営者が実機で確認済みのため環境限界として記録しコードは触らない。B1・B3（診断サブドメインの課金導線とスコア表示）は別アプリ、M1（Stripe の通貨・言語表示）はアカウント側設定のため、本リポジトリでは扱わない。m4（業界ページの並び替え）は第2部の割当外として未着手。

詳細な項目別対応表は実装ログ（goals/japan-company-encyclopedia-market-expansion/hidden_files/overnight_2026-11-27_implementation.md）に残す。

## JCE-150 — 2026-11-27: 特集記事の残ギャップを閉じる — 棒の主役色と、モバイルの追従チップ目次

（番号訂正：当初 JCE-147 で作成したが、同番号は参考訳第7トランシェ（PR #163 で main へマージ済み）と衝突したため、運営者指示（2026-11-28）により JCE-150 へ振り直した。）

運営者の特集 UI/UX 分析メモ（2026-11-25、goals 側「特集ページUIUX分析と改善案」）への対応状況を実測で棚卸しした結果、大半は同日の JCE-111（記事：答え先出し・数字カード・ポイント・棒グラフ・目次・進捗バー）と JCE-113（一覧：雑誌型の表紙・リードカード・数字で選ぶ）で実装済みだった。メモと現行の差分として残っていたのは次の2点で、本項で閉じる。

1. **棒の色分け**：メモ §3-3「主役（上位）だけブランド色、他はグレー」。現行は全行が同色（foreground/70）で大小の階層が色では伝わらなかった。表の最大の棒を持つ行（同値含む）をデータ色 `--ink`（ライトでは濃紺、ダークでは水色系＝メモの「濃紺＋水色」の範囲）で描き、それ以外を foreground/30 のグレーに落とす。棒は従来どおり値を描くだけで独自の数字を持たない。主役の判定は `leadBarValue`（feature-meta.ts）に切り出し、テストで固定する。
2. **モバイルの目次**：メモ §3-6「セクション見出しのスティッキー目次（モバイルはチップ型）」。現行のモバイル目次は本文中の開閉式（details）で、読み進めると現在地の手がかりが消えた。本文カラムの上部に追従するチップ列（ポイント／各セクション／出典への錨）に置き換える。広い画面の左追従目次は JCE-111 のまま。チップは錨リンクのみで、クライアント部品は増やさない。

**やらないこと（メモ側の判断に従う）**：スクロール連動で棒が伸びる演出はメモ §3-7 が「将来候補」としているため今回も入れない。会社カードの値つき化は company-callout ブロック（本文データ側の著述）で担う範囲であり、コード側では作らない。ヒーロー内の特大数字は JCE-113 が「数字の囲みを帯の上に重ねる」形で判断済みであり、その形（帯に重なる数字カード）を維持する。

## JCE-151 — 2026-11-27: 課金・定期便の自動化検証 — Webhook のイベント喪失の修正と、コード受け渡し・定期便宛先の手作業の明示

（番号訂正：当初 JCE-148 で作成したが、同番号は特集記事と /learn の英語化（PR #164）と衝突したため、運営者指示（2026-11-28）により JCE-151 へ振り直した。）

運営者指示「実購入は禁止。ただし最初の加入者が来た瞬間に全自動で完璧に動く状態にすること」を受け、購入→Webhook→権利付与→`/api/plan`→分析レイヤー、および決算定期便の下書き生成までの経路をコードで追い、テストで実測した検証回。実購入・実メール送信・実サブスクリプション作成は行っていない。

**検証で確認できたこと（自動で動く部分）**：
1. **権利付与と商品別判定**：Stripe Payment Link（学習β ¥1,100、`buy.stripe.com/aFa14ndejgJt5Cq38NgnK00`）の契約は `customer.subscription.created` で Webhook（JCE-100/101 で登録済み）に入り、`worker/billing` が署名検証（HMAC・5分 tolerance・定数時間比較）→冪等処理→`entitlements` へ商品・価格つきで記録する（migrations/0005、JCE-140）。`/api/plan` は Origin 一致・JSON・レート制限を課したうえで、β商品（`prod_VfdOFlTGPrGzNo`）だけを `plan: "analysis"` と答え、¥390 商品（`prod_Vbi8yQUiLyTvDW`）・未知の商品・商品未記録の行はすべて `"premium"` に倒れる（分析は開かない安全側）。クライアント `checkPlan` の種別も自サイトの答えだけを正とし、借り物チェック由来は `"premium"` 固定。`invoice.paid` が購読イベントより先に届いても権利行が作られ、後着の購読イベントが記録済みの商品・メールを消さないこともテストで確認した。
2. **決算定期便の下書き生成**：`scripts/digest/send-weekly-digest.mjs` は公開中の `/updates.json` から下書きを生成し、宛先0件では「送信対象なし」で終了する（送信処理自体が実装されていない）。ローカルの開示フィクスチャでも生成を確認した。

**欠陥1（修正した）：Webhook の冪等記録が先行し、適用失敗でイベントが永久に失われる**。JCE-100 の順序は「イベント id を `billing_events` に記録 → 権利を upsert」だったため、upsert が失敗すると（典型例は JCE-140 が警告した 0005 未適用の状態）、Stripe の再送は「duplicate」として捨てられ、加入者の権利は二度と書かれなかった。**修正**：`BillingStore` に読み取り専用の `hasEvent` を足し（D1・メモリ両実装）、Webhook は「重複確認 → 適用 → 成功後に記録」の順に変えた。適用が失敗した場合は 500 を返し何も記録しないため、Stripe の再送で回復できる。`tests/billing.test.ts` に、upsert が投げるストアで「500・未記録・再送で成功」を固定するテストを追加した。

**欠陥2（未修正・運営者の手作業が残る）：購入コードの受け渡しに自動経路が無い**。分析レイヤーは購入コード（subscription id `sub_…`）の入力で開く設計だが、Payment Link の購入完了画面・領収メールには subscription id は表示されず、本リポジトリにもコードを購入者へ届ける仕組みが無い（`BetaOffer` の文面どおり付与は手動前提）。Webhook の `invoice.paid` は購入者のメールアドレスとコードの対を `entitlements` に記録するので、運営者は D1 を引けばコードを特定できるが、購入者への通知は手作業になる。あわせて /tokushoho の「決済の完了後、ただちにご利用いただけます」は分析レイヤーについては現状と一致しない。自動化には (a) 送信元アドレスの決定（JCE-086 で未決定のまま）と Resend 等の送信経路の Webhook への接続、または (b) Checkout 化と success 画面でのコード表示、のいずれかの設計判断とライブ設定が要るため、本回では実装せず残件として明示する。

**欠陥3（未修正・運営者の手作業が残る）：決算定期便の宛先は権利記録とつながっていない**。βの購入者（`entitlements` のメール）から `scripts/digest/recipients.csv` への登録は自動化されておらず、運用手順書（docs/digest-email-ops.md）どおり運営者がフォーム回答から手で移す前提のままである。下書き生成以降の送信も Gmail コネクタ経由の手動で、定期実行（cron / GitHub Actions）の配線もリポジトリに無い。加入者0件の現状では実害は無いが、最初の加入者の時点で (a) 宛先リストへの転記 (b) 毎週の下書き生成と送信、が手作業として残る。

**追加したテスト**（`tests/billing.test.ts`、計25件）：上記の欠陥1の再送回復、商品だけで判定し価格では判定しないこと（商品と価格が食い違う行）、商品が展開オブジェクトで届く場合、`invoice.paid` 先行の順序不同、`/api/plan` の Origin 欠落→403 と非JSON→415。

**やらないこと**：実購入による確認（運営者テスト購入 R4 は保留中のまま）、実メール送信、Stripe・Cloudflare のライブ設定変更、送信元アドレスの決定、/tokushoho・β案内文の文面変更（欠陥2の解消方式が決まってから合わせる）。

## JCE-153 — 2026-11-28: 広告非表示の準備 — 実プラン加入者に広告を出さない規則を名前のある判定に固定

運営者指示（2026-11-28）：「¥1,100のプレミアムプランはサービス全体の広告が非表示になるようにしてほしい。まだ広告がついてないから準備だけ。広告がついたらすぐに対応できるように。」

**実測した現状**：広告の受け皿は JCE-039/JCE-064 で既にあり、全配置（feature-inline／company-bottom／industry-inline／home-feature の4か所）は `AdSlot` → `AdUnit` の一経路のみを通る。layout は所有確認メタタグのみでスクリプトは読み込まない。`AdUnit` は実プラン保持時に描画もスクリプト読込も止めていたが、判定がコンポーネント内の素の真偽値で、名前も期限チェックも無かった。広告は未だ出ていない（`ADSENSE_SLOT = null`、AdSense は再審査中＝JCE-074）。

**本項の変更（準備のみ）**：
1. 規則を純関数 `adsSuppressed(plan, now)` として `src/lib/plan.ts` に名前付きで固定した（`analysisEntitled` と同じ作法）。実プランが課金期間内なら true。プランの種別は問わない（JCE-140 の union 規則どおり、¥1,100 analysis でも ¥390 premium でも「払っている」ことが広告を消す）。期限切れは false。
2. `PREMIUM_FEATURES_OPEN`（JCE-075）には連動させない。あのフラグは機能の開放であって支払いではないため、開放中でも未払いの読者には広告が出る。抑制が読むのは実プランだけ、という JCE-075 の既存原則をテストで固定した。
3. `AdUnit` の描画判定とスクリプト読込ガードの両方を `adsSuppressed` に一本化した（二重の真偽値判定を廃止）。
4. 回帰テスト `tests/plan-ads.test.ts` を新設（未保持=false／analysis 課金中=true／premium 課金中=true／期限切れ=false／開放フラグ単独では消えない）。

**広告が付くときに残る作業**：AdSense 承認後、運営者が広告ユニット ID を発行して `ADSENSE_SLOT` に設定するだけ（JCE-039 の手順）。その瞬間から全配置で実プラン加入者への非表示が効く。AdSense の自動広告（Auto ads）をダッシュボードで有効化すると配置外に広告が出うるため、有効化しないこと（出す広告は配置の閉じた集合だけ、という JCE-039 の原則どおり）。

**マージ時の追補（再構築版）**：本件は旧 PR #167 の再構築版としてマージした。旧 PR の CI 失敗の原因は、本変更で `AdUnit` の判定行を `adsSuppressed` へ置き換えたことにより、`tests/premium-benefits.test.ts` がソース文字列で固定していた旧行（`if (plan) return null;` 等）が一致しなくなったため。当該アサーションを新しい名前付き判定の行へ更新した（テストの意図＝加入者には広告・ラベル・枠を描かずスクリプトも読み込まない、は不変）。

## JCE-154 — 2026-11-28: ホームのヒーロー文言と写真帯を全廃し、冒頭を実コンテンツにする

運営者指示（2026-11-28 20:19–20:20、スクリーンショット付き）：「ここ必要ないから詰めて」「『日本企業を、構造から理解する。何をしている会社か、誰とつながっているか。有価証券報告書から。』この文章は必要ないと思う。SaaSシステムなのでユーザーは既に何のサービスか理解しています」。

**変更**：`src/app/page.tsx` のヒーローから、見出し（日英）・サブ文（日英）・背景写真（HUB_IMAGES.map）とグラデーション帯をすべて削除した。帯の縦余白も圧縮した（内側コンテナ pt-7 pb-5／md:pt-14 pb-8 → pt-4 pb-4／md:pt-6 pb-6、検索の mt-5 も廃止）。ホームの冒頭は検索→検索例→掲載数字タイル（掲載企業・業界・つながり・最新の更新、いずれも実データからのリンク）という実コンテンツで始まる構成になった。

**帯を丸ごと撤去しなかった理由**：同じ section には文言とは別に、ホームの企業検索と掲載数字タイル（実データ・リンク）という機能コンテンツが同居していた。section ごと消すと文言だけでなく検索と数字まで失われるため、文言と写真だけを抜き、帯は機能だけの細い帯として残した。セクションの並び順は変えていない（サービスの入口 nav は従来どおり主な企業の次）。

**Phase 4 決定との関係**：Phase 4 決定 (6) の「ホームに機能的な価値提示を置く（1文＋構造図1点）」は、本指示により上書きされる。ホームに価値提示の文言は置かない。なお `src/lib/site.ts` の SITE_TAGLINE（メタデータ側のタグライン）は画面に出ない別レイヤーのため本件では触っていない。

## JCE-155 — 2026-11-28: 登録公開バッチ（+360社）に伴う learn-course テストの固定フィクスチャ見直し

**症状**：掲載 3,132→3,492 の公開バッチ（PR #175）の CI が tests/learn-course.test.ts:251 で失敗した。`describe-pole-to-win-holdings` の出典（yuho-2026）を固定で期待するアサーションが undefined になった。

**原因**：生成側の欠陥ではない。describe 問題は業界ごとに「説明文のある企業をハッシュ順に上位6社」だけがプールに入る（src/lib/engagement-data.ts）。+360社の公開でポールトゥウィンホールディングスの業界に説明文のある企業が増え、同社が6社の枠から外れた。プール内の全 describe 問題は出典・期間を正しく持っている（同テストの汎用ループは通過）。agora-hospitality-group は引き続きプール内。

**修正**：テストの固定アサーションを「プールに存在する場合に正確な出典を検証する」形に変更した。JCE-084/085 の回帰防止（出典なしで配信しない）は、プール全問題への汎用ループ（sourceIds・sourceTitle・period が必須）が引き続き担い、固定2社については在席時に従来どおり厳密に検証する。生成側（上位6社の上限）もデータも変更していない。

**判断の性質**：データの検査を緩めたのではなく、公開集合のローテーションで入れ替わるプール構成に固定されていたフィクスチャを、テストの意図（出典の正確さ）を保ったまま追随させたもの。PR #173（JCE-153）で premium-benefits の固定アサーションを新判定へ更新した前例と同種。

## JCE-156 — 2026-11-28: 注意書きを /about の1か所に集約し、各ページは利用者の求める情報に限る

運営者指示（2026-11-28）：「注意書きが多く本当に重要なメッセージを見落としやすい。投資を勧誘する者ではない旨やデータに関する注意など、すべての注意書きを百科事典のどこか1か所に集め、表示される情報はユーザーの求める情報に限ってください」。

**棚卸し（実測）**：サイト全体の注意書き・免責・注記を grep とコンポーネント棚卸しで洗い出し、次の3種に分類した。
1. **定型の注意書き（集約する）**：(a) フッターの「投資の勧誘や助言を目的としたものではありません」、(b) 四半期セクションの EDINET DB 免責（長文）、(c) 分析訓練β申込の「※本サービスは投資助言ではありません。個別銘柄の売買判断はご自身の責任でお願いします」、(d) 企業比較の末尾「事実を並べたもので、良し悪しや投資の判断を示すものではありません」、(e) 発見フィード冒頭の「良い会社のおすすめや投資の判断材料ではありません」、(f) 財務スクリーニング末尾の「良し悪しの判定ではありません。株価や投資の判断材料は扱いません」。
2. **データの属性表示（残す）**：数値そのものの性質を示す表示は注意書きではない。「計算値」の明記と定義（出典欄・各ツール）、「会社予想」バッジ、▲▼が増減の向きである旨、決算期・会計基準・連結範囲が会社ごとに異なる旨、分析レイヤーの個別の caution（例：前期比30%超の変動の注記）、企業ごとの注記（JCE-057）、公的統計が因果を示さない旨。これらは数値を正しく読むためにその場に必要で、集約先へ移すと数値だけが残って誤読を招く。
3. **法務・規約上の表示（その場に残す）**：利用規約・プライバシーポリシー・特定商取引法に基づく表記は各ページが集約先そのもの。フッターの PDL 1.0 出典・加工表示は規約が求める表示のため残す。EDINET DB の帰属表示（Powered by EDINET DB）と免責は、同サービスの条件が「データを示す場所での帰属と免責の表示」を求めるため（JCE-049）、四半期セクションに簡潔な形で残し、全文は集約先に置く。ヘルプの FAQ「投資の参考にしてよいですか？」は利用者の質問への回答というコンテンツであり、定型文ではないため残す。

**集約先**：`/about` に節「データと表示についての注意」（`#notes`）を新設し、(1) 投資の勧誘・助言ではない旨と売買判断は自己責任である旨、(2) 正確性・完全性・最新性を保証しない旨と原資料確認の勧め（条件は利用規約へ）、(3) EDINET DB データの全文（機械処理・誤差・照合して掲載）、(4) 計算値と会社予想の意味、(5) βが開発中である旨、をまとめた。

**各ページからの撤去**：上記1の (a) フッター文を削除（PDL 表示のみ残す）、(b) 四半期セクションの免責を2文に圧縮し集約先へのリンクを付けた（帰属表示は不変）、(c) β申込の投資助言行を削除（β開発中の行はサービス情報として残す）、(d) 比較ツールの末尾文を削除（データの基準の説明は残す）、(e) 発見フィードの免責段落を削除、(f) スクリーニングの末尾2文を「並びは数値の大きさの順です」に圧縮（計算値の定義は残す）。サイトの方針自体（投資助言をしない等）は不変で、変えたのは表示場所だけである。

## JCE-157 — 2026-11-28: 余白とタイポグラフィの改善（ひっ迫感の解消）

運営者指示（2026-11-28）：「文字やデザインに感覚（余裕）がないためユーザーはひっ迫感を感じる」。主要ページ（トップ、企業ページ、特集、一覧系）で、行間・段落間・セクション間の余白、文字サイズと行長を見直し、情報を減らさず「間」で整理する。色・フォント方針は維持し、余白と階層の調整に絞る。JCE-099 で意図的に密にしたリズムは、本指示により上書きされる。

## JCE-158 — 2026-11-28: 特集ページを Bloomberg の記事ページの構成に倣って再構成する

運営者指示（2026-11-28）：「特集のページは Bloomberg のページを模倣して作成してください」。白背景の編集記事型に変える：トピックのキッカー、大きな太字見出し、デック（要約文）、罫で挟んだ日付・著者行、ヒーロー画像＋キャプション、罫で区切る統計ストリップ、単一カラムの本文、関連記事のグリッド。ロゴ・商標・記事文面の複写はしない（レイアウトとタイポグラフィの模倣に限る）。紺色ヒーローバンドと重なるカード、デスクトップの目次サイドバーは廃止し、モバイルの追従チップ目次（JCE-150）は残す。JCE-148 の英語併記（`<CL>`）は維持する。

## JCE-159 — 2026-11-29: 特集を4件追加する（自己資本比率・純利益率と赤字・平均勤続年数・事業の集中度）

運営者指示（2026-11-29）：「特集記事を増やしてほしい」。既存6件（海外売上・給与・成長・雇用・配当・生産性）と切り口が重ならず、登録済みデータが厚いテーマを実測で選んだ（公開企業3,492社が土台）。

**選定（実測）**：(1) 自己資本比率＝最新期の純資産÷総資産が全3,492社で算出可能、中央値57.3%、業界は19業界が対象10社以上。(2) 純利益率と赤字会社＝純利益の印字が全3,492社、最終赤字は358社（10.3%）、業界別の赤字割合は0.9%〜23.5%に広がる。(3) 平均勤続年数＝3,454社に印字、中央値12.9年、19業界が対象10社以上（給与特集が「並べて読む数字」として挙げた companion の単独特集化）。(4) 事業の集中度＝事業別売上高を印字した1,650社で最大事業の売上割合が算出可能、中央値68.0%、19業界が対象10社以上。見送った候補：決算期の分布（3月決算58.4%と厚いが、会社ごとの順位付けになじまず特集×業界ランキングの型に合わない）、本社の所在地（headquarters.json は企業データの外にあり、ランキングの抽出が企業単位で組めない）、会計基準（IFRS 269社・米国基準5社で業界別の厚みが不足）。

**形**：いずれも既存特集と同じ型（feature-articles.ts のビルダーが登録データから全数字を計算し、本文へ注入する。topic・keyFigures・takeaways・出典つき段落・data-table・company-callout の構成、業界表の行は特集×業界ランキングへリンクし、ランキングの中央値が特集の表と一致するよう業界値は会社ごとの値の中央値で統一する）。自己資本比率の名称と式は業界ページの既存表記（純資産÷総資産、JCE-047）に揃える。事業の集中度は JCE-038 の許容計算値（事業別売上高の割合）そのもの。新しい表示形式・独自レイアウトは作らない。写真は業界写真の再利用（JCE-113 の方針どおり、写真は主張を持たない）。

**英語化**：JCE-148 の feature パイプライン（driver、checkTranslation ゲート、訳の手書き・手直しなし）で新規4件の文字列を保存し、英語併記が出る状態にする。

## JCE-160 — 2026-11-29: 訂正半期報告書（170）が適用レーンで常に no-op になる欠陥の修正（Step 4 実証期間中の修正）

JCE-106 の30日実証の週次再照合（2026-11-29）で検知漏れ1件（ゼリア新薬工業 S100ZJK9、2026-11-25提出の訂正半期報告書）が判明し、原因を特定した。検知の失敗ではなく適用レーンの構造的欠陥である。interim レーンの `sourceFor()` がソースidを半期末日のみから作る（例 `hanki-202609`）ため、170のidが原本160と衝突し、`planInterim()` の置換条件（保持中の半期の `sourceIds` との不一致）が常に偽になっていた。結果として訂正は「新しい半期はない」で終わり、entry が170を引用することも、run 記録に docID が残ることもなかった。ベースラインの2件（ニプロ S100ZIZ3・センコン物流 S100ZDPO）が未解消のままだったのも同じ欠陥で、公開済み＋半期登録済みの会社に出た170は条件が揃えば必ず漏れる。このままでは実証の完了条件「検知漏れゼロ」は達成できないため、運営者承認（2026-11-29）のうえで実証期間中に修正した。

**修正A（引用の発生）**：`sourceFor()` は docTypeCode が "170" の場合のみ id に `-teisei-<docID小文字>` を付ける（例 `hanki-202609-teisei-s100zjk9`）。160の挙動は不変。これで既存の置換分岐が発火し、entry が170の docID を引用するようになる。docID 由来にしたのは、二重訂正（訂正の訂正）でもソースが衝突せず、引用が常に最新の訂正を指すため。

**修正B（値の安全網）**：`planInterim()` は保持中の半期と抽出値をフィールド単位で比較し、異なる場合はソースidが一致していても置換する。数値不変の訂正（今回のゼリア型）では引用は生まれないため、Bだけでは漏れは直らず、Aが必須。あわせて、置換のみの更新で改訂記録の対象半期ラベルと `after` が空にならないよう `refreshInterim()` の記録組み立ても直した（差し替えの文言で記録する）。

**テストと実装の乖離の解消**：`tests/interim-financials.test.ts` の置換テストは id を手書き（`hanki-202509-2`）し、「訂正ソースは別idを持つ」前提を埋め込んでいたため、本番の `sourceFor()` が決して作らない id で通り続けていた。実際の `sourceFor(170)` の戻り値を使う形に書き換え（手書きid禁止）、170のid形式・二重訂正での区別・値変更時の置換（B）・同一書類の再読込で無変更になることをテストに固定した。

**採用しなかった対応**：watcher や訂正索引を170に広げるだけの対応と、`refreshInterim` の "current" outcome に docID を含めて run 記録で拾わせる対応は、いずれも「見ただけ」を accounted にしてしまい、適用されていない漏れを隠す（マスキングになる）ため採用しない。証明の accounted は、entry が実際に訂正を引用したときにだけ立つ。

**解消の確認（2026-11-29、修正マージ後の再適用と再照合）**：修正（PR #180、マージ 093f47fc1）の後、影響した3社を再適用した。ゼリア新薬工業とニプロは各社コードの最新書類が当該170のため通常の `--apply` で処理し、両社とも2つの半期が `hanki-202609-teisei-<docID>` を引用する形に差し替わった。両社とも訂正は要約数値を変えておらず、数値の変更はなく引用のみが移動した。センコン物流の S100ZDPO は前年半期（親 S100X33K、2025-09-30）の訂正で、同社コードの最新書類（2026-11-13の160）ではないため通常の `--apply` では到達しない。レーン自身の `refreshInterim` に当該書類を渡して処理し（抽出・検証・改訂記録はすべてレーンのもの）、2025-09-30の半期が訂正の引用に差し替わり、未登録だった2024-09-30の半期が訂正書類の前年列から追加された。再照合の実測：週次窓（2026-11-22〜28）は検知154・accounted 120・pending 2・対象外32・**漏れ0**（修正前は accounted 119・漏れ1）、ベースライン窓（2026-11-19〜20）は**漏れ0**（修正前は2件とも漏れ）。3社とも accounted になり、ベースライン2件も解消した。あわせて、追加と差し替えが同時に起きる更新（センコン型）では改訂記録の文言が実態とずれることが分かったため、`refreshInterim` の記録文言を3分岐（追加／差し替え／追加・差し替え）に直し、センコンの改訂記録もその文言に合わせた。

## JCE-161 — 2026-11-29: 仕組みページの空の枠を埋める（半導体「電子機器への組み込み」への企業配置＋企業チップの表示位置）

運営者指示（2026-11-29）：「各業界の工程などの枠の中に企業を追加してほしい」（自動車のスクリーンショット付き。タイヤ／完成車の製造／販売・金融に企業が入っていないように見える、との指摘）。

**実測**：全20業界・102区分について、表示ロジック（公開済み＝published＋注記つき公開の3,492社 × 業界タグ × カテゴリ companyIds）どおりに表示社数を数えた。表示ゼロの枠は **1件だけ**：半導体「電子機器への組み込み」（companyIds 自体が空）。自動車はタイヤ3社・完成車10社・販売・金融6社がデータにも本番表示にも存在した。スクリーンショットで空に見えた原因は表示位置で、チップがカード最下部に固定（`mt-auto`）され、行の高さを決める部品カード（17社）の下端まで落ちるため、画面の見える範囲では空の枠に見えた。

**対応1（データ）**：半導体「電子機器への組み込み」に、登録データの事業内容から根拠が遡れる3社を配置した。ソニーグループ（エンタテインメント・テクノロジー＆サービス＝テレビ・スマートフォン等のエレクトロニクス製品、ゲーム＆ネットワークサービス＝PS5等のハードウェア）、キヤノン（プリンティング＝プリンター、イメージング＝カメラ）、セイコーエプソン（プリンティングソリューションズ＝プリンター、ビジュアルコミュニケーション＝プロジェクター、マニュファクチャリング関連・ウエアラブル＝ウオッチ）。いずれも半導体業界をタグに持ち公開済みで、配置に合わせて各社の有価証券報告書を業界の出典一覧と区分の sourceIds に追加した（ソニー分は既存の sony-yuho-2026 を利用）。

**対応2（表示）**：`value-chain.tsx` のチップ置き場を最下部固定から説明文の直下に変えた。全業界の全区分で、企業が本文のすぐ下に見える。カードの形・チップの体裁は不変。

**再発防止**：data-integrity テストに「区分は1社以上を配置する」アサーションを追加した。空の枠はデータの欠けとして CI で落ちる。

## JCE-162 — 2026-11-29: アプリの殼6ページを sitemap から外し noindex 化する（AdSense「有用性の低いコンテンツ」対策・レーン1）

AdSense 再審査の不承認理由「有用性の低いコンテンツ」への対策として、sitemap とインデックス対象を実測で棚卸しした。

**アプリの殼6件（対策実施）**：/discover・/quiz・/explore・/network・/compare・/screening は、サーバー描画の HTML がクライアント側ツールの案内に限られる対話型ツールである。ツール自体は残し動作は変えず、sitemap から除外し、各ページの metadata に `robots: { index: false, follow: true }` を付けた（社内リンクの追跡は残す。既存の /companies/[id]/report と同じ形）。/screening のクエリ付き URL は、ページ自体の noindex がそのまま効き、canonical は従来どおりクエリなしの /screening を指すため、別途の対応は要らない。/compare の ?ids= も同じ扱いになる。再発防止に tests/sitemap-indexing.test.ts で固定した。

**都道府県・ランキング・経済指標（対策不要と実測で判断）**：都道府県ページは JCE-074 で全47件に掲載社数・多い業界・本社の多い市区町村を本文化済みで、公開企業が0の県はなく最小でも2社（秋田県・島根県・長崎県）。ランキングは4件（RANKING_IDS）すべてに「読み取れること」と算出方法の節がある。経済指標15件は各43〜131件の観測値を持ち、最新値・前回値・直近の観測表・出典を示す。いずれも「リストのみ」ではないため、sitemap に残す。

**/terms と /terms-of-use（重複ではないと実測で判断）**：/terms は用語集、/terms-of-use は利用規約で、内容も canonical も別である（terms-of-use 側のコメントが明記）。重複ではないためリダイレクトや統合はせず、両方を sitemap に残す。

## JCE-163 — 2026-11-29: 公開済みで発行済株式総数が未登録の会社への shareFacts 補完（JCE-066 の正規抽出のみ）

運営者指示（2026-11-29）による補完。対象は実測で確定した：2026-11-27 の台帳（配当・株式数検証）では14社だったが、現行 main で再測定すると公開済みで issuedShares が無い会社は **15社**（セカンドサイトアナリティカが台帳作成後に shareFacts なしで公開されていた）。台帳ではなく実データを正とした。なお本件は当初 JCE-162 として PR #187 を作ったが、並行作業（PR #185）が JCE-162 を使用したため JCE-163 に採番し直して現行 main 上に再構築した（#187 は superseded として閉じる）。

**補完した11社**：各社の最新年度が既に引用している有価証券報告書の XBRL から、正規の抽出器 `shareFigures`（JCE-066、主要な経営指標等の推移の `TotalNumberOfIssuedSharesSummaryOfBusinessResults`／`DividendPaidPerShareSummaryOfBusinessResults`、提出会社コンテキスト）で読み、そのまま登録した。アトム 193,559,297株（S100YDI1）、クロス・マーケティンググループ 19,970,000株・15円（S100Z49G）、ＨＯＹＡ 338,414,320株・295円（S100YD7J）、アイビー化粧品 6,414,000株・15円（S100YHO9）、日本電波工業 23,128,605株・30円（S100YFNH）、信金中央金庫 4,000,000株・3,000円（S100YRHX）、高知銀行 10,244,000株・25円（S100YJZJ）、南日本銀行 7,768,000株・50円（S100YMAO）、宮崎太陽銀行 5,342,000株・50円（S100YG72）、東京製鐵 110,064,249株・50円（S100YDWW）、セカンドサイトアナリティカ 8,476,071株（S100XSMG）。値はいずれもタグの実値（株単位）で、桁感は各社の推移列・既登録他社と照合した。

**補完しなかった4社**：アドヴァングループ（S100YM3U）はサマリー要素の当期（CurrentYearInstant）行だけがタグ付けされていない（前期以前はある）。エアークローゼット（S100Z3ST）・ホープ（S100YMFF）はサマリーに発行済株式総数の要素自体がなく、東京製綱（S100YJJW）は配当・株式数の両要素がない。いずれも推測では埋めない。

**株式の総数等の事業年度末現在発行数で代用しなかった理由**：両セクションが揃う会社で実測すると定義が違う（サマリーは普通株式、総数等は優先株式等を含む総数）。信金中央金庫 4,000,000 対 8,000,000、アイビー化粧品 6,414,000 対 6,914,000、セカンドサイトアナリティカ 8,476,071 対 9,952,071。出典を会社ごとに黙って切り替えると同じフィールドに別定義が混ざるため、4社については総数等の値（アドヴァン 43,312,692／エアークローゼット 8,284,200／ホープ 16,465,800／東京製綱 16,268,242）を記録に留めるだけとし、出典の拡張は運営者の別途判断とする。

## JCE-164 — 2026-11-29: 特集を3件追加する（設備投資と減価償却・研究開発費の割合・従業員数の5期変化）

AdSense 再審査対策（「有用性の低いコンテンツ」不承認への対応）のうち特集の増強。既存10件（海外売上・給与・成長・雇用・配当・生産性・自己資本・赤字・勤続・事業の集中度）と切り口が重ならず、登録済みデータで実際に集計できるテーマを実測で選んだ（公開企業3,492社が土台。集計スクリプトと結果は作業記録に保存）。

**選定（実測）**：(1) 設備投資と減価償却＝キャッシュ・フロー計算書の明細（JCE-102 の行）で、最新期ブロックに固定資産の取得による支出・減価償却費・営業キャッシュ・フローの3つがそろい減価償却費が正の会社が2,212社。取得支出は全社が流出（マイナス）で印字され、減価償却費は全社が正。倍率（支出の絶対値÷減価償却費）の中央値0.94倍、1.00倍以上が1,026社（46.4%）、19業界が対象10社以上。分析層 C2（JCE-122）が会社ごとに読むのと同じ行・同じ符号の扱いを、全社集計に広げたもの。(2) 研究開発費の割合＝研究開発費を印字し、決算日が一致する期の売上高とそろった会社が1,827社（全社の金額が期間末日で一致）。割合の中央値1.2%、医薬品の業界中央値6.2%が最高、19業界が対象10社以上。金額の出所は研究開発活動の節・販管費の内訳・IFRS の費用認識注記の3種が混ざることを本文に明記した。(3) 従業員数の5期変化＝5期分の従業員数がそろった会社が3,205社。変化（最新期÷最初の期）の中央値1.05倍、増えた会社2,019社・減った会社1,168社。売上の伸び（既存の成長特集）との組み合わせ（増収かつ増員1,872社など）も数えた。見送った候補：平均年齢（workforce に印字項目がない）、配当を出す会社の割合・セグメント構成（既存特集と重複）、決算期の分布（JCE-159 で見送った理由＝会社ごとの順位付けになじまない、が引き続き当てはまる）。

**形**：いずれも既存特集と同じ型（feature-articles.ts のビルダーが登録データから全数字を計算し本文へ注入する。topic・keyFigures・takeaways・出典つき段落・data-table の構成、業界表の行は特集×業界ランキングへリンクし、ランキングの抽出は特集と同じ入力・同じ式）。数値は印字値と「計算値」と明記した計算値のみで、投資助言・スコア・推奨の表現はない。設備投資の会社表は支出額の大きい順（印字値）で、倍率の会社表は作らない（償却が極小の会社で倍率が振れるため）。研究開発費の割合の会社表は売上高10億円以上に限る。従業員数の会社表は最初の期の従業員数100人以上に限る（いずれも既存の成長特集の母数フロアと同じ考え方）。

**英語化**：JCE-148 と同じ機構（原文ハッシュキー方式）で新規3件の全文字列（390件）に参考訳を付け、checkTranslation を全件通過させた。既存訳の再利用と定型フラグメントの機械変換で賄えない散文は新規に訳した。

**採番の経緯**：当初 JCE-162 で push したが、並行レーン1（sitemap、PR #185）が JCE-162 で、並行レーン（shareFacts 補完、PR #188）が JCE-163 で先にマージされたため、現行 main 上で測り直して JCE-164 に振り直した。

## JCE-165 — 2026-11-29: /learn のレッスン読み物を公開ページ化する（AdSense「有用性の低いコンテンツ」対策レーン2）

**背景**：/learn には35レッスンあるが、レッスン本体はクライアント側で /lessons.json から読み込むプレイヤーの中だけにあり、クロール可能な本文としては存在しなかった。レッスンページは全レッスン共通のタイトル・説明で canonical も /learn を指し、sitemap にも /learn のシェルしか載っていなかった。「薄いサイト構成」の主因候補の一つとして、読み物部分を公開ページ化する。

**公開範囲**：各レッスンページ（/learn/lesson/<lesson-id>/、35件）に、サーバーレンダリングの読み物を置く。内容は単元のテーマ（タイトル・レベル・導入）、レッスンのタイトル、つまずく場所、レッスン本文、著述された「表の形」ダイアグラム（項目と区分のみ・金額なし）、実物ガイドの方法文——いずれも `src/lib/micro-lessons.ts` の単元仕様と `src/lib/lesson-guide.ts` の著述ガイドから導出する公開カタログ（LESSON_CATALOG）だけから描く。会社固有の事実は含まない。

**公開しないもの・権利境界**：レッスンの問題（設問・選択肢・正解・解説）と、問題に紐づいて持ち上がる実在企業の表の抜粋は、従来どおりプレイヤーと /lessons.json の中だけに置き、公開カタログには含めない（テストで固定）。学習の進捗・クイズ・復習キュー等のアプリ機能は不変。分析レイヤー等の権利が必要な機能（JCE-140 の商品分離・analysisEntitled 等）には一切触れていない。有料・無料の境界は従来どおり。

**ページ設計**：URL は既存ルーティング（プレイヤーと同じ /learn/lesson/<lesson-id>/）を維持し、そのページ自体をクロール可能にした。レッスンごとに固有の title・description・canonical を generateMetadata で出す。/learn には全35レッスンへのサーバーレンダリングの一覧（単元別）を追加し、sitemap には35件のレッスンURLを追加した。前後レッスンへのリンクで回遊できる。

**英語版**：新規翻訳は作らない。読み物は既存の i18n 機構（原文キー方式の L コンポーネント）で描き、UI辞書に英訳がある文字列だけ英語表示され、無いものは日本語のまま（サイトの既存ルールどおり）。

**検証**：tests/learn-public-pages.test.ts で、カタログが35レッスン全件・コース順・8単元であること、全レッスンに読み物が揃うこと、問題素材（questions／explain）を含まないことを固定した。既存の learn-course／micro-lessons／learning-ui テストは不変で通る。

**採番の経緯**：当初 JCE-162 で PR #186 を作ったが、並行レーン1が先に JCE-162（PR #185）でマージされ採番と sitemap が競合したため、現行 main 上に作り直したが、その間に別作業が JCE-163（PR #188）でマージされ再び競合したため、作り直しのたびに別作業が番号を先行取得した（JCE-163=#188、JCE-164=#191）ため、最終的に JCE-165 として現行 main 上に作り直した。PR #186・#190・#192 は superseded としてクローズ。

## JCE-166 — 2026-11-29: 連結開始で財務更新が詰まる欠陥の修正（窓のスライドは有報が印字した年度だけを外す／集計範囲の注記がそろわない合体は保留／研究開発費の stillInTable 化）と、プログリット（9560）の6期形登録

**症状（実測）**：プログリットは第10期（2026年8月期）から連結財務諸表の作成を開始し、新有報 S100ZJIK（2026-11-24提出）の連結経営指標等の推移は初年度のため2026年8月期の1行だけを印字する。日次ラン（PR #137・#153・#165・#184）の refresh-financials は progrit で毎回失敗していた。理由は2層ある。(1) planFinancialsRefresh が draft の窓で財務表を組み直すため、登録済みの単体5期（2021–2025年8月期）が静かに落ちる（PR #118 の欠陥形そのもの）。(2) refreshOne は researchAndDevelopment（2025年8月期・62,251千円、JCE-110 の backfill で登録）だけは計画を介さず既存値をそのまま持ち越すため、財務が [2026] に縮むと財務レコードに無い年度を指す研究開発費になり、validate-file の整合性ルール（JCE-110「研究開発費は財務レコードにある年度でなければならない」）に違反する。PR #118 の回だけ通ったのは、その実行のチェックアウト時点では PR #116（研究開発費の追加）がまだ入っておらず、違反が発生しなかったため。翌日以降は毎日失敗していた。検証ルール自体は正しく、緩めていない。

**修正1（窓のスライドの範囲）**：登録済み年度が財務表から外れるのは、新しい有報自身がその年度を印字し直している場合（有報の5年の窓がその年度を過ぎた場合）に限る。有報の表が登録済み年度と1年も重ならない場合（連結初年度が典型）は、有報は登録済み年度について何も述べておらず外す根拠がないため、全年度を保持して新年度を追加する。表は有報自身の窓が保持した年度に届くまで5年を超えうる。

**修正2（集計範囲の注記がそろわない合体は保留）**：集計範囲の注記（revenueBasis）は全年度に書くか、どの年度にも書かないかのどちらか（整合性ルール）。連結の開始・終了は、数値を変えずにこの形だけを壊す（注記のある年度の隣に注記のない年度が増える）。合体の結果がこの形にならない場合は、範囲ごとに注記を名指しした理由（例：2021年8月期〜2025年8月期「提出会社単体（連結財務諸表を作成していないため）」／2026年8月期（注記なし））で保留にし、範囲が変わる年度の注記は人が判断する。

**修正3（研究開発費の stillInTable 化）**：計画の戻りに researchAndDevelopment を加え、workforce・shareFacts・segmentRevenue・regionalRevenue と同じ stillInTable（年度が財務表に残る場合だけ保持）を適用した。refreshOne は計画の値だけを書く。

**プログリットの登録（運営者が承認した形で人が登録）**：単体5期（2021–2025年8月期）は印字どおり保持し、2026年8月期（連結）を追加した6期形。2026行は売上高 7,647,139千円・経常利益 1,496,338千円・純利益（親会社株主に帰属する当期純利益）1,110,923千円・総資産 6,087,190千円・純資産 2,232,216千円・従業員392名（連結）、集計範囲の注記は「連結（2026年8月期より連結財務諸表を作成）」。workforce は2026年値（提出会社283名・平均給与5,870,000円・平均勤続年数3年）、shareFacts は2026年値（配当22円・発行済株式数12,755,377株）。いずれも第10期有報の印字どおりで、値は PR #118 の生成物（パイプライン抽出、同ランの verify-financials 通過）と一致する。研究開発費（2025年8月期）は財務に2025行が残るため既存のまま有効。status は needs-attention のまま変更していない。改訂記録 2026-11-29-company-progrit-financials-refreshed を併せて登録した。

**実測確認**：修正後の planFinancialsRefresh に旧エントリーと第10期のドラフト（PR #118 生成物）を通すと、欠陥形の更新ではなく、範囲を名指しした保留になる。登録後のエントリーでは最新の有報 S100ZJIK が「新しい年度なし（current）」となり、日次ランは progrit を対象から外す。テストは refresh-financials に5件追加（重ならない場合の全年度保持、範囲注記の保留2形、注記がそろう場合の通常更新、研究開発費の保持と除外）。validate-file（progrit）・tsc・eslint・関連テストは通過。data-integrity はローカルではメモリ不足で全件完走できず（通しでは23,037件通過・失敗0件の時点でOOM、progrit で絞った11件は全件通過）、全件の確認は CI に委ねる。

## JCE-167 — 2026-11-29: プレミアム解説ページ（/premium）の新設とハンバーガーメニューへの追加

**背景・運営者指示**：運営者指示（2026-11-29）「3本線のところの中にプレミアムを追加して、プレミアムだと何ができるのか・何が解放されるのかを、実際の画面を参考に解説されているページを作成」。ビジュアルの形式は運営者が送った参考画像（デバイスモックアップに分析画面を収めた広告の構図）に従うが、中身は百科事典自身の実画面だけを使う（他社サービスの画面・数値・指標は持ち込まない）。

**形**：静的ページ /premium を新設し、ヘッダーメニュー（MENU_ITEMS）の「分析訓練」の次に「プレミアム（有料βで開くもの）」を追加。sitemap にも /premium/ を載せた。ページの目的は1つ（プレミアムの解説）、送り先は申込1つに絞る（UX原則2）。構成は、冒頭に企業レポートの実画面をノートPC＋スマホのモックアップで見せ、「この会社の今」の答え／分布・推移・経済指標／印刷・PDF／決算定期便／広告非表示の順に解説し、無料・有料の比較表と価格（月額1,100円・税込）・申込（既存の Stripe Payment Link、BETA_PAYMENT_URL）で閉じる。注意書きはページ内に散らさず、末尾の1行から /about に誘導する（JCE-156）。

**内容の根拠**：できることの文面は R8 無料／有料差分表（正本）の利用者向け表どおり。分析の中身の言い回しは分析ゲート自身の説明（分布の全体像＝四分位・順位・パーセンタイル、複数期の推移、業界に対応づけた経済指標との接続）に合わせた。予想→照合は正本どおり △（週1社の手動運用・β参加者を優先）と明記し、未実装のものを載せていない。広告は JCE-153 の規則（有料プランの期間中は表示しない）を示しつつ、広告自体が準備中であることも併記した。未決定の BtoB 方向には触れていない。

**実画面**：ミスミグループ本社の企業レポート（通常画面・5観点の分析・印刷用ページ）とそのモバイル表示を、本番と同じコード（origin/main）からローカル描画して撮影した。分析が開いた状態は、支払った読者のブラウザが保持するのと同じ保存済みプラン状態（analysis・期間内）をローカルのブラウザに置いて再現したもので、実在の購入コードや本番アカウントには触れていない。画像は src/assets/premium/ に data URI のモジュールとして置く（report-laptop／report-phone／report-analysis／report-print）。リポジトリへの push 経路が UTF-8 テキストしか運べないため、JPEG を base64 で埋め込む形にした。

**UX自己点検（UX原則 §4）**：最初の1画面＝「プレミアムで開くもの」の見出し＋レポートのモックアップで、開くものが画面そのもので伝わる。価値までの手数＝このページの目的は解説であり、申込はページ末尾の1ボタン（メニューからは1タップで到達）。スマホ＝モックアップは縦積みでも崩れず、比較表は横スクロールで読めることをモバイル幅で確認した。測る数字＝申込リンクのクリックと、このページ経由のコード発行（従来の週次レビューの3数値に含めて観察）。

## JCE-169 — 2026-12-01: 静的ページを assets 層の直接配信に切り替え、Worker 起動を必要経路だけに絞る（無料枠の消費削減）

**背景（実測、2026-12-01）**：Cloudflare Workers 無料枠（10万リクエスト/日）に対し、静かな日でも約68,000件、2026-11-30 は合計117,526件の Worker 起動があり、上限到達のアラートが続いた（11-27 に76%→85%、12-01 朝に91%）。内訳（workersInvocationsAdaptive、scriptName 別）は本編 nihonkigyohyakka が約7割、シャード c1〜c4 が約3割、診断・管理画面は軽微。ゾーン実測（httpRequestsAdaptiveGroups）の構成は、非企業ページの RSC ペイロード（.txt）が最大（静かな日 約2.7万／バースト日 約5万）、企業ページ HTML が1.5〜2.1万、その他 HTML が1.4〜2.7万で、定常分はクローラ系の再訪が主体。原因はトラフィックそのものではなく構成にある：`run_worker_first: ["/*", "!/_next/*"]` が全ページビューで Worker を起動し、起動1回ごとに無料枠を消費していた（Cloudflare 公式：run_worker_first の一致経路は常時 Worker を起動し課金対象。静的アセットの直接配信は無料・無制限）。Worker 内 Cache API や Workers Cache は起動回数（リクエスト計量）を減らさないため採用しない。運営者指示（2026-12-01）「エッジキャッシュの実装を進めて」。

**決めること**：
1. **`run_worker_first` を必要経路だけに絞る**（本体 wrangler.jsonc と、scripts/partition-static.mjs が生成するシャード設定の両方）：`/api/*`（push／mail／sync／plan／billing の動的ハンドラ）、`/sw.js`（no-store 等の専用ヘッダ。_headers の /sw.js 規則が落ちた 2026-11-18 監査の経緯から Worker 先行を維持）、`/*$*`（Next.js 動的ルートのプリフェッチファイル名に含まれる `$` の %24 書き換え。実測2.7〜4.6千件/日）、`/*opengraph-image`（共有画像の Content-Type 付け替え）。それ以外の全リクエスト（ページ、RSC ペイロード、静的ファイル、存在しないパスの 404 ページを含む）は assets 層が直接配信し、Worker は起動しない。
2. **セキュリティヘッダーは _headers を正とする**。書き出しの _headers（scripts/build-static.mjs）は Worker の withSecurityHeaders と同じ値（HSTS・CSP・CSP-Report-Only・nosniff・DENY・Referrer-Policy・Permissions-Policy）を既に全経路に宣言しており、assets 直接配信でも維持される。Worker を通る経路は従来どおり Worker が付ける。
3. **キャッシュの TTL は変えない**。保存期間を延ばして削減する方式は採らない。assets 層はデプロイ単位でファイル集合を原子的に切り替えるため、新デプロイ後に旧 HTML が残り続けることはなく、失効はデプロイに内蔵される。従来の `Cache-Control: public, max-age=0, must-revalidate`（ETag 再検証）のまま、削減は「Worker を起動しない」ことだけで得る。
4. **利用者ごとに変わる応答はキャッシュ経路に乗らない**。静的書き出しの HTML は全利用者に同一で、プラン判定・広告抑制（JCE-153）はクライアント側の状態と /api/* の応答で決まる。/api/* は従来どおり Worker が処理し、キャッシュ対象にしない。PREMIUM_FEATURES_OPEN の挙動は変えない。

**受け入れる代償（明記）**：www・旧 workers.dev・平文 HTTP のページ経路では Worker のリダイレクト（カノニカルへの 301、HTTPS への昇格）が効かなくなり、assets 層がそのまま内容を返す。ページにはカノニカル URL が入り、_headers の HSTS で再訪ブラウザは自律的に HTTPS 化するため、共有済みリンクは壊れず実害は限定的と判断した。リダイレクトを完全に従来どおりに戻すにはゾーン側のリダイレクトルール設定が別途必要で、それはダッシュボード操作として運営者の判断に残す。

**検証**：wrangler dev（実 worker コード＋スタブ assets）で、通常ページと企業ページが Worker ヘッダなし（＝起動なし）で配信されること、/sw.js・`$` 経路・opengraph-image・/api/* が Worker を通ること、存在しないパスが Worker 起動なしに 404 ページを返すことを確認した。本番反映後は GraphQL の起動数で削減を実測する。

**想定効果**：起動は /api/*（約0.1千/日）＋ /sw.js（約0.1千/日）＋ `$` 経路（2.7〜4.6千/日）＋共有画像（実測ほぼ0）に残るのみで、約68,000/日 → 約3〜5千/日（約95%減）。残分が上限に達しても、ページ配信は Worker に依存しないためサイト全体が 429 で止まる事態は起きなくなる。

**やらないこと**：Workers Paid への移行、Cache API／Workers Cache の導入（起動計量を減らさない）、HTML への長い TTL 付与、シャード構成（JCE-079）の変更、ページ内容・URL・デザインの変更。

## JCE-171 — 2026-12-01: 企業レポートをプレミアム専用に戻し、入口のタップはプレミアムページへ送る／レポートとプレミアムページのスマホ表示を実寸で整える

**背景・運営者指示**：運営者指示（2026-12-01）「企業レポートはそのタブ全てをプレミアムプランにして、企業レポートをタップするとプレミアムページに飛ぶように変えて」「ちゃんとスマホのデザインにして」（プレミアムページのモックアップ画像付き）。企業レポート（JCE-073）は JCE-075 で他のゲートと一緒に全開放され、第2〜4章は PremiumGate（当時の ¥390 ゲート）の内側にあった。収益の柱を百科事典のプレミアム（BtoB・有料β）へ移す方針（2026-11-28）を受け、レポートだけを実プランの内側に戻す。

**決めること**：
1. **企業レポート全体を、実プラン（¥1,100 学習β、`analysisEntitled` の判定）専用にする。** 判定は JCE-153 以来の原則どおり実プランだけに連動し、`PREMIUM_FEATURES_OPEN`（JCE-075）には連動させない。レポートの扉に `ReportGate`（analysis-gate.tsx）を新設し、レポートページと印刷用ページの両方を包む。権利のない読者はレポートを表示せず、/premium（JCE-167）へ自動で遷移させる（履歴は replace）。購入コードの確認が済んでいない可能性がある間（診断サイトの Cookie だけがある初回など）は、遷移させず「プレミアムで開く」案内とコード入力を出す — 加入者を誤って追い返さないため。静的 HTML の無料側の姿は、この案内である。
2. **入口の振り分け**：企業ページの主入口（ReportCta の帯、JCE-126）はクライアントで判定し、権利があればレポートへ、なければ /premium へ直接リンクする（静的 HTML の href は /premium で、権利が確認できたらレポートへ差し替わる — 静的ページは無料側の姿、という既存の作法どおり）。ヒーローの目次・セクションタブ・発見フィード等の他の入口は従来どおりレポート URL を指し、扉の遷移で同じ /premium に着く。リンクを隠すことはしない。
3. **レポート内部の PremiumGate は外す。** 第2〜4章は扉が一括で守るため、レポート内に限り ¥390 時代のゲート部品を取り除き、章はそのまま描く。PremiumGate 部品自体と他の使用箇所（財務の深掘り、業界の数字で見る、見比べ）は変更しない — JCE-075 の開放はレポート以外では維持する。レポート末尾のフッターは、扉の内側では常に加入者だけが読むため「プレミアムプランの特典として」の文面に固定する（開放フラグでの切り替えをやめる）。
4. **JCE-075／JCE-078 との関係**：JCE-078 の「JCE-075 で開いた範囲は再び閉じない」は、本指示により企業レポートに限って上書きされる。他の開放範囲（比較の上限、スクリーニングの保存条件、財務の深掘り、業界の数字）は閉じない。料金・プラン内容・Stripe には触れない。
5. **文案を実状態に揃える**：/premium の比較表に「企業レポート」行（無料 ×／プレミアム ○）を加え、「この会社の今」の無料側を「×」にする（入口の問いも扉の内側になったため）。同ページの導入と「この会社の今」の節、ヘルプの「プレミアムプランで増えるものは？」、/analysis の無料範囲の説明も、レポートがプレミアムで開く実状態に合わせて直す。
6. **スマホ表示**：レポート冒頭の操作行（企業ページへの戻り＋印刷ボタン）はスマホで1列に積み、印刷ボタンは文面を折り返さない。期・データ時点・出典のピルはスマホで縦積みにし、区切りの「|」を落とす。/premium のスマホモックアップ画像は、PC画面の縮小ではなく実際のモバイル幅（390 CSS px）で描画した企業レポートの実画面に差し替える（加入者状態の保存済みプランをローカルのブラウザに置いて撮影する JCE-167 と同じ方法）。

**やらないこと**：PREMIUM_FEATURES_OPEN の変更、分析レイヤー内部の境界（MeaningGate／AnalysisGate）の変更、料金・販売の変更、Stripe・Cloudflare の操作。

## JCE-172 プレミアムページのスマホモックアップを実モバイル画面に差し替え（2026-12-01）

JCE-171 §6 の実施分。/premium のスマホモックアップ画像（report-phone）を、本番サイトで 390 CSS px・DPR 2 のモバイル幅で撮影した企業レポート（ミスミグループ本社、加入者状態）の実画面に差し替えた（780×1100）。旧画像はモバイル幅撮影ではあったが、レポートヘッダーの操作行とメタ情報が潰し合う旧表示の記録だった。JCE-171 でヘッダーを縦積みに直した実表示が、そのままモックアップになる。PhoneFrame の width/height 属性も実寸に合わせた。他のモックアップ（ノートPC・分析・印刷）は不変。

## JCE-173 — 2026-12-02: 権利判定をアカウント方式にする（段階1・2。段階3は条件のみ記録）

**背景・運営者指示**：運営者承認（2026-12-02）「アカウント方式で実装して」。従来の権利判定は購入コード方式（Stripe 購読 ID をコードとして入力 → Cookie／localStorage に保持 → サーバー側の権利記録と照合）で、「人」ではなく「ブラウザ」単位の判定だった。端末を変えたり Cookie が消えたりすると再入力かメール復元が要る。企業レポートをプレミアムの柱に戻した（JCE-171）以上、買った人がどの端末でもそのまま開ける形にする。外部の有料加入者は実質ゼロ（運営者本人の契約のみ）で、移行の痛みがほぼない今が切り替えどきである。

**決めること**：
1. **ログインはメールアドレスへのマジックリンク（パスワードなし）。** アカウントのキーはメールアドレス（小文字化して照合）。リンクのトークンは単回使用・30分で失効・保存時はハッシュ化のみ。セッションは httpOnly Cookie（30日）で保持し、ログアウトで破棄する。発行には IP 単位と宛先単位のレート制限をかける。メール送信は新しい送信サービスを足さず、JCE-069 のメール通知と同じ Resend 経路（`worker/mail` の sendMail）を再利用する。
2. **判定の材料だけをアカウントの購読状態に変え、判定そのものは変えない。** ログイン中は、そのアカウントに紐づく購読——権利記録（JCE-100 の entitlements）のうち記録メールがアカウントと一致するもの、および段階2で本人が結びつけたコード——を `planOfEntitlement` で判定し、クライアントでは従来どおり `StoredPlan` として `analysisEntitled`／ReportGate が読む。レポートを開いた瞬間の挙動（権利あり→そのまま表示／権利なし→/premium へ replace 遷移）は JCE-171 のまま。ログイン確認が済むまでは ReportGate は遷移を待つ（コード Cookie の確認待ちと同じ扱い）。**ログインを強いるのは有料機能の利用時だけ**で、無料の閲覧にログインは不要のまま。
3. **新規購入は自動で紐づく。** Stripe チェックアウトのメールアドレスは invoice.paid が権利記録に残すほか、checkout.session.completed でも購入直後に記録する（既存行の状態・期間は書き換えず、メールと顧客 ID の補完だけ）。購入後に同じメールでログインすれば、コード入力なしで権利が付いている。
4. **段階2：コードからの移行経路を残す。** 購入コード入力は従来どおり使える。ログインした利用者がコードを入力（ゲート／アカウントページ）すると、その購読をアカウントへ結びつけ、以後はコードなしで使える。ブラウザに保存済みのコードも、ログイン後に自動で結びつける。
5. **段階3（今回は実施しない）：コード方式の廃止条件。** 全コード保持者のアカウント移行が確認できてから廃止する。現状：外部の保持者は実質ゼロ。運営者分は本変更の本番確認の中で移行する。条件を満たすまでコード入力の経路は残す。
6. **文案を実状態に揃える**：/premium の申し込み節と ReportGate の案内、ヘルプのプレミアム説明に、ログインでコードなしに開ける旨と /account への導線を足す。

**やらないこと**：Stripe の商品・価格・既存 Webhook 記録の変更（checkout.session.completed の補完追加を除く）、新しい有料メールサービスへの加入・従量課金 API の利用、無料閲覧へのログイン要求、パスワード方式の導入。

## JCE-174 — 2026-12-02: マイページ（保存の端末間同期・ヘッダーのタブ・学習進捗の表示）

**背景・運営者指示**：運営者指示（2026-12-02）「保存の機能にマイページの機能を付加させてください。メールアドレスと支払いが完了している人はマイ企業図鑑が他の端末でメールアドレスで登録すれば全部一括管理できます」「上の鈴と日本語英語の選択のもう一つにマイページのタブを追加させてください」「学習の進捗度もマイページで見える化して欲しい」。JCE-173 でアカウント（メールへのマジックリンクログイン）が入ったので、端末内に閉じていた保存（フォロー中の企業、`favoritesStore`）をアカウントに結びつけられるようになった。

**決めること**：
1. **保存の同期は「ログイン＋アカウントに有効なプランがある」人の機能とする。** 判定は JCE-173 の `accountPlan`（アカウントの購読状態）で、有効なプランがあれば種類（分析／¥390プレミアム）を問わない——同期するのは読者自身のリストであり、有料コンテンツの層ではないため、JCE-140 の「分析レイヤーは分析プランのみ」の線引きはここには適用しない。同期先は本番 D1 の `account_favorites`（メールアドレスをキーに企業 id と並び順だけを持つ。`migrations/0007`）。無料の利用者・未ログインの人は従来どおり端末内の保存がそのまま使え、マイページでは同期がプレミアムの機能であることを案内する（/premium への導線）。
2. **同期の意味論は JCE-065（メールリンクでの引っ越し）と同じ和集合マージ。** 有効なプランのアカウントでマイページを開くと、その端末の保存とアカウントの保存を和集合にして双方に揃える（重複は作らない）。ログインした有料利用者の端末内に既にある保存は、この初回同期でアカウント側へ取り込まれる。フォローの付け外し（企業ページのボタンとマイページの解除）は、その時点の全リストをアカウントへ送り直す（置き換え）ので、解除も他の端末に伝わる。
3. **マイページは /account の拡張とする。** ページの題を「マイページ」にし、アカウント（JCE-173 のパネル）、マイ企業図鑑（保存した企業の一覧・各企業ページへのリンク・保存の解除）、学習の進捗、の3節を持つ。マイ企業図鑑という名は JCE-046 の発見コレクションにも付いているが、運営者が今回「保存した企業の一覧」を指して使った言葉に合わせ、この節の題とする。
4. **ヘッダーにマイページのタブを足す。** 鈴（お知らせ）と日本語／英語の切替の並びに、/account へのリンク「マイページ」をもう1つ置く（PC はアイコン＋文字、スマホはアイコンのみで幅に収める）。
5. **学習の進捗は、この端末の記録をそのまま見せる。** 進捗の置き場所は従来どおり端末内（`microProgressStore`）で、レッスンのカリキュラム（`LESSON_CATALOG`）と突き合わせて、完了レッスン数／全レッスン数・進捗率・単元ごとの内訳をマイページに表示する。進捗のサーバー同期は今回の範囲外（保存企業の同期とは扱いを分ける）。進捗は作らない——記録にある分だけを数える。

**やらないこと**：学習進捗のサーバー同期、無料利用者の保存への制限（端末内保存は従来どおり）、JCE-065 のメールリンク引っ越しの廃止（併存する）、Stripe・料金の変更、新しい有料サービスの追加。

## JCE-175 — 2026-12-02: マイ企業図鑑のコレクション記録もアカウントに同期する

**背景・運営者指示**：運営者指示（2026-12-02）「これも同期して欲しい」（「保存」タブのマイ企業図鑑ページのスクリーンショットを添えて）。JCE-174 でアカウントに同期したのはフォロー（保存）した企業の一覧だけで、/discover/collection のコレクション記録——DISCOVER で出会った会社（`discoveredStore`）、会社を知った日（`activityStore`）、毎日の1問の答え（`quizStore`）、つながりをたどった回数（`exploreStepsStore`）——は端末内に閉じたままで、ページ自身が「記録はこのブラウザの中だけに残り、どこにも送られません」と表示していた。連続日数（`src/lib/streak.ts`）と実績（`src/lib/achievements.ts`）はこの4つの記録から算出されるもので、保存はされていない。したがって同期するのは算出元の記録であり、表示側の算出はそのまま使う（フォローの数は JCE-174 で同期済みで、実績の入力はこれで全部そろう）。

**決めること**：
1. **コレクション記録の同期も「ログイン＋アカウントに有効なプランがある」人の機能とする。** 判定は JCE-174 と同じ `accountPlan` で、プランの種類は問わない（同期するのは読者自身の記録であり、有料コンテンツの層ではない）。同期先は本番 D1 の `account_collection`（`migrations/0008`、メールアドレスをキーに記録一式を JSON で1行だけ持つ。企業 id・日付・答え・回数だけで、閲覧内容そのものは持たない）。無料の利用者・未ログインの人は従来どおり端末内の記録がそのまま使え、コレクションページでは同期がプレミアムの機能であることを案内する（/premium への導線、比較表にも行を足す）。
2. **同期の意味論は JCE-065／174 と同じ和集合マージを、記録の形に合わせて使う。** 出会った会社と会社を知った日は和集合（出会った会社はこの端末の順序を保ち、アカウントだけが持つものを後ろに足す。日は並べ替えて端末側の上限＝直近400日を保つ）。毎日の1問の答えは日ごとの和集合で、同じ日を両側が持つ場合はこの端末の答えを残す（「最初の答えが数える」は端末ごとの決まりのため）。つながりの回数は大きい方を取る（増えるだけの数で、合計すると両側に共通する分を二重に数える）。有料の間に行う書き込み（出会いの記録、設定での全消去、コレクションページを開いたときの突き合わせ）は記録一式をアカウントへ送り直す（置き換え）ので、全消去はアカウント側も空になる。和集合の既知の余地（JCE-174 と同じ）：古い記録を持つ別の端末が、全消去の後に突き合わせると、記録が戻ることがある。
3. **突き合わせの入口はコレクションページを開いたとき。** その端末の記録とアカウントの記録を和集合にして双方に揃える（重複は作らない）。ログインした有料利用者の端末内に既にある記録は、この初回同期でアカウント側へ取り込まれる。DISCOVER で会社に出会ったときも、その時点の記録一式を送る（置き換え）ので、コレクションページを開かなくても出会いの記録はアカウントに届く。
4. **文案は実状態に合わせる。** コレクションページの「このブラウザの中だけ」という表示はやめ、同期の状態（同期されている／端末内だけ／プレミアムの案内）を出す。ヘルプの「フォローや図鑑、連続日数はどこに保存されますか？」も実状態に直す。

**やらないこと**：学習の進捗（`microProgressStore`）のサーバー同期（JCE-174 §5 の線引きを維持。設定の全消去で端末内から消える扱いも従来どおり）、業界フォロー（`followedIndustriesStore`）の同期（このページの記録ではない）、無料利用者の記録への制限、Stripe・料金の変更、新しい有料サービスの追加。

## JCE-176 — 2026-12-02: API はリダイレクトで壊さない（www・旧アドレス・HTTP からの POST を生かす）

**背景・障害**：2026-12-02、運営者本人が自分のメールアドレスでアカウントのログインリンクを送ろうとして「送れませんでした。しばらくしてからもう一度お試しください。」になった。切り分けの実測：(1) 本番 D1 にはその試行の痕跡が一切ない（アカウント行の updated_at は前夜のまま、期限切れトークンの prune も動いていない）ため、失敗は D1 に触れる前の段階——送信失敗（その場合はトークンを作って消すので痕跡が残る）でもアドレス検証でもない。(2) 正規ホストへの発行は、同アドレス宛で同日未明（JCE-173 確認時）と当日 14:45 の再現（1回）のどちらも 200 で、トークン作成と Resend の受け付けまで確認した。(3) レート制限（ACCOUNT_LIMIT＝IP 単位、MAIL_LIMIT＝宛先単位、いずれも毎分10）は初回の試行では当たり得ず、宛先単位のカウンタも再現時に正常だったため原因から除外した。(4) 残る経路として Worker の一律 301 を実測したところ、www のページはアセット層が 200 で配信して読者はそのまま読めるのに、そのページからの /api/* への POST は Worker が正規ホストへ 301 を返し、fetch は POST を GET に変えて辿るため 405 になり（curl で POST を維持した場合は www の Origin と正規ホストの不一致で 403）、ハンドラに届く前に失敗していた。Cloudflare の実測ログでも、報告の前後に POST→GET 化したと見られる GET /api/account/login の 405 が観測されている。つまり旧ホスト（www・旧 workers.dev）や HTTP でページを開いた読者は、ログイン・プラン確認・メール登録など POST を伴う機能がすべて同じ形で失敗し、サーバー側に痕跡も残らなかった。

**決めること**：
1. **ページのリダイレクトは従来どおり**（HTTP→HTTPS、正規ホストへの一本化、ともに 301。2026-11-18 のセキュリティ監査の判断はページについては維持する）。ただし /api/* にはホストのリダイレクトを適用しない。
2. **/api/* の HTTP は 308 で HTTPS へ上げる**（メソッドとボディが保たれる）。HTTPS の旧ホスト上の /api/* は、そのホストのままハンドラが答える——Origin 判定もセッション Cookie もそのホストで揃い、メール内のログインリンクも要求元の origin で作られるため一貫する。
3. **308 を辿ったブラウザの POST は Origin ヘッダに http:// の自ホストを残す**ので、Worker は「Origin が自ホストの http:// 表記の場合」に限って、Origin をリクエスト自身の origin に書き換えてからハンドラへ渡す（`apiRequest`）。他ホストの Origin は従来どおり各ハンドラが拒否し、CSRF 対策は弱めない。判定と書き換えは `redirectFor`／`apiRequest` に切り出し、tests/worker.test.ts で固定する。

**やらないこと**：レート制限の閾値変更（実測で原因ではないため）、メール送信基盤（Resend）の変更、ページの正規ホスト一本化の廃止。

## JCE-177 — 2026-12-02: ログインはメールに併記した6桁コードでもできる（ホーム画面アプリでログインできるように）

**背景・運営者指示**：運営者指示（2026-12-02）「今のログイン方法だとメールアドレスから新規でGoogleのタブに飛ぶので既にwebアプリで画面に追加している人はログインできていないことになります。解決策を分析し提案」→ 提案書（ログイン方式_解決策提案_2026-12-02）で案A（コード入力）を推奨し、運営者が「推奨案Aで実装して」と承認。JCE-173 のマジックリンクは「リンクを開いたブラウザ」にセッション Cookie を立てる仕組みだが、iOS のホーム画面アプリは Safari と保存領域が完全に分離され、外部リンクをアプリ内へ振り向ける手段が iOS に存在しないため、リンク方式のままではホーム画面アプリ利用者は原理的にログインできない。当サイトは standalone の manifest を持ち「ホーム画面に追加」を能動的に勧めている（分析訓練の設置導線、iOS プッシュの前提）ため、想定外の使い方ではなく正規の利用形態で企業レポート（JCE-171 のゲート）が開けない穴だった。

**決めること**：
1. **ログインのメールに6桁の数字コードを併記する**。ログイン要求（`POST /api/account/login`）は従来のリンク用トークンと同時にコードを生成し、同じ `login_tokens` の行にコードのハッシュを載せる（`migrations/0009`：`code_hash` と `code_attempts` を追加）。メール本文は「ブラウザで読んでいる方はリンク／ホーム画面のアプリで開いている方はコード」の分岐が一目で分かる書き方にする。リンク方式は廃止しない（ブラウザ利用者の1タップは従来どおり）。
2. **コードの照合は新しいエンドポイント `POST /api/account/verify-code`**（メールアドレス＋コード）。コードはトークンと同じ扱い——ハッシュのみ保存（アドレスと組でハッシュ化し、6桁だけの辞書にしない）・単回使用・30分失効・宛先ごとに有効な発行は1つ——とし、成功時は verify と同じ形で、そのリクエストを送った文脈にセッション Cookie を立ててプラン判定を返す。リンクとコードは同じ行（同じ付与）なので、どちらかを使えばもう一方も失効する。
3. **試行上限はコード単位で5回**。間違えるたびに `code_attempts` を数え、5回目でコードだけを無効化する（`code_hash` を消す。同じメールのリンクは生き続ける）。既存のレート制限（`ACCOUNT_LIMIT`＝IP単位・全POST共通、`MAIL_LIMIT`＝宛先単位）もそのまま効く。アドレス違い・期限切れ・使用済み・上限到達はすべて同じ 410 で返し、区別できる情報を出さない。
4. **クライアントは出し分ける**。ログイン画面（マイページの AccountPanel。レポートゲートとプレミアムページからの導線もここに着く）では、送信後にコード入力欄を出す。standalone 表示（`src/lib/push.ts` の設置判定）ではコード入力を前面にし、通常ブラウザではリンク案内を主にしてコード入力を併記する。コード欄は数字キーボードと `autocomplete="one-time-code"` で出す。`src/lib/plan.ts` に `verifyLoginCode` を verify と同じ後処理で追加する。
5. **既存のセッションとリンクには影響しない**。発行済みセッション（30日 Cookie）はそのまま有効で、変更は「コードという入口が増える」だけ。コード方式はアプリ文脈のための恒常の入口として残し、廃止条件は設けない（JCE-173 段階3の購入コード廃止条件とは別の話）。

**やらないこと**：パスキー（WebAuthn。初回登録にログイン済みセッションが要るため単独では穴を塞げない。将来の2段階目として再検討）、ブラウザでログイン完了後にアプリへ移す移行コード（案Aの下位互換）、QR コードでの受け渡し（カメラで読むと結局 Safari が開く）、購入コードのログイン代替への流用（「コードを知る者＝本人」の前提が崩れる）、メール送信基盤（Resend）の変更、新しい有料サービスの追加。

**本番適用**：マイグレーション 0009 は加算のみ（列の追加）で、旧コードからは見えない。デプロイ前に本番 D1（kigyo-push）へ適用し、`d1_migrations` に記録する（0004〜0008 と同じ手順）。

## JCE-178 — 2026-12-02: 運営者アカウントに管理者の手動プレミアム権利を恒常付与する

**背景・運営者指示**：運営者指示（2026-12-02）「sugimoto121807@gmail.comでプレミアムプランのコードを管理者としてほしい」。権利判定がアカウント方式（JCE-173）になっても、運営者本人のアドレスに紐づく実購読は ¥390 診断プレミアム（`prod_Vbi8yQUiLyTvDW`）の1件だけで、¥1,100 学習βの加入者は全アカウントでゼロ。そのため運営者が自分のアドレスでログインしても企業レポート（JCE-171 のゲート）が開けず、運営者確認のたびに検証用アカウントを作り直す必要があった。JCE-173 の本番確認では `beta-manual` の手動権利行を検証用アカウントへ一時的に入れて確認後に削除したが、今回はそれを運営者本人用に恒常化する。

**決めること**：
1. **付与は既存の手動付与の仕組みの恒常版とし、本番に入っている行をそのまま正式な付与とする**。本番 D1（kigyo-push）の `entitlements` の行：`code = beta-manual-admin-sugimoto121807`、`email = sugimoto121807@gmail.com`、`status = active`、`source = beta-manual`（手動の学習β付与という既存の出所表記）、`product_id = prod_VfdOFlTGPrGzNo`（学習β商品。`planKindOf` が analysis と判定する条件）、`price_id = NULL`・`customer_id = NULL`（Stripe の価格・顧客ではないため付けない）。判定経路は従来どおり `accountPlan` → `planOfEntitlement` で、コードの追加・判定ロジックの変更はしない。email 欄は必須（NULL では `accountPlan` の `listByEmail` に結びつかないことが検証済み）。
2. **有効期限は `paid_until = 4102444800000`（2100-01-01）＝実質無期限**。検証用の一時行と区別できる材料は、code が管理者付与を示すこと、本記録（JCE-178）の2点。検証用の一時行は確認後に削除する運用を今後も続け、この行だけを残す。
3. **別 code の行への置き換えは行わない（不採用）**。準備していた置き換え案（`code = sub_beta_admin_20261202`、期限1年）は採用しない。理由：(a) 本番の行で運営者要望（自分のアドレスでプレミアムとして扱われること）は既に充足しており、置き換えに実益がない。(b) 準備した code は `POST /api/plan` の形状チェック（`SUBSCRIPTION_ID = /^sub_[A-Za-z0-9]{8,64}$/`、アンダースコア不可）の対象外で `{active: false}` になるが、これはコード方式の入口が実在の購読 ID だけを通す設計どおりの挙動であり、アカウント方式の判定（`accountPlan` は `billing.get` を直接読む）には無関係で、置き換えの判断材料にならない。なお本番の行の code も同じ理由で `/api/plan` では `{active: false}` になる。確認は `/api/account`（ログイン後の plan が `analysis`）と実ブラウザのレポート表示で行うこと。
4. **Stripe の実購読・Webhook とは衝突させない**。Webhook の書き込みは実在の購読 ID（`sub_…` の形）の行だけを対象とするため、実在しない本行の code に Stripe イベントが触れることはない。将来このアドレスで実際に学習βへ加入した場合は、実購読の行が別に立ち、`accountPlan` は両方を見て良い方を返す（どちらも analysis のため機能上の二重管理にはならず、本行を消せば実購読だけが残る）。運営者の ¥390 実購読の行は変更しない。
5. **影響範囲は「analysis プランで開くもの」すべて**。企業レポート全章（JCE-171）、分析レイヤー（全9グループ・印刷/PDF）、/account のプレミアム表示、保存・コレクションのアカウント同期（JCE-174/175、有効プランが条件）、広告の非表示（JCE-153）。決算定期便のページが案内する企業レポートも開けるようになる。メール配信（フォロー企業の更新通知、JCE-069）は購読登録ベースで権利行とは連動しないため、本付与で新たにメールが届くことはない。
6. **解除方法**：本番 D1 から本行を削除するだけでよい（`DELETE FROM entitlements WHERE code = 'beta-manual-admin-sugimoto121807'`）。削除した時点で、運営者アカウントの判定は ¥390 実購読のみに基づく状態に戻る。コード変更・デプロイは不要。

**やらないこと**：判定ロジック・スキーマの変更、Stripe 側での無償購読の作成（実購読と混ざるため）、運営者以外のアドレスへの同種付与（必要になったら個別に記録する）、¥390 実購読の解約・変更、本行の別 code への置き換え（上記3のとおり不採用）。

**本番適用（2026-12-02、完了）**：本番 D1 に上記1の行が登録され有効化済み。ログイン検証経路でセッションを立て、`GET /api/account` が `plan: "analysis"`・同 code を返すことを実測で確認済み（¥390 実購読の行は不変）。

## JCE-179 — 2026-12-02: アカウントの plan を読む側が、手動付与の code を落としていたバグの修正

**背景・実測**：JCE-178 の付与後、運営者本人の実画面（2026-12-02 22:52）で、ログイン中のマイページに「このアカウントに、有料プランは登録されていません」と表示された。本番 D1 の実測：権利行は2件とも active（`beta-manual-admin-sugimoto121807`・beta-manual・学習β商品・paid_until 4102444800000／¥390 実購読行）。セッションは付与後（13:51:00Z）に作られた新規のものでも同じ表示だった。サーバー側の判定経路に plan のキャッシュはなく（セッションはメールアドレスへの対応だけを持ち、`GET /api/account` のたびに `accountPlan` が再判定する）、API レベルの回答は `plan: "analysis"` で正しい。

**原因**：クライアントの保存層 `src/lib/storage/stores.ts` の `parseStoredPlan` が、plan の `code` が Stripe 購読 ID の形（`/^sub_[A-Za-z0-9]{8,64}$/`）でなければ plan 全体を null として読み落としていた。このパーサは「読者が入力する購入コード」の保存（planStore）と「アカウントの回答」の保存（accountStore）で共用されており、手動付与（source `beta-manual`）の code は Stripe 形式でないため、アカウント側の plan が読み取りのたびに消えていた。影響は表示だけではない：マイページの表示も、企業レポートの扉（ReportGate が `usePlan`→`resolvePlan` で同じ保存 plan を読む）も、アカウント経由では開かない実機能の欠陥だった。保存・コレクションの同期だけが効いて見えたのは、そちらの判定がサーバー側（Worker の `accountPlan`）で完結するため。JCE-173／178 の本番確認が API レベルの回答で止まっていたため見逃された。

**決めること**：
1. **アカウント側の plan の読み取りは、請求記録（entitlements）の code の文字種で判定する**。`parseStoredPlanShape` に code のパターンを引数化し、planStore（入力コード）は従来どおり Stripe 形式のみ、accountStore は記録の code の文字種（英数字・`_`・`-`、1〜128文字）で読む。paidUntil／checkAfter／kind の検査は両者とも従来どおり厳密なまま。
2. **再ログインは不要**。修正前の時点でブラウザに保存済みの account 回答（手動付与の code を含む raw）は、修正後の読み取りでそのまま plan として復活する。既存セッション・既存の保存データへの移行作業はない。
3. **回帰テストを置く**（tests/accounts.test.ts）：手動付与の code を持つアカウント回答が `accountStore` の読み戻しで plan を保持し、`resolvePlan` 経由で分析レイヤーが開くこと／planStore は Stripe 形式でない code を引き続き拒否すること。

**やらないこと**：サーバー側の判定・`accountPlan`・権利行の code の変更（`beta-manual-admin-sugimoto121807` はそのまま）、planStore の形状チェックの緩和（入力コードの入口は実在の購読 ID だけを通す JCE-178 の設計どおり）。

## JCE-180 — 2026-12-03: 記事ハブ（/articles）の新設 — 特集と記事を niko and ... 式の一覧に束ね、週の決算情報と経済指標ダイジェストを生成記事として公開する

**背景**：運営者指示（2026-12-02 23:45／2026-12-03 00:57）。特集ページの他に「週の決算情報と傾向の記事ページ」が要ること、デザインは niko and ...（https://www.nikoand.jp/feature/）の設計言語を踏襲したモックアップ（goals 側 `記事デザイン_mockup_2026-12-02/`、運営者提示済み）を正とすること、そして既存資産（経済指標・英語訳・セグメント明細・決算速報の蓄積・沿革・フォロー/コレクション）を記事の仕組みに組み込むことが求められた。

**決めること**：
1. **置き場は新設ルート `/articles`（一覧）と `/articles/[article-id]`（記事）とする。/features は拡張しない**。理由：/features は JCE-113 の様式（紺の帯＋明朝見出し）と URL が既に定着しており、niko and ... 式（英字主役見出し・画像主役カード・白地・細い罫線・大きな余白）は別系統の設計言語である。ハブは両者を束ねる新しい層として置き、特集カードは既存の特集ページへ、記事カードは新しい記事ページへ送る。既存ページの見た目と URL は変えない（影響範囲は sitemap とナビゲーションへのリンク追加だけ）。
2. **記事も特集と同じく「保存でなく生成」にする**（JCE-074 の方式）。記事の数字は、生成関数 `src/lib/article-articles.ts` が掲載企業の印字値・決算定期便の集計（JCE-082 の buildUpdates／buildDigest）・経済指標の公表値（JCE-078）から組み立てる。記事本文に数字を手で書かない。件数などの集計は「計算値」と明記する。予測・推奨・独自スコア・判断語彙は置かない（不変条件4の記事への適用）。
3. **Phase 1 で公開する実記事は2本**。(a) 週の決算情報：対象週を 2026-11-23〜29（月〜日）に固定し、定期便の集計から生成する（件数・種類別・日別・大きな開示・純損失の会社・業界の顔ぶれはすべて計算で出す。以後の週は対象週の定義を足して再生成する）。(b) 経済指標ダイジェスト：15指標の直近の公表値と前回値を、公表元の名前とともに対象期間つきで並べる（差分は計算せず、公表値の並置まで。因果を語るコピーは置かない）。
4. **記事ページ内の色と書体はモックアップの指定どおり白地・ゴシック・#1c1c1c／#e6e6e6／#8f8f8f で固定する**。サイト全体のテーマ（JCE-087 以降の暗色基調）とは独立した「紙面」として扱う、モックアップ承認に伴う意図的な例外。
5. **写真は新規に取得しない**。業界ページの写真（`src/assets/industries`、出典は同フォルダの SOURCES.md で検証済み）を特集と同じく再利用する（JCE-113 の方式）。モックアップのプレースホルダ URL は使わない。
6. **ナビゲーション**：ヘッダーメニュー（MENU_ITEMS）とフッターに「記事」を追加する。デスクトップの常設ナビ（5項目）は変えない。

**次フェーズへの対応表**（基盤の置き場だけ Phase 1 で用意し、実装は次フェーズ）：
| 記事種・資産 | 生成器・基盤の置き場 | 次フェーズの作業 |
|---|---|---|
| ②傾向記事 | `Article` 型の kind `trend` と、特集の集計基盤（buildFeatures／buildIndustryFigures） | 集計テーマの定義を足し、記事として生成する |
| ③決算シーズン総括 | kind `season-review`、TDnet・EDGAR 速報の蓄積（定期便の母データ） | シーズン範囲の定義と集計関数の追加 |
| ④業界別の動き | kind `industry-moves`、特集の業界別中央値 | 中央値の前回比較（計算値）を記事化する |
| ⑥来週の開示予定 | kind `next-week-filings`、決算発表カレンダー | 翌週分の予定集計を生成する（予測ではなく予定の案内） |
| パーソナル版 digest | フォロー/コレクションのアカウント同期（JCE-174／175）と定期便データ | ログイン読者のフォロー企業の開示だけを束ねる記事面 |
| 英語版記事 | 企業コンテンツの参考訳データと翻訳検査（checkTranslation） | 記事テンプレートの英語版と訳の生成経路 |
| 沿革の読み物特集 | 沿革データ（全社）と特集の仕組み | 沿革を題材にした特集の追加（因果コピーは置かない） |

**やらないこと**：/features の様式変更と URL 変更、記事への株価・バリュエーション・独自スコアの混入、経済指標と企業・業界の因果を断定するコピー、写真の新規取得、記事のメール配信（JCE-086 の下準備の範囲を超えない）。

## JCE-181 — 2026-12-03: 記事ハブの LATEST 枠で生成記事が落ちる不具合の修正 — 生成記事は全件を先に並べ、特集で残りの枠を埋める

**背景**：JCE-180 の本番確認で、記事ハブ（/articles）に経済指標ダイジェスト（/articles/indicators-digest-2026-11）へのリンクが無いことが判明した（運営者への報告済み、2026-12-03）。記事そのものは生成され直打ちで開ける。

**原因（実測）**：ハブは生成記事と特集を publishedAt の降順に並べ、先頭をリード、続く6件を LATEST とし、残りは FEATURES 枠（特集のみ描画）に送る作りだった。週の決算情報は 2026-11-30 でリードになるが、経済指標ダイジェストは 2026-11-24（指標スナップショットの最新 updatedAt）で、2026-11-29 の特集7本より古く9番目になり、リード・LATEST・FEATURES のどこにも入らなかった。

**決めること**：LATEST の選定を「生成記事の残り全件を先に取り、残りの枠（合計6件まで）を新しい特集で埋める」に変える。生成記事はハブ自身の記事であり本数も少ないため、全件を一覧に出すのが JCE-180 の「特集と記事を一つの一覧に束ねる」決定に沿う。記事本体の数字・内容、特集の表示、記事ページには触らない。

**やらないこと**：公開日の付け替え（指標ダイジェストの publishedAt は指標データの実測日 2026-11-24 のまま）、LATEST の件数を増やすこと、FEATURES 枠への記事の混入。

## JCE-182 — 2026-12-03: 記事ページの中身のデザインを VOGUE JAPAN の記事ページの設計言語に切り替える — ハブ（一覧）は niko and ... 式のまま

**背景**：運営者指示（2026-12-03 10:31）「中の記事のデザインはこのデザインを採用」。対象は VOGUE JAPAN の記事ページ（https://www.vogue.co.jp/article/2026-11-26-standout-voices-report）。JCE-180 で記事ページはモックアップ（niko and ... 式）の紙面として作ったが、記事の中身は雑誌の長文記事の読み味に寄せる。

**実測した VOGUE 記事の設計言語**（対象記事の取得テキストと Condé Nast のマークアップ構造から）：(1) ヘッダーは カテゴリの小見出し（英字・大文字）→ セリフ体の大きな見出し → 要約（デック）→ バイライン・日付の行 → 大きなヒーロー画像の順。(2) 本文は狭い1カラムで、箱やカードを使わず、行間と余白だけで読ませる。(3) 小見出しは本文の流れの中に太字で置く（この記事では人物名＋引用が太字の小見出しになる）。(4) 画像には小さいキャプション／クレジットが付く。(5) 文末に「Text: …」のクレジット行があり、その後に関連記事への導線が続く。(6) 全体はモノクロームで、階層は色でなく書体と余白で作る。ロゴ・写真・文言そのものは採用しない。

**決めること**：
1. **切り替えは記事ページ（`/articles/[article-id]`）の中身だけ**。記事ハブ（`/articles`）は JCE-180／181 の niko and ... 式のまま変えない。`ArticleCard`（ハブの部品）とハブの一覧組み立て（`article-articles.ts`）には触らない。READ NEXT はハブのカードを流用せず、記事ページ専用の罫線リストで描く（部品の見た目を変えずに済ませるため）。
2. **ヘッダーは中央寄せの雑誌型にする**：タグ（英字・大文字・字間広め）を上置きし、見出しはセリフ体（`font-serif`）の大見出し、リードはデックとして中央に置き、その下に種別・日付・new バッジのメタ行を置く。パンくずは「ARTICLES へ戻る」小リンクに置き換える。
3. **ヒーローは本文カラムより広く取る**（最大1080px）。キャプション／クレジットは付けない — 写真はクレジット表記不要のライセンスで、撮影者名の記録が repo に無いため、書ける事実が無い（不変条件1）。
4. **本文カラムは約680px、行間は広く（2.05）**。小見出しは英字の小見出し（字間広め）を上に重ね、日本語をセリフ体の見出しにする二段のまま、積み重ね型に変える。統計バンドは箱のグリッドをやめ、上下の罫線で挟む帯にし、数字はディスプレイ書体にする。表とリストは罫線のみの様式を保ち、余白だけ広げる。
5. **出典ノートは箱をやめ、文末クレジット型にする**（罫線の上に小さい見出しと本文）。出典ノートの文面・数字・「計算値」の明記は一切変えない。生成ブロックのデータと文面にも触らない。
6. **色は記事の紙面パレット（#1c1c1c／#8f8f8f／#e6e6e6・白地）を維持する**（JCE-180 決定4の例外は継続）。サイト全体の他のページの様式には影響させない。

**やらないこと**：ハブの様式変更、記事の数字・文面・出典の変更、写真の差し替えや新規取得、VOGUE の素材（ロゴ・写真・文言）の複写、企業ページなど他ページへの波及。

## JCE-183 — 2026-12-03: 記事に分析チャートを追加する — 生成ブロックに3種の図を足し、週次記事と指標ダイジェストの数字を図でも読めるようにする

**背景**：運営者指示（2026-12-03 12:34）「記事に分析チャートを追加して分かりやすく」。JCE-180 の記事は統計バンド・表・リストだけで、推移や内訳の形が読めない。記事の数字はすべて生成コードが既存データから数えたものなので、同じ源泉から図も生成できる。

**実測**：指標データ（`src/data/indicators/`）は全15指標が時系列を持つ（月次82〜131点・四半期43点、2016年〜直近）。最新値しか無い指標は無く、系列を捏造する必要は無い。週次記事の集計（日別・種類別・業界別の件数）は `article-articles.ts` が既に計算している。

**決めること**：
1. **生成ブロックに3種のチャートを足す**（`src/types/article.ts`）：`bar-chart`（縦棒、区間は積み上げ可、凡例つき）、`row-chart`（横棒、1行1値、ラベルはリンク可）、`line-chart`（時系列1本、題と単位と最新値の表示文字列を持つ）。チャートの数字は表と同じ生成コードが同じ源泉から出し、テストが独立再計算で照合する。
2. **週次記事**：日別の表の直後に「日別×種類別の積み上げ棒」、業界別の表の直後に「業界別の横棒」を置く。どちらも件数は計算値で、注記は表の注記と同じ文面にする。
3. **指標ダイジェスト**：各グループの表の直後に、そのグループの指標すべての折れ線を置く。窓は月次＝直近24か月、四半期＝直近12四半期。注記に対象期間と出典（公表元名）を入れる。単位の違う指標を1枚に重ねない（軸を偽らないため、1指標1図）。
4. **描画はサーバー側の SVG を基本とし、文字は HTML で重ねる**：図形（棒・線）は SVG、ラベル・値は HTML テキストにする。viewBox の一括拡大縮小では 390px で文字が潰れるためで、チャートライブラリは足さない。色は JCE-182 の紙面パレットのグレー階調のみ（積み上げの区間も濃淡で分ける）。390px で横はみ出し・ラベルの欠けが無いことを監査する。
5. **数字と出典の流儀は変えない**：前年比など計算で出す値は使わず、公表値と件数（計算値）だけを図にする。記事本体の既存の数字・表・出典ノートは変更しない（指標ダイジェストの導入文に、図が付くことを一文だけ足す）。

**やらないこと**：単位の違う系列の重ね描き、最新値しか無い指標の捏造（実測で存在しなかった）、株価・バリュエーション系の図、チャートライブラリの追加、ハブと他ページへの波及。

## JCE-184 — 2026-12-04: 企業ページ冒頭の「業績の推移」チャートを四半期ごとにする — 累計の差分による単独四半期（計算値）、データの足りない会社は年次のまま

**背景**：運営者指示（2026-12-04 12:41）「ここのデータを四半期決算ごとにして」。冒頭カード（`company-snapshot.tsx` の TrendChart）のチャートは年次5期で、直近1〜2年の動きが見えない。四半期の累計値は既に保持している（第1・第3四半期は決算短信＝JCE-049、中間期は半期報告書＝JCE-045、通期は有価証券報告書）。

**実測**（2026-12-04、全3,970社）：`quarterlyEarnings` を持つのは893社（直近3期分・4,740件）、`interimFinancials` は2,159社。単位はすべて円で一致（四半期は百万円未満切り捨て）。単独四半期を累計の差分で出すと、末尾から連続する四半期（売上）が4つ以上ある会社は469社（8つ以上は323社、最大9）、そのうち純利益も全四半期そろうのは439社、一部欠け5社、皆無25社。四半期データの中で連結・単体の別が混在する会社が63社ある。

**決めること**：
1. **単独期間化して描く**（`src/lib/quarterly.ts` の `quarterlyTrend`）：第1四半期＝第1四半期累計そのもの、第2四半期＝中間期累計−第1四半期累計、第3四半期＝第3四半期累計−中間期累計、第4四半期＝通期−第3四半期累計。累計のまま並べると第4四半期だけが通期値で突出し、売上が急増したように誤読されるため、単独期間に直す。差分はすべて計算値で、カード内に算出方法を明記する。
2. **表示条件**：末尾から連続する単独四半期（売上）が4つ以上ある会社だけ四半期表示にし、直近の最大8四半期を描く。連結・単体の別が四半期データ内で混在する63社は、基礎の違う累計を差し引きしないため対象外（年次にフォールバック）。差分が負になる売上は異常値として欠け扱いにし、連続をそこで切る。
3. **年次とのトグルは付けない**：冒頭カード全体が財務セクション（#financials）へのリンクであり、対話要素を入れ子にできない。年次5期のグラフは財務セクション側に残るため、冒頭は四半期への置き換えとする（四半期が既定、条件を満たさない会社は従来の年次表示）。
4. **純利益の線は出せる点だけを結ぶ**：単独四半期の純利益を出せない四半期は点を打たない。25社のように全く出せない会社は棒だけのグラフにする（年次側の null の扱いと同じ）。
5. **帰属と注記**：カード内に「四半期ごとの値は計算値：決算短信（Powered by EDINET DB）・半期報告書・有価証券報告書の累計値からの差分（第1四半期は累計値そのもの）」と小さく明記する（JCE-049 の帰属表示と JCE-156 の集約方針に従い、注意書きの全文は /about#notes と四半期の動きセクションに置く）。

**やらないこと**：四半期データの新規収集（既存データの範囲でのみ出す）、財務セクションの5期グラフと四半期の動き（累計）セクションの変更、累計のままの四半期チャート、年次とのトグル、四半期データの無い会社への推定値の表示。

## JCE-185 — 2026-12-04: 漏斗計測イベントの追加（百科事典側）— learn_complete／prediction_set／article_to_diagnosis と、/premium 申込クリックへの begin_checkout

**背景**：運営者のサービス分析（2026-12-04、不足1「漏斗の計測」）と解決案1の実装仕様。週次レビューで漏斗が2週連続オールゼロ（フォーム回答0・体験完了0・有料0）と報告されながら、サイト内の診断→体験→申込の段は測れていなかった。計測基盤（GA4＋同意ガード、JCE-056）はあるが、百科事典側のイベントは `begin_checkout`（旧¥390経路のみ）と `encyclopedia_to_diagnosis`（業界ページの1か所のみ）の2つだけだった。

**実測**（2026-12-04、origin/main = JCE-184 時点のコード実読）：既存の `begin_checkout` の発火は `src/lib/plan.ts` の `startCheckout()` のみで、その唯一の呼び出し元は `premium-gate.tsx` の旧¥390購入ボタン。`PREMIUM_FEATURES_OPEN = true`（`src/lib/premium-open.ts`）の間 PremiumGate は子要素をそのまま返し、ボタンは描画されない。つまり現行の購入導線（¥1,100・/premium の Stripe 直接リンク）では `begin_checkout` は発火しておらず、イベント名を再利用しても旧経路と混ざらない。学習（レッスン完了）と予測（記録の確定）には計測イベントが無く、記事ページ（/articles 配下）には診断へのリンク自体が無かった。

**決めること**：
1. **イベントは名前だけ**（JCE-056 の不変条件を維持）：`TrackedEvent` に `learn_complete`、`prediction_set`、`article_to_diagnosis` を追加する。会社名・レッスン名・金額・回答などは一切載せない。同意なしでは送られない既存ガードの設計は変えない。
2. **`learn_complete`**：レッスンの全問に答え、進捗記録（microProgress の lessons）に完了が初めて立つ瞬間に1回だけ送る（`lesson-player.tsx` の `recordMicroLessonDone` 呼び出し箇所）。再訪・復習では送らない。
3. **`prediction_set`**：予測パネルで記録が実際に保存された直後に1回だけ送る（`prediction-panel.tsx`、`recordPrediction` が追加に成功した場合のみ）。
4. **`article_to_diagnosis`**：記事ページの末尾（出典と数え方の後、READ NEXT の前）に企業タイプ診断へのリンクを1つ置き、そのクリックで送る（`article-view.tsx`、`TrackedLink` の流用）。発火はクリック単位、集計は GA4 のユーザー単位を正とする（解決案1の規律）。
5. **`begin_checkout` の再利用**：/premium の申込リンク（Stripe 直接リンク）のクリックに付ける（`TrackedLink` の流用）。週次台帳では 2026-12-05 を基点とし、それ以前の同イベントは旧経路の残存として扱う。S5 は到達（/premium ページビュー）とクリック（begin_checkout）の2段階で記録する。

**やらないこと**：診断サイト側のイベント追加（別 repo の作業として分ける）、GA4 のキーイベント指定・漏斗レポート・保持期間の変更（運営側の管理作業）、UTM の付与（運用側の作業）、beta-offer など /premium 以外の申込リンクへの計測追加、イベントへのパラメータ追加。

## JCE-186 — 2026-11-29: 未公開プールの確定リスト化と機械層47社の注記つき公開（公開は2026-12-04）

**採番の経緯**：この記録は当初 JCE-166 として 2026-11-29 に用意されたが、push の承認カード時間切れで未公開のまま残り、その間に JCE-166 は現行 main の別の決定（財務更新の欠陥修正）に使われた。2026-12-04 の運営者指示（「3888社の登録を進めてください」）で公開を再開するにあたりブランチ側で JCE-185 へ振り直したが、同日 main に PR #218 で JCE-185（漏斗計測イベントの追加）が先に記録されたため、公開時に JCE-186 へ再振り直してここに置く。内容は 2026-11-29 時点の記録のまま。

運営者指示（2026-11-29「日本企業百科事典の方で残っているのをやって」）の継続作業。未公開プール478社（needs-attention 291＋figures-only 187）を、注記の決定的キーワード分類と実フィールド実測で層別し、確定リストを登録系 goal の hidden_files（unpublished-pool-2026-11-29.json／.md）に保存した。運営者判断の保留は、figures-only 187社（現行EDINETコードリストに無い旧上場、公開可否はポリシー判断）、継続企業の前提に触れる58社、FAITHFUL-NULL 15社、運営者除外の chordia-therapeutics 1社。

**株式分割の定型文（3社）**：basic・dreamarts・nihon-office-automation-reseach は、注記が株式分割の事実と定型の確認文だけで、財務に1株当たり指標は含まれない。2026-11-27のバッチと同じ手順で定型文を除去し、注記つき公開した。

**後発事象（44社）**：有報の【重要な後発事象】等で予定日が過ぎ、実行が有報からは分からない注記56社について、EDINETの日次索引（2026-01-15〜2026-11-29、対象55社で648件）から提出後の書類を特定し、決定的な書類の本文で実行・効力発生・成立を確認できた44社の注記を事実のみに書き換えて注記つき公開した。裏付けは半期報告書・臨時報告書・公開買付報告書・有価証券報告書（マニーの第67期）による。くふうカンパニーホールディングスは、半期報告書（S100Y466）の企業結合注記で取得した議決権比率が当初公表の45.3％から47.4％に変わっていたため、書き換えは実績値の47.4％で記録した。三菱マテリアル（吸収分割の効力発生日が2027年2月1日に変更）とエスクロー・エージェント・ジャパン（事業譲受の基本合意が解除）は予定どおりの実行ではないため公開しない。確認できなかった8社（公開買付期間中のアイビーシー・カチタス・森組ほか charm-care・first-corporation・fujikura-composites・nittoku・temona）、部分解決の chieru（特別調査委員会の注記2件が未解決）、登録が第何期の数値に基づくかの確認が別途必要な jesco-holdings は保留のまま。

**ゲート**：47社とも、公開と同じ検査（checkCompany を published として適用）で problems 0、注記の正典パターン3種のヒット0、財務の空欄なしを実測した。公開企業数は 3,492 → 3,539 社。

**残件（確定リストの層別）**：抽出欠落14社（横断実測では workforce が null 5社・shareFacts が null 11社・financials の employees が欠ける年度のある会社9社）はパイプライン実装が必要な残件。ほかに分類見直し4社、複合保留60社、有報内の不整合15社、個別確認65社が残る。

## JCE-187 — 2026-12-04: 分類見直し4社の解決と後発事象2社・分類是正1社の公開（JCE-186 の次バッチ、公開は2026-12-04）

2026-12-04 の運営者指示（「3888社の登録を進めてください」）の引き継ぎ作業。前任実行の最終報告が届かなかったため、記録ファイルと本番から再実測した: 本番掲載は **3,492社**（サイトマップの企業URL数で実測）。JCE-186 の47社バッチはブランチ `feature/pool-release-v3` に準備完了のまま **未公開**（push の承認カード時間切れが当該バッチの push であったことを、リモートブランチ不在と released-with-notes.json の本番側 1,307 件で切り分け済み）。本バッチは v3 の上に積む `feature/pool-release-v4` として準備し、push は時間切れした操作の再試行にあたるため運営者の明示指示を待った。同日 18:32 の運営者指示（「v3・v4のpushを再開して（3,545社まで公開）」）と 18:45 の確認を受け、JCE-186 と本バッチを公開した。

**分類見直し（C-CLASSIFICATION 4社）の再調査**: 前任で調査子エージェントがエラーとなり未完だった層を再実施した（詳細は登録系 goal の hidden_files/resolution-2026-12-04/c-classification.md）。
- a-one-seimitsu（6156）: INDUSTRY_IDS に machinery が既にあり（2026-10-02 に同社のために追加）、公開済みの同業 TSUGAMI・OKUMA・DMG森精機はいずれも machinery を primary とする。陳腐化した electronics から machinery へ是正し、注記を解消して published へ昇格。
- abhotel（6565）: ホテル専業の公開済み5社（ホテル、ニューグランド・京都ホテル・ロイヤルホテル・ワシントンホテル・グリーンランドリゾート）がすべて entertainment を primary とし、宿泊の区分追加はタクソノミー方針として先送りされている。分類は慣行どおり entertainment で確定し、注記を解消して published へ昇格。
- toho-9602（東宝）: RELATIONSHIP_KINDS に other-affiliated-company・subsidiary 等の資本関係の値が追加済みで、注記の指摘した欠落は解消していた。未登録だった2リンクを有報【関係会社の状況】の分類どおり登録（阪急阪神ホールディングス = other-affiliated-company、スバル興業 = subsidiary）し、注記を解消して published へ昇格。
- ab-and-company（9251）: **保留継続**。理美容の生活サービス区分の追加は運営者決定事項（前例: funeral-memorial は2026-10-15 の運営者決定で追加）で、公開済みの同業先例が無く、売上の大半が施術サービスである以上 retail のままの公開は分類の誤りの固定になる。recruit-holdings への supplier リンクの可否も未決。

**後発事象の残り（A-SUBSEQUENT）**: 一次資料で確定した2社を注記つき公開に収載。jesco-holdings（1434）は第57期有価証券報告書（S100ZJE1）で登録の出典をフィールドごとに確定し、注記を事実のみに書き換え。katitas（8919）は公開買付報告書（S100ZM4D、2026-12-04提出）で公開買付けの成立（所有割合90.13％）を確認し、注記を事実のみに書き換えた（完全子会社化の完了とは書いていない）。なお未確認8社と、予定どおりでない実行2社（三菱マテリアル・エスクロー・エージェント・ジャパン）は従来判断を維持する。

**分類是正（B-EXTRACTION から）**: makino-milling-machine（6135、牧野フライス製作所）は抽出欠落が無く、注記は公開買付け不実施の事実のみ。正典パターンに触れる2箇所（「取得できない」「エントリーは…作成した」）を意味を変えずに整え、注記つき公開に収載した。acmos は連結子会社の吸収合併（2026年10月1日予定）の実行確認が一次資料で取れておらず、転記だけでは解けないため次バッチ送りにしない（保留継続）。

**ゲート**: 対象6社とも content:validate-file 合格。公開と同じ検査（checkCompany を published として適用）で problems 0。tests/release.test.ts は10件全合格（JCE-057 の正典パターンを含む）。ブランチ上の公開企業数は 3,545社（本番3,492 + v3 の47 + 本バッチ6）。全スイートの権威ゲートは公開時の PR の CI とする（ローカルの全社テストは Node ヒープ上限のため、この VM では NODE_OPTIONS=--max-old-space-size=5120 と TMPDIR の指定が必要なことを実測した）。

**残件の確定内訳（プール478社）**: 運営者判断の保留261社（HOLD-FO 187・HOLD-GC 58・HOLD-FAITHFUL-NULL 15・HOLD-OPERATOR 1）に ab-and-company 1社（タクソノミー判断）を加えた262社。作業層の残りは、後発事象の未確認8社＋従来判断維持2社、抽出欠落の残件（abc-mart・aiai-group は抽出器修正＋EDINET再取得、金融4社は系統図の人手転記、沿革表5社は原本PDF目視、acmos は合併実行の一次確認、tryt は上場状態の一次確認が先）、複合保留60社、有報内の不整合15社、個別確認65社。作業層が全て解けても上限は3,709社で、3,888社は運営者判断の保留からの公開判断なしには到達しない。数合わせの登録はしない。

## JCE-188 — 2026-12-04: 初回3分コースの百科事典側 — トップの主導線を診断1本にし、企業ページにコースの道案内と course_complete を足す

**背景**：運営者のサービス分析（2026-12-04、不足2「初回体験が3入口並列」）と解決案2。トップページでは分析訓練／DISCOVER／企業タイプ診断の3入口が並列で、初回訪問者の主ボタンが1つに定まらなかった。コースの材料（診断16問・結果の企業ページ・3つの問い・予測）は既に揃っており、足りないのは「診断 → 1社の3つの問い → 予測1つ」という一本の道と、その道を示す表示だけだった。不足1の計測（JCE-185／診断側 CTS-051）は同日完了済みで、コースの開始（diagnosis_start）と企業到達（diagnosis_to_company）は既存イベントで取れる。

**決めること**：
1. **トップの主ボタンは1つ**：初回コースの入口として「企業タイプ診断ではじめる（3分）」を分析訓練・DISCOVERより上に置く。分析訓練と DISCOVER は削除せず、その下の「ほかの入口」として残す（リピーターの入口は変えない）。従来の企業タイプ診断の行は、コースの入口と二重になるため置かない。
2. **コースの目印はブラウザ内だけ**：コース開始ボタンのクリックで、開始時刻だけを持つ目印を localStorage（キー `first-course`、`src/lib/storage/` 経由）に立てる。診断の回答・結果は百科事典側に一切渡らない（不変条件6の原則どおり、送るのは何もない）。目印は外部送信しない。
3. **企業ページの道案内帯**：表示条件は (a) 診断サイト（shindan.kigyo-hyakka.com）からの遷移（referrer のオリジン一致のみを見る）、または (b) 目印があり未完走、のどちらか。通常訪問には一切出さない。表示はページ冒頭の細い帯1枚だけ：コースの途中であることと残りの歩、「3つの問い」（「この会社の今」＝企業レポート）へのリンク、予測パネル（#prediction）への誘導リンク。サーバー側では描かず、ブラウザの状態だけで出し分ける。
4. **course_complete**：`TrackedEvent` に `course_complete` を追加（名前のみ、JCE-056 の同意ガードの内側）。発火は「目印がある状態で予測が保存された瞬間」に1回だけ（prediction-panel.tsx、JCE-185 の prediction_set と同じ保存箇所）。完走時に目印へ完了時刻を書き、再送と帯の再表示を止める。referrer だけで来た訪問（目印なし）は完走イベントの対象にしない（開始をこのサイトで確認できていないため）。JCE-185 の prediction_set は変更しない。
5. **対になる診断側の変更**：診断の結果画面の主導線を産業ページから企業ページへ変える変更は、診断サイト側の CTS として別に行う（本記録は百科事典側のみ）。コースの完走率は course_complete ÷ diagnosis_start で読み、学習βの判定（旧定義）には使わない（解決案2 §4）。

**やらないこと**：新機能・コース専用ページの新設、診断の問題変更、価格・プレミアムの公開範囲の変更（レポートがプレミアム範囲であることは現行のまま。帯の「3つの問い」リンクの着地も現行どおりレポート）、トップの他入口の削除、3つの問いの「読んだ」の計測（イベントを増やさない）。

## JCE-189 — 2026-12-04: D-COMPLEX 5社と E-OTHER 10社の注記つき公開（v5バッチ、push 前）

**背景**：運営者指示（2026-12-04「3888社の登録を進めてください」）の継続作業。v3（47社）・v4（6社）は同日公開済みで本番掲載 3,545社。前任の v5 準備実行が途中で止まり、15社の注記書き換えと released-with-notes.json への追加が未コミットのままブランチ `feature/pool-release-v5` に残っていた。本作業はその残りを検証し、準備を完了させた。push は行わず、公開は運営者の明示指示を待つ。

**対象15社**：D-COMPLEX 5社（cota 4923・ecology-and-combustion 6225・jrc 6224・kusurinomadoguchi 5592・smaregi 4431）と E-OTHER 10社（cypress-holdings 428A・elements 5246・inuneko-seikatsu 556A・mitsuboshi 5820・scat 3974・systemexe 548A・to-books 500A・usonar 431A・watahan-and-co 3199・wellness-communications 366A）。
- 共通の注記テーマは株式分割の取扱いと決算期後の出来事（後発事象）。各社の登録は有報の決算期末現在の構成で行っており、期後の分割・合併・商号変更・セグメント名称変更は反映していない旨を、事実として注記に残す。
- 注記の書き換え：JCE-057 の正典パターン（公開ページに編集者の作業言語を置かない）に触れる「人の確認が必要です」等の文言を、JCE-186・JCE-187 と同じ方法で事実のみの文言に整えた。数字・日付・事実の変更は一切なし（全15社の差分は注記46行の書き換えのみ）。
- 個別の留意点：kusurinomadoguchi（種類株式の整理：2026年4月30日現在は普通株式のみ）、inuneko-seikatsu（第80期の決算訂正を反映した前期値で登録）、smaregi（2026年3月の吸収合併とカンパニー制移行は期後のため登録は2026年2月28日現在）、watahan-and-co（2026年4月1日の吸収合併は期後のため登録は2026年3月期の区分）。

**ゲート**：対象15社とも content:validate-file 合格。tests/release.test.ts 10件全合格（JCE-057 の正典パターンを含み、checkCompany を published として適用した problems 0 を含む）。ブランチ上の公開企業数は 3,560社（本番3,545 + 本バッチ15。published 状態 2,188社 + 注記つき公開リスト 1,372社で実測）。tsc は src/assets/industries/stages の画像モジュール欠落（transportation-*.jpg 等）で当該ファイルのみ既存エラーを出すが、本変更の範囲外で main にも存在するため、権威ゲートは公開時の PR の CI とする。

**残件**：公開されれば 3,560社、目標まで残り328社。作業層の残りは149社（A-SUBSEQUENT 未確認8＋従来判断維持2、B残件13、D-COMPLEX 55、E-DISCREPANCY 15、E-OTHER 55、ab-and-company 1はタクソノミー判断で保留）。作業層が全て解けても上限は3,709社で、3,888社は運営者判断の保留261社（HOLD-FO 187・HOLD-GC 58・HOLD-FAITHFUL-NULL 15・HOLD-OPERATOR 1）からの公開判断なしには到達しない。数合わせの登録はしない。

## JCE-189 — 2026-12-04: レポート冒頭の無料体験 — JCE-171 への明示的な例外として、第1章だけを1ブラウザ1社まで無料で開く

**背景**：運営者のサービス分析（2026-12-04、不足3「プレミアムに『試してから買う』が無い」）と解決案3。/premium は説明文と静止画だけで、実際に触れる体験が無かった。あわせて、JCE-188 の初回3分コースの第3歩「3つの問いを読む」は、3つの問い（「この会社の今」）が企業レポートの中にあり、レポート全体が JCE-171 でプレミアム専用のため、無料のコース参加者には通れない問題が実装時に判明した。運営者は 2026-12-04 に「不足3で一緒に解く」「無料範囲は第1章まで」を承認した。

**決めること**：
1. **JCE-171 への例外**：レポート第1章「企業概要と要点」（会社の説明・主要指標カード・「この会社の今」全文）だけを、未加入でも無料で開ける「冒頭体験」とする。第2章以降（業績の推移・事業と地域の構成・業界の中での位置・5観点の分析・出典とデータの来歴）は従来どおりプレミアムの範囲で、体験では目次と章タイトルだけを残し、内容の場所に「この先はプレミアムで開きます」の案内を置く。予測と答え合わせの章は現行どおり無料のまま体験でも表示する。印刷・PDFボタンと印刷用ページへのリンクは体験では出さない（印刷用ページ自体は従来どおり ReportGate の内側で、体験の対象にしない）。
2. **体験は1ブラウザにつき1社**：記録は localStorage（キー `report-preview`、`src/lib/storage/` 経由）に会社IDと開いた時刻だけを保持する。診断の回答・結果は保持しない。枠を使うのは、意図の合図がある場合だけ：(a) 初回コースの目印（`first-course`）がある、(b) 診断サイトからの遷移（referrer のオリジン一致のみを見る）、(c) 自サイトの /premium からの遷移、(d) URL の `preview` パラメータ、または /premium の導線クリックで立てた意図の印（同じキーに保持）。既に別の会社で枠を使っているブラウザが他の会社のレポートを開くと、体験は使えず従来どおり /premium へ案内し、案内文に「無料体験は1社まで」の一文を足す。加入者（権利あり）の表示は一切変えない。
3. **割り切り（§2.3）**：1社の制限はブラウザ単位の表示制御であり、現行のゲート全体（静的配信＋表示切替）と同じ前提に立つ。ブラウザを変えれば別ブラウザとして数える。サーバーで厳密に数える仕組みは作らない。これは抜け道を塞ぐためではなく「買う前に中身を1社分確かめられる」ための体験であり、制限の厳密さより体験の明快さを取る。体験で開くのは、無料の企業ページに既にある印字値とその文章化（意味の層）だけで、分析レイヤーの分布・順位などの計算値の核は第2章以降に残る。
4. **report_preview_open**：`TrackedEvent` に `report_preview_open` を追加（名前のみ、JCE-056 の同意ガードの内側）。発火は「体験枠をその会社で初めて確保し、第1章が実際に表示されたとき」に1回だけ。体験→申込は既存の begin_checkout と並べて読む。学習βの判定（旧定義）には使わない（解決案3 §4）。
5. **/premium の導線**：「まず1社、無料で読む」の一節と企業一覧（/companies）への導線を置く（クリックで意図の印を立てる）。枠を使い切ったブラウザでは、その旨と申込への導線に切り替える。機能比較表の企業レポートの行の無料側は、実態に合わせて「1社・第1章のみ無料体験」とする。

**やらないこと**：第2章以降の無料化、分析レイヤーの開放範囲の変更（JCE-075 の開放状態は不変更）、価格・プラン構成の変更、体験回数をサーバーで厳密に管理する仕組みの新設、レポートの内容・文章生成の変更（既存の「この会社の今」をそのまま使う）、印刷用ページへの体験の適用。

**修正（2026-12-04、本番不具合）**：本番の実機通し確認で、初回コース経由でも /premium の導線経由でも、レポートを開くと無料体験が開かずゲート画面から /premium へ遷移してしまう不具合が判明した。体験枠の確保（会社を選ぶ操作）の記録自体は残っていた。原因は `ReportGate`（`src/components/company/analysis-gate.tsx`）の `previewCompanyIdFromPath` の正規表現が末尾スラッシュ無しのパス（`…/report` で終端）にしか一致しなかったこと。本サイトは `trailingSlash: true` のため、本番の URL は `/companies/<会社>/report/` で、`usePathname()` が返すパスにも末尾スラッシュが付く。そのため会社IDが常に null になり、意図の合図や確保済みの記録があっても判定は毎回 "closed"（2社目で出るはずの「無料体験は1社まで」の "spent" にもならなかったことが傍証）になって /premium へ送られていた。修正：正規表現を末尾スラッシュ有り・無しの両対応（`/report\/?$`）にし、印刷用ページ（`…/report/print/`）が一致しないことは維持した。同関数は export し、`tests/report-gate.test.ts` に末尾スラッシュ付きパスで会社IDが取れることの回帰テストを追加した。判定・体験の範囲・割り切りはいずれも不変更で、番号は新しく採らない。
なお、この無料体験の JCE-189 エントリは、pool-release-v5 の作業（PR #224）が同番号を別の内容（D-COMPLEX 5社と E-OTHER 10社の注記つき公開）に使って末尾エントリを置き換えたため main から消えていた。本修正では元のエントリをここに復元し、その末尾に本修正を追記した。JCE-189 の番号が2つの内容を指す状態の整理（どちらかを採番し直すか）は運営者の判断に委ねる。

## JCE-190 — 2026-12-04: E-OTHER 12社の解決 — 注記つき公開10社と published 昇格2社（v6バッチ）

2026-12-04 の運営者指示（22:35「進めて」）により、作業で解ける層をバッチ単位で継続する第1弾。調査の詳細は登録系 goal の hidden_files/resolution-2026-12-04/wave2/eother-1.md。

- **注記つき公開10社**: aeon-fantasy（4343、親会社の被所有割合と所有株式数割合の印字を節名つきで併記する事実のみの注記に書換え）、ain-holdings（9627、クラフト子会社化と NSSK-WW 取得は有報で別々の出来事として記載されている事実のみ）、akasaka-diesels（6022、関連会社1社の名称が有報のどこにも記載されていない事実のみ）、hasegawa（8230、2026年4月1日付の事業部新設と登録基準日の事実のみ）、itoham-yonekyu-holdings（2296、連結子会社の決算期変更による15か月連結の事実。重複2注記を同一文に統一）、jsh（150A、期末後の別荘開業と、所在地の印字が節により異なる事実の併記）、mie-kotsu-group-holdings（3232、連結子会社の解散決定と時期が有報に記載されていない事実）、nikon（7731、税引前利益の行が XBRL に無く5年表で空欄である事実。profit の空欄は公開検査の対象外で published に先例あり）、nissan-securities-group（8705、資本関係の区分は追加済みだが相手が全て未登録の非上場社のためリンク化できず、資本関係の事実のみを注記に残す）、silver-life（9262、連結初年度で財務数値が提出会社個別の経営指標等による事実のみ）。
- **published 昇格2社**: oriental-land（4661、major-shareholder（JCE-035）の追加でタクソノミー不足が解消。keisei-electric-railway への major-shareholder リンクを登録し注記を解消）、rheon-automatic-machinery（6272、疑義のある米国分金額は登録値・本文のいずれにも使われておらず、現エントリーの障害にならないため注記を解消）。
- **保留継続**: nomura-holdings（注記23の原本転記が必要な抽出欠落）、oki-electric-industry（事業統合の実施確認が一次資料の本文待ち）、sumitomo-bakelite（株式取得の実施確認が一次資料の本文待ち）。
- **ゲート**: 対象12社とも content:validate-file 合格。tests/release.test.ts 10件全合格。ブランチ上の公開企業数は 3,572社（本番3,560 + 本バッチ12）。全スイートの権威ゲートは公開時の PR の CI とする。

## JCE-191 — 2026-12-04: E-OTHER 9社と抽出欠落2社の解決 — 注記つき公開7社・published 昇格4社（v7バッチ）

運営者指示（2026-12-04 22:35「進めて」）による作業層の継続公開、第2弾。調査の詳細は登録系 goal の hidden_files/resolution-2026-12-04/wave2/eother-4.md と b-extractor.md。

- **注記つき公開7社**: taiheiyo-cement（5233、トクヤマからの事業譲受が2026年10月1日に実行済みの事実）、teijin（3401、帝人フロンティアと旭化成アドバンスの経営統合が2026年10月1日に完了した事実）、umios（1333、Umiosロジ株式の51％譲渡が2026年9月1日に完了した事実）、valor-holdings（9956、コーナン商事のアレンザホールディングスへの公開買付けが成立し共同運営に帰着した事実）、workman（7564、資本関係の区分は追加済みだが相手企業が全て未登録のためリンク化できず、資本関係の事実のみを注記に残す）、yokogawa-bridge-holdings（5911、報告セグメント変更と前期数値の組替の事実）、aiai-group（6557、提出会社の従業員数が有報で「－」（従業員なしの純粋持株会社）と確定し workforce の null は正しい状態。第7期が決算期変更で15か月間である事実は financials の注記に印字どおり転記済みで、status 注記はその事実のみに書き換え）。
- **published 昇格4社**: yamaguchi-financial-group（8418、dream-incubator への affiliate リンク登録で解消）、zenrin（9474、特定投資株式の個別額4件が有報原本と一致することを原典で確認し解消）、zero（9028、sbs-holdings への other-affiliated-company リンク登録で解消。割合は最新有報の20.5％）、abc-mart（2670、従業員数5年分（5,974／6,120／6,261／9,075／9,101）を有報 S100Y5F0 の XBRL 再取得で印字一致を確認して補い、欠落の注記を解消。原因は旧抽出器の接尾辞必須フィルタで、現行抽出器では修正済み）。
- **保留継続**: totetsu-kogyo（1835、本部再編の実施を示す一次資料が存在しない）。
- **ゲート**: 対象11社とも content:validate-file 合格。tests/release.test.ts 10件全合格。ブランチ上の公開企業数は 3,583社（本番見込み3,572 + 本バッチ11）。全スイートの権威ゲートは公開時の PR の CI とする。

## JCE-192 — 2026-12-04: 学習の復習基盤 — 間隔の拡張・概念単位の定着・バリエーション再出題・解き直しループ・段階ヒント

**背景**：運営者指示（2026-12-04 22:56「Duolingoレベルで復習ができたりセクターごとに学ぶことを決めて何度も復習で定着させたりと詳細にして学習量を増やしてください」）を受けて作られた詳細設計（学習サービス_詳細設計_復習とセクター別学習_2026-12-04.md）のフェーズ1。現行の復習は間隔が21日で頭打ちし、状態は問題単位のみで「読み方が定着した」が見えず、再出題は同一問題の繰り返しで、間違いの学習は翌日の再会だけだった。運営者は同日23:10に「反映して」と設計の実装を指示した。番号は、当初 JCE-190 として書き始めたが、並行する登録バッチ（pool-release-v6）が同番号を先に main へ入れたため、後着のこちらを採番し直した（JCE-189 の番号衝突と同じ扱い。当初 190 → 191 とずらしたが、191 も v7 バッチが先に main へ入れたため、最終的に JCE-192）。

**決めること**：
1. **間隔列の拡張**：`REVIEW_INTERVALS_DAYS` を [1, 3, 7, 21] から **[1, 3, 7, 21, 45, 90] 日**へ。不正解は stage 0 固定をやめ **−2段＋翌日再会**に緩和する。遅れて正解しても罰しない（従来どおり）。
2. **段階ヒント**：問題ごとに最大3段の設計のうち、型で作れる **1段目（見る場所）と2段目（比べ方）**を kind 別の型文で実装する（`src/lib/review-hints.ts`、一般的な読み方のみで会社事実も答えも書かない）。ヒント使用時の正解は **stage 据え置き・間隔半分（切り上げ、最小1日）**。ヒントを開くことに表示上のペナルティは置かない。3段目（関係の言語化）は型文が要るため後続フェーズ。
3. **概念単位の状態**：`microProgress.concepts` を新設し、kind→概念の対応表（11概念、著述問題はID単位で対応）を `src/lib/review-concepts.ts` に固定する。状態は件数・日付・会社IDの事実のみ。**定着**の判定は設計どおり：(a) 正解が2社以上（著述のみの概念は異なる著述2問以上）、(b) 正解が2日以上にまたがる、(c) その概念の問題のいずれかが stage 3（21日間隔）以上に到達、または通算5回正解で直近3連勝。表示は訓練の記録の「読み方の定着」に、概念ごとの状態と事実カウントだけを出す。**定着は学習者自身の習熟の事実であり、企業へのスコア・格付けではない**。概念をまたいだ合成スコアは作らない（JCE-083の継承）。
4. **バリエーション優先の再出題**：復習は「概念のキュー＋素材はプールから供給」に変える。束ねられなかった生成プールと著述問題を `/review-pool.json`（kind ごとに上限10問、分類の分散つき）として配信し、セッションビルダー（`src/lib/review-session.ts`）が、stage 1〜3 の期限到来問題には同じ概念の別バリエーション（別会社優先）を当てる。同一問題を出すのは、初回の翌日（stage 0）、stage 4 以上（保持の確認）、および一度バリエーションが代わりに出た問題（`ReviewState.sub` で交互にする）。代役の供給では、約3回に1回は元の会社と違う分類の会社を優先する（設計 §2.5 の転移学習の運用化）。
5. **セッションの組み立て**：1セッション **最大10問**（残りは事実だけを示し、同日に追加セッションも選べる）。並びは期限の古い順を骨格に、同じ概念を連続させず、同じ kind を3問連続させないインターリービング。間違えたら、解説の直後に同じ概念の **やさしいバリエーション**（著述問題→易しい kind→別会社の順で選ぶ）を1問挟み、**末尾で元の問題をもう一度**出す（解き直しループ）。末尾の正解は間隔も概念の集計も動かさない（freeze として記録）。
6. **提示順**：学習ホーム「今日の訓練」の並びを **復習→次のレッスン→今日の1問** に変える（設計 §1.6 で採用した唯一の提示順の変更）。
7. **計測**：`review_session_complete`／`concept_mastered`／`variation_served` を `TrackedEvent` に追加する。いずれも **名前のみ**（JCE-056 の規則が勝つため、設計 §5.2 の「conceptId のみ付ける」は値を持たない形に読み替えた。個人を特定する値・企業の評価は従来どおり送らない）。`track_start`／`track_complete` はフェーズ3で追加する。
8. **移行**：既存の `microProgress`（answers／lessons／review）はそのまま読み、concepts は無い記録では空として読む。stage の値は新しい間隔列でもそのまま意味を持つ（0〜3 は従来と同じ段）。移行で失われる状態はないことをテストで担保する。

**やらないこと**：リーグ・ハート制・日次ストリーク・ポイントの通貨化（JCE-082 の不採用を維持）、新しいプレイヤーの新設（現行プレイヤーにヒントと解き直しを足す）、レベル0（お店の段。運営者確認待ちのまま着手しない）、セクタートラック（フェーズ3で別途記録）。

## JCE-193 — 2026-12-05: 所有できる連絡先の百科事典側 — 予測直後とレッスン完了時に、任意・メールアドレスだけの登録導線を置く

**背景**：運営者のサービス分析（2026-12-04、不足4「所有できる連絡先がほぼゼロ」）と解決案4。診断の回答・学習の進捗・予測はすべてブラウザ内に留まる設計で、再訪を促す手段がメール1本も無かった。運営者は 2026-12-05 に受け皿を「Google フォームで実装して」と承認した。受け皿は新規に作らず、既存の Google フォーム（「日本企業百科事典｜お知らせの登録」）と、決算定期便の原稿パイプライン（JCE-086、原稿は自動・送信は手動、宛先は git 管理外）の流儀に乗せる。自動送信と新しい個人情報の保管庫は作らない。

**決めること**：
1. **地点②（予測を置いた直後）**：企業ページの予測パネルで、その会社の予測が記録されている場合に限り、「この会社の決算が出たらメールで知らせる」登録への小さな導線を出す（記録の表示と並ぶため、保存が成功した直後から見える）。予測を置いていない人には出さず、パネルの通常表示は変えない。リンク先はフォームの事前入力つき URL で、用途「決算が出たら知らせる」と、その会社の正式名称（`officialName`）をあらかじめ入れる。予測の内容（向き・基準期）はフォームに渡さない。予測パネルは企業レポート内でも使われており、導線はそちらでも同じ条件で出る（地点②の条件は「その会社の予測が記録されていること」であって、置かれたページではないため）。
2. **地点③（レッスン完了時）**：レッスンの完了画面の中に、「続きのレッスンと復習のタイミングをメールで知らせる」登録への小さな導線を出す。リンク先は用途「学習の続きを知らせる」を事前入力したフォーム URL。復習セッションの完了画面には出さない（地点③はレッスン完了の場と設計で固定されているため）。
3. **フォームと受け渡し**：フォーム URL・設問の entry ID・用途の文言は `src/lib/contact-signup.ts` に一元化する（用途の文言はフォーム側の選択肢そのままを渡す）。サイト側ではメールアドレスを一切集めず・保存しない。受け取った回答は運営者が週次で確認し、宛先リスト（git 管理外、JCE-086 の recipients.csv の流儀、用途つき）へ手で移す。送信は従来どおり人が原稿を確認してから行い、自動送信はしない。
4. **contact_given**：`TrackedEvent` に `contact_given` を追加（名前のみ、地点は区別しない、JCE-056 の同意ガードの内側）。**割り切り**：Google フォームの送信完了は自サイトからは観測できないため、イベントはフォームへ進むクリックの時点で送る（設計書 §4 の「送信完了の画面に到達した時点で送る」は、観測できない以上この形に読み替える）。登録の正の数字はフォームの回答数であり、`contact_given` は導線の効きを読むための補助の数字に留める。地点別の内訳もフォーム回答で見る。学習βの判定（旧定義）には使わない。
5. **/privacy への1節追加**：新しい節「お知らせの登録（フォームで登録した場合のみ）」に、集めるもの（メールアドレスのみ。用途②では対象の会社名も）、目的（3用途：診断結果の受け取り・予測した会社の決算のお知らせ・学習の続きのお知らせ）、保管（宛先の一覧は運営者の手元のみ、git には含めない）、削除（連絡を受けたら宛先の一覧から外す）を書く。あわせて改定日を 2026年12月5日に更新した。診断側の /privacy への同節追加は地点①と対になる診断側の作業（CTS）で行う。

**やらないこと**：自動送信の仕組みの新設、個人情報の新しい保管庫（D1 の新テーブル等）の新設、登録の必須化・体験の入口へのログインや登録の挟み込み、用途②の通知を決算の解釈・推奨・スコアに広げること、用途②を登録した会社以外の決算通知に広げること、アカウント方式（JCE-173）への連絡先の寄せ（宛先が貯まって同期や自動化が要る段階で再検討する）。

**対になる作業**：地点①（診断の結果画面への導線）と診断サイトの /privacy への1節追加は、診断サイト側の CTS として別作業で行う。本エントリは百科事典側（地点②③＋ /privacy）の記録である。

## JCE-194 — 2026-12-04: E-OTHER 18社の解決 — 注記つき公開18社（うち市場変更・英訳名の是正2社、関連リンク追加1社）（v8バッチ）

運営者指示（2026-12-04 22:35「進めて」）による作業層の継続公開、第3弾。調査の詳細は登録系 goal の hidden_files/resolution-2026-12-04/wave2/eother-2.md と eother-3.md。採番は、当初 JCE-192 としたが、並行する学習の復習基盤が同番号を先に main へ入れたため JCE-193 へ振り直し、さらに並行する連絡先の登録導線が JCE-193 を先に main へ入れたため、最終的に JCE-194 へ振り直した（番号衝突の扱いは JCE-189・JCE-192 と同じ）。

- **注記つき公開18社**: cellsource（4880、独占販売契約の期間満了と半期報告書の記載の事実）、celsys（3663、株式分割の算定と子会社の記載の所在の事実）、daiwa-house-industry（1925、連結子会社の商号変更が2026年10月1日に実施された事実）、ekitan-and-co（3646、2026年4月7日付のスタンダード市場への市場変更の事実。**listings の市場区分をグロース市場からスタンダード市場へ是正**）、mammy-mart-holding（9823、英訳名の変更が株主総会で可決された事実。**nameEn を「Mami-mart Holdings Corporation」へ是正**）、mitsubishi-paper-mills（3864、品質不適切事案と再発防止の取組みの事実）、nakanippon-casting（6439、タイ子会社の解散決議・清算手続き中・連結除外の事実）、nulab（5033、海外子会社2社の清算手続きの進行の事実）、obayashi（1802、Multiplex 取得が2026年10月30日に実行された事実）、premier-anti-aging（4934、上海子会社の解散・清算の決定の事実）、super-tool（5990、環境関連事業の撤退方針と受注済み案件の施工の事実）、tokuyama（4043、セメント・固化材事業の譲渡が2026年10月1日に実行された事実）、aichi-financial-group（7389、経営統合の基本合意が2026年9月に解消された事実と退職給付信託返還益の計上の事実）、beauty-garage（3180、連結子会社の決算日変更と4か月分の連結の事実）、chubu-electric-power（9502、JERA の資本関係の事実を注記に残し、**es-con-japan（subsidiary）・toenec（affiliate）・aichi-electric（affiliate）の関連リンク3件を登録**）、cosel（6905、連結子会社の全株式譲渡が2026年9月1日に実行された事実）、cuorips（4894、本店移転が2026年8月1日に実施された事実）、drecom（3793、株式譲渡と清算結了が2026年3月31日付で確定した事実）。
- **保留継続**: airtech-japan（6291、工場竣工の成否を示す一次資料なし）、hokuyaku-takeyama-holdings（3055、商号変更が実施済みでエントリー自体の商号更新が前提）、nippon-paint-holdings（4612、前期有報との数値の差異の理由が一次資料で説明できない）、abalance（3856、2026年9月26日付で上場廃止済み。掲載方針は運営者判断）、hokuriku-electric-industry（6989、公開買付け期間中〜2026年12月23日）、marklines（3901、子会社の議決権比率の印字の不整合が未解消）。
- **ゲート**: 対象18社とも content:validate-file 合格。tests/release.test.ts 10件全合格。ブランチ上の公開企業数は 3,601社（3,583 + 本バッチ18）。全スイートの権威ゲートは公開時の PR の CI とする。
## JCE-195 — 2026-12-05: E-DISCREPANCY 11社の解決 — 注記つき公開11社（v9バッチ）

運営者指示（2026-12-04 22:35「進めて」）による作業層の継続公開、第4弾。有価証券報告書内の記載の食い違いについて、どちらの記載がどの節にどう印字されているかを事実として並記し、本文が採った基準だけを書く形に注記を書き換えた。調査の詳細は登録系 goal の hidden_files/resolution-2026-12-04/wave2/edisc.md。

- **注記つき公開11社**: aeon-financial-service（8570、AEON360 SDN. BHD. の設立時期について沿革と関係会社の節の印字を並記）、ahc-group（7083、パパゲーノとの資本業務提携の時期について沿革・MD&A と連結財務諸表注記の印字を並記し、年表が沿革の2024年5月に基づくことを明示）、aiphone（6718、市場別売上高と設立・創業の年について各節の印字を並記し、本文の基準を明示）、alpen（3028、子会社の数について各節の印字を並記し、株式需給緩衝信託の追加情報を記録）、amg-holdings（8891、徳倉建設の当社株式の保有について特定投資株式の表と大株主の状況の印字を並記）、anabuki-kosan（8928、親会社について関係会社の状況・親会社情報・連結財務諸表注記の印字を並記）、anymind-group（5027、地域別売上収益比率の区分名について注記と MD&A の印字を並記）、bic-camera（3048、沿革の2015年3月の行の印字と表紙の上場市場を並記し、その行を沿革に使っていないことを明示）、kusuri-no-aoki-holdings（3549、上場市場について表紙と沿革の印字を並記し、登録が沿革の記載に基づくことを明示）、medix（331A、親会社株主に帰属する当期純利益について経営指標と MD&A の印字を並記し、登録が436,970千円に基づくことを明示）、tsutsumi-jewelry（7937、店舗数について MD&A と営業設備の印字を並記し、登録が145店舗の印字に基づくことを明示）。
- **保留継続**: ad-sol-nissin（3837、沿革の表の印字位置が原本で確定しない）、advantage-risk-management（8769、出来事の定義に解釈が必要）、alphapolis（9467、食い違いの存在自体が確定しない）。nidec（6594）は EDINET 本文（注記43等）の確認で別途解決し v13 バッチで公開する。
- **ゲート**: 対象11社とも content:validate-file 合格。tests/release.test.ts 全合格。ブランチ上の公開企業数は 3,612社（3,601 + 本バッチ11）。全スイートの権威ゲートは公開時の PR の CI とする。
## JCE-196 — 2026-12-05: D-COMPLEX 16社の解決 — 注記つき公開16社（v10バッチ）

運営者指示（2026-12-04 22:35「進めて」）による作業層の継続公開、第5弾。複合的な保留理由（食い違い・未確認・後発事象・株式分割等）について、事実の記録だけの注記に書き換えて公開した。調査の詳細は登録系 goal の hidden_files/resolution-2026-12-04/wave2/dcomplex-1.md と dcomplex-3.md。

- **注記つき公開16社**: advanex（5998、船橋電子の完全子会社化と事業の全部の譲受について沿革の記載を並記）、amada（6113、親会社等の有無について各節の印字を並記し、本登録に親会社を記載していないことを明示）、and-st-hd（2685、期末店舗数について地域別販売実績の表の印字を並記）、bluememe（4069、株式分割と期首仮定の算定等の事実）、creal（2998、主要な顧客の記載の範囲等の事実）、cybertrust-japan（4498、株式分割2件と期首仮定の算定等の事実）、exawizards（4259、株式分割と期首仮定の算定等の事実）、kyoto-tool（5966、完全子会社2社の吸収合併が2026年10月1日に効力発生した事実等）、m-mart（4380、株式分割が2026年8月1日に効力発生した事実等）、nippon-kayaku（4272、富士薬品の医薬品製造事業の一部を承継する会社の株式取得を決議した事実等）、openwork（5139、株式分割2件等の事実）、prime-strategy（5250、株式分割等の事実を記録し、関連リンクの GMO への関係を parent へ変更）、rebase（5138、株式分割と期首仮定の算定等の事実）、rorze（6323、株式分割と分割を仮定した算定等の事実）、secure（4264、株式分割と期首仮定の算定等の事実）、seiwa-holdings（株式分割等の事実）。
- **保留継続**: ai-storm（3719、訂正で登録数値が置き換わり財務の再登録が必要）、ambition-dx-holdings（3300）、amita-holdings（2195）、amuse（4301）、broadmedia（4347、公開買付け期間中〜2026年12月14日）、maruichi（8228）、nabtesco（6268）、ne（441A）、nsk（6471、統合の進展待ち）。adventure（6030）と allied-architects（6081）は EDINET 本文の確認で別途解決し v13 バッチで公開する。
- **ゲート**: 対象16社とも content:validate-file 合格。tests/release.test.ts 全合格。ブランチ上の公開企業数は 3,628社（3,612 + 本バッチ16）。全スイートの権威ゲートは公開時の PR の CI とする。
## JCE-197 — 2026-12-05: D-COMPLEX 12社の解決 — 注記つき公開11社・published 昇格1社（v11バッチ）

運営者指示（2026-12-04 22:35「進めて」）による作業層の継続公開、第6弾。複合的な保留理由について、事実の記録だけの注記に書き換えて公開した。調査の詳細は登録系 goal の hidden_files/resolution-2026-12-04/wave2/dcomplex-2.md。

- **注記つき公開11社**: fabrica-holdings（4193）、fitcrew（469A）、globalway（3936）、hitomile（7686）、human-made（456A）、j-e-t（6228）、japan-animal-referral-medical-center（6039）、japan-systembank（5530）、kitazato（368A）、kyb（7242）はいずれも株式分割と期首に行われたと仮定した指標の算定等の事実を注記に記録した。kuradashi（5884）は、期間後の子会社化（中村商事の全株式取得・みとわの株式取得契約）等の事実を注記に記録した。
- **published 昇格1社**: kose-holdings（4922）。条件だった financials.note 2件の転記を満たし、status 注記は解消したため published へ昇格した。
- **保留継続**: global-security-experts（4417、公開買付け期間中〜2026年12月15日）、ibokin（5699、一次資料の追加確認が必要）。
- **ゲート**: 対象12社とも content:validate-file 合格。tests/release.test.ts 全合格。ブランチ上の公開企業数は 3,640社（3,628 + 本バッチ12）。全スイートの権威ゲートは公開時の PR の CI とする。
## JCE-198 — 2026-12-05: D-COMPLEX 12社の解決 — 注記つき公開12社（v12バッチ）

運営者指示（2026-12-04 22:35「進めて」）による作業層の継続公開、第7弾。複合的な保留理由について、事実の記録だけの注記に書き換えて公開した。調査の詳細は登録系 goal の hidden_files/resolution-2026-12-04/wave2/dcomplex-4.md。

- **注記つき公開12社**: smartdrive（5137、株式分割2件と期首仮定の算定等の事実）、susmed（4263、株式分割と期首仮定の算定等の事実）、sys-holdings（3988、株式分割2件等の事実）、taihei-dengyo-kaisha（1968、株式分割と過年度指標の算定し直し等の事実）、terilogy-holdings（5133、2025年3月期の従業員数が訂正有価証券報告書で305人から255人に訂正された事実等）、towa-pharmaceutical（4553、連結子会社9社の決算期変更に伴う15か月連結等の事実）、toyo-denki-seizo（6505、重要な後発事象である東日本旅客鉄道への第三者割当による自己株式の処分等の事実）、trade-works（3997、株式分割等の事実）、valtes-holdings（4442、株式分割等の事実）、yamada-holdings（9831、決算期変更による15か月連結等の事実を financials の注記に追記し、関連リンク3件を登録）、yokorei（2874、第74期から第76期の数値が誤謬の訂正による遡及処理後の数値である事実等）、zeta（6031、決算期を6月30日から12月31日へ変更した事実等）。
- **保留継続（本レポート分）**: tokai-rika（6995）は EDINET 本文（訂正有報）の確認で別途解決し、v13 バッチで公開する。
- **ゲート**: 対象12社とも content:validate-file 合格。tests/release.test.ts 全合格。ブランチ上の公開企業数は 3,652社（3,640 + 本バッチ12）。全スイートの権威ゲートは公開時の PR の CI とする。


## JCE-199 — 2026-12-04: 学習の入口の段 — レベル1素材の本編最下段への再配置と第1レッスンの難度較正

**背景**：学習サービスの分析（2026-12-04）の優先度 P1・P2 と、詳細設計フェーズ2。現行の第1レッスン第1問は「売上高と売上総利益（粗利）の差になっているのは、どれでしょう？」で、4つの専門語を同時に前提にしていた。新7段レベルの物差しでは現行の入門級はレベル2中段に相当し、その下のレベル1（会社と出会う段）の素材は12ステップコースの比較プールに既にあるのに、本編には置かれていなかった。

**決めること**：
1. **入口単元の新設**：本編の最下段に単元「会社と出会う：何を売っている会社か」（レベル表示「入門級（前段）」）を置く。4レッスン——何を売っているか（describe×2）／大きさを比べる（revenue×2）／売上の内訳と広がり（segment×1・overseas×1）／いまの動きを見る（quarterly×2）。素材は12ステップコースと同じ比較プール（`buildQuizPool`）の既存問題で、新規の問題生成はしない。本文・ガイドは読み方一般のみを著述し、会社事実は問題側の引用のまま。本編は 8単元35レッスン → **9単元39レッスン**。
2. **JCE-145 の引退の部分的な戻し**：JCE-145 で本編の束ねから外した比較プールの kind（describe の一部・revenue・segment・overseas・quarterly）は、入口単元でのみ束ね直す。上の段のレッスンの束ねは不変更で、describe の残り2問は従来どおり最終単元の素材のまま（束ねの消費順が単元順のため、入口が先に取る分だけ合成テストのプールを拡充した）。引退のままの kind（figure・shares・employees・overseas-ratio・quarterly-progress・find-row）は戻さない。
3. **第1レッスンの難度較正**：pl-map の先頭に著述問題「diagram-first-step」（損益計算書の段階の図で、売上高から最初に引かれるのはどれか——図の確認型）を新設し、順序を [図の確認 → 語の同定（diff-revenue-gross）→ 関係の読み（relation-stages）→ 物差しの読み（label-reading）] にする。第1問はレッスン本文と図で示した形の確認であり、想起ではなく照合で解ける。新しい著述問題は復習の概念対応（stages-map）にも登録した。
4. **所要時間の規約**：全レッスンの表示所要は従来どおり5〜7分に収める（入口単元も同じ。レッスンあたり2問で実質は短いが、表示の物差しを既存の規約に合わせた）。

**やらないこと**：レベル0（お店の段。運営者確認待ちのまま着手しない）、12ステップコース側の変更、新しい問題生成、既存レッスンの本文・束ねの変更（pl-map のスロット追加を除く）。

**番号の振り直しと再登録**：当初 JCE-193 として起票。公開作業中に並行作業が先行し、PR #231→#234→#235 の過程で 193→194→195 と振り直してマージされた（実装は main に存続）。しかし続く PR #236（pool-release-v9r）のマージで本エントリが decisions.md から脱落し、その後 195 は E-DISCREPANCY、196・197 は D-COMPLEX の各バッチが使用した。再登録版を JCE-198 として準備したが、その push 直前にも 198 を pool-release-v12（PR #241、D-COMPLEX）が使用したため、本エントリを JCE-199 として再登録する（2026-12-05）。
## JCE-200 — 2026-12-05: E-OTHER 残り6社と EDINET 解決6社の解決 — 注記つき公開12社（v13バッチ）

杉本の明示指示（2026-12-05 13:22「続けて（PR #241のマージからv14まで）」）による作業層の継続公開、第8弾。E-OTHER の残り6社は、保留理由を事実の記録だけの注記に書き換えて公開した。残り6社は、JCE-195・JCE-196・JCE-198 で「EDINET 本文の確認で別途解決」とされていたもので、有価証券報告書本文（訂正報告書を含む）の確認結果を注記に記録して公開した。調査の詳細は登録系 goal の hidden_files/resolution-2026-12-04/wave2/eother-3.md と EDINET 解決分の記録。

- **注記つき公開12社**: edion（2730）、jgc-holdings（1963、中東での武力衝突によるプロジェクトのコスト増加を業績に織り込んだという有報の説明を記録）、jx-advanced-metals（5016）、meiji-holdings（2269、一部の連結子会社の決算期変更による15カ月の変則決算の事実）、nippon-chuzo（5609、連結子会社の吸収合併により当期より単体の数値となった事実）、signpost（3996、収益認識に関する会計基準の適用に関する注記の事実）、oki-electric-industry（6703、プリンターの開発・生産に関する事業の承継等の事実）、sumitomo-bakelite（4203、遡及修正の記載があり、売上収益と当期利益が前期有報と重複年度で一致している事実）、nidec（6594、表の値が2026年3月期の有価証券報告書の5年間の推移に印字された修正再表示後の値である事実）、tokai-rika（6995、登録値が訂正後の有報と全5年一致することを確認）、allied-architects（6081、訂正報告書の提出等の事実）、adventure（6030、注記を確認し登録値と一致）。
- **採番の経緯**: 当初 JCE-199 として起票したが、並行作業（学習フェーズ2の決定記録の再登録、PR #244）が JCE-199 を使用したため、本エントリを JCE-200 に振り直した。両方の記録を保持している。
- **ゲート**: 対象12社とも content:validate-file 合格。tests/release.test.ts 10件全合格。ブランチ上の公開企業数は 3,664社（3,652 + 本バッチ12）。全スイートの権威ゲートは公開時の PR の CI とする。

## JCE-201 — 2026-12-05: 検証の見せ方 — /about「検証のしかた」と企業ページ出典近くの修正履歴・報告導線

**背景**：サービス分析（2026-12-04）の不足5「社会的証明と『検証の見せ方』が弱い」への解決案5（2026-12-05、運営者は「訂正の実例つき」で承認）。規模の数字（掲載企業数・出典数）はトップにあるが、「どうやって正しさを保つか」の手順は読者の目に触れる場所になく、訂正が実際に適用された実例も語られていなかった。企業ページでは、出典の近くに報告の入口がなく（報告はヒーロー部のみ）、訂正の履歴はレポートの来歴ブロック（JCE-083、プレミアムの内側）にしかなかった。

**決めること**：
1. **/about に「検証のしかた」の節を新設**：検知 → 転記 → 突合 → 訂正適用の4ステップを、既存の実装に即した文言で書く（EDINET の日次確認と訂正書類の検知、印字値の転記と XBRL の突合、計算値は印字値だけから計算し式を出典欄に明示、訂正は数字が変わらなくても出典ごと差し替え、記録は修正履歴に残す）。
2. **訂正の実例を2件載せる**（裏取りできたものだけ。根拠は下記）：フジ日本（平均年間給与の単位誤り）とゼリア新薬工業（訂正半期報告書の適用）。
3. **企業ページの出典セクションに、修正履歴と「誤りを報告」の導線を足す**：履歴はレポートと同じ規則（`listCorrectionsForTarget` が返す訂正リビジョン）で、記録がある会社だけに出す（無ければ何も出さない。履歴は作らない）。ページ側はレポートと同じ狭い読みを1回だけ行う。管理画面のドラフトプレビューには渡さない（従来どおり履歴なし）。
4. **報告導線のリンク先は `/contact?company=<id>`**（ヒーロー部と同じ）。当初案の `/report` はサーバー版のみのフォームで、静的書き出しの本番では存在しない（JCE-054）ため使わない。

**実例の根拠（2026-12-05 に確認）**：
- フジ日本：改訂記録 `2026-11-19-company-fuji-nihon-salary-corrected`（掲載値 8,759,000,000円を、推測で直さず空欄にした記録）。原典は EDINET で確認：有価証券報告書 S100YGKQ（2026-06-22 提出）の「従業員の状況」に平均年間給与 8,759（千円）と印字されており、現在の掲載値 8,759,000円（出典 S100YGKQ）と一致する。掲載値は印字の1,000倍だった。
- ゼリア新薬工業：改訂記録 `2026-11-29-company-zeria-pharmaceutical-interim-added` と JCE-160。原典は EDINET で確認：訂正半期報告書 S100ZJK9（書類種別 170、2026-11-25 提出）。現在の半期データ2件とも出典が訂正書類（`hanki-202609-teisei-s100zjk9`）に差し替わっており、数値は訂正前と同一であることを改訂記録の before/after で確認した。

**やらないこと**：新しい計測イベントの追加、利用者の声の掲載（解決案5のとおり収集のみで、実物が貯まるまで載せない）、数字の誇張、履歴のない会社への履歴の表示、DataProvenance（レポート側）の変更。

## JCE-202 — 2026-12-05: B-PDF 9社の解決 — published 昇格6社・注記つき公開3社（v14バッチ）

杉本の明示指示（2026-12-05 16:58「続けて」）による作業層の継続公開、第9弾（作業で解ける層の最終バッチ）。B層の残件のうち、原本PDFの目視でしか確定できない9社について、EDINET 公開PDFを目視し、年月セルと事象文の同一行性と事業系統図・対応表の◎を根拠に対応を確定して適用した。調査の詳細は登録系 goal の hidden_files/resolution-2026-12-04/wave2/b-pdf.md。

- **published 昇格6社**: a-tie（沿革3件の年月対応を原本で確定し、月を description に明記）、akiba-holdings（落ちていた沿革12件の年月対応を確定し追加）、alpha-4760（上場関連4件——2000年6月の店頭登録、2013年7月の東証JASDAQ上場、2022年4月のスタンダード市場移行、2025年6月の名証メイン市場上場——を確定し追加。メニューエクスプレスの年月セルは原本でも空白のため断定せず、登録していない）、amiyaki-tei（名証プレミア市場への移行は2023年4月ではなく、東証プライム移行と同じ2022年4月の行に印字されていると訂正し、2023年4月のニュールック子会社化を追加）、topre（三池工業の連結子会社化は現行の「2020年」が誤りで、正しくは2019年5月と訂正）、mitsubishi-ufj-financial-group（有報「事業の内容」の報告セグメント別対応表を目視し、各事業の description 末尾に◎のある主な関係会社を追記）。
- **注記つき公開3社**: mizuho-financial-group（事業系統図（2026年3月31日現在）を目視し、カンパニー別の主な関係会社を追記。系統図の確認で解けた注記は外し、セグメント別の経常収益が開示されていない事実の注記は残した）、sumitomo-mitsui-financial-group（事業の系統図の◎を目視し、事業部門別の主な関係会社を追記）、tokio-marine-holdings（事業の系統図を確認し、海外保険事業の関係会社の不足分を追記）。
- **採番の経緯**: 当初 JCE-201 として準備したが、並行作業（検証の見せ方、PR #246 でマージ済み）が JCE-201 を使用したため、本エントリを JCE-202 に振り直した。両方の記録を保持する。
- **ゲート**: 対象9社とも content:validate-file 合格（本ブランチで実測）。tests/release.test.ts は適用コミット（593d87643）の準備段階で10件全合格。本ブランチではローカル実行が VM のメモリ上限（transform 中の OOM）で完走しなかったため、全スイートの権威ゲートは公開時の PR の CI とする。ブランチ上の公開企業数は 3,673社（3,664 + 本バッチ9）。

**採番の経緯**：当初 JCE-200 として起票したが、並行作業（pool-release-v13r2、PR #245）が JCE-200 を使用したため、本エントリを JCE-201 に振り直した（コード内の参照もあわせて変更）。

## JCE-203 — 2026-12-05: 継続ループの段階化 — 手動運用の文面を「βの先行特典」に直し、自動の答え合わせを前面に出す

**背景**：サービス分析（2026-12-04）の不足6「継続のループが手動運用とブラウザ保存に依存している」への解決案6（2026-12-05、運営者は「文面と表示の直しで実装」で承認。学習進捗のサーバー同期は作らない）。/premium には手動運用の断り書きが残っており（決算定期便「○（手動運用を含む）」、予測「△（週1社の手動運用に招待制で参加できる場合のみ）」、本文「現在は週1社の手動運用で」）、事実として正しいが、読む人には「続くのか」という不安として読める。一方で、戻る仕組み自体は既に自動で動いている：予測は開示がサイトに載れば企業ページの予測パネルで照合が表示され（verifyPrediction）、保存（マイ企業図鑑）は有料プランでアカウント同期される。足りないのは、そのことの説明が予測パネルとマイページの近くに無いことだった。

**決めること**：
1. **/premium の文面だけを直す（事実と ○／△ の判定は変えない）**：決算定期便の「○（手動運用を含む）」→「○（β期間中は運営者が1社ずつ確認して届けます）」。予測の無料側「△（週1社の手動運用に招待制で参加できる場合のみ）」→「△（週1社の先行体験。β参加者を優先して案内します）」（プレミアム側は「△（同左）」とし、新しい無料側の文に含まれる「β参加者を優先」との重複を避ける）。本文も同じ言い方に揃える（定期便の節の「お届けには手動の運用を含みます」→「β期間中は、運営者が1社ずつ確認してお届けします」、予測の「現在は週1社の手動運用で」→「現在は週1社の先行体験として」）。週1社・招待制（β参加者を優先）という事実は隠さない。
2. **自動の答え合わせを前面に出す（新しい自動化は作らない）**：予測パネルでは、JCE-193 の地点②導線の段落に「発表後に開示がこのサイトに載れば、この場所に答え合わせが表示されます」を統合する（パネル冒頭と照合ブロックにも同趣旨の文があるため、新しい段落は作らず、予測を記録した直後の場所で一度だけ言う形にする）。マイページの「マイ企業図鑑」の近くに、フォローした会社の新しい決算が載れば、その会社のページで予測の答え合わせが見られる旨の一文を足す。仕組みは既存の verifyPrediction とフォロー同期のまま。
3. **学習進捗のサーバー同期の開始線**：検討を開始する目安は「連絡先フォームの用途③『学習の続きを知らせる』の登録が10件貯まったとき」とする。10件を下回る間は作らない。目安は登録数であり、到達しても自動で作り始めるのではなく、その時点であらためて判断する。学習進捗は引き続き端末内に留まり、マイページでは表示のみ（JCE-174 の決定を変えない）。

**やらないこと**：新しい計測イベントの追加、自動送信の仕組みの新設、学習進捗のサーバー同期の実装、保存（マイ企業図鑑）の同期条件の変更、予測の週1社・招待制という事実の隠蔽、○／△ の判定の変更。

## JCE-204 — 2026-12-06: 記事ハブの送り先統一 — 特集の末尾にも診断導線を足し、/articles の二重掲載をやめる

**背景**：サービス分析（2026-12-04）の不足7「記事ハブが『読んで終わり』になっている」への解決案7（2026-12-06、運営者は「特集にも末尾導線を足して実装」で承認）。実測では、ハブの本文15本のうち生成記事は2本だけで、JCE-185 の末尾導線（企業タイプ診断）はその2本にしか届いておらず、残り13本の特集には診断への導線が1本も無かった（特集ページは出典と「次に読む特集」で閉じる）。つまりハブ本文の87%が送り先統一の外にあり、`article_to_diagnosis` の数字も記事2本からの遷移しか数えていなかった。あわせて /articles では、JCE-181 の「LATEST の残り枠を新しい特集で埋める」作りのため、2026-11-29 の特集5本が LATEST と FEATURES の両節に出る二重掲載が続いていた。制約集中計画（2026-12-02）の記事ハブ Phase 1 の条件は「全記事の送り先を診断へ統一し、遷移を数えられること」であり、本件はその範囲内（Phase 2 以降の拡張には当たらない）。

**決めること**：
1. **特集13本の末尾にも記事と同じ診断導線を置く**：記事側にあった導線ブロックを共有部品 `DiagnosisCta`（src/components/article/diagnosis-cta.tsx）として切り出し、記事ページと特集ページの両方がそれを使う（特集側に複製を作らない）。文面・リンク先・見た目は記事のものと同一。特集では本文カラムの末尾、「次に読む特集」の前に置く。計測は既存イベント `article_to_diagnosis` に合算する（新しいイベントは作らない。記事と特集の内訳は GA のページパスで分けて併記できる）。クリックで送るのはイベント名だけという JCE-056 の同意ガードもそのまま。
2. **/articles の LATEST を生成記事だけにする**：特集は FEATURES 節だけに置き、二重掲載をやめる。リードカード（最新1件）は従来どおり合算リストの先頭のまま残す。JCE-181 が特集で枠を埋めた理由（経済指標ダイジェストが特集に押し出されて消える）については、記事と特集が枠を取り合わなくなったため再発しない。記事が2本の間は LATEST が短く見えるが、同じカードを2回出すより役割分担がはっきりする形を優先する。
3. **末尾導線の文面は全記事・全特集で共通のまま**：記事別・特集別の文面カスタマイズはしない（15本すべてが企業横断テーマで、特定の1社へ接続する文面は定まらないため。統一そのものを先に完成させる）。

**やらないこと**：新しい計測イベントの追加、記事の新規生産の再開、記事ハブ Phase 2（カテゴリ再編・検索等の拡張）、/features のサイドバー索引（「数字で選ぶ」「テーマから探す」）の改修、特集の冒頭・中間への CTA 追加、ハブ一覧ページ（/articles・/features）への診断 CTA の追加、末尾文面の記事別カスタマイズ。

## JCE-205 — 2026-12-06: 企業レポート段階1 — セグメント構成の2期変化と比較年の切替（変化点）

**背景**：外部から持ち込まれた企業レポート品質改善提案（4軸）の評価（2026-12-06、goals/japan-company-encyclopedia-market-expansion/files/企業レポート_品質改善提案の評価_2026-12-06.md）で、段階1「既にあるデータの見せ方の不足解消」のうち2項目が「可」と判定され、運営者が同日「進めて」と承認した。残りの段階1項目（第2章の表への増減率列、第1章KPIへの4象限ラベル、第4章への差の数値文）は今回の範囲に含めない（承認された2項目のみ）。

**決めること**：
1. **第3章にセグメント構成の2期変化を出す**：同じ有報のセグメント情報の前期欄（JCE-097で登録済み）を使い、両期に共通する事業ごとに、金額（印字値）・構成比（計算値：各期の事業別合計に対する割合）・構成比の変化（ポイント差）を並べる。表示条件は分析レイヤーA3と同じ照合（セグメントの2期が財務レコードの最新2期と一致し、会計基準と売上の範囲が同じで、決算期が12か月以上、共通する事業が2つ以上、両期の合計が正）を満たす会社だけとし、満たさない会社では何も出さない。セグメント利益率は最新期のみ併記する（A4と同じくセグメント情報の印字値からの計算値）。**前期のセグメント利益は登録データに存在しないため、利益率の変化は出さない**——出せないものは出さない。片方の期にだけある事業は表に含めず、合計には含め、その旨を注記する。
2. **第2章に比較年の切替（変化点）を出す**：5期の財務系列から、読者が基準の期を選ぶと、最新期との間で主要項目（売上・利益・純利益・総資産・純資産・従業員数＝印字値、純利益率・自己資本比率＝計算値）の値・差・変化率（比率はポイント差）を並べる。3期分以上のレコードがある会社だけに出す。差と変化率は、無料の財務サマリーと同じ比較可能性の規則（会計基準が同じこと。売上・純利益と純利益率は売上の範囲も同じこと）でのみ計算し、比べられない項目は値だけを並べて差を出さない。
3. **置き場所と課金の線引きは変えない**：どちらも有料側の章（第2章・第3章、ReportChapterGate の内側）に置き、第1章の無料体験（JCE-189）の範囲は広げない。新規のデータ抽出はしない（登録済みデータだけで作る）。判断語彙・評価文・ラベル付けは作らず、増減は数値と符号だけで示す。

**実測（現行main、公開＝published＋注記つき公開の3,673社、実装した関数で計測）**：セグメント2期変化が出るのは1,633社、うち最新期のセグメント利益率まで併記できるのは1,424社。変化点は3,544社（96%）に出る。評価書時点の母数（published 2,195社）では1,045社・901社・2,124社だった。

**やらないこと**：前期セグメント利益の新規抽出、MD&A・リスクテキストの要約や差分検出、CF符号パターン（財務CFは未登録）、固有名の横並び比較、無料／プレミアム線引きの変更（βパイロット最終判定 2027-01-31 まで固定）。

**採番の経緯**：当初 JCE-204 として準備したが、並行作業（記事ハブの送り先統一、PR #249 でマージ済み）が JCE-204 を使用したため、本エントリを JCE-205 に振り直した（コード内の参照もあわせて変更）。

## JCE-206 — 2026-12-06: Step 4 実証の検知漏れ第2件（三菱UFJ S100ZKOC）の原因確定と、訂正半期報告書が最新書類に覆われると到達不能になる欠陥の修正

JCE-106 の30日実証の週次再照合（2026-12-06）で検知漏れ1件（三菱UFJフィナンシャル・グループの半期報告書 S100ZKOC、2026-11-30提出）が判明し、運営者承認（2026-12-06）のうえで原因調査と修正を行った。役割分担: 設計 = engineering、実装 = engineering、検証 = data-quality。

**原因1（三菱UFJ — レーンの検知失敗ではない）**：同社は JCE-202（PR #247、2026-12-05 18:09 マージ）で published に昇格するまで needs-attention であり、interim レーンの対象は published のみ（JCE-045）。S100ZKOC の提出（11-30）と猶予満了（12-03）はどちらも昇格前で、11-19〜12-05 の interim 実行記録すべてに同社の outcome が存在しないことを実測した（処理対象外だったためで、記録の欠落ではない）。一方、実証（unattended-proof）の対象判定はエントリーの現在の tier で行うため、昇格後に提出前の書類が遡って「漏れ」になった。昇格後のレーンは正常に拾えることも実測で確認した（ドライランで would-update、出典は S100ZKOC）。実証が現在の証拠で判定する保守性は JCE-106 の設計どおりであり、判定規則は変えない。解消は JCE-160 と同じく、取り込み＋再照合で行う。

**ついでに洗った範囲と追加の漏れ7件**：半期データを持たない公開32社を全数点検し、あわせて 2026-11-01〜12-05 の全窓を現在の証拠で再判定した。実証期間内（11-24〜）の漏れは三菱UFJの1件のみ。期間直前に7件あった — あみやき亭 S100ZE02（160、11-13）・東プレ S100ZGAJ（160、11-13）・AKIBAホールディングス S100ZHJN（160、11-16）はいずれも JCE-202 で昇格した6社に含まれ、原因1と同型（昇格前の提出）。残り4件は下記の欠陥による別物：兼房 S100ZD1U・S100ZD2C（170、11-09）、センコン物流 S100ZDPE（170、11-10）、リロ・グループ S100ZE1S（170、11-12）。

**原因2（170 が最新書類に覆われると到達不能になる欠陥）**：interim レーンは会社ごとに最新の160/170を1件だけ読んでいた（newestHalfYearReports）。上記3社の170は、次の160（いずれも2026-11-13提出）が来る数日前に提出されており、最新枠から外れた時点で二度と読まれない。160側の読みが半期を差し替えると、170は引用される機会を永久に失う。JCE-160 でセンコン物流 S100ZDPO について記録した「最新書類でない書類には通常の --apply では到達しない」の一般形であり、そのときは個別に書類を渡して解消したが、仕組みには残っていた。実証の170の判定は「引用されたときだけ accounted」（JCE-106）のため、これは恒常的な漏れになる。

**修正（レーン側）**：`filingsToProcess()` を新設し、1回の実行で読む書類を「最新の書類＋エントリーがまだ引用していない170のうち、保持中の最古の半期の期間開始以降に提出されたもの（半期をまだ持たない会社は、最新書類の年度末の1年前以降）」とした。`halfYearFilings()` で索引キャッシュから会社ごとの全160/170を引く。キューは提出の古い順に処理し、半期と出典を planInterim に通し続けるため、同じ半期を別の値で印字する書類が重なれば新しい読みが勝ち、値が一致すれば訂正の引用が残る。改訂記録は実行ごとに1件で、変更を起こした全書類を名指す。書類が1件だけの会社の挙動と文言は従来どおり（テストで固定）。

**取り込み（レーン自身の経路）**：修正後のレーンの通常の候補選定のまま、対象9社に --apply を実行した（手作業で出典を書き足していない）。昇格6社（三菱UFJ・あみやき亭・東プレ・AKIBAホールディングス・エータイ・アルファ）は最新の160から半期2件ずつを追加。三菱UFJは 2025-09-30・2026-09-30 を出典 hanki-202609（S100ZKOC）で追加した。兼房は170両件が引用され（160の前年列が S100ZD2C の訂正値と一致したため、2025-09-30 の半期は訂正の引用が立った）、センコン物流は 2024-09-30 の半期が S100ZDPE の引用に移り S100ZDPO と併存、リロ・グループは S100ZE1S が引用された。

**解消の確認（2026-12-06、修正後の再照合）**：週次窓（2026-11-29〜12-05）は漏れ1→**0**、全窓（2026-11-01〜12-05、35日）は漏れ8件→**全日0**。対象9社へレーンを再実行すると全社 "current"（冪等）。テストは interim-financials 19件（filingsToProcess の新規5件を含む）・unattended-proof 8件・関連スイート（refresh・amendments・single-detector・pipeline 等）172件がローカルで通過し、tsc・eslint も通過した。全件スイート（data-integrity を含む）はローカルVMのメモリ上限で完走できないため PR の CI で確認した。

**やらないこと・残件**：半期データを持たない公開会社は32社→26社になった。残り26社の内訳は、最新書類の抽出に失敗する25社（提出会社固有の拡張タクソノミ要素・建設業の完成工事高要素・保険の IFRS 要素など、要素カタログの拡張が要る別件。実証では実行記録に docID が残るため「保留」であり漏れではない）と、索引に半期報告書のない1社（インテレックスホールディングス）。本件では触らない。実証の tier 判定（現在の状態で測る）も変えない — 昇格が半期書類の提出から3日を超えて遅れた場合、次の再照合で一時的に漏れとして出るが、昇格後の最初のレーン実行がマージされれば再判定で消える（JCE-106 の「未マージ PR は証拠に見えない」と同じ扱い）。

## JCE-207 — 2026-12-06: 企業ページの空白表示の整理 — 調達先の注記を畳み、四半期表の「—」を「未発表」に統一し、言語トグルを /help で案内する

**背景**：サービス分析（2026-12-04）の不足8「企業ページの『空白』が信頼を削っている」への解決案8（2026-12-06、運営者は「空白の整理とトグル案内で実装」で承認）。実測すると、空白は節の不在ではなく注記の出し方の問題だった。(1) モノとお金の流れの節の調達先の注記（「調達先は、有価証券報告書から一般的な呼び名で確かめられたものがまだないため描いていません。」）は、調達先を持つ会社が96/3,970社（2%）しかないため、98%のページに常時表示の「描けていない」宣言として載っていた（コードの意図は「言わないと『何も買っていない』と読まれる」という正直さ）。(2) 四半期の動きの表では、進行中の年度の通期（有価証券報告書）の行だけが売上・純利益とも「—」で、同じ「まだ出ていない」を Q3 の行は「未発表」と書いており、同じ意味が2通りに表示されていた。(3) 日英の言語トグルは JCE-123 で実装済みだが、切り替えられること自体の案内が /help・/about のどこにも無かった。

**決めること**：
1. **調達先の注記を折りたたみ（`<details>`）に変える**（src/components/company/value-chain-flow.tsx）：文言は1字も変えない（正直さの意図は残す）。畳むのは調達先の注記だけとし、顧客の注記（「顧客の書かれた事業がありません。」、188/3,970社）は欄が空になる場合の受け皿として常時表示のまま残す。調達先がある会社（2%）の表示は変わらない。
2. **四半期表の通期の行の「—」を「未発表」に統一する**（src/components/company/quarterly-section.tsx）：進行中の年度の有価証券報告書はまだ提出されていないのだから「まだ出ていない」が事実であり、Q3 の行と同じ言い方に揃える。純利益は、期そのものが未発表のとき（売上が無いとき）と通期の行だけを「未発表」とし、発表済みの期で純利益の印字が無い場合は従来どおり「—」（「無い項目」と「まだ出ていない」の区別を残す）。5期の財務表の「—」（銀行の営業利益など、その会社に無い項目）は対象外で変えない。
3. **/help に言語切り替えの案内を1行足す**：「表示言語は、ヘッダーの JP バッジから切り替えられます。」を「困ったとき」の FAQ に1問として追加する。ヘッダーのバッジ自体は変えず、初回ポップアップやバナーは作らない。

**やらないこと**：3つの問いの答えの企業ページ冒頭への複製（レポート第1章の本文そのものであり、全社に置けば JCE-171 のプレミアムの線と JCE-189 の1社プレビューの線を崩す）、静的 HTML の両言語同梱の解消（表示ではなくページ重量の問題で、描画方式の変更が要る別件）、節見出しの英語 eyebrow の除去（意図的な装飾）、会社名・市場区分の英語表記の除去（EDINET の原典表記）、財務データ無しの注記の削除（将来の新規登録で財務データが無い会社が出たときの受け皿）、新しい計測イベントの追加（不足1の台帳を汚さない。本件の数字は企業ページビューと prediction_set の既存計測で併記するのみで、学習βの判定には使わない）。

## JCE-212 — 2026-12-06: 有報の印字どおりの空欄がある16社の公開（JCE-057の空欄条件の例外認定）と Chordia Therapeutics の再公開

**背景**：運営者指示（2026-12-06「3,888社目標でデータと情報的に登録できるところまで構築」）。HOLD-FAITHFUL-NULL の15社は、財務5年表の空欄が抽出の欠落ではなく有価証券報告書の主要な経営指標等の推移の印字そのもの（「－」）であることがプール調査で全社確認済みで、JCE-057 の条件「空欄の数値がないこと」にだけ触れて止まっていた（判断材料：保留層_判断材料_2026-12-06.md 第3節）。

**決めること**：
1. **例外の範囲**：空欄が有報の印字どおりである場合に限り、JCE-057 の空欄条件の例外を認める。対象は本エントリで列挙する16社に閉じ、一般ルール化しない。抽出欠落による空欄は従来どおり公開不可。仕組みは JCE-057 と同型の明示リスト `src/data/released-with-printed-blanks.json`（decision=JCE-212）とし、`src/lib/release.ts` の公開判定と `scripts/partition-static.mjs` の写しに反映した。releaseReadiness は本リストの会社について空欄の問題だけを免除し、それ以外の検査は published と同じに通す（tests/release.test.ts に本リスト専用の検査を追加：空欄の実在・理由注記の存在・作業言語の不在・JCE-057リストとの非重複）。
2. **対象16社**：archion、canbas、cookbiz、enjin、f-code、fujita、innovacell、j-pharma、k-pharma、modalis-therapeutics、nalnet-communications、ridge-i、sanbio、stemrim、tms、chordia-therapeutics。空欄の型は3種（売上なしの研究開発型／連結初年度で貸借対照表のみ連結の年度／事業を行っていなかった年度）で、全社に理由を事実として注記に示した。k-pharma・modalis-therapeutics・fujita の継続企業の前提に関する記載も、有報の文言どおりの事実注記として併せて公開する（重要な不確実性は認められないとする会社の判断を含む）。tms は第22期（10か月決算）の事実を財務レコードの note にも転記した。
3. **Chordia Therapeutics の再公開**：2026-11-27 の運営者決定（第9期有報の5年表で営業収益が5年中4年「－」となり JCE-057 の空欄条件と衝突したため公開リストから除外）を、本例外認定をもって覆す。同社のデータは原典どおりのままで、数値を補っていない。第9期の未提出を記した作業注記は、その後の財務更新で第9期（2026年8月期）が取り込まれたため事実として古くなっており、公開注記からは外した（株式分割の事実と空欄の理由のみを公開注記とする）。

**やらないこと**：数値の補完・推定、例外の一般ルール化、対象外の空欄のある会社の公開。

**採番の経緯（2026-12-06 追記）**：本エントリは当初 JCE-207 として PR #254 でマージされたが、並行レーンの「企業ページの空白表示の整理」（PR #252）も同じ JCE-207 を使っていたため、採番ルール（衝突したら後発側を振り直し、両方の記録を残す）により JCE-212 へ振り直した。旧番号への参照（released-with-printed-blanks.json の decision、release.ts・schemas.ts・release.test.ts・partition-static.mjs のコメント）もあわせて付け替えた。

## JCE-208 — 2026-12-06: 上場廃止を確認した2社（トライト・Abalance）の注記つき公開

**背景**：運営者指示（2026-12-06「3,888社目標でデータと情報的に登録できるところまで構築」）を受け、保留層のうち一次情報で裏付けが取れる範囲から公開を進める。本バッチは上場廃止を確認済みで本文が完備している2社を先行させる（判断材料：goals/japan-company-encyclopedia-multi-ai-registration/files/保留層_判断材料_2026-12-06.md 第6節）。

**決めること**：
1. **トライト（tryt、9164）を注記つき公開（JCE-057リスト）とする**。2021年12月期の財務レコードに、有報の主要な経営指標等の推移の注記7の内容（同列は合併日2021年12月1日以降の業績のみで、旧トライトの2021年1月1日〜11月30日の業績を含まない）を `note` として転記した（数値の変更なし）。公開注記は上場廃止の事実（2025年9月24日）と「本ページは上場廃止前の有価証券報告書（第7期、2024年12月期）に基づく」旨のみ。業種の暫定分類（it）と関係会社の資本関係の値についての作業注記は公開注記に含めず、プール記録（unpublished-pool-2026-11-29.json）に保存されたまま残る（分類の再判定は本バッチの範囲外）。
2. **Abalance（abalance、3856）を注記つき公開とする**。監理銘柄（審査中）の指定を表すフィールドが無いという作業注記を、事実文言に書き換えた：2026年7月31日付で東京証券取引所から監理銘柄（審査中）に指定され、2026年9月26日に上場廃止となったこと、本ページが上場廃止前の有価証券報告書（第27期、2026年3月期）に基づくこと。

**やらないこと**：両社の数値・本文の変更、上場廃止日の一次確認が済んでいない他社（HOLD-FO）の先行公開。

**採番の経緯**：当初 feature/hold-release-v15-delisted（PR #253）で準備したが、並行する JCE-212（旧・空欄例外、PR #254）が先にマージされ decisions.md 末尾で競合したため、現行 main 基点で作り直した（本PR）。PR #253 は理由をコメントして閉じる。両方の記録を保持する。

## JCE-209 — 2026-12-06: HOLD-GC のうち継続企業の前提の注記のみが理由の21社を注記つき公開

**背景**：運営者指示（2026-12-06「3,888社目標でデータと情報的に登録できるところまで構築」）の保留層の公開、第3弾。継続企業の前提（going concern）に関する注記が有報にあることだけが保留理由だった21社について、その事実を有報の記載の型に忠実な文言で公開注記として付け、JCE-057 の注記つき公開リストへ移す（判断材料 第4節）。

**対象（21社）**：asahi-eito-holdings、bitcoin-japan、bplats、carna-biosciences、d-western-therapeutics-institute、g-next、healios、hephaist、janis、kidswell-bio、kubota-pharmaceutical-holdings、kuramoto、linkbal、medrx、nextware、oncotherapy-science、qps-holdings、ribomic、symbio-pharmaceuticals、taya、triis。

**決めること**：
1. 公開注記は「重要な不確実性が認められる」型と「重要な不確実性は認められない」型を各社の有報の記載どおりに区別して書く。判断・評価の言葉は足さない。数値・本文は変更しない。
2. bitcoin-japan は後発事象2件（ストックオプションの発行条件変更・第三者割当による新株式発行）を、kuramoto はペロブスカイト太陽電池事業の事実注記を、それぞれ作業注記から事実文言に清書して併せて保持する。
3. **anap-holdings は今回公開しない**：継続企業の前提の注記に加え、前期有報との数値の食い違い（9件・理由不明）が併存し、原典どおりの注記だけでは公開条件を満たせないため、理由つきで保留に残す。
4. 他テーマ併存の36社は本バッチの対象外（注記が原典どおり書ける社から別バッチで判断する）。

**やらないこと**：継続企業の前提についての当サイト側の評価・見解の追加、数値の変更。

## JCE-211 — 2026-12-06: 数値のみページの公開形式（HOLD-FO の段階公開の仕組み）

**背景**：運営者指示（2026-12-06「3,888社目標でデータと情報的に登録できるところまで構築」）。HOLD-FO 187社は有報の数値と出典だけが入り、本文（説明・事業・沿革）が無い「数値のみ（figures-only）」の会社で、現行の公開ライン（JCE-057）は本文なしの公開を認めていないため止まっていた（判断材料 第2節）。運営者指示により、数値のみページの公開形式を例外として設ける。

**決めること**：
1. **公開形式**：JCE-057／JCE-212 と同型の明示リスト `src/data/released-figures-only.json`（要素は {id, delistedOn?}）に載った figures-only の会社を公開する。ページには数値セクションと出典だけが載り、会社ページの注記欄に定型注記を出す：「かつて上場していた企業です（{上場廃止日}に上場廃止）。このページは財務数値のみを掲載しています。数値は{最新期}の有価証券報告書に基づきます。」注記は `src/lib/release.ts` が構成し、会社ごとに文章は作らない。広告は従来どおり figures-only ページには出ない（JCE-054）。
2. **掲載の条件**：上場廃止の事実と日付を一次情報（JPX の上場廃止銘柄一覧）で確認できた会社に限る。日付はリストに記録し、注記に表示する。JPX 一覧で確認できない会社は今回出さない（根拠が「現行 EDINET コードリストに無い」だけでは弱いため）。財務は全年度に売上・純利益が揃い、出典が有価証券報告書であることを tests/release.test.ts の専用検査で担保する。releaseReadiness は本リストの会社について、数値のみの定義そのものである2件（「一文の説明がありません」「業界: 主な業界をちょうど1つ選んでください」）だけを免除し、それ以外の検査は published と同じに通す（業界の免除は第1弾バッチの CI で漏れが判明し、同日追記で補った）。`scripts/partition-static.mjs` の写しも同じ判定にそろえた。
3. **出さない会社**：オルツ（alt、260A。数値の信頼性に論点があり、一次資料で解消できない限り公開しない）、ストレージ王（storage-oh。運営者除外の決定済み）、JPX 一覧で上場廃止を確認できない会社。
4. **段階公開**：データの追加は本 PR と分けた登録バッチ（10〜20社程度）で行い、各バッチで本リストへ追記する。

**やらないこと**：推測の沿革・事業文の作成、本文なし公開の一般ルール化（対象は本リストに列挙した会社に閉じる）、数値の変更。

## JCE-224 — 2026-12-06: ホームを新UI（当初JCE-213、並行レーンと衝突したため振り直し）（診断バナー＋ビジュアル産業ゲートウェイ＋就活/投資モード比較）に再構成

**背景**：運営者が新UI構成案・コンポーネント仕様書（ui.md、2026-12-06）を提示し構築を指示。比較・ビジュアル理解を数字の羅列より前に置き、カードは短い見出し＋数値・グラフのみ、出典・注釈はⓘに分離する。

**決めること**：
1. ホーム冒頭は検索→企業タイプ診断の大型バナー（JCE-188の初回コース導線を移設）→親カテゴリー8タイル（金融／IT・通信／製造／流通／インフラ／生活／医療／エンタメ。百科事典の20業界を重複なく配分）→タップで配下業界を展開→「就活生モード／投資・NISAモード」トグル→業界3枚の横並び比較カード（タップで詳細モーダル）→VS業界対決→モード別特集カード。掲載社数・資料件数・出典の行はホームから外し、数字の出典・計算式は比較欄のⓘに置く。旧・業界写真セクションはゲートウェイに統合して削除。
2. **仕様のうち有報にない数字は作らない**（不変条件1・4）：基本給・残業代・賞与の内訳、残業時間、初任給・30歳モデル年収、配当利回り、成長性・安定性の◎バッジは載せない。就活モードは平均年間給与（提出会社・印字値の中央値）・平均勤続年数（同中央値）・掲載企業数、投資モードは運営者との対話（2026-12-06）で決めた読み方にする：決算書は企業ごとに形式が違い読む場所に迷う、純利益ばかり見ると重要な部分を見落とす、という理由から「読む場所の統一」と「利益の質」を同じ重さで置き、全業界共通の順序（売上高→営業利益→純利益→営業キャッシュフロー→総資産・純資産）で読む。カードは売上高を100として営業利益・純利益・営業CFの売上高比を並べる「流れ」（詳細財務諸表が登録済みの会社の合計。銀行・保険は売上高・営業利益の行がないため合計に入らず、対象社数と理由はⓘとモーダル脚注に明記。ui.mdのテキスト極限削減ルールに従いカード上には注記を置かない）、詳細モーダルは5期推移（売上高は最新期=100の指数、各利益は売上高比）と自己資本比率、配当を出した会社の数（利回りではない）。単一指標（純利益率など）を主役にしない。給与明細風モーダルは印字された年間給与そのものを大きく示す形にする。計算は `src/lib/home-gateway.ts` が既存の業界集計（JCE-041/047）の上にビルド時に行い、手書きの数字は置かない。
3. ★保存は既存の保存先に接続する：業界カードの★はフォロー業界（JCE-048）、企業カードの★はフォロー企業（JCE-052、マイ企業図鑑と同一リスト）。新しい保存先は作らない。
4. デザイントークンは仕様値（プライマリ #0056A3、角丸16px、影）を採りつつ、ダークテーマ（2026-11-23の運営者デザイン）と両立させるため本文・カード色は既存トークンを使う。上昇＝緑・下降＝赤の色分けは、損益シグナルにしない既存方針（globals.css）に従い、負の値のみ destructive 色で示す。
5. 画像：診断バナーのイラストと親タイル8種は Gemini 生成（プロンプト集は Gemini テキストモデルで作成）。Gemini API の画像生成は無料ティア枠が上限0（2026-12-06実測429）のため、運営者の Gemini Plus アカウントでログインして生成・ダウンロードした。業界カード・特集カードは既存の業界写真（JCE-031〜033）のまま。生成画像は `src/assets/home/` に置き、出典を同フォルダの SOURCES.md に記録する。

**やらないこと**：診断結果から相性産業を自動選択する連携（診断サイト側の改修が要るため次段階）、60産業への分類拡張（現行20業界のまま）、株価・利回り・推奨の表示。
## JCE-213 — 2026-12-06: 数値のみページの段階公開 第1弾（20社）

JCE-211 の形式で、上場廃止を JPX の上場廃止銘柄一覧で確認した20社を数値のみページとして公開する：aeon-delight、aeon-mall、agp、aidemy、aiful、ajis、alleanza-holdings、alphax-food-system、anshin-guarantor-service、aohata、aqualine、art-vivant、ascot、ashimori-industry、asnova、bbd-initiative、beenos、bemap、br-holdings、brainpad。各社の上場廃止日は released-figures-only.json に記録し、公開注記に表示する。数値・出典は変更しない。

## JCE-214 — 2026-12-06: 数値のみページの段階公開 第2弾（20社）

JCE-211 の形式で、上場廃止を JPX の上場廃止銘柄一覧で確認した20社を数値のみページとして公開する：c-i-medical、canon-electronics、carenet、carta-holdings、circulation、cocolonet、cre、daido-kogyo、daiseki-eco-solution、daiwa-tsushin、designone-japan、digital-holdings、draft、dvx、e-grand、econavista、encho、fast-fitness-japan、forum-engineering、founder-s-consultants-holdings。各社の上場廃止日は released-figures-only.json に記録し、公開注記に表示する。数値・出典は変更しない。

## JCE-223 — 2026-12-06: 詳細財務諸表（financialStatements）の5期拡張（全社バッチ）

運営者指示（2026-12-06「詳細諸表を5期に拡張してから」「最初から全社バッチで進める」）。ホーム新UI（JCE-224）の投資モードで、売上高→営業利益→純利益→営業CFの流れを5期の推移で見せる前提として、詳細財務諸表が最大2期しかない状態を解消する。

**背景（実測 2026-12-06）**: financialStatements を持つのは2,454社（2期2,339社・1期115社）、持たない会社は1,516社。financials（5期表）が5期あるのは対象中2,236社で、明細は financials にある年度しか持てない（integrity の担保）ため、5期揃う上限は2,236社。不足している年度は合計6,975年分（2,363社）。

**設計判断**:
1. **対象は明細を既に持つ2,454社のみ**。明細の無い1,516社への新規付与は範囲外（別途判断）。
2. **古い有報そのものを読む**。有報XBRL（EDINET type=5 CSV）には当期と前期が入るため、2年前・4年前の有報（および翌期有報の前期欄）から3〜5期前を埋める。候補の特定は EDINET 日次索引の走査（2020-09-01〜2026-12-05）で作る書類マップから、EDINETコード（無い会社は証券コード）で突合する。取り下げ済み書類は除く。
3. **訂正は最新を正とする**。原本ごとに最新の訂正有価証券報告書だけを読み、古い訂正や原本へは降りない（amendments.mjs の document of record の原則）。その書類で照合に落ちた年度は、翌期有報の前期欄（再表示後の比較欄）を次候補としてよい。
4. **検証ゲートは一切弱めない**。既存の statement-details.mjs の必須行チェック・checkYear（financials との完全一致＋段階算術）・CF照合（経営指標等との完全一致）をそのまま使う。落ちた会社・年度は書かず、理由をバッチログ（HIST-RESULT）に残す。遡及修正で古い有報の値が financials と食い違う年度は不採用になる——それが正しい挙動である。
5. **純粋追加**。既存ブロック・updatedAt・改訂記録は変更しない（JCE-097/098 のバルク前例）。実際に読んだ有報は出典（sources）に追加し、ブロックの docId と sourceIds がそれを指す。
6. **実装**: statement-details.mjs に --extend-history モードを追加（書類マップの構築・候補選択・追加のみの書き込み）。バッチは分割コミットし、集計（5期揃った社数・期数分布・失敗理由）は本記録に追記する。

**やらないこと**: 明細の無い会社への新規付与、financials 自体の変更、照合ゲートの緩和、推測による補完。

**実測結果（2026-12-06、全社バッチ完了）**: 対象2,454社中、年度を追加できたのは2,224社・合計6,027年分。期数分布は 1期115社・2期2,339社 → 1期72社・2期164社・3期193社・4期280社・5期1,745社。financials が5期ある2,236社中1,745社（78%）が明細も5期揃った。不足年度は6,975年分から944年分へ減った。追加0社の139社と残り944年分の主な理由は、照合不一致（売上295件・流動資産＋固定資産≠総資産258件など。遡及修正や百万円単位の financials との差異で、ゲートどおり不採用）と必須行が読めない20件。CFだけ付けられなかった年度は105件（P/L・B/Sは採用）。既存ブロック・出典・他フィールドが不変更であることは origin/main との全件比較で確認した（違反0件）。
（番号は当初 JCE-215 として採番したが、バッチ実行中に並行レーンが JCE-215〜222 を使用したため JCE-223 へ振り直した。バッチのコミットメッセージは旧番号のままである。）
## JCE-215 — 2026-12-06: 数値のみページの段階公開 第3弾（20社）

JCE-211 の形式で、上場廃止を JPX の上場廃止銘柄一覧で確認した20社を数値のみページとして公開する：freund、friendly、ftgroup、fuji-7605、fuji-kosan、fuji-oil-5017、fuji-soft、fujitec、fujitsu-general、giftee、global-information、gmo-tech、golf-digest-online、hagiwara-electric-holdings、heian-ceremony-service、hino-motors-7205、hisamitsu-pharmaceutical、hogy-medical、i-net、imagica-group。各社の上場廃止日は released-figures-only.json に記録し、公開注記に表示する。数値・出典は変更しない。

## JCE-216 — 2026-12-06: 数値のみページの段階公開 第4弾（20社）

JCE-211 の形式で、上場廃止を JPX の上場廃止銘柄一覧で確認した20社を数値のみページとして公開する：impress-holdings、inforich、institute-for-q-shu-pioneers-of-space、integrated-design-and-engineering-holdings、intellex、itochu-shokuhin、j-s-b、jamco、japan-warranty-support、kainos-laboratories、katsuragawa-electric、koatsu-kogyo、koei-chemical、koken-boring-machine、krosaki-harima、kubotek、kyoei-sangyo、life-intelligent-enterprise-holdings、lightworks、macromill。各社の上場廃止日は released-figures-only.json に記録し、公開注記に表示する。数値・出典は変更しない。

## JCE-217 — 2026-12-06: 数値のみページの段階公開 第5弾（20社）

JCE-211 の形式で、上場廃止を JPX の上場廃止銘柄一覧で確認した20社を数値のみページとして公開する：maezawa-industries、maezawa-kasei-industries、mamezo-digital-holdings、mandom、maruwn、matsuya-r-and-d、mcj、mediaseek、medical-data-vision、medpeer、mitsubishi-logisnext、mitsubishi-shokuhin、mutoh-holdings、naigai-trans-line、nakano-refrigerators、narumiya-international、newtech、nihon-chouzai、nippon-antenna、nippon-concept。各社の上場廃止日は released-figures-only.json に記録し、公開注記に表示する。数値・出典は変更しない。

## JCE-218 — 2026-12-06: 数値のみページの段階公開 第6弾（20社）

JCE-211 の形式で、上場廃止を JPX の上場廃止銘柄一覧で確認した20社を数値のみページとして公開する：nippon-koshuha-steel、nippon-pallet-pool、nishimoto、nissei-plastic-industrial、nissin、nms-holdings、nousouken、olympic-group、oricon、outlookconsulting、pacific-industrial、pacific-systems、paltac、paramount-bed-holdings、paris-miki-holdings、pixelcompanyz、r-and-d-computer、raksul、rarejob、rezil。各社の上場廃止日は released-figures-only.json に記録し、公開注記に表示する。数値・出典は変更しない。

## JCE-219 — 2026-12-06: 数値のみページの段階公開 第7弾（20社）

JCE-211 の形式で、上場廃止を JPX の上場廃止銘柄一覧で確認した20社を数値のみページとして公開する：saint-care-holding、sakurai、sanko-sangyo、sanyu-construction、sapporo-clinical-laboratory、satori-electric、sawafuji-electric、sbi-rheos-hifumi、sbi-sumishin-net-bank、scsk、sfp-holdings、shibaura-electronics、shinko-wire、shinpo、showa-holdings、silver-egg-technology、solasto、souken-ace、star-micronics、sugita-ace。各社の上場廃止日は released-figures-only.json に記録し、公開注記に表示する。数値・出典は変更しない。

## JCE-220 — 2026-12-06: 数値のみページの段階公開 第8弾（20社）

JCE-211 の形式で、上場廃止を JPX の上場廃止銘柄一覧で確認した20社を数値のみページとして公開する：suido-kiko-kaisha、sumiken-mitsui-road、sumitomo-densetsu、sumitomo-mitsui-construction、sumitomo-riko、sunautas、sunday、sunny-side-up-group、super-value、tac、takara-bio、tanaka-chemical、techno-mathematical、technopro-holdings、tenma、the-furukawa-battery、the-global、the-kodensha、the-nippon-road、toho-system-science。各社の上場廃止日は released-figures-only.json に記録し、公開注記に表示する。数値・出典は変更しない。

## JCE-221 — 2026-12-06: 数値のみページの段階公開 第9弾（15社）

JCE-211 の形式で、上場廃止を JPX の上場廃止銘柄一覧で確認した15社を数値のみページとして公開する：toho-titanium、toin、tokyo-individualized-educational-institute、topcon、torii-pharmaceutical、toyo-construction、toyo-innovex、toyota-industries-6201、trust、uuum、v-cube、vario-secure、wacul、watt-mann、wavelock-holdings。各社の上場廃止日は released-figures-only.json に記録し、公開注記に表示する。数値・出典は変更しない。

## JCE-222 — 2026-12-06: 数値のみページの段階公開 第10弾（1社、掲載3,888社に到達）

JCE-211 の形式で、上場廃止を JPX の上場廃止銘柄一覧で確認した1社（welcia-holdings、上場廃止日は released-figures-only.json に記録）を数値のみページとして公開する。本バッチで掲載は3,888社に到達する（第9弾時点の社数実測で、サイトマップの企業URL数には企業一覧ページ自体が含まれていたため実数は1社少なく、到達に1社不足していた）。数値・出典は変更しない。段階公開はここで止める。

## JCE-225 — 2026-12-06: 企業ページに「直近の開示」セクション（EDINET提出書類タイムライン）

運営者指示（2026-12-06「やっぱり標本実測もやって構築をスタート」）。PR TIMES非依存の企業情報拡張計画の第1段。プレスリリース本文・見出しは規約（パートナーメディア以外での有償目的利用の禁止）のため使わず、TDnetも有料契約制（基本料月額70,000円税別、2026-12-06確認）のため使わない。公式開示であるEDINET提出書類だけを情報源とする。

**設計判断**:
1. **対象書類は有価証券報告書・半期報告書・四半期報告書・臨時報告書とその訂正のみ**（docTypeCode 120/130/140/150/160/170/180/190）。大量保有報告書・自己株券買付状況報告書・内部統制報告書等は入れない。取り下げ済み書類は除く。
2. **書類名はEDINETのdocDescriptionを原文どおり表示**し、書き換え・要約・判断語彙は入れない。各項目は提出日＋書類名＋EDINET原文PDFへのリンク。出典と取得日をセクション末尾に明記する。
3. **データは生成物としてコミットする**（src/data/disclosures.json）。生成は scripts/pipeline/disclosure-timeline.mjs がEDINET提出書類一覧を日次で取得し（日次応答はキャッシュし再実行時は差分のみ）、登録会社のEDINETコードで絞って直近400日・1社最大12件を書く。既存の会社データ・出典・改訂記録は変更しない純粋追加。
4. **出せない会社はセクションを出さない**。期間内に該当書類が無い会社はデータに含めず、ページにもセクションを描かない。
5. **配置は財務セクションの後**（直近の動きとして読める位置）。セクションタブにも「開示」を追加する。

**実測結果（2026-12-06生成）**: 対象3,704社、書類合計19,457件（臨時8,539・半期5,730・有報3,782・訂正有報654・訂正臨時546・訂正半期150・訂正四半期56）。1社あたり2〜12件。

**やらないこと**: TDnet・プレスリリースの見出し表示、発信頻度と業績の相関表示、書類内容の要約。更新の自動化（定期再生成）は別途判断し、それまでは生成スクリプトの手動再実行で更新する。
（番号は当初 JCE-224 として採番したが、並行レーンの新ホームUIが JCE-224 を使用して先にマージされたため JCE-225 へ振り直した。）

**追記（2026-12-06、タブハイライトの修正）**: 本番確認で、「開示」タブを押して開示セクションが画面を占めても、追従タブバーのハイライトが「財務」のまま切り替わらない不具合が見つかった。原因はスクロール位置判定（SectionTabs）で、IntersectionObserverの変化した要素だけから最上位のものを選んでいたこと。タブで着地すると前のセクション（財務）の末尾が判定帯に残り、それが選ばれ続けた（トヨタ自動車ページで実測: 開示の上端が画面高700px中236px、財務の末尾も判定帯内）。判定を「上端が画面上部3分の1の線を越えた最後のセクション」に変え、全セクションの位置から再計算する形に直した（src/lib/scrollspy.ts、tests/scrollspy.test.ts）。開示セクション自体の内容・配置は変更していない。

## JCE-229 — 2026-12-07: 学習サービス第3フェーズ（セクター別トラック試行：小売・IT）

運営者承認（2026-12-07）。詳細設計（2026-12-04）②・⑥フェーズ3の試行実装。掲載とセグメント所在の厚い2セクター（小売・IT、2026-12-05実測：公開311社・532社）で、5レッスン構成（T1導入／T2様式と固有の読み／T3同じ読みを3社で反復／T4セクター内比較／T5未見の会社での卒業演習、各3問）のトラックを通す。

**設計判断**:
1. **問題は既存プールの束ねのみ**。比較プール（describe/revenue/segment/quarterly/decompose）と1社型生成プール（margin-shift/segment-top/segment-driver/cf-investment/stage-driver/label-reading）をセクターで絞り、本編コースの束ねの後に束ねる。本編と問題を重複させず、トラック内でも会社を繰り返さない（プールが供給できる範囲で）。卒業演習の会社はトラック内で未見。スロットの kind がセクター内で薄い場合は、設計で名指しした代替 kind に落として3問を保つ（著述問題で埋めない）。
2. **小売の四半期の薄さは中間期代替**（実測：四半期レコード72社、中間期のみ190社）。小売T2は年の途中の動きを比較プールの quarterly 問題で読み、生成器（quarterlyView）が四半期の無い会社では中間期（半期報告書）で代替する既存の仕組みを使う。レッスン本文で「中間期」表示の意味を先に説明する。
3. **本文はセクターの事実を述べない**。導入文は「どこを見るか・どう比べるか」の一般的な読み方のみで、会社事実はすべて生成問題の中に印字値・出典・対象期間つきで現れる（本編と同じ規則）。判断語彙・投資助言は入れない。
4. **解放と卒業は詳細設計どおり**。入口単元「会社と出会う」修了で解放（§2.3）。卒業は「トラックで使う読み方の定着（概念マップは本編と共通）」＋「卒業演習3問中2問以上正解」（§2.4）で、条件の進み具合は事実カウントで表示する。合成スコア・格付けは作らない（JCE-083）。
5. **計測は名前のみ**。track_start（初回開始時）／track_complete（卒業条件が初めて立ったとき）を既存のホワイトリスト（guard.ts、設置済み）で発火する。セクター名は値に入れない。
6. **復習基盤と接続する**。トラックの問題は /review-pool.json に全問入り、答えた問題は本編と同じ間隔で復習に戻る。卒業後もそのセクターの会社は復習バリエーションの供給源として残る（§2.4）。分析ポイントの数え方は本編の範囲のまま変えない（トラックの進捗はレッスン数と定着数の事実表示）。
7. **導線と読み物**。学習ホームの下段に「セクターで学ぶ」の棚（進捗つき）、トラック画面は /learn/track/<sector-id> で既存プレイヤーをそのまま使う。本文は読み物としてサーバー描画し、サイトマップに入れる（JCE-165と同じ扱い）。英語版の未対応範囲は広げない（問題文の英訳はプールが持つ分だけ）。

**やらないこと**: レベル0（模擬店、運営者確認待ち）、リーグ／ハート／ストリーク（JCE-082の不採用を維持）、残り16セクターの展開（試行結果を見てフェーズ4で判断）、葬祭トラック（掲載が薄く反復が成立しない、§2.6）。

## JCE-226 — 2026-12-07: 開示タイムライン（JCE-225）のデータ更新自動化

運営者承認（2026-12-07、5件のうち項目2）。JCE-225 で「別途判断」とした定期再生成を実装する。

**方式の選定（既存の定期実行基盤の調査結果）**:
1. **GitHub Actions `refresh-financials.yml` への組込み**は、唯一の定期EDINET実行（JCE-018、tests/single-detector.test.ts が固定）・毎日07:00 JST・EDINETキャッシュ共有の点で原則に最も沿う。しかし (a) Muse の GitHub connector は `.github/workflows/` 配下を更新できず（App権限不足で403）、ワークフロー差分は運営者のWeb UI操作が必須になる、(b) propose ジョブは財務候補がある日しか走らず、開示だけの更新が候補日に引きずられる、(c) 独立ジョブ化しても毎日PRが立つとマージ負担か自動マージ判断が要る。よって今回は採らず、将来の移行先として残す（移行時は同ワークフロー内に独立ジョブを足し、単一検知の原則を維持する）。
2. **Step4実証cron（jce-step4-daily-proof）への相乗り**は、実証期間（〜2026-12-23）限定で「書かない」設計のため不適。
3. **EDINET watcher（edinet-filings-watcher、毎日07:40）への相乗り**は、検知専用・push禁止の設計であり、開示データの書き込みとPRを混ぜると検知の独立性が崩れるため不適。
4. **Hatch cron を新規に1本**（週次）立てる。EDINETキーは custom Edinet connector のサロゲート経由のみで、既存 watcher / Step4 と同じ経路。開示タイムラインは財務検知ではなく提出書類一覧の転記であり、検知結果と食い違う性質のものではない。週次とするのは、対象が直近400日・最大12件の一覧で日次鮮度が要らず、日次だとほぼ毎日差分→PR→デプロイが立つため（2026-12-07実測でも1日で4件追加）。

**実装**:
1. `scripts/pipeline/disclosure-timeline.mjs` を自動化対応にする。①冪等: companies が不変ならファイルを書き直さない（generatedAt だけが進む空差分を作らない）。②安全弁: 社数または件数が既存の90%未満に崩れた生成は書き込みを拒否する（EDINET障害・キャッシュ破損で既存データを消さない。意図的な再構築は `--force`）。③日付はJST基準（07:00 JST実行がUTCでは前日になるずれを解消。当日分はキャッシュしない）。④429は即時停止し何も書かない。⑤差分サマリ（社数・件数・追加/削除）をJSON 1行で標準出力に出す。書き込み先は `src/data/disclosures.json` のみで、会社データはEDINETコードの読み取りだけ（純追加の性質は不変）。
2. 定期ジョブ定義（Hatch cron、登録はコーディネーター経由）: id `jce-disclosure-timeline-weekly`、毎週月曜08:00 JST、専用worktreeを origin/main に合わせ、サロゲート経由でスクリプトを実行し、差分が `src/data/disclosures.json` のみであることを確認してからブランチ→PR→CI通過→マージ→本番確認。差分なし・拒否・429のときはPRを作らず報告のみ。
3. テスト: `tests/disclosure-timeline.test.ts` に冪等・安全弁・JST日付のケースを追加。

**実測（2026-12-07、手動1回）**: 3,704社・19,457件 → 3,704社・19,461件（追加4件：faltec / valtes-holdings / yrglm の臨時報告書、watts の訂正有価証券報告書、いずれも2026-12-07提出。削除0件）。再実行で差分なし（冪等）を確認。

**やらないこと**: 日次化、TDnet・プレスリリースの追加、書類内容の要約、会社データへの書き込み。
## JCE-227 — 2026-12-07: 企業ページに「事業・ブランド（公式サイト）」セクション（ブランドカタログ、第2段）

運営者承認（2026-12-07、5件のうち項目3）。PR TIMES非依存の企業情報拡張計画の第2段。情報源は各社の公式サイトのみで、PR TIMES・@Press・TDnetには依存しない。

**設計判断**:
1. **出典分離**: 公式サイトの記載は企業の自己主張であり未検証。有報由来の検証済みセクションとは分け、セクション冒頭に「公式サイトに記載された事業・ブランド・サービスのページ名と説明文です。日本企業百科事典による検証は行っていません」と明記する。意図を示す語彙（注力・集中等）は使わず、事業系パスの種別（ブランド／製品・商品／サービス／事業）を事実ラベルとしてのみ付ける。
2. **取得方法**: 公式URL（有報の公告掲載方法から登録済みの websites.json。会社IDマッピングはこの登録を正とし、誤マッピングを自動確定しない）の sitemap.xml（robots.txt の Sitemap 行を優先し、インデックス型は子を辿る）から事業系パス（/business/ /service/ /products/ /brand/ と複数形）配下の項目ページを抽出し、各ページの og:title・og:description を原文どおりカード表示する。og:image は取得も表示もしない。タイトルのパンくず尾部（「事業紹介」「株式会社○○」等）はカードが会社ページ内にあるため落とすが、残す語は公式サイトの表示のまま。ニュース・IR・採用・会社情報等のパス、他言語版、他ドメインは除く。
3. **巡回作法**: robots.txt を遵守し（Disallow 対象は取得しない）、同一ホストへは直列＋間隔を置き、User-Agent にサービス名とURLを明示する。403/429 が返った会社はその時点で止める。応答はサイズ上限つきで読み、本文は保存しない。
4. **データは生成物としてコミットする**（src/data/brand-catalog.json、生成は scripts/pipeline/official-site.mjs）。1社3〜9件。既存の会社データ・出典・改訂記録は変更しない純粋追加。
5. **出せない会社はセクションを出さない**。3件に満たない会社はデータに含めず、空セクションや「情報なし」表示もしない。
6. **配置は開示セクションの後**（検証済み層の後に公式サイト由来層を置く）。セクションタブにも「ブランド」を追加する。

**実測結果（2026-12-07生成時点）**: 公式URL登録3,400社のうち取得済み1,281社で159社・1,145件（取得済みの12%）。標本100社の事前実測では23社（23%）だった。残りの会社の取得は継続中で、生成スクリプトの再実行でカタログは増える（出せない会社はセクションを出さない設計のため、途中経過でも表示は壊れない）。

**やらないこと**: og:image の表示、公式サイト本文の転載・要約、発信頻度と業績の相関表示。更新の自動化（週次再生成）は別途判断し、それまでは生成スクリプトの手動再実行で更新する（会社ごとの取得結果は .cache/official-site/ にキャッシュされ、再実行は差分のみ）。

**追記（2026-12-07、第3段）**: 同じ公式サイト取得で「企業の発表（公式サイト）」セクションを追加する。情報源は自社RSS/Atom（トップページの自動検出、WordPress型は /feed/ を確認）またはIR・ニュースページの日付隣接見出しリンク抽出で、PR TIMES・@Press・TDnetには依存しない。表示は見出し＋日付＋出典リンクのみで本文は取得も表示もしない。セクション冒頭に「以下は企業が発表した内容の見出しです。日本企業百科事典による検証は行っていません」と明記し、検証済み層と分ける。誤抽出対策として、同一リンク先が複数日付で繰り返されるカテゴリラベルの除外、汎用ラベル辞書、見出し前後のカテゴリ・日付・「記事を読む」等の除去を行い、直近400日以内の最新見出しを含む3件以上が取れた会社だけに出す（最大8件）。実測（2026-12-07生成時点）: 取得済み約1,430社で357社・2,619件（自社RSS 153社、IR抽出204社）。標本実測（合算50/100社）より低いのは、取得経路の接続失敗と鮮度条件による。残りの取得は継続中で再実行により増える。配置はブランドカタログの後、タブは「発表」。

**追記（2026-12-07、全社巡回後の訂正）**: 公式URL登録3,400社の全巡回を終えた時点で、到達できたのは約970社（ブランド186社、発表388社＝自社RSS 164社・IR抽出224社）にとどまった。原因を調べたところ、主因は接続失敗ではなく robots.txt 判定のバグだった。`Disallow: /*.exe$` のようなワイルドカード規則を `*` で切り捨てると `/` が残り、サイト全体を禁止扱いにしていた（アイホンの robots.txt で実証。修正前は到達不可、修正後はブランド9件・発表8件を取得）。robotsAllows を `*` ワイルドカードと `$` 終端に対応させ、Allow の最長一致優先も実装し、回帰テストを追加した。あわせて、実行環境の egress proxy が Node の fetch を全ホストでタイムアウトさせる一方 curl は通る状態を実測したため、`OFFICIAL_SITE_TRANSPORT=curl` で curl 経由に切り替えられるようにした（既定は fetch のまま）。未到達の約2,430社は、修正後の再巡回で増える見込み（到達できた約970社中ではブランド19%・発表40%で、標本実測23%・50%と大きくは離れていない）。再巡回はキャッシュ差分のみで、proxy の負荷を避けるため低並列で時間をかけて行う。表示社数は再生成のたびに増え、出せない会社にセクションを出さない設計のため途中経過でも表示は壊れない。

## JCE-228 — 2026-12-07: 企業・学校の受け皿（不足9）— 法人向けページは作らず、フッターと /about の1行から専用フォームへ

運営者承認（2026-12-07、解決案9）。採用の企業理解ページ・学校向け教材パックへの関心を持つ企業・学校が手を挙げる場所が無く、ヒアリングの母数がゼロのままだったため、受け皿だけを置く。目的は2026-12-20判定の材料としての計測であり、営業ページ・法人向け製品ページは作らない（/business は404のまま）。

**設計判断**:
1. **置くのは1行だけ**。フッターの Support 節と /about 末尾に「企業・学校の方へ」（英語 For companies and schools）の1行を置き、専用フォームへリンクする。商品の説明・料金・送客を示唆する表現は書かない。
2. **フォームは専用に新設し、既存2フォームと分ける**。お知らせ登録フォーム（JCE-193）は用途3択（診断結果／決算のお知らせ／学習の続き）で組織名・関心内容の欄が無く、流用すると用途別集計（学習進捗サーバ同期の開始ライン等）を汚す。汎用のお問い合わせフォームも組織名の欄が無く月次で数え分けられない。新設フォーム「日本企業百科事典｜企業・学校の方へ」の設問は、お名前・組織名・メールアドレス（返信先。3項目だけでは返信できないため加えた）・関心内容（採用の企業理解ページ／学校向け教材パック／その他）＋関心内容の詳細（任意）。
3. **数えるのはフォームの回答**。月次で回答数と関心内容の内訳を数える。クリックは既存の計測基盤にイベント名 `btob_inquiry_click` を1つ追加して数える（名前のみ、既存イベントは変更しない）。フォーム送信完了は自サイトから観測できないため、問い合わせ件数の正の数字はフォーム回答数とする（JCE-193と同じ割り切り）。
4. **個人情報の扱いは /privacy に明記**。お名前・組織名・メールアドレス・関心内容は返信のためだけに使う。

**やらないこと**: /business 等の法人向けページ新設、営業資料のサイト公開、自動返信・営業メールの仕組み、/contact の「掲載・取材・広告について」の変更。

## JCE-230 — 2026-12-07: デザイントークンの統一（ブランド色・角丸・影・余白）とスマホ表示の残件3点

運営者承認（2026-12-07「判断待ち3点とも進めて」）。新ホームUI（JCE-224）で ui.md の仕様値（プライマリ #0056A3・角丸16px）を採りつつ既存トークンと併存させた結果、トークン体系の外に残っていた部分を一本化する。見た目の値は原則として変えず、定義の所在だけを統一する。

**設計判断**:
1. **ブランド色は単一源**。`--brand: #0056a3` を globals.css の `:root` に1箇所だけ定義し、`--illustration-accent` は `var(--brand)` として派生させる。コンポーネントは `bg-brand` / `text-brand` / `text-brand-foreground` を使う（診断バナーの見出しラベルとボタン）。テーマで反転する `--ink`（リンク・データの藍）とは役割が違うため統合しない。
2. **角丸スケールを再定義**。`--radius`（0.5rem）を単一源として xs〜4xl の全段を倍率で導出する。従来 Tailwind の既定値が暗黙に効いていた 2xl（1rem＝ui.md のカード角丸16px）・3xl・4xl・xs を体系内に入れ、値は従来どおり。コンポーネントの任意値 `rounded-[2px]`（8箇所）と `rounded-[1rem]` は `rounded-xs` / `rounded-2xl` に置き換えた。プレミアムページのスマホモック枠 `rounded-[1.4rem]` と shadcn の `min(var(--radius-md),…)` 上限は意図的なものとして残す。
3. **影トークン**。`--shadow-sm`〜`--shadow-2xl` を定義し、形状は従来の Tailwind 既定どおり、色は中立黒から家の紺黒（oklch 262系）へ。ダークテーマでは影を深くする（10%の影は紺の夜に沈んで見えないため）。
4. **余白トークン**。間隔の基数 `--spacing: 0.25rem` を明示し、ページシェルの意味的寸法として `--spacing-gutter`（スマホ1rem／md以上2rem、`px-gutter`）と `--container-page`（80rem、`max-w-page`）を定義。ホームの開口部とゲートウェイで `max-w-7xl px-4 md:px-8` の組を置き換えた（値は同一）。全ページへの一括置換はせず、今後の編集で寄せていく。
5. **スマホ残件3点**（390px実測、本番スクリーンショットで確認）: ①診断バナー見出し「あなたに近い会社は？」が「あなたに近／い会社は？」と折れていたため、文字カラムを64%→76%に広げ見出しを流体サイズ＋`break-keep` にした。②比較ページの数値が `break-all` で単位の途中で折れていた（50兆6,850億／円）ため、数値と単位を分けて単位の前でだけ折れるようにし、スマホの数値サイズを一段下げた。会社見出し下の業界・決算期もスマホでは2行に分ける。③業界比較のセレクトが横並びで業界名（IT・ソフトウェア等）が切れていたため、スマホでは縦積みにした。
6. **回帰防止**: `tests/design-tokens.test.ts` がブランド色の単一定義・角丸全段の導出・影と余白のトークン・コンポーネントへの任意角丸とブランド色直書きの混入を検査する。

**やらないこと**: `--ink` 等テーマ色の変更、角丸・余白の値そのものの変更（見た目の再設計）、全ページのシェル一括置換、フォントサイズの任意値（text-[…]）の統一（別途判断）。

## JCE-231 — 2026-12-08: 企業詳細ページ再設計を本番の企業ページへ全面適用

運営者指示（2026-12-08「実装」）。2026-12-07仕様の再設計プレビュー（モック忠実化、ヘッダー画像＋業界位置チップ、スマホ圧縮、詳細説明の折りたたみ7か所、ヒーロー概要省略、注釈の最下部集約）を、プレビュー経路を廃して本番 `/companies/[company-id]` の本体にする。

**統合方針（情報を失わない）**:
1. **核は再設計**: ヘッダー（業界写真＋コントラスト確保＋業界位置ミニマップ＋基本情報欄）、上部固定のモード切替（就活生／投資家）とセクション選択、事業領域、給与・待遇・人的資本、事業内容・収益構造、財務推移、業界・競合比較、企業間ネットワーク、一次資料。詳細説明はタップで開く折りたたみ、注釈・出典・対象期注記・イメージ写真の旨はページ最下部の「注釈・出典」に集約する（共通部品 PageAnnotations）。
2. **既存セクションは詳細層として核の下に統合**: つながりの詳細（マップと関係の全一覧）、学ぶ（予測パネル）、事業の詳細（構造図と事業カード）、モノとお金、戦略と強み、財務の詳細（グラフ切替・四半期・プレミアムの業界比較と深掘り・比較の目安）、事業・ブランド（公式サイト）、企業の発表（公式サイト）、歴史、業界、出典と修正履歴。直近の開示は核の一次資料に一本化する。フォロー・公式サイト・通知・見比べる・共有・誤り報告・レポート導線・意味の層スナップショット・広告（figures-only除く）は維持する。旧ヒーローとKeyFactsは核に置き換わり削除する。
3. **不変条件**: 実データのみ。無い項目・セクションは欄ごと出さない（「非公開」「未収録」の空欄表示はしない）。画像は数値セクションに入れず、イメージ写真である旨は注釈側に明記する。競合比較は売上規模の近い会社の機械的並置で、順位・スコア・優劣判定はしない。自己資本比率はJCE-038の許容計算値に含まれないため競合比較表には載せない（プレミアム深掘り内の既存表示は従来どおり）。ネットワーク一覧は核では24件までとし、全件はつながりの詳細に置く。
4. **本社所在地**: EDINETコード一覧由来の都道府県・市区町村（headquartersRepository）が登録された会社だけ基本情報欄に出す。設立は沿革の記載、資本金は貸借対照表の印字値。
5. **英語版**: 核のUI・折りたたみ説明・注釈集約は日英併記（JCE-123の方式）。会社名はEDINETの英字名、業界名は対訳、事業概要・分類・関係説明はJCE-128の参考翻訳がある場合に英語を出す。
6. **詳細層の出典参照**: 統合した既存セクション内部の出典参照（SourceListの参照表示等）は、セクションの内容の一部として従来位置に残す。注釈集約の対象は再設計の核の注釈であり、詳細層の参照表示まで最下部へ移す改修は別途判断する。

**やらないこと**: 会社データの変更、新しい指標・順位・スコアの追加、プレミアム境界の変更（業界比較・深掘り・レポートのゲートは従来どおり）。

## JCE-232 — 2026-12-08: AdSense再審査も不承認（有用性の低いコンテンツ）への対応：薄い公開面の索引除外と編集層の拡充・導線

**背景（実測、2026-12-08）**: 2026-11-29却下への対策（JCE-162 アプリ殻6ページのnoindex・sitemap除外、/learnのcrawlable化、特集13本）後の再審査も、2026-12-08 00:18のメールで不承認。理由は前回と同じ「有用性の低いコンテンツ」（[サイト]ページで確認、ads.txtは承認済み）。サイトマップ実測は全4,048件で企業ページ3,889件（96.1%）、学習・特集・記事は59件（1.5%）。監査で新たに分かったこと: (1) figures-only公開176社（JCE-211、解説文なし・数値のみ）がsitemapに残り索引対象だった（広告はJCE-054で既に非表示）。(2) 特集×業界ランキング下位ページ（JCE-119、表と算出方法を持つ実質ページ）がsitemapに無かった。(3) 企業ページから編集層（特集・学習・記事）へのリンクが無く、編集層への導線はフッターとホームだけだった。(4) 企業ページ自体の本文は厚く（公開企業のデータ量中央値は十分）、薄さは構成の問題である。

**決めること**:
1. **figures-only公開ページを索引から外す**。ページ自体は残す（リンク・検索・数値の参照は従来どおり）が、`robots: { index: false, follow: true }` を付け、sitemapから除く。解説が書かれて通常公開になれば自動で索引に戻る。
2. **特集を6本追加する**（13本→19本）。売上高の規模分布、従業員規模の分布、給与と勤続の業界地図、本社所在地の集中、設立年代の分布、業界別の会社数と売上。いずれもJCE-074の規則どおり、掲載企業の印字値からビルド時に計算し、集計は計算値と明記する。SEO目的の水増しテキストは作らない。
3. **特集×業界ランキング下位ページと /indicators/ 一覧をsitemapに入れる**。既に索引対象で特集からリンクされている実質ページの、クロール構造上の欠落を埋める。
4. **企業ページに編集層への導線を置く**。その会社のデータに関係する特集（給与・海外売上・セグメント等の有無で機械的に選ぶ）と学習・記事へのリンクを、サーバー描画の節として全企業ページに置く。

**やらないこと**: 薄い自動生成記事の量産、用語44件の個別ページ化（説明文53〜113字で薄いページを増やすだけ）、企業ページ本文へのSEO目的の文章追加、無変更での再申請。再申請は本対策の本番反映と実測確認の後に行う（JCE-074の規則を継承）。

## JCE-233 — 2026-12-08: 学習サービス レベル0「お店の段」（模擬店）を本編の最下段に新設

運営者指示（2026-12-08「これ進めて」）。詳細設計（2026-12-04、フェーズ5）で運営者確認待ちだったレベル0の境界——架空のお店の金額を「会社の数字」ではなく「お店の例題」として明示する形——を運営者が確認し、実装する。

**決めること**:
1. **準備級「お店の段：模擬店で見る、売上と残り」5レッスンを本編の先頭に置く**（shop-sales／shop-costs／shop-cash／shop-borrow／shop-to-company、各5分・2問）。学園祭の模擬店で、売上と残りの区別、かかったお金を全部引くこと、増収と増益の違い、残りと手元の現金の時期のずれ、売れ残り、借りるお金は売上ではないこと、利息だけが費用であること、を体験し、最後のレッスンで模擬店の記録を会社の売上高・利益・貸借対照表へ置き換えて、入門級（前段）「会社と出会う」へ接続する。本編は10単元44レッスンになる。
2. **架空であることを全ての表示面で明示する**。単元紹介・各レッスン本文・学習ブロック・全問題文（冒頭に【架空の模擬店の例題】）・解説・出典表示（「架空の模擬店の例題（教材用の作例。実在企業の数字ではありません）」）に明記する。店に実在企業と誤認される名前は付けない。金額は円単位・日常の大きさの作例のみで、実在企業の数字は一切使わない。
3. **問題は著述問題の拡張（authored-story）として実装する**。structure-questions に kind "story" の10問を追加し、既存の束ね・プレイヤー・復習キューをそのまま使う。会社・出典レコード・対象期間は持たない（companyId null、sourceIds 空、period 空）。復習の概念層には「お店の収支」概念を追加し、答えた問題は本編と同じ間隔で復習に戻る。
4. **不変条件は変えない**。実在企業の数字は従来どおり生成問題の中で印字値・出典・対象期間つきでのみ現れる。レベル0の作例は会社の事実を述べず、一般的な仕組みだけを教える。判断語彙・投資助言・合成スコアは入れない（JCE-082／083維持）。無料／有料の境界と学習βの計測条件には触れない。

**やらないこと**: レベル1の再配置の変更（JCE-199で接続済み）、入門級第1レッスンの難度較正の変更（JCE-199で実施済み）、振り分け診断（設計P4、別途判断）、レベル6上級拡張（設計P5）。
## JCE-234 — 2026-12-08: 不足10（価値の階段）— 価格は変えず、プランの階段を /premium に見える形で置く

運営者指示（2026-12-08「これ進めて」）。制約集中計画の不足10（プレミアムの価値の階段が1段しかない）への対応。分析（2026-12-04）の提案どおり、価格体系そのものは学習βの判定線（中間確認2026-12-20、最終判定2027-01-31）が固定のため今は触らず、既にある段を1か所で見える形に整理する。

**決めること**:
1. **/premium に「プランの階段」節を置く**（比較表と申し込み欄の間）。4段を順に示す：①無料（企業タイプ診断の入口、会社ページ、学習レッスン、企業レポート1社・第1章の無料体験）②月額390円・企業タイプ診断プレミアム（診断の全機能と広告非表示、7日間無料試用、申込は診断サイト。企業レポートは開かないことを明記）③月額1,100円・プレミアム（有料β）（企業レポート・分析・印刷PDF・決算定期便メール・先行案内・広告非表示。学習レッスン自体は無料のままであることを明記）④企業・学校の方へ（価格表ではなく相談の受け皿として、JCE-228の専用フォームへ）。
2. **導線は既存の送り先に統一する**。診断は診断サイト、¥390の申込は診断サイトのプランページ、¥1,100の申込は同ページの申し込み欄、BtoBは既存フォーム（計測イベント btob_inquiry_click は従来どおり）。新しい申込経路・価格表示・商品は作らない。
3. **変えないもの**：価格（¥390／¥1,100）、無料／有料の境界、学習βの計測条件と判定線、権利判定（JCE-140の2プラン分離）。単品（1社レポート）・年額・季節性の文面差し替えは、計測の実測を持って最終判定後に議論する（不足10の提案の順序を維持）。

**やらないこと**: 価格変更、新プランの追加、無料範囲の拡大・縮小、BtoB商品ページの制作、計測条件に触れる変更。

## JCE-235 — 2026-12-08: 企業詳細ページのスマホ実機問題の修正とプレミアムレポート導線の最上部配置

運営者が実機スクリーンショットで報告した4点（2026-12-08）への対応。JCE-231の再設計そのものは変えない。

1. **右の空白**: 折り返し禁止（nowrap）の行（証券コード行・セクション見出し・基本情報の値）が画面幅を超えるとレイアウト幅が広がり、iOS Safariがページ全体を縮小表示して右に空白ができていた。スマホではそれらを折り返し可能にし、あわせてサイト全体で `html, body { overflow-x: clip }`（stickyを壊さないclip）として、どの要素もページを画面幅より広げられないようにする。マイページでも同じ症状が見えたため全体に適用する。
2. **モード切替の右側がタップしづらい**: 上部固定バーがモード切替とセクション選択チップを1行に詰め、投資家向けタブが高さ32pxの細片になっていた。スマホでは2段にし、モード切替は全幅を等分して高さ44px、チップはその下で横スクロールする。
3. **下のバーの重なり**: サイト共通の下部ナビ（ホーム／企業を探す／業界／比較／保存）と企業ページの下部タブ（概要／事業／業績／ネットワーク）がどちらも画面最下部に固定され重なっていた。運営者案の二段階構えで圧縮する: 企業ページのタブを共通ナビの直上に高さ2.5remで積み、両方とも押せる形にする。本文下部の余白は2本分を確保する。
4. **プレミアムレポートを一番上に**: レポートは一番の売り（運営者）ため、導線（ReportCta、JCE-126）を企業ページの最上部（ヒーローの前）に置く。プレミアムゲートと実プランによる遷移先の振り分け（JCE-171）は変えない。導線は引き続き1つだけ。

**やらないこと**: プレミアム境界・価格・計測条件の変更、再設計の構成変更、共通下部ナビの廃止。

## JCE-236 — 2026-12-08: 構築ロードマップ1→100の着手（送り先表・計測イベント・検証性の入口表示）

運営者指示（2026-12-08「1→100の構築ロードマップを作ってどんどん進めて」）。ロードマップ文書（market-expansion goal files/構築ロードマップ_1から100_2026-12-08.md）で現在地を30とし、31〜34（送り先と計測）を実装する。強みを強くする方法（2026-12-08）の方法1・4・2（百科側）に対応する。

**送り先表（1画面1目的・送り先は1つ）**: トップ→企業タイプ診断、特集・ランキング→企業ページ、企業ページ→プレミアムレポート（最上部、JCE-235）、診断結果→企業ページ（近い理由付き、診断側は次段）、企業ページ末尾→特集・学習・記事（JCE-232）、SNS→診断。表と違う導線は今後のステップで直す。

**決めること**:
1. **計測イベントの不足を埋める**。名前のみ・同意後のみというJCE-056の規則のまま、`home_to_diagnosis`（トップ診断バナー）、`company_to_learn`／`company_to_feature`（企業ページ末尾の編集層導線）、`verification_click`（検証説明へのクリック）を追加する。TrackedLinkに内部リンク対応（external=false、next/link）を足す。
2. **検証性を入口近くで見せる**。企業ページのレポート導線の下に「数字の出典は有価証券報告書（EDINET）です。検証のしかた」の1行と1リンク（/about#verification-heading）を置く。注釈の最下部集約（JCE-231）は崩さない最小表示とする。
3. **学習βの計測条件・価格・無料有料境界は変えない**。計測は既存の判定材料（フォーム・体験・有料・関心）を数えるための追加であり、条件そのものではない。

**やらないこと**: 診断サイト側の変更（次段、ステップ35）、新しい導線の追加、価格・境界・計測条件の変更、個人を特定する値の送信（イベントは名前のみ）。

## JCE-237 — 2026-12-08: 特集・ランキング第一画面の型統一（対象期・母数・出典の最小1行）

構築ロードマップ（1→100）のステップ37。方法3（検証可能性を入口近くで見せる）の続きで、JCE-236の企業ページ入口表示と同じ最小表示の型を特集・ランキングへ広げる。

**実測（統一前）**: 特集19本の第一画面は公開日・読了時間・「出典：有価証券報告書（EDINET）」だけで、対象期と母数は本文冒頭段落や見出し数字のラベルに散らばっていた。本社所在地（EDINETコードリスト）と設立年代（各社の沿革）は出典表示自体が実態とずれていた。特集×業界ランキングは母数が導入文の中に埋まり、対象期・出典は第一画面に無く、算出方法の箱（最下部）にも出典・対象期の行が無かった。業界ランキング（/rankings）も同様に第一画面に3点が無かった。

**決めること**:
1. **共通部品 ScopeLine**（src/components/feature/scope-line.tsx）を置き、特集・特集×業界ランキング・業界ランキングの第一画面（タイトル直下）に「対象期：…　対象：…社　出典：…」の最小1行を同じ順序・同じ型で出す。英語併記は既存の data-l 方式（JCE-123）に従う。
2. **特集は scope を型で必須化**する（Feature.scope、zod スキーマも同期）。母数は各特集の集計が実際に数えた会社数（ビルド時に計算、本文の数字と同一の変数）、対象期はその特集の集計対象期の言葉（各社の最新期／地域別・セグメント情報の対象事業年度／5期分など）。対象期が無い特集（本社所在地・設立年代）は対象期を出さず、出典を実態（EDINETコードリスト登録住所／各社の沿革の記載）に直す。データが無い項目を「非公開」とは書かない。
3. **ランキングの対象期は最多期を実測表示**する。特集×業界は行の対象期（期間）の最頻値とその社数、業界ランキングは順位をつけた業界だけを数えた決算期の最頻値と社数を出し、「会社により異なる」ことを同じ行に明記する。母数は並べた会社数（業界ランキングは業界数と計の会社数）。
4. **注釈の最下部集約は崩さない**。算出方法の箱・表の注記・出典一覧の位置と内容は変えず、第一画面は要約の1行だけ。新しい指標・順位・スコアは作らない。

**やらないこと**: 学習β計測条件・価格・無料有料境界の変更、集計方法や母数の定義変更、本文・表の数値変更。

## JCE-238 — 2026-12-08: 業界俯瞰ページの第一画面を「全体像→気になる会社」に統一

構築ロードマップ（1→100）のステップ41。業界ページ（20業界）の主送り先は企業ページ（JCE-236の送り先表）だが、第一画面は業界名だけで、規模・構造・対象期・出典はタブの下（仕組みの解説、プレミアムの数字）に分散し、企業ページへの導線は「企業」タブを開くまで無かった。

**決めること**:
1. **第一画面（ヘッダー、タイトルの直下）に全体像を置く**。特集・ランキングと同じ ScopeLine（JCE-237）で「対象期：主たる業界の各社の最新期（決算期は会社により異なり、最多は…）　対象：この業界に関係する掲載企業…社（主たる業界がこの業界の企業…社）　出典：有価証券報告書（EDINET）」の最小1行を出し、その下に業界の構成（調査済みの分類名。工程型は矢印、区分型は中点でつなぐ）を1行で示す。母数は実際に数えた掲載企業数、対象期の最多期は業界の数字（JCE-041）の決算期分布の実測値。データが無い項目（数字が無い業界の対象期、分類が無い業界の構成）は出さない。
2. **気になる会社への導線を第一画面に置く**。「気になる会社から見る」として、分類ごとに1社を例として挙げ（分類の掲載企業として調査済みの先頭の会社、重複は除く）、企業ページへ直接つなぐ。順位・代表・優劣の表示ではなく、その旨を小さく明記する。分類が無い場合は掲載企業の並びの先頭から挙げる。あわせて「この業界の企業…社をすべて見る」で企業タブへつなぐ。送り先は企業ページ1つに寄せる。
3. **計測イベント `industry_to_company` を追加する**（名前のみ・同意後のみ、JCE-056の規則）。第一画面の会社チップのクリックを数える。既存イベントは変更しない。
4. **タブの並びを本文の並びに合わせる**（仕組み→企業→数字→つながり→特集）。従来はタブだけ「つながり」が「数字」の前にあった。
5. **変えないもの**: 仕組みの解説と出典表示、分類カード、企業一覧、業界の数字のプレミアム境界（合計などの数字は第一画面に出さない）、注釈・出典の位置、学習β計測条件・価格・無料有料境界。新しい指標・順位・スコアは作らない。英語併記は既存の data-l 方式（JCE-123）に従う。

**やらないこと**: 業界の数字（売上合計等）の無料化、会社の代表選定やおすすめ表示、新しい導線先の追加。

## JCE-239 — 2026-12-08: 事業・工程から企業を探す入口（ロードマップ42）

構築ロードマップ（1→100）のステップ42。業界の工程・分類（調査済み20業界・102分類、配置は出典付き）は業界ページの「仕組み」タブの中にしか無く、会社名も業界名も分からない読者が「部品をつくる会社」「前工程の会社」のような事業・工程の言葉から入る入口が無かった。

**決めること**:
1. **業界ハブ（/industries）に「事業・工程から探す」タブを置く**（業界一覧の次）。調査済み業界ごとに、その工程・分類をチップで並べる。チップには分類名と、その分類に置かれた掲載企業数を出す。数は分類カードに実際に並ぶ掲載企業だけを数える（未掲載の配置は数えない）。分類が無い業界は出さない。並びは業界の分類体系の順で、順位・おすすめは付けない。
2. **送り先は業界ページの分類カード1つ**。チップは `/industries/<業界>#stage-<分類>` へつなぎ、分類カード（ValueChain）にアンカーidを付ける。隠れたタブの中へのハッシュは既存の仕組み（SectionTabs）がそのタブを開く。分類カードから企業ページへ進む既存の導線は変えない。
3. **計測イベント `process_to_industry` を追加する**（名前のみ・同意後のみ、JCE-056の規則）。工程・分類チップのクリックを数える。
4. **分解ビューは今回は接続しない**。部品画像の素材待ちと、生成モデルのライセンス再確認が残っており、本番判断はロードマップ86で行う。工程・分類の入口は既存の調査済み分類だけで成立させる。
5. **変えないもの**: 分類の内容・配置・出典表示、注釈の最下部集約、プレミアム境界、学習β計測条件・価格・無料有料境界。新しい指標・順位・スコアは作らない。英語併記は既存の data-l 方式（JCE-123）に従う。

**やらないこと**: 分解ビューの本番接続、新しい分類の作成、会社の代表選定やおすすめ表示、価格・境界・計測条件の変更。

## JCE-240 — 2026-12-08: 企業ページから競合・関連産業への探索導線の統一（ロードマップ43）

構築ロードマップ（1→100）のステップ43。企業ページの「業界」節は、業界の中での位置（分類チップ）を表示するがチップ自体は行き止まりで、「同じ業界の企業」は掲載順の先頭6社を機械的に並べるだけだった。関連産業（業界どうしの取引、調査済み）への導線は業界ページにしか無かった。一社を調べた後に競合・関連産業へ探索が広がる形（運営者の差別化軸）に寄せる。

**決めること**:
1. **分類チップを業界ページの分類カードへつなぐ**。JCE-239で付けた `#stage-<分類>` アンカーへリンクし、当社の位置だけでなく前後の工程・分類からも探索できるようにする。当社の分類の強調表示は変えない。
2. **「同じ業界の企業」は同じ分類の企業を先に並べる**。当社と同じ工程・分類に置かれた掲載企業を先に、それ以外を後に、各群の中は従来の並びのまま最大6社。順位・おすすめではなく、置かれた分類が同じであることだけが理由で、その旨は見出しの言葉（同じ分類の企業を先に表示）で示す。分類配置が無い会社は従来どおり。
3. **関連産業への導線を置く**。調査済み業界の取引リンク（仕入れる元／売る先、出典付き）がある場合、「つながる業界」として業界ページへのチップを並べる。説明文と出典は業界ページ側に置いたまま、ここでは名前と方向だけを示す。
4. **計測イベント `company_to_industry` を追加する**（名前のみ・同意後のみ、JCE-056の規則）。分類チップ・関連産業チップ・業界ページ導線のクリックを数える。
5. **変えないもの**: ネットワーク節（報告書記載の関係）、競合比較の選定方法、注釈の最下部集約、プレミアム境界、学習β計測条件・価格・無料有料境界。新しい指標・順位・スコアは作らない。英語併記は既存の data-l 方式（JCE-123）に従う。

**やらないこと**: 競合の代表選定やおすすめ表示、新しい関係データの作成、価格・境界・計測条件の変更。

## JCE-241 — 2026-12-08: ホームの企業タイプ診断バナーを圧縮し、イラスト装飾を外す

運営者の実機確認（2026-12-08）で、ホーム第一画面の診断バナー（JCE-188の最初の一歩、JCE-224の生成イラスト）が大きすぎ、人物・歯車・電球・地球・矢印の装飾と水色グラデーション面がAIっぽい、との指摘。企業詳細ページのEditorial Financial Intelligence（深いネイビー、明朝、細い罫線、抑制したアクセント）と調和させる。

**決めること**:
1. **バナーは平らなネイビーの面に明朝見出し**。生成イラストとグラデーションを外し、ラベル・見出し・1文・ボタンの最小構成にする。スマホでは縦積みで高さを約3分の2以下に圧縮し、検索・診断・業界タイルが第一画面に収まる形にする。デスクトップは横1行。
2. **業界タイルも同じ方向で最小限整える**。イラストは彩度を落とし、比率を4:3に圧縮、角丸とラベルチップを抑え、見出しは明朝にする。タイルの機能・送り先・★保存は変えない。
3. **変えないもの**: 診断が販売入口であること、送り先（診断サイト）、計測イベント `home_to_diagnosis`、文言の意味、学習β計測条件・価格・無料有料境界。新しい導線・指標・順位は作らない。

**やらないこと**: バナーの削除や診断導線の弱体化、新しい生成画像の追加、ホーム全体の再設計。

## JCE-242 — 2026-12-08: 検索の発見体験・特集の鮮度・ランキングの読み方の統一（ロードマップ44〜46）

構築ロードマップ（1→100）のステップ44〜46。検索は会社名・コード・事業名・製品名では引けるが、業界名や工程・分類名（例「部品」「完成車の製造」）では会社が引けず、空白区切りの複数語も連結一致しかしないため、会社名を知らない人の発見入口になっていなかった。特集の鮮度（いつ集計し直すか）とランキングの読み方（金額・値の区分であり優劣でない旨）も、ページごとに言葉が揃っていなかった。

**決めること**:
1. **検索索引に業界名と工程・分類名を入れる**。会社が置かれた業界・分類の名前（調査済み配置のみ）を haystack に加え、会社名なしでも事業・工程の言葉で会社が引ける形にする。表示する事実は増やさない（検索の照合だけ）。
2. **複数語は空白区切りのAND検索にする**。各語が名前・事業・業界・分類のいずれかに一致する会社だけを残す。単一語の順位付け（完全一致→前方一致→部分一致→本文一致、各層50音順）は変えない。
3. **検索の空状態と無結果に発見の入口を置く**。事業・工程の言葉の例（部品、半導体、ドラッグストア等）と、事業・工程から探す入口（業界ハブ）への導線を示す。送り先は検索結果と業界ハブに限る。
4. **特集の鮮度を明示する**。特集一覧に、数字は掲載データの更新にあわせてサイト公開時に集計し直すことと、各特集の対象期は冒頭の1行で示すことを書く。新しい日付や更新頻度の約束は作らない。
5. **ランキングの読み方を統一する**。業界ランキングと特集×業界ランキングの冒頭に、並びは値の大きさの順であり、金額・値の区分であって優劣の判定ではない旨を同じ言葉で置く。
6. **変えないもの**: 検索の順位付けの考え方、注釈の最下部集約、プレミアム境界、学習β計測条件・価格・無料有料境界。新しい指標・順位・スコアは作らない。

**やらないこと**: 検索結果のおすすめ順・人気順、表示事実の追加、価格・境界・計測条件の変更。

## JCE-243 — 2026-12-08: デジタル庁デザインシステムの操作性原則を応用する

運営者の指示（2026-12-08）でデジタル庁デザインシステム（DADS、https://design.digital.go.jp/dads/ ）を分析し、素材を取得した（ドキュメントMarkdown一式・コードスニペットHTML/React版・デザイントークンnpm。ライセンスは本体が出典記載、FigmaがCC BY 4.0、コードがMIT）。JCEの編集的な見た目（ネイビー・明朝・細い罫線）は変えず、読みやすさ・押しやすさの原則だけを取り入れる。出典：デジタル庁デザインシステムウェブサイト https://design.digital.go.jp/dads/ のコンテンツを加工して作成。

**決めること**:
1. **押せるものの下限を44pxにする**（DADSのターゲット領域）。`--target-min: 2.75rem` をトークン化し、`.tap-target` ユーティリティとボタン部品の既定・大・アイコンサイズに適用する。小さいボタン（xs/sm）は見た目を変えず、疑似要素で当たり判定だけ44pxへ広げる（DADSの余白で確保する方法）。
2. **フォーカス表示を強くする**。2px→3px（`--focus-width`）、ボタン部品のリングは半透明をやめて実色にする。Windowsの強制カラーモードでもフォーカスと入力欄の枠が消えないようにする。
3. **フォームの文字は16px以上、一行の入力欄は44px**（DADSの本文基準16px）。iOS Safariのフォーカス時ズームも防ぐ。チェックボックス・ラジオ・レンジは対象外で、ラベルが当たり判定になる。
4. **入力欄の枠線を非テキスト3:1以上にする**（DADSの共通カラー）。ライトは oklch(0.62)（白地で約3.6:1）、ダークは半透明をやめて実色にする。装飾の細い罫線（--border）は編集的な見た目として従来どおりで、操作部品の枠とは分ける。
5. **訪問済みリンクを色でも区別する**（DADSのリンクカラー）。下線は従来どおりで、色だけに頼らない。
6. **変えないもの**: ブランド色 #0056A3（白地で約7.3:1、DADSのプライマリー基準4.5:1を満たす。DADSの青 #0017C1 へは変えない）、明朝の見出しと本文の行間（DADSのサンセリフ・行間150〜175%より広い現行を維持）、余白の4px基準（8pxの倍数を含む）、注釈の最下部集約、学習β計測条件・価格・無料有料境界。本文14px未満の小さな注記は、注釈集約の方針と衝突するため今回は一括では変えず、残件として記録する。

**やらないこと**: DADSのコンポーネント見た目の移植、Figmaデータの取り込み（Figma会員登録が必要で未取得）、イラストレーション素材の使用（AIっぽい装飾を減らす方針と逆のため）。

## JCE-244 — 2026-12-09: 直近の開示を決算シーズンの入口にする（ロードマップ47）

構築ロードマップ（1→100）のステップ47。直近の開示（JCE-225、週次自動更新JCE-226）は企業ページの中にしかなく、決算の書類が出た会社から入る入口がなかった。あわせて、ランキング一覧ページに残っていた旧文言をJCE-242の統一文言にそろえる。

**決めること**:
1. **「直近の開示」ページ（/disclosures）を新設する**。掲載企業全体のEDINET提出書類を提出日の新しい順に日付見出しで並べ（直近200件）、会社名から企業ページへ、書類名から原文PDFへ1手で開ける。書類名はEDINETの表示のまま、種類ラベル付き、要約・判定なし。第一画面にScopeLine（取得日・件数・対象社数・出典）を置き、注釈・出典は最下部に集約する。
2. **送り先は企業ページ1つ**。計測イベント `disclosures_to_company` を追加する（名前のみ・同意後のみ、JCE-056維持）。ヘッダーメニューとフッターから到達できるようにし、サイトマップに収録する。
3. **ランキング一覧の旧文言を統一する**。「業界の良し悪しを示すものではありません」を「並びは値の大きさの順で、金額・値の区分であって業界の優劣の判定ではありません」にそろえる（JCE-242の残件）。
4. **変えないもの**: 開示データの生成・週次更新の仕組み、注釈の最下部集約、プレミアム境界、学習β計測条件・価格・無料有料境界。新しい指標・順位・スコアは作らない。提出の速さや書類の種類で優劣を示さない。

**やらないこと**: 開示内容の要約・AI生成文、決算短信（TDnet）の取り込み、通知の新設、価格・境界・計測条件の変更。

## JCE-245 — 2026-12-09: 企業ページ末尾から、その会社の数字を使った1問へ1手（ロードマップ51）

構築ロードマップ（1→100）のステップ51（方法6）。企業ページ末尾の学習導線（JCE-232・JCE-236）は /learn へのカードだけで、その会社を読んだ続きとして学習が開ける形になっていなかった。末尾でそのまま1問に答えられる形にし、答えた先にレッスンへの導線を置く。

**決めること**:
1. **1問は純利益率の区分当てにする**。最新期の印字値（売上高に当たる行と純利益に当たる行、行名は報告書の表記のまま）を対象期・出典（有価証券報告書の題名、EDINET）とあわせて示し、純利益率（JCE-038で許容された計算値、式を併記）が「マイナス（0%未満）／0%以上3%未満／3%以上10%未満／10%以上」のどの区分かを選ぶ。選択そのものが回答で（1手）、その場で計算値と式を示す。区分は割合の区分であって優劣の判定ではない旨を答えに併記する（JCE-242の読み方と同型）。営業利益率は使わない（許容計算値の範囲外のため）。
2. **出せない会社では出さない**。最新期のどちらかの印字値が無い、売上が0以下、売上と純利益の集計範囲が異なる（範囲が違う2列の比は利益率ではない）、出典に辿れない、のいずれかでは1問を置かず、従来の特集・学習・記事カードだけにする。小数1桁の表示値が区分の境界を跨ぐ会社（例：2.96%が3.0%と表示され次の区分に見える）も、問題と答えが食い違うため出さない。実測（2026-12-09、公開3,888社）：出せる3,837社、出せない51社（印字値の欠落10社、集計範囲の不一致5社、表示が境界を跨ぐ36社）。
3. **計測イベント `company_quiz_answer` を追加する**（名前のみ・同意後のみ、JCE-056維持。最初の回答だけを数え、正誤・会社・選んだ区分は送らない）。答えた先のレッスン導線は既存の `company_to_learn` で数える。
4. **変えないもの**: 注釈・出典の最下部集約（1問の出典1行は数字の直下の最小表示で、集約部は不変）、学習の中身・進捗の記録（この1問はレッスン完了や復習キューには入れない）、プレミアム境界、学習β計測条件・価格・無料有料境界。新しい指標・順位・スコア・格付け・投資助言は作らない。

**やらないこと**: 会社ごとの問題の手書き、営業利益率など許容外の計算値の追加、回答の保存・サーバー送信、学習βの計測条件の変更。

## JCE-246 — 2026-12-09: 予測→開示→照合を企業ページの続きにする接続（ロードマップ52）

構築ロードマップ（1→100）のステップ52。予測→開示→照合の部品は既にあった（企業ページの予測パネルJCE-083、直近の開示JCE-244、企業ページ末尾の1問JCE-245）が、部品の間がつながっていなかった。1問に答えた先はレッスンだけで、その会社の次の決算への予測には戻れず、直近の開示の各行からは企業ページの先頭にしか開けず、予測を記録した先では次の書類がどこに並ぶか示されていなかった。新しい部品は作らず、既存の3点を1手ずつでつなぐ。

**決めること**:
1. **1問の答えの送り先を、その会社の予測パネルにする**。答えた先の1手は「次の開示で答え合わせ：この会社の次の決算を予測する」で、同一ページの予測パネル（#prediction）へ開く。パネルが無い会社（予測の基準にできる期が掲載されていない）では従来どおりレッスンが送り先で、送り先は常に1つ。パネルの有無は企業ページ本体と同じ判定（予測データの期があるか）で決め、死んだアンカーは作らない。
2. **直近の開示の各行から、その会社の照合へ1手で開けるようにする**。予測パネルを持つ会社の行にだけ「予測と照合」を置き、企業ページの予測パネルへ直接開く。予測を置いた読者は新しい書類の行から答え合わせへ、置いていない読者は次の予測を置く場所へ、同じ1手で着く。会社名→企業ページ、書類名→原文PDFの既存の送り先（JCE-244）は変えない。冒頭の説明にこの1手を1文で示す。
3. **予測を記録した先に、開示の置き場所を示す**。記録後の文に直近の開示へのリンクを入れ、新しい書類はそこに並び、そこからこの会社の照合へ戻れることを示す。答え合わせがこの場所に表示される既存の約束（JCE-203）とメール通知の案内は変えない。
4. **計測イベント `company_to_prediction` と `disclosures_to_prediction` を追加する**（名前のみ・同意後のみ、JCE-056維持。会社・予測の内容・正誤は送らない）。予測の記録そのものは既存の `prediction_set` で数える。
5. **変えないもの**: 予測・照合の仕組みと記録の保存先（このブラウザのみ）、開示データの生成・週次更新、注釈の最下部集約、プレミアム境界、学習β計測条件・価格・無料有料境界。新しい指標・順位・スコア・格付け・投資助言は作らない。

**やらないこと**: 予測パネルの新設・複製、通知の新設、開示内容の要約、価格・境界・計測条件の変更。

## JCE-247 — 2026-12-09: 学習入口・復習・セクター別トラックの第一画面をサーバー描画で固定する（ロードマップ53〜55）

構築ロードマップ（1→100）のステップ53〜55。復習キュー（JCE-192、間隔1→3→7→21→45→90日）、セクター別トラック（JCE-229、小売・IT）、学習の棚（JCE-088、今日の訓練と次のレッスン）の仕組みは既にあったが、第一画面がクライアント描画に依存していた。/learn は「どこから始めるか」がハイドレーション後でないと読めず、/learn/review はcanonicalが/learnを指し、説明文もサーバー描画されていなかった。トラックページは読み込み中の1行で開いていた。仕組みは変えず、第一画面の型だけを固定する。

**決めること**:
1. **/learn の冒頭に、サーバー描画の開始導線を1つ置く**。「はじめての方は、最初のレッスン（題名・約◯分）から」で最初のレッスンへ1手。題名と分数はレッスン目録から機械的に取る。戻ってきた読者の次の1手は従来どおり棚の中の「今日の訓練」が示し、送り先は増やさない。
2. **/learn/review のcanonicalを自ページに直し、間隔の説明をサーバー描画する**。正解で1日→3日→7日→21日→45日→90日と遠くなり、間違えると翌日に戻ること、遅れても失われないことを冒頭に示し、学習の棚への戻り道を置く。間隔の数値は復習キューの定義から機械的に取る。
3. **トラックページの冒頭に、トラック名・レッスン数・合計分数と棚への戻り道をサーバー描画する**。読み物のサーバー描画（JCE-229）はそのまま。
4. **変えないもの**: 復習の間隔と判定、トラックの中身と解放条件、学習の進捗の保存先（このブラウザのみ）、計測イベント、プレミアム境界、学習β計測条件・価格・無料有料境界。

**やらないこと**: 新しいレッスン・トラックの追加、間隔の変更、進捗のサーバー保存、価格・境界・計測条件の変更。

## JCE-248 — 2026-12-09: フォローした会社の決算から予測の答え合わせへ1手で開けるようにし、βの価値説明を場面に接続する（ロードマップ57・58）

構築ロードマップ（1→100）のステップ57・58。ステップ58は文面のみで、価格の階段（JCE-234）の月額1,100円の段に、決算の夜と就活の場面で開く段であることを1文で示す。価格・境界・計測条件は変えない。継続ループの部品は既にあった（フォロー、通知ベルとお知らせJCE-052、予測パネルJCE-083、直近の開示との接続JCE-246）が、フォローした会社の新しい決算がお知らせに並んでも、その会社に予測を置いているかどうかは分からず、答え合わせには企業ページの財務セクションから予測パネルまで辿る必要があった。マイページのマイ企業図鑑も、答え合わせが見られる旨を言うだけで、お知らせへの1手が無かった。新しい部品は作らず、既存の置き場所同士を1手ずつでつなぐ。

**決めること**:
1. **お知らせの各行で、予測を置いている会社には答え合わせへの1手を置く**。このブラウザの予測記録（predictionsStore）にある会社の行にだけ「置いておいた予測があります」と「予測の答え合わせを見る」を示し、企業ページの予測パネル（#prediction）へ直接開く。予測の有無・内容はこのブラウザの中だけで判定し、サーバーへ送らない。既存の送り先（会社名・書類→企業ページの財務セクション）は変えない。
2. **マイ企業図鑑からお知らせへ1手で開けるようにする**。フォローした会社の新しい決算が並ぶ場所として、お知らせへのリンクを説明文に置く。
3. **計測イベント `notifications_to_prediction` を追加する**（名前のみ・同意後のみ、JCE-056維持。会社・予測の内容・正誤は送らない）。
4. **変えないもの**: フォロー・予測の保存先（このブラウザのみ、プレミアム同期の境界も不変）、通知の送り方（メール・ブラウザ通知の選択制）、開示データの生成、注釈の最下部集約、学習β計測条件・価格・無料有料境界。新しい指標・順位・スコア・格付け・投資助言は作らない。

**やらないこと**: 通知の新設・自動送信、予測記録のサーバー保存、価格・境界・計測条件の変更。
## JCE-249 — 2026-12-09: 業界ページ第一画面から対象期の行を外し、業界の構成を隠す

運営者の実機確認（2026-12-09、建設業界ページ）の指示「ここの対象基を無くして、業界の構成は隠して」。JCE-238で第一画面に置いたScopeLine（対象期・対象・出典）と「業界の構成」の1行が、スマホの第一画面を文字で埋めていた。注釈の最下部集約（2026-12-08）と、説明を隠してタップで見れる形（2026-12-08）の方針にそろえる。

**決めること**:
1. **対象期・対象・出典の行を第一画面から外し、最下部の注釈・出典へ移す**。情報自体は消さず、共通部品PageAnnotationsの「対象期・対象・出典」としてページ最下部に置く。文言と数値はJCE-237/JCE-238のまま（対象期は主たる業界の各社の最新期と最多の決算期・社数、対象は関係する掲載企業数と主たる業界の企業数、出典は有価証券報告書（EDINET））。
2. **「業界の構成」はタップで開く折りたたみに隠す**。閉じた状態は「業界の構成を見る ＋」の1行（44pxの当たり判定、JCE-243）だけが残り、開くと分類の連なり（chainは→、それ以外は・）がその場に現れる。分類の中身と順序は変えない。
3. **会社チップ「気になる会社から見る」は第一画面に残す**。分類ごとに1社の例と「すべて見る」への導線、計測イベント `industry_to_company` は不変。第一画面は業界名と、見る会社を選ぶ場所になる。
4. **変えないもの**: 特集・ランキング・直近の開示のScopeLine（JCE-237/JCE-244。今回の指示は業界ページのみ）、業界の数字のプレミアム境界、タブの構成と順序、学習β計測条件・価格・無料有料境界。新しい指標・順位・スコアは作らない。

**やらないこと**: 対象期・対象・出典の削除、分類の並び替えや代表会社の選定、価格・境界・計測条件の変更。

## JCE-250 — 2026-12-09: 決算の夜の型を固定し、企業ページ第一画面に最新の開示を1行置く（ロードマップ61・62）

構築ロードマップ（1→100）のステップ61・62。決算シーズン入口（JCE-244）と予測→開示→照合の接続（JCE-246）はあったが、決算の夜に読者が何をどの順で読むかの型が画面に無く、企業ページでは意味の結論（スナップショット）と直近の開示が離れていた（開示は一次資料セクション）。新しい部品・要約は作らず、既存の置き場所に型を示す。

**決めること**:
1. **直近の開示の冒頭に「決算の夜の読み方」3手順を置く**。1.出た会社を選ぶ、2.企業ページ冒頭で何が儲かっているか3分で読む、3.予測と照合で答え合わせ。各手順の送り先は1つで、既存の会社名→企業ページ、書類名→原文PDF、「予測と照合」の送り先は変えない。
2. **一覧の後に、会社が決まっていない読者の送り先を1つ置く**。企業タイプ診断（販売入口）へのリンク1件、UTM付き。計測イベント `disclosures_to_diagnosis` を追加する（名前のみ・同意後のみ、JCE-056維持）。
3. **企業ページの意味スナップショットの直下に、最新の開示を1行置く**。提出日と書類名（EDINET表示のまま）で、書類名→原文PDF、開示の一覧（#detail-filings）への1手。開示が一覧に無い会社は出さない。注釈・出典の最下部集約は崩さない（出典の説明は従来どおり最下部と一次資料セクション）。
4. **変えないもの**: 開示データの生成・週次更新、予測・照合の仕組み、プレミアム境界、学習β計測条件・価格・無料有料境界。開示内容の要約・判定、新しい指標・順位・スコア・投資助言は作らない。

**やらないこと**: 決算短信の数値取り込み、開示の要約生成、通知の新設、価格・境界・計測条件の変更。

## JCE-251 — 2026-12-09: 授業場面の教材パック目次と1単元見本を公開する（ロードマップ64・66）

構築ロードマップ（1→100）のステップ64と66。BtoB受け皿（JCE-228）はフォームへの1行だけで、学校の先生が「授業で何ができるか」を持ち帰って検討できる物が無かった（方法5：聞く前に、持ち帰れる物を見せる）。新しい教材コンテンツは作らず、公開中の学習コースそのものを目次と見本にする。

**決めること**:
1. **`/school/` に教材パックの目次と1単元見本を置く**。目次は公開中の学習コース（LESSON_CATALOG）の単元・レッスン数・分数をそのまま数えて示し、見本は第1単元のレッスンをそのまま開ける形にする。対象期・母数・出典の1行（ScopeLine）と注釈・出典の最下部集約は既存の型どおり。模擬店単元の架空明示も注釈に残す。
2. **送り先は1つ**。相談の受け皿である企業・学校専用フォーム（JCE-228）へのボタン1件。計測イベント `school_to_btob` を追加する（名前のみ・同意後のみ、JCE-056維持）。
3. **導線（66）**: /about の「企業・学校の方へ」とフッターから1手で開けるようにし、サイトマップに収録する。
4. **変えないもの**: 学習コースの中身・復習間隔、価格・無料有料境界（価格はこのページに示さない）、学習β計測条件、フォームの項目。新しい指標・順位・スコア・格付け・投資助言は作らない。

**やらないこと**: 教材の新規執筆、学校向け価格表の掲示、申し込み・決済の新設、価格・境界・計測条件の変更。

## JCE-252 — 2026-12-09: 採用場面の企業理解ページ見本を公開する（ロードマップ65）

構築ロードマップ（1→100）のステップ65。BtoB受け皿（JCE-228）と授業見本（JCE-251）はあったが、採用担当者が「説明会の前に応募者へ何を渡せるか」を持ち帰って検討できる物が無かった（方法5：聞く前に、持ち帰れる物を見せる）。新しい採用向けコンテンツや数字は作らず、公開中の企業ページそのものを見本にする。

**決めること**:
1. **`/recruiting/` に企業理解ページの見本を置く**。見本は公開中の企業ページ（トヨタ自動車）へのリンク1件で、応募者の読み順（事業と業界の位置→給与・勤続と財務推移→直近の開示と原文PDF）を3手順で示す。対象期・母数・出典の1行（ScopeLine）と注釈・出典の最下部集約は既存の型どおり。
2. **送り先は1つ**。相談の受け皿である企業・学校専用フォーム（JCE-228）へのボタン1件。計測イベント `recruiting_to_btob` を追加する（名前のみ・同意後のみ、JCE-056維持）。
3. **導線**: /about の「企業・学校の方へ」から1手で開けるようにし、サイトマップに収録する。
4. **変えないもの**: 企業ページの中身、価格・無料有料境界（価格はこのページに示さない）、学習β計測条件、フォームの項目。新しい指標・順位・スコア・格付け・投資助言は作らない。

**やらないこと**: 採用向け価格表の掲示、企業ごとのカスタムページ生成、申し込み・決済の新設、価格・境界・計測条件の変更。

## JCE-253 — 2026-12-09: レポート第1章無料体験から有料への遷移を計測する（ロードマップ71）

構築ロードマップ（1→100）のステップ71。無料体験（JCE-189、1ブラウザ1社・第1章）と有料導線（ReportGate、/premium、Stripe Payment Link ¥1,100 β）はあったが、遷移は数えられていなかった。既存イベントは `report_preview_open`（体験枠を初めて取った瞬間のみ）と `begin_checkout`（/premium の申込クリックと旧経路）だけで、プレビューの表示（再訪含む）、プレビューからプレミアム案内へのクリック、/premium の無料体験の誘いからの出発は無計測で、/learn の有料β申込クリック（BetaOffer）だけ決済開始に数えられていなかった。新しい画面・導線は作らず、不足する遷移だけを既存の計測の型で数える。

**決めること**:
1. **遷移イベントを3件追加する**（名前のみ・同意後のみ、JCE-056維持。会社名・金額・個人を特定する値は送らない）。`premium_to_report_preview`（/premium「まず1社、無料で読む」の会社選択クリック）、`report_preview_view`（無料体験が実際に表示された訪問。1回の表示につき1件で、`report_preview_open` の「枠を取った瞬間」とは分けて数える）、`report_preview_to_premium`（体験中の帯と、2章以降の案内から /premium へのクリック）。
2. **決済開始の数え漏れを埋める**。/learn の有料β申込クリックにも既存の `begin_checkout` を付け、Stripe への出発をすべて同じ名前で数える。週次記録では、プレビュー表示→有料案内→決済開始の順に並べ、`begin_checkout` には体験経由以外の出発も含まれることを明記して読む（経路の特定はしない）。
3. **変えないもの**: 学習β計測条件・価格（¥390／¥1,100）・無料有料境界、プレミアムゲートの開閉（PREMIUM_FEATURES_OPEN）、無料体験の範囲（1社・第1章）、送り先1つの型、注釈の最下部集約。新しい指標・順位・スコア・格付け・投資助言は作らない。

**やらないこと**: 経路・会社・金額をイベントに載せること、価格・境界・計測条件の変更、体験範囲の拡大。

## JCE-255 — 2026-12-09: 英語特集・ランキングの検索入口をメタデータで開く（ロードマップ81）

構築ロードマップ（1→100）のステップ81。特集19本と特集×業界ランキング約238件は本文が日英併記（同一URL）だが、検索に出る title・description・OG は日本語のみで、英語で検索する読者には入口が見えていなかった。特集タイトル・副題とランキング指標の一部は英訳辞書（UI_DICTIONARY_EN）にも無く、英語表示では日本語のまま残っていた。

**決めること**:
1. **英訳辞書の不足を補う**。特集タイトル・副題（計算値で組み立てる1件を除く）とランキング指標のうち辞書に無い30件を追加する。本文の英語表示も同じ辞書を読むため、表示と検索の両方がそろう。
2. **メタデータに英語を併記する**。特集一覧・特集詳細・ランキングの title／description／OG に、辞書の英語（業界名は INDUSTRY_LABELS の nameEn）を日本語の後ろへ足す。辞書に無い文字列は日本語のみのままにし、推測で英訳を作らない。
3. **回帰テストで固定する**。全特集のタイトル・固定副題、全ランキング指標、業界英語名が辞書・ラベルに存在することをテストで守り、新しい特集が英語入口を黙って失わないようにする。
4. **変えないもの**: URL構造（英語専用URLは作らない）、学習β計測条件・価格・無料有料境界、送り先1つの型、注釈の最下部集約。本文の文面・数字・順位付けは変えない。

**やらないこと**: 英語専用ページ・hreflang の新設（同一URL併記の現行型を維持）、機械翻訳の無断追加、計測条件の変更。

## JCE-257 — 2026-12-09: 英語版の送り先を固定し、英語需要を数える（ロードマップ82）

構築ロードマップ（1→100）のステップ82。81（JCE-255）で英語の検索入口を開いたが、英語で入った読者の送り先は固定されていなかった。特集・記事の末尾の送り先（企業タイプ診断、JCE-204）は見出しだけ英語で本文とリンク文言が日本語のみであり、英語表示を選んだ読者の数も数えられていなかったため、83（英語圏の需要計測と継続判定）の材料がなかった。

**決めること**:
1. **送り先は言語で変えない**。特集・記事の末尾は英語表示でも同じ企業タイプ診断1件で、文面を日英併記にし、診断自体は日本語であることを英語文面に明記する。計測イベント `article_to_diagnosis` も共通のままにし、漏斗の段を言語で割らない。
2. **英語需要を数える**。表示言語を英語へ切り替えた瞬間に計測イベント `language_to_english` を追加する（名前のみ・同意後のみ、JCE-056維持。保存済みの選択での再訪は数えず、新しい需要として読む）。週次漏斗記録に英語の行を足し、83の判定材料にする。
3. **変えないもの**: URL構造（英語専用URLは作らない）、学習β計測条件・価格・無料有料境界、送り先1つの型、注釈の最下部集約。診断サイト自体の英語化はしない（需要の実測後に判断する）。

**やらないこと**: 英語専用ページ・診断の英語版の新設、言語別の価格・境界、計測条件の変更。

## JCE-258 — 2026-12-09: 企業ページの「事業領域」セクションを省く

運営者の実機確認（2026-12-09）で、企業詳細再設計（JCE-231）で置いた「事業領域」の分類カード群は場所を食うだけで意味が薄いと判断された。業界の中の位置はヒーローの分類チップ（当社の印付き）で既に示しており、カード群はその繰り返しになっていた。

**決めること**:
1. **「事業領域」見出しと分類カード群を表示から省く**。セクションのチップ（上部固定バー）と下部タブ「事業」の参照も合わせて整理し、下部タブはセグメント（事業内容・収益構造）がある会社だけに出す。英語版（Business areas）も同様に省く。
2. **残すもの**: ヒーロー内の分類チップ（当社の位置表示）、「事業内容を詳しく見る」の折りたたみ（事業概要・当社が置かれた分類の説明・セグメントへの案内）、事業の詳細・セグメント等の既存セクション。最下部の注釈は「業界の中の位置」として、チップの「当社」の印の説明に書き換えて残す。
3. **変えないもの**: 分類データそのもの（業界ページ・検索・診断の分類利用は不変）、価格・無料有料境界、学習β計測条件。新しい指標・順位・スコア・投資助言は作らない。

**やらないこと**: 分類データの削除、業界ページの構成表示の変更、価格・境界・計測条件の変更。

## JCE-259 — 2026-12-09: 企業レポート導線をヒーロー画像の下へ移し、細い1行にコンパクト化する

運営者指示（2026-12-09、実機確認）:「企業レポートをコンパクトにして企業名を邪魔しないようにして。画像の下に設置してデザインの邪魔をしないように。」JCE-235（2026-12-08「プレミアムレポートは1番の売りなので一番上に配置」）で企業ページ最上部に置いた大きなネイビーカードが、企業名ヒーローより先に目に入り、第一画面の主役を奪っていた。今回の指示が配置を更新する。

**決めること**:
1. **導線はヒーロー画像（企業名・分類チップ）の直下に置く**。企業名が第一画面で最初に見える形にし、基本情報ストリップ（設立・本社所在地・資本金）の前に細い1行として差し込む。入口は従来どおり1つだけ。
2. **コンパクトな1行にする**。大きなネイビー面のカードをやめ、細い罫線と左のネイビーの縦罫、明朝の見出し「企業レポート」、プレミアム表示、短い説明（スマホでは省略）、矢印だけにする。高さは44pxの当たり判定を下限とし、説明の詳細はタップ先（/premium またはレポート）に任せる。
3. **出典1行と検証説明リンクもヒーローの下へ移す**。JCE-236の「入口近くに検証性」は保ちつつ、企業名より上に置かない。注釈・出典の最下部集約（JCE-231）は崩さない。
4. **変えないもの**: プレミアムゲートと実プランによる送り先（JCE-171）、計測イベント `verification_click`、学習β計測条件・価格・無料有料境界。新しい指標・順位・スコアは作らない。

**やらないこと**: レポート本文・無料体験範囲の変更、導線の複数化、価格・境界・計測条件の変更。

## JCE-260 — 2026-12-09: 比較画面に就活生モード／投資家モードを足す

運営者提示の提案（2026-12-09）とプレビュー確認を経た実装。比較画面は売上高・純利益・純利益率・5期の売上高の伸び・従業員数（連結）・海外売上高比率の総合の読みだけがあり、ホームと企業ページにある就活生／投資家の目的別の読みが比較に無かった。追加項目は登録済み印字値と、式を併記した計算値の範囲に限る。

**決めること**:
1. **モード切替を置く**。会社列固定と比較バーの形（2026-12-06）は崩さず、［総合］［就活生モード］［投資家モード］のセグメント切替で項目と並び順だけを差し替える。送り先は増やさず、計測はモード切替イベント `compare_mode_switch` 1件（名前のみ・同意後のみ、JCE-056維持）。
2. **就活生モードの項目**。平均年間給与（提出会社）→平均勤続年数（提出会社）→従業員数（提出会社）→従業員数（連結）→提出会社の従業員の割合→従業員1人あたり売上高→同純利益→売上高→純利益率。給与・勤続・提出会社従業員は【従業員の状況】の印字どおりで、「提出会社」と明記して連結と混同させない。平均年齢と人的資本開示の各比率（育休・有給取得率、女性管理職比率、男女間賃金差異）は登録フィールドが無いため入れない（登録パイプラインを別途決めてから）。
3. **投資家モードの項目**。売上高→営業利益→営業利益率→純利益→純利益率→営業キャッシュフロー→フリーキャッシュフロー→自己資本比率→1株当たり配当額（提出会社）。営業利益・営業CFは財務諸表詳細の最新期の印字行のみを使い（中間利益行を営業利益と混ぜない）、最新期と期の合わない諸表は行ごと使わない。**営業利益・営業CFとその派生（営業利益率・フリーCF）は、比較する全社に値がそろう時だけ行を表示し、1社でも欠けたら行ごと出さない**（運営者決定 2026-12-09。「データなし」のセルは会社の開示不足と誤読されるため使わない）。ROE・ROAは不変条件4により入れない。配当性向は配当総額の登録が無く近似になるため入れない。
4. **計算値の許容範囲を比較画面へ広げる**。JCE-038の3比率に加え、比較画面では提出会社の従業員の割合（提出会社従業員÷連結従業員）、従業員1人あたり売上高／純利益（売上高／純利益÷連結従業員、JCE-044で財務深掘りに許容済み）、営業利益率（営業利益÷売上高）、フリーキャッシュフロー（営業CF＋投資CF）、自己資本比率（純資産÷総資産、特集で許容済み）を、式を注釈に併記した計算値として表示する。いずれも同じ期の印字値同士の割り算・足し算で、保存せずページで計算する。バーは最大値比の長さであり、注釈に「優劣の判定ではない」を明記する。
5. **変えないもの**: 学習β計測条件・価格・無料有料境界（2社／3社の上限は不変）、入口は企業診断、注釈・出典の最下部集約。新しいスコア・順位・格付け・投資助言は作らない。

**やらないこと**: ROE・ROA・配当性向・平均年齢・人的資本比率の表示、営業利益・営業CFの「データなし」表示、価格・境界・計測条件の変更。

## JCE-261 — 2026-12-09: 平均年齢・人的資本開示の各比率を登録し、就活生モードと企業ページに出す

運営者指示（2026-12-09）:「作って」。JCE-260 で「登録フィールドが無いため入れない」とした平均年齢と人的資本開示の各比率について、登録パイプラインから表示まで実装する。

**決めること**:
1. **対象項目は有報 XBRL に要素のある4項目**。平均年齢（【従業員の状況】提出会社の状況）、管理職に占める女性労働者の割合、男性労働者の育児休業取得率、労働者の男女の賃金の差異（全労働者）（いずれも提出会社の指標、2023年3月期から義務化された人的資本開示）。印字どおりの割合（0.039＝3.9%）で保存し、単体項目は「提出会社」と明記する。男女の賃金の差異は男性の平均賃金を100とした女性の平均賃金の割合であることを注釈に明記する。男性育児休業取得率は算出方法（育児・介護休業法施行規則第71条の6第1号・第2号、女性活躍推進法に基づく算出）が会社により異なるため、方法を値と一緒に保存し、注釈でその旨を示す。正規／非正規の内訳や連結子会社の行は別の数値として混ぜない。
2. **有給休暇取得率は登録しない**。有報 XBRL に要素が無く、一部会社の本文（サステナビリティ開示）の任意記載にしか現れない。対象範囲（提出会社か連結か）も定義も会社ごとに異なり、機械的に検証して全社へ広げることができないため、推測で補わず項目自体を出さない。
3. **登録経路**。抽出は evidence-pack の `workforceFigures` に足し、今後の登録・更新では `workforce` の中に入る。既存エントリー分は、各社の workforce が引用する有報そのもの（docID）から `scripts/pipeline/backfill-human-capital.mjs` で機械的に読み、`src/data/human-capital.json`（headquarters.json と同じ機械読み取り層）に置く。抽出した従業員数・平均年間給与・平均勤続年数が登録値と一致した会社だけを収録し、一致しない会社は保留として報告する。表示への重ね合わせは対象期が workforce と一致するときだけ行い、新しい有報で workforce が進んだ会社に前年の比率を並べない。比率が印字の範囲外（3.9% を 3.9 とタグ付けした等）の値は換算せず外す。
4. **表示**。比較画面の就活生モードは平均年間給与→平均年齢→平均勤続年数のセットの後に人的資本開示の各比率を置く。平均年齢と各比率は、比較する全社に印字があるときにだけ行を表示し、1社でも欠けたら行ごと出さない（JCE-260 の営業利益・営業CFと同じ扱い。「データなし」のセルは開示不足と誤読されるため使わない）。企業ページは「給与・待遇・人的資本」セクションと就活生向けサマリー、比較の目安に、印字のある項目だけを出す。注釈・出典は最下部集約のまま。
5. **変えないもの**: 学習β計測条件・価格・無料有料境界、入口は企業診断。新しいスコア・順位・格付け・投資助言は作らない。バーは最大値比で優劣の判定ではない旨の注釈を維持する。

**カバレッジ実測**（2026-12-09、公開3,888社中）: 平均年齢 3,844社（98.9%）、管理職に占める女性労働者の割合 2,885社（74.2%）、男性労働者の育児休業取得率 2,489社（64.0%、算出方法の内訳は育児・介護休業法施行規則第71条の6第1号 2,047社・第2号 364社・女性活躍推進法に基づく算出 78社）、労働者の男女の賃金の差異（全労働者）2,785社（71.6%）。人的資本開示の各比率が平均年齢より少ないのは、2023年3月期からの義務化で対象期がそれより前の会社や、提出会社として開示義務の対象でない会社があるためで、欠けた項目は出さない。登録対象3,936社中、収録3,928社・開示なし7社・保留1社（加藤製作所は平均年間給与の抽出値が登録値と10倍ずれるため、書類の同一性を確認できず保留）・失敗0社。

**やらないこと**: 有給休暇取得率の本文からの推測抽出、連結子会社の人的資本指標の表示、男女賃金差異の正規／非正規内訳の表示、価格・境界・計測条件の変更。

## JCE-262 — 2026-12-09: 訂正有報の適用を前提変化に対応させる（事実層の一括読み直し）

運営者指示（2026-12-09）:「訂正有報はその企業に合わせて今後も取り込みシステムを作って問題なく通るように」。Step 4 実証（JCE-106）で保留が続いた alt（S100XG94）と第一三共（S100YZB3）の実体は、訂正の適用が `financials` だけを差し替え、同じ有報から読んだ他のブロック（財務諸表詳細・従業員の状況・1株配当・セグメント／地域別売上・研究開発費）を原本の数値のまま残していたことにある。訂正で年度が遡及修正されると、それらが新しい financials と食い違い、整合性ゲートが正しく止め続けた。

**決めること**:
1. **事実層を有効文書から一括で読み直す**（`scripts/pipeline/amendment-facts.mjs`）。訂正を適用するとき、訂正対象の有報を引用するブロックはすべて有効文書（最新の完全な訂正）から同じゲートで読み直す。財務諸表詳細は statement-details の照合（新しい financials との完全一致＋段階検算）を通ったブロックだけを置き、セグメント／地域別売上・研究開発費・従業員の状況・1株配当も refresh-financials と同じ作法で作り直す。
2. **読み直せないブロックは丸ごと外す**。元の前提の数値を新しい financials の横に残さない。外した項目と理由は実行ログと Revision に記録する。別の有報を引用するブロック（過年度の財務諸表詳細など）は、その年度が表に残る限り触らない。年度が表から消えたブロックは外す。
3. **前提そのものの変化を検知する**。年度の増減、行ラベル・会計基準・集計範囲注記の変更、連結／個別の切り替えを `basisChanges` で検出し、公開中（または要確認）のエントリーは本文が旧前提の数値に依拠している可能性があるため needs-attention にする（本文は自動で書き換えない）。数値だけの変更は前提変化とは扱わない。
4. **検証ゲートは緩めない**。verify-financials、validate-file（schema／整合性）、data-integrity は従来どおり。登録値が原本とも一致しない会社（陳腐化）は従来どおり保留し、訂正の名で直さない。不完全な訂正を有効文書に採用しない扱いも不変。Step 4 実証の記録（unattended-log）は書き換えず、保留2件の解消は本決定と Revision に残す。
5. **保留2件の解消**。alt は2024年12月期の主要財務5項目が遡及修正され、財務諸表詳細と研究開発費を有効文書 S100XG94 から読み直して適用した（figures-only のまま、公開しない判断は不変）。第一三共は2026年3月期の税引前利益・当期利益・総資産・純資産が修正され、2025・2026年3月期の財務諸表詳細を有効文書 S100YZB3 から読み直して適用し、本文（MD&A）変更のため needs-attention とした。

**自動で通せない形**: 登録値が原本とも有効文書とも一致しない会社（抽出器の世代差・陳腐化）、最新の訂正が不完全な会社、財務諸表詳細が照合を通らない年度（そのブロックだけ外して他は通る）。いずれも監査（amendment-audit）と自動適用ドライバが理由つきで保留として報告し、検知漏れにはならない。

**やらないこと**: 本文の自動書き換え、検証ゲートの緩和、AUTO_MERGE_FINANCIALS の有効化、実証ログの書き換え。

## JCE-263 — 2026-12-09: 特集ページを記事と同じ VOGUE 式にし、記事・特集を共通テンプレートで出す。共有ボタンを置く

運営者指示（2026-12-09）:「特集と今後の記事デザインは以前渡したvogueデザインを採用してください。また共有ボタンを配置して記事を共有できる形にしてください」「記事のテンプレートを作成して」「画像は毎回違うものを使って欲しい」。プレビュー確認後、同日「この形で本番に反映して」と承認。記事の中身は JCE-182 で VOGUE JAPAN の記事ページの設計言語に切り替え済みだったが、特集は JCE-158 の Bloomberg 式のまま、共有手段も無かった。

**決めること**:
1. **共通テンプレートで出す**。型 `MagazineArticleData`（src/types/magazine-article.ts: タイトル／リード／対象期・対象・出典／見出し数値／出典と数え方／画像）と描画 `MagazineArticle`（src/components/magazine/magazine-article.tsx: 中央寄せ雑誌型ヘッダー、ヒーロー最大1080px、統計は罫線の帯、本文約680px、READ NEXT は罫線リスト）を新設し、記事（article-view.tsx）と特集（feature-article.tsx）の両方がその枠で出る。今後の記事・特集は builder にデータを足すだけで同じデザインになる。本文ブロックの描画は各ページの持ち分のまま。
2. **特集の中身は同じデータのまま着せ替える**。目次チップ（JCE-150）、この特集のポイント（JCE-111）、棒つき表（最大の棒は紙面パレットの墨、他はグレー）、出典の最下部集約、「この特集から調べる」、診断CTA（JCE-204）、ランキングへの導線は残す。数字・文言・対象期・対象・出典は変えない。紙面は白で、ライト／ダーク共通（記事と同じ。内部のテーマトークンは紙面色に固定し、出典一覧等の可読性を保つ）。特集ヘッダーのトピックは英字タグ（FEATURE 等）で出す。
3. **写真は毎回違うものを使う**。特集19本は専用写真を固定割り当て、週次・月次記事は専用プール12枚から記事IDでローテーションし、特集一覧ヘッダーも専用1枚。取得元は Pexels（Pexels License、クレジット表記不要）、出典は src/assets/magazine/SOURCES.md に記録。push経路がUTF-8テキストのみのためJPEGはbase64テキストモジュール（src/assets/magazine/data）で持ち、静的route（src/app/magazine-images）がビルド時に `/magazine-images/<名前>.jpg` として書き出す（JCE-167の前例）。ヒーローとog:imageは通常の画像アドレスで、data URIにはしない。同じ写真の使い回しは tests/magazine-images.test.ts で禁止し、新しい特集を足すときは専用写真の追加を必須にする。
4. **共有ボタンをヘッダーのメタ行の下と記事末尾に置く**。スマホは Web Share API で OS 共有シート、非対応環境はリンクコピー（完了表示つき）。44px以上のタップ領域、小さい文字＋アイコン。共有URLは正規パスから組み立て、クエリ・フラグメントを付けない。計測は `article_share` 1件（名前のみ・同意後のみ、JCE-056維持。シートを閉じただけでは数えない）。
5. **OGP の画像をそのページのヒーロー写真にする**（記事・特集とも。無ければ共通カード）。twitter card と publishedTime も明示する。
6. **変えないもの**: 一覧（/articles・/features）のデザイン（JCE-182 の前例）、学習β計測条件・価格・無料有料境界、注釈・出典の最下部集約。新しいスコア・順位付け・投資助言は作らない。

**やらないこと**: 一覧ページの作り替え、SNS別の共有ボタン列、計測条件の変更、価格・境界の変更。

## JCE-264 — 2026-12-10: 訂正の適用判定を原本→有効文書の比較にし、抽出器の世代差を訂正と取り違えない

運営者指示（2026-12-10）:「この2件も通るように直して」。Step 4 実証（JCE-106）2026-12-09分の保留2件、クエスト（S100YOIU）とヤマハ発動機（S100YTNF）は、どちらも訂正自体は主要財務を変えていない（原本→有効文書は同一、本文だけの変更）。止まっていたのは、適用判定が「登録値と現在の抽出結果の差」を訂正の変更と取り違えていたためである。クエストは登録時に省かれた最古列（2022年3月期、売上・純利益が空欄で貸借のみ印字）が抽出結果に現れて年度追加と判定され、しかも純利益系列が翌年から始まるため `netIncomeLabel` が null になって schema で落ちた。ヤマハ発動機は会計基準移行の重なり年（2022年12月期）で、値のある日本基準の売上高ではなく空欄のIFRS売上収益系列を抽出器が選び、売上 null・前提変化と判定されて verify-financials で落ちた。ゲートはどちらも正しく、判定と抽出が間違っていた。

**決めること**:
1. **適用判定は原本→有効文書の比較で行う**（`amendmentPlan`）。財務の書き換えは、訂正そのものが数値または前提（年度・ラベル・会計基準・連結／個別）を変え、かつ登録値が有効文書に追いついていないときだけ行う。原本の行も有効文書と同じ抽出器・同じ印字ラベルで組み立てる（`scripts/research/financial-rows.mjs` に共通化し、draft-entry と apply-amendment が共有する）。登録値と現在の抽出結果の差だけ（抽出器の世代差）は訂正の名で直さず、差がある旨をログに残して本文確認（needs-attention 化）だけを行う。
2. **重なり年は値を印字している基準の行にする**。年度の会計基準は、その年の売上を実際に印字している系列の中で最上位のものとする。空欄でタグ付けされただけの系列は行を主張しない（ヤマハ発動機2022年12月期は日本基準の行になり、登録値と一致する）。
3. **系列が始まる前の年も印字ラベルを保つ**。最古列が貸借のみ印字の年は、値 null のまま系列の印字ラベルを持ち、schema 必須の `revenueLabel`／`netIncomeLabel` が null になるドラフトを作らない（クエスト2022年3月期）。
4. **検証ゲートは緩めない**。verify-financials、validate-file、data-integrity は従来どおり。保留2件はドライランで本文確認のみ（apply-flag-text）として通ることを確認し、エントリー自体は書き換えていない（needs-attention 化は自動適用の通常運用に委ねる）。Step 4 実証の記録は書き換えず、解消は本決定に残す。

**自動で通せない形**: JCE-262 のとおり（登録値が原本とも一致しない陳腐化は、訂正が数値・前提を変えた場合に限り従来どおり保留する。訂正が何も変えていない場合は本文確認だけが通り、陳腐化は別の再生成作業として残る）。

## JCE-265 — 2026-12-10: クリックできるもの全てに Hover＋Active の「押した感」を入れる

運営者指示（2026-12-10、参照 https://kobesoft.co.jp/tech/learn/ui-animation/04/）:「これでクリックはHover + Activeで全てに導入。他も導入して」。プレビュー確認後、同日「この形で本番に反映して」と承認。ボタンやチップに押した感触が無く、操作が届いた確信が弱かった。

**決めること**:
1. **Hover＋Activeを全クリック要素へ一括適用する**。`globals.css` に共通トークン（`--press-duration: 100ms`、`--press-scale: 0.94`、`--hover-lift: -1px`、`--ease-overshoot`）と共通ルールを置き、ボタン・リンク・チップ・カード・タブ・summaryすべてに効かせる。今後作る要素にも自動で効く。Hoverは `@media (hover: hover) and (pointer: fine)` で制限して1px浮かせ、Activeは100msで scale(0.94) に沈ませる。リンクはカード全体が対象になることが多いため0.985に留める（0.94だと大きく揺れる）。独立した `scale`／`translate` プロパティを使い、既存コンポーネントの transform と競合させず重ねる。動かしたくない要素は `.press-none` で外す。
2. **送信ボタンのステータス遷移を実UIに配線する**。`data-status` で sending＝スピナー、success＝bounce、error＝shake。対象はアカウントのログイン用メール送信・コード確認・購入コード登録、お知らせの確認メール送信。文言と role=status/alert のメッセージは従来どおり。
3. **危険なアクションは警告色を0.6秒遅らせる**（`.press-danger`）。管理画面の削除ボタン2か所（出典の削除、ビジネスモデルを削除）に適用し、常時赤い表示をやめる。押した感触自体は即時。公開側に危険なアクションは無い。
4. **トグルは overshoot で動かす**。`aria-pressed` のチップ（就活生／投資家モード切替、フォロー等）に `cubic-bezier(0.34,1.56,0.64,1)` を適用する。スイッチ型トグル（つまみが移動する形）はサイトに無いため、将来用に `.toggle-knob` のユーティリティだけ用意する。
5. **変えないもの**: 44pxタップ領域とフォーカス表示（JCE-243）、`prefers-reduced-motion` の全体無効化、学習β計測条件・価格・無料有料境界。新しいスコア・順位付け・投資助言は作らない。

**やらないこと**: 個別要素ごとのばらばらのアニメーション、常時赤い削除ボタン、計測条件の変更、価格・境界の変更。

## JCE-266 — 2026-12-10: 保留2件（第一三共の解説確認・加藤製作所の人的資本）を解消する

運営者指示（2026-12-10）: 残件2件を進めること。JCE-262 で本文（MD&A）変更のため needs-attention となっていた第一三共と、JCE-261 で平均年間給与の抽出値が登録値と10倍ずれ保留となっていた加藤製作所である。

**確認結果と決めること**:
1. **第一三共（4568）は解説1か所を直して再公開する**。原本（docID S100YEY0）と有効文書（訂正有報 S100YZB3）のMD&Aテキストブロックを差分確認した。変わったのは販売費及び一般管理費・コア営業利益（3,600億円→3,889億円）・営業利益・税引前利益（2,634億円→2,924億円）・当期利益・包括利益・財政状態等の数値のみで、売上収益・ユニット別売上収益・主要相手先・研究開発費は不変。解説で訂正前の数値に依拠していたのはビジネスモデルのコア営業利益3,600億円のみであり、訂正後の3,889億円に直し、needs-attentionを解除して published に戻す。事業の内容・沿革等のテキストブロックに実質的な変更はない。経緯は Revision（2026-12-10-company-daiichi-sankyo-amendment-prose-checked）と docs/research/daiichi-sankyo.md に残す。
2. **加藤製作所（6390）の10倍ずれは提出者側のXBRLタグの桁誤りであり、登録値は正しい**。【従業員の状況】（提出会社の状況、docID S100YG4R）の印字は従業員数825名・平均年齢40.9歳・平均勤続年数13.9年・平均年間給与6,001千円で、登録値6,001,000円は印字どおり。一方 AverageAnnualSalary のタグ値は60,010,000円（印字に0を1つ足した値）である。従業員数・平均勤続年数はタグと登録値が一致し書類の同一性は確認できるため、backfill-human-capital の照合ゲートは緩めず、印字で確認した例外（VERIFIED_SALARY_TAG_ERRORS。会社・docID・登録値・タグ値の完全一致のときだけ給与の不一致を許す）として記録する。今後の再生成でも同じ書類は通り、別の書類・別の値では従来どおり保留になる。
3. **加藤製作所の人的資本4項目を印字どおり収録する**。平均年齢40.9歳、管理職に占める女性労働者の割合1.5％、男性労働者の育児休業取得率64％（育児・介護休業法施行規則第71条の6第1号）、労働者の男女の賃金の差異（全労働者）71.4％。いずれもタグ値と印字が一致する。収録は3,928社→3,929社。
4. **変えないもの**: 学習β計測条件・価格・無料有料境界、照合ゲートの一般的な緩和、登録済み給与値の書き換え。新しいスコア・順位付け・投資助言は作らない。

**やらないこと**: 給与タグの自動換算（10倍ずれを機械的に直す規則は作らない。印字で確認した書類だけを例外として名指しする）、本文の自動書き換え。

## JCE-267 — 2026-12-10: 公式サイト再巡回の途中経過を反映し、残りの巡回を再開する

JCE-227 の追記（2026-12-07、全社巡回後の訂正）で始めた robots.txt 修正後の再巡回は、キャッシュ1,205社（公式URL登録3,400社中）で止まっていた。2026-12-10 に現状を実測し、未取得分から再開した。方針は JCE-227 のまま変えない: robots.txt 遵守、同一ホスト直列＋間隔、403/429 でその会社は停止、企業発表は見出し・日付・リンクのみで「日本企業百科事典による検証は行っていません」の表示を維持し、意図を示す語彙は使わない。

**実測結果（2026-12-10再生成時点）**: キャッシュ1,217社でブランドカタログ222社（2026-12-07時点186社から+36社）、企業の発表461社（同388社から+73社、自社RSS 186社・IR抽出275社）。既存の表示会社は減っていない。残り2,183社は再巡回を継続中で、完了後に再生成して反映する（出せない会社にセクションを出さない設計のため、途中経過でも表示は壊れない）。実行環境の egress proxy 経由では1リクエストに十数秒かかる状態を実測しており（直近12社で6分25秒、並列6）、完了までには時間を要する見込み。

**やらないこと**: 週次再生成の自動化は今回も実装せず、別途判断する。学習β計測条件・価格・無料有料境界は変更しない。
## JCE-268 — 2026-12-10: 企業ページ詳細層の注釈・出典も最下部「注釈・出典」へ集約する

運営者指示（2026-12-08）「システム全体で注釈を一番下にまとめてユーザーは基本見えないところに配置」の残件。JCE-231の核は共通部品 PageAnnotations で集約済みだったが、詳細層（統合した既存セクション）内部の出典参照は「別途判断する」として従来位置に残っていた（JCE-231 項目6）。本決定はその判断で、プレビューを運営者が2026-12-10に承認し、本番へ反映する。文言調整2か所（接続図キャプションと財務注記の位置言及）と比較可能性の警告の最下部移行も承認済みである。

**決めること**:
1. **詳細層の注釈・出典参照を最下部へ移す**。つながりの詳細（関係ごとの出典参照、ほかの会社の項目に書かれた関係の出典一覧を含む）、事業の詳細（構造図のキャプション注記、事業ごとの出典参照）、モノとお金（流れとビジネスモデルの出典参照）、戦略と強み（帰属行と出典参照、海外売上高比率の式）、財務の詳細（前期比・前年同期比の式、比較可能性の注記、表の列定義、業界比較・財務の深掘り・比較の目安の注記と出典参照）、ブランド・発表の出典行、歴史の出典参照を、セクション名の見出しの下にまとめて PageAnnotations へ渡す（CompanyDetail の extraAnnotations）。文言と出典内容は変えず、配置のみを変える。項目ごとの参照には対象名（事業名・会社名・指標名）を頭に付けて、集約後もどれの出典か分かるようにする。
2. **本文に残すもの**。数字の横の対象期表示（比較の目安の期、財務グラフの期間行、表の単位キャプション、CSVの注記）、セクションのリード文と凡例（線の種類、図の読み方）、出典一覧セクション自体（参照先であり、注釈集約の直上にある）、公式サイト記載の未検証の明示（ブランド・発表の冒頭。出典クラスの分離は読む前に示す）、編集部の分析（推論）のラベルと根拠行（JCE-024）、EDINET DB の帰属表示と免責（利用条件のためデータの表示箇所に置く。JCE-049）、予測・照合の出典行（読者の記録に依存しサーバー側で集約できない）、この企業についての注記（内容そのもの）。
3. **実装の形**。各セクションの部品は配置指定（annotations: "inline" | "collected"、既定は従来の inline）を持ち、注釈の文言は部品ごとのビルダー関数が単一の出所になる。企業ページは collected で描き、ビルダーの注釈をセクション順に集めて最下部へ渡す。管理画面など他の呼び出しは従来表示のまま。
4. **変えないもの**: 数字・文言・対象期・出典内容、プレミアム境界、学習β計測条件・価格。新しい指標・順位・スコアは作らない。

**残件**: 接続図のキャプションと財務注記の位置言及は文言調整済み（運営者承認2026-12-10）。他ページも同じ形で移行する（特集の段落・引用ごとの出典参照は文末の出典節へ、業界ページの解説・分類ごと・つながる業界の出典参照は最下部「注釈・出典」へ、用語ページの用語ごとの出典は最下部へ）。特集・記事の Vogue テンプレート（JCE-263）と第一画面の対象期・対象・出典1行（JCE-237）は崩さない。

**やらないこと**: 文言の書き換え、注釈の削除、出典一覧セクションの廃止、価格・境界・計測条件の変更。

## JCE-269 — 2026-12-11: 公式サイト再巡回を完了し、最終件数を反映する

JCE-267 で再開した robots.txt 修正後の公式サイト再巡回（公式URL登録3,400社）が完了した。2026-12-10 17:38 JST 時点でキャッシュ1,576社で止まっていた巡回を、キャッシュを活かして再開し（取得済み分は再取得しない）、2026-12-11 に3,400社すべてを巡回し終えた。方針は JCE-227 のまま変えない: robots.txt 遵守、同一ホスト直列＋間隔、403/429 でその会社は停止、企業発表は見出し・日付・リンクのみで「日本企業百科事典による検証は行っていません」の表示を維持し、検証済み開示とは分けて示す。

**実測結果（2026-12-11再生成時点）**: ブランドカタログ254社（JCE-267時点222社から+32社）、企業の発表520社（同461社から+59社、自社RSS 208社・IR抽出312社）。既存の表示会社は減っていない（消失0社を実測）。出せない会社はセクションを出さない設計は維持する。

**やらないこと**: 週次再生成の自動化は GitHub Actions workflow の追加に運営者の Web UI 操作が必要なため今回も実装せず、別途判断する。学習β計測条件・価格・無料有料境界は変更しない。

## JCE-270 — 2026-12-11: 企業発表・ブランドの週次再クロールを自動化する

運営者指示「できるところまで自動化の開発で進めたい」による。JCE-269 で完了した公式サイト再巡回（ブランド254社・企業発表520社）を、週次で鮮度維持できる形にする。決めること:

1. **再取得範囲**: 表示中（ブランド／企業発表のいずれかに出ている）会社は毎週再取得し、非表示会社は安定ハッシュで4分割ローテーション（各社4週に1回）で新規表示可能分を探索する。キャッシュに無い新規登録URLは順番を待たず含める（`scripts/pipeline/official-site-weekly.mjs`）。
2. **安全弁**: 再生成結果が既存表示の90%未満なら書き込みを拒否する。403/429 の会社はその会社だけ停止し、既存キャッシュを保全する（消さない）。差分が無い週はファイルを書き換えない（冪等）。dry-run は選択と再生成をメモリ上でのみ行い、取得も書き込みもしない。
3. **実行と反映**: 週次 cron（火曜09:00 JST）が実行し、差分があるときだけPRを作る。マージは従来どおり人の確認を経る。キャッシュは永続ディレクトリ（`OFFICIAL_SITE_CACHE_DIR`）に置き、部分キャッシュからの再生成は拒否する。
4. **出典分離の維持**: JCE-227 のまま。企業発表は見出し・日付・リンクのみ、「日本企業百科事典による検証は行っていません」の表示を維持し、検証済み開示とは分けて示す。robots.txt 遵守、同一ホスト直列＋間隔も不変。

**実測（dry-run、2026-12-11）**: 既存データとの不整合（ブランド254→251社、見出し9社変更）を発見したが、本PRではデータ変更を含めない。初回実実行のPRで差分として扱い、人の確認を経て反映する。

**やらないこと**: 検証ゲートの緩和、学習β計測条件・価格・無料有料境界の変更、GitHub Actions workflow の追加（運営者の Web UI 操作が要るため別途判断）。

## JCE-271 — 2026-12-11: 新規有報キューの前段自動化は「突合・分類・候補生成」までとし、承認・公開はしない

運営者指示「できるところまで自動化の開発で進めたい」による。EDINET watcher のキュー（update-candidate / amendment-* / new-company / needs-operator-review、2026-12-11 時点138件）は、既存レーン（refresh-financials 日次、amendment-audit + apply-amendments-auto、intake/register-figures）が抽出・検証・適用判定を既に担う。欠けていたのはキュー×エントリー×レーンrun記録の突合と保留理由の機械分類だった。決めること:

1. 前段自動化 `scripts/pipeline/queue-prep.py`（決定論・オフライン・読取専用）はキューをエントリーとレーンrun記録に突合し、ready-for-review / ready-for-auto-dryrun / grouped-chain / pending-lane / ready-for-intake-prep / hold（理由クラス付き: restatement / irregular-period / accounting-standard-mix / basis-note-needed / verify-label-mismatch / extractor-no-element / schema-integrity / stale-queue-state / entry-missing）に機械分類して、公開候補リストと会社単位のバッチ充足判定を生成するに留める。
2. 数字はエントリー済み検証値のコピーのみで新規に作らず、`src/data` へ書かない。EDINET呼び出しなし（429リスクなし）。検証ゲートは緩めない。
3. **承認・公開はしない。全社がレビュー段階にそろうまで承認・公開バッチは行わない**（運営者ルール維持）。保留の解消（遡及修正・変則決算・ラベル不一致等）は人の作業とし、前段は理由を明示して残す。
4. 定期実行は agent cron ではなく hook（`jce-queue-prep`、6時間ポーリング、分類カウント変化時のみ起床）。repoパスは main 追随チェックアウトを既定とする。

**実測（dry-run、138件、origin/main cb7e051ca 時点）**: ready-for-review 82、ready-for-auto-dryrun 30、grouped-chain 2、pending-lane 6、ready-for-intake-prep 3、hold 15。会社単位では134社中レビュー可能80社・blocked 54社で**バッチ条件は未充足**。再実行で出力ハッシュ一致（冪等）を確認。

**やらないこと**: 承認・公開・PR作成の自動化、apply-amendments-auto の日次workflow接続（Step4実証終了後、workflow追加は運営者の Web UI 操作）、学習β計測条件・価格・無料有料境界の変更。

## JCE-272 — 2026-12-11: 自動化の全体像を棚卸しし、鮮度と本番表示の障害検知を決定論的スクリプトにする

運営者指示「できるところまで自動化の開発で進めたい」による自動化監査。全更新経路を `docs/automation-map.md` に自動／手動／条件待ちで記録した。決めること:

1. レーン鮮度は `scripts/pipeline/automation-audit.mjs` が各層の持つ日付だけで判定し、期限切れで exit 1。定期実行は hook `jce-automation-audit`（日次、STALE時のみ起床）とし、agent cron にしない。
2. 本番表示は `scripts/production-health.mjs` が接頭辞ごとの公開企業ページ＋トップ/sitemap/updates＋www/http リダイレクトを読み取り専用で確認する。定期実行は hook `jce-production-health`（日次、失敗時のみ起床。再試行で緑にしない）。2026-12-11 実測で www→apex と http→https が 200（301 でない）ことを確認した。Worker コードは正しくアセット層が先に応答するため、Cloudflare Redirect Rule と Always Use HTTPS で直す（手順は automation-map.md、運営者操作待ち）。この既知2件のみの失敗では hook は起床せずログに残す。
3. 人的資本レイヤーの追随は `backfill-human-capital.mjs --stale-only` で月次行う。全社再実行はしない。90%安全弁と既存の検証ゲートは不変。
4. 上場状況台帳は 2026-10-16 で止まっており期限切れ（監査で唯一の STALE、56日）。コードリストの取得は利用規約の解釈が運営者判断のため手動のまま月次化し、鮮度監査で可視化する。
5. Step4 実証終了（12-23）後は、訂正自動適用を workflow に移し、日次実証 cron を週次監視に格下げする（移行設計は automation-map.md）。

**やらないこと**: 検証ゲートの緩和、AUTO_MERGE_FINANCIALS の有効化（判断は12-23週）、学習β計測条件・価格・無料有料境界の変更、コードリストの自動ダウンロード。

## JCE-273 — 2026-12-12: スマホの幅広い表は横スクロールでなく縦積みで読み、接続図は2×2にする

運営者指示（2026-12-12 00:10「深刻度の高い表まで一括でこの形に直して」、プレビューA/B承認。同00:11、企業間ネットワーク接続図の文字潰れのスクリーンショット指摘）。390pxのスマホで、横スクロールの先に最新期・差・変化率が隠れる表と、4ボックス横並びでラベルが重なる接続図を直す。

**決めること**:
1. **縦積みの形（プレビューA）**: 項目名は正式名のまま1行目、2行目にラベル付きの値セルを並べる。変化点表は「選んだ期 → 最新期（強調）」と「差・変化率（計算値）」。セグメント変化表・指標表（レポートの分布表と詳細表は共通部品 StackedRows）・企業詳細のセグメント／競合比較表・業界の全指標表と業界別パフォーマンス表も同じ型にする。デスクトップの表は従来どおりで、印刷でも従来の表に戻る。
2. **5期表の形（プレビューB）**: 財務推移表（企業詳細・詳細層）・5期の数字の表・推移の金額表は、項目ごとに5期分の小セルを1行に並べ最新期を強調する。金額は印字値を億円に丸めた表示とし、その旨と正式な印字値・出典の所在（最下部「注釈・出典」、CSV、デスクトップ／印刷の表、レポート末尾の出典）をスマホ表示の直下に明記する。従業員数は人のまま。
3. **接続図**: スマホでは中心の会社名の下にカテゴリ4件（取引先・関連企業・同業他社・その他のつながり）を2×2で並べ、件数を添える。カテゴリ名の意味は変えない。見出し右の対象期・件数表示は、見出し行が折り返して潰れないようにする。同種の横並び図（接続ネットワーク・バリューチェーン・業界ネットワーク等）はSVGが列幅に縮小する形でラベル重なりが無いことを確認し、変更しない。
4. **変えないもの**: 数字・文言の意味、印字値と計算値の区別、注釈の最下部集約、44pxタップ（年選択チップ・折りたたみ見出しを44px化）、DADS原則、学習β計測条件・価格・無料有料境界、検証ゲート。新しい指標・順位・スコアは作らない。

**残件**: 記事本文・レッスンの表（教材として横スクロール前提の形）とプレミアム比較表・指標の観測値表（2列で収まる）は今回の対象外。実機での最終確認は運営者。

## JCE-274 — 2026-12-12: 公式サイトの事業詳細を引用する別ページを全社展開し、公式サイト由来を企業ページ下部の帯に集約する

運営者指示（2026-12-12 01:23、プレビューv3承認）: 公式HPの事業紹介ページから事業の具体像を原文のまま取得し、企業ページ下部に全体像タイルと導線、別ページ `/companies/<id>/business/` に事業ごとの詳細を出す。実測（公式URL登録3,400社から等間隔50社）で本文120字以上の事業ページが取れたのは66%（推定約2,240社表示可能）。

**決めること**:
1. **出典分離を維持する**。事業詳細・事業・ブランド・企業の発表は、検証済みセクションの後、注釈・出典の前に「公式サイトに記載された内容」の一つの帯に集約し、背景色と左罫で検証済み層と分ける。帯には全体像タイル（事業名＋汎用線画アイコン＋見出しチップ由来の一言）と「事業の詳細を見る」導線を置く。写真は使わない（企業・製品の誤認回避。アイコンは事業名キーワードから機械的に対応付け、合わなければ汎用）。
2. **別ページは引用の形にする**。全体像タイル＋事業ごとの番号付きカード（見出しチップ＋本文段落、カードごとに出典URL・取得日・公式サイトへのリンク）。冒頭に「公式サイトに記載された内容の引用です。検証は行っていません。数字は有価証券報告書の数値とは分けて読んでください」と明示し、末尾に企業ページへの戻り導線を置く。本文は原文引用で、要約・言い換えはしない。公式サイト由来の数字を検証済み数値と混ぜない。
3. **取得量の上限**。1社最大6ページ、1事業あたり見出し最大6件＋本文最大4段落、1段落約420字で切り「…」で明示、1社合計概ね3,000〜6,000字を上限目安とする。会社内の段落重複は除去する。取得できない会社は帯も別ページも出さない。
4. **当初は noindex, follow** とし、サイトマップに入れない。企業ページからの導線のみで到達する。
5. **取得は既存の公式サイト巡回に組み込む**（`scripts/pipeline/official-site.mjs` stage 4）。robots.txt尊重、同一ホスト直列、403/429でその会社は停止、安全弁（既存表示の90%未満で書き込み拒否）も既存に合わせる。データは `src/data/business-detail.json` にブランドカタログ／企業発表と同じ持ち方で置く。週次再クロール（JCE-270、火曜09:00）に相乗りし、表示中会社は毎週、非表示会社は4分割ローテーションで継続取得する。初回は実測サンプルと表示中670社優先の取得で得られた分を反映し（公式サイト取得は実行環境のegress速度に律速され全社一括は数日規模のため）、残りは週次再クロールで継続取得して広げる。
6. **変えないもの**: 学習β計測条件・価格・無料有料境界、検証ゲート、44pxタップ、注釈の最下部集約、DADS原則、デスクトップ表示。新しいスコア・順位付け・投資助言は作らない。

**やらないこと**: 公式HP本文の要約・言い換え、写真の使用、別ページのインデックス化（当初）、計測条件・価格・境界の変更。

## JCE-275 — 2026-12-12: 事業詳細の全社構築を前倒しし、会社ごとの品質ゲートを通った分だけ表示する

運営者指示（2026-12-12 14:56）:「他の企業の事業詳細ページの構築も全て進めていって。一つ一つのクオリティを上げるためにそれぞれのために構築していってください。」JCE-274の初回74社から、週次再クロールを待たず公式URL登録3,400社の未取得分を分割バッチで取得して広げる。

**決めること**:
1. **品質ゲートを会社ごとに機械適用する**。事業ページの特定は既存の候補順序（トップの事業系リンク→sitemapの事業パス→子リンク→共通パス探査）を維持し、IR・採用・ニュース・会社概要等のパスは除外する。見出し・段落からは定型文（ニュースリリース、プレスリリース、お知らせ一覧、プライバシー、採用情報等）と文字化け（U+FFFD）を含むものを落とし、同一本文のページ（索引と子ページの重複）は1件だけ残す。質の低い会社は表示しない（帯も別ページも出さない）既存方針を維持する。
2. **タイルの事業名は公式タイトルの事業部分だけにする**。公式タイトルは「半導体関連事業 – 会社名」「会社名 / 製品・サービス」の形が多いため、区切りで分け、汎用セクション語でも会社名でもない部分を事業名として使う。残す部分は公式サイトの記載のまま。
3. **取得は分割バッチで進め、バッチごとにデータPR・CI・マージ・本番確認する**。robots.txt尊重、同一ホスト直列、403/429でその会社は停止、blocked多発時は書き込み拒否（egressレート制限の疑いとして止める）という既存の安全弁を維持する。到達不可（top-unreachable）が大半のバッチは取得経路の障害として止め、キャッシュを到達不可の結果で汚さない。
4. **変えないもの**: 出典分離（公式サイト由来は未検証として検証済み層と分ける）、引用の形と取得量上限（1社6ページ・見出し6・段落4・約420字/段落・約6,000字/社）、noindex・サイトマップ外、学習β計測条件・価格・無料有料境界。

**やらないこと**: 公式HP本文の要約・言い換え、質の低い取得結果の表示、レート制限を無視した一括取得。

## JCE-276 — 2026-12-12: 学習進捗をアカウントに同期する（凍結解除・基盤系の第1件）

**背景・運営者指示**：運営者決定（2026-12-12 18:08）「計測への影響を承知で凍結を解除して開始して」。学習β計測のために止めていた構築のうち、視覚変更の小さい基盤系から進める。その第1件が学習進捗のサーバー同期で、JCE-203 §3 の開始条件（連絡先フォーム用途③「学習の続きを知らせる」の登録10件）は凍結解除により外れた。JCE-174 §5・JCE-175 の「学習進捗は端末内のみ」の線引きを本決定で置き換える。

**決めること**：
1. **同期の判定は JCE-174／175 と同じ「ログイン＋アカウントに有効なプランがある」人**とする。プランの種類（分析／¥390プレミアム）は問わない——同期するのは読者自身の記録であり、有料コンテンツの層ではない。価格・無料有料境界・学習β計測条件は変えない（/premium 比較表には同期の行を1行足すだけで、○／× の線引きは既存の同期2件と揃える）。無料の利用者・未ログインの人は従来どおり端末内の進捗がそのまま使える。
2. **同期する記録は `microProgressStore` 一式**（答えた問題＝選択肢id・正誤・日、レッスン完了の日、復習キューの予定、概念層の練習事実、セクター別トラックの開始・卒業の日）。同期先は本番 D1 の `account_learning`（`migrations/0010`、メールアドレスをキーに記録一式を JSON で1行）。回答の `choice` は選択肢の識別子（並べ替え問題は識別子のカンマ連結）で、自由記述は存在しないため含まない。閲覧内容は持たない。12ステップコースの回答（`learnStore`）と予測（`predictionsStore`）は今回の範囲外で、端末内のまま。
3. **同期の意味論は JCE-065／174／175 と同じ和集合マージを、記録の形に合わせて使う**。答えは早い日のもの（最初の答えが数える）、同日はこの端末のもの。レッスン完了とトラックの開始・卒業は最も早い日。復習の予定は早い期限の方（間違えた問題の翌日復帰を、古い端末の記録で先送りしない。正解で延びた予定は少し早く戻るだけ）。概念層は会社・著者問題・日を和集合（端末側の上限を保つ）、回数は大きい方（合計は両側に共通する分を二重に数える）、定着はどちらかが持てば残し最も早い到達日を保つ。有料の間に行う書き込み（回答、レッスン完了、設定の全消去、突き合わせ）は記録一式をアカウントへ送り直す（置き換え）ので、全消去はアカウント側も空になる。和集合の既知の余地（JCE-174／175 と同じ）：古い記録を持つ別の端末が全消去の後に突き合わせると、記録が戻ることがある。
4. **突き合わせの入口は /learn ホーム、レッスン・復習・トラックの各プレイヤー、マイページの学習進捗**。復習プレイヤーはセッション構築の前に突き合わせ、他端末で期限が来た問題も当日のセッションに入る。文案（マイページ、/learn、トップ、ヘルプ、プライバシー）は実状態に揃える。
5. **計測への影響の記録**：2026-12-12 に本変更を本番へ入れる。学習の入口・問題・完了条件・計測イベントは変えていないため、学習βの完了数・フォーム等の判定数字の定義は不変。影響しうるのは「端末を変えても続けられる」ことによる継続率そのもので、12/20 中間判定・1/31 最終判定の数字を読む際は本日付の前後を区別する（凍結解除の記録にも追記する）。

**本番適用**：マイグレーション 0010 は加算のみ（新テーブル）で、旧コードからは見えない。デプロイ前に本番 D1（kigyo-push）へ適用し、`d1_migrations` に記録する（0004〜0009 と同じ手順）。

**やらないこと**：価格・無料有料境界の変更、新しい計測イベントの追加、12ステップコース回答と予測の同期、無料利用者の進捗への制限、Stripe・料金の変更。

### JCE-277 · 2026-12-12 · Accepted (operator instruction 2026-12-12) — SEO: 百科事典・診断・運営者を同一エンティティとして明示する

運営者指示「日本企業百科事典の入り口である診断のSEO対策を強化してください」の百科事典側。AI検索の回答で「『日本企業百科事典』という名称の公式な企業適性診断サイトや公的データベースは現在確認されていません」と出た背景は、診断側（CTS-055）に加え、百科事典側にも Organization/WebSite の構造化データが無く、診断へのアンカーテキストが「企業タイプ診断」単独でブランド名を含まなかったこと。

**判断**：
1. **構造化データ**：全ページに Organization（YUGENQ、sameAs に百科事典・診断・YUGENQ・公式Instagram）＋ WebSite（日本企業百科事典、hasPart に企業タイプ診断の WebApplication）の @graph を置く。診断側の鏡像（CTS-055）と @id を揃えた。
2. **アンカーテキストにブランド**：トップの診断バナー見出し、ヘルプ、プレミアム、記事・特集末尾の診断CTAを「日本企業百科事典 企業タイプ診断」等の形にした。送り先と計測イベントは不変。
3. **about に「運営と関連サービス」**：運営者YUGENQ、公式診断、運営者サイトを本文で明示した。
4. **AdSense審査中への配慮**：新規ページの量産、noindex の解除、事業詳細ページの扱い変更は一切していない。既存ページの文言と構造化データのみ。

## JCE-278 — 2026-12-12: 図表形式3種（ツリーマップ・箱ひげ＋点分布・散布図）を導入する

運営者指示（2026-12-12 19:08、Instagramリール「25 Chart Types」のうち使える部分の導入。同19:12、実データプレビュー承認「ツリーマップ→箱ひげ→散布図の順で本番に反映して」）。印字値と許可された計算値だけで機械的に描け、優劣判定にならない形式だけを採用する。

**決めること**:
1. **ツリーマップ（企業ページ「事業内容・収益構造」冒頭）**。セグメント金額に面積が比例する矩形で、構成比は計算値（各事業 ÷ 合計）。金額が正のセグメントが2件以上ある会社だけ表示する（公開1,084社）。金額0以下のセグメントは面積を持てないため図には出さず、既存の表にのみ載せる。凡例（事業名・金額・構成比）と既存のバー・表は維持する。
2. **箱ひげ＋点分布（業界ページ「数字」と企業ページ「業界・競合比較」）**。主たる業界の会社で最新期の売上高と純利益を印字する会社が対象。純利益率＝純利益 ÷ 売上高（計算値）、各社の最新期。点1つ＝1社、箱は第1〜第3四分位、赤線は中央値。企業ページでは自社の点だけ色を変える。対象10社未満の業界では出さない。
3. **散布図（業界ページ「数字」）**。横軸は売上高の対数目盛、縦軸は純利益率（計算値）。点1つ＝1社、中央値を破線で示し、売上高上位3社だけ会社名を添える（機械的選定）。
4. **軸の外は隠さない**。分布・散布図の縦軸は1〜99パーセンタイル範囲（0を含む）を5%刻みに丸めた範囲とし、軸外の会社は端の印（▶◀▲▼）で示して件数と最大・最小を図の下に明記する。決算期が会社ごとに異なること、位置・面積は優劣を示さないことを明記する。注釈は最下部集約の方針どおり企業ページでは「注釈・出典」に、業界ページでは図の下に計算式と出典を置く。
5. **変えないもの**: 数字・文言の意味、印字値と計算値の区別、無料有料境界（業界の数字は従来どおりプレミアム内、企業ページは従来どおり無料）、学習β計測条件・価格、検証ゲート。新しい指標・順位・スコアは作らない。

**やらないこと**: ウォーターフォール・サンキー（費用内訳が未登録で、差額を要因と名付けるのは推測になるため。損益明細の登録が前提）、ローソク足（株価指標）、ワードクラウド・バイオリン・コード図等（出典のある量でない、または推定を含むため）。

## JCE-279 — 2026-12-12: 既存グラフ表示を図表形式プレビューの形に揃える

運営者指示（2026-12-12 19:44、図表形式プレビューへの返信「このデザインとデータの形を参考に改良」）。JCE-278 の3形式で採用した形（明朝見出し、図の下の凡例リスト、対象期・対象・出典・計算式を図の下に置く注釈）を、既存の棒・ドーナツ・推移図へ揃える。

**決めること**:
1. **ドーナツ（業界ページ「数字」・企業ページ「売上の内訳」・プレミアムレポート）**。見出しを明朝にし、凡例リストに罫線を入れ、割合が計算値（各部分 ÷ 合計）であることと、大きさが優劣を示さないことを図の下に明記する。レポートのドーナツは凡例に金額も並べ、見出し（事業別・地域別）を表示する。
2. **財務推移の棒（企業ページ）**。見出しを明朝にし、対象期・印字値であること・濃い棒が最新期であることを図の下に明記する。
3. **業績推移（プレミアムレポート）**。対象期・棒が印字値・線が計算値（式）・出典を図の下に明記する。
4. **業界の横棒リスト**。行に罫線を入れ、凡例リストと同じ読み方にする。
5. **変えないもの**: 数字・文言の意味、印字値と計算値の区別、無料有料境界、学習β計測条件・価格、検証ゲート。特集の棒表は既に同じ形（明朝見出し・罫線・注釈）のため変更しない。指数の折れ線は周囲に読み方の文があるため変更しない。

**やらないこと**: グラフ形式の置き換え（ドーナツをツリーマップにする等）、新しい指標・順位・スコアの追加。

## JCE-280 — 2026-12-12: 財務データを10期まで遡及し、鎖状突合を通った会社だけ過去期を追加する

運営者指示（2026-12-12 18:07）:「10期まで遡って全社展開して」。事前実測（サンプル100社）では過去有報取得98社、重複600項目の完全一致93.7%、会社単位で全項目一致86社（百万円丸めのみの3社を含め89社）だった。実差は遡及修正・非継続事業への組替え・連結範囲変更が主因で、過去値をそのまま繋ぐと既存登録値と矛盾する系列になる会社がある。

**決めること**:
1. **目標は10期、鎖状突合で延ばす**。登録最古期を自期とする有報（docTypeCode 120。無ければ+1期・+2期の有報）の主要経営指標5期表でまず最大4期延ばし、次にその1期前の有報の5期表と重複期（原則4期）を突合して10期目まで延ばす。2021年提出分（閲覧期限が不確か）は全社分を先行して取得・キャッシュした（3,345件中3,343件取得、2件は抽出不能で保留）。
2. **重なる期は既存登録値を正とし、上書きしない**。重複期が全項目一致（または百万円丸め差のみ）した会社だけ過去期を追加する。売上・純利益に実差がある会社はその段階を追加せず保留し、理由を記録する。利益・総資産・純資産・従業員数だけに実差がある場合、または重複期で検証できない項目は、その項目だけ追加期を空欄にして理由を記録する。推測・補完はしない。
3. **会計基準・連結/個別・ラベルは期ごとに保持する**。項目名はその期の有報の印字表記とし、基準が変わる境目の期には注記を付ける。連結/個別の範囲（revenueBasis）が既存登録と食い違う会社、継続事業のみ等の特殊な集計範囲の会社は保留する。訂正有報（130）がある期は、訂正後の5期表が原本と違う場合に訂正後を優先し、訂正後が読めない場合は保留する。
4. **データは既存 financials 配列への期追加で、スキーマ変更なし**。追加期の出典（過去有報）を sources に足し、期ごとに sourceIds で引く。会社ごとの改訂記録と updatedAt は付けない（JCE-097・JCE-098 の一括backfillと同じ扱い）。
5. **5期前提の計算は直近5期に固定する**。5期の伸び・5期の従業員数変化・比較の起点期など、表示文言が5期を名乗る計算は records[0] ではなく直近5期の先頭を使う。長期推移の表示ブロックは別途追加し、既存の5期表示は変えない。
6. **取得は分割バッチで進め、バッチごとにデータPR・CI・マージする**。EDINET APIの429が出たら止めて報告する。学習β計測条件・価格・無料有料境界は変更しない。

**やらないこと**: 既存登録値の上書き・削除、実差のある系列の無理な接続、空欄の推測補完、スコア・順位付け・投資助言の追加。

## JCE-281 — 2026-12-12: 上部バーは下スクロールで隠れ、上スクロールで出る

運営者指示（2026-12-12 23:07）:「今、日本企業百科事典は下スクロールと上スクロールでどっちも上にバーが見える状況だけれども下スクロールしているときは隠れて、上スクロールの時だけバーが出る使用に変えて」。

**決めること**:
1. **対象は上部固定バー一式**。共通ヘッダーと、その下に貼り付くページ側のバー（セクションタブ、企業ページのモード切替バー）を同じ仕様で隠す。下部ナビゲーションは親指で届く移動手段のため常時表示のまま変えない。
2. **下スクロールで隠れ、上スクロールで出る**。ページ最上部（72px以内）では常時表示。一方向に24px蓄積して初めて切り替わり、小さな揺れでは点滅しない。切り替えは0.25秒のスライドで、prefers-reduced-motionでは即時切り替えになる。
3. **操作を妨げない**。バー内にキーボードフォーカスがある間は表示し、ポインタ環境でヘッダーにホバーしている間も表示する。タップ領域44pxとフォーカス表示は不変。JavaScriptが無い環境では何も隠れない。
4. **変えないもの**: 無料有料境界、学習β計測条件・価格、数字・文言、検証ゲート。

**やらないこと**: 下部ナビゲーションの自動非表示、スクロール量に応じたバーの縮小・半透明化。

## JCE-282 — 2026-12-13: ホームの業界比較カードをコンパクトにする

運営者指示（2026-12-13 01:26、実機スクリーンショット付き）:「ここをコンパクトにして欲しい」。ホーム「給与と勤続で比べる」の業界カード1枚が大きく、1画面に2枚弱しか入らなかった。

**決めること**:
1. **カードを詰める**。余白（p-4→px-3・pt-1.5・pb-2.5）、数値の文字（20px→17px）、バー（高さ8px→6px）と行間（gap-3→gap-2）を圧縮し、就活生モードのカード高さを約216px→約150pxにする。1画面に3枚入る形を目指す。数値とバーの読みやすさは保つ。
2. **同じ形は揃える**。投資モードのカード（売上100＋3指標）と「業界比較」の対向バーも同じ密度にする。
3. **タップ領域44pxを維持する**。星ボタンは見た目の円を小さく（32px）し、ボタン自体を44pxにする（JCE-243）。
4. **変えないもの**: 数字・文言の意味、指標の並び、無料有料境界、学習β計測条件・価格、検証ゲート。

**やらないこと**: 指標の追加・削除、順位・スコアの表示、特集カードや業界リスト行の圧縮。

## JCE-283 — 2026-12-12: 財務データを10期まで遡り、既存5期表示を変えずに「長期推移」を別ブロックで出す

運営者指示（2026-12-12 18:07）:「10期まで遡って全社展開して」。実測（サンプル100社、design 2026-12-12）で過去有報の主要経営指標表を鎖状に突合すれば多くの会社で10期に届く見込み。データ取得・反映（重複期の突合ゲートを通った会社だけ過去期を追加し、既存登録値を上書きしない）は別レーンで進め、本決定は表示と切り分けを定める。

**決めること**:
1. **既存5期表示は変えない**。企業詳細の財務推移、財務の詳細のグラフ・表、レポートの5期の数字、スナップショットの推移、分析レイヤーの推移は直近5期のまま。5期前提の計算（5期の売上高の伸び、5期の従業員数の変化、業界の5期指数・深掘り、予測・学習の系列）も直近5期を窓とし、過去期が追加されても意味が動かないよう `src/lib/financial-history.ts` の窓で切り分ける。
2. **「長期推移（N期）」を別ブロックで追加する**。過去期が登録された会社だけ表示し、5期のみの会社では出さない。売上・利益（報告書が印字する行）・純利益の推移グラフ（数字ごとに目盛り別、タブ切り替え）と縦積み表（スマホ390pxで横スクロールなし、JCE-273の型）。デスクトップ・印刷は通常の表。
3. **基準変更期に区切りと注記**。会計基準・連結／個別・売上の集計範囲が変わる期は、グラフに破線、表に区切り線と注記を示し、区切りをまたぐ差・伸びは計算しない。項目名は期ごとの印字表記のまま保持し、年度で異なる場合は最下部「注釈・出典」に年度ごとに列挙する。注釈・出典の最下部集約は維持する。
4. **変化点表の比較対象年に過去期も選べる**（JCE-205の拡張）。選んだ期と最新期の印字値を並べ、差・変化率は同じ基準・同じ連結／個別・（売上・純利益は）同じ集計範囲の場合だけ計算する。既定の選択（3期前）は変えない。
5. **データの持ち方**。過去期は既存 `financials` 配列への期追加で、期ごとに会計基準・ラベル・出典を持つ。連結／個別は任意項目 `consolidated`（省略時は連結）で期ごとに保持できるようにする。比較できない項目は空欄にし、推測で補わない。CSVは登録された全期を出し、連結／個別の列を加える。
6. **変えないもの**: 数字の作り方（印字値と、式を示す計算値のみ）、優劣判定・スコア・順位の新設、学習β計測条件・価格・無料有料境界、検証ゲート、44pxタップ、DADS原則。

**やらないこと**: 過去期の数値を既存登録値で上書きすること、突合ゲートを通らない会社の過去期追加、基準変更をまたぐ成長率の表示。

## JCE-284 — 2026-12-13: デプロイの静的ビルドは書き出しを複製せず、ピークのディスク使用量を下げる

**背景（実測）**: 本番デプロイ（deploy-static）の最後の成功は 2026-12-12 17:08（#235、PR #343）で、以降 #236〜#261 は成功0件（失敗12・キャンセル13、いずれも「Build the static export」ステップで終了コード1）。失敗は事業詳細ページ導入（PR #341/#342）の直後から断続し、#235 で一度成功した後に継続した。成功時と失敗開始時でデータ量は同一（src/data 257MB）で、コード差分にも静的書き出しと両立しない変更はない。静的書き出しは約22GB（JCE-129）、ビルドの .next と ./out の合計は20GB超（deploy-static のコメント）で、ランナーのディスクが最も細い資源である。失敗ログの詳細行は未ログインでは読めず、原因の断定はできていない。最も整合する説明は、成長でピーク使用量がランナーの空きを超えたことであり、本決定はそのピークを下げる（推定に基づく対処であることを明記する）。

**決めること**:
1. **build-static は書き出しをコピーせず移動する**。ビルド完了後に作業コピーの .next（全ページの複製）を先に消し、out を rename で ./out へ移す。ファイルシステムをまたぐ場合だけコピーに落とす（その場合も .next 削除後なのでピークは書き出し2つ分まで）。
2. **partition-static も複製しない**。./out を rename で out-main にし、ワークフローが後段で ./out から読む _next/static だけをコピーして戻す。./out は消費されるため、再実行には再ビルドが要る（その旨をエラーで示す既存の検査を維持）。
3. **空き容量をログに残す**。build-static が各フェーズで空きGBを出す。次に失敗したら、どのフェーズで・空きいくつで落ちたかがログから分かる。
4. **変えないもの**: 書き出しの中身、シャード分割の割り当てと上限、ワークフロー、数字・文言、検証ゲート、AdSense審査中の配慮（薄いページ量産・noindex解除なし）。

**やらないこと**: ログ未確認のままヒープ上限や並列数（cpus）を変えること。今回の対処で直らなければ、ログインして失敗ログの原文（ENOSPC か heap out of memory か）を確認してから次を決める。

## JCE-285 — 2026-12-13: デプロイの失敗箇所を注釈で名乗らせる

**背景（実測）**: JCE-284 のマージ後のデプロイ #262（2026-12-13 11:37 JST 開始）では「Build the static export」ステップが36分で成功し、分割・前回チャンクのステップも成功した。失敗したのは最後の「Deploy every slice」ステップで、開始から17秒で終了コード1だった。Cloudflare 側の Worker 最終更新は 2026-12-12 16:48〜17:07 JST のままで、監査ログにも 2026-12-13 の記録はない。つまり静的ビルドのディスク問題は解消し、残る失敗はデプロイ開始直後（ルート解放の API か wrangler の初期検証）にある。ジョブログの原文はリポジトリ管理権限なしでは読めず、読めるのはチェック注釈だけである。

**決めること**:
1. **release-shard-routes が注釈で名乗る**。失敗時は Cloudflare のエラーコードを `::error` 注釈に、成功時は確認したルート件数を `::notice` 注釈に出す。トークンの値は出さない。これで「ルート API の失敗（トークン・権限）」と「wrangler 側の失敗」を切り分けられる。
2. **partition-static がスライスのファイル数を注釈に出す**。アセット上限（20,000ファイル）超過と切り分けるため。
3. **変えないもの**: ヒープ上限・並列数（cpus）は、ビルドが成功した以上触らない。書き出しの中身、シャード分割、ワークフロー、数字・文言、検証ゲート、学習β計測条件・価格・無料有料境界。

**やらないこと**: 原因未確認のままメモリ設定を変えること。注釈でトークン失効が分かれば、GitHub Secrets の `CLOUDFLARE_API_TOKEN` 再発行は運営者の操作になる。

## JCE-286 — 2026-12-13: デプロイ前段確認を注釈に出し、wrangler側の失敗を切り分ける

**背景（実測）**: JCE-285 の注釈で、デプロイ #263 でもルート API は応答（ルート63件確認・0件解放）し、スライスのファイル数も上限内（全73,688）だった。ビルドは成功し、失敗は「Deploy every slice」開始12秒、つまり `wrangler deploy` の中にある。ジョブログの原文はリポジトリ管理権限なしでは読めない。

**決めること**:
1. **main スライスのデプロイ前に前段確認を注釈に出す**。同じトークンで、トークン検証・アカウント一覧と `CLOUDFLARE_ACCOUNT_ID` の照合・Workers Scripts 一覧・main 設定が束ねる D1 の取得を試し、結果を `::notice` / `::error` 注釈に残す。トークンの値とアカウントIDは出さない。
2. **前段確認の失敗では止めない**。判定は wrangler 自体の結果に残し、注釈は説明だけを担う。前段確認が全部通って wrangler が落ちれば、アセットアップロードか wrangler のローカル検証（バインディング等）が残る。
3. **変えないもの**: 書き出しの中身、シャード分割、ワークフロー、数字・文言、検証ゲート、学習β計測条件・価格・無料有料境界。

**やらないこと**: 原因未確認のまま Secrets を差し替えること。注釈でトークン権限不足が分かれば、GitHub Secrets の `CLOUDFLARE_API_TOKEN` 再発行は運営者の操作になる。

## JCE-287 — 2026-12-13: wrangler の失敗はエラー末尾を注釈に出す

**背景（実測）**: JCE-286 の前段確認はデプロイ #264 で全て通った（アカウント照合一致、Workers Scripts 一覧・対象 Worker 6件・D1 取得・ルート63件確認）。トークン検証だけが「Invalid API Token」だったが、これは CI トークンがアカウント所有トークンで、`/user/tokens/verify` がアカウント所有トークンを受け付けないためであり、トークン自体は有効である。にもかかわらず「Deploy every slice」は開始15秒で失敗し、残る原因は wrangler の中（アセットアップロード開始、バインディング検証等）にある。ジョブログの原文はリポジトリ管理権限なしでは読めない。

**決めること**:
1. **デプロイのループを `scripts/deploy-slices.mjs` に移す**。main を先に、各スライスでルート解放→`wrangler deploy` の順序は変えない。wrangler が失敗したら、出力の末尾25行をトークン・アカウントIDを伏せて `::error` 注釈に出す。成功したスライスは `::notice` で名乗る。ワークフローファイルは GitHub コネクタの権限では push できないため、運営者がデプロイステップを置き換えるまでは、ワークフローが wrangler の直前に呼ぶ `scripts/release-shard-routes.mjs` が同じデプロイを捕捉して実行し、エラー末尾を注釈に出す（ワークフロー側の同一デプロイが続く。二重実行は同一内容の再アップロードで、正しさではなく時間だけを消費する）。`deploy-slices.mjs` 経由では `JCE_SKIP_RELEASE_DEPLOY=1` でこの暫定実行を止める。
2. **トークン検証はアカウント側のエンドポイントで行う**（`/accounts/{id}/tokens/verify`）。
3. **変えないもの**: 書き出しの中身、シャード分割とデプロイ順序、数字・文言、検証ゲート、学習β計測条件・価格・無料有料境界。

**やらないこと**: エラー原文未確認のまま Secrets の差し替えや設定変更をすること。

## JCE-288 — 2026-12-13: 分布図の軸は四分位の柵で決め、25 MiB超のアセットは分割時に名乗る

**背景（実測）**: JCE-287 の注釈でデプロイ #265 の wrangler エラー原文が読めた。失敗は `Asset too large` で、`out-main/industries/pharmaceuticals/__next._full.txt` が 61.4 MiB（Workers のアセット上限は 25 MiB）。原因は JCE-278 の純利益率分布図・散布図の軸算出にある。売上高が数万円で純損失が十数億円の会社は純利益率が ▲1,553,513% になり、製薬業界（141社）では1パーセンタイル自体が ▲380,000% 付近にあった。軸がそこまで伸び、5ポイント刻みの目盛りを約76,000本描いたため、業界ページと製薬各社の企業ページの RSC ペイロードが膨らんだ。ビルド側の失敗（#236〜）も、書き出しの肥大がディスク上限を越えた同じ根とみられる。

**決めること**:
1. **分布図の軸は四分位の柵（q1/q3 ± 1.5×IQR、0を含む）で決める**。1〜99パーセンタイルは使わない。軸の外の会社は従来どおり端の印＋注釈の件数・極値で示し、黙って落とさない。中央値・四分位・箱の意味は変えない。
2. **目盛り間隔は軸の幅に応じて広げる**（5→10→20→50…、目盛りは約20本まで）。軸がどう伸びても目盛りの本数がページを膨らませない。
3. **partition-static が25 MiB超のアセットを全て名乗って失敗する**。wrangler は最初に当たった1件しか名乗らないため、分割の時点で注釈に全件（最大20件）出す。
4. **変えないもの**: 数字・文言（軸の範囲と目盛り間隔を除く）、シャード分割とデプロイ順序、検証ゲート、学習β計測条件・価格・無料有料境界。

**やらないこと**: 上限を超えたファイルを黙って除外してデプロイを通すこと（ページの中身が欠けたまま公開される）。

## JCE-289 — 2026-12-15: 業界ページ上部の「気になる会社から見る」を消す

**背景**: 運営者が2026-12-15、自動車業界ページの実機スクリーンショット付きで「気になる会社から見つけるを消して」と指示した。対象は業界ページ上部の「気になる会社から見る（分類ごとに1社を例として挙げています）」と、その下の会社チップ（JCE-238で置いた分類ごとの例示1社）である。

**決めること**:
1. **見出しと会社チップを全業界ページから消す**。例示会社の選定計算（分類ごとの先頭1社）も一緒に外す。
2. **残すもの**: 「業界の構成を見る ＋」、「この業界の企業N社をすべて見る →」リンク、下部タブ（仕組み／企業／数字／つながり／特集）。リンクはチップ列の中から独立した行に移し、空白を残さない。
3. **変えないもの**: 企業一覧・数字・つながり・特集の中身、数字・文言（消す見出しを除く）、検証ゲート、学習β計測条件・価格・無料有料境界。計測イベント `industry_to_company` の定義は残す（発火箇所だけが無くなる）。

**やらないこと**: 例示会社を別の場所へ移すこと、企業一覧への導線を消すこと。

## JCE-290 — 2026-12-15: 矢印は押した時に動き、単独の矢印リンクは円が満ちる

**背景**: 運営者が2026-12-15、ホームの業界カード右端の矢印（→）について「矢印を押した時に動くUIを作って欲しい」と指示し、同日のプレビュー（390px、押す前／押した瞬間／遷移中の3状態とタップ可能なHTML）を承認した。実測では矢印は業界ページへの独立リンクで、矢印自体の動きはなく、タップ領域は36pxだった。サイト全体では `ArrowRight` アイコンが36箇所、文字の「→」リンクが複数あり、一部だけhoverで右へ動く不統一があった。

**決めること**:
1. **共通クラス `.arrow-icon` を全ての遷移矢印に付ける**（アイコン38箇所＋文字の「→」14箇所）。PCのhoverで2px右へ、押した瞬間に180msで6px右へ滑る。既存のリンクpress（scale 0.985、JCE-265）と合流し、既存の `group-hover:translate-x-*` は二重に動かないよう外す。
2. **単独の矢印リンク（ホーム業界カード）は `.arrow-link`／`.arrow-circle`**：タップ領域44px（JCE-243の床）、見える円36px。押すと円がink色で満ち（scale .55→1、180ms）、矢印が白くなる。
3. **図中の矢印は対象外**（接続図・バリューチェーン・パンくず・スワイプ案内）。意味を持つ図形は動かさない。
4. **変えないもの**: リンク先・動作、数字・文言、学習β計測条件・価格・無料有料境界。`prefers-reduced-motion` では既存の全体ルールで即時切替になる。

**やらないこと**: 遷移を遅らせてアニメーションを見せること（押した感触だけを足し、ページ遷移は従来どおり即時）。

## JCE-291 — 2026-12-15: 事業構成図の事業名から公式サイト事業詳細へ進む

**背景（実測）**: 運営者指示（2026-12-15、プレビュー承認済み）。企業ページ「何でできている会社か」の事業構成図は開示に基づく区分で、公式サイトの事業詳細ページ（JCE-274、現在78社）はページ下部の帯からしか入る道がなかった。開示のセグメント名と公式サイトの事業ページ名は大半が一致しない。78社の構成図の事業219件のうち、開示の事業名（短縮名含む）が公式ページの題名・見出しに印字されているものは34件（21社）だった。

**決めること**:
1. **事業詳細ページがある会社は、構成図の全ての事業ノードをタップ可能にする**。「公式サイト詳細 ›」を表示し、事業詳細ページへ進む。名前が一致する事業はそのカードへアンカー（`#business-N`）で直接着地して枠で示し、一致しない事業は事業詳細ページの先頭へ進む。
2. **対応付けは機械的で厳密に限る**。正規化した事業名が公式ページの題名・見出しに含まれる場合だけ一致とし、類似度による推定はしない。「その他」等の汎用名は一致させない。どちらの出典も述べていない対応を、図が主張しないためである。
3. **事業詳細ページが無い会社はリンクも矢印も出さない**。存在しないページへのリンクは作らない。事業詳細の展開でページができた会社から自動でリンクが付く。
4. **変えないもの**: 公式サイト情報と検証済み開示の分離（飛び先の未検証表示は現行どおり）、数字・文言（リード文への案内1文を除く）、検証ゲート、学習β計測条件・価格・無料有料境界。

**やらないこと**: 名前が一致しない事業を推定で特定のカードへ着地させること。

## JCE-292 — 2026-12-15: アセット肥大は上限の半分で警告し、最大アセットを毎回名乗る

**背景（実測）**: 2026-12-13のデプロイ失敗は製薬業界ページのRSCペイロード61.4 MiB（上限25 MiB）で、JCE-288で軸と目盛りを直し、25 MiB超は分割時に名乗って失敗する形にした。ただし検知は上限到達後であり、肥大の接近は見えなかった。2026-12-14の開示タイムライン更新ではデプロイが60分上限で中断しており、ビルド約30分＋二重デプロイ（JCE-287の暫定形）が余裕を食っている。

**決めること**:
1. **partition-static が最大アセット5件を毎回注釈に出し、上限の半分（12.5 MiB）超を警告する**。25 MiB超の失敗は従来どおり。ページ肥大をデプロイ失敗の前に直せるようにする。
2. **GitHubへの書き込みは1レーンに直列化する**。コネクタの書き込みは呼び出しごとに新規承認が要るため、並行作業が増えるほど承認カードが競合し、タイムアウトと再試行が増える。実装・プレビューは並行してよいが、ブランチ作成→push→PR→マージは1件ずつ順に行い、読み取りは承認不要の読み取り専用経路を使う。
3. **変えないもの**: 書き出しの中身、シャード分割とデプロイ順序、数字・文言、検証ゲート、学習β計測条件・価格・無料有料境界。

**やらないこと**: 上限を超えたファイルを黙って除外すること。承認を回避するために検証や確認を省くこと。

## JCE-293 — 2026-12-15: 特集の目次ピルは下部ナビの直上に固定する

**背景（実測）**: 特集記事の目次ピル（JCE-150）は上部に sticky 固定され、本文がその下をスクロールするため読んでいる行を隠していた。上部バーがスクロール連動で隠れても目次だけ残り、浮いて見える。運営者が実機スクリーンショットで指摘し、プレビュー承認のうえ下部への移動を指示した。同じ目次ピルは特集19本すべてにある。記事ページ（/articles）には目次ピルがない。

**決めること**:
1. **目次ピルを画面下部・下部ナビ（高さ3.5rem＋safe-area）の直上に固定する**。チップは「ポイント／01 節名／02 節名／出典」のまま横スクロール、タップ領域44px。本文末尾に目次分の余白を入れ、最後の行や出典が隠れないようにする。デスクトップでは下部ナビがないため画面下部中央に置く。
2. **変えないもの**: 数字・文言、出典の最下部集約、上部バーのスクロール連動、検証ゲート、学習β計測条件・価格・無料有料境界。

**やらないこと**: 探す画面のチップ・都道府県ページの検索窓・比較画面の企業名ヘッダーなど他の上部固定要素は今回の対象に含めない（比較ヘッダーは別途報告済み）。

## JCE-294 — 2026-12-16: 企業ページの項目は全幅で独立タブにする

**背景（実測）**: 企業ページのチップバーは中核6項目と詳細11項目が1本の横スクロールに並び、押すと1枚ページ内をアンカーで飛んでいた。現在地はスクロール追従のハイライトだけが頼りで、読んでいる場所を見失うと運営者が実機動画で指摘し、プレビュー承認のうえ全幅タブ化を指示した。

**決めること**:
1. **チップ先頭に「概要」を追加し、押した項目だけを下に表示する**。他項目は表示せず、ページ内スクロールで飛ばない。初期表示は「概要」（全体像と主要数値）。選択中チップは黒く塗り、バー内で見える位置へ自動で寄せる。タブの使い方を説明する文は入れない。
2. **ヒーロー（会社名・業界チップ）と企業レポート入口は常時表示**。就活生向け／投資家向けはチップの並び順だけを変え、選択中の項目は維持する。下部バー（概要・事業・業績・ネットワーク）は対応タブへの切替に統一し、選択中と連動して下線を付ける。
3. **全セクションはサーバー描画してDOMに残し、JS実行後に非選択を隠す**。JS無効時は全項目が縦に表示され、HTML容量とクローラー可視性は変わらない。ハッシュリンクは該当タブを開いて着地する。
4. **注釈は項目ごとに分ける**。選択中項目の注釈だけをパネル下に出し、全項目分は「出典」タブに集約する。
5. **変えないもの**: 数字・文言・出典表示、検証ゲート、学習β計測条件・価格・無料有料境界。

**やらないこと**: セクション内容の削除・要約。現在地を示す説明文の追加。

## JCE-295 — 2026-12-16: 業界ページのヒーローを詰め、全社リンクを消す

**背景（実測）**: 業界ページのヒーローは390px幅で約228pxあり、「この業界の企業N社をすべて見る→」のリンク文と英字の独立行が場所を取って、下のコンテンツが1画面目に見えなかった。企業一覧へは「企業 N」タブで足りる。運営者が実機スクリーンショットで指摘し、プレビュー承認のうえ圧縮を指示した。

**決めること**:
1. **「この業界の企業N社をすべて見る→」を全20業界で削除する**。英字表示はパンくず行の右端へ移し独立行を消す。ヒーロー上下余白と「業界の構成」の上余白を詰め、ヒーローは約131pxにする。
2. **変えないもの**: 「業界の構成」のタップ展開（タップ領域44px）、タブ、数字・文言、検証ゲート、学習β計測条件・価格・無料有料境界。

**やらないこと**: 企業一覧への導線の追加。説明文の追加。

## JCE-296 — 2026-12-16: 業界ページ上部をさらに詰め、工程カードを1画面目に入れる

**背景（実測）**: JCE-295の圧縮後も、390px幅では「つくる工程」バナーと工程カードの写真までしか1画面目に入らなかった。運営者が実機スクリーンショットで「もう少し詰めて欲しい。作る工程の1/3が見える程度に」と指示し、プレビュー承認のうえ追加圧縮を指示した。

**決めること**:
1. **ヒーロー・タブ・「仕組み」パネル上部・本文・工程バナーを合計約130px詰める**。ヒーロー見出し28→24px、タブ上下余白圧縮（タブ自体は44px）、セクション上余白32→14px、このパネルのみ「ABOUT」行を削除、見出し下余白28→10px、本文3行→2行・15→14px（「続きを読む」は44px）、工程バナー上余白24→2pxと内側余白圧縮。1画面目に工程カードの見出しと説明まで入る密度にする。全20業界共通。
2. **変えないもの**: 「業界の構成」のタップ展開（タップ領域44px）、数字・文言、出典の最下部集約、検証ゲート、学習β計測条件・価格・無料有料境界。

**やらないこと**: 他セクションの見出し形式の変更。説明文の追加。

## JCE-297 — 2026-12-16: AdSense3回目不承認（有用性の低いコンテンツ）への対応：定型ページの索引除外と編集体制・広告開示の明示

**背景（実測）**: 2026-12-16 20:27、kigyo-hyakka.com が「有用性の低いコンテンツ」で3回目の不承認（ads.txtは承認済み）。同日の監査実測: sitemap約4,146件のうち企業ページが89.6%、編集層に見える分も259件は特集×業界ランキング表（最小3社・定型文のみ）で、実質の編集ページは約70件（1.69%）。都道府県48件中20県は掲載10社以下（最小2社、一覧のみ）。/digest/ は開示が無い週に空ページのままsitemap入り。特集19本・記事2本に著者・更新日の表示がなく、aboutはAI作成の明記のみで編集体制の説明がなく、プライバシーにはAdSenseの第三者Cookie開示が広告開始後まで表示されない形だった。JCE-232で「実質ページ」としてsitemapに入れた特集×業界ランキングは、件数と定型性が編集比率を押し下げる側に回っていたため、その判断をここで改める。

**決めること**:
1. **定型・薄い公開面を索引から外す**。特集×業界ランキング259件、掲載10社以下の都道府県ページ、/digest/（中身が安定して入るまで）は、ページとリンクは残したまま `robots: { index: false, follow: true }` とし、sitemapから除く。都道府県の閾値は掲載11社以上で自動的に索引へ戻る。figures-only企業・事業詳細の既存除外は変えない。
2. **ユーティリティページをsitemapから除く**（/contact/・/help/・/terms-of-use/・/tokushoho/）。ページとフッター導線は残す。/terms/ は用語集（本文を持つ編集ページ）であり利用規約とは別内容のため、sitemapには用語集だけを残し、利用規約は /terms-of-use/ に一本化された状態を維持する。/about/・/privacy/ は運営者と方針の確認先として索引に残す。
3. **aboutに編集体制を実態どおり明記する**。編集責任者（杉本玲於／LEO SUGIMOTO、特商法表記の運営統括責任者と同一）、AIが担う範囲（公開資料の読み取り・下書き・転記）と機械的照合（XBRL突合・出典と文章規則の自動検査を通らないものは公開しない）、人手が担う範囲（掲載方針の決定、誤り報告の出典確認と訂正判断、訂正記録の公開）。全件を人手でレビューしている等、実態にない体制は書かない。
4. **プライバシーにAdSense開示を先行表示する**。広告未掲載の現在も、掲載開始後にGoogle等の第三者配信事業者がCookieを使って過去のアクセス情報に基づく広告を配信すること、パーソナライズ広告と第三者Cookieの無効化方法（Googleの広告設定・aboutads.info）を、現在の状態と矛盾しない文面で常時表示する。
5. **learnの読み込み中表示を本文から除く**。「レッスンを用意しています…」等のアプリ依存の待機文はサーバー描画HTMLに残り、審査・クロール時に本文として読まれるため、文字のないスケルトン表示に置き換える。レッスン読み物のサーバー描画とsitemap掲載は維持する。
6. **トップ本文に編集層への文章導線を置く**。特集・記事・有報の読み方入門・企業タイプ診断・このサービスについてへ、既存ナビと重複しない範囲で本文中のリンクとして明示する。

**やらないこと**: 薄いページの量産、特集・記事の水増し、価格・無料有料境界・学習β計測条件の変更、検証ゲートの緩和、データの削除・上書き。再申請は本対策の本番反映と実測確認の後に運営者が行う（JCE-074・JCE-232の規則を継承）。

## JCE-298 — 2026-12-17: 業界ページの企業一覧に検索と全指標の並び替えを無料で置く

**背景（実測）**: 業界ページの企業一覧は証券コード順のカード列だけで、192〜702社の中から探す・比べる手段がなかった。運営者が2026-12-15に検索窓と小さな並び替えボタンを指示し、プレビューで指標カバレッジを実測（売上高99.7%・従業員数（連結）95.1%・純利益100%・総資産100%・平均年間給与98.8%・平均年齢98.9%）。有料側「数字」タブの大きい順と重なるため無料／有料境界の判断が要り、運営者は2026-12-17に全指標での本番反映を選んだ。

**決めること**:
1. **企業一覧の先頭に検索窓（社名・証券コード部分一致、即時絞り込み＋件数）と小さい「⇅ 並び替え」ボタン（タップ領域44px）を置く**。並び替えは証券コード順（既定）／売上高／従業員数（連結）／純利益／総資産／平均年間給与／平均年齢の降順。
2. **並び替え時はカードを圧縮し、順位＋実数値＋対象期を表示する**。数値は各社最新期の印字値で、見出しは印字ラベル（売上収益など）を保持し、従業員数は連結、平均年間給与と平均年齢は提出会社の印字値とする。値のない会社は末尾。順位は業界内の位置で、色付けや優劣の文言は付けない。検索と組み合わせても順位は業界内の位置を示す。
3. **出典・対象期・順位の意味は最下部の注釈に集約する**（2026-12-08の集約方針）。
4. **無料／有料境界の変更として記録する**。価格・学習β計測条件は変えない。凍結解除ログに日付と変更内容を記録し、12/20・1/31判定で前後を区別する。

**やらないこと**: 営業利益の並び替え（登録値のラベルが混在するため）。カバレッジの低い人的資本比率の並び替え。順位への色付け・評価語。

## JCE-299 — 2026-12-17: AdSense再申請前の残対策：著者・更新日の表示、人的資本特集の新規と給与・勤続特集の更新、learn優先レッスンの本文拡充

**背景（実測）**: JCE-297で索引希釈の除去・aboutの編集体制・privacyの広告開示は本番反映済み。残課題は、特集19本・記事2本に著者と更新日の表示がないこと、特集の新規が2026-12-08以降・記事が2026年11月で止まっていること、learnレッスン本文（各2段落前後）の薄さ。週次決算記事の再開は、2026-12-07〜12-13の週について決算定期便へ掲載された開示が現行データで0件のため、実態のない記事になるので行わない。経済指標ダイジェストも指標データの取り込みが2026-11-24時点で止まっており、新しい公表値を装わない。

**決めること**:
1. **特集・記事の全件に編集責任者（杉本玲於）と公開日・最終更新日を表示する**。最終更新日は本文・集計方法の最終改訂日とし、表示追加や数字の再集計だけでは進めない。既存特集は2026-12-08の対象期・母数・出典の明示（JCE-237）を最終更新とし、5期成長と従業員数5期変化の2本は2026-12-12の集計基準の是正（JCE-280）を最終更新とする。既存記事2本は2026-12-03の分析チャート追加（JCE-183）を最終更新とする。OGのmodifiedTime、Article構造化データ（author・datePublished・dateModified）、sitemapのlastModifiedも同じ日付を使う。
2. **人的資本開示の特集を新規に1本入れる**。平均年齢・管理職に占める女性労働者の割合・男性労働者の育児休業取得率・労働者の男女の賃金の差異（全労働者）を、有価証券報告書「従業員の状況」（提出会社）の印字値から集計する。中央値・件数・割合は計算値と明記し、対象社数と対象期（会社により異なること）、印字のない会社を0として数えないこと、男性育児休業取得率は算出方法（育児・介護休業法施行規則第71条の6第1号・第2号、女性活躍推進法に基づく算出）ごとに分けて集計し方法をまたいだ中央値は出さないこと、100%を超える印字があることを明記する。判断語・順位付け・総合スコアは付けない。人的資本の重ね合わせ（JCE-261）は企業ページと同じ規則（対象期が一致するときだけ）を特集の集計にも適用する。
3. **「給与と勤続年数の業界地図」を実質更新する**。平均年齢の業界別中央値の表と、給与・勤続・年齢を並べて読む注意を加え、最終更新日を2026-12-17とする。
4. **learnは優先5レッスン（損益計算書の地図、連結と単体、フローとストック、有報の地図、単位と△）の本文を拡充する**。残り39本は薄く書き換えず、実施計画と工数見積りを別途報告する。問題・判定・学習β計測条件は変えない。

**やらないこと**: 薄いページ・定型記事の量産、更新日の水増し（表示変更だけで全件の更新日を進めること）、価格・無料有料境界・学習β計測条件の変更、検証ゲートの緩和、データの削除・上書き。再申請自体は本対策の本番反映と実測確認の後に運営者が行う。
## JCE-300 — 2026-12-17: 無料登録の受け皿（同意・経路・登録完了の記録と削除、管理画面の登録者一覧）

**背景（実測）**: アカウント基盤（JCE-173 magic-link＋JCE-177 6桁コード）は有料機能の権利確認用で、accounts行はメールアドレスと作成・更新日時のみ。しかも行はログイン用メールの「依頼」時点で作られるため、登録完了（リンク／コードの確認）と未完了を区別できず、登録経路も同意の記録もなかった。運営者は2026-12-17に「今後は無料登録のメールアドレス登録をしないと一部の機能は見えないシステムを構築するので、まずはその受け皿をしっかりと開発したい」と指示した。

**決めること**:
1. **受け皿の記録をaccounts行に持つ**（migration 0011）。経路（source、許可リスト account/premium/report/learn/diagnosis/other、最初の経路を保持）、同意日時と規約の版（consent_at/consent_version、最初の同意を保持）、登録完了日時（verified_at、リンク／コードを初めて確認した時点）、最終ログイン日時（last_login_at）。既存行はNULLのまま遡って埋めない。
2. **同意なしではメールを送らない**。ログイン依頼は利用規約・プライバシーポリシーへの同意（チェック）を必須とし、同意がなければ行も作らない。アカウント画面は無料登録の入口として文言を改め、経路は `?from=` で受け取る（許可リスト外は account）。
3. **本人が削除できる**。アカウント画面から登録を削除でき、アカウントと結びつく控え（セッション・ログイン許可・購入コードの結びつき・フォロー・図鑑・学習）を消す。有料プランの申し込み記録（entitlements）は購読の記録として残す。
4. **管理画面に「登録者」画面を置く**（admin.kigyo-hyakka.com、Cloudflare Accessの内側）。同じD1を読み取り専用で参照し、控え件数・登録完了件数・経路別・最近100件（アドレス、依頼日、状態、経路、同意、最終ログイン）を表示する。アドレスはD1とこの画面の外に出さない。
5. **プライバシーポリシーを実態に合わせる**。保存項目・削除方法を明記する。

**やらないこと**: どの機能を無料登録必須にするかの決定と機能ゲートの変更（運営者の判断待ち）。価格・学習β計測条件・無料／有料境界の変更。閲覧記録との結びつけ。既存行への推測による補完。

## JCE-301 — 2026-12-17: デプロイ途中停止で企業ページのルートが欠ける事故への対応：shardの二重デプロイをやめる

**背景（実測）**: 2026-12-17 10:15、ソニーグループ（/companies/sony-group/）が本番でNOT FOUND。Cloudflareのルート一覧とWorker更新時刻を実測したところ、main・c1・c2・c3は2026-12-17 02:36〜02:56 JSTに更新済み、c4・c5は2026-12-16 18:46・18:52のままで、so*・d*・p*・sk*・tr*等のルートが存在しなかった。影響はルートに一致しない企業328社（d*・p*・so*ほか）。原因は、partitionの再配分でprefixがshard間を移動した状態で、デプロイがワークフローの60分上限に達してc4・c5に到達せず、移動元のshardがそのprefixなしでデプロイされてルートが外れたまま、移動先が引き継げなかったこと。JCE-287の暫定形（release-shard-routesが捕捉付きで先にデプロイし、ワークフローが同一デプロイを繰り返す二重デプロイ）がshard分だけでも約半分の時間を占めていた。

**決めること**:
1. **捕捉付き暫定デプロイはmainスライスだけにする**。トークン・バインディング等の失敗はmainで最初に表面化するため、shardが動き出す前に検知できる。shardはワークフローのステップで1回だけデプロイし、shardデプロイ時間を半減させて全スライスが60分上限内に収まるようにする。
2. **shard固有の失敗はアノテーション末尾を失う**。恒久形（ワークフローのデプロイステップを `node scripts/deploy-slices.mjs` に置換、運営者のGitHub Web UI作業）で全スライスの捕捉が戻る。それまではpartition側の事前検査（25MiB上限・ファイル数上限）がshard固有の失敗の大半を先に止める。

**やらないこと**: 学習β計測条件・価格・無料有料境界の変更。データの削除・上書き。検証ゲートの緩和。


## JCE-302 — 2026-12-17: shardを並行デプロイする（JCE-301の続き）

**背景（実測）**: JCE-301でshardの二重デプロイをやめた後も、2026-12-17のデプロイはmain 13:09・c1 13:13・c2 13:20・c3 13:27・c4 13:33 JSTまで進んで60分上限に達し、c5に到達しなかった。shard1件のデプロイ自体が約6〜7分かかり、ビルド約35分＋main＋shard5件直列では上限に収まらない。ソニーグループ（so*）は復旧したが、p*・z*・sk*・sl*・sq*・td*・4*の141社がNOT FOUNDのまま残った。

**決めること**:
1. **mainのデプロイ直後に、全shardを並行デプロイする**（release-shard-routesのmain処理内）。shardが引き継ぐルートは並行デプロイ前にまとめて外す。ワークフローの直列な同一デプロイが後から60分上限に達しても、同じビルドの同じスライスの再デプロイはルートを落とさないため、表示は正しいまま保たれる。
2. **恒久形は変わらない**。ワークフローのデプロイステップ置換（運営者のGitHub Web UI作業）でこの暫定形は不要になる。

**やらないこと**: 学習β計測条件・価格・無料有料境界の変更。データの削除・上書き。検証ゲートの緩和。

## JCE-303 — 2026-12-17: AdSense再申請前の重複削減（日英併記の明示、二重表示の統合、会社固有の観察文）

**背景（実測）**: 企業ページは日英併記がDOMに両方入り説明文が約2倍、同じ数値がヒーローと節・カードと表・ツリーマップとバーと表で二重三重に現れ、全社共通の説明段落が各ページに全文入る。会社固有の散文は実在するが定型文と二重表示に埋没する。英語の給与表記に「¥1,0060k」のような崩れもあった。静的生成のため表示言語は読者の選択で決まり、サーバー側で一方だけを出す方式は取れない。

**決めること**:
1. **非表示言語をhidden＋langで明示する**。表示言語以外の文は代替言語の文として読まれる形にし、本文として数えられないようにする。言語切替の仕組み自体は変えない。
2. **同一ページ内の二重表示を統合する**。比較バーの凡例（行ラベルと重複）とセグメントのバー列（ツリーマップと表と重複）を外す。数値・出典・対象期は残す。
3. **会社固有の観察文を置く**。セグメント最大事業の名称・構成比（計算値）・事業数で文の内容自体が変わる分岐文とし、判断語・穴埋め文は作らない。
4. **英語表記の崩れを直す**（万円→¥k換算）。

**やらないこと**: 英語版の廃止、薄いページの量産、価格・無料有料境界・学習β計測条件の変更、データの削除・上書き。再申請は本番反映と重複率の再実測の後に運営者が行う。

## JCE-304 — 2026-12-17: 事業詳細データの分割保存（1,921社への拡大）

**背景（実測）**: 事業詳細ページ全社展開（JCE-274）で公式URL登録3,400社すべてを試行し、品質ゲート通過は1,921社（5,709ページ）。データファイル `src/data/business-detail.json` は約8.4MBとなり、GitHubコネクタのpushが413（request body too large）で失敗した。

**決めること**:
1. **事業詳細データを4ファイルに分割して保存する**（`src/data/business-detail-0.json`〜`-3.json`、会社ID順に容量均衡、各約2.1MB）。読み込み時に統合し、会社IDの重複はエラーにする。取得パイプライン（official-site.mjs／official-site-weekly.mjs）も分割ファイルの読み書きに対応する。
2. **表示・品質ゲート・noindex・サイトマップ外・出典分離は不変**。既存491社のエントリは変更せず、1,430社を追加するだけ。

**やらないこと**: 学習β計測条件・価格・無料／有料境界の変更。データの削除・上書き。検証ゲートの緩和。

## JCE-305 — 2026-12-17: 上部バーとセクションタブバーの上下タイミングを同期する

**背景（実測）**: 運営者の実機動画で、企業ページの上部バーとセクションタブバーの表示・非表示のタイミングが合わず、片方だけ出たり重なったりしていた。原因は、ヘッダーは `translateY(-100%)`、タブバーは `translateY(calc(-100% - var(--header-height)))` と移動距離が違うのにtransitionはどちらも0.25秒で、速度がずれていたこと。hover/focusでも片方だけ戻る作りだった。

**決めること**:
1. **両バーの隠れる移動量を `-(header-height + top-bar-height)` に統一する**。同じ距離を同じ時間で動くため、境界が接したまま一緒に隠れ、一緒に戻る。タブバーの高さはResizeObserverで測って `--top-bar-height` として公開し、タブバーが無いページでは0にする。
2. **focus/hoverでも両バーが同時に出る**（`html:has(...)`）。

**やらないこと**: 学習β計測条件・価格・無料／有料境界の変更。データの削除・上書き。
## JCE-306 — 2026-12-17: 未反映のワークフロー差分の最終形（deploy-slices恒久形、JCE-106、JCE-121）

**背景（実測）**: GitHubコネクタは `.github/workflows/` への書き込みを403で拒否するため、ワークフローの差分（deploy-slices.mjsへの置換＝JCE-287/301/302の恒久形、JCE-106の訂正自動適用と明細の追随、JCE-121の経済指標ジョブ）が未反映のまま溜まっていた。2026-12-17にはデプロイが60分上限でshardに到達せず、ルートが欠けた企業がNOT FOUNDになった（JCE-301/302）。

**決めること**:
1. **deploy-static.ymlのデプロイステップを `node scripts/deploy-slices.mjs` の1行にする**（CLOUDFLARE_API_TOKEN／CLOUDFLARE_ACCOUNT_IDは維持）。timeout-minutesは60→90とし、上限到達の余裕を取る。
2. **deploy-slices.mjsはmain先行＋shard並行にする**。mainのルート解放→捕捉付きwrangler deploy（失敗時は伏せ字済みの出力末尾25行を注釈）→全shardのルート解放を先に済ませ→全shardを並行デプロイし、各失敗を注釈、1件でも失敗なら全体を失敗とする。JCE-302の並行デプロイをrelease-shard-routes内の暫定形から恒久形へ引き継ぐ（release-shard-routesはJCE_SKIP_RELEASE_DEPLOY=1で呼ぶ）。
3. **refresh-financials.ymlにdocs/jce-106-workflow-addition.mdとdocs/jce-121-workflow-addition.mdのスニペットをそのまま適用する**。proposeジョブに明細の追随と訂正の自動適用（amendapply）、indicatorsジョブとrefresh_indicators入力。indicatorsはgithub.tokenのみを使い、自動マージの対象にしない。
4. **tests/refresh-workflow.test.tsを実態に合わせる**。単体のapply-amendment.mjsは引き続き禁止し、自動適用（apply-amendments-auto.mjs）はproposeの検証前に限る。既存の安全装置の断言は弱めない。

**やらないこと**: AUTO_MERGE_FINANCIALSの有効化（運営者判断のまま）。学習β計測条件・価格・無料有料境界の変更。データの削除・上書き。

**反映方法**: ワークフローファイルは運営者がGitHub Web UIで貼る（このブランチの差分が最終形）。貼るまでは未反映であり、release-shard-routes内の暫定形が本番を守る。

## JCE-307 — 2026-12-12: 診断文脈の受け取りと、資格・語学の観点を企業レポートに置く

運営者指示（2026-12-12 19:13）:「日本企業百科事典の方にも活用してください」「特にプレミアムレポート」。診断側 CTS-056（提案・プレビュー段階）の軸両極%・資格チップ（語学→海外売上高比率、会計・金融→営業利益率・自己資本比率、IT・工学→研究開発費率）を、百科事典側でも使えるようにする。診断側の文脈引き継ぎ仕様（`#from=shindan&type=CMFG&axes=68,61,55,72`、フラグメントのみ）を受け取る。

**棚卸し（2026-12-12、origin/main fddeb4b18）**: 海外売上高比率は企業ページ「比較の目安」・比較（総合）・レポート第4章に既存。自己資本比率は比較（投資家）・レポート第4章に既存で企業ページに無し。営業利益率は比較（投資家）のみ（レポートの「利益率」は経常利益等の別行）。研究開発費率は分析層（JCE-110 A5）のみで、企業ページ・比較・レポートのいずれにも無し。海外売上高比率を計算できるのは掲載企業のうち地域別売上を印字した会社だけで（診断側の母集団では2,417社中74社）、画面にその制約を明記する（社数はデータから数え、手書きしない）。

**決めること**:
1. **文脈の受け取りはブラウザ内のみ**。企業ページ（とレポート）で `location.hash` を診断側 `parseContextFragment` と同じ検証で読む（形式不正・タイプと軸比率の符号矛盾は何も表示しない）。読んだら `history.replaceState` でフラグメントを消し、同じタブの閲覧の間だけ sessionStorage（キー `shindan-context`）に保持して、レポートへ遷移しても文脈が続く。サーバー送信なし。計測は名前のみ・同意時のみで、新規イベント `diagnosis_to_encyclopedia` にタイプ・軸・会社名を載せない。プライバシーポリシーに追記する。
2. **企業ページの文脈帯**: 診断から来た読者にだけ、タイプ・軸%の読み返し＋「診断の観点から読む」（レポート新章へのリンク）＋診断へ戻るリンクを小さく出す。会社についての主張は作らない。
3. **企業レポートに新章「資格・語学の観点から読む」**（業界位置の章の後、5観点分析の前）。文脈がある場合はタイプ・軸両極%と、軸から機械的に付ける「注目」印（世界寄り→語学、つくる寄り→IT・工学。読者側の印であり会社の判定ではない）を出し、文脈が無い通常閲覧でも資格観点の章として読める。4指標は単社の値だけを示し、業界分布・順位は出さない（第4章と、その横並び表＝レポート段階2の仕事と重複させない）。「探索ヒント。採用要件や合否の予測ではありません」を明記し、海外売上高比率の開示制約（計算できる社数／掲載社数）を画面に出す。指標の無い会社はその行を出さない（「非公開」「データなし」と書かない）。計算式は章末の折りたたみ、出典は末尾の出典章に集約する既存作法に従う。
4. **不足指標の補完は既存定義の再利用のみ**。営業利益率・自己資本比率は比較（JCE-260）、研究開発費率は分析層（JCE-110）の定義を `companyMetrics` に集約し、企業ページ「比較の目安」に3指標を足す（注釈はページ下部集約）。比較画面は就活生モードに研究開発費率を足し、全社に印字があるときだけ行を出す（JCE-260/261の全社値ルール）。新しい指標定義・ROE等の禁止指標は入れない。
5. **変えないもの**: 無料／有料境界（新章は第1章無料プレビューの外、`ReportChapterGate` の内側。価格・学習β計測条件も不変）、検証ゲート、出典分離、複合スコア・格付け・投資助言の禁止、44pxタップ、モバイル縦積み。凍結解除（2026-12-12）後の変更として、計測への影響（レポート章構成の変更、新規イベント1件）をここに記録する。

**やらないこと**: 診断の回答そのものの保存・送信、タイプと会社の適合判定、資格による会社の順位付け、産業ページへの文脈付与（`#job-path` との併記は未決のため今回見送り）。

## JCE-308 — 2026-12-17: 比較画面の企業名ヘッダーを上部バーに追従させる

**背景（実測）**: 比較画面（/compare）の企業名ヘッダーは `sticky top-16`（64px）で固定されていたが、上部バーの高さは `--header-height: 4.25rem`（68px）。下スクロールで上部バーが隠れても（data-bars="hidden"）企業名は上端から64px下に残り、上のすき間から前の指標がのぞき、次の指標が企業名の下で半分切れて見えた。業界・決算期はモバイルで2行に分かれていた。

**決めること**:
1. **企業名ヘッダーの位置は上部バーに追従する**（`data-compare-header`、globals.cssのバー規則の隣に追加規則）。バー表示中は `top: var(--header-height)`、非表示中は `top: 0`。バーと同じ0.25s easeで滑り、prefers-reduced-motionでは既存規則により即時切替。非表示中でもフォーカス・ホバーで上部バーが戻っている間はバー直下に戻る。`--top-bar-height` には依存しない（比較画面にdata-top-barはない）。
2. **業界・決算期はモバイルでも1行**（例「商社・2026年3月期」）。収まらない業界名は決算期の前で折り返し、列幅を超える業界名だけ省略する。ページ横幅は広げない。
3. **ヘッダー下端に境界線と控えめな影**（ダークテーマ用の影を別に持つ）。

**やらないこと**: 説明文・ラベルの追加。指標・数値・出典の表示の変更。価格・無料／有料境界・学習β計測条件の変更。データの変更。
## JCE-309 — 2026-12-17: AdSense再申請前の重複削減 第2弾（共通説明段落の集約、会社固有の観察文の拡充）

**背景（実測）**: JCE-303の後も、企業ページの6つの「詳しく見る」（給与・勤続、セグメント、財務推移、比較の前提、関係の説明、出典・対象期）は全社ほぼ同一の文で、合計最大20段落・日本語約2,500字（差し込み値を除く）が各ページに入り、多くはページ下部の注釈（annotationGroups）と同じ内容だった。会社固有の観察文はセグメントの1段落だけだった。

**決めること**:
1. **6つの開示を各2段落以内にし、注釈と重なる段落を削る**。最大20段落・約2,500字 → 最大12段落・約780字（約31%）。残すのは会社固有の値・ラベル・対象期を含む文と注釈に無い留保だけ: 平均年間給与が基準外賃金（残業代）・賞与を含むこと、業界中央値の対象期のずれ、セグメント金額の内部取引と連結との不一致・セグメント利益が調整前であること・前期の組替え、軸の目盛りの違いと億円丸めによる前期比・純利益率のずれ、比較対象の選び方、ネットワーク図の区分定義と「ほかの会社の項目に記載」の意味、訂正報告書の扱い。消した留保（男女の賃金の差異の定義、育休取得率の算出方法、取引金額が無いこと、写真の扱い、計算値の定義、優劣を示さないこと）はすべて注釈側に既にあるため、注釈は変えない。detail-work-detailには触れない。
2. **観察文を4節の見出し直下に各1段落置く**（セグメント最大事業の観察文と同型、`humanObservation`／`financialObservation`／`peersObservation`／`networkObservation`）。ページに印字済みの数値だけから機械的に作り、数値が無い部分は文ごと出さない。
   - 給与・待遇・人的資本: 平均年間給与と業界中央値の差（万円）・平均勤続年数と業界中央値の差（年）（計算値：当社 − 中央値、+／▲）。両方あれば差の向きで「どちらも中央値より大きい／小さい／同じ」「2項目で差の向きが異なります」に分岐。提出会社従業員数 ÷ 連結従業員数（計算値、両方あり対象期が同じ場合のみ）。人的資本4項目の印字数と項目名（4項目すべて／一部／いずれも無し で分岐）。
   - 財務推移: 最新期の売上前期比（▲表記）と純利益率（計算値）。表示期の中で売上高が最大の期と金額（億円）を、最新期が最大なら「最新期」、そうでなければ最大期と最新期との差（計算値）で分岐。純利益がマイナスの期の数を「ありません／一部の期数／すべて」で分岐。
   - 業界・競合比較: 並べた会社（当社含む）の売上高の範囲（億円）、当社の純利益率（計算値）、分布図が出る場合のみその対象社数。
   - 企業間ネットワーク: 関係の総件数、最も多い区分と件数（1区分のみ／単独最多／同数の複数区分で分岐）、ほかの会社の項目に記載された関係の件数（0件／一部／すべてで分岐）。区分の英語名は図と共有する。
3. **英語も同じ内容にする**。億円は¥bn（小数1桁＝同じ0.1bn精度）、万円の差は¥k（manYenの流儀）。

**やらないこと**: 注釈・出典の配置（ページ下部集約）とタップ展開の変更、会社間の順位付け・判断語、データファイルの変更、価格・無料有料境界・noindex・学習β計測条件の変更。

## JCE-310 — 2026-12-18: 企業レポート段階2 — 同じ分類で売上規模が近い会社の横並び表

運営者指示（2026-12-12、学習β計測への影響を承知で凍結解除。段階2・段階3を判定後としていたものを前倒し）。材料は `report_quality_next_materials_2026-12-09.md` の候補1（推奨#1）。番号は直列キュー6件目として2026-12-18に main 最大 JCE-309 を再測して JCE-310 に確定した（候補 JCE-307 から振り直し）。プレビューは済んでいる（390px・実データ3社）。

**実測（着手前の承認条件、2026-12-12、origin/main add7e0c00）**: 公開 3,888 社のうち主分類と最新期の売上印字があるのは 3,702 社。そのうち「同じ主分類・最新期が1年以内・売上規模が10分の1〜10倍」の相手が2社以上（自社含め3社以上並べられる）のは 3,699 社（99.9%）、4社そろうのは 3,691 社（99.7%）。上限を置かないと最遠の「最も近い会社」は254倍離れるため、10倍の上限を置く（上限なしでも成立率はほぼ変わらない）。

**決めること**:
1. **置き場所と命名**: レポート第4章「業界の中での位置」の分布表の後（同章の ReportChapterGate の内側）に「同じ分類で売上規模が近い会社との横並び」を置く。「競合」の語は使わず、選定基準（主分類一致・最新期1年以内・売上規模10分の1〜10倍・近い順に最大4社）と「同じ分類でも競合とは限らない」旨を画面上に明示する。会社ページの有報記載ベースの関連会社（つながり）とは根拠が異なることを、選定が分類と規模だけによる旨で分ける。
2. **選定は機械的**: 規模の近さは売上比の対数距離（半分と2倍を等距離とする）、同点は会社ID順で決定的に選ぶ。売上規模は各社の最新期の最上段の行の印字値（売上高・営業収益・経常収益など会社ごとの表示のまま、行名を併記する）。
3. **列は全社で計算できる指標だけ**: 第4章の計算値のうち純利益率・利益率・自己資本比率・総資産回転率・従業員1人あたり売上高・売上高の前期比を候補とし、全行で計算できる列だけを示す（比較モードの全社値ルールと同じ）。利益率の列は全社が同じ利益の行（経常利益／税引前利益／営業利益）を印字する場合だけ示す。列が3つ未満、または相手が2社未満の会社では節ごと出さない。
4. **形**: スマホは JCE-273 の縦積み（会社名・最新期・売上印字値を1行目に、指標をラベル付きセルで）、デスクトップ／印刷は会社名列を固定した表。自社の行を強調し「この会社」を付ける。相手の会社名は企業ページへリンクし、各社の印字値と出典はリンク先で確認できる旨を注記する。他社の出典は自社の出典一覧に混ぜない。
5. **変えないもの**: 価格・無料／有料境界・学習β計測条件、検証ゲート、出典分離、複合スコア・格付け・投資助言の禁止、ROE等の禁止（列は既存の計算値のみ）。

**撤退条件**（材料文書を継承）: 「競合ではない会社が並ぶ」旨の苦情・誤認が具体的に発生したら分類全体の分布表示へ戻す。公開後に横並び表から他社への遷移が計測上ほぼ生じず第4章到達率にも変化がなければ、表の拡張（指標追加・社数増）は行わない。

**残件**: 段階2候補2（CF符号パターン）は未着手、段階3（定性テキスト引用基盤）は設計とサンプル実測まで（別途報告）。

## JCE-311 — 2026-12-17: データベース拡張 Phase1 — 外部データの3分類と項目別出典管理の土台

運営者指示（2026-12-17、全フィールド方式）: gBizINFO・e-Stat・法人番号など distinct な公的ソースを、会社マスターの下で項目ごとの出典・取得日付きで接続する。番号は直列キュー7件目として2026-12-18に main 最大 JCE-310 を再測して JCE-311 に確定した。詳細は `docs/external-data-phase1.md`。

**決めること**:
1. **3分類と項目別出典を型で強制する**。公式確認済み（officially-verified）／企業公表（company-published）／推定・分析（estimated-analysis）の3分類とし、1値=1レコード（`ExternalDataRecord`）が出典ID・出典URL・取得日・利用条件区分・確認区分を持つ。推定・分析は根拠（`basisNote`）がなければ型でもスキーマでも通らない。利用条件未確認（`licenseClass: "unconfirmed"`）は保存できても表示しない。
2. **出典クラスを検証済み有報データと混ぜない**。gBizINFO 等は公式確認済みデータとして出典・加工明示（`SOURCE_ATTRIBUTIONS`、e-Stat は定められたクレジット文）を付けて別に扱い、EDINET 有報の検証済み数値・出典一覧には混ぜない。職場情報のような企業提出情報は「企業公表」に分類する。空配列の分野はレコードを作らない（記録なし≠実績なし）。
3. **法人番号を共通キーにする**。照合は商号正規化＋本店所在地の都道府県が両方一致する候補が1件だけのときに限り `matched` とし、0件・複数件・都道府県不明は理由付きで未確定として推測で埋めない。法人番号カバレッジは実測で 3,704/3,970 社（2026-12-17、`pipeline/corporate-number-coverage.json`）。
4. **Phase1 は土台＋サンプル実取得まで**。gBizINFO 実取得25社・344レコード（基本50・調達190・表彰24・届出認定28・補助金3・職場49、取得日2026-12-17）を項目単位で保存し、e-Stat は疎通確認（getStatsList／getStatsData 1件、STATUS 0）とクレジット組み込みまで。資格情報（gBizINFO トークン／e-Stat appId）はコード・データ・docs に書かず、環境変数／接続経由のみとする。403/429 は即停止し再試行しない。
5. **変えないもの**: 価格・無料／有料境界・登録ゲート、検証ゲート、複合スコア・格付け・投資助言の禁止。企業ページへの節追加・全社取得・全社照合は Phase1 の残作業として別途判断し、本件では表示変化を起こさない。

**残件**: 全社照合（未保有266社の所在地補完が律速）、全社取得の経路決定（ダウンロード経路 vs API逐次）、e-Stat 統計表の選定、企業ページへの節追加（AdSense 審査中の重複削減と順序調整）。最初の項目を公開する前に各利用規約の原文で表示文言を再確認する。
## JCE-312 — 2026-12-18: EDINET過去有報探索の高速化 — 証券コード別派生索引の永続キャッシュ

番号は直列キュー8件目として2026-12-18に main 最大 JCE-311 を再測して JCE-312 に確定した（英語版表示修正が JCE-312 を名乗っていたが未マージのため、本件を先に採番し、後続が振り直す）。

**背景（実測）**: `findAnnualReports`（`scripts/research/edinet.mjs`）は探索のたびに対象期間の日別索引ファイル（2,299日で358MB）を全件読み直してパースしており、キャッシュ済みでも1年分で約1.5秒、5年探索で7,098msかかっていた。

**決めること**:
1. **証券コード別派生索引を永続キャッシュする**。確定済みの日別索引から有価証券報告書（120）・訂正有価証券報告書（130）の行だけを証券コード別・日別に集めた派生索引を、日別ファイルのサイズと更新時刻を記録した manifest とともに索引ディレクトリへ保存する。ファイル名は `.json` で終わらせない（同ディレクトリの `*.json` を日別索引として読む他スクリプトに拾わせないため）。書き込みは一時ファイル＋rename で原子的に行う。
2. **再パースは増分のみ**。manifest とサイズ・更新時刻が一致する日は派生索引から答え、変更された日・新しい日だけを読み直して派生索引を更新する。未来日と未確定（not-final）の日は派生索引に固定せず毎回直接読む（半端な回答を固定しないため）。派生索引が壊れていたり形が想定と違えば、修復せず捨てて日別ファイルから作り直す。
3. **`ensureIndexCache` は最大2並列**。最初の1日だけ単独で取り、キー不正を1リクエストで検出してから残りを2並列で取る。リクエスト間隔のスロットルは全リクエストに効いたままで、429 は既存の `fetchWithRetry` のバックオフに委ねる（並列数をこれ以上増やさない）。
4. **変えないもの**: 戻り値の形・並び順（提出日時の降順）・検証規則は従来どおり。既存の登録値・データファイルは上書きしない（本件はスクリプト側キャッシュのみ）。価格・無料／有料境界・登録ゲート・検証ゲートは不変。サイト表示の変化はない。

**実測**: 5年探索 7,098ms → 19ms（キャッシュ実測）。`tests/index-cache.test.ts` に派生索引の構築・未変更日の再読込なし・変更日と新規日のみの再読込・未確定日と未来日の非固定・破損時の再構築のテストを追加した。

## JCE-313 — 2026-12-18: 無料登録ゲート案A（概要無料・詳細登録）と目的別同意

**背景**: JCE-300で無料登録の受け皿を作り、どの機能を登録必須にするかは運営者判断待ちだった。市場分析（四季報オンライン・バフェット・コード・OpenWork等で最も多い形は「概要・基本数値は無料、詳細・長期・全文は無料登録」という深さのゲート）とプレビューを経て、運営者が2026-12-18に案Aと「登録すると何が見れるのか」ページの実装を決定。同日、個人情報の同意を目的別に分離し、メールアドレスは共有しないが氏名以外の共有できる情報を他企業に共有したい旨の追加指示があった。番号は直列キュー9件目として2026-12-18にmain最大JCE-312を再測し、JCE-313に確定した（実装時はJCE-307を名乗っていたが使用済みのため振り直し）。

**決めること**:
1. **ゲート案A**。企業ページで企業名・概要・基本数値（概要タブの主要指標）・業界一覧・検索は未登録で表示し、業績推移・セグメント・人的資本・比較（競合比較・業界比較・見比べ）・事業詳細（事業の詳細・モノとお金・財務の詳細・公式サイト情報・事業詳細ページ）は無料登録（ログイン済み）後のみ表示する。診断・学習・特集は無料のまま。つながり・歴史・業界・出典も無料のまま残し、概要部分のテキスト量は現行水準を維持する。
2. **判定はPremiumGateと同じクライアント判定**（アカウントセッション確認API `/api/account`）。静的サイトのためゲート対象の内容はHTML（RSCペイロード含む）に残り、表示だけを切り替えるソフトゲートである。クローラと未登録読者は同じHTMLを見るためクローキングにはならず、索引内容は痩せないが、ソース閲覧による迂回は可能で、検索エンジンが登録必須範囲を索引しうる点は許容する（有料レイヤーの既存方式と同一）。価格・有料境界（PREMIUM_FEATURES_OPEN、ReportGate、¥390/¥1,100）は不変。
3. **「登録すると何が見れるか」ページ**（/register/benefits/）。登録なし/無料登録の比較表、無料・パスワード不要・約1分、個人情報の扱い、「登録せずに読み続ける」導線を置き、ゲート表示からリンクする。
4. **プロフィール入力（任意）**をアカウント画面に置く。学生（大学・学部・学年・卒業予定年・志望業界）／社会人（業種・職種・年代・関心業界）。既存APIとmigration 0012（account_profiles）を使い、変更・削除可。氏名・電話・住所は集めない。
5. **同意を目的別に分離**（migration 0013 account_consents、同意日時と版2026-12-18を記録）。①登録・ログインに必要な利用は必須で撤回は登録削除による。②プロフィール保存と集計分析、③他企業への共有は任意で初期状態は未同意、同意なしでも登録・閲覧できる。各項目に詳細（何を・誰に・何のため・保持期間・撤回方法）を展開表示し、アカウント画面でいつでも撤回できる。②撤回時はプロフィールも削除する。
6. **他企業共有の範囲**。メールアドレスと氏名は共有しない（氏名は未収集）。共有対象は③同意者のプロフィール属性と閲覧傾向の集計のみで、共有先企業と目的を明示した範囲に限る。集計・匿名化を原則とし、母数5未満の区分は出さない。今回は同意の受け皿・記録・撤回までで、実際の提供機能は共有先と目的が定まるまで実装・提供しない。法的確認事項（第三者提供同意の具体性、匿名加工の基準、要配慮個人情報、オプトアウト不可の範囲、撤回の効果、未成年）は設計文書に分離して記録する。
7. **管理ダッシュボード実データ接続**。admin-app登録者画面に登録者数・新規登録（30日）・属性別バー（区分・学年・志望/関心業界・業種・年代）・同意数・よく見られている企業（page_view_daily、30日）を表示する。母数5未満の区分は表示せず、メールはマスクのまま。企業ページ表示時に日次集計API（/api/views）へ記録し、IP・メール・端末識別子は保存しない。
8. **プライバシーポリシー追記**（改定日2026-12-18）。取得項目・利用目的・第三者提供（③同意時のみ、メール・氏名除外）・削除方法・保持期間（未完了30日、プロフィールと同意は撤回/削除まで、閲覧日次集計13か月目安）を実態に合わせて明記する。

**やらないこと**: クローキング（クローラ出し分け）。価格・有料境界の変更。共有先未定のままの実際の第三者提供。push・本番有効化・migration本番適用は直列キューの順序に従い、この変更自体では行わない。
## JCE-314 — 2026-12-18: 英語表示で `<T>` の英語が消える不具合（JCE-303の `hidden` とTailwind preflightの衝突）

**番号の注意**: 直列キュー10件目として2026-12-18にmain最大JCE-313を再測し、JCE-314に確定した（実装時はJCE-312を名乗っていたが、過去決算探索高速化が先に採番したため振り直し）。

**症状（本番、運営者の実機スクショ 2026-12-18 12:01）**: 英語表示にすると、ホームの見出し・業界名・カード名が消え、検索のプレースホルダと数字だけが残った。

**原因**: JCE-303（PR #403）で `src/components/i18n/t.tsx` が既定言語以外のspanに `hidden` 属性を付けた。表示を切り替える `localeCss()` の規則 `html[data-lang="en"] [data-l="en"]{display:contents}` は、Tailwind v4 preflight（`@layer base`）の `[hidden]:where(:not([hidden='until-found'])){display:none !important}` に負け、`<T>` を通る英語（921箇所）が常に非表示になっていた。手書きの `data-l="en"` span（245件、`hidden` 無し）は影響を受けていない。

**決めること**:
1. **表示言語の規則を `!important` にし、`@layer base` の中に置く**（`html[data-lang="l"] [data-l="l"]{display:contents !important}`、LOCALESから生成）。CSSカスケードでは、どのレイヤーにも属さない `!important` はレイヤー内の `!important` に負けるため、レイヤー外に `!important` を付けるだけでは直らない。同じ `base` に置けば、両者の `!important` は詳細度で決まり、`html[data-lang] [data-l]`（0,2,1）が `[hidden]:where(…)`（0,1,0）に勝つ。スタイルシートの読み込み順には依存しない。
2. **既定言語（日本語）の規則は `!important` にしない**。日本語のspanには `hidden` が無いので必要なく、付けると他言語を選んだときに日本語を隠す規則に勝ってしまう。
3. **JCE-303の意図は維持する**。`hidden` と `lang` は外さず、クローラーには非表示言語を代替言語の文として読ませる。
4. **`tests/i18n.test.ts` で固定する**。表示言語の規則が `!important` 付きで `@layer base` の中にのみあること、既定言語の規則には `!important` が無いことを確認する。

**同種の確認**: `src` 全体で `hidden` 属性を使う箇所を確認した。`chart-tabs.tsx`・`company-detail.tsx` のタブパネルは、`hidden` をスクリプトで付け外しして隠すためのもので、CSSで表示し直すものではない。`site-header` の LANGUAGE_NOTE はクラスの `hidden` で別物。同じ修正が必要な箇所は無かった。

**やらないこと**: 価格・無料／有料境界・データ・検証ゲートの変更。
## JCE-315 — 2026-12-18: AdSense再申請はせず構築継続、重複削減の次段階（共通文の条件分岐・観察文の拡充・learn本文拡充）

運営者指示（2026-12-18）: AdSense再申請はせず構築を続ける。JCE-309の次段階として、残る全社共通段落をさらに集約し、会社固有の観察文を拡充し、learn残りレッスンの本文を優先順に充実させる。番号は直列キュー11件目として2026-12-18にmain最大JCE-314を再測してJCE-315に確定した。

**決めること**:
1. **共通説明文のさらなる集約**。6つの「詳しく見る」＋事業内容の案内文を各1段落にし、注釈と重なる留保は注釈側に一本化する（給与の対象範囲、利益名の表示、過去期の印字値、「ほかの会社の項目に記載」の定義、訂正書類の扱い）。注釈側は条件分岐で削る: 純利益率分布図の注釈は分布図が出る場合（10社以上）のみ、ツリーマップ注釈は正のセグメント2件以上のみ、サムネイル注釈は写真が出る場合のみ、業界中央値の注釈は中央値がある場合のみ。重なる注釈は1つにまとめる（給与・勤続の中央値、財務の単位・軸、比較の単位・計算式、出典のEDINET一覧と原文）。分布図の説明リード文は観察文と注釈で足りるため置かない。説明の正確さ（留保の内容そのもの）は落とさず、置き場所を1か所にする。
2. **会社固有の観察文の拡充**。印字済み数値のみから機械的に作り、計算値は式を併記し、▲表記、英語同内容、データ不足の部分は文ごと出さない。順位付け・判断語・意図推測は入れない。追加分: 給与・人的資本に中央値の母数と印字済み比率の値、財務推移に最新期の利益額・前期比と売上前期比の向きの期数、比較に純利益率・平均年間給与の範囲と対象期の分かれ方、ネットワークに関係の種類数と相手業界数。セグメント観察文は関数化し（`segmentObservation`）、前期合計との前期比（全セグメントに前期値がある場合のみ）、セグメント利益のマイナス事業数、金額0以下の件数を加え、英語にも構成の文を揃える。一次資料にも観察文を置く（`filingsObservation`: 開示件数・最新の提出日と書類名・訂正書類の件数（書類種別コードで数える）・出典資料の件数）。
3. **learn本文の拡充**。JCE-299で拡充した5レッスンに続き、入口・骨格に当たる12レッスン（what-they-sell、how-big、gross-vs-operating、special-items-gap、the-long-name、left-and-right、assets-not-cash、inside-net-assets、years-that-dont-compare、two-period-reading、segment-changes、investment-and-profit）の本文を各2段落→4段落にする。内容は読み方の一般論のみで、会社事実・実在企業の数字は入れず、既存本文とガイドの範囲で出典（有価証券報告書の様式・注記）に遡れる内容に限る。残り27レッスンは未拡充のまま次回に回す。問題・判定・学習β計測条件は変えない。

**やらないこと**: 価格・無料有料境界・登録ゲート・noindexの変更、薄いページの量産、数値の捏造、会社間の順位付け・判断語、データファイルの変更、AdSense再申請。

## JCE-316 — 2026-12-18: 企業ページ冒頭「業績の推移（連結）」を登録済みの全期で描く

運営者指示（2026-12-18）「業績の推移のところも過去データを使って増やしてください」と、390px プレビューの承認による。番号は直列キュー12件目として2026-12-19にmain最大JCE-315を再測してJCE-316に確定した（実装時はJCE-313を名乗っていたが使用済みのため振り直し）。

**実測（2026-12-18）**: 登録済みの年次財務が10期の会社 2,527社、6〜9期 709社、5期以下 734社。基準変更（会計基準・連結/個別・売上集計範囲）を含む会社 48社、うち5期を超える会社 31社。

**決めること**:
1. **冒頭の年次グラフ（`TrendChart`、`src/components/company/company-snapshot.tsx`）は登録済みの全期（現在最大10期）をそのまま描く**。切替は置かない。右上の期数表示は描いた期数（例「10期」）。売上が空欄の期は従来どおり描かない。
2. **年ラベルは「17/3」形式に短縮する**（2017年3月期→17/3）。10本の棒が 390px に収まるため。5期以下の会社も同じ表記にそろえる。
3. **基準変更は区切って示す**。`basisChangeShortNotes`（`src/lib/financial-history.ts`、`basisChanges` と同じ3条件）で、変更期の棒の左（前年との間）に破線の縦線を引き、グラフ下に短い注記（例「2021年12月期から国際会計基準（IFRS）」、英語版併記）を置く。詳しい注記はページ最下部の長期推移の注釈にあり、ここでは繰り返さない。
4. **「最古期 売上 → 最新期 売上」のテキストはそのまま**。最古期は登録済みの最古の期に変わる。基準変更をまたぐ場合は 3 の注記で分かる。
5. **変えないもの**: 5期固定の計算と表示（`recentFinancials` と他ファイルの5期窓）、四半期グラフ、価格・無料／有料境界、データファイル。グラフに新しい計算値は加えない（描くのは登録済みの印刷値のみ）。

## JCE-317 — 2026-12-18: Worker起動の分散と削減 — 上限はアカウント単位、企業一覧をassets層へ戻す

番号は直列キュー13件目として2026-12-19にmain最大JCE-316を再測してJCE-317に確定した（実装時はJCE-314を名乗っていたが使用済みのため振り直し）。

**背景（実測、2026-12-18）**: 運営者指示「6つのworkerなので上限まで分散させてください」。Cloudflare公式（Workers Limits）では無料枠10万リクエスト/日はアカウント単位で、同一アカウント内のWorkerを増やしても枠は増えない（静的アセットの直接配信は無料・無制限）。実測（workersInvocationsAdaptive、2026-12-11〜17の7日間、適応サンプリングのため概数）: 本編43,370、シャードc1〜c5は28,130〜32,880で既にほぼ均等、診断34,160、合計約23万/7日＝約3.3万/日。過去最大は2026-11-30の118,570/日（本編81,290、run_worker_first全経路時代）で、JCE-169/170の絞り込み後は最大でも2026-12-13の57,710/日。本編がシャードより多い主因は企業一覧 `/companies/`（ゾーン実測2026-12-11〜17で6,921件、本編の単一経路最大）が `/companies/*` に巻き込まれてWorkerを起動していること。

**決めること**:
1. **企業一覧だけ除外する**。`run_worker_first` に `!/companies/` を追加（本体wrangler.jsoncとpartition-static.mjs生成のシャード設定の両方）。一覧は通常の静的ページで、assets層が直接配信する。企業詳細ページはJCE-170の理由（末尾スラッシュ307とRSCへのHTML応答でタップ遷移が壊れる）によりWorker先行のまま。見込み: 本編−約1,000件/日で、6つのWorkerがほぼ均等になる。アカウント合計も同量減る。
2. **シャードへ `_headers` を複製する**。セキュリティヘッダーの正は書き出しの `_headers` だが、partitionは404.htmlだけをシャードへ複製しており、シャードのassets層応答（404等）はヘッダーなしだった。今後の除外拡大の前提として複製し、ファイル数照合も複製2件/シャードに合わせる。
3. **やらないこと**: 複数アカウントによる無料枠の回避（規約に触れるため）。診断サイト（company-type-shindan、`run_worker_first: ["/*", "!/_next/*"]` で約4,900件/日）も同じアカウント枠を消費しているが、旧アドレスとissha短縮アドレスのリダイレクトがWorker依存のため、絞り込みはリダイレクトの移し先（ゾーンのリダイレクトルール等）とセットで別途判断する。価格・無料/有料境界・登録ゲートは不変。

**検証**: tests/cloudflare-config.test.tsを更新（除外パターン、_headers複製）。本番反映後はGraphQLの起動数で本編の減少を実測する。pushは直列キューの順序に従う。

## JCE-318 — 2026-12-19: learn残り27レッスンの本文拡充

JCE-315（AdSense構築継続）の続き。残り27レッスンのbodyに読み方の手順と比較の段落を2段落追加し、142〜220字から358〜436字へ拡充する。既存段落は無変更。一般的な読み方のみで、企業事実・数値・判断語は含まない。業種トラック10レッスンは対象外。番号は直列キュー14件目として2026-12-19にmain最大JCE-317を再測してJCE-318に確定した。価格・無料/有料境界・登録ゲートは不変。

## JCE-319 — 2026-12-19: 上部バーはスクロール量に1:1で比例連動する

運営者指示（2026-12-19 23:56、実機動画付き）:「バーが上に行くのが早すぎる。しっかりと連動して欲しい。」

**背景（実測）**: JCE-281の仕様は24px蓄積でshown/hiddenを反転し、globals.cssの`transition: transform 0.25s ease`でバー総高（ヘッダー＋タブバー）を一気にtranslateYする二値方式だった。JCE-305で両バーの距離・時間は同期したが、指のスクロール量とは無関係に閾値超過の瞬間に全量が時間アニメーションで飛ぶため、スクロールよりバーが速く見えた。

**決めること**:
1. **隠れ量はスクロール量と1:1**。下スクロールdelta分だけ隠れ量を増やし（バー総高で上限）、上スクロールdelta分だけ戻す（0で下限）。閾値なし、方向反転は即時反映、ページ最上部（scrollY<=0）では常時全表示。スクロール中のtransitionは置かない。
2. **両バーは単一の`--bar-offset`を共有して一体に動く**（JCE-305の同期を維持）。ScrollBarsがrAF＋passive listenerでCSS変数へ直接反映し、React stateは更新しない。比較ページの企業名ヘッダー（JCE-308）も`top: header-height - bar-offset`で同じ比例に乗る。
3. **停止時の半隠れだけ穏やかにスナップする**。最後のスクロールから140ms idle後、最寄り（全表示/全非表示）へ340msで寄せる（旧0.25秒全量スライドより遅く、残り量だけが動く）。prefers-reduced-motionではスナップは即時、比例移動そのものはアニメーションではないのでそのまま。
4. **操作を妨げない**。バー内フォーカスで全表示に戻し、フォーカス中は隠れない。ポインタ環境のヘッダーホバー表示も維持。JavaScriptが無い環境では何も隠れない。下部ナビゲーションは常時表示のまま。

**やらないこと**: 学習β計測条件・価格・無料／有料境界の変更。データの削除・上書き。検証ゲートの緩和。

## JCE-320 — 2026-12-20: 企業ロゴの識別表示（ブランド画像不使用方針の例外）

運営者指示（2026-12-19「企業ロゴを使って欲しい」、設計と実測を経て2026-12-20「横長64×44で進めて」）。
番号は2026-12-23にmain最大JCE-319を再確認してJCE-320に確定した。

**背景**: 企業カード左のマークは頭文字（CompanyMark）で、CLAUDE.md「企業の自社サイト・製品・ブランドの写真は使わない」とCompanyMarkのコメント「自社ブランドは表示しない」が根拠だった。本件はその例外を、識別目的のロゴ表示に限って認める。

**決めること**:
1. **表示範囲は企業一覧カードとホーム注目企業のみ**（CompanyMarkを使う箇所）。企業ページ本体・比較・診断には出さない。枠は64×44px横長に統一し、ロゴが無い会社は同じ枠の頭文字フォールバックを維持する（説明文の幅が20px狭くなるのは承認済みプレビュー通り）。
2. **取得は公式サイトのみ**。検索エンジン・Wikipedia・ロゴ配布サイトからは取らない。403/429の社はその時点で停止し迂回しない。取得元URL・取得日・種別・寸法を `src/data/company-logos.json` に保持し、画像はpush経路がUTF-8テキストのみのためbase64シャード `src/data/company-logo-images-<n>.json`（各約1.5MB）に格納する（JCE-167の先例）。静的ビルド前に `scripts/expand-company-logos.mjs` が `public/companies/<id>/logo.webp` へ展開し、企業ページと同じシャードへpartitionが振り分ける（main Workerのファイル数は増えない）。他社ロゴ混入・白版・画質不足の疑いがある社はフォールバックのままにし、カバレッジより誤表示ゼロを優先する。
3. **改変しない**。色変更・切り抜き・歪め・回転・効果付加をせず、アスペクト比を維持して白背景にcontainで収める。リサイズとWebP化のみ行う。推奨・提携・公認の誤認を招く配置・文言にせず、広告・診断の推奨表現と結び付けない。
4. **注釈に集約する**。カード内に説明文は入れず、一覧・業界・ホームの注釈・出典（ページ最下部）に「企業ロゴは各社の公式サイトから識別目的で表示しています。削除のご要請はお問い合わせフォームから」旨を1行置く。
5. **削除要請に即対応する**。会社ID単位で、レジストリのエントリとbase64シャード内の該当エントリの削除だけで頭文字に戻せる構造とし、要請があれば理由を問わず速やかに外す。
6. **有無判定はサーバー側で完結させる**。カードはブラウザでも描画されるため、レジストリをクライアントJSに含めず、summary/homeからbooleanだけを渡す。

**やらないこと**: 企業ページ本体・比較・診断への表示拡大、価格・無料/有料境界・登録ゲートの変更、ロゴの改変、公式サイト以外からの取得。

**JCE-320改（2026-12-23、Sugimoto承認）: 企業ページのヒーローにも出す（案A）**。決定1・やらないことの「企業ページ本体には出さない」を、ヒーローの社名の左横に限って解く（プレビュー preview-390.html の案A）。
1. ロゴ枠は64×44px・白背景・薄い枠・角丸4px・padding 4px・object-fit: contain（改変なし）。右に欧文ロゴ（shortNameEn）と社名h1を縦に並べる。ロゴの無い会社は同じ枠に頭文字（明朝22px、CompanyMarkと同じ取り方）。英語表示でも同じ配置。社名側は縮み・折り返すので長い社名・390pxでも枠を押し出さない。
2. 有無の判定は決定6どおりサーバー側（`buildCompanyDetailData` の `hasLogo`）で、レジストリはクライアントJSに入れない。枠は装飾として aria-hidden・alt=""（名前はh1が持つ）。
3. 説明文・チップ・ボタンは変えず、ヒーローに説明文を足さない。決定4・5の注釈（識別目的と削除の窓口）は、ロゴを表示する会社でだけページ最下部の注釈「概要」に1行置く。
4. 比較・診断には引き続き出さない。価格・無料/有料境界・登録ゲートは不変。

## JCE-321 — 2026-12-19: 全角英数字を含む社名を表示層で半角へ正規化する

**背景（実測）**: 社名に全角英数字を含む会社が185社（ＡＣＳＬ、ＡＳＡＨＩ　ＥＩＴＯホールディングス、ＶＲＡＩＮ　Ｓｏｌｕｔｉｏｎ等）。有報の印字のまま表示すると一文字が漢字幅を取り、一覧カードで文字間隔が異常に広く見える（運営者の実機スクショ2026-12-19）。

**決めること**:
1. 登録データの `name`・`officialName` は有報印字のまま保持し、書き換えない。表示層で `displayCompanyName`（`src/lib/company-name.ts`）を通す。
2. 写像は全角ASCII（U+FF01〜U+FF5E）→半角と全角スペース（U+3000）→半角スペース、連続スペースの圧縮と前後トリムだけ。NFKCは使わない（半角カナ・丸数字・互換漢字まで変わるため）。漢字・かなは不変。
3. 適用は日本語表示側のみ: 企業カード、注目企業カード、企業ページ見出し（company-detail のh1、company-report のh1、company-view の「〇〇の事業」）、比較ツール、検索結果の企業名。サーバー部品では `CompanyName`（`label.tsx`）を使い、英語辞書は有報表記のまま引き、英語がない社名の英語側も有報表記のまま出す。
4. 変えないもの: CompanyMark の頭文字（ロゴ作業と競合するため）、検索のマッチング・ソートキー、URL・id・データ属性、英語表示側、metadata・共有テキスト・admin。価格・無料/有料境界・登録ゲートは不変。

番号は2026-12-23にmain最大JCE-320を再確認してJCE-321に確定した（採番時のmain最大はJCE-318で、JCE-319（バー）・JCE-320（ロゴ）の先行を見込んで仮置きしていた）。JCE-319改（上部バーのしきい値隠し、2026-12-22）はJCE-319の改訂で新しい番号を取らないため、本件の採番に影響しない。両者は実装ファイル（本件は社名表示、JCE-319改はscroll-bars・globals.css）が重ならない独立の変更で、同じブランチに束ねて出す。

## JCE-319改 — 2026-12-22: 上部バーはバーの下までスクロールしたら上に移動する（比例連動を廃止）

運営者指示（2026-12-22 14:36、実機動画付き）:「バーの動きが連動してしまっているのでバーの下までスクロールしたら上に移動する方式に変えてください。」JCE-319の1:1比例連動は廃止する。

**決めること**:
1. **しきい値はバー総高（ヘッダー＋タブバー）**。scrollYがバー総高以下では常時全表示し、スクロール途中での部分連動はしない。バー下端を越えた（scrollY > バー総高）下スクロールで、バー全体が250msで上にスライドして隠れる。
2. **上スクロールで再表示**。上方向の累積8pxで250msスライドして戻る（境界での微振動によるちらつき防止）。しきい値以下に戻れば無条件で全表示。
3. **両バーは単一の`--bar-offset`を共有して一体に動く**（JCE-305維持）。比較ページの企業名ヘッダー（JCE-308）も同じoffsetに乗る。半隠れスナップは不要となり廃止。prefers-reduced-motionではスライドは即時。
4. **操作を妨げない**。バー内フォーカスで全表示に戻し、フォーカス中は隠れない。ポインタ環境のヘッダーホバー表示も維持。JavaScriptが無い環境では何も隠れない。下部ナビゲーションは常時表示のまま。

**やらないこと**: 学習β計測条件・価格・無料／有料境界の変更。データの削除・上書き。検証ゲートの緩和。直列キューへの割り込み（次回pushに束ねる）。

JCE-319の改訂のため新しい番号は取らない。次回pushとしてJCE-321（社名の半角正規化）と同じブランチに束ねる。

## JCE-322 — 2026-12-19: 財務を14期まで遡及し、キャッシュ・フロー等8項目を登録する（段階1、表示なし）

JCE-280（10期遡及）の続き。番号は2026-12-23にmain最大JCE-321を再確認してJCE-322に確定した（採番時はmain最大JCE-318で、JCE-319〜321の先行を見込んで仮置きしていた）。

**背景（実測、2026-12-19〜20）**: 全3,970社の最古有報まで鎖状に取得・抽出し、JCE-280と同じ規則（重なる期は登録値を正、売上・利益・純利益・総資産・純資産に実差があれば会社ごと保留、連結/個別の変化・中間欠落・変則決算・訂正未取得も保留）でゲートした。pass 2,322社・追加可能8,759期。保留は実差525、basis変化198、書類未確保116、訂正未取得60ほか、最古有報なしの対象外587。

**決めること**:
1. **financials に任意項目8つを足す**（`src/lib/content/schemas.ts`・`src/types/company.ts`）。営業・投資・財務キャッシュ・フロー、現金及び現金同等物の期末残高（円・整数）、1株当たり当期純利益・1株当たり純資産・1株当たり配当額（円、印字の小数）、配当性向（%、印字の小数。XBRLの比率値0.408を小数点の移動だけで40.8にする。乗算はしない）。主要な経営指標等の推移の印字値で、その期の sourceIds が出典。配当額・配当性向は5期表のとおり提出会社の値。値の無い項目はキーごと省く（nullは書かない）。今回は登録のみで表示はしない。
2. **追加8項目は隣り合う有報どうしの重複期で一致を確かめた会社だけ入れる**。1期でも不一致・単一書類のみの項目はその会社の全追加期で入れない（株式併合・分割で1株当たり値が組み替わる会社は1株当たり項目だけ欠け、キャッシュ・フローは入る）。既存の登録期には追加しない。
3. **追加は既存期より古い期の先頭追加だけ**。既存期・既存出典は1バイトも変えない。追加期の出典は過去有報を `edinet-yuho-<対象期末の年>`（重複時は `-<書類ID小文字>`）で sources の末尾に足し、docId・PDFのURL・提出日・対象期末・取得日を持つ。同じ書類が既にあればその出典を引く。会計基準・ラベルは期ごとの印字どおり、基準が変わる境目の期にはJCE-280と同じ注記、提出会社単体の会社は登録期と同じ revenueBasis/netIncomeBasis を付ける。改訂記録と updatedAt は付けない（JCE-280と同じ）。
4. **IFRS移行年の有報で二つの表から項目を取り混ぜた期がある会社は保留する**。移行年の有報は同じ年を日本基準とIFRSの両方で印字し、ゲートは項目ごとに候補を選ぶため、売上収益（IFRS）と経常利益・純資産額（日本基準）を同じ期に並べた記録ができていた。印字要素の基準が全項目で一致しない、またはラベルが記録の基準と合わない期を持つ12社（電通グループ、エーザイ、日立建機、飯田グループHD、LINEヤフー、三井海洋開発、ニコン、日本精工、ソフトバンクグループ、トーセイ、テイ・エス テック、ゼロ）は1期も追加しない。
5. **価格・無料/有料境界・表示は不変**。

**検証**: 適用前後で既存期の完全一致・出典の先頭一致・他キーの不変・追加期がゲート記録と一致することを全変更ファイルで機械検証（`hidden_files/full-history-stage1/verify-additive.mjs`）。

**やらないこと**: 保留会社の部分追加、既存値の上書き、追加項目の計算・補完、追加項目の表示。


**追記（2026-12-20、既存期のキャッシュ・フロー補完）**: 段階1は決定2のとおり既存の登録期にCF等を入れなかった（意図的な保留。`verify-additive.mjs` も既存期の完全一致を条件にしていた）。その結果、CFの推移は追加した古い期にしか無かった。これを同じ厳格さで補う（`hidden_files/full-history-stage1/apply-cf-backfill.mjs`、再実行しても何も足さない）。条件は次のとおり。(a) ゲートpassかつ段階1で適用した会社だけ（混在基準の保留12社は除く）。(b) 値は、その期がすでに sourceIds で引いている有報そのものに印字されたもので、同じ有報の同じ期の売上・利益・純利益・総資産・純資産が登録値と一致（一致または百万円丸め差）、連結/提出会社と会計基準も一致していること。出典は既存の引用のままで、sourceIds は変えない。(c) その会社でゲートが項目を検証済み（隣り合う有報の重複期で全一致）であり、同じ期を印字する他の抽出済み有報に違う値が無いこと。IFRS・米国基準の期に日本基準の要素しか無いCF（移行年の別表）と、一つの期に二つの要素が違う値を印字するものは保留。1株当たり配当額は提出会社の表の単一要素なので、基準の照合をしない（追加期と同じ扱い）。(d) キーが無い場合にだけ足し、既存値は上書きしない。「－」印字は書かない（決定1）。EPS・BPS・配当性向は書かない。
結果は2,278社・2,738期・13,104値（営業CF 2,687・投資CF 2,692・財務CF 2,684・現金同等物期末残高 2,700・配当 2,341）。うち10,959値は同じ期を印字する別の有報とも一致、2,145値は引用する有報にだけ印字されている。保留は60値（二要素の不一致44、基準の不一致16）、「－」印字は391。補完されたのは主に各社の最古の登録期で、それより新しい登録期は引用する有報を抽出していないため欠けたまま（ネットワーク取得はしていない）。`verify-cf-backfill.mjs` で全3,970ファイルを機械検証し、期の増減、既存キー・値・順序の変更、CF5項目以外のキー、引用有報の印字値との不一致は、いずれも0件だった。

**追記（2026-12-20、EPS・BPS・配当性向の混入と除去）**: 段階1の適用（f6080a0af）で、2,174社・8,100期の financials に `eps`（6,415値）・`bps`（6,412値）・`payoutRatio`（6,507値）が入っていた。決定1は8項目を足すとしていたが、スキーマ（391e96bd5）は不変条件4により1株当たり純利益・1株当たり純資産・配当性向を会社データに入れず、5項目（CF4項目と1株当たり配当額）だけを任意項目にしている。原因は `hidden_files/full-history-stage1/apply-stage1.mjs` の対応表がこの3項目もそのまま書き込んでいたことで、strictな `companySchema` に通らない状態だった（本番未反映、このブランチのみ）。決定1の対象はスキーマどおり5項目と読み替える。`strip-per-share.mjs`（再実行しても何も消さない）で3キーを除去し、`apply-stage1.mjs` は今後この3項目を書かないよう直した（抽出データ側の値は残す）。`verify-additive.mjs` も3項目の不在を条件にした。既存期CF補完（`apply-cf-backfill.mjs`）はもとから3項目を書いていない。`verify-strip-per-share.mjs` で全3,970ファイルを HEAD と照合し、3キーを除いた内容がバイト単位で一致すること（他のキー・値・期数・順序が不変）と3キーが残っていないことを確かめ、違反0件。`companySchema` を全3,970社にかけ違反0件（data-integrity テスト全体はメモリ不足のため回していない）。

**追記（2026-12-20、引用有報の抽出によるCF補完）**: 既存期CF補完の続きとして、各期が引用する有報のうち未抽出だったものをローカルキャッシュ（type=5）から抽出し（`extract-cited.mjs`、引用docId 4,490件中キャッシュ有2,360件・無2,130件）、同じ条件（ゲートpassかつ段階1適用会社、引用有報の印字値、主要5項目と連結/提出会社・会計基準の一致、他有報との不一致は保留、キー不在時のみ追加、「－」は書かない、EPS・BPS・配当性向は書かない）で補完した（`apply-cf-backfill2.mjs`、再実行しても何も足さない）。訂正有報が後にある引用書類は使わない。結果は1,845社・8,023期・38,237値（営業CF 7,876・投資CF 7,892・財務CF 7,876・現金同等物期末残高 7,914・配当 6,679）。うち35,179値は別の有報とも一致、3,058値は引用有報にだけ印字。保留101値（二要素の不一致54、基準の不一致22、他有報との不一致25）、「－」印字1,421。営業CFカバレッジは全社26.1%→44.6%（11,167→19,043/42,706期）、段階1対象2,310社では60.3%（19,043/31,579期）。残る欠測の主因は引用有報がキャッシュに無いこと（空き枠52,490）と訂正後の書類を使わないこと（7,435）で、直近約5期はキャッシュ未保有のため欠けたまま（ネットワーク取得はしていない）。`verify-cf-backfill2.mjs` で全3,970ファイルを機械検証し、追加のみであることと引用有報の印字値との一致を確認、違反0件。再実行（`--dry-run`）では追加0値・既存と同値51,341で冪等。`companySchema` を全3,970社に4分割でかけ違反0件、`tsc --noEmit` も通過（data-integrity テスト全体はメモリ不足のため回していない）。

**追記（2026-12-20、訂正後書類によるCF補完）**: 引用有報の抽出によるCF補完で「訂正有報が後にある引用書類は使わない」として残した7,435枠（360社・1,487期×5項目）を、その引用有報の訂正後書類（130、同じ親書類に対する取下げでない最新のもの）で補う。訂正後書類はキャッシュ済みの書類一覧から全件docIdを特定でき（特定不能0）、type=5のzipがキャッシュにあるのは210件（4,355枠・871期・206社＋1社の一部）、無いのは154件（3,080枠・616期）で、無い分は取得していない（`extract-corrected.mjs`、抽出は既存の抽出器で210件すべて成功、`extracted-corrected/` に保存し既存の抽出結果は上書きしない）。条件は引用有報の補完と同一で、訂正後書類そのものに当てる。(a) ゲートpassかつ段階1適用会社。(b) 値は訂正後書類の印字値で、同じ書類の同じ期の売上・利益・純利益・総資産・純資産が登録値と一致（一致または百万円丸め差）、連結/提出会社と会計基準も一致。訂正で登録値と食い違う期は保留とし、登録値側の訂正要否として件数だけ記録する（登録値は書き換えない）。(c) ゲートが項目を検証済みで、訂正前の引用有報を含む他の抽出済み書類が同じ期に違う値を印字していないこと。(d) キーが無い場合にだけ足し、既存値は上書きしない。「－」は書かない。EPS・BPS・配当性向は書かない。出典は既存の引用のままで sourceIds は変えない（`apply-cf-backfill3.mjs`、再実行しても何も足さない）。
結果は206社・863期・4,090値（営業CF 846・投資CF 844・財務CF 847・現金同等物期末残高 843・配当 710）。4,090値すべてが訂正前の引用有報の印字値とも一致した。保留は8社・39件（二要素の不一致23、他有報との不一致7、基準の不一致3、訂正後書類の主要項目が登録値と食い違う期6＝2社・30枠：コンヴァノの売上1期、ヤスハラケミカルの総資産5期）、「－」印字133、ゲート未検証の項目69。営業CFカバレッジは全社44.6%→46.6%（19,043→19,889/42,706期）、段階1対象2,310社では60.3%→63.0%（19,889/31,579期）。訂正由来の残りは訂正後書類がキャッシュに無い3,080枠（ネットワーク取得はしていない）。`verify-cf-backfill3.mjs` で全3,970ファイルを HEAD と照合し、期の増減、既存キー・値・順序の変更、CF5項目以外のキー、null の追加、訂正後書類（親書類が引用docIdであるもの）の印字値との不一致、EPS・BPS・配当性向の存在は、いずれも0件（1値だけ誤値を植えた逆検査では検出）。再実行（`--dry-run`）では追加0値で冪等。`companySchema` を全3,970社に4分割でかけ違反0件、`tsc --noEmit` も通過（data-integrity テスト全体はメモリ不足のため回していない）。

**追記（2026-12-20、長期推移への表示接続）**: 決定1・5の「表示はしない」を、登録済みのCF4項目と1株当たり配当額に限って解く（表示は本番反映前にSugimotoのプレビュー承認を要する）。表示先は長期推移（`src/components/company/long-history-section.tsx`）とCSV（`financialCsv`）だけで、5期の表示・計算・ゲートは変えない。長期推移はもとから `RegistrationGate` の内側にあり、CF列もその同じ条件で出る（価格・無料/有料境界は不変）。
1. **列**: 営業・投資・財務キャッシュ・フロー、現金及び現金同等物の期末残高を、その会社で1期でも値がある項目だけ列として足す（デスクトップ表は百万円、スマホの年ごとブロックは億円丸めで負は▲）。1株当たり配当額は円で提出会社の値のため「1株当たり配当額（円・提出会社）」として別列にし、印字の小数（例 56.67）を丸めない。キーの無い期は既存の空欄表記「—」、0は0と出す。
2. **計算値を作らない**: フリーCF・配当性向・利回りなどの派生は出さない。グラフは足さない（共通の棒グラフは負を「−」で書き、開示の▲と揃わないため）。
3. **注釈**: 最下部の長期推移の既存の一文に、CF・期末残高・配当も同じ表の印字値であることと、その空欄には照合できず登録していない期も含むことを、CFか配当を持つ会社でだけ一文足す（日英）。新しい段落は作らない。
4. **CSV**: 既存列の位置を変えないよう末尾に5列を足す（円、キーが無い期は空欄）。
5. **14期**: 長期推移の表・スマホのブロック・CSV・注釈は登録期数のまま出しており（10期の固定値・切り捨てなし）、唯一の10期前提は棒グラフの横幅（560で14本だと値ラベルが重なる）だったため、1本54以上を保つよう viewBox を広げる（`financial-bars.tsx`、10期以下は従来と同じ）。
テストは `tests/long-history-cash-flow.test.ts`（CFあり・なし・部分欠測と0・14期・英語）。

## JCE-323 — 2026-12-19: learn業種トラック10レッスンの本文拡充

JCE-318（本編44レッスンの本文拡充）の続き。対象外としていた業種トラック10レッスン（小売・IT・ソフトウェアの各5レッスン）のbodyに、読みの手順を具体化する段落と取り違え・確認点の段落を2段落ずつ追加し、2段落から4段落にする。既存段落・slots・minutes・title・introは無変更。トラック本文の不変条件（セクターの事実を述べず、どこを見るか・どう比べるかを一般論で教える）を守り、企業事実・数値・判断語・指標名は含まない。小売とITの同型レッスンは、小売は販売の形・業態や地域の区分・中間期の期間、ITは対価の形・行の名前と会計基準・様式の違いという読む場所の違いで書き分け、セクター名の置換だけの同一文を置かない。tests/micro-lessons.test.tsに全10レッスンのbodyが4段落以上であることのassertを追加した。番号は2026-12-23にmain最大JCE-322を再確認してJCE-323に確定した（採番時はバー（JCE-319）・ロゴ・社名（JCE-321仮）・段階1（JCE-322仮）の先行を見込んで仮置きしていた）。価格・無料/有料境界・登録ゲートは不変。

## JCE-324 — 2026-12-19: gBizINFO 全社展開のダウンロード経路と e-Stat 業界統計の土台

番号は2026-12-23にmain最大JCE-323を再確認してJCE-324に確定した（採番時はバー319・ロゴ320・社名321・段階1 322・learn323の先行を見込んで仮置きしていた）。詳細は `docs/external-data-phase1.md` 残作業2・3。

**背景**: Phase1（JCE-311）の実測で API 逐次は1回平均約3.7秒、全社3,704社×6系統で約23時間かかり不可。gBizINFO のデータダウンロードは情報種別ごとに全法人分のファイルを配る。

**決めること**:
1. **全社取得はダウンロード経路で行う**（`scripts/pipeline/external/gbizinfo-download.mjs`）。ファイルを1行ずつ流し、法人番号が対象集合（企業 JSON の `corporateNumber`）にある行だけを `ExternalDataRecord` にする。全件をメモリに載せない。合成10万行で約1.1秒・最大 RSS 約160 MB。
2. **分類と空欄**: 職場情報は企業公表、ほかは公式確認済み。空欄・数値でない金額はレコードを作らない（記録なし≠実績なし、0 にしない）。取得日は `--download` ならその日、手元ファイルなら `--retrieved-at` の明示を必須にする（推測しない）。
3. **未確認のものは推測で埋めない**: フォーム項目名は公開ページの HTML から読んだが応答は未観測、CSV 列名は想定。想定列が無いファイルは変換を拒否する。e-Stat は実測済みの statsDataId（0003395211・0003030997）だけを持ち、他は統計名のみ・id null・要確認。
4. **トークン**: `GBIZINFO_API_TOKEN` から読み、フォーム本文にだけ入れる。コード・ログ・出力・コミットに書かない。403/429 は即停止。実ダウンロード・実 API 呼び出しは監視役の接続経由でのみ行う。
5. **変えないもの**: 表示（外部データの表示は追加しない。`licenseClass: unconfirmed` 非表示の規則も維持）、価格・無料／有料境界・登録ゲート、既存データファイル。

**検証**: `tests/external-bulk.test.ts`（CSV パーサの引用符・改行・空欄・チャンク境界、法人番号フィルタ、変換の出典・分類・空欄スキップ、想定外の列の拒否、403/429 停止、トークン欠落、HTML 応答の拒否、e-Stat 変換とクレジット）。合成データのみで実 API は呼ばない。

## JCE-325 — 2026-12-19: 企業レポート段階3 — 有報の課題・リスク原文引用の抽出と照合（パイロット50社、表示なし）

番号は2026-12-23にJCE-324（PR #426）のmainマージ後、main最大JCE-324を再確認してJCE-325に確定した（採番時はJCE-319〜324（仮）の先行を見込んで仮置きしていた）。設計は `report_stage3_qualitative_design_2026-12-12.md`（運営者側資料）。今回は抽出・照合・スキーマと実測までで、**表示は追加しない**。会社JSON・`src/data` は不変。

**決めること**:
1. **対象は2要素**: 経営方針、経営環境及び対処すべき課題等（`jpcrp_cor:BusinessPolicyBusinessEnvironmentIssuesToAddressEtcTextBlock`）と事業等のリスク（`jpcrp_cor:BusinessRisksTextBlock`）。`scripts/pipeline/filing-texts/extract-filing-texts.mjs`。
2. **構造は type=1（本文インラインXBRL）から取る**。type=5 のテキストブロックは改行も表の区切りも失った平文のため。段落はブロック要素の境界、表は tr→行・td/th→セル。原文の文字のまま（`<br>` は改行、見出し `<h3>` も原文の段落として残すだけで、見出しの機械同定・要約・言い換えはしない）。入れ子の ix:nonNumeric は数えて対応する閉じタグまで取る。`continuedAt`（ix:continuation への分割）は継ぎ方を推測せず未対応として落とす。
3. **照合条件**: type=1 から取った段落・表を読む順に連結したものと、type=5 の同要素の平文が、次の正規化の後に完全一致すること。吸収するのは (a) 空白類（ASCII空白・改行・タブ・U+00A0・U+3000・U+FEFF・U+200B）の全除去、(b) 実体参照のデコード、(c) type=1 側のみ、改行を含まない「<…>」の除去 — type=5 の変換が本文の文字としての「<事業名>」等をタグとみなして消すため（実測2件）。全角半角統一・NFKC はしない（取り違えを見逃すため）。不一致の要素は載せない＝表示しない。不一致時は正規化後の最初の差分位置を返す。
4. **スキーマ**は設計書の `filing-texts.json` 形（fiscalYear/periodEnd/docId/sourceId/retrievedAt/issues/risks、blocks は paragraph | table）を zod strict で同ファイルに置く。U+FFFD・空段落・空の表・ブロック0件・要素名の取り違え・未知のキーを拒否。照合を通った要素だけを載せるため issues・risks はそれぞれ任意、両方無い会社は拒否。`src/lib/content/schemas.ts` には入れない — 本番データがまだ無く、アプリが読むものが無いため。表示承認で `src/data/filing-texts.json` を作る段で移す（sourceId が会社 sources に解決する整合性テストもその段）。
5. **キャッシュのみ**。zip は展開せず `unzip -p` で読み、キャッシュに書かない。zip でない応答が残っているものは `zip-unreadable`。

**実測（2026-12-19、ネットワーク取得なし）**: 会社JSON 3,970社（jce-stage1-apply）のうち、最新期財務の出典に EDINET docId があるのは3,962社（99.8%）、いずれかの出典に docId がある会社は3,970社。キャッシュで type=1 と type=5 が揃う docId は238件で、最新期出典と一致するのは57社。業種×売上規模3区分で層化して50社。抽出成功率は両要素とも50/50、照合一致は初回で課題47/50・リスク50/50、不一致3件の原因は type=5 による「<…>」の削除2件と当方のCSV二重引用符（""）未復元1件で、(c) の吸収と解析修正の後は両要素とも50/50。キャッシュ全238件でも読める237件で両要素一致（セルの無い余白行 `<tr></tr>` が空行としてスキーマに拒否された14要素は、抽出時に余白行を捨てる修正で解消。文字は失われない）。空白を除く文字数の中央値は課題2,907字（498〜9,841）、リスク5,159字（1,092〜13,765）。

**照合で確かめられないこと（表示判断の前に要確認）**: 段落の切れ目と表の行・セルの切れ目（type=5 に境界が無い。連結順序は検証される）、表の rowspan/colspan（保持していない。行ごとのセル数がばらつく表がある）、画像内の文字（課題で16社・リスクで8社が画像を含み、どちらの形式にも文字が無い）。価格・無料／有料境界・登録ゲートは不変。

**全キャッシュ展開（2026-12-21、ネットワーク取得なし、表示・登録なし）**: `scripts/pipeline/filing-texts/expand-filing-texts.mjs` で type=1 キャッシュ261件すべてを処理した。会社への紐付けは会社JSON sources の docId（152件）を優先し、残りは zip 内ファイル名の EDINETコード→会社JSON edinetCode（99件）で、合計251件・176社（有報 asr 234、半期 ssr 11、臨時 esr 4、公開買付 tor 2）。提出日・期末・種別は zip 内ファイル名から取り、出典で紐付く152件では sources.publishedAt と全件一致した。紐付かない10件は、EDINETコードが会社JSONに無い9件（うち有報8件は両要素とも抽出・照合一致、臨時1件は要素なし）と zip として読めない1件。会社別JSON（原文 blocks・docId・提出日・照合結果・理由）と集計は運営者側 `report-stage3-full-2026-12-20/`（companies/ 176ファイル、summary.json）に保存し、リポジトリには入れない。照合できない要素も status と理由付きで保存するが、表示可否の判断は別段で、表示に使うのは照合一致した要素だけという上記条件は変えない。

**全キャッシュ実測**: 有報234件では両要素とも抽出234/234（100%）。type=5 がキャッシュにある229件は両要素とも照合229/229一致、不一致0件。残り有報5件は type=5 zip が無く照合不能（理由を記録）。半期11件は課題要素が無く（not-found-in-html）、リスクは11/11抽出できたが type=5 が無く照合不能。臨時4件・公開買付2件は両要素とも無い。全体（251件）では課題234/251・リスク245/251抽出。空白を除く文字数は課題 中央値2,866字（498〜12,725）、リスク 中央値4,522字（83〜18,874。最小は半期分を含む）。残課題の発生は、課題で rowspan 9要素30件・colspan 16要素59件・画像46要素161件・セル数ばらつき表18要素28表、リスクで rowspan 18要素104件・colspan 19要素214件・画像17要素29件・入れ子テキストブロック31要素31件・セル数ばらつき表27要素83表。span は保持していないため、span のある表は行ごとのセル数がばらつく形で保存される。

**機械検証**: 保存した段落・セル25,018単位（課題10,351・リスク14,667）すべてが、原文HTMLからタグ除去＋実体参照デコード＋空白類全除去した平文の部分文字列であることを、保存済みJSONを読み直す独立検証（`--verify`）で確認した（失敗0件）。全角半角統一・NFKC はしていない。対象テスト `tests/filing-texts.test.ts` 28件通過。

**全社取得の見込み**: 抽出は実測175ms/件、検証・集計込みのパイプライン全体で約361ms/件（261件で94秒）。3,970社×最新有報1件なら計算は抽出のみ約12分、全体で約24分（単一プロセス）。type=1 zip は平均約0.70MB/件で総量約2.8GB。取得時間は未実測（ネットワーク取得なしのため）で、EDINET礼儀間隔（既定150ms/件）の下限だけで約10分。価格・無料／有料境界・登録ゲートは不変。

## JCE-326 — 2026-12-19: 株主・グループ会社データの抽出器（読み取り専用・別ファイル設計・サンプル実測）

番号は2026-12-23にJCE-325（PR #427）のmainマージ後、main最大JCE-325を再確認してJCE-326に確定した（採番時はJCE-319〜325（仮）の先行を見込んで仮置きしていた）。

**決めること**:
1. **抽出器を置く（書き込まない）**。`scripts/pipeline/shareholders/extract-shareholders.mjs` が1件の有報から【大株主の状況】【所有者別状況】【関係会社の状況】を読み、`schema.mjs` の `shareholdersFileSchema`（zod strict）の形の提案を返す。会社JSON・`src/data` には何も書かない。保存先は会社エントリとは別の `shareholders/<company-id>.json` を設計として示すのみで、作るかどうかは別判断。表示は追加しない。
2. **要素は実測で決める**（キャッシュのtype=5 CSV 300件、2016〜2026期末に分散）。大株主 `NameMajorShareholders`・`NumberOfSharesHeld`・`ShareholdingRatio`（300/300、コンテキスト `CurrentYearInstant_No{n}MajorShareholdersMember`、ごく一部は `RecordDateInstant`）。所有者別 `NumberOfShareholders*`・`NumberOfSharesHeldNumberOfUnits*`・`PercentageOfShareholdings*`（223/300。2019年以降の期は全件、2018年以前は0件でテキストブロックのみ→欠測）。`PercentageOfShareholdingsTotal` は存在しないため計の割合は欠測。関係会社は `OverviewOfAffiliatedEntitiesTextBlock`（292/300）のみで、CSV変換はHTMLを除去してセルが連結するため、インラインXBRL（type=1）の表からだけ読む。
3. **印字値のみ**。割合はXBRLの値の小数点を2桁動かした表記（0.1956→19.56）と元の値を併記し、割り算はしない。印字が「－」なら null。`Prior1YearInstant` など当期以外のコンテキストで付番された表は採らない。関係会社の議決権割合・資本金・所在地・事業内容はセルの印字のまま（「100.0〔20.0〕」「被所有割合52.9（34.4）」も変形しない）。資本金の単位は見出し（「資本金(百万円)」、単位行「百万円」「千タイバーツ」）を `capitalHeader` に残す。
4. **列が特定できない行は捨てて数える**。5つの見出し（名称・住所/所在地・資本金/出資金・事業の内容・議決権）が揃う表だけを読み、列数が見出しと違う行・名称が空・議決権割合が空・結合列の値が食い違う行は理由別に数えて捨てる。親会社/子会社/関連会社/その他の関係会社の区分は、表の区分行・名称セル冒頭・表直前の見出しに印字がある場合だけ付け、未知の区分（「持分法適用会社」等）の下は null。
5. **大株主の住所は保持しない**。既存方針に個人住所の扱いが無いため、氏名/名称・所有株式数・所有割合のみとする（`AddressMajorShareholders` は300/300に存在するが読まない）。

**実測（2026-12-19、`pilot.mjs`、集計は hidden_files/shareholder-pilot-2026-12-20/pilot-report.json）**: サンプルA＝CSVとインラインXBRLが両方ある最新有報50社（17業種×売上高三分位）、サンプルB＝CSVのみ200社（21業種）、全プール2,386社。大株主・所有者別はA・Bとも100%、全プール各2,385/2,386（大株主の欠け1社は当期でなく前期コンテキストで付番、所有者別の欠け1社は数値タグが無くテキストブロックのみ）。大株主の割合とテキストブロック印字の照合はA 98.8%・B 99.6%で、不一致2社はいずれもCSVのテキストブロックが途中までしか入っていないもの。関係会社はAで表あり48社すべて取得（残り2社は「該当事項はありません」）、データ行562行で破棄0。type=1がキャッシュにある会社は60社のみで、関係会社の全社展開にはtype=1の取得が前提。

**やらないこと**: 会社JSONへの格納、表示、所有割合の計算、推測による列の補完、ネットワーク取得。価格・無料／有料境界・登録ゲートは不変。

**全プール実測（2026-12-20、`full-run.mjs`、データセットと集計は hidden_files/shareholder-full-2026-12-20/ — companies/<company-id>.json 2,386件・summary.json・verify-report.json。リポジトリには入れない）**: 対象は type=5 CSV がキャッシュにある各社の最新有報 2,386社（期末 2022年23・2023年403・2024年1,357・2025年320・2026年283）。キャッシュのみ・1社ずつ処理・約3分。
- **出典**: 全件に docId・期末・提出日。提出日は CSV ファイル名の日付を採る（`FilingDateCoverPage` は訂正有報で原本の提出日のままのため使わない）。訂正有報228件には訂正対象 `amendsDocId` を付け、訂正対象欄に書類管理番号でなく EDINET コードを付けている1件は null（照会して埋めない）。会社エントリの `publishedAt` との一致 2,382件、1〜7日ずれ4件（cox・gunze・international-conglomerate-of-distribution-for-automobile-holdings・terra-drone。ファイル名の日付をそのまま残す）。スキーマに `source.filedAt`・`source.amendsDocId`（いずれも任意）を足した。
- **取得率**: 全2,386件がスキーマを通過して保存。大株主 2,385（99.96%、計の行も同数）、割合とテキストブロック印字の照合 23,902/23,916行（99.94%）。所有者別 2,385（99.96%、株式種類別の表2,408、複数種類21社）。項目別: 株主数87.2%・単元数87.2%・割合74.7%で、空欄はほぼ「政府及び地方公共団体」の「－」（約2,220行）と計の行の割合（タグが無い、2,406行）。関係会社 54社（プールの2.3%）＝同じ有報の type=1 がある57社のうち表あり54社すべてで、残り3社は「該当事項はありません」。type=1 が古い有報にしかない4社は年度が違うため採らない。CSV テキストブロック上で関係会社が「該当事項なし」と読める会社は19社（集計のみ）。
- **破棄・失敗**: 大株主の破棄行0、関係会社の破棄行0（データ行611）。取れなかったもの: 大株主1社（前期コンテキストでのみ付番）、所有者別1社（テキストブロックのみ）、関係会社2,329社（同じ有報の type=1 がキャッシュに無い）。
- **大株主上位の割合（印字値の数え上げ。登録値ではない）**: 第1位の所有割合 中央値18.34%（p10 9.12・p90 45.1・最大89.46）、10位までの計 中央値54.4%（最小7.73・最大100）。
- **機械検証**: 全件が zod スキーマを再通過。割合（大株主・計・所有者別）は全件 0〜100 の数値表記。抽出器を使わない独立の読み取り（Python zipfile）で無作為20社（seed 20261220）を CSV 原文と突合し、大株主200行の氏名・名称／株式数／割合が全件原文と完全一致、氏名はテキストブロック印字にも200/200、所有者別406値も全件一致。関係会社のある無作為5社の会社名52件はインラインXBRL原文に全件あり。大株主の住所キーは0件。テスト28件（既存27＋訂正対象1）通過。

**残課題**: 関係会社の全社展開には各社最新有報の type=1 取得が前提（現在57社のみ）。計の行の所有者別割合はタクソノミに要素が無く欠測のまま。表示・登録・保存先の判断は Sugimoto。

**登録準備（2026-12-21）**: 全プール抽出データセット（2,386社、hidden_files/shareholder-full-2026-12-20/）を登録データ形式へ変換し、`src/data/shareholders-0.json`〜`shareholders-5.json` の6シャードに登録した（変換は `scripts/pipeline/shareholders/register-shareholders.mjs`、再実行で同一シャードになることを確認）。表示は追加していない（視覚変更はプレビュー承認後）。価格・無料／有料境界・登録ゲートは不変。

- **登録社数と公開判定**: 2,358社。公開判定は `src/lib/release.ts` の `isReleased`（published、または JCE-057/JCE-212 リスト上の needs-attention、または JCE-211 リスト上の figures-only）を変換スクリプトがコミット済みリストから適用し、未公開28社（needs-attention 23・figures-only 5）は登録せず名前を報告する。会社エントリの無い対象外社はエラーで止める。テストでも全登録IDが `isReleased` を満たすことを機械確認する。
- **項目別カバレッジ（登録2,358社中）**: 大株主 2,357（計の行も同数。欠けは yondoshi-holdings の1社＝前期コンテキストでのみ付番）、所有者別 2,357（欠けは lion-office-products の1社＝テキストブロックのみ）、関係会社 48社・566行（同じ有報の type=1 があった54社のうち未公開6社を除く）。大株主の行は計23,636行。出典は全社に docId・期末・提出日・出典クラス `edinet-filing`（検証済み有報データのクラス。企業公表／公式サイト記載とは混ぜない）を保持し、訂正有報217社には `amendsDocId` を残す。大株主の住所は保持しない判断を維持（スキーマの strict object が住所キーを拒否し、変換時にも明示確認する）。関係会社の所在地は表の印字どおり保持する。印字値のみで推測・補完はしない。
- **容量と分割**: 合計10,354,787バイト（約10.4MB）。1ファイルでは GitHub コネクタの push 上限（413）を超えるため、business-detail（JCE-304）と同じ分割パターンで約1.9MB以下の6シャード（442・436・434・439・414・193社、各1,896,971〜1,899,062バイト、最終シャードのみ865,060バイト）に分けた。会社ID順に詰めるため再実行で同一になる。シャード数が変わる再登録では `src/lib/shareholders-data.ts` の import 更新が必要で、テストが実ファイル数との一致を確認する。
- **読み込み側**: 型は `src/types/shareholders.ts`、検証は `src/lib/content/schemas.ts` の `shareholdersSchema`（抽出器 `schema.mjs` の形＋出典クラス。型とスキーマの一致は既存の SchemaAgreement で強制）。`src/lib/shareholders-data.ts` がシャードを統合し（会社ID重複はエラー）、全件スキーマ検証してから渡す。表示コンポーネントは作っていないため、この層はまだどのページからも読まれず、バンドルにも入らない。
- **検証**: `tests/shareholders-data.test.ts` 8件（全シャードのスキーマ検証・容量・未公開社混入なし・出典保持・割合が印字値の小数点移動と一致・住所キーなし・変換ヘルパー）＋抽出器テスト28件、tsc、対象 eslint を通過。

**表示接続時の残作業**: ①表示の形（会社ページのどこに何を出すか、関係会社が48社のみであることの見せ方、期末・提出日の併記）をプレビューで承認を得る。②登録ゲートの扱い（概要・基本数値は無料、業績推移等は無料登録後、という JCE-313 の境界のどちら側に置くか）は Sugimoto の指定が要る。③関係会社の全社展開は各社最新有報の type=1 取得が前提（現在57社のみ）。④新しい有報への追随（再抽出→再登録の定期運用と、会社が未公開に戻った場合の除外）は未設計。⑤英語表示（翻訳層）の要否。

**関係会社の全社展開（2026-12-22、type=1全社取得後）**: Sugimoto指示2026-12-22「株主表示を全社まで広げて」。登録済み2,358社のうち関係会社の無かった2,310社の登録docId（大株主・所有者別と同一有報）について type=1 を取得した（新規2,308件＋既キャッシュ2件、blocked 0件、台帳は goals hidden_files/type1-shareholder-2026-12-22/）。取得後、`full-run.mjs` で全プール2,386社をキャッシュのみで再抽出（222秒、データセットは hidden_files/shareholder-full-2026-12-22/）し、現行登録と照合してから `register-shareholders.mjs --force` で再登録した。表示はまだ接続していない。価格・無料／有料境界・登録ゲートは不変（株主表示は無料登録側に置く前提、README記録）。

- **照合（登録の前提）**: 大株主・所有者別・出典（docId・期末・提出日・訂正対象）は登録2,358社全件が再抽出と完全一致し、既存の関係会社48社・566行も不変。差分は `documentTypes` が csv→csv+ixbrl になった2,308社と関係会社の新規取得のみ。推測・補完・ゲート緩和はしていない。
- **関係会社の取得結果（登録2,358社中）**: 2,302社・28,093行（新規2,254社・27,527行）。残り56社は、該当なし（「該当事項はありません」）14社、表特定不能29社（セグメント名称が事業内容の代わり／名称と住所が同一列／出資比率・議決権比率の見出し／記載省略の文章のみ等）、表はあるが全行破棄13社（Honda・DyDo・ZOZO等。資本金の金額と単位、事業のセグメント名と事業形態のように見出しが複数列にまたがり列ごとに値が違う形を現行ゲートが「結合列の値が食い違う」として捨てる）。全プールの破棄は740行（結合列474・議決権割合が空231・名称が空24・列数が見出しと違う11）で、破棄行は数えて捨てる既存方針のまま。56社の内訳と会社名は台帳フォルダの classify-null.json に記録し、抽出器の見出し・結合列の扱いの拡張は hold 提案として別判断に残す（ゲートを緩めて登録しない）。
- **容量と分割**: 合計22,849,885バイト（約22.8MB）。約1.9MB以下の13シャード（15〜219社、各137,832〜1,898,860バイト）に分け、`src/lib/shareholders-data.ts` の import を13本に更新した。未公開28社は従来どおり登録せず名前を報告する。
- **Workers容量判定**: この層は表示未接続で import はテストのみのため、シャードは Worker バンドルにも assets にも入らず Worker サイズは不変（worker/ ソース計約156KB）。表示接続時は静的生成（ビルド時のサーバー側）で読み、関係会社の行は会社ページHTMLとして assets 層へ出す。シャードJSONを Worker／クライアントへ import すると gzip で約2.47MB増え無料枠の Worker サイズ上限（3MB gzip）に迫るため、その接続方式は採らない。assets層へのJSON移行は現時点では不要で、クライアント取得方式を選ぶ場合のみ会社別JSONとして再判定する。
- **検証**: 再抽出2,386件全件スキーマ通過。抽出器を使わない独立読み取り（Python zipfile、seed 20261222）で関係会社のある無作為10社の会社名127件がインラインXBRL原文に全件あり（実体参照を戻して照合）。`tests/shareholders-data.test.ts` 8件＋抽出器テスト28件、tsc を通過。登録社全件のエントリを読むテストは並列実行時に5秒の既定タイムアウトへ抵触したため明示30秒にし、関係会社カバレッジの下限を2,302社に更新した。

**残作業**: ①表示接続（プレビュー形・無料登録ゲートの内側、390px実機と英語表示の確認）。②関係会社なし56社のうち表特定不能29社・全行破棄13社の抽出器拡張は hold 提案（見出し語彙と結合列の設計判断が要る）。③新しい有報への追随運用は未設計。pushは直列キュー326仮の位置で、シャード単位に分割する。

**表示接続（2026-12-23）**: 会社ページに「株主とグループ会社」節（`src/components/company/shareholders-section.tsx`、Server Component）を足し、`shareholderRepository`（`src/lib/repositories/`）経由で読む。層のある会社だけ節と目次項目「株主・グループ会社」を出し、無い会社には何も出さない（「株主なし」とは書かない）。

- **読み込み経路**: 会社ページは `dynamicParams = false` の静的生成で、リポジトリはシャードを初回呼び出し時に動的 import する（他ページ・スクリプト・テストは22.8MBを読まない）。値はビルド時に会社ごとのHTML／RSCペイロードとして assets 層へ出る。Worker（`worker/`）とクライアントバンドルはこの層を import しない（上の Workers 容量判定どおり）。
- **無料登録ゲート（案A、JCE-313）**: ゲートの外は見出し・リード・出典行のみ。大株主（記載順の上位3と計、全行の所有株式数・所有割合）、所有者別状況、関係会社の件数・区分別件数と一覧はすべて `RegistrationGate` の内側。価格・有料境界・ゲートの判定は不変。
- **出典と関係区分**: 出典行に有報・EDINET・期末・提出日・書類管理番号（訂正有報は訂正対象）を明示する。関係会社は印字された区分（連結子会社・親会社 等）をそのまま札で示し、印字の無い行は「区分の記載なし」とする。区分を推測で付けない。並びは有報の記載順で、優劣・投資判断を示さない旨をリードに書く。割合は登録した印字値の％表記のみで、計算値は出さない。株式数・単元数は桁区切りのみ。
- **英語表示**: 見出し・注記は `T` で日英を持ち、社名・区分・所在地など有報の印字は日本語のまま出す（翻訳層は使わない）。
- **プレビュー**: 390px幅の静的プレビューを goals の files/shareholder-preview-2026-12-23/preview-390.html に置いた（未登録時のゲート表示と登録後の中身）。

## JCE-327 — 2026-12-21: 営業利益・有利子負債・運転資本の明細抽出器（登録反映は別途）

番号は2026-12-24にJCE-326（PR #428）のmainマージ後、main最大JCE-326を再確認してJCE-327に確定した（採番時はmain最大JCE-319で、ロゴ320・社名321・段階1 322・learn323・外部324・段階3 325・株主326の先行を見込んで仮置きしていた）。

**背景**: 項目差分実測（2026-12-19）で、全社×時系列で使えるのは6項目のみ。営業利益・有利子負債・運転資本（売掛金・棚卸資産・買掛金）の全社時系列が欠落し、営業利益率・レバレッジ・CCCが全社で出せない。

**決めること**:

1. **抽出器** `scripts/research/statement-items.mjs` を置く。EDINET type=5キャッシュのみ（ネットワーク禁止・取得はしない）から、営業利益・有利子負債の印字構成要素（短期借入金・1年内返済予定長期借入金・1年内償還予定社債・短期社債・コマーシャルペーパー・社債・長期借入金・リース債務流動/非流動、IFRSの借入金/社債及び借入金/有利子負債の各形式、銀行業の借用金）・売掛金・棚卸資産・買掛金・契約負債を、印字項目として分離して読む。合計は作らない。印字されていない構成要素は欠落であり0ではない。
2. **ゲートは既存と同一で緩めない**。書類の列が登録済みfinancialsと重なり項目（売上・利益行・純利益・総資産・純資産）で照合可能な全項目一致（百万円丸め差のみ許容し明記、照合2項目以上かつ売上か総資産を含む）した期だけ受理。鎖状照合で食い違う期はhold。連結/単体は混ぜない。US-GAAP連結諸表は未タグ付けのため明細は無く、営業利益のみ経営指標表要素を印字する会社でsummary経由（明記）。銀行・保険は営業利益・運転資本を様式上印字しない。
3. **実測（2026-12-21、段階1登録データ基準）**: サンプル100社は候補書類のある495期中473期受理（95.6%）。全3,970社では登録42,706期中19,585期受理、候補書類のある期に対して94.6%。営業利益3,542社19,162期、有利子負債構成3,385社17,358期、運転資本3点3,083社16,478期。未取得の95%は書類がキャッシュに無いことが原因（直近・2018〜2019年期・2013〜2015年期）で、抽出失敗ではない。データセットと集計は `~/workspace/goals/japan-company-encyclopedia-market-expansion/hidden_files/statement-items-2026-12-21/`（会社別JSON・summary.json・holds.json・README）。
4. **登録データへの反映はしない**（段階1 JCE-322との競合回避）。反映時は段階1確定後の登録データに対して抽出器を再実行し、照合を通った期だけを入れる。スキーマ追加案（statementItems、role・印字名・要素ID・金額、docId必須）と表示接続の前提（有利子負債合計・回転日数は計算値、IFRS形式差・範囲差の注記、銀行保険は項目自体を出さない）は上記READMEに記録。
5. **やらないこと**: 価格・無料/有料境界・表示の変更、推測補完、ゲート緩和、tsconfigのinline化。

### 登録反映準備（2026-12-21、トラック21）

株主データ登録準備（JCE-326）と同型に、登録層の形だけを先に用意した。**src/dataへの本登録と表示接続はしない**（直列キューはロゴ320が先。反映時は段階1確定後の登録データに対して抽出器を再実行し、照合を通った期だけを入れる）。

1. **スキーマ** `src/types/statement-items.ts`＋`schemas.ts`の`statementItemsSchema`（strict、型一致アサーション付き）。会社→期→印字項目（role22種・印字名・XBRL要素ID・円金額）の形で、期ごとにdocId・書類種別・提出日・列・会計基準・連結/単体・照合ゲート結果（pass／pass-rounding、照合項目）・出典クラス`edinet-filing`を持つ。構成要素は分離したまま合計を作らず、印字されていない構成要素は行自体が無い（0ではない）。提出会社の拡張要素でCSVに項目名が無いものは`label: null`（150件、印字名を発明しない）。
2. **変換器** `scripts/research/register-statement-items.mjs`。データセット→登録層JSONシャード（約1.9MB以下、会社ID順で冪等）。公開済み会社のみ（`isReleased`と同一判定、未公開82社・受理期なし322社を理由付きで除外報告）。src/dataへの出力は拒否する（本登録は別判断）。読み込み側は`src/lib/statement-items-data.ts`（シャード統合＋全件スキーマ検証、ファイルimportは本登録時）。
3. **実データ変換（2026-12-21）**: 3,566社・19,262期・180,116項目、23シャード計42.7MB（出力先はデータセット側`registered/`、リポジトリ外）。営業利益18,838期、有利子負債構成いずれか17,086期、運転資本3点16,254期。既存登録明細（financialStatements）と単一項目同士で照合できた28,168件中27,885件一致、百万円丸め差282件は記録して保持、丸めを超える不一致1件（ノーリツ鋼機2024年12月期の営業利益）は項目をholdして`crosscheck-holds.json`に記録（登録値は上書きしない）。
4. **やらないこと**: 価格・無料/有料境界・表示・ゲートの変更。有利子負債合計・回転日数・CCCは表示接続時に定義を決めて計算値として出す（IFRS形式差・範囲差の注記、銀行・保険は項目自体を出さない）。

### PL明細 第2弾（2026-12-21、トラック22）

損益計算書の印字行を、トラック18と**同じ抽出器・同じゲート**（照合条件・鎖状照合・丸め許容は不変）で追加した。**src/dataへの本登録・表示接続はしない**。

1. **role追加（PL順、既存role同士の順序は不変）**: costOfSales・grossProfit・sellingGeneralAndAdministrativeExpenses・（operatingIncome）・nonOperatingIncome・nonOperatingExpenses・ordinaryIncome・**ordinaryIncomeFinancial**・extraordinaryIncome・extraordinaryLosses・incomeBeforeIncomeTaxes・incomeTaxes・researchAndDevelopmentExpenses（計35role）。要素はキャッシュ実測で印字名を確認したものだけ（対応表はデータセット `pl2/README.md`）。
2. **合計・差引を作らない**: 印字行のみ。営業外収益/費用・特別利益/損失・法人税等は印字された合計行のみで、内訳しか無い期は不在。売上総利益を売上−原価で作らない。研究開発費は注記「一般管理費及び当期製造費用に含まれる研究開発費」（IFRS「当期に費用認識した研究開発費」）で、販管費・製造原価の内数なので他roleと足し引きしない。販管費内訳の研究開発費・研究開発活動の総額は定義が違うので未対応。
3. **基準・業種の分離**: IFRSは経常利益・営業外・特別損益の概念が無い（様式上の不在）。金融収益/費用・その他の収益/費用は営業外に寄せない。銀行・保険の経常利益（経常収益−経常費用）は同一要素でも定義が違うため、その列が銀行・保険の経常収益（OrdinaryIncomeBNK／OperatingIncomeINS）を印字していれば `ordinaryIncomeFinancial` に分離する（DEI業種ではなく印字で判定）。建設業の完成工事原価等・鉄道業の営業費・営業総利益・差引売上総利益は未対応として記録。US-GAAPは経営指標表からPL項目を足さない（営業利益のsummary fallbackのみ既存どおり）。
4. **DEBT_ROLES**は除外方式のため、PL roleを除外側に明示（抽出器 `PL_ROLES`、変換器は型の並びから導出）。テストで負債への誤分類が無いことを固定。
5. **全社展開（2026-12-21）**: 受理19,589期（従来19,585）。従来受理期19,554期の既存role項目は完全一致。差分は新規受理35期（PL項目のみで受理可能になった銀行・保険・IFRS金融系）と、新PL項目が当期書類と翌年書類の前期欄で食い違い鎖状照合holdになった31期（組替え等、ゲートどおり）。登録層変換は3,572社・19,267期・359,581項目、既存登録明細との独立照合をPL roleへ拡張し89,099件中88,135一致・丸め960・不一致4件はhold（登録値は上書きしない）。
6. **整合検証（ゲートには使わない）**: 日本基準で 売上総利益−販管費=営業利益（17,011期、不一致417）、営業利益+営業外=経常利益（17,879期、不一致1）、経常利益+特別損益=税引前（12,504期、不一致23）。不一致は全件、差引売上総利益・営業総利益・探鉱費・経営安定基金運用収入・匿名組合損益分配額・渇水準備金など様式上の実差で、対応表の誤りは0件。値は書き換えず一覧化（データセット `pl2/identity-check.json`）。
7. 抽出器の全社実行がヒープ不足になる問題（部分文字列がCSV全文を保持）を、パース結果の再シリアライズで解消（出力不変をHEAD版との完全一致で確認）。
8. **やらないこと**: 価格・無料/有料境界・表示・ゲートの変更、推測補完、合計・差引の生成。

### BS明細（2026-12-21、トラック23）

貸借対照表の印字された合計行を、トラック18・22と**同じ抽出器・同じゲート**（照合条件・鎖状照合・丸め許容は不変）で追加した。**src/dataへの本登録・表示接続はしない**。データセットとREADMEは `hidden_files/statement-items-2026-12-21/bs/`。

1. **role追加（末尾に追加、既存35roleの順序は不変）**: cashAndDeposits・currentAssets・propertyPlantAndEquipment・intangibleAssets・investmentsAndOtherAssets・nonCurrentAssets・currentLiabilities・nonCurrentLiabilities・totalLiabilities・shareholdersEquity・accumulatedOtherComprehensiveIncome・nonControllingInterests・totalNetAssets、IFRSの別定義3role **cashAndCashEquivalents**（現金及び現金同等物）・**equityAttributableToOwnersOfParent**（親会社の所有者に帰属する持分）・**totalEquity**（資本合計）。総資産はroleにしない（登録totalAssetsとの照合用）。
2. **印字名の確認**: type=5 CSVの項目名はタクソノミ標準ラベルのため、同キャッシュのtype=1（inline XBRL）261件で要素が付いた行の印字名を集計して確認した。ValuationAndTranslationAdjustments は連結で「その他の包括利益累計額合計」、単体で「評価・換算差額等合計」と印字されるため、**連結列のみ**対応する。
3. **合計のみ・定義の違うものは分けるか読まない**: 内訳を足して合計を作らず、合計と内訳を二重に取らない。現金及び預金は貸借対照表の印字行のみで、CF計算書の現金及び現金同等物で代用しない。銀行・保険は流動/固定区分が様式上無い（不在は欠落ではない）。銀行の現金預け金・保険の現金及び預貯金・信金の会員勘定、IFRSの無形資産（のれん別掲）・その他の資本の構成要素は未対応。
4. **DEBT_ROLES / PL_ROLES**: 除外方式のDEBT_ROLESにBS roleを明示的に除外（抽出器 `BS_ROLES`、変換器は型の並びから `cashAndDeposits` 以降を導出）。BS roleを末尾に置くことで変換器のPL_ROLES（`shortTermBorrowings` 手前までのslice）も不変。テストで固定。
5. **全社展開（2026-12-21）**: 受理19,565期（pl2 19,589）。両方で受理の19,565期の既存35role項目は完全一致（差分0）。差は、新BS項目が当期書類と翌年書類の前期欄で食い違い鎖状照合holdとなった24期（区分間振替13・区分を跨ぐ組替4・現金の前期欄4・IFRS 3）のみ。BS項目のある期19,433期・3,641社。
6. **整合検証（ゲートには使わない・値の書換なし）**: 負債合計+純資産合計=登録総資産 18,288期・有形+無形+投資その他=固定資産合計 17,706期・純資産合計=登録netAssets 18,322期はいずれも不一致0。流動+固定資産=登録総資産の不一致1,013期は全件繰延資産、流動+固定負債=負債合計の103期は全件特別法上の準備金・引当金、株主資本+その他の包括利益累計額+非支配株主持分=純資産合計の2,587期は全件新株予約権（8期は株式引受権を含む）で説明でき、対応表の誤りは0。
7. **登録層**: 3,572社・19,245期・590,031項目・61シャード。登録明細（financialStatements）との照合を同定義のBS合計行へ拡張し、164,923件中 丸め超の不一致9件（新規BS 5件: kitahama-capital-partners 3行、tkp 2行）をhold。
8. **やらないこと**: 価格・無料/有料境界・表示・ゲートの変更、推測補完、合計・差引の生成、src/dataへの本登録。

### CF明細内訳（2026-12-21、トラック24）

キャッシュ・フロー計算書の印字行を、トラック18・22・23と**同じ抽出器・同じゲート**（照合条件・鎖状照合・丸め許容は不変）で追加した。**src/dataへの本登録・表示接続はしない**。データセットとREADMEは `hidden_files/statement-items-2026-12-21/cf/`。

1. **role追加（末尾に追加、既存50roleの順序は不変、計61role）**: depreciationAndAmortization（減価償却費、営業活動の調整行のみ）・purchasesOfPropertyPlantAndEquipment・purchasesOfIntangibleAssets・proceedsFromLongTermBorrowings・repaymentsOfLongTermBorrowings・proceedsFromIssuanceOfBonds・redemptionsOfBonds・purchasesOfTreasuryStock・dividendsPaid、IFRSの別名2role **ifrsDepreciationAndAmortization**（減価償却費及び償却費）・**ifrsPurchasesOfIntangibleAssets**（無形資産の取得による支出）。
2. **符号は印字どおり**: 支出は△/マイナスのまま保持し絶対値化・反転をしない。CF合計行は取らず、内訳の加算・差引（借入−返済、発行−償還）も作らない。取得支出と有形固定資産増減、配当支払と1株配当の推測照合はしない。符号が方向と逆の4件はキャッシュ原文で提出会社の印字どおりと確認し書き換えず保持。
3. **定義の違うものは分けるか読まない**: 固定資産／有形及び無形固定資産の取得（包括行）、非支配株主への配当、新株予約権付社債、短期借入金の純増減、自己株式の処分・売却、のれん償却額、減価償却費の注記・セグメント・製造原価明細の値は未対応。IFRSの配当・利息の区分は会社の選択で、財務活動に印字された行のみ読む（不在は表示方法上の不在）。銀行・保険は一般要素で同定義の行のみ対応し、長期借入/返済は様式上不在（借用金・劣後特約付借入は別定義）。US-GAAPは未タグ付けで明細なし。
4. **誤分類防止**: 抽出器・変換器とも `CF_ROLES` を新設し、除外方式のDEBT_ROLESから除外。変換器のBS_ROLESは末尾までのsliceだったためCF追加でBSに誤分類されるところを範囲sliceに修正。テストで固定。
5. **全社展開（2026-12-21）**: 受理19,555期（bs 19,565）。両方で受理の19,555期の既存50role項目は完全一致（差分0）。差は、新CF項目が当期書類と翌年書類の前期欄で食い違い鎖状照合holdとなった10期のみ。CF行のある期19,310期・3,595社。減価償却費18,051期、有形固定資産取得16,935期、配当支払16,249期、長期返済14,214期、無形取得13,154期、自己株式取得11,278期、長期借入10,178期、社債償還3,237期、社債発行1,625期。
6. **登録層**: 3,572社・19,235期・694,790項目・76シャード141.8MB。登録明細（financialStatements）との照合を同名印字行のあるCF 3roleへ拡張し、177,025件中 丸め超の不一致10件（新規CF 1件: tkpの減価償却費）をhold。
7. **やらないこと**: 価格・無料/有料境界・表示・ゲートの変更、推測補完、合計・差引の生成、符号の絶対値化、src/dataへの本登録。

## JCE-337 — 2026-12-22: 事業詳細（公式サイト）を企業ページ事業タブへ統合

運営者指示（2026-12-22）:「日本企業百科事典の事業に事業の詳細も統合してください。統合できる部分は統合してください」。

**統合範囲**: 公式サイト事業ページの引用カード（JCE-274、1,921社分データ）を、企業ページ「事業の詳細」タブ内の開示ベース事業構造・事業一覧の下に「公式サイトが語る事業」として統合。公式サイト帯のタイル＋別ページ誘導は重複のため除去し、ブランド・企業の発表は公式サイトタブに残す。事業図からのリンクは企業ページ内カードアンカーへ変更。開示事業が無く公式詳細だけある会社も事業タブを表示する。

**出典分離・ゲート**: 公式HP由来は未検証主張として注記とカードごとの出典URL・取得日を維持。登録ゲート案Aの境界は不変（事業タブ全体が登録後表示）。

**index判断**: 別ページ /companies/<id>/business は既存リンク互換のため残し、noindex・sitemap外を維持。統合カードは企業ページHTMLに入るため索引対象になるが、引用部分には data-nosnippet を付け、検索スニペットへの引用文流用を抑える。AdSense審査中はこの形で様子を見て、再申請判断時に再評価する。

## JCE-338 — 2026-12-22: 企業ページを7タブ・2段バーへ統合

運営者承認（2026-12-22 18:41）:「7タブ統合で進めて」。

**統合範囲**: 企業ページのタブ最大18本（コア7＋詳細層11）を7タブ（概要／事業／業績／給与・人的資本／つながり／出典・一次資料／分析・学ぶ）へ統合し、バー4段（サイトヘッダー／モードバー／タブバー／下部タブバー）を2段（サイトヘッダー＋タブバー）へ。モード切替（就活生向け／投資家向け）はタブバー右端に小さく置き、先頭タブの並び替えと概要サマリー切替の役割は維持。下部タブバーは上部タブバーと重複するため廃止。対応表は `src/lib/company-tabs.ts` が正本（事業＝事業・収益構造／事業の詳細／モノとお金／戦略と強み／公式サイト、業績＝財務推移／財務の詳細／競合比較／業界、概要に歴史、つながりに詳細、出典・一次資料に一次資料と出典、分析・学ぶに学ぶと分析・レポート）。JCE-337の事業詳細統合を土台に含める。

**維持する分離**: 統合は入口の統合であり出典の混在ではない。開示（検証済み）と公式サイト（未検証主張）は同じタブ内でも節ごとに注記・出典URL・取得日で分け、引用部分の data-nosnippet も維持。登録ゲート案Aは節単位で現行どおり（価格・境界の変更なし）。注釈の最下部集約は統合タブ単位で表示し、出典・一次資料タブでは全注釈を出す。既存アンカー（#business、#value-chain、#official-site、#financials、#connections、#sources、#history、#training 等）は節アンカーとして残し、属するタブを開いてその節へ着地する。コンテンツ量・sitemapは不変。

**追記（2026-12-24、mainへの統合）**: JCE-326の「株主・グループ会社」の節は「つながり」タブに入れる（運営者の指示）。節・出典・登録ゲートは変えない。

## JCE-339 — 2026-12-22: 配色A「生成りの書架」とB「紺と朱の進化」を切替可能に導入

運営者指示（2026-12-22 19:20）:「AとBは導入して、さらにいくつか提案」。色味分析と3案プレビュー（market-expansion goal files/color-preview-2026-12-22/）を受けた決定。

**決めること**: 配色を明暗（ライト／ダーク／端末設定）とは別の軸として持つ。A 生成りの書架（生成り#FBF6EC地・ブラウン#311F05本文、オレンジは面・線・バー専用、蛍光黄とミントは登録・ゲートの意味に限定、リンクは深緑）を既定とし、B 紺と朱の進化（従来の白・藍・朱、紙だけ暖色化、夜は従来の紺の夜）を設定画面で切り替えられるようにする。各配色はライトとダークの両 variant を持ち（Aの夜は茶の書斎#241A08）、選択は端末内 `user-settings` に保存し、描画前スクリプトが `data-palette` を付けてちらつきを防ぐ。未選択の読者はA・ライト（2026-11-23のダーク既定を置き換える）。既に保存した明暗の選択は動かさず、配色の保存が無い記録はAとして読む。

**維持すること**: 状態色の意味（増減を赤緑で示さない）、注釈の最下部集約、登録ゲート案Aの境界、価格。グラフ2色は配色ごとに明度差で判別できる組み合わせとし、凡例と表は従来どおり常設する。

**追加提案（未決定）**: D 夜の書斎（Aの夜の常時固定）、E 新聞紙（モノクロ＋朱）、F 産業色（地と本文は固定しアクセントだけ産業で変える）。プレビューは上記フォルダの preview-compare-def.png。採否は運営者判断で、FはAの上に重ねる形が推奨。

## JCE-340 — 2026-12-22: F産業色を配色Aの上に重ねる

運営者承認（2026-12-22 19:23）:「F産業色も重ねて」。JCE-339の追加提案Fの採択。

**決めること**: 配色A（生成りの書架）の上でのみ、企業ページ（主たる産業）と産業ページのアクセント（--seal: 節の罫・小さい印）とヒーローの色味（産業色10%の色面）を産業ごとに変える。20産業分を日本の色名で設計（自動車=鋼青、食品=柿、医薬=深緑、金融=紫紺、小売=臙脂、建設=土色など）。地・本文・表・グラフは固定し可読性は不変。アクセントは小さい数字にも使うため、生成り地・茶の夜の両方で4.5:1以上をテストで固定する。配色B（紺と朱）は産業色を適用せず従来の朱を維持する。

**整理**: 比較・一覧・検索など産業が混ざる画面には data-industry を付けず、色が競合しないようにする。産業名は常に色の隣に文字で出し、色だけで意味を持たせない。増減・優劣・順位の信号にはしない。登録ゲート案A・注釈集約・価格は不変。

**追記（2026-12-24、390px点検）**: スマホのタブバーでは表示切替を「就活／投資」（Jobs／Invest）と短くし、タブが3つ見えるようにした。長い見出しは折り返し、ヘッダーのメニューは画面内に収めた。産業色の色面は画面幅いっぱいに敷く。

## JCE-341 — 2026-12-22: パスキー（顔認証・指紋認証）ログイン

運営者指示（2026-12-22 19:18）:「自分のアカウントに入るときに顔認証技術であったりを使いたいので、情報を保存できる方にしてほしい」。

**方式**: WebAuthnパスキー。メールでログイン済みの読者がアカウント画面で端末を登録し、次回から顔認証・指紋認証でログインできる。メールのリンク・6桁コードはフォールバック兼復旧経路として維持（端末紛失で失うのは利便性のみ）。複数端末登録可（上限10）、一覧・削除可。登録削除でパスキーも消える。

**セキュリティ**: ライブラリなしでWorkerが検証（attestation "none"のみ、ES256/RS256、チャレンジ単回・5分・ハッシュ保存、origin/RP ID固定＝kigyo-hyakka.com配下のみ、user verification必須、署名カウンタ逆行拒否）。保存は公開鍵のみで、生体情報は端末外に出ない。同意設計は不変（①必須の範囲内）。プライバシーポリシーに保存内容を明記。

**本番反映時の手順**: ①番号確定（JCE-341）。②migration 0014_passkeys.sql をD1（kigyo-push）へ適用（`wrangler d1 migrations apply kigyo-push --remote`。IF NOT EXISTSのため再実行可）。③Workerとサイトをデプロイ。順序はmigration→Workerを厳守するが、逆転してもメールログインと登録削除は壊れない（prune・deleteAccountはpasskeyテーブル不在を許容。パスキーAPIのみ500になる）。④実機確認: iPhone Safari／ホーム画面アプリ、Android Chrome、Mac Safariで登録→ログアウト→顔認証・指紋認証ログイン、パスキー削除後にメールリンク／6桁コードで入れること、未登録端末でパスキーボタンを押したときの案内文。⑤ロールバック時はWorkerのみ戻す（テーブルは残してよい。公開鍵のみで害がなく、再デプロイでそのまま使える）。

**反映（2026-12-24）**: migration 0014 を本番のD1（kigyo-push）へ、Workerより先に適用した。

## JCE-343 — 2026-12-24: 日次の財務更新が12月7日から止まっていた原因の修正（過去期の保持・財務諸表の追随・検査のメモリ上限）

番号は、運営者の残タスク一覧で328〜342が割り当て済みのため、その次とした。

**実測（2026-12-24の refresh-financials 実行）**: 新しい有報が出ている179社のうち、確認のうえ更新予定86社・保留29社・失敗64社。更新は12月7日以降1件も提案されていない（最後のPR段階の成功は12月6日）。原因は3つが重なっていた。

1. **整合性検査がメモリ不足で落ちていた**。`tests/data-integrity.test.ts` は全社を一度に持ち、5期の財務諸表（JCE-223）と14期の財務（JCE-322）でNodeの既定ヒープ（4GB）を超えた。更新は検査に通らなければ全社を元に戻すため、通っていた会社も毎日すべて取り消され、決算短信の四半期分も届いていなかった。`vitest.config.mts` の `execArgv` で pr-checks と同じ6GBにする（検査の中身は変えない）。
2. **5期の窓から外れた年を消していた**。JCE-283/322で過去期を登録する前の前提が残り、財務諸表だけ残って年が消える会社（55社）は検査で落ち、通る会社（56社）は最大10期を失うところだった。新しい有報の表より古い登録年は、そのまま保持する。表の範囲内で消えた年・値の違う年は従来どおり保留。
3. **新しい年の財務諸表が付かなかった**。日次の `statement-details --bulk --report …` は引数の値を会社IDと読んで毎回失敗していた。更新そのものが同じ有報から `readFilingYears` の検査を通った年だけを足すようにした。営業利益率・比較は最新期の財務諸表がある会社だけに出るため、これが無いと更新のたびに消える。

**照合の範囲**: `verify-financials` は新しい有報に印字された年だけを比べる。それより古い年は登録値と同一のまま（テストで固定）で、元の有報と照合済み。整合性の規則は全期に当てる。

**やらないこと**: 検証ゲートの緩和、保留の自動解消、AUTO_MERGE_FINANCIALS の有効化、workflow の変更。

## JCE-344 — 2026-12-24: 「財務で探す」に、自分で決める数値の条件・AND/OR/除く・列の選択・共有リンクを加える（JCE-060の拡張）

運営者の残タスク一覧11番（1c）。番号は328〜342が割り当て済み、343は日次更新の修正のため、その次とした。

- **条件**: 10の数値（売上高・5期の伸び・連続増収・純利益率・営業利益率・自己資本比率・営業CF・海外売上高比率・従業員数・平均年間給与）に、読み手の数値で「以上／以下」を付け、すべて満たす／どれか満たす、条件ごとの「除く」を選べる。最大10件。従来の選択式はそのまま残り、保存済みの条件も読める。
- **新しい定義は連続増収だけ**。営業利益率・自己資本比率は company-metrics（JCE-260/307）の値をそのまま使う。連続増収は最新期から、会計基準・売上高の行の名前・集計範囲（revenueBasis）が同じで12か月離れた期どうしだけを比べ、変わった所で数え終える。基準の変更を増収と読まないため。
- **データなしの扱い**: 判定は「満たす・満たさない・判定できない」の三値。数値がない会社は、条件にも「除く」にも通らない。除いた会社数を数値別に、登録データから言える理由とともに示す。「非公開」とは書かない（未取得か開示なしかは、この索引からは区別できない）。
- **金融の収益を売上高と扱わない**: 経常収益・保険料等収入・保険収益・収益合計・純収益の97社は、売上高の条件・規模の区分・並べ替えに使わず、有報の行の名前で値だけ示す。これまでは売上高の規模と順位に混ざっていた。
- **共有リンク**: 条件は `#` 以降に入れる。ブラウザはこの部分をサーバーに送らず、閲覧統計も住所から落とす（analytics/guard.ts）ので、「条件はこの端末の中だけ」の約束は変わらない。
- **無料・有料の境界は変えない**（保存件数の3件／20件もそのまま）。複合スコア・優劣の語は置かない。
- **実測**: 3,888社・索引は無圧縮1.24MB、gzipで221KB（従来は無圧縮0.87MB）。数値がある会社は、売上高3,878（金融97社を含む）・営業利益率2,408・営業CF 2,356・海外売上高比率86・平均年間給与3,841。海外売上高比率の少なさは登録の不足で、別に扱う。

## JCE-345 — 2026-12-24: 地域別の売上を、有報の書き方の違いに合わせて読む

トヨタ・ホンダ・三菱商事などの海外売上高比率が「データなし」だった。有報には地域別の売上があるのに、読み取りがアイシンとAGCの表の形しか知らなかったため。

- 実際の注記130社ぶんを集めて確かめた。表のある会社のうち56社を読めるようになり、それまで読めていた会社の値は変わらない。
- 読める形を増やした：縦の表で「計」「連結計」や売上の行で閉じるもの、地域が横に並ぶもの、「海外」の内訳が続くもの、千円未満の桁で数字がつながって印字されたもの。
- **推測しない条件は同じ**：見出しがすべて地域名として読め、数字の数が見出しと合い、合計が登録済みの連結売上高と一致し、地域の合計も一致するときだけ採る。読み方が2通り成り立つときはどちらも採らない。
- 読まないもの：地域が二段の見出しに分かれる表（リョーデン、ダイトロンなど）、別の注記を参照する会社（JFE、川崎重工、横浜ゴム）。
- 日本の売上が90%を超えるため記載を省いた会社は、有報が数字を出していない。「データなし」とは別の理由であり、充足率の棚卸しで区別する。

## JCE-346 — 2026-12-24: 財務の行名に混じっていた隣の行の空欄を取り除き、行名の言い換えで更新が止まらないようにする

**実測**: 財務の年度表の行名に、有報の表で隣にある行の空欄や短い数字、単位が付いたまま登録されていた（89社・485か所。「－－－－純資産額」「うち連結信託報酬百万円―――20連結経常利益」「(単位:百万円)売上収益」）。公開ページの表の下にもそのまま出ていた。JCE-343の修正後の検出では179社のうち更新予定140社（修正前86）・保留29社・失敗10社（同64）で、失敗の多くは行名の照合だった。

1. **読み取り**: `evidence-pack.mjs` の行名の後始末を `tidyLabel` に切り出し、空欄が2つ以上続いたらそこまでを別の行として捨てる。文字を含まない行名は採らない。
2. **登録値の訂正**: 同じ `tidyLabel` を全社に当て、1社1件の Revision を残した。**数字は変えていない**。BRUNO だけは行名が残っていなかったため（「―11」）、同じ有報の損益計算書で4期とも同額の行の名前「経常利益」にした。
3. **照合**: 会社は有報ごとに行名を言い換える（「経常損失(△)」→ 黒字化後の別の名前）。登録済みの年は出典の有報の行名のまま残し、新しい有報との照合のときだけ、その有報の行名で比べる（`comparableYears`）。比べる数字は登録値のまま。
4. **再発防止**: 整合性の規則に、空欄・単位が混じった行名を加えた。

**やらないこと**: 遡及修正の保留（29社）の自動解消、値の不一致（AViC・Waqoo の従業員数）の上書き。どちらも元の有報を確かめてから直す。

## JCE-347 — 2026-12-24: 分析レポートに、財務諸表から計算する指標（ROE・ROA・フリーCF・回転日数など）を加える（JCE-073の拡張、不変条件4の変更）

運営者の残タスク一覧13番（2a）。番号は328〜342が割り当て済み、343〜346は同日の別作業のため、その次とした。

- **不変条件4の変更**: ROE・ROAは、分析レポート（`company-report.tsx` の「業界の中での位置」）に限り計算値として載せる。運営者の指示による。企業ページの財務欄と本文には載せない。株価が要る指標（PER・PBR・配当利回りなど）は従来どおり扱わない。
- **載せる指標**: ROE、ROA、営業利益率、従業員1人あたり営業利益、フリーCFと対売上高比率、営業CF÷純利益、設備投資・研究開発費の対売上高比率、流動比率、負債÷自己資本、営業利益÷支払利息、売上債権・棚卸資産・仕入債務の回転日数、CCC、売上高の3・5・10年の年平均の伸び。どれも計算式・年度・出典つき。総合点にはまとめない。
- **計算しない条件**: 必要な行が一つでも印字値として無ければ載せない。ROE・ROAは期首・期末の平均なので、同じ基準で約1年前の諸表が要る。自己資本は、日本基準では株主資本＋その他の包括利益累計額とし、非支配株主持分・新株予約権を加えて純資産に一致する会社だけ。回転日数は日本基準だけ（IFRSの営業債権は範囲が広い）で、売上原価が売上高の1割に満たない会社は除く（仕入債務が数万日になり、日数として読めない）。
- **載せないもの**: ROIC・有利子負債を使う比率・純現金。借入金の行が無いとき、借入が無いのか抽出していないのかを区別できない（負債の内訳が合計に一致するのは2,454社中2社）。327項目の登録後に見直す。
- **比べる相手**: のれんの扱いや利益の行が基準で違う指標は、会計基準が同じ会社だけで分布を作る。フリーCFの金額は規模で決まるため、位置を示さない。
- **実測（全3,970社）**: ROE 2,337社・ROA 2,345社・フリーCF 2,372社・流動比率 2,426社・売上高の5年の伸び 3,155社。中央値はROE 8.4%、営業利益率6.3%、流動比率207%。作業中、非支配株主に帰属する純利益（損益計算書）を非支配株主持分に足していてROEが1,306社に減っていたのを直し、テストで固定した。
## JCE-348 — 2026-12-24: 訂正有報の注記を読者向けの事実の文にし、訂正後の書類から書いた会社には付けない

日次更新のPR #435 がCIで止まって分かった。訂正有報の検知が、公開ページに出る注記に XBRL の項目名（MajorShareholdersTextBlock など）と編集者への指示を書いていた。

- **注記**: どの節が訂正されたかを、有報の見出しの名前で述べる。説明文がその訂正より前の書類をもとにしていることも事実として書く。編集者向けの指示は Revision と実行記録に残す。
- **誤検知**: 出典がすでに訂正後の書類（有効文書）なら、説明文は訂正後の記載から書かれているので注記を付けない。クエスト（S100YOIU）とテリロジーホールディングス（S100YPAC）がこれに当たり、クエストは公開中のページが非公開になるところだった。
- 番号は、344〜347が同日の別作業で使用済みのため、その次とした。

## JCE-349 6つの配色を選べるようにする（2026-12-24・運営者指示）

運営者が示した6案（A 生成りの書架、B 紺と朱の進化、C HP直結、D 夜の書斎、E 新聞紙、F 産業色）をすべて作り、設定の「配色」で選べるようにする。既定は画像で「推奨」とされたAのまま。JCE-339 の「D・Eは作らない」はこの指示で置き換える。

- **色の出どころ**: 地・ヘッダー・表の見出し・無料登録の枠と札・グラフの色は、運営者の画像から取った。罫線・補助文字・夜の配色など画像にない色は、同じ系統で文字が読める濃さに決めた。
- **面の色を分ける**: ヘッダー（`--bar`）、表の見出し（`--thead`）、無料登録の枠（`--gate`）、その札（`--signup`）を地の色から独立させ、それぞれに文字色を持たせた。選択中のタブは濃い色で塗る。
- **読みやすさ**: 6配色の昼と夜すべてで、文字と面の対比を 4.5:1 以上とし、`tests/palettes.test.ts` で検査する。橙はAの地の上の文字には使わない。
- **D 夜の書斎**は、表示モードの設定にかかわらず常に暗い。ほかの配色は昼と夜の両方を持つ（CとFの夜はAの夜と同じ茶）。
- **産業の色**: Aでは見出しの目印だけに使う（JCE-340）。ヒーローの色味、リンク、グラフ、ヘッダーまで産業の色にするのはFだけ。画像の「産業で変わるのはアクセントとヒーローの色味だけ」はFの説明であり、Aのヒーロー下の色味はやめた。
- 色は飾りであり、増減や優劣の意味を持たせない。業界の数字の▲▼は緑と赤をやめ、本文と同じ色にした（夜は読めない濃さでもあった）。印刷では表の見出しを塗らない。

## JCE-350 会社名と、表紙で会社名に添えられた注記を分ける（2026-12-25）

有価証券報告書の表紙は、会社名と同じ欄に「（旧会社名　…）」「（注）…」を印字することがある。その欄をそのまま正式名称に入れていたため、70社のページの見出しに注記まで会社名として出ていた。残タスク一覧では16社とされていたが、同じ原因の会社をすべて直した。

- 会社名（`officialName`・`nameEn`）と注記（`officialNameNote`・`nameEnNote`）を別の項目に分ける。文言は変えず、2つをつなげると表紙の欄に戻る。
- 「商号」「定款上の商号」「登記社名」の注記（JSP、パーク24、SANKYOなど）も注記の側に残し、どちらが正しい社名かをこちらで決めない。
- 注記が旧会社名のときだけ、企業ページの社名の下に「旧会社名 …」と出す。検索は旧会社名でも見つかる。
- 表示名が英字のIDのままだった14社と、旧社名が残っていた2社（MERF、クオンツ総研ホールディングス）も、表紙の会社名に直した。
- 新しい登録は取り込みの時点で分ける（`scripts/pipeline/official-name.mjs`）。混入が戻らないことは `tests/official-name.test.ts` で検査する。

## JCE-351 地域別の売上がない理由を、有報の言葉で示す（2026-12-25）

海外売上高比率の「データなし」には、性質の違うものが混ざっていた。有報の「地域ごとの情報」を130社で読むと、表のない会社の大半は、有報自身が「本邦の売上が90％を超えるため省略」と書いている。これをこのサイトの未取得と同じ表示にすると、読者は区別できない。

- 有報が理由を書いている場合だけ `regionalRevenueAbsence` に年度・理由・出典を残す。理由は「国内が大部分のため省略」「国外の売上なし」「別の注記に記載」の3つ。
- 判定は売上の段落だけを見る。有形固定資産の段落の「該当なし」を売上の理由にしない。
- 表があるのに読み取れなかった会社、注記が見つからなかった会社には理由を付けない。これはこのサイトの未取得で、「データなし」のまま表示する。
- 比率は作らない。「90％超」から海外比率を10％未満と推定して数値にすることもしない。条件検索では、これまでどおり判定できない会社として除く。

## JCE-352 事業詳細のない会社だけを、GitHub Actionsで取得して追加する（2026-12-25）

事業詳細（公式サイトの事業ページの引用、JCE-274）がまだない公開企業は約1,600社ある。取得の処理は手元の端末にある全社分のキャッシュを前提にしていて、ほかの環境では使えなかった。

- `.github/workflows/business-detail.yml` を手動で始めると、登録のない会社だけを読み、追加だけのPRを作る。登録済みの会社は変えない。マージは確認してから行う。
- 403/429を返した会社はその場で止め、再試行しない一覧に加える。robots.txt と1サイトずつの間隔はこれまでどおり。
- 有報に公式サイトの記載がなくgBizINFOの住所だけがある会社は、読んだページに会社名があるときだけ採用する。ないものはPRに一覧で出し、登録しない。
- 週次の更新は、手元のキャッシュにない登録を消さない。キャッシュがないことは、ページがなくなった根拠にならない。

## JCE-353 財務諸表のない約1,500社を、理由付きで読み直す（2026-12-25）

充足率を全社で測ると、公開3,888社のうち最新期の財務諸表があるのは2,405社（61.9％）だった。営業利益率・営業CF・有利子負債の充足率はこれで決まる。これまでの一括登録は手元のキャッシュにある書類だけを読み、ない会社は飛ばしていたため、「書類を読んでいない」と「読んだが検査を通らない」が区別できなかった。

- `refresh-financials.yml` を `backfill_statements` を付けて手動で始めると（EDINETの鍵を使うワークフローは1つだけ、JCE-018）、財務諸表のない全社について、登録が既に引用している有報を読む。検査（financials との一致、段階の検算）は変えない。
- 会社ごとの結果を理由付きで残す。通らない会社は、理由の種類ごとに読み取りの対象を広げるか、様式上ないもの（銀行・保険の営業利益、米国基準）とするかを決める。
- 人的資本の各比率は `human-capital.json`、株主は `shareholders-*.json` にある。会社のJSONだけを数えると、充足率を低く見誤る。

## JCE-354 充足率を理由別に測り、下がったらCIで止める（2026-12-25）

`npm run content:coverage` が、公開企業について項目ごとに「登録あり・記載なし・対象外・未取得」を数え、`docs/quality/coverage.md` に書く。

- 「記載なし」は有報を読んで書かれていないと分かったもの、「対象外」は会計基準や業種の様式にその行がないもの。どちらとも記録から言えないものは、すべて「未取得」に数える。
- 充足率の分母から「記載なし」と「対象外」を外す。このサイトの努力で埋まるものだけを率にする。
- `docs/quality/coverage-floor.json` より2％を超えて減った項目があれば、テストで止める。取り込みの不具合で項目が静かに消えるのを防ぐため。
- 合計が合わない値、古いままの会社は一覧にする。自動では直さない。率は社内の点検用で、ページには出さない。

## JCE-355 見比べると財務で探すを、英語でも最後まで読めるようにする（2026-12-25）

**背景**: 英語表示で主要ページに残る日本語を本番で数えたところ、`/compare` と `/screening` は見出しから条件、結果まですべて日本語だった。どちらもブラウザの中で描く道具で、選択肢・入力欄の例・読み上げ用の名前は文字列のため、2言語を並べて片方を隠す `<T>` を入れられない。

**決めたこと**:
1. **道具の中は、設定の言語で文字列を選ぶ**（`src/hooks/use-english.ts`）。道具はもともと静的なHTMLに出ないので、検索エンジンと最初の表示には影響しない。ページの見出しと説明は、これまでどおり `<T>` で両言語を持つ。
2. **名前は `/names-en.json` から読む**。企業の英語名、業界名、有報の行名、都道府県。英語を選んだ人だけが取得する（圧縮後 約56KB）。辞書にない行名は、訳を作らず有報のまま出す。
3. **英語の条件は、英語の単位で入れる**（¥ billion、¥ million）。条件は円の値で持つので、日本語で共有したリンクを英語で開いても同じ条件になる。
4. **数値は変えない**。英語の金額は、日本語の表記を `figureEn` で換算したもの。
5. **ランキング、企業ネットワーク、使い方、問い合わせも同じく英語にする**。ネットワークの会社の説明文は、訳がこのファイルにないので英語では出さず、参考訳のある企業ページへ進んでもらう。発見（`/discover`）は会社の文章が中心なので、参考訳の配り方を決めてから行う。

**やらないこと**: 指標の定義・並び・有料の範囲の変更。

## JCE-356 見比べる・財務で探すの結果を、CSVとJSONで持ち出せるようにする（2026-12-25）

- 書き出すのは画面にある会社と数値だけ。丸めない値、単位、計算値の別、データの時点、企業ページのアドレスを付ける。数値がない所は空欄（JSONは null）で、0にしない。
- 財務で探すは、いまの並びの上から200社まで。利用規約が、掲載内容をまとめて複製して再配布することを禁じているため。
- 第1・第3四半期（EDINET DB）の数値は含めない。書き出しまで許す条件かどうかを確認していない。
- 銀行などの経常収益は、売上高の列に入れるとき、その項目名を隣の列に書く。
- ブラウザの中で作り、どこにも送らない。無料・有料の範囲は、見比べられる社数も含めて変えない。
- API・MCP・Excelアドインは設計だけにする。出典ごとの配信の権利を確認してから作る。

**あわせて直したこと**: 同じ企業ページで、▲が「マイナス」（金額・事業別の表）と「増加」（前期比・前年同期比）の両方に使われていた。▲は減少だけに使い、増加は「＋」にした（`formatChange`）。業界の中央値との上下を示す▲▼は、増減ではなく位置で、言葉を添えてあるのでそのままにした。

## JCE-357 四半期の動きに、直近12か月の売上と純利益を加える（2026-12-25）

- 計算値：前期の通期 − 前期の同じ時点の累計 ＋ 今期の累計。どれも提出・公表された数値で、年間に引き伸ばした値や予想ではない。
- 次のときは調整せずに表示しない：会計基準、売上の項目名、連結・個別のどれかがそろわない／通期の売上に範囲の注記がある／前期が12か月でない／前期の累計が通期を上回る／今期の通期がすでに出ている。
- 累計と四半期ごとの単独値（JCE-184）は今のまま。決算短信の PDF を直接読むこと（TDnet）は、利用条件を確認するまでしない。
- 英語表示で「未発表」が日本語のまま出ていたのを直した。
- 棒の長さの誤りを直した：数字と棒を1行に並べていたため、長い棒ほど数字の幅に押されて縮み、通期の棒が第3四半期の累計より短く描かれることがあった。数字に専用の列を設け、棒はすべて同じ幅を基準にする。

## JCE-358 次に出る書類と、これから出る有価証券報告書の一覧（2026-12-25）

- 企業ページの開示一覧の上に「次に出る書類」、直近の開示のページに「これから出る有価証券報告書」を、期限ごとに置く。もとは EDINET の書類名に印字された期間と提出日だけ。
- 計算するのは有価証券報告書の提出期限だけ（金融商品取引法 第24条第1項：事業年度経過後3か月以内）。計算値と書き、会社が発表した予定日ではないと明記する。
- 半期報告書の期限は会社の種類で45日と60日に分かれ（第24条の5）、一覧からは見分けられないので期限を出さず、前年の提出日だけを示す。
- 次のときは何も出さない：12か月でない年度、期限を1週間以上過ぎても提出がない（上場廃止や延長）、前年に3か月を超えて提出していた（外国会社など）、最新の書類名に期間がない。
- 決算短信の発表予定日は載せない。取引所の一覧を再配布してよいか確認していないため。
- 提出書類の本文の差分は、書類の本文を保存していないので作れない。本文を読む処理（16番）と一緒に検討する。

## JCE-359 会社の識別番号をそろえ、社名が変わった会社を新しい名前でも見つけられるようにする（2026-12-25）

- EDINETコードと法人番号（JCE-093）を、その後に登録した70社へ同じ方法で付けた（EDINETコードリスト 2026-12-24 現在、証券コードで突合、競合0）。付かない204社は上場廃止などで、リストから確かめられないため空のまま。
- EDINET の登録名が登録中の社名と違う会社が42社あった。登録は「有価証券報告書の提出時点の社名」でそろえているので社名は書き換えず、`src/data/company-identifiers.json` に登録名とその日付を置く。企業ページの社名の下に「EDINETの登録名」として示し、検索でも見つかるようにする。どちらが新しいか、いつ変わったかは書かない（リストにないため）。
- 表記の違い（全角・空白・旧字体）は社名の違いとして扱わない。
- LEI は GLEIF の公開データ（CC0）から、登記の会社法人等番号（法人番号から検査用の1桁を除いた12桁）だけで結ぶ。620社。同じ番号に2件あるものは付けない。名前では結ばない。
- ISIN は取得元の利用条件を確認していないので載せない。証券コードからの計算もしない。
- 更新は `scripts/pipeline/company-identifiers.mjs`（リストの取得は手動のまま）。

## JCE-360 事業別の利益分析：増減と、連結の営業利益までのつながりを棒で示す（2026-12-25）

- **売上高の増減**：同じ有報のセグメント情報にある前期と当期から、前期の合計 → 事業ごとの増減 → 当期の合計を示す。端数や「その他の要因」を足さずに合計が一致する。片方の年度だけにある事業は1本にまとめて示す。条件は JCE-205 と同じ（会計基準・収益の範囲・期間の長さがそろう場合だけ）。
- **事業の利益と連結の営業利益**：事業ごとの利益を足し、同じ期の連結損益計算書の営業利益までの差を1本で示す。差には全社費用や事業間の取引の調整が入りうるが、内訳を登録していないので原因の名前は付けない。セグメントの利益が「営業利益」で、連結の営業利益も登録がある会社だけに出す。経常利益で開示する会社には出さない（足しても営業利益にならない）。
- **設備投資**：セグメント情報に印字がある会社（1,037社）は事業別の表に列を足す。
- JCE-278 で「費用内訳が未登録で、差額を要因と名付けるのは推測になる」として見送ったウォーターフォールは、費用の要因分解のこと。今回は開示された事業別の数字だけで閉じるため、この理由に当たらない。
- 増減は▲と＋で示し、良し悪しは書かない。差が見えるように棒の左端が0でないときは、そう書く。規模の小さい会社は百万円で示す。
- 前期の事業別利益は登録がないため、利益の増減は出さない。

## JCE-361 事業詳細の引用から、ニュース・お知らせのページと文字化けを除く（2026-12-25）

- 不足分の試し取得（5社ずつ、PR #449）で2つの不備が見つかった。(1) `&ldquo;` などの記号が変換されずに表示される。(2) 商品ニュースの一覧や休業案内が「事業」として引用される。
- 記号は元の文字に直す。登録済みの71ページにも同じ変換だけをかけた（文は変えていない）。
- ニュース・トピックス・プレスリリース・ブログの住所にあるページと、題名が「お知らせ」「休業案内」などのページは、日付のある発表であって事業の説明ではないので引用しない。登録済みからも22ページを外した。econavista・mirai-industry・tone は残るページがないため事業詳細なしに戻り、次の取得の対象になる。
- 試し取得で403/429だった4社は再試行しない一覧に加えた。
- 全社の取得（同日、1,613社）で655社を加え、事業詳細のある会社は2,582社になった。使える本文がない810社、公式サイトと確認できない45社は、理由のまま残す。403/429で断られた会社は再試行しない一覧に加えた。
- 取得した本文を点検し、ニュースの1行・クッキーの案内・問い合わせのメールアドレス・404のページも引用から外した。登録済みの145社にも同じ規則をかけ直し、本文が120字に満たなくなったページは表示しない。

## JCE-363 経済指標の週次更新が1か月止まっていた原因を直し、15系列を更新する（2026-12-25）

- 月曜の実行は11月24日の更新のあと一度も通っていなかった。原因は2つ。(1) e-Stat は公表のたびにファイルの番号を変える。有効求人倍率は、古い番号が404になったとき次の候補へ進まず、全体が止まっていた。(2) FRED は、ブラウザを名乗る接続を切る。`curl` と名乗れば応じる。
- 1つの公表元で失敗しても、ほかの系列は更新する。失敗した系列は、登録済みの値と日付のまま残し、実行の記録に警告を出す。全部失敗したときだけ、異常として止める。
- 日次の系列を月平均にするもの（FFレート・ドル円）は、終わっていない月を載せない。途中までの平均は「月平均」ではないため。
- 15系列を2026年12月24日の取得で更新した。検証（`validate-indicator-update.py`）で異常なし。

## JCE-364 財務諸表の読み取りを、単体決算・業種別の行名・繰延資産のある会社に広げる（2026-12-25）

- 財務諸表のない会社を全社読み直したところ（2026-12-24、対象1,516社）、追加できたのは359社で、1,157社は採用できなかった。最新年度の理由は、連結財務諸表がない 527社、販管費の内訳の合計が販管費を超える 223社、売上にあたる行名が違う 152社、繰延資産の分だけ資産の合計が合わない 124社、その他 131社。
- **単体**：財務の売上の範囲が「提出会社単体」の年だけ、提出会社の財務諸表を読む。諸表には `consolidated: false` を付ける。連結の会社に単体の数字を入れることはない。連結・単体の別が財務と食い違えば、整合テストが止める。
- **売上の行**：銀行・保険の経常収益、証券・電気・鉄道などの営業収益、完成工事高、IFRSの収益も候補にする。どれが売上にあたるかは、登録済みの売上と金額が一致することで決める。
- **繰延資産**：行として登録し、流動資産＋固定資産＋繰延資産＝総資産で照合する。
- **販管費の内訳**：注記の費目が重なり合計が販管費を超えるときは、内訳だけを付けない。販管費の合計とほかの行は残す。
- 財務の行（純利益・経常利益・税引前利益）が読めない年は、書き込む前に断る。前回はこれを書き込んだ2社で、整合テストが全体を止めた。
- 計算値の扱い：単体の会社の純利益は当期純利益を使う。銀行・保険の経常収益は売上高として扱わず、売上高で割る指標、フリー・キャッシュ・フロー、回転日数を出さない。学習の問題は「連結」の表を前提にしているので、単体の会社からは出さない。
- 直したあとの全社の読み直しで、1,516社のうち1,298社に追加できた（直す前は359社）。残る218社は、5期の表が百万円で諸表が千円の会社（一致の確認ができない）、特別法上の準備金のある会社、業種独自の行の会社などで、理由は実行の記録に残る。
- 千円より細かい金額のある年は採用しない（1社）。書類は千円か百万円で印字されるので、どの行が正しいかをここでは決められない。

## JCE-365 有報の本文と表を、全社分いちどだけ読み出して手元で調べる（2026-12-25）

- 主要な顧客ごとの売上高、5年間の最高・最低株価、受注残などは、数値の項目としては付いておらず、書類の表にだけある（1,511件の有報の要素を数えて確認）。読み取りの規則は全社の表で試さないと決められない。
- 登録済みの会社が引用している有報だけを、1回で読み出す（`scripts/pipeline/filing-dump.mjs`、`refresh-financials.yml` の `dump_filings`）。結果は実行の成果物に置き、`src/` には何も書かない。新しい書類を探すものではないので、検知の実行は今までどおり1つ。
- 続きのブロックは、Inline XBRL の規則（continuedAt）どおりにつなぐ。文や表の中身は変えない。

## JCE-366 業界の売上高の指数に、経済指標を並べる（24番、2026-12-25）

- 業界ページの「業界の数字」に、業界の売上高の指数と、その業界に対応づけた経済指標の指数を1枚に並べる。指標の値は、業界でいちばん多い決算月までの12か月の平均（計算値）で、5期前を100とする。会計年度と暦年のずれを、そのまま重ねて見せないため。
- 1か月でも観測値が欠ける年があれば、その指標は描かない（補わない）。率（％）と、マイナスになりうる値（業況判断DI、経常収支）は指数にすると意味が変わるので描かない。
- 相関係数や「影響している」という言い方は出さない。並べる理由は対応表の文をそのまま示し、出典を付ける。
- 指数のグラフは線の名前を図の外の凡例に出す。390px では図の中の名前が小さくなり、長い名前は切れていた。

## JCE-367 掲載値を有報のPDFと照合し、充足率とあわせて公開する（2026-12-25）

- 掲載値は EDINET の XBRL から転記し、転記時に XBRL どうしで検算している。同じ読み方の検算では、読み方そのものの誤りは見つからない。そこで、PDF の紙面を文字の位置から読み直す、別の照合を作った（`scripts/quality/accuracy-sample.py`）。転記の処理とコードを共有しない。
- 会計基準・連結か単体か・総資産の規模で層に分け、固定した乱数の種で300社前後を選ぶ。売上高・利益・純利益・総資産・純資産・従業員数の5期分。数値・単位・年度・項目名・連結か単体かがすべて合ったものだけを「一致」とする。読めなかったものは「照合できず」と数え、一致に入れない。
- **測り方**: 読み取りの規則は最初の標本（種 20261225、307社）で直した。同じ標本の結果は甘くなるので公表に使わない。規則を固定してから、別の種（20261226）で選び直した307社の結果を公表する：一致8,154、不一致0、照合できず282。機械が不一致とした5件（松屋フーズの従業員数）は、PDFの印字が掲載値と同じで、隣の行の単位を拾った誤りだったため「照合できず」に入れた。
- 結果と充足率を `/data-quality` に載せる。不一致が0件でも誤りがないことの証明にはならない、と書く。提出から掲載までの時間は測っていないので、測っていないと書く。
- 監査の提案書への対応表は `docs/audit-2026-12-25-response.md`。

## JCE-368 訂正書類が数値を印字していないとき、訂正された元の有報も並べて引用する（2026-12-25）

- 上の照合で見つかった問題。最新期の財務の出典が「訂正有価証券報告書」だけの会社が221社あり、うち207社の書類は総資産を印字していなかった（訂正した箇所だけの数ページの書類）。数値は正しいが、「出典を見る」を開いても確かめられない。
- 訂正書類の XBRL は全体を含むので、最新の正とする扱いは変えない。元の有報を出典に追加し、訂正書類を引用する箇所に並べる。既存の数値・出典・書類番号は変えない（追加だけなので改訂記録は付けない。JCE-223 と同じ）。
- **数値を変えた訂正では並べない。** 元の有報には訂正前の数値が載っているため。両方の PDF を読み、訂正書類には掲載値が無く、元の有報には同じ値があり、違う値が一つも無いものだけを対象にする（`scripts/quality/original-prints.py` → `pipeline/original-prints.json`）。読めないものは変えない。
- 日次の更新には入れない。PDF を読む手順が要るので、照合をやり直すときにまとめて行う。

## JCE-342 市場レイヤー段階1：有報に印字された年間の最高・最低株価（2026-12-25）

- 運営者の残タスク8番。被覆率を先に測った：有報を読めた3,962社のうち**3,901社（98.5%）**で、5期の最高・最低株価を機械で読めた。残りは上場前18、決算年月を読めない25、表がない13、その他5。高いので表示までつなぐ。
- 検査：決算年月の列と数が合い、最新の列がその会社の最新期と一致し、最高が最低以上であること。一つでも外れたら表ごと載せない。株式分割の前後で2つの数字が並ぶ欄は、印字のまま載せて調整しない。
- 「市場」の欄を業績と分けて置く。いまの株価・日次の株価・PER・PBR・利回り・見通しは扱わない。株価を他の計算に使わない。サイトの説明文（企業ページ・このサイトについて・よくある質問）も合わせて直した。
- **業績予想と実績の差は作らない。** 有報に予想は載っておらず、決算短信の予想を再配信できる情報源が無い（TDnet の利用条件が未確認）。条件が確かめられたら段階2とする。

## JCE-369 取引の金額：主要な顧客と政策保有株を有報の表から（2026-12-25）

- 運営者の残タスク19・21番と、監査の指摘 A08（つながりに金額と根拠がない）。文章中の割合は、出資・議決権・株数・簿価が混ざっているので使わない。有報の表だけを読む（`scripts/pipeline/filing-tables.mjs`、元は JCE-365 の読み出し）。
- **主要な顧客**：売上高の10%以上を占める顧客の名前と金額。3,230社を読めた（顧客名あり1,330社・2,223件、「該当なし」と書かれた会社1,900社）。単位が一つに決まり、金額が売上高以下で、少なくとも1社が売上高の8%以上であることを検査する。前期と当期の2つの表が揃わない252社は、どちらの年か決められないので載せない。個人名と見られる顧客は「個人」とする。
- **政策保有株**（特定投資株式）：2,462社・31,143件。銘柄・貸借対照表計上額・前期の額・相互保有の有無。
- 相手の会社のページにも「この会社を主要な顧客に挙げている会社」「この会社の株式を政策保有している会社」として金額を出す。結びつけるのは、正式な社名が「株式会社」の位置まで完全に一致したときだけ。グループ名や旧社名は結びつけない。
- 取引額は掲載し、割合は計算しない（不変条件4の3つの比率に含まれないため）。読めなかったことを0や「なし」と見せない。
- 政策保有株の一覧は、株主の表（JCE-326）と同じく登録の内側に置く。主要な顧客と市場は外側。無料・有料の境界は変えていない。
- 照合：手元のPDF25社分と突き合わせ、株価158件・顧客10件・保有31件がすべて印字と一致した。

## JCE-370 受注高・受注残高を有報の「受注実績」の表から（2026-12-25）

- 運営者の残タスク20番（業界KPI）の第一弾。受注残高は造船・建設・機械・情報サービスで会社を理解する手がかりになり、有報に決まった形で載っている。受注残高の表がある約1,200社のうち1,058社を読めた。
- 検査：表が1つだけであること、当期の列と単位が決まること、区分の和が印字された合計と合うこと、売上高に対して桁が外れていないこと。小計や調整が混ざって和が合わない表は、印字された合計だけを載せる。合計の印字がない会社に合計を作らない。前年比は会社によって「108%」と「8%」の書き方が混ざるので載せない。
- 受注生産をしている事業だけの数字なので、売上高との比率は計算せず、範囲が違うことを欄に書く。
- 照合：PDF 60社分の209行のうち205行が印字と一致。残る4行（2社）は、訂正箇所だけを印字した訂正報告書しか手元の出典になく、照合できなかった。
- **有報の表の出典**：訂正報告書のデータ（XBRL）は全文を持つが、PDFは訂正箇所しか印字しないことがある。4つの表の出典には、元の有報（JCE-368）と訂正報告書を並べて示す。

## JCE-371 財務で探す：数値がない理由を3つに分け、受注残高で探せるようにする（2026-12-25）

- 監査の指摘 A02・E32。「データなし」と一つにまとめると、会社が書いていないのか、このサイトが持っていないのかが分からない。検索結果と、除いた会社の件数の両方で「記載なし」「対象外」「未取得」に分けて示す。分け方はデータの品質のページ（JCE-354・367）と同じ。記録がないものは「未取得」とし、会社のせいにしない。
- 条件と並べ替えに受注残高（JCE-370）を加えた。使うのは印字された合計か、行が1つだけの表の値。行を足して合計を作らない。
- 受注残高は、有報を読んで受注残高にも繰越工事高にも触れていない会社だけを「記載なし」とする。建設業の「次期繰越高」など、別の形で書かれていて読めないものは「未取得」のまま。

## JCE-372 有報の本文を検索する（/filing-search）（2026-12-25）

- 運営者の残タスク16番と、監査の「一次資料の全文検索」。3,880社の有報の5つの項目（事業の内容・経営方針と課題・リスク・経営成績の分析・研究開発）、約61万段落を対象にする。
- **サーバーで検索しない。** Workers は無料プランで（JCE-079・169）、D1 は1つ500MB・1日10万行の書き込みまで。索引を静的なファイル（4,096個、合計53MB）にし、読者のブラウザが必要な分だけ読む。入力した言葉はどこにも送らない。財務で探す（JCE-060）と同じ約束。
- **索引は2文字の組。** 日本語は単語の切れ目がないため。ひらがな2文字の組は、ほぼ全段落にあるので入れない。索引で候補を絞り、表示する前に本文で確かめる。件数は候補の数なので「約」と書く。
- **並びは該当する段落の多い順。** 影響の大きさや優劣ではないことを画面に書く。要約や評価の文は作らず、印字のままの引用と有報へのリンクだけを出す。
- 配信は専用の Worker（`kigyo-filing-text`、静的ファイルだけ）。サイト本体はファイル数の上限に近く、有報の本文は会社ごとに年1回しか変わらない。更新は `refresh-financials.yml` の dump_filings → `filing-text.yml`（実行番号を渡す）。EDINET の鍵を使うのは今までどおり前者だけ。
- 出典: PDL1.0 に沿って、EDINET と編集・加工した主体を画面に書く（docs/source-terms.md）。
- **AIによる要約・調査は入れていない。** 有料のAPIが要り、費用と有料範囲は運営者の決定。引用をそろえる部分（この検索）は、その土台としてそのまま使える。

## JCE-373 企業ネットワークに金額をつける（2026-12-25）

- 運営者の残タスク19番。`/network` で選んだ会社に、有報に金額があるつながりだけを金額つきで並べる: 主要な顧客への売上高（JCE-369）と、政策保有株の貸借対照表計上額。各行に、その有報の決算日を書く。
- **金額のないつながりは「0」ではない。** 有報が金額を書くのは、売上高の10%以上を占める顧客と特定投資株式だけ。画面にそう書き、`/connection-amounts.json` にも行を置かない。
- 線の太さには使わない。金額のある線だけ太くすると、書かれていないだけの取引が小さく見えるため。
- 有報の表が名指しした主要な顧客は、本文から転記した関係に無くても「顧客」の線として足す。政策保有株だけのつながりは線にしない（約1万7千本あり、図が読めなくなる）。金額はすでに線のある相手だけに出し、全件は企業ページの「政策保有株」にある。
- 会社名の一致は JCE-369 と同じ（正式名称の完全一致で、1社に決まるときだけ）。

## JCE-374 提出から反映までの日数と、週次記事の全件一覧を公開する（2026-12-25）

- 監査の A05・G06（更新の速さを示せていない）と A12（記事の集計を再現できない）への対応。
- **日数は改訂記録から計算する。** 有報の取り込みの記録には、書類番号・提出日・反映日が残っている。新しい計測の仕組みは作らない。提出された月ごとに、件数・中央値・7日以内の割合・最長を `/data-quality` に出す。毎日の確認が始まる前（2026年10月まで）の提出分は、まとめて取り込んだもので日々の速さではないため数えない。
- まだ反映していない書類は記録がなく、数えられない。直近の月は短く見えることがあると画面に書く。
- **週次の決算記事には、数えた開示の全件を折りたたみで付ける。** 記事の件数はすべてこの一覧から数え直せる。特集の業界別の表は、対象の全社と値・式・除外の理由を並べたページ（JCE-119）にすでにつながっている。
- 全社の値をまとめたファイルは出さない。利用規約が禁じている丸ごとの複製になる（JCE-356）。

## JCE-375 大株主に前年の所有割合を並べる（2026-12-25）

- 残タスク21番（株主の推移）。1年前の有報の【大株主の状況】を読み、3,614社の株主の表に「前年」の列を足す。前年の一覧にだけある株主は、表の下に名前と割合を並べる。
- **並べるのは所有割合だけ。** 株数は株式分割で変わり、売り買いに見えるため載せない。増減の計算も、買い増し・売却といった言葉も付けない。
- **「一覧になし」は「持っていなかった」ではない。** 有報の一覧は上位のおよそ10名だけなので、画面にそう書く。
- 同じ株主とみなすのは、文字の幅・空白・㈱と株式会社・常任代理人・注の番号だけが違うとき（`src/lib/shareholder-match.ts`）。口座番号や信託口の番号が違えば別の株主とする。同じ名前が1つの表に2行ある場合は、印字の全体が一致する行だけを対応させる。
- 同じ字の旧字体と新字体（證・証、髙・高、﨑・崎、國・国など）も同じとみなす（2026-12-29）。イオンの訂正有報が「野村證券口」を「野村証券口」と書き、11社で同じ株主が「一覧になし」になっていた。島と嶋のように本人が選ぶ別の字は、別の株主のまま。
- 比べる書類は、今年の決算期の350〜380日前に終わる期の有報に限る。決算期を変えた会社などには列を出さない。

## JCE-376 前年の有報から変わった文を見せる（2026-12-25）

- 残タスク15番（開示の変化）。事業の内容・経営方針と課題・リスク・経営成績の分析・研究開発の5つの節を、前年の有報と段落ごとに比べる。3,615社。新しい段落・書き換え・なくなった段落を、両年とも印字のまま出す。
- **要約も評価もしない。** 何が重要かは書かず、件数と原文だけを示す。両年の有報のPDFへつなぐ。
- 数字と日付だけが違う段落は同じと数える。毎年動く年度や金額まで並べると、変わった文が埋もれるため。表は比べない（数値は企業ページにある）。
- 1社あたり中央値39KB、最大459KB。読者が開いたときだけ、全文検索と同じ `kigyo-filing-text`（JCE-372）から読む。全体で約1万2千ファイルで、Workers の上限（2万）に収まる。
- 出典はEDINET（公共データ利用規約1.0）。比較は当サイトの加工であることを画面に書く。

## JCE-377 会社が掲げた目標と実績の表を、有報のまま載せる（2026-12-25）

- 運営者の残タスク21番（中期経営計画と実績）と、監査の「計画と実績の比較」。有報の「経営方針」と「経営成績の分析」には、会社自身が目標・計画と実績を並べた表がある。662社のうち418社の表を、企業ページの「会社が掲げた目標と実績」に載せる。
- **読み替えない。** どの列がどの年の目標かを推測せず、表を丸ごと印字のまま出す。結合セルがあって列の対応が崩れる表（244社）は載せない。達成率は計算せず、達成・未達の判定もしない。
- **ROE・ROA と、株価を使う指標の行は外す。** 不変条件4が、分析レポート以外での表示を認めていないため。会社が自分で掲げた目標でも同じ扱いとし、外した行数と有報へのリンクを示す。運営者が認めれば、読み取りの条件を1か所変えるだけで載せられる。
- 業績予想（決算短信）との比較は作らない。再掲載の許諾がある出典がないため。
- 照合：PDF 62社分の291行が、行の並びまですべて印字と一致した。訂正箇所だけを印字した訂正報告書しか手元になかった27社は照合できていない。

## JCE-378 決算期の変更で12か月でない期を、比べる画面で明記する（2026-12-25）

- 監査の G05。決算期を変えた会社の最新期は、8日間から16か月までばらつく。印字の数値は正しくても、ほかの会社の1年分と並べると小さく（大きく）見える。
- 有報の題名に印字された期間（例: 2025/05/01－2025/12/31）から月数を読む。前の期末との間隔からは推測しない。間隔が広いのは、途中の年の記録がないだけのことがあるため。
- **直前の期末の翌日から始まる期だけを対象にする。** 株式移転でできた持株会社の第1期は、題名が「設立から6か月」でも、数値は前身の会社を引き継いだ1年分のことがある。
- 比較・財務で探す・CSV・「1人あたり売上高」の一覧で、決算期の横に「8か月の決算」と書く。数値は12か月分に換算しない（印字にない数字を作らないため）。並べ替えや集計の定義は変えない。

## JCE-362 英語の画面に残る日本語を、辞書と規則で減らす（2026-12-25）

- 監査の A11 と、運営者の残タスク23番。財務の行名は、もともと延べ95万件の99.9%が英語になっていた。残りの多くは、このところ追加した表（政策保有株・主要な顧客・受注・目標と実績）の社名と見出しだった。
- **社名**は、掲載中の会社と正式名称が完全に一致したときだけ、その会社の有報に書かれた英語名を出す。政策保有株の延べ3万件の約96%がこれで英語になる。掲載のない会社の英語名は作らない。
- **見出しと行名**は、決まった語の組み合わせだけを変換する（「2026年3月期（実績）」「連結売上高（百万円）」「建設事業」）。知らない語が1つでもあれば、印字のまま残す。会社独自の事業名を推測で訳さないため。
- 企業紹介などの文章は、これまでどおり参考訳（JCE-128）で、手で書いたり直したりしない。
- 作業中に見つけた積水化成品の行名の誤り（経常利益の行に、上の行の名前と数字が混じっていた）を、改訂記録を付けて直した。取り込み側にも規則を足した。

## JCE-379 掲載のない上場会社の証拠を、GitHub Actions で集める（2026-12-25）

- 運営者の残タスク27-1・27-2。上場しているのに掲載のない会社が51社ある（EDINETコードリスト、2026-12-24作成）。うち5社はXBRLのない外国会社で、残りの多くは最近の上場。
- EDINETの鍵を使えるのは `refresh-financials.yml` だけなので、そこに手動の入力 `prepare_new`（日付）を足した。その日以降の索引から新しい有報を見つけ、証拠パックを作って成果物に置く。**登録はしない。**
- 登録は今までどおり、成果物を受け取った側で `register-figures.mjs` の検査（XBRLとの照合・スキーマ・整合性）を通してから行う。Actionsに `--register` を置かないという決まり（tests/single-detector.test.ts）は変えない。

## JCE-380 本番のビルドを圧縮ファイルシステムの上で行う（2026-12-25）

- 2026-12-24の公開（#457〜#459）が、書き出しの途中で「No space left on device」になり止まった。1つ前の成功したビルドも、終わった時点の空きは113.4GBのうち5.0GBだった。`next build` は全ページを `.next` と `out` に1組ずつ書く。
- どちらも同じ語の多いテキストなので、チェックアウト先と一時フォルダを zstd で圧縮する1つのファイルシステム（btrfs）に置く。ページの内容も公開の手順も変わらない。
- 手動実行に `build_only` を足した。ビルドと分割だけを行い、何も公開しない。この変更自体をそれで確かめてからマージする。
- 時間の上限は90分から150分にした。成功した直近のビルドは公開まで含めて約60分、止まった回は書き出しだけで64分かかっていた。

## JCE-381 東証の上場廃止日を会社ページに出す（2026-12-25）

- 残タスク27-2（上場が確認できない会社）。日本取引所グループの上場廃止銘柄一覧（2026-12-24取得、281行）と全エントリーを証券コードと名前の両方で照合し、220社の日付を `src/data/tse-delistings.json` に置いた。会社ページの市場名の下に、東京証券取引所での上場廃止日（先の日付なら予定）を1行で出す。
- 掲載中なのに何も書いていなかった会社があった（ソフト99コーポレーション、Sharing Innovations、デジタルハーツHDなど）。状態・数値・市場名は変えない。上場廃止の理由は載せない。
- 名前が一致しない行は付けない（豆蔵デジタルホールディングス。すでに注記に日付がある）。ほかの取引所に上場が残る会社があるので「東京証券取引所では」と限って書く。
- 照合で、日本道路の日付の誤り（10月14日→一覧は10月10日）が見つかり、訂正の記録とともに直した。

## JCE-382 株主・従業員・地域別の売上もPDFと照合し、単位の合わない株数を載せない（2026-12-25）

- JCE-367 の照合は財務の6項目だけだった。同じ標本の選び方と考え方で、大株主・提出会社の従業員の状況・地域別の売上を読む `scripts/quality/accuracy-tables.py` を足した。規則は種20261225の標本で直し、公表は種20261226（307社）で行う：一致4,008、不一致0、照合できず172。
- **見つかった誤り**: 直す前の実行では、メドレーの大株主の株数7件が不一致だった。PDFは6,002,200株、EDINETのXBRLは6,002,200,000。全社（3,883社）を「株数÷割合」と発行済株式総数で突き合わせると、桁の単位で合わない会社がほかに3社（トラース・オン・プロダクト、パワーエックス、太洋物産）あった。どれも書類の側の単位の誤りなので、当方で掛け算して直すことはせず、株数を「—」にして理由を書く。データには届出の値と `sharesConflict` を残す。割合はそのまま載せる。
- 境目は0.15倍未満か7倍超。優先株式や株式分割で2〜3倍ずれる会社（じもとHD、東京鐵鋼など）は単位の誤りではないので対象にしない。`tests/shareholders-data.test.ts` が全社を検査する。
- LIFULL の発行済株式総数は、有報の「134,380千株」が134,380株として入っていた。訂正の記録とともに直した。

## JCE-383 建設業の受注工事高と繰越工事高を載せる（2026-12-25）

- 残タスク20番（業界KPI）の続き。JCE-370 で読めなかった建設業は、受注残高を「次期繰越工事高」として別の形の表に書く。この表がある112社のうち96社を読めた。うち6社は通常の受注実績の表がすでにあるので、90社に加えた。
- **検算が合う表だけを載せる。** 「前期繰越＋受注＝計」「計−完成＝次期繰越」を当期の全行で確かめる。合わない表、当期・単位・合計が決まらない表は載せない。
- **誰の数字かを分ける。** 多くの会社は提出会社だけの数字を印字し、子会社を含まない。画面に「提出会社だけの数字」と書き、「財務で探す」の受注残高には使わない（連結の会社と並べると小さく見えるため）。連結か提出会社か書かれていない表は載せない。
- 外貨や契約変更で直した額が括弧と並ぶときは、翌期に繰り越される額を載せる。
- 照合：90社のPDFの293行のうち285行が印字と一致し、不一致は0。残る8行（3社）は、訂正箇所だけを印字した訂正報告書しか手元の出典になく、照合できなかった。

## JCE-384 新しく上場した8社を、数値だけで登録する（2026-12-25）

- 残タスク27-1・27-2。JCE-379 の手順で、2026年9月15日以降に提出された有報から見つけた8社：オーディオストック（621A）、GROWTH VERSE（710A）、KOMPEITO（618A）、ネイス（589A）、パイフォトニクス（680A、名証）、Skyfall（625A）、ティアフォー（593A）、辻・本郷ITコンサルティング（476A）。
- 数値はすべて有報のXBRLと一致した。解説はなく、状態は `figures-only`。
- **まだ公開しない。** 数値だけの会社の公開は、運営者が3,888社で止めている（JCE-222）。公開するかは運営者が決める。

## JCE-385 有報の年度と違っていた時点を直し、印字の無い売上の年度を補う（2026-12-25）

**見つけたこと**：最新期が16か月より前の会社を調べたところ、Delta-Fly Pharma は2026年3月期の有報を出典にしながら、財務が2022年3月期の1期だけだった。事業収益が「－」と印字された4期を取り込みが落とし、同じ有報の従業員の状況・発行済株式総数にも2022年3月期の日付が付いていた。全社を「出典の書類名に書かれた期末」と照合すると、日付の誤りはほかに2社（ケイファーマ、モダリス）の従業員の状況だけだった。数値は3社とも有報PDFの印字どおりで、違っていたのは時点だけである。

1. **3社の訂正**：Delta-Fly Pharma に2023年3月期〜2026年3月期の4期を有報PDFの印字から加え（事業収益は空欄）、3社の時点を有報の期末に直した。Revision を残す。
2. **Delta-Fly Pharma を印字どおりの空欄の一覧に加える**：空欄が有報の印字「－」そのもので、JCE-212 の条件に当てはまる。すでに公開中の会社の訂正であり、加えないと正しくしたことでページが消える。一覧は17社になる。条件は変えず、一般ルールにもしない。
3. **再発を防ぐ**：有報を読む処理は、期末を登録済みの最新期ではなく書類名から取る（`titlePeriodEnd`）。従業員の状況と発行済株式総数の時点が出典の期末と違えばテストが落ちる（`tests/filing-dates.test.ts`）。

**確かめたこと**：燦ホールディングスは決算期を8月へ変え、2025年4月から2026年8月までの変則決算のため最新期が古い。誤りではない。

## JCE-386 給与・人的資本の訂正を取りこぼさない。出典の書類番号を補う（2026-12-25）

**見つけたこと**：訂正有価証券報告書の自動確認は5期の財務と本文だけを比べ、従業員の状況（従業員数・給与・女性管理職比率・男性育休取得率・賃金の差異）を見ていなかった。従業員の状況だけの訂正は「財務も本文も変わらない」と判定され、記録だけで処理済みになっていた。人的資本の値の出典に訂正が出ている71社・83件の訂正報告書PDFを調べ、値が変わっていた4社を直した。

| 会社 | 項目 | 訂正前 | 訂正後 |
|---|---|---|---|
| 三菱商事 | 男性の育児休業取得率 | 52.6% | 171.7% |
| メルカリ | 男女の賃金の差異 | 29.26% | 69.13% |
| 戸田工業 | 男女の賃金の差異 | 76.1% | 74.2% |
| フレアス | 従業員数（連結／提出会社）、平均年齢、平均勤続年数、平均年間給与 | 761人／728人、44.4歳、5.7年、4,200千円 | 515人／497人、44.1歳、5.8年、4,159千円 |

1. **監査に従業員の状況を加える**：値が変わる訂正は `update-workforce` とし、記録だけで終わらせない。自動では書き換えず、日次更新のプルリクエストに会社名と項目を出す。
2. **「差」を印字した2社の賃金の差異は載せない**：テクニスコ（0.0%、「ジェンダー格差はございません」）とソリトンシステムズ（18.2%、目標は「15%未満」）は、男性に対する女性の賃金の割合ではなく差そのものを印字している。割合として並べると意味が逆になる。換算はせず空欄にする。笑美面（7.0%）も差と思われるが、有報に根拠となる記述が無いため印字のまま残した。
3. **8社の出典にEDINETの書類番号を補う**：トヨタ自動車、ソニーグループ、任天堂、日産自動車、三菱商事、信越化学工業、アドバンテスト、東京エレクトロン。会社サイトの有報PDFを出典にしていて書類番号が無く、本文検索、前年との比較、有報の表の読み取りから漏れていた。提出日がEDINETの記録と一致する書類だけを対応させた。

## JCE-387 財務諸表の行と事業別の売上もPDFと照合し、最新期の財務諸表が無い会社を補う（2026-12-25）

JCE-382 の続き。提案書のゲート G03（精度）で残っていた2つの表を、同じ選び方の308社で照合した。

| 表 | 会社 | 一致 | 不一致 | 照合できず |
|---|---|---|---|---|
| 損益計算書・貸借対照表の各行（最新期） | 292 | 16,655 | 0 | 1,051 |
| 事業別の売上 | 134 | 363 | 0 | 81 |

1. **行の照合**：行の名前と金額の両方が、連結（無い会社は単体）の計算書で合ったときだけ一致とする。販売費及び一般管理費の内訳は注記の値なので数えない。IFRSの会社が費用を△で印字していても、金額が同じなら一致とする。最初の照合で出た不一致は、すべて読み取り側の誤り（前期の欄、単体の計算書、注記番号「※１」が数字につながったもの）で、登録値の誤りは無かった。
2. **見つかった欠け**：最新期の財務諸表だけが無い会社が34社あった（1期前まではある）。営業利益率や比較は最新期の財務諸表を使うので、これらの会社では表示されない。`statement-details.mjs --missing` の対象に加え、無い年度だけを足す。登録済みの年度は置き換えない。照合に通らない会社は、理由を実行記録に残す。

## JCE-388 借入金等明細表を載せる（2026-12-25）

提案書 A03（借入金・返済予定）に当たる。有価証券報告書の「借入金等明細表」を、受注や顧客と同じ仕組み（`filing-tables.mjs`）で読み、企業ページの「借入金と返済の予定」に出す。

1. **載せるもの**：区分ごとの期首・期末残高、平均利率、返済期限、貸借対照表日後5年内の返済予定額。利率と期限は印字のまま。負債の重さを表す比率や判定は作らない。
2. **採用の条件**：行の合計が印字の合計と合い、かつ短期・長期借入金が登録済みの貸借対照表と一致した表だけを採用する。これで単位と、連結・単体の取り違えを同時に確かめる。合わない表は載せず、理由ごとに件数を出す。返済予定の表だけが読めないときは、残高だけを載せる。
3. **対象外**：IFRSの会社は様式が違う注記に書くので、この表は無い。社債は別の明細表にあり、含めない。どちらも「借入が無い」とは表示しない。

## JCE-389 本番の閲覧数の計測を戻す（2026-12-25）

週次の計測で、百科事典の閲覧数が0件になっていた。本番のページに Cloudflare Web Analytics のタグが無かった。トークン（`NEXT_PUBLIC_CF_ANALYTICS_TOKEN`）は Workers Builds の設定にだけあり、公開を `deploy-static.yml` に移したとき（JCE-079）に引き継がれていなかった。

- 同じトークンを `deploy-static.yml` に書く。計測対象のページにそのまま印字される公開値で、秘密ではない。計測の内容は JCE-036・プライバシーポリシーのとおり（Cookieなし・識別子なし）で変えない。
- `tests/deploy-workflow.test.ts` が、サイトの読む公開設定を公開手順がすべて渡しているかを確かめる。
- 止まっていた間の閲覧数は残っていない。11月下旬〜この修正の公開までの数字は「0件」ではなく「計測なし」として扱う。

## JCE-390 経済指標の一覧ページを作り、リンク切れを検査する（2026-12-25）

残タスク27(7)（AdSense で作れる未達項目）の点検で、サイトマップに載る154ページ（企業ページを除く）を本番で確かめた。

- **`/indicators/` が404だった**。サイトマップ・記事一覧・経済指標ダイジェストの3か所から案内していたが、一覧ページが無かった。15指標の最新値・前回値・単位・出典・載せている業界を並べた一覧を作る。値は公表値のままで、見通しや判断は書かない。
- トップと記事一覧に主見出し（h1）が無かったので付けた。トップは見た目を変えず、読み上げと検索エンジン向けにだけ置く。
- `tests/internal-links.test.ts` が、コードに直接書かれた内部リンクの先にページがあることを確かめる。
- ほかの点検項目（索引除外のページがサイトマップに無い、説明文がある、ads.txt）は問題なし。再申請はしない（運営者の指示のまま）。
- 一覧を作って見つけた英語の誤りも直した。実質GDP（日本）の単位「10億円」が「¥10 billion」（10倍）になっていた。正しくは「Billions of yen」。辞書の金額の桁を日本語と突き合わせるテストを加え、ほかに誤りが無いことを確かめた。

## JCE-391 見比べられる社数を、登録なし2社・メール登録5社にする（2026-12-25）

**運営者の決定**（2026-12-25「比較できる社数はメールアドレス登録で増やして」）。監査提案書 A10・L09・E34（基本の比較は匿名で体験できること）にも当たる。

- それまでは比較のページ全体が無料登録の内側にあり、登録しないと1社も並べられなかった。設定の「無料2社・プレミアム3社」は、プレミアムの機能を全員に開いてから（JCE-075）効いていなかった。
- `COMPARE_LIMITS` を `guest: 2` / `registered: 5` に変え、ページのゲートを外した。3社以上のリンクを登録なしで開いた人には、2社を見せて残りの会社名と登録の案内を出す。
- 登録は無料なので、プレミアムプランで社数は増やさない。プランを持つ人は登録済みと同じ5社。価格は変えていない。
- 4・5社はスマートフォンの幅に列で入らないので、その幅では指標ごとに会社を1行ずつ並べる。列のままにする3社までと、パソコンの表示は変えていない。

## JCE-392 有報の注記・明細を、印字のまま会社ページから読めるようにする（2026-12-25）

監査提案書のデータベース候補のうち、有価証券報告書に答えがあるもの（DB009・017・018・021・022・024・025・027・030・032・035・041・043・049・052・061・087・092・096・123・126・127、設備・負債・監査・関係会社など）に当たる。

1. **載せるもの**：社債明細表、IFRSの借入金の注記、財務制限条項、偶発債務、継続企業の前提、減損、引当金、リース、発行済株式の推移、自己株式、配当、主要な設備、設備計画、地域ごとの有形固定資産、関係会社、重要な契約、企業結合、後発事象、監査の状況、監査上の主要な検討事項、役員の報酬、サステナビリティの戦略と指標。
2. **印字のまま載せる**。様式が会社ごとに違う表を1つの型に当てはめると、読み違えても気づけない。文も表も、セルの結合を含めてそのまま出し、数値を抜き出したり足したりしない。良し悪しや重要さの印も付けない。
3. **「無い」を3つに分ける**：有報が「該当事項はありません」と書いた／目印（XBRLの要素）が見つからない／ファイルが無い。見つからないことを「事実が無い」とは表示しない。
4. **載せないもの**：役員の氏名・生年月日・略歴の一覧、大株主の住所。
5. **置き場所**：本文検索と同じ `kigyo-filing-text` の静的ファイル（`notes/<id>.json`、1社約20KB）。読者が開いたときだけ読む。サイト本体の重さとファイル数は変わらない。
6. 本文検索と前年比較に「重要な契約等」を加えた。要素名が新しくなっていて、これまで3,970社中49社しか読めていなかった。
7. 「借入金と返済の予定」（JCE-388）の欄が、会社ページのどのタブにも入っておらず表示されない状態だった。「業績」のタブに入れた。

## JCE-393 「財務で探す」を、財務諸表の分解と前の期からの変化まで広げる（2026-12-25）

運営者の追加提案「プロフェッショナル分析基盤への進化提案」の2章・9章に対応する。

1. **条件に使える数値を11から46に増やした**。利益の構造（粗利率・販管費率・研究開発費率・業界中央値との差）、資本の効率（ROE・ROA・ROCE・総資産回転率・財務レバレッジ）、現金（フリーCF・営業CF÷純利益・設備投資÷減価償却費など）、支払いの余力と回転日数、前の期からの変化、期間と構成（年平均成長率・営業黒字の期数・事業の集中度・決算月）。
2. **不変条件4の変更**：ROE・ROAは分析レポートだけに出すと決めていた（JCE-347）。運営者の指示により、同じ定義のまま「財務で探す」の条件と列にも使う。計算式をその場に示し、良し悪しの言葉は付けない。点数にまとめない。株価を使う指標は、引き続き載せない。
3. **「数字の動きから探す（例）」**：売上高が伸びて営業利益率が下がった、営業利益が増えて営業CFが減った、など8つ。中身は普通の条件なので、数値を変えたり共有したりできる。名前は数字がどう動いたかだけを書く。
4. **計算できない**を、記載なし・対象外・未取得とは別の理由として数える。
5. **回転日数の誤りを直した**。ANAの売上債権の回転日数が0.0日と出ていた（営業未収入金の行を読めておらず、受取手形だけで割っていた）。財務諸表の行に、貸借対照表の行と注記の内訳が並んで入っている会社も約870社あった。次の基準にした。
   - 売掛金・営業未収入金など、取引の中心になる行がなければ計算しない。
   - 合計の行と内訳の行が並ぶときは、合計が内訳の和に等しい場合だけ、合計の行を使う。
   - 読めていない流動資産が、その残高より大きければ計算しない。
   - 分析レポートの回転日数とCCCにも同じ基準がかかる。出せる会社は減る（棚卸資産は2,619社から1,983社）が、部分を全体として見せない。
6. **作らなかったもの**：ROIC・ネットキャッシュ・有利子負債÷EBITDA（借入の行がそろわない会社を「借入なし」と読む恐れがある。JCE-388の借入金等明細表が全社そろってから定義する）、増配年数（複数年の配当がまだない）、価格・数量・為替への分解（開示がある会社だけの話で、推定になる）。

## JCE-394 経済指標を15から33に増やし、2つを比べる画面を作る（2026-12-25）

追加提案の3章・5-1・5-2・5-3・12章（経済データの品質管理）に対応する。

1. **足した18系列**：日銀のAPIから、実質実効為替レート、輸入物価（総平均・石油石炭天然ガス・金属）、輸出物価、企業向けサービス価格、新規の貸出金利、M2、短観DI（大企業非製造業・中小企業製造業）。FRED経由で、米国の国債利回り（10年・2年）、失業率、鉱工業生産、小売売上高、住宅着工、コアPCE物価、WTI原油。どれも公的機関の統計で、週1回の更新と検査（JCE-121）に入る。民間の指数（ISM、S&P、海運指数、商品取引所の価格など）は再配信の許諾がないので入れない。
2. **`/indicators/compare`**：変換（前年同期比・前期比・移動平均・指数・平均からの離れ具合）、時期をずらした相関、相関の移り変わり、業界の売上高の伸びとの並べ見、CSV、条件つきリンク。計算は読者の端末で行い、何を選んだかはどこにも送らない。
3. **誤読を防ぐ決まり**
   - 率・DI・マイナスのある指標は、割り算でなく差で比べる。
   - 相関は月次36、四半期20の観測がなければ計算しない。
   - 前後の期が似る分を割り引いた観測数を出し、95%区間はそれで計算する。少なすぎれば区間を出さない。
   - ずらす時期は期間の前半だけで選び、選ぶのに使っていない後半の値を必ず並べる。
   - 水準どうしの比較では、右上がりの2系列は無関係でも相関が高く出ることを示す。
   - 業界の売上高の伸びは年1回で観測が少ないため、相関係数を出さず、向きが同じだった年の数だけを出す。
4. **縦軸を2本重ねない**。2つの指標は上下に並べ、横の時間軸をそろえる。
5. **限界**：載せている値は、取得時点で最新の値。過去の時点で公表されていた値（速報値）の再現はできない。画面にそう書く。改定前の値は、週次更新のコミットに残る分だけさかのぼれる。

## JCE-395 分析ノート：自分の会社リスト・計算式・メモ（2026-12-25）

追加提案の1章（プロの作業場所）と15章の「比較グループ・計算式・条件の保存」、17章⑤（分析の再現と共有）に対応する。

1. **`/notebook`**：会社を20社まで選び、「財務で探す」と同じ46の数値から8つまでと、自分の計算式5つまでを並べる。中央値（3社以上のとき）、掲載企業や同じ業界の中での位置、2つの数値の散布図、CSV、表のリンク。
2. **保存は端末の中だけ**（localStorage、10冊まで）。メモ（調べたいこと・仮説・支える事実・合わない事実・次に確かめること）は、リンクにもCSVにも入れない。プライバシーポリシーに保存する内容を足した。
3. **計算式は読み取って計算する**。プログラムとしては実行しない。使った数値が1つでも欠けている会社、0で割る会社は「計算できない」とし、0で埋めない。経常収益の会社に、売上高を使う式は当てはめない。
4. **並べられる社数**は、比較（JCE-391）と同じ考え方で、登録なし2社、無料登録で20社。選んだ会社そのものは登録がなくても残る。
5. **位置（下から何%）**は、数値のある会社が20社以上のときだけ出す。良し悪しの順位ではないことを画面に書く。
6. 「いまの数値を確認済みにする」と、あとで新しい期の数値が入った会社を知らせる。
7. **作らないもの**：チームでの共同編集、サーバーへの保存。どちらも利用者の書いた文をサイトが預かることになり、アカウントの範囲と規約の判断がいる。

## JCE-396 分析レポートに「お金の流れの型」と「売上の動きとの差」を加える（2026-12-25）

追加提案の2章（財務の分解）のうち、まだなかった2つ。増益要因・純資産利益率のデュポン分解・増分ROIC・運転資金・事業別の寄与は、JCE-096〜102 ですでにある。

1. **お金の流れの型**：有価証券報告書の経営指標等の表にある、営業・投資・財務の3つのキャッシュ・フローを印字のまま並べ、符号が何を意味するかを文で示す。8つの型に「優良」「危険」などの名前は付けない。同じ型でも理由が違うことを書く。金融業には出さない。
2. **売上の動きとの差**：売上債権・棚卸資産・従業員数の伸びから、売上高の伸びを引いた差。会計上の問題を示すものではないことと、確かめ方（経営者による分析、注記）を添える。前期の3倍を超えた行は、もとの額が小さく率が意味を持たないため出さない。
3. **点数・警告・不正の示唆は作らない**（不変条件4）。
4. **限界**：最新期の財務キャッシュ・フローが登録されている会社はまだ少なく（実装時188社）、1 はその分しか出ない。読み取りが広がれば自動で増える。

## JCE-397 経済の動きから業界・会社へ：有報のリスクに書いている会社の割合（2026-12-25）

追加提案の7章（業界感応度マップと逆引き）に対応する。`/indicators/industries`。

1. **数えるもの**：各社の最新の有価証券報告書の「事業等のリスク」に、為替・原材料・原油・金利・人件費・関税など15の言葉が出てくる会社の数。業界ごとに、その欄を読めた会社の数で割る。分子と分母を必ず並べる。
2. **たどれること**：業界を押すと、本文検索（JCE-372）が同じ言葉・同じ欄・同じ業界で開き、数えた会社と原文が出る。言葉はアドレスの # の後ろで渡し、サーバーには送らない。
3. **感応度とは呼ばない**。書いている割合は、影響の大きさでも向きでもない。円安のように会社によって追い風にも逆風にもなる動きがあるため、「恩恵を受ける業界」の一覧は作らない。画面にもそう書く。
4. **更新**：本文検索を作り直すときに `node scripts/filing-text/topics.mjs --dump <dir>` を実行し、`src/data/filing-topics.json` をコミットする。件数と検索結果がずれないように、同じ読み取りから作る。
5. **限界**：文字の一致で数えるため、「中国」には「中国地方」も入る。表の中は数えない。画面に書いた。

## JCE-398 図を画像で保存する。結果が少ないとき、どの条件が効いているかを示す（2026-12-25）

提案書の C02・C07・E35（図表の持ち出し）、I02（0件の原因）に対応する。

1. **図の保存**：財務で探す・見比べる・指標を比べるの図を、1:1・4:5・9:16・16:9 の SVG と PNG で保存できる。ブラウザの中で描き、何も送らない（`src/lib/figure-image.ts`）。
2. **画像の中に入れるもの**：期間、条件、対象の会社数、計算式、出典、時点、このサイトのアドレス。画像だけが転載されても、何の数値か分かるようにする。
3. **描かないもの**：数値のない会社はゼロとして描かない。見比べるの図では、描いていない会社の名前を書く。2つの指標は別々の目盛りの図に分け、1つの図に2つの目盛りを置かない。
4. **元にする数値**は有価証券報告書と公的統計だけ。EDINET DB の四半期の値は、持ち出しの対象に入れない（JCE-356 と同じ）。会社のロゴと写真も入れない。
5. **0件の原因**：当てはまる会社が10社未満のとき、条件を1つ外すと何社になるかを条件ごとに示し、押すと外れる。
6. **作っていないもの**：外部サイトへの埋め込み部品と、保存した画像への訂正の通知。前者は許可する相手と範囲を運営者が決めてから。後者は、誰が保存したかを記録しない方針のため作れない。画面で、公開前に元のページで確かめるよう書いた。

## JCE-399 数値の定義の一覧、フォロー中の会社の次の書類、検索から有報の本文へ（2026-12-25）

提案書の E13・E17（会計辞書・計算の定義）、I01（決算カレンダー）、L01（商品名から会社）に対応する。

1. **数値の定義**（`/data-quality/metrics`）：財務で探す・分析ノートの46の数値について、計算式・単位・数値を出さない場合・数値がある会社の数を並べる。計算に使う定義の表そのものから作るので、画面と食い違わない。
2. **次に出る書類**：フォロー中の会社だけを「直近の開示」と「お知らせ」に並べる。日付は法定の期限（計算値）か前年の提出日だけで、予定日は推測しない。どの会社をフォローしているかは送らない（全社分の一覧を取り、ブラウザの中で選ぶ）。
3. **検索から本文へ**：会社ページの事業・商品の名前は1,030社分しかない。サイト内検索の下に、同じ言葉で有報の本文（3,702社）を探すリンクを置く。言葉はアドレスの # の後ろで渡す。

## JCE-400 分析レポートに「売上高を100円とすると」を加える（2026-12-25）

提案書の L03（数値の意味を学ぶ）に対応する。売上高100円のうち、売上原価・販管費・営業利益がいくらかを円の整数で示し、その下に純利益を置く。

1. **出す条件**：最新期の損益計算書に4つの行が1つずつ印字され、売上高 − 売上原価 − 販管費 ＝ 営業利益 が端数の範囲で成り立つ会社だけ（3,888社中3,044社）。その他の収益がある会社や、行が読めない会社では出さない。
2. **丸め**：円の整数にし、合計が必ず100になるように、いちばん大きい項目で端数を合わせる。
3. 費用が売上高の3倍を超える会社（創薬など売上がまだ小さい会社）と金融業では出さない。
4. 比率なので、置く場所は分析レポートだけ（不変条件4）。無料・有料の境界は変えない。

## JCE-401 前年の有報と比べて、新しくリスクに書いた会社を全社から探せるようにする（2026-12-25）

追加提案の10章（開示の変化を読む）に対応する。`/indicators/industries` の15の言葉ごとに、前年の「事業等のリスク」には無く今回ある会社と、その逆の会社を並べる。

1. **比べる相手**は、期末がちょうど1年前（340〜400日前）の有報だけ。3,702社のうち3,612社。間が空いた会社は比べない。
2. **文字の有無だけ**を見る。書き方の変更で出入りすることもあるので、リスクが生まれた・なくなったとは書かない。会社の中で何が変わったかは、会社ページの「前年の有報から変わった文」（JCE-376）で原文を読む。
3. 5社（関税）を両年の原文で確かめ、すべて正しかった。
4. 更新のときは `topics.mjs --dump <今年> --previous <前年>` を実行する。

## JCE-402 経済指標の改定を記録し、前回との差を意味のある単位で示す（2026-12-25）

1. **改定の記録**：公表機関が発表済みの値を見直したとき、改定前・改定後・確認日を `src/data/indicators/revisions.json` に足し、指標のページに出す。書くのは検証スクリプト `validate-indicator-update.py` だけで、異常が無いときに限る。同じ日の二重実行では増えない。履歴に残っていた6件（企業物価指数3、米国GDP1、米国雇用者数2）を最初の記録とした。それ以前の改定は分からないため、ページにそう書く。
2. **前回との差**：失業率・金利・短観DIに「前回比◯%」を付けていた（2.0％→2.1％が「+5%」になる）。％の指標はポイントの差、0以下になったことがある残高（経常収支）は額の差、それ以外だけを前回比にする。
3. 指標のページの見出しと説明を英語でも表示する。

## JCE-403 用語に「親子上場」「政策保有株式」を加える（2026-12-25）

提案書 G05。出典は東京証券取引所（投資者の目線・事例集・コーポレートガバナンス・コード2026年7月版）と金融庁（令和7年度 有価証券報告書レビュー）。英語は参考訳の仕組みで作った。

## JCE-404 特集に「ほかの読み方と、言えないこと」を置く（2026-12-25）

追加提案の11章（記事の構造：反対の仮説と限界）に対応する。20本の特集すべてに、同じ数値から考えられる別の説明と、その数値からは言えないことを1つずつ書く（`src/lib/feature-readings.ts`）。指標の性質についての説明だけで、会社についての事実や数値は書かない。特集を足すときに書き忘れるとテストが落ちる。本文と集計の方法は変えていないので、更新日は動かさない（JCE-299）。

## JCE-405 関係会社の区分を、有報の表の見出しどおりに読み直す（2026-12-25）

関係会社の表で「（連結子会社）」などの見出しだけの行を会社として読み、その下の会社の区分を取り違えていた。1つの欄に区分の言葉だけがある行は見出しとして読む。186社を直した（例：キユーピーをアヲハタの親会社に、トヨタ自動車を豊田通商のその他の関係会社に）。会社名・議決権などの文字は変えていない。paraca は前の行の一部が新しい読み取りに無いので、そのまま残した。事業名を見出しにする会社（INPEX、ソフトバンクグループ）の見出し行は、まだ会社の行として残っている。

## JCE-406 営業・投資・財務キャッシュ・フローと期末の現金を、有報の5年の表から入れる（2026-12-25）

「主要な経営指標等の推移」に印字された5年分を転記した（3,746社、約17,000年度）。登録済みの値、キャッシュ・フロー計算書と照合し、後の有報で組み替えられて値が違う年度は入れない。

## JCE-407 有利子負債を明細表の合計から読み、ROIC・純有利子負債・EBITDA倍率を計算する（2026-12-25）

1. **もとの問題**：貸借対照表の借入金の行は、読めていない会社がある。それを足すと「読めていない」が「借入がない」になるため、これまで有利子負債を出していなかった。一方、分析レポートの「増分ROIC」（D2）は、行が無いときに0として計算していた。
2. **読むもの**：「借入金等明細表」と「社債明細表」の合計（期首・期末）。「該当事項はありません」は0とし、貸借対照表に借入金・社債があるのに「該当なし」と読めた会社は使わない。行の合計・印字の合計・貸借対照表が合わない表も使わない。両方が読めた2,835社だけ、企業データの `interestBearingDebt` に入れる。IFRS の会社はこの明細表の様式が無いことが多く、ほとんど対象にならない。
3. **計算するもの**（計算値。式・年度・出典つき。分析レポートと「財務で探す」）：有利子負債、純有利子負債、有利子負債÷EBITDA、有利子負債に対する支払利息、ROIC。リース債務は明細表の合計に入っているので含む。金融業では出さない。
4. **ROIC** は、営業利益 ×（1 − その会社の法人税等 ÷ 税引前利益）÷（純資産＋有利子負債）の期首・期末平均。税の割合が0〜50%の外の年は、一時的な要因が大きいので出さない（2,179社）。
5. **支払利息の割合**は20%以下のときだけ出す。期中に借りて返した会社では、期首・期末の平均で割ると利率にならないため。
6. **D2 を直した**（版を2に上げた）：純有利子負債を明細表の合計から求め、明細表が両方読めない会社では表示しない。

## JCE-408 有報の更新で、事業別の利益・設備投資・研究開発費を失わないようにする（2026-12-25）

新しい有報を取り込むと、事業別の売上の表を作り直すが、同じ注記にある事業別の利益と設備投資は読んでいなかった。そのため12月の更新で11社の事業別の利益が消えた（充足率の棚卸しで見つけた）。3月決算の会社が一斉に更新される6月には、約1,400社で起きるはずだった。

1. 更新と訂正報告書の取り込みは、同じ書類から事業別の利益・設備投資・研究開発費を続けて読む（`withSegmentDetails`）。読めないものは入れず、前の年の値を引き継がない。
2. 消えた11社は、本番の取り込み（`refresh-financials.yml` の `backfill_segment_profit`）で入れ直す。
3. 有利子負債（JCE-407）は全社の読み取りで入れるので、訂正された書類の値は次の読み取りまで外す。

## JCE-409 親会社も上場している会社の一覧（2026-12-25）

提案書 G05（出資の段階と比率）に対応し、`/network/listed-parents` を作る。

1. **載せる関係**：自社の有報の「関係会社の状況」で、上場会社を「親会社」（165組）「その他の関係会社」（342組）と書いているものだけ。大株主の持株割合から親会社かどうかを推し量らない。会社の正式名が掲載企業と完全に一致した場合だけ結ぶ（`entry-named.ts`）。上場廃止になった会社は載せない。
2. **割合**：会社が書いた「議決権の被所有割合」を印字のまま。所有と被所有のどちらか決められない欄は載せず「有報で確認」とする。
3. **並び**は証券コード順。大きさや良し悪しの順にしない。
4. 株主とグループ会社の情報は無料登録で見られる範囲（JCE-326）なので、一覧も同じ扱いにする。件数と説明は誰でも見られる。
5. 関係会社の表を読めていない会社の数を、ページに書く。

## JCE-410 役員の人数・報酬と、監査の費用を会社ページに出す（2026-12-25）

提案書の DB051・052 に対応する。全社の読み取り（有報のデータ）にある数値を `filing-tables` に加え、会社ページの「役員と監査」に出す。

1. **役員の男女別の人数**（3,949社）：印字の女性比率と人数が合う会社だけ。比率を四捨五入せず切り捨てる会社があるので、1ポイント未満の差は認める。
2. **役員の報酬**（3,430社）：区分ごとの人数と総額。会社が独自の区分名を使う会社は、区分の名前をデータから確かめられないため、表ごと載せない。
3. **監査の費用**（3,965社）：監査の仕事と、それ以外の仕事。当期と前期。連結子会社の分を含む合計が、内訳と合う場合だけ。
4. 1人あたりの平均、他社との比較、多い・少ないの評価はしない。区分によって在任した月数が違い、割っても報酬の水準にならないため。

## JCE-411 数値の定義に、版の番号と変更の履歴を付ける（2026-12-25）

提案書 E17 に対応する。「数値の定義」（`/data-quality/metrics`）の各数値に版の番号を出し、計算のしかたを変えた日と内容を残す（`src/lib/metric-changes.ts`）。最初の記録は、売上債権・棚卸資産の回転日数とCCCの訂正（JCE-393）。式の文言を変えて履歴を書き忘れると、テストが落ちる。履歴は公開した定義だけを対象にし、公開前の作り直しは書かない。

## JCE-412 テストでは、会社データをディスクから直接読む（2026-12-25）

CI（PR #469）が、テストの失敗ではなく、マシンの停止で打ち切られた。測ると、全社を読むテストは1つで9〜12GBのメモリを使っており、2つ並ぶと16GBのマシンに収まらない。260MBの会社データを、テスト用の変換処理が原文・変換後のコード・オブジェクトとして同時に持っていたため。`vitest.config.mts` で `src/data` のJSONを直接読むようにし、1.1〜1.5GB、時間は約3分の1になった。読む値は同じで、テストの内容は変えていない。

## JCE-413 半期報告書の売上高を、会社独自の項目名からも読む（2026-12-25）

インフロニア、博報堂DY、Jトラスト、ファンペップは、半期の売上高（営業収益・事業収益など）を会社独自の項目で登録しており、日次更新で毎回「行が見つからない」になっていた。項目名が既知の4つで、印字の見出しが売上高・売上収益・営業収益・事業収益・収益のどれかのときだけ読む。4社とも見出しは空欄だったので、その場合は、同じ項目の「前の通期」の値が登録済みの通期の値と一致するときだけ読み、見出しも通期のものを使う。当てはまる項目が2つあれば読まない。第一生命HDは、連結の売上高にあたる行が読み取り結果になく単体の行しかないので、保留のままにする。

## JCE-414 地域別の有形固定資産を会社ページに出す（2026-12-25）

提案書 G06 に対応する。有報の「地域ごとの情報（有形固定資産）」から、会社の区分のままの地域名と金額を出す（897社）。地域の合計が印字の合計と合う会社だけ。表のない会社は、「90％超が日本にあるので省略」（1,295社）と「国外にはない」（1,220社）の、はっきり書いてある2つだけを文で出す。「重要性が乏しい」「海外の子会社がない」は意味が違うので出さない。割合は計算しない。

同時に、英語表示で「中国」が「Chugoku」（中国地方）になっていた誤りを直した。地域別の売上を載せている328社で出ていた。都道府県のページは地方名を日本語のまま出しているので影響はない。「その他アジア」「アジア（中国を除く）」「欧州・中東・アフリカ」のような組み合わせも英語にし、知らない地名が1つでも入るものは日本語のまま残す。

## JCE-415 設備投資の計画と、監査で重点的に確かめた点を出す（2026-12-25）

提案書の 022（監査）・041（設備計画）に対応する。どちらも各社の最新の有報にある表から読む。

1. **設備の新設計画**（1,543社）：設備の内容・場所・予定の総額・支払済みの額・着手と完了の予定を、会社の行のまま会社ページに出す。円でない金額、1つの欄に2つの金額、数行にまたがる金額が1つでもある会社は、表ごと載せない。一部だけ載せると、それが計画の全部に見えるため。合計や進み具合は計算しない。
2. **監査上の主要な検討事項**（3,951社）：監査法人が付けた表題だけを印字のまま出す。「報告すべき事項はない」と書かれた会社は、そう書く。内容の要約はしない。
3. **会社をまたいだ検索**：`/audit-matters`。表題にある言葉と業界で探せる。こちらで分類は作らない。1つの表題が複数の論点にまたがることが多いため。検索は端末の中で行い、言葉は送らない。並びは証券コード順。「問題があったという意味ではない」と、会社ページと検索の両方に書く。
4. **隠れていた節の修正**：「役員と監査」（JCE-410）と「設備がある地域」（JCE-414）は、会社ページの7つのタブのどれにも入っておらず、作ったのに表示されない状態だった。タブに入れ、会社ページが描く節がすべてどこかのタブに入っていることをテストで確かめる。

## JCE-416 同じ訂正の注意書きを、毎日書き足さない（2026-12-25）

訂正有報の自動処理は、人が対応するまで同じ訂正に毎日出会い、そのたびに同じ注意書きと改訂記録を足していた（KAIHAN、ウインテスト、プリモグローバルHD）。すでに同じ文があれば足さない（`withNotes`）。この3社と、別の理由で同じ文が3つ重なっていたNSK・ナブテスコの重複を1つにまとめた。読者の画面では以前から重複を除いて表示していたので、見え方は変わらない。過去の改訂記録は残す。

## JCE-417 この1年の配当と総額を会社ページに出す（2026-12-25）

提案書 I04（配当・株式数）に対応する。有報の「配当に関する事項」から、基準日がその事業年度に入る配当の、基準日・効力発生日・1株あたりの額・総額を出す。

1. 普通株式の1株あたりの額を足して、登録済みの年間の1株当たり配当額と一致した会社だけ載せる。期の途中の株式分割などで合わない会社は、表ごと載せない。
2. 前の事業年度の分（その期に払われた前期の期末配当）は混ぜない。
3. 配当利回り（株価が要る）、配当性向、多い・少ないの評価は出さない（不変条件4）。

減損損失の内訳（場所・用途・種類・金額）も同じように読めるか試したが、様式がばらばらで、当期の分を確かに読めるのは約980社だった。原文の表は「有報の注記」で見られるので、別の表は作らない。

## JCE-418 発行済株式の数の推移と、その理由を出す（2026-12-25）

提案書 DB024（株式数）に対応する。有報の「発行済株式総数、資本金等の推移」から、時期・増減・変わった後の総数を会社ページに出す（3,607社）。

1. すべての行の増減が次の残高につながり、最後の残高が登録済みの発行済株式総数と合う会社だけ載せる。普通株式とほかの種類の株式が1つの欄に並ぶ会社は載せない。
2. **理由**は、その行が引く注記に会社が書いた言葉（株式分割、自己株式の消却、新株予約権の行使など10種類）から分ける。増えたのに「消却」のように、向きの合わない言葉は採らない。言葉がなければ理由を書かない。数字の形から推し量らない。
3. 1株あたりの数値の調整、希薄化の率、良し悪しの評価は出さない。

## JCE-420 決議による自己株式の取得（自社株買い）を出す（2026-12-25）

提案書 DB030 に対応する。有報の「自己株式の取得等の状況」から、取締役会などの決議ごとに、上限・買う期間・その年度に買った株数と金額を会社ページに出す。

1. 前の年度までの取得、当期の取得、残りの合計が、印字された上限と合う決議だけ載せる。残りを「－」と書く会社は、買った分が上限を超えないことを確かめる。1件でも合わない会社は、その会社のすべてを載せない（一部だけ出すと、それが全部に見える）。
2. 1株あたりの買値は計算しない（株価の代わりになるため。不変条件4）。良し悪しの評価も書かない。

## JCE-421 主な設備と拠点を、帳簿価額の大きい順に出す（2026-12-25）

提案書 DB035 と「どこに何を持っているか」に対応する。有報の「主要な設備の状況」から、拠点の名前と場所・設備の内容・帳簿価額・従業員数を会社ページに出す（2,243社、大きい20件まで。全件数も書く）。

1. 合計が印字された表だけを読む。どの行も内訳の和が合計と合い（端数は内訳の数まで）、全体が登録済みの総資産を超えない会社だけ載せる。1行でも合わない会社は、すべて載せない。
2. 1つの金額や人数が数行にまたがる表、年間賃借料が金額の欄に混じる表は載せない。
3. 帳簿価額は時価ではないことを、画面に書く。

## JCE-419 株主総会の議決の結果を出す（2026-12-25）

提案書 053（議決権行使結果）に対応する。会社が総会のあとに出す臨時報告書（開示府令 第19条第2項第9号の2）から、議案と候補者ごとの賛成・反対の個数、賛成率、可決・否決を会社ページに出す（過去400日、3,452社・3,801総会）。

1. 取り出しは `refresh-financials.yml` の `dump_votes`（手動）、読み取りは `scripts/pipeline/meeting-votes.mjs --dump <dir> --write`。毎日の更新には入れていない。総会の集中する6月末の後に実行する。
2. 総会は、すべての議案に賛否と結果があり、賛成率が賛否の数からありうる値のものだけ載せる。1つでも読めない総会は、その総会をすべて載せない。「N名選任」の人数と候補者の数、議案の番号の連続も照合する（この照合で、候補者の抜けた総会などを除いた）。
3. **あとで訂正された報告は載せない。** 三井物産とオリエンタルチェンは、可決した議案を「否決」と印字し、後日訂正した。賛成が3分の2を超える「否決」も載せない。
4. 株主が出した議案、会社と株主の両方が出した議案には印を付ける。原文が議案の番号の範囲を書いている場合は、それと一致しなければ載せない。
5. 賛成率は会社ごとに計算のしかたが違うため、会社どうしの比較・順位・低い順の一覧は作らない。並びは原文の順のまま。

## JCE-422 銀行の自己資本比率と資産の査定（2026-12-25）

提案書 107（銀行の業種KPI）に対応する。有報の「経営者による分析」に決まった様式で載る2つの表を、印字のまま会社ページに出す（自己資本比率82社、資産の査定73社）。

1. 自己資本比率は、同じ表の自己資本の額とリスク・アセットの額で検算し、合わなければ載せない。国内基準と国際統一基準は必ず名前を付けて示す。
2. 資産の査定は銀行単体の額。複数の銀行を持つ会社は銀行ごとに分け、どの銀行か書かれていなければ載せない。りそなの表は信託勘定だけのもの（35億円）なので載せない（査定の合計が総資産の1%未満の表は使わない）。
3. 順位、安全・危険の言葉、不良債権比率の計算値は出さない。
4. みずほ、九州FGなど様式の違う会社と、生命保険・損害保険（108）は読んでいない。保険は有報に決まった様式の表がない。

## JCE-423 株を5%より多く持つ人の届け出を出す（2026-12-25）

提案書 045（大量保有）に対応する。EDINETの大量保有報告書・変更報告書・その訂正報告書から、届け出た人ごとに一番新しい報告の保有割合を会社ページに出す（過去400日）。

1. 取り出しは `refresh-financials.yml` の `dump_large_holdings`（手動）、読み取りは `scripts/pipeline/large-holdings.mjs --dump <dir> --write`。EDINETが混み合って断ったとき（429）は1分待って取り直し、CSVのない報告はXBRL本体から読む。報告は出たあと変わらないので、前の実行の番号を `large_holdings_previous` に渡すと、足りない分だけを取る。
2. 保有割合は、合計も保有者ごとも、同じ報告の株数で検算し、合わなければ載せない。**一番新しい報告を読めない人は載せない**（古い割合を最新として見せないため）。その件数は画面に出す。
3. 訂正報告書があれば、訂正後の内容を出す。同じグループの会社が別々の名義で届け出ることがあるので、古い報告の筆頭の保有者が新しい報告にも載っていれば、古い報告は出さない。
4. 届け出るのは個人のこともある。住所・生年月日・職業・連絡先は、取り出しの段階で保存しない。名前と割合だけを出す。
5. 株主の情報なので、無料登録の中に置く（JCE-326 と同じ）。並びは提出の新しい順で、割合の順にはしない。取得の目的の採点や、売買の示唆はしない。

## JCE-424 貿易の品目・地域、小売、住宅着工の統計を足す（2026-12-25）

提案書の 100（消費）・101（貿易）・102（建設）に対応し、経済指標を33本から54本にする。

1. 出典は公表元の配布ファイルだけ（e-Stat）。財務省 貿易統計13本、経済産業省 商業動態統計4本、国土交通省 建築着工統計4本。鍵のいるAPIは使わない。毎月の更新と検証は、これまでの指標と同じ処理に載せる。
2. 小売は、金額ではなく公表元の「原指数」を使う。金額は調査の対象が変わった月（2020年3月、2025年1月など）で段差ができ、そのままつなぐと増減を読み違えるため。
3. 季節調整値は使わない。毎年、過去にさかのぼって計算し直されるので、公表後の改定と区別がつかない。単位に「季節調整なし」と書く。
4. 住宅着工の表の右半分は「参考：修正前データ」なので読まない。
5. 半導体等製造装置は、貿易統計が単独で載せ始めた2017年4月から。
6. 見送り: 104（国際比較）は年1回の値で、いまの月・四半期の見せ方に合わない。105（中小企業の景況）は、日銀短観の中小企業製造業で足りる。

## JCE-425 「職場の実態」と働く条件の特集を出す（2026-12-27）

運営者の指示（要件J03、記事テーマ09）と、運営者が用意したしょくばらぼの抽出（2,819社と、追加の133社。2026-12-26時点）による。

1. 取り込みは `scripts/pipeline/import-workplace-facts.mjs`。法人番号を企業データと照合し直し、違えば止める。追加の133社は、いまは上場しておらず企業データに法人番号がないため、金融庁のEDINETコードリスト（2026-12-26付）でEDINETコード・法人番号・名称の3つが一致することを確かめた。値は登録どおりの文字で持つ。職場の項目が1つもない会社を除き、2,647社。
2. 載せないもの: 女性労働者割合（同じ抽出の男女の人数から計算できる1,287社のうち513社で3ポイントを超えて違い、全体と一部の区分が混ざっている）、0時間以下の残業（10社）、中途採用比率と新卒の離職者数（3年分の並び順が抽出から分からない）、36協定の項目（上限であって実績ではない）。
3. 有報に同じ項目があり値が違うときは、有報の値を添える。100%を超える取得率は登録どおりに出し、理由を添える。更新が1年以上前の登録はそう書く。
4. 有報の人的資本と同じ項目を含むため、同じく無料登録の中に置く。出典・更新日・制度の説明は外に出す。
5. 総合点、業界の中央値との並べ、順位は作らない。認定は「有」だけを出し、ないことは取り組みがないことを意味しないと書く。
6. 特集は、更新が1年以内の会社だけを、業界と企業規模で分けた中央値で示す。並びは業界の並び順で、数字の順にしない。離職率は欄がなく、離職者数も16社だけなので扱わない。JCE-390（再申請の前に記事を増やさない）の例外で、運営者の指示による1本。

## JCE-426 旧アドレスのアプリと、会社ページの開く位置を直す（2026-12-27）

運営者の画面で、有報の本文検索が「読み込めませんでした」になった。ホーム画面のアプリが旧アドレス（workers.dev）のままで、本文検索のファイルはそこにないため。

1. 旧アドレスで開いたとき、保存したものがないブラウザは新しいアドレスの同じページへ移す。ホーム画面のアプリと、保存したものがあるブラウザには、案内を出す。Worker で全ページを転送すると1日の上限を使う（JCE-169）ので、ブラウザ側で行う。
2. 旧アドレスから送る引き継ぎのメールは、新しいアドレスのリンクにする。
3. `#governance` のように項目を指して会社ページを開くとき、タブの切り替えが終わってから位置を合わせる。運営者の iPhone の録画では、ページの一番下に着いていた。手元の Chromium では再現していない。

## JCE-427 企業レポートに、軸を変えられるポジショニングマップを入れる（2026-12-27）

運営者の指示による。プレミアムの企業レポートに「業界のポジショニングマップ」の章を足す。

1. **数値と定義は「財務で探す」のものをそのまま使う**（JCE-393、同じ `/screening.json`）。縦軸・横軸とも、そこにある数値から自由に選べる。新しい計算値は作らない。株価を使う指標は、これまでどおり入れない。
2. **対象は、主な産業が同じ掲載企業**。会社が複数の産業に登録されていれば産業を切り替えられ、売上高が3分の1から3倍の会社だけにも絞れる。
3. **よく使う組み合わせ**を押すだけで選べる。その会社に両方の数値があるものだけを出す。財務諸表がこのサイトに未登録で営業利益率を出せない会社（トヨタ自動車など約190社）は純利益率、銀行・保険は売上高を使わない組み合わせから始まる。
4. **外れた値で図をつぶさない**: 軸は中ほど94%の値に合わせ、外の会社は図の端に置いて社数を書く。数値は変えない。売上高・従業員数などは、1目盛りで10倍の目盛りにする。
5. **立ち位置は、大きい順の番目と、中央値より大きいか小さいかだけで述べる**。区画に名前や良し悪しを付けず、2つの数値を合わせた点数も作らない。
6. 数値がない会社は図に置かず、その理由（記載なし・計算できないなど）を書く。両方の数値がある会社が5社に満たなければ図を出さない。
7. 章の中身はほかの章と同じ門（ReportChapterGate）の内側に置き、プレミアムの範囲と価格は変えない。

## JCE-428 財務諸表を読めなかった会社の、様式の違いを読む（2026-12-27、運営者指示「登録を進めて」）

有価証券報告書は手元にあるのに、損益計算書・貸借対照表を登録できていなかった228社（うち9社は最新期だけ）を、有報の行と突き合わせて理由ごとに分けた。**204社・404年分を登録**した（トヨタ、三菱商事、ソニーグループ、NTT、イオン、日立製作所など）。値はすべて有報の印字のまま。推測で埋めた行はない。

**読めるようにした様式**（いずれも、有報の別の印字と一致するときだけ）

- 売上にあたる行の名前が会社独自のもの: 金額が、同じ有報の5期の表の売上と1円まで一致する行を取る。行名は5期の表の印字。
- 5期の表は百万円、財務諸表は千円の会社: 5期の表の5つの値がすべて百万円単位で、財務諸表の値の端数を落としたものに当たるときに一致とみなす。`integrity.ts` の `samePrinted` も同じ規則。同じ単位どうしは、これまでどおり1円も違ってはいけない。
- 段階の間に別の行がある会社: 特別法上の準備金、匿名組合損益分配額、渇水準備金、契約者配当準備金、株式引受権、その他の資本性金融商品など。名前を決めた行の印字額を足して閉じるときだけ通す。名前のない差額は通さない。
- 営業収益が売上高と営業収入の合計の会社: 売上原価は売上高から引いて確かめる。
- IFRSで営業利益を印字しない会社（商社など）: 税引前利益を必須の行とする。営業利益の行は作らないので、営業利益率は出ない。
- 売上がまだない会社: 5期の表も空欄のときだけ、売上の行がなくてよい。

**指標の側**: 営業収益の会社では、売上総利益率を出さない（売上総利益は、その内側の売上高に対する利益のため）。保険収益・保険料等収入・純収益の会社は、銀行の経常収益と同じく売上高として扱わない。

**会社ページの資本金**: 貸借対照表から出しているので、今回の会社にも出る。英語表示は億円の数字に「00M」を付けていて、小数があると桁を誤って読めた（3,970.5億円が ¥3,970.500M）。百万円で書き直した。印字が0の会社では出さない。

**登録しなかった24社**

- 米国基準で明細がタグ付けされていない: キヤノン、コマツ、野村ホールディングス、オリックス、富士フイルムホールディングス、オムロン
- 財務諸表の行が円の単位で付いていない: 三井海洋開発
- 必須の行が読めない: 東京海上ホールディングス、沖縄セルラー電話、サイバーソリューションズ、マクロミル
- 段階や合計が印字の行だけでは閉じない: ジャフコ グループ、石油資源開発、K&Oエナジーグループ、ラクサス・テクノロジーズ、ヤガミ、日本エアーテック、セーラー広告、GMOペイメントゲートウェイ、NISSHA、DMG森精機、ネットプロテクションズホールディングス、バリオセキュア
- 千円より細かい金額がある: コラボス

## JCE-429 プレミアムページを、いまのレポートに合わせて作り直す（2026-12-27、運営者指示）

- 前のページは12月初めの画面のままで、ポジショニングマップ、ROE・ROICなどの順位、年を選ぶ比較を紹介していなかった。レポートの章の順に、本番の画面を撮り直して載せる（ミスミグループ本社、2026年12月27日、`src/assets/premium/SOURCES.md`）。
- **印刷・PDFの紹介は載せない**（運営者指示）。レポートの印刷ボタンはそのまま残す。
- スマホには、スマホ幅で撮った画面を出す。前はパソコンの画面を縮めていたので、字が読めなかった。画像は文字列での埋め込みをやめ、画像ファイルとして読み込む。画面に出ない側の画像は読み込まない。
- 比較表は、記号の列を細くして、条件を項目の下に書く。価格・無料と有料の境界・申し込み先は変えていない。無料体験で読める「この会社の今」の答えは、表で「×」だったのを「一部」に直した（JCE-189のとおり）。
- 章の名前は、レポートの目次と同じであることを `tests/premium-page.test.ts` で確かめる。軸に選べる数値の数は、コードの一覧から数える。
- 本文を英語でも出す。画面の画像は日本語のまま（注記あり）。
- あわせて、マップで名前を出した会社どうしが近いと文字が重なっていたのを、重ならない行へずらすように直した。

## JCE-430 ヘッダーの右端が切れる幅をなくす（2026-12-27）

本番の確認で、右端のメニューのボタンが画面の外へ出る幅が見つかった（日本語・英語の768〜816px、英語の1280〜1312pxと1536〜1584px）。全ページ共通のヘッダーで起きていた。

- 幅が足りないときは検索欄が縮む。ボタンは44pxのまま縮めない。
- 縦向きのタブレット（1024px未満）では「マイページ」をアイコンだけにする（読み上げの名前は残す）。スマホと同じ扱い。
- 日本語以外では、項目名が長いぶん項目の間を詰める。
- 1536px以上で余白と検索欄を広げる指定は外した。中身の幅は最大1280pxで変わらないので、広げた分だけはみ出していた。

## JCE-431 企業タイプ診断の有料プラン（月額390円）の案内を消す（2026-12-27、運営者指示）

診断は2026年11月28日の運営者判断で全機能が無料になり（診断側の CTS-048）、診断側のプランのページも非公開になっている（CTS-049）。百科事典側に、売っていないプランの案内が残っていた。

- `/premium` の「プランの階段」から月額390円の段を外し、無料・月額1,100円・企業と学校の3つにした（JCE-234 の4段を改める）。無料の段に、診断は全機能無料と書いた。
- ヘルプと利用規約は、申し込み・解約の案内先が診断側のプランのページ（いまは404）だった。申し込みは `/premium`、解約と条件は `/tokushoho` に直した。
- 特定商取引法の表記、業界ページの就活の案内、アカウントの表示も合わせた。
- 月額1,100円の価格と、無料・有料の境界は変えていない。以前のプランの購入コードを確かめる処理も残す（登録済みの人の権利を消さない）。
- 企業ページなどの `PremiumGate` にも旧プランの文が残るが、機能を無料で開いている間（JCE-075）は表示されない。

## JCE-433 タブのバーは、上に着くまで動かさない（2026-12-27、運営者指示・実機動画）

運営者指示:「バーがスクロールと同時に動くので、バーが消えるところまでスクロールしても動かない内容にして欲しい。上にスクロールするときは今のままで出てくる形式で」

- 原因: 企業ページのタブのバーはページの途中にある。ヘッダーが隠れるとき、同じ量だけ `transform` で持ち上げていたので、まだ上に着いていないバーがその場から約120px動き、すぐ上のボタンに重なって下に空白ができていた。
- バーは `transform` でなく sticky の `top` で動かす。`top` は上に着いてから効くので、それまでは本文と一緒に流れるだけになる。
- 着いたあと、ヘッダーと一緒に隠れる・上にスクロールすると一緒に出てくる動きは、しきい値も速さも変えていない（JCE-319改のまま）。

## JCE-434 スマホの下のバーは、下スクロールで丸いボタンに縮む（2026-12-27、運営者指示・参考動画）

運営者指示:「下のバーを参考に日本企業百科事典にも構築して欲しい。下スクロールでバーが消えて、動画ではタップすると横にバーが出てきています」。それまでの「下のバーは常に出す」を改める。

- スマホの下のバーを、画面の下に浮いた角の丸いバーにした。項目と名前は変えない（アイコンだけにはしない）。
- 下にスクロールすると、左端の丸いボタン1つに縮む。縮むのも戻るのも、上のバーと同じとき（JCE-319改のしきい値）。
- 丸いボタンを押すと横に伸びて元のバーに戻る。そのあと24px下にスクロールすると、また縮む。ボタンの絵は、いまいる項目（なければ先頭のホーム）。
- 縮んでいる間、隠れた項目はキーボードと読み上げの対象から外す。キーボードで開いたときは、バーの中へ移る。「動きを減らす」の設定では動きをつけない。JavaScriptがなければ、縮まずにバーのまま。
- バーの上に置くもの（閲覧統計の案内・特集の目次・発見の画面の高さ）の空きは `--bottom-nav-space` の1か所で決める。分析訓練の「現在地へ戻る」は、バーと重なっていたので上へずらした。

## JCE-435 事業詳細リンクのない会社の取得範囲をさらに広げる（2026-12-27、運営者指示）

運営者指示:「既にある企業とない企業があるからない企業の分を全部こうちくしてほしい」「残りも続けて構築して」。JCE-432の続き。

- 登録住所が古い scheme / www 形式でしか生きていない会社は、同じホストの https・http・www 有無を試す。別ドメインは試さない。
- 事業ページの候補は、複合パス（business-introduction、jigyo-naiyo 等）と日本語パスも拾い、画像だけの索引リンクは alt・aria-label・title で読む。トップの事業リンクが少ない会社は sitemap も読む。
- 本文は p・li・表のセルに加え、div・span 等に入った本文も引用対象にする。判定の最低量（1ページ120字）と出典分離は変えない。
- 403/429 の会社は再試行しない。推測URLは付けない。公式と確認できない候補は登録しない。

## JCE-436 事業詳細リンクの全社達成へ取得をさらに工夫する（2026-12-27、運営者指示）

運営者指示:「残りも工夫して全社達成を進めて」。JCE-435の続き。残り1,111社（URLあり本文なし666・公式URL未確認296・403/429再試行禁止149）。

- sitemapは、事業URLが見つかるまで子sitemapを読み続ける（ニュース用子sitemapで打ち切らない）。
- 索引ページの子リンク（セグメントページ）は共通パスの探査より先に読む。本文の薄いページはページ上限を消費しない。
- 探査パスに .html 形式と会社概要・会社案内（最後尾）を追加する。meta refresh の同一ホスト内リダイレクトを1回追う。Accept-Language: ja を送る。
- 事業ページが何も取れない単一ページ型の公式サイトは、トップ本文が事業を plainly 語る場合に限りトップ自体を引用する。判定の最低量（1ページ120字）と出典分離は変えない。
- 403/429 の会社は再試行しない。推測URLは付けない。公式と確認できない候補は登録しない。

## JCE-437 事業詳細リンクの残りをさらに埋める（2026-12-27、運営者指示）

運営者指示:「残りも続けて、403は理由付きで残して」。JCE-436の続き。残り781社（公式URL未確認289・本文なし185・403/429再試行禁止150・登録URL到達不可110・未公開等対象外46・その他1）。

- 403/429の150社は理由付きで残す。再試行しない、リンクのみ層は作らない。未公開46社も現行どおり取得対象外とし、公開カバレッジの分母から分けて数える。
- 探査候補が試行上限で後半に届かなかった欠陥を直し、試行上限を引き上げる。PDF等の非HTML候補は事業ページ候補から外す。
- 英語・グローバル入口からは日本語ページへの導線（hreflang・言語切替・/ja/等）を辿り、同一登録ドメイン内の別サブドメイン（ir.→www.等）の事業ページも候補にする。別ホストで得たページも会社名確認を通らない限り登録しない。
- 長い事業説明段落は文単位で引用し、丸ごと捨てない。判定の最低量（1ページ120字）と出典分離は変えない。
- 公式URL未確認のうち、自社ホスト配下の公式PDFが既存データにある25社を候補に追加する。登録URL到達不可で別公式ホストが確認できる会社は、override候補として会社名確認付きで差し替える。
- robots.txtのUser-agentグループ解釈と自社UA照合を修正し、ボット宛てDisallowを尊重する。

## JCE-438 操作する部品を Liquid Glass に統一する（2026-12-27、運営者指示）

運営者指示:「バーの部分をLiquid GlassのUIに変更」と、優先度A〜Cの部品の一覧。

- 素材は `src/app/globals.css` の共通クラスだけで作る: `glass-bar`（ページの上に浮くバー）、`glass-panel`（開く板）、`glass-card`（ページに置く板。後ろに何もないのでぼかしは使わない）、`glass-button`、`glass-rim`（縁と影だけ）、`glass-seg`（切り替え）、`glass-switch`（オン・オフ）。色はどの配色でもその配色のカード・ヘッダーの色を使う。
- ガラスは操作する層に限る。数字と本文の面は不透明のままにし、主要数値は縁と影だけをガラス質にする。
- ヘッダーは浮くカプセルにする。高さ（`--header-height`）は変えず、スクロールすると表面だけが縮んで濃くなる。ヘッダーと検索欄のガラスは `::before` に置く。ぼかした要素の中から開く板は、後ろのページをぼかせないため。
- 企業ページのタブのバーはヘッダーの下に 8px あけて浮く（`--top-bar-gap`）。JCE-433 の動き（着くまで動かない）は変えない。
- 登録カードの後ろのぼかした形は CSS の飾りで、数字を含まない。文言・価格・公開範囲は変えない。
- 「透明度を下げる」「コントラストを上げる」の設定と、ぼかしに対応しないブラウザでは、不透明な面に戻す。
- このサイトにはトーストと、図の上に浮くツールチップがない。同じ役割の、オフラインのお知らせと、図の下に出る数値の表示に当てた。

## JCE-439 事業詳細リンクを登録可能な全社まで埋める（2026-12-27、運営者指示）

運営者指示:「全社登録したら報告して」。JCE-437の続き。残り655社（公式URL未確認266・403/429再試行禁止151・登録URL到達不可107・本文なし84・未公開等対象外46・その他1）。

- 403/429の151社は理由付きで残す。再試行しない。未公開等46社と、未公開のため取得対象にならない18社も現行どおり対象外とする。
- 公式URL未確認266社全社に、証拠付きの公式URL候補を追加する（有報の公告掲載URL153・決算短信表紙URL欄79・有報本文のホームページ言及32・既存データ1・gBizINFO1）。推測URLは入れない。公式サイトであることは取得時の会社名確認で判定する。
- 登録URL到達不可のうち代替公式ホストが確認できた13社をoverride候補にする。残りは同一URLの再試行で判定する。
- 本文抽出を補強する: 埋め込みJSON（__NEXT_DATA__等）の本文、事業紹介PDFの限定対応、sitemap候補スコアリング、日本語入口・frame等の候補発見。最低120字・会社名確認・原文引用・robots.txt遵守・403/429即停止は変えない。

## JCE-440 事業詳細リンク残りの再取得と取得予算（2026-12-27、運営者指示）

運営者指示:「全社登録したら報告して」の続き。JCE-439取得で215社追加し3,538社。残り440社（403/429停止159・未公開等64・登録可能217）。

- 到達不可100社のうち代替公式ホストが証拠付きで確認できた11社をoverride候補にする。残り89社は公式宣言URLが同一ホストのみで、遮断・タイムアウト等の疑いが大半のため同一URLで再判定する。
- 会社名確認を正す: 全角英名のNFKC化、英名頭字語・特徴的トークンのホスト照合、一次情報候補（有報公告URL・短信表紙等＋法人番号）は同一登録ドメイン内で照合を省略する。別ドメインへリダイレクトする候補は見送り続ける。
- 不正URLで取得全体が落ちないようにし、1社あたり90秒・96リクエストの予算を設ける（超過はdiag記録して次へ）。途中403/429はblockedとして記録し再試行禁止リストに載せる。
- 最低120字・原文引用・robots.txt遵守・403/429即停止は変えない。

## JCE-441 分析ノートを調査の作業場所にし、財務指標と検索条件を増やす（2026-12-27、運営者指示）

運営者の「優先的に反映すべき改善項目」のうち、分析ノート・財務分析・財務スクリーナー・出力の不足分。

- **保存した資料**: 「ノートに保存」で、財務で探す・見比べる・指標を比べるの画面と、有報の本文の一節を分析ノートに入れられる。残すのは題名・そのとき出ていた内容（文字）・同じ条件で開くアドレス・出典・保存日。仮説を「支える／合わない／未定」を読者が自分で付ける。アドレスはこのサイトの中か EDINET の書類だけを受け付け、他人から届いたノートのリンクが外へ誘導できないようにする。企業ページには「調査に追加」を置く。
- **共有**: これまでの「メモはリンクに入らない」は、表だけのリンクで守る。メモと資料も渡したいときのリンクを別のボタンに分ける。どちらも `#` の後ろに入るので、サーバーには送られない。
- **Excel**: `.xlsx` は圧縮しない zip に XML を入れて、ブラウザの中で作る（`src/lib/xlsx.ts`、ライブラリなし）。文字は文字として書き、式として動かない。PDF は印刷の画面から保存する。四半期（EDINET DB）の数値は、これまでどおりどの出力にも入れない。
- **指標16個**: 原価率・広告宣伝費率・EBITDA とマージン・税負担率・減損・資産売却益と為替差益の税引前利益に対する比率・投下資本回転率・当座比率・運転資本と売上高比・フリーCFの5年累計・純利益率の10年のばらつきと自社平均との差・10年で最も大きかった減収。すべて計算値で、式を画面に出し、入力の行が印字されていなければ出さない。複数年の指標は、会計基準・売上高の行の名前・集計範囲・12か月の間隔がそろう年だけで計算する。
- **検索条件**: 同じ主業種の中での位置（数値のある会社が20社以上の業界だけ）、読者の計算式、有報の提出日、最新期が訂正報告書による会社。計算式の読み取りは `src/lib/formula.ts` に移し、ノートと検索で同じものを使う。
- **作らないもの**: 資本コスト・EVA・PER など株価が要るもの、総合点、「不正の疑い」の判定（不変条件4）。人件費率は、人件費の合計を印字しない会社がほとんどなので出さない。配当と自己株式の支払額は、財務諸表の読み取りにまだ行がないため、還元カバー率は出さない。

## JCE-442 経済指標を2000年まで延ばし、会社の業績と並べる（2026-12-27、運営者指示）

運営者の「優先的に反映すべき改善項目」のうち、経済指標の長期時系列と、指標と企業財務の統合分析。

- **期間**: 直近10年から、2000年1月以降（統計の開始がそれより遅いものは開始から）に変える。景気後退期を3回以上含み、会社の長期推移（最長15期）と並べられる長さにするため。貿易統計は、公表元の年別ファイルがある2009年から。鉱工業指数は現行基準の2018年から（基準の違う指数はつながない、JCE-107）。
- **消費者物価指数**: 総務省が自ら2020年基準につないだ長期時系列に替える。公表値は小数1桁なので、これまでの3桁の値は1桁になった。値の改定ではなく、出典ファイルの変更である。
- **25系列を追加**（計79）: 名目GDP・デフレーター・民間消費・設備投資・公共投資・機械受注・景気動向指数（一致・先行）・消費者態度指数・銀行貸出・10年国債利回り、米国の求人・失業保険・時給・設備稼働率・耐久財・実質消費・新築住宅・実質金利・期待インフレ・長短金利差、ユーロ圏のGDPと物価、OECD景気先行指数（中国・G7）。
- **入れないもの**: ISM・PMI・ケースシラー・社債スプレッドは、権利者が再配布を認めていない。ユーロ圏の失業率・鉱工業生産、中国の物価・鉱工業生産は、取得先の更新が止まっている。公表予定日は写さず、公表元のカレンダーへ案内する。
- **景気後退期の帯**: 日本は内閣府の景気基準日付、米国はNBERの日付（FREDのUSREC）。日付が決まっていない最近の期間は「後退期でない」とは書かない。
- **指標を比べる**: 6か月平均、24か月までのずれ、散布図と回帰直線、2つの説明変数の重回帰、平均が最も変わった境目、指標どうしの相関の一覧を足す。どれも観測数を示し、因果関係とは書かない。
- **会社の業績と並べる**（`/indicators/company`）: 会社の事業年度（または3・6・12か月前まで）の12か月で指標を平均し、前の12か月からの変化を、売上高の前期比・利益率の前年差と並べる。会計基準・集計範囲・決算期が変わった年は比べない。10年分に満たなければ相関を計算せず、表だけを出す。会社の数字は `/company-years/{n}.json` を1つだけ読み、選んだ会社はどこにも送らない。
- **検証**: `validate-indicator-update.py` は2000年以降の値が消えたら止まる。系列を足すときは、これまでどおり人が確かめてコミットする。

## JCE-443 業界の中で会社を比べるページ（2026-12-27、運営者指示）

運営者の「優先的に反映すべき改善項目」のうち、業界・競合の多変量比較の不足分。`/industries/compare`。

- **数字の散らばり**: 主業種がその業界の会社の最新期で、第1四分位・中央値・第3四分位を出す。数字のある会社数と業界の会社数を必ず並べ、8社未満なら出さない。もう1つの業界と並べられる。
- **順位と構成比の変化**: 2つの年度の間、会計基準・集計範囲・決算期が変わらなかった会社だけを比べ、外した会社の数を書く。構成比は「比べた会社の中での割合」で、市場シェアとは呼ばない。寄与は、その会社の増減 ÷ 前の年度の合計。
- **減収からの回復**: 選んだ年度に減収だった会社が、前の年度の売上高に戻るまでの年数。途中で基準が変わった会社は「不明」とし、「戻っていない」に数えない。景気耐性の点数や順位にはしない。
- **年度**: 4月から翌年3月までに終わる決算。最も会社の多い年度の3割に満たない年度は選択肢に出さない（最新の年度は、早く締まる数社だけになるため）。
- **2つの数字で並べる図**: 分析レポートのポジショニングマップをそのまま使う。無料と有料の境界は変えず、同じプレミアムの枠に入れる。
- 会社の数字は `/industry-years/{業界}.json` を1つだけ読む。選んだ条件はどこにも送らない。

## JCE-444 プロ表示・調査パネル・記事のデータ（2026-12-27、運営者指示）

- **プロ表示**は設定で選ぶ（`user-settings.professional`、初期値はオフ）。料金やプランとは無関係で、無料と有料の境界は変えない。
  - 分析訓練・1問・予測・診断の案内（`data-learning`）を隠す。隠すのは学習と案内だけで、事実・出典・注記は隠さない。
  - 幅768px以上では基準の文字を87.5%にして一度に見える量を増やす。スマートフォンでは変えない（押せる大きさを保つため）。印刷も変えない。
  - 最初の描画の前に `data-pro` を付け、隠す部分が一瞬見えることを防ぐ。
- **調査パネル**: 調査中の会社の固定（30社まで、この端末だけ）、最近見た会社、開いている画面の表のコピー、画面にある一次資料へのリンク、主な道具への移動。広い画面では本文の横に並ぶ。
  - 表のコピーは画面に見えている言語の文字をそのまま写す。結合したセルは先頭だけに文字を入れ、数字が見出しの列からずれないようにする。
  - 一次資料は配信元のホスト名で判定する（EDINET・政府・日本銀行・FRED・JPX）。
- **キー**: `/` 検索、`P` パネル、`A` 会社の固定、`G`→文字で移動。入力欄・ダイアログの中と、Ctrl・Alt・⌘ との組み合わせでは何もしない。
- **記事と特集の図**: 「この図のデータを使う」から CSV・Excel・画像・分析ノートへ。注記（期間・対象・計算式）と記事のアドレスを必ず付ける。

## JCE-445 分析ノートをアカウントに保存し、同意した分だけ共有する（2026-12-27、運営者決定）

運営者の決定「ノートをサーバーに置いて共有：置く。ただし本人の同意がある場合のみ共有し、初期は非公開」。

- **保存は本人がオンにしてから**: ノートには自由に書いた文章が入るため、フォローや学習の記録（JCE-174〜276）と違い、ログインしただけでは送らない。端末ごとに「アカウントに保存する」を押す。
- **範囲**: 保存と共有は、ほかの控えと同じくプランが有効な間（どちらのプランでも）。料金と、これまでの無料の範囲は変えない。自分のノートを読む・消す・共有をやめることは、プランが終わってもできる。共有リンクは誰でも無料で開ける。
- **共有は写し**: ノートごとに範囲（表だけ／メモと資料も）を選び、同意した時点の写しを別の表に置く。あとの変更は、もう一度同意するまで公開しない。写しに持ち主の情報は入れず、確認した決算期も外す。同意の日時はサーバーが付ける。
- **リンク**: 256ビットの乱数を `#` のあとに置く。ページを開いただけではサーバーの記録や計測に載らない。開いた画面には、読者が書いたもので当サイトの見解や投資の助言ではないと書く。
- **書いたものを消さない**: 端末は、最後に合わせた版の番号と内容の印だけを覚える。片方だけが変わっていればそちらを使い、両方で変わっていれば両方残す（端末側を「（この端末の版）」という別のノートにする）。サーバーは、元にした版の番号が合うときだけ書き換える。
- **通信を減らす**: 変わったノートだけを送り、受け取るのも版が違うものだけ。入力が8秒止まってから送る。
- **まるごと消したとき**: アカウントの控えがすべてなくなっていたら、ほかの端末は保存を止めるだけで、端末のノートは消さない。
- **消える時**: 登録の削除、「アカウントの控えと共有を消す」、ノートの削除（共有も）。設定にノートの一括消去はない。
- **共有を運営者が止めるとき**: リンクの `#s=` のあとを使い、D1（kigyo-push）で `DELETE FROM notebook_shares WHERE token = ?`。
- **本番の表**: `migrations/0015_account_notebooks.sql` は、公開の前に2つの表だけを本番に作った（2026-12-27。`migrations apply` は使わない。`docs/recovery.md`）。

## JCE-446 特許・補助金（gBizINFO）（2026-12-28、運営者指示）

- 企業ページに「特許と補助金」節を追加する。出典は「Gビズインフォ」（経済産業省）の政府公表データで、有報・企業公表と出典クラスを分離し、出典・取得日・加工の旨を明記する。
- 特許は全件を保存・表示せず、件数・出願年別件数・FI分類上位・直近の登録特許に集計する。商標・意匠は件数だけ分けて書く。年1回程度の更新・部分収録で保有特許の全件ではないことを明示し、件数で会社を格付けしない。
- 補助金は採択日・補助金名・金額・府省名を表示する。金額は採択時点のもので受領額とは限らないこと、収録は提供のある府省分だけであることを注記する。記録のない会社には節自体を出さない（「なし」と書かない）。
- 取得は法人番号のある公開企業を証券コード順に段階取得する（`scripts/pipeline/external/gbiz-patent-subsidy.py`、再実行で続きから）。403/429で全体を止め、再試行しない。補助金は週次〜月次の差分、特許は年次更新を目安とする。
- 無料登録の内側（職場の実態と同じ詳細層）。無料と有料の境界は変えない。

## JCE-447 表彰・届出認定・国の調達（gBizINFO）（2026-12-28、運営者がキーを登録）

- 企業ページに「表彰・認定・国の調達」節を追加する。出典は「Gビズインフォ」（経済産業省）。特許と補助金（JCE-446）は別の取得で、触れない。
- 取得は一括ファイル（JCE-324の経路）。2026-12-28 に初めて実物を受け取り、フォームの応答と3種類の列名を確認した。セッションは要らない。キーが拒まれると、200でフォームの画面が返る。登録された値の前後に空白があったため、送る前に除く。
- 会社との対応は法人番号だけで決める。Gビズインフォ側の会社名が違うとき（商号変更など28社）は、その名前を添えて表示する。
- 同じ表彰・届出は1行にまとめて年を並べる。日付がなく「部門」に年があるものは、その年を使う。どちらも無ければ「年の記載なし」。名称が空の行は載せない。
- 調達は件数・年別・発注元と、新しい順・価格の大きい順の一部を印字のまま出す。単価契約や連名の契約が同じ欄に入っているため、金額の合計は出さない。件数で会社に順位を付けない。
- 記録のない会社には節を出さない（「なし」と書かない）。無料登録の内側（JCE-446と同じ）。無料と有料の境界は変えない。
- 更新は `.github/workflows/gbizinfo.yml` を手動で実行する（定期実行の Actions は EDINET の検知1つだけという決まりを変えない）。変わったときだけPRを出す。一致した会社が少なすぎるファイルは書き出さない。
- 実測（2026-12-28）: 表彰1,206社・3,292行、届出認定1,111社・2,786行、調達865社・26,690行、いずれかがある会社1,988社。

## JCE-448 取得から公開までを、人もAIも介さずに動かす（2026-12-28、運営者指示）

運営者指示「情報の取得から全てのエコシステムをシステムで動くようにして、AIが干渉しなくても財務データを取り込めるように」。JCE-024（人がマージする）と JCE-058（変数を入れたときだけ自動）を変える。全体の表は `docs/automation-map.md`。

- **マージ**: 照合に通った更新は自動でマージし、公開まで進める。条件は、財務なら `auto-merge-gate.mjs`、どの更新も「書いてよいファイルだけ」「会社数が3%を超えて減っていない」「型検査と全テストの合格」。テストした、その commit だけをマージする。`AUTO_MERGE_FINANCIALS=0` で止まる。
- **公開**: ワークフローの権限で行ったマージは、GitHubの仕様で公開のワークフローを起動しない。マージの直後に名指しで起動する。
- **起点は1つのまま**: 定期実行は `refresh-financials.yml` だけ（JCE-018）。EDINETを使う他の項目は同じファイルのジョブに、使わないものは別ファイルのままここから起動する。
- **公式サイトの読み取り**は GitHub の実行環境へ移す。読んでいない会社・読めなかった会社は登録済みのまま。一度でも403・429を返したサイトには行かない。
- **1つの失敗で全体を止めない**。失敗した項目は前のままにし、名前を挙げて知らせる。
- **赤い実行は、前回の記録になかった問題だけ**。毎日同じ保留で赤くなり、新しい失敗が見分けられなかった。
- **訂正の自動適用**（JCE-106）が書いた注記の変更は、ゲートが認める。状態（公開・要確認）の変更は、これまでどおり人が見る。更新に含まれない会社の訂正は、その更新を止めない。

取り込みの保留を、有報に印字された事実だけで解ける場合に限って規則で解く:

- **遡及修正**: 重なる年度のうち1年以上がすべて一致し、会計基準・連結の範囲・行の名前が同じで、どちらの値も数字のとき、新しい有報の値に替える。前の値は、その年度の注記と改訂記録に残す。それ以外は保留のまま。
- **変則決算**: 有報の期間の月数が日付と一致するとき、「決算期の変更により、…からの Nか月間です。」と注記して取り込む。
- **連結の開始**: 登録がすべて単体で、有報の年度が新しい年だけのとき、「連結（…より連結財務諸表を作成）」と範囲を書いて加える。
- **半期の売上の行**: 行の名前で決まらないとき、前年同期の値ではなく「前年度の値」が、登録済みの前年度の売上と円単位で一致する行を売上とする。候補が複数あれば半期の値も同じときだけ。

**システムだけでは完結しないもの**は `docs/automation-map.md` に理由とともに書く（EDINETコードリスト、新規上場の登録と説明文、産業の判断、英語の参考訳、規則で決められない食い違い）。

www から本体への転送と http から https への転送（JCE-272 で見つかった不具合）は、2026-12-28 に Cloudflare の設定で直した。

## JCE-449 産業の見通し：経済指標と業界の業績から、過去で確かめた見積もりを出す（2026-12-28、運営者指示）

運営者指示「経済指標のデータを他のデータと組み合わせて分析を可能にし、産業の予測や、過去の動きから今後の動向を分析できるように」。推計を載せない決まり（不変条件1・4）に、この1ページだけの例外を置く。

- **対象は業界の中央値だけ**。個別の会社の業績、株価、良し悪しは見積もらない。会社ページ・会社の比較・順位には使わない。
- **方法**: 3月決算の会社の売上高の伸びの中央値（業界×年度）と、各指標の12か月平均の前年からの変化で、指標ごとに直線を引き、全指標の答えを単純に平均する。
- **過去に戻って確かめる**: 各年度を、それより前の年度と、同じ時期までに出ている指標だけで見積もり、実績と並べる。外れの平均を見積もりの幅にする。
- **役に立たなければ使わない**: 業界ごと、または全業界を合わせて「それまでの平均」より外れが小さくならないとき、指標を使わず平均を置き、そう書く。
- **実測（2026-12-28）**: 売上高の伸びは、19業界の外れの平均の合計が96.5→69.5に縮んだ。16業界で指標が役に立ち、半導体・不動産・通信では立たなかった。利益率の前年差は12.3→13.6と悪くなったため、全業界で指標を使わない。1つの指標を選ぶ方法は、平均する方法より外れた。
- **組み合わせるデータ**: 有報（年度）、半期報告書（今年度の上半期の実績）、公的統計75件、有報の「事業等のリスク」の記載。上半期の実績が見積もりから離れているときは、そう書く。
- **読者が動かせるもの**: 業界、売上か利益率か、指標、仮に動く幅。過去の関係の傾きに95%の幅を付け、幅が0をまたぐときは向きも言えないと書く。
- **書いておく限界**: 検証は5〜6年分でコロナ禍を含む。改定後の指標を使っている。方法は同じ過去の年度で選んだ。いま掲載している会社だけが対象。
- 数字は公開のたびに計算し直し、保存しない。無料で出す（無料と有料の境界は変えない）。

## JCE-450 表示単位が千円から百万円に変わっただけの年度は、遡及修正として止めない（2026-12-28）

新しい有報の5年表で、ある年度の金額がすべて百万円単位になり、そのどれもが登録済みの千円単位の値を切り捨て・四捨五入したものと一致するとき、同じ数字とみなし、登録済みの細かい値を残す。1項目でも合わなければこれまでどおり止める。止めるときの理由には、登録値と新しい値を並べて書く。

会社が管理する信託・ファンドの有報（特定有価証券、府令コード030）は、会社の証券コードで提出されていても会社の有報として扱わない（クレディセゾンの2026年5月期が該当するとみて除いた。試走で確かめる）。

最初の無人実行（2026-12-28）で見つかった2つも直した。自動マージ前の全テストは、EDINETの鍵と保存先を渡さずに走らせる。学習トラックの卒業演習は、名指しの種類で既出の会社を出すより先に、代わりの種類で初めての会社を選ぶ（新しい有報で問題の数が減ると、既出の会社が混ざった）。

## JCE-451 財務諸表のない24社のうち16社を読めるようにし、IFRSの年度に混じった日本基準の行を直す（2026-12-28）

JCE-428 で残した24社の有報を、XBRLの要素名と印字を並べて読み直した。**16社・30年分を登録**した。推測で埋めた行はない。

**読めるようにした様式**（どれも、有報が印字した別の値と合うときだけ）

- 段階の間に名前のある行がある: 受注損失引当金の戻入・繰入（日本エアーテック）、探鉱費（石油資源開発）、供給販売費（K&Oエナジーグループ）。差引売上総利益を印字する会社（ジャフコ、ラクサス、ヤガミ）は、販管費をその行から引いて確かめる。
- 売上にあたる行: 総売上高の下に収益を印字し、原価を収益から引く会社（セーラー広告）。電気通信事業と附帯事業の営業収益の合計が5年表だけにある会社（沖縄セルラー電話）。営業収益合計に独自の要素名を付けた会社（ネットプロテクションズ）。
- 非支配持分に帰属する利益の符号が逆に付いている会社（NISSHA、GMOペイメントゲートウェイ）: 逆にしたときだけ当期利益の内訳が閉じる場合に直す。印字も正の数。
- 5年表の税引前利益が非継続事業を含む会社（DMG森精機）: 当期利益で閉じることを確かめる。税は継続事業の分だけなので、税負担率とROICは出さない。
- 販管費の内訳だけ単位が誤っている会社（コラボス）: 内訳を載せず、合計は残す。
- 単体で日本基準とIFRSの両方の財務諸表を載せる会社（サイバーソリューションズ、バリオセキュア）: IFRSの行だけを読む。
- 継続事業の分だけで親会社の持分を印字する会社（マクロミル）: 登録済みの純利益と一致するとき。

**登録済みの誤りを直した2社**（この読み直しで見つかった。IFRSの年度に、同じ有報の日本基準の表の行が入っていた）

- サイバーソリューションズ: 2024〜2026年4月期の総資産と純資産。
- バリオセキュア: 2022〜2026年2月期の純利益と、売上の行名。
- 単体でIFRSの年度を持つ会社はこの2社だけであることを、全社で確かめた。

**登録しない8社**: キヤノン、コマツ、野村ホールディングス、オリックス、富士フイルムホールディングス、オムロン（米国基準で明細にタグがない）、三井海洋開発（明細が米ドルだけ）、東京海上ホールディングス（登録は日本基準、明細はIFRSだけ）。

## JCE-452 訂正有報の照合は、その有報に印字のある年度だけで行う（2026-12-28）

2026-12-28 の無人実行で、訂正の自動適用は 286社のうち 68社を保留した。照合（`entryMismatches`）が、登録している全年度を訂正有報の5年表と比べていたためである。JCE-343 から古い年度を残しているので、6年目より前の値がすべて「有効文書に無い」と数えられ、古い年度を持つ会社は常に不一致になっていた。財務の理由で保留した63社のうち45社は、最新年度が既に有効な訂正有報を引用している。

- **照合**：有報の表の最も古い年度より前は比べない。表の範囲の中で印字のない年度は、これまでどおり不一致に数える。
- **適用**（`apply-amendment.mjs`）：訂正有報の5年に置き換えるとき、それより古い年度の行と財務諸表を残す（以前は消えた）。訂正有報との照合は、その5年だけで行う（年次更新と同じ `comparableYears`）。
- **本文だけの訂正**：登録内容が有効文書を出典にしていて数値も一致する会社は、対応済みとする。引用は文書番号だけでなく PDF の URL でも見る。
- **公開中のページ**：無人の適用（`--keep-public`）は、公開中のページを要確認に変えない。要確認になるとページが公開から外れる、または誰も読んでいない注記が読者に出るためで、保留として会社名・変わった節・財務の件数を報告する。人が手元で実行するときは以前と同じ。

## JCE-453 EDINET の「混雑中」を書類として扱わない。1つの層の異常で他の層を止めない（2026-12-28）

初めての無人の週次更新（run 52254806807）で、議決の層が 3,452社から 2,832社に減り、`layer-guard` が全体を止めた。EDINET は要求が多すぎるとき、HTTP 200 の本文に `statusCode: 429` を入れて返す。大量保有の読み出しだけがこれを見分けていて、議決の読み出しは壊れた書類として数え、その応答をキャッシュにも残していた。

- **取得**：`downloadDocument` が「混雑中」を見分け、1分待って取り直す（6回まで。だめなら失敗）。応答は保存せず、以前の実行が残したものも取り直す。EDINET を使うすべての処理に効く。
- **議決**：前の読み出しを使い、新しい臨時報告書だけを取る（大量保有と同じ）。毎週約4,000件を取り直していた。間隔は大量保有と同じ 400ミリ秒。
- **層の検査**：会社が3％より多く減った層だけを元に戻し、他の層は検査とマージに進む。実行は最後に失敗として終わるので、異常は見える。

## JCE-454 訂正有報の数値は、5年表の外も自動で取り直す（2026-12-28）

訂正の監査は、5年表の数値と、解説の元になる本文の節だけを比べていた。キャッシュ・フロー、地域別売上、セグメント利益、受注、大株主などの訂正は「記録のみ」または「本文だけの訂正」になり、訂正前の値がページに残っていた。訂正のある251社のうち、最新の訂正を出典にしていない42社を、訂正書類と1社ずつ照合して分かった。

- **比べる範囲**（`contentChanges`）：タグの付いたすべての数値と、表紙・監査報告書を除くすべての本文ブロック。どれかが違えば、明細を訂正版から読み直し、出典を訂正版にする。月次・週次の層は会社の出典を読むので、次の更新で同じ訂正版に揃う。
- **5年表が変わらない訂正**：登録済みの年度は残し、キャッシュ・フローの行だけを読み直す。
- **変わっていないものは消さない**：借入金等・社債の明細表が訂正前と同じなら、有利子負債を残す。読み直せない項目が出る場合は、適用せずに保留する。
- **2回目の訂正**：出典が既に訂正版の会社では、その訂正を原本と取り違え、次の訂正を見落としていた（エア・ウォーター）。原本を取り違えたときは何もせず止まる。
- **公開中のページ**：解説が、訂正で消えた数値（印字のまま、または億円）を1つも引用していなければ、要確認にせずに数値だけを直す。引用していれば、その数値を挙げて保留する（ヤマハ発動機）。
- **従業員の状況だけの訂正**：JCE-386 では人の確認を待っていた。同じ読み取りで適用する。ただし平均年間給与が2倍超または半分未満に変わるときは保留する。訂正の側に単位の誤りがあるため（クリアル：8,554,000円を8,554円と訂正）。
- **20件の上限**：保留は数えない。適用した件数だけを数える。

## JCE-455 アルファクス・フード・システムは、訂正版に印字のある連結の2年分だけを載せる（2026-12-29）

- 第31期の訂正有報（S100WX2O、2025年10月27日提出）は、第30期から連結財務諸表を作るように改めた。連結の表は2023年9月期と2024年9月期だけで、「それ以前については記載しておりません」とある。登録していたのは提出会社単体の2012年9月期から2024年9月期まで。
- **運営者の決定**：連結の2年分だけを載せる。単体の11年分（2012〜2022年9月期）と、その年度だけが拠っていた有報2件の出典を外した。外した年度の数値は改訂記録に残してある。
- 有利子負債は、訂正版の連結の明細表から読み直せなかったため外した。単体の残高を連結の財務の横に残さない。
- 指定は `apply-amendment.mjs --filing-years-only`。自動の実行では付けない。連結と単体が混ざる訂正は、これまでどおり人の判断を待つ。
- **訂正前の有報の引用（JCE-368）を自動の経路に入れた**：初めての月次更新で、129社の有利子負債から訂正前の有報の引用が外れた。数値は変わっていない。月次は表の読み取りの直後に、日次は訂正の適用の直後に `cite-originals.mjs` を動かす。日次は、その日に変わった会社だけを対象にする（自動マージは、報告にない会社の変更があると止まるため）。

## JCE-456 会社ページの5期の表も、前期が0以下のときは前期比を出さない（2026-12-29）

- アルファクス・フード・システムの本番確認で、経常損失 2億8,515万円から経常利益 7,213万円への変化が「前期比 +125.3%」と出ていた。会社ページの要約と5期の表だけが、前期の絶対値で割る独自の計算をしていた。利益の欄で最新期が383社、直近5期まで含めると887社に当たる（当初1,381社と書いたのは数え間違い。2027-01-01 訂正）。
- 他の欄と同じ規則（JCE-047）を使う。比べられる年（会計基準・連結か個別か・売上の範囲が同じ）で、前期が正の値のときだけ前期比を出す。印字値は変えていない。

## JCE-457 トップの検索をヘッダーのボタンに、業界選択を横スライドのタブにする（2027-01-01、運営者指示）

- **検索**：スマートフォンでは、ヘッダー左端の丸いボタンで検索窓と検索例を開く。閉じるのは「閉じる」、ボタンの再タップ、Esc（変換中の Esc は除く）。検索窓・候補・遷移先は `SearchSuggest` のまま。ボタンは検索窓のあるトップだけに出す。768px 以上は、これまでどおり常に表示する。
- **場所の確保**：ボタンの分、トップのサイト名を 15px にした。390px 未満では2行にする。
- **業界タブ**：8枚の絵のタイルをやめ、「すべて」と既存の8区分をタブにした。社数は区分に入る業界の実数の合計で、0 のときは出さない。初期選択は製造。選択は `home-industry-tab` に残す（既存のキーと形は変えていない）。
- **診断バナー**：見出しとボタンの1行にし、タブと業界リストの間に置く。
- **下部ナビ**：5つのまま。4つ（ホーム／比較／保存／診断）の案は画像で比べ、決めるのは運営者。

## JCE-458 財務諸表の直近5期のうち、抜けていた年度を足す（2027-01-01）

会社ページの財務諸表は、JCE-223 で過去の年度まで広げたが、対象はその時点の2,454社だった。そのあと JCE-364 などで足した会社は
2期分だけで、1,978社が直近5期のどれかを欠いていた。同じ読み取りと同じ照合で読み足し、**1,676社に6,542年分を追加した**。

- 追加だけで、既にある年度・出典・ほかの項目は変わっていない（全1,676社を前後で突き合わせ、変更0件・重複0件）。
- 5年表の数値と1円でも合わない年度、必須の行が読めない年度は、これまでどおり載せない。302社は追加なし。
- 財務諸表が7〜8期ある会社ができたため、「財務で探す」の連続期数は、画面の説明どおり最新の6期までで数える。
- 選び方は `statement-details.mjs --recent-gaps`。月次の更新ではなく、`backfill_statements` の手動実行に組み込んだ。
- EDINET は混雑を「HTTP 200 で中身が429」で返す。日別の一覧の取得がこれを待たずに止まっていたため、書類の取得（JCE-453）と同じく
  待って再開するようにした。

## JCE-459 新規上場8社に解説を付ける。解説を付けても、あとから読み取ったデータを落とさない（2027-01-01）

JCE-384 で数値だけを載せた8社（オーディオストック、GROWTH VERSE、KOMPEITO、ネイス、パイフォトニクス、Skyfall、ティアフォー、
辻・本郷ITコンサルティング）に、それぞれの有価証券報告書から事業・事業モデル・沿革・業界・関連企業を書いた。本文の金額は
印字との照合（`check-prose-figures.mjs`）を全社が通り、比率・社数・人数・年月も有報の印字と突き合わせた。承認の記録には
「AI が登録を実行し、人は確認シートを読んでいない」と残した。

同時に登録処理の不具合を直した。数値だけの会社に解説を付けると、エントリーを取り直した下書きで丸ごと置き換えていたため、
あとの工程が同じ有報から足した財務諸表・借入金・キャッシュ・フローと、上場先が消える作りだった。`keepTranscribed` が、
同じ有報に基づく場合に限って、下書きにない項目を残す（上書きはしない）。登録待ちの会社にも同じ処理が効く。
財務諸表の行名は有報の転記なので、文章の規則（売上高と当期純利益のほかの利益に触れない）の対象から外した。

業界の区分に合うものがない2社は、最も近い区分を仮に使い、`pipeline/taxonomy-gaps.tsv` に残した（KOMPEITO＝食品、ネイス＝エンタメ）。

## JCE-460 連結決算のない会社の従業員数を「連結」と書かない（2027-01-01）

連結財務諸表を作成していない491社で、会社ページ・分析レポート・業績の推移が、提出会社の従業員数を「従業員数（連結）」と
表示していた（同じ人数が「提出会社」の欄にも出ていた）。ネイスのページの確認で見つけた。数値は正しく、表記だけの誤り。

- 表記は財務の集計範囲（`revenueBasis`）から決める（`employeesLabel`）。会社ページでは、同じ人数を二重に出さない。
- 「業績の推移」の見出しと「対象期」の（連結）も、同じ規則で「単体」と書く。5期の途中で連結を始めた7社は「連結・単体」とする
  （2027-01-01 追記。#554 で直し残していた）。
- 複数の会社を並べる画面（見比べる・財務で探す・業界の企業一覧）の見出しは「連結」のまま。連結と単体の会社が混ざり、
  1つの見出しで言い分けられないため。

## JCE-461 統合分析システムの調査と設計（2027-01-01、運営者指示）

運営者の依頼書「プロ投資家・機関投資家向け統合分析システム」の Phase 0 と設計書。`docs/analysis-system/`。コードは変えていない。

- **土台は変えない**。公開内容の正本はJSON、計算はビルド時、PDFはレポートの印刷。分析用のDBやPDFサーバーは作らない。同じ commit から同じ結果が出る。
- **会社ごとの感応度は、判定に通った組だけ**。全社に単回帰を当てると、学習に使っていない年度では12指標すべてで、自社の平均より外れた。4つの判定を
  付けると、10年以上そろう2,286社のうち556社が残り、合格率は偶然を上回る。ほかの会社には「推定しない」と出す。再現は `scripts/research/sensitivity-study.mjs`。
- **株価が要るものは出さない**。PERなどの倍率、JCEの値としてのWACC、1株当たりの価値。試算は読者が前提を入れた事業価値まで。
- 会社ごとの推定と試算は、不変条件4の例外になる。例外の文は、その機能を出すPRで CLAUDE.md に書く。

## JCE-462 経済指標の台帳と取得の記録（2027-01-01、統合分析システム フェーズ1a）

- **台帳** `src/data/indicators/catalog.json`（手で書く）: 提供元、提供元での系列名、季節調整、基準年、FREDの著作権区分。79系列。
  公表機関が書いていないことは null。テストが、単位の表記・FREDの出典表示との食い違いを落とす。
- **取得の記録** `provenance.json`（取得スクリプトが書く）: 取得日時、読んだファイルの数とSHA-256、提供元が示す更新日（日本銀行だけが機械で読める形で
  示す）。一覧ページは開くたびに中身が変わるので数えない。取得に失敗した系列は、値と同じく前の記録が残る。
- **初めて確認した日** `first-seen.json`（検証スクリプトが書く）: 観測値ごと。公表前の値を使った分析をしないための日付。2027年1月より前は記録がない。
  改定の記録（`revisions.json`）は今のまま。何回目の改定かは、その並びから分かるので別に持たない。
- **訂正**: 2系列の単位が古い基準年のままだった。消費者物価（ユーロ圏）は2015年→**2025年**=100、鉱工業生産（米国）は2017年→**2022年**=100。
  値は正しく、表記だけの誤り。提供元が基準を改めたあとに系列を足したため、値の変化を見る検証では見つからなかった。
  指数は基準年の平均が100になるので、週次の検証とテストでそれを確かめる。
- **日本銀行のAPIのクレジット文**を、日銀の系列のページに出す（規約が求めていて、抜けていた）。
- 規約の記録は `docs/source-terms.md` 4章。未確認のものは未確認と書いた。日銀の系列は、相談の返事があるまで新しく足さない。

## JCE-463 当社の印がない会社には「工程・分類の中で当社の位置」を出さない（2027-01-01）

解説のある3,791社のうち3,513社は、どの分類にも当社の印が付いていなかった。その場合の行は業界の分類を並べるだけで、この会社について何も
伝えない。印が1つ以上ある会社だけに出す。分類の一覧は、折りたたみの「事業内容を詳しく見る」に残る。

## JCE-464 経済指標は無料で見られるところに置く（2027-01-01、運営者指示）

日本銀行・経済産業省・OECDの指標について、運営者が「無料プランに組み込む」と決めた。

- 有料だったのは、企業レポート（プレミアム）の「関連する経済指標」だけ。同じ内容を、無料の企業ページの財務の欄へ移した（登録も要らない）。
  有料レポートからは外し、プランの説明文からも「経済指標」を外した。指標の各ページ、業界、産業の見通しは、もともと無料。
- 提供元を選り分けず、対応づけた指標は全部移す。区別すると、同じ欄が無料と有料に割れて読みにくい。
- これから作る、経済指標を使う分析（会社ごとの感応度など）も無料側に置く。JCE-461 の「レポートと同じ区分」は、この部分だけ改める。
- **規約の対応が要らなくなるわけではない**。日本銀行のAPIは、有料か無料かによらず、公開したことの連絡を求めている。無料のページにも広告があるので、
  商用目的の転載に当たるかの相談も残る。

## JCE-465 経済指標の更新が年と月の変わり目で誤る2点（2027-01-01）

取得の記録を埋めるための更新（#562）を1月1日に動かして見つかった。

- **途中の平均を「月平均」と載せた**。日次・週次を月平均にする系列は、月が替わった時点で前の月を採っていた。月末の数日分は翌月に公表されるので、
  ドル円は12月24日まで、米国債は30日までの平均だった。翌月の11日から採ることにし、9系列の12月分を取り下げた（確認日の記録も消した）。
- **貿易統計の14系列が1〜2月に更新できなかった**。新しい年のファイルは1月分の公表（2月末）まで無いのに、無いと止まる作りだった。今年のファイルが
  無いことは3月まで許す。前の年のファイルが無ければ、今までどおり止まる。

## JCE-466 現金給与総額と家計の消費支出を足す（2027-01-01、フェーズ1b）

e-Stat の長期時系列表から2系列を足した。どちらも2000年1月から毎月あり、季節調整はしていない。

| 系列 | 中身 | 並べる業界 | 突き合わせ |
|---|---|---|---|
| japan-cash-earnings | 毎月勤労統計の賃金指数（名目）。現金給与総額・5人以上・就業形態計・調査産業計 | 人材サービス | 月の平均が、同じ表に印字された2000〜2025年の年平均と26年とも一致 |
| japan-household-spending | 家計調査の消費支出。二人以上の世帯・1世帯あたり・円 | 小売 | 別の公表表（用途分類）の直近の値と一致 |

- **賃金の表は見出しを全部照合する**。30人以上、パート、業界別、別の物価で割った表が同じ形で並んでいて、取り違えても値は不自然に見えない。
  これまでの実質賃金の読み取りは「実質賃金指数」の語しか見ていなかった。掲載中の322か月の値は正しく、1つも変わらない。
- **家計調査の注意書きを載せる**。2018年1月の家計簿の改正による変動を含む、と公表機関が書いている。台帳に `note` を足し、「データの記録」に出す。
- 稼働率（経済産業省）、政策金利・名目実効為替・業種別の企業物価（日本銀行）は、提供元の返事を待つ（JCE-462）。

## JCE-467 経済指標の取得の記録を管理画面に出す（2027-01-01、フェーズ1c）

取得に失敗した系列も、公表がまだの系列も、値が変わらない点は同じで、これまでは実行ログの警告を読まないと見分けられなかった。人の確認がいるのは前者だけ。

- **結果を6つに分ける**：新しい値あり／改定あり／まだ公表なし（取得元は読めた）／取得できなかった／検証で止めた／読む前に終了。失敗には理由と、続けて何回失敗したかを付ける。
- **置き場所は専用ブランチ `records/indicators`**。main に書くと、値が動かない週もサイト全体の公開（約90分）が走る。検証で止まった回は PR が出ないので、main では記録も残らない。
  本番のデータベースは増やさない（JCE-461）。中身は公開の統計の取得結果だけで、個人情報も鍵も無い。
- **管理画面の「経済指標の取得」**で読む（読み取り専用）。件数・最新の期・抜けている期・改定の件数は、サイトに載せている値のもの。
- 抜けている期は公表機関が出していない月で、いまは米国の CPI と失業率の2025年10月だけ。埋めない。
- 「公表が遅れている」とは書かない。系列ごとの公表予定日を持っていないため。最新の期だけを示す。

## JCE-468 業界と経済指標の対応に、根拠を付ける（2027-01-02、統合分析システム フェーズ2）

これまでの対応表には、なぜ並べるのかの説明はあっても、根拠の区分がなかった。

- **区分は3つ**。有報のリスク（その業界の会社の2割以上が「事業等のリスク」にその言葉を書く。20社以上の業界だけ）、公的統計の区分（統計そのものが
  その業界の品目や販売を数えている）、編集部の選択（どちらでもない）。割合と社数は画面に出し、原文の検索へつなぐ。
- **対応は43件から82件**。有報のリスク48、公的統計21、編集部13。これまでの43件は1つも消していない。5業界（IT・通信・メディア・エンタメ・葬祭）は
  対応がなかったが、葬祭（8社）を除いて付いた。銀行と保険は「金融」の中。
- **有報の割合は更新のたびに動く**ので、2割を下回った対応は自動で表示から外れる。テストで止めると、人のいない更新が止まる。
- **会社の開示**を同じ欄に出す：海外で売る割合と、借入金・社債の残高。有報の値か「未取得」だけで、業界の中央値で埋めない。「国内が大部分のため
  記載省略」も開示として扱う。指標が動いたときの業績への影響は書かない（フェーズ5で、検定に通った会社だけに出す）。
- 依頼書の例のうち、自動車の販売・生産台数、アルミ・鉄鋼の価格、預金、信用コスト、物流費は系列がないので対応もない。
- 業界のページのグラフは1枚に3指標、2枚まで。4本目からは線の種類が足りず、見分けられなかった。管理画面での編集はフェーズ9。

## JCE-469 ネットD/E・税引後の負債コスト・配当性向・結果ID（2027-01-02、統合分析システム フェーズ3）

- **ネットD/E**＝（有利子負債 − 現金及び預金）÷ 自己資本（期末）。2,905社。マイナスは現金及び預金のほうが多いという意味で、そう書く。
- **負債コスト（税引後）**＝支払利息の率 ×（1 − 法人税等 ÷ 税引前利益）。2,028社。率が20%を超える会社と、税の割合が0〜50%の外の会社には出さない
  （ROICと同じ条件）。どちらも分析レポート・財務で探す・数値の定義に載る。
- **配当性向**は計算しない。有報の「提出会社の経営指標等」に印字された5期分をそのまま、配当の欄に出す。3,351社。ほぼ全社が単体の欄に書いているので、
  連結の利益に対する割合ではないと書く。JCE-417では出さないと決めていたが、運営者の依頼書（資本効率の計算）により変える。株価は使わない。
  同じ表の1株当たり配当額 ÷ 1株当たり当期純利益と比べ、ちょうど100倍ずれた5社は載せない。ほかのずれは株式分割で説明がつくので、印字を採る。
- **結果ID**：会社のデータ・計算した値（業界内の位置を含む）・計算の版から作る12桁。レポートの表紙と最終章、印刷に出す。設計書（書類番号と系列の月から作る）
  より広く取った。同業の会社が新しい有報を出すだけでも順位は動き、訂正では書類番号が変わらないため。結果は保存しない。
- **計算の版**は、定義を変えた最後の日と回数。分析レポートだけの式も、変更の記録がないとテストが落ちるようにした。

## JCE-470 会社ごとの感応度を、判定に通ったときだけ出す（2027-01-02、統合分析システム フェーズ5）

- **出すもの**：会社の過去の年について、売上高の前年比と、同じ12か月の指標の前年比を単回帰した傾き。標準誤差・95%区間・p値・決定係数・年数と期間、
  過去の年だけで直近の年を当てたときの外れを並べる。企業ページの「業績」に**推定値**と書いて無料で置く（経済指標は無料の側、JCE-464）。
- **出す条件**：10年以上あり、4つの判定（95%区間が0をまたがない／どの1年を除いても同じ／前半と後半で同じ向き／直近4年で自社の平均より外れが小さい）に
  すべて通った組だけ。2,286社のうち543社・843組。**通らない会社には「推定しない」と、通らなかった理由を出す。**
- **偶然**：年の順番を混ぜた検証では、843組のうち約111組（8組に1組）が偶然と見込まれる。画面にそう書く。
- **不変条件4**の「会社の見積もりはしない」（JCE-449）に、この推定だけを例外として足した（運営者の依頼書のフェーズ5）。先の売上高は計算しない。
- 金利と実質賃金は、通る割合が偶然と変わらないので試さない。重回帰・時差・動く窓・利益率も出さない（`docs/analysis-system/statistical-models.md`）。
- 値は保存しない。ビルドのたびに、その時点の有報と系列から計算する。モデルの版は `annual-revenue-v1`。判定・指標・変換を変えたら上げ、ここに残す。

## JCE-471 会社が開示した増減要因（価格・数量・為替など）の章は作らない（2027-01-02、統合分析システム フェーズ4）

- 先に数えた。3,978社の最新の有報の「経営者による分析」で、要因別の増減額を**表で**書いている会社は**7社（0.2%）**：いすゞ自動車、マツダ、日本製鉄、
  住友電気工業、AGC、マックス、NTN。足して会社の増減額と一致することを表の中だけで確かめられるのは、うち4社。
- 文章のなかの「為替」「原材料」「数量」と金額の組は、多くが為替換算調整勘定・棚卸資産・為替差益で、業績の要因ではない。機械で読むと誤りのほうが多い。
- 図（画像）だけで示している会社は数に入っていない。画像からの読み取りは、照合する相手がないので使わない。
- 有報にない内訳を推計すれば捏造になる（不変条件1）。業績の変動は、いまの分解（売上×利益率、事業別、DuPontなど、印字の値どうしの計算）で見せる。
- 表で書く会社が増えたら数え直す。

## JCE-472 事業価値の試算を分析レポートに足す（2027-01-02、統合分析システム フェーズ6）

- **出すもの**：読者が割引率（WACC）と永続成長率を入れると、5年分のフリー・キャッシュ・フローとその先を今の価値に直した**事業価値**。強気・基本・弱気の3つと、
  割引率 × 永続成長率の表、年ごとの計算。どれも「試算」と書き、あなたの前提によるもので、価値の見解でも予想でもないと書く。
- **出さないもの**：1株当たりの価値、株価との比較、倍率、割安・割高（不変条件4）。借入金を引いた後の金額も、株価と比べるための数字なので出さない。
- **割引率と永続成長率の初期値は空欄**。入れるまで「算出不可」と、足りない前提の名前を出す。割引率が永続成長率以下、6年目以降のFCFが0以下のときも出さない。
- **3つのケース**：売上高の伸びと営業利益率を、直近5期の最大・平均・最小から置く。起こりやすさではない。ほかの前提（税負担率・減価償却費・設備投資・運転資本）は
  有報の行から読めた会社だけ初期値があり、読めなければ空欄。0とは扱わない。
- **計算に使うのは画面に見えている数字**（小数1桁）。同じ前提を入れれば、だれの画面でも同じ結果になる。
- WACCは、読者が入れた株主資本コストと比率、負債コスト（初期値は有報からの計算値）の加重平均だけ。ROIC − 割引率も、読者の割引率で出す。
- 銀行・保険・金融、5期そろわない会社、途中で基準が変わった会社には、出せない理由を出す。
- 入れた前提は、このブラウザにだけ50社まで保存する。印刷用のページに同じ結果を出すため。送信しない。
- 版は `dcf-5y-v1`。式を変えたら上げ、ここに残す。分析レポートの一部なので、見られる範囲はレポートのほかの章と同じ。

## JCE-473 分析レポートに「出せる分析」の一覧とリスクの章、印刷のページ番号（2027-01-02、統合分析システム フェーズ7・8）

- **出せる分析の一覧**を最初の章に置く。8種類のそれぞれについて、ある章の番号か、出せない理由（足りない材料の名前）を出す。有報に行がないのか、こちらが
  読み取れていないのかを区別できないものは、両方の可能性を書く。
- **リスクと監査**の章：監査上の主要な検討事項（印字のまま）と、リスクの記載の前年との差分（JCE-376の同じ部品）。点数や危なさの順位は付けない。
- **章の順**は、画面と印刷で同じにする。依頼書の15章のうち、マクロ感応度・産業サイクル・監視指標は経済指標を使うので、無料の企業ページ（「業績」）と業界のページに
  置いたまま、有料のレポートには入れない（JCE-464。公表元の多くが営利利用の事前の相談を求めている）。企業ページの指標には、提供元へのリンクを足した。
- **ページ番号**は `@page` の余白に出す。対応しないブラウザでは印刷の設定に従う。
- 確認：情報の多い会社・少ない会社・銀行・連結のない会社の4社を、390pxの日英とA4のPDFで見た。

## JCE-474 業界と経済指標の対応を管理画面で直す（2027-01-02、統合分析システム フェーズ9）

- admin.kigyo-hyakka.com の「業界と指標の対応」で、業界ごとに指標を足す・外す・根拠と説明を変える。保存は対応表と変更記録（Revision、対象は業界）を
  入れたプルリクエストで、テストと承認を通るまで公開されない。本番のデータベースは使わない。
- **保存の前に断るもの**：載せていない系列、同じ指標の重複、因果や良し悪しの説明、「…を並べて表示する」で終わらない説明、英語のない新しい説明、選んだ語に対応しない指標、
  根拠の会社が足りないもの（公開ページと同じ基準 `topicStands`）、新しい公的統計の区分名（英語の表記が要るため）。すでに公開している対応は、変えない限り検査し直さない。
- 新しい説明の英語は対応表の `noteEn` に置く。以前からの説明の英語は、画面の辞書のまま。
- **系列の台帳は見るだけにする**。系列の番号・季節調整・基準年は、取得の処理と表示の単位がそろって変わる必要があり、食い違うと `tests/indicator-catalog.test.ts` が止める。

## JCE-475 企業ロゴ：未登録の会社をすべて確かめ、理由を残す。登録・公開した会社は毎週拾う（2027-01-02、運営者の依頼）

- **始めの状態**：3,978社のうち登録3,459、未登録519（403/429で止めた152、公開前82、残り285）。285社が残っていたのは、次のどれかだった：ロゴをJavaScriptや
  スタイルで描くサイト、中間証明書を送らないサイト、切り抜かれた白いロゴを写真と取り違える検査、登録URLの移転、12月に誤りとして外したままの会社、後から登録した8社。
  取得のワークフローは消えたブランチを指していて、だれも待ち行列を見ていなかった。
- **結果**：214社を足して3,673社。公式サイトを1社ずつブラウザで開き、見出しの画像と候補を並べて全件を目で見て選んだ。自動の選択66件のうち、別会社・飾り・バナーなど
  違うものは採らなかった。前からある3,459社の画像と登録は1件も変えていない。
- **残り305社**：公開前の82社（ページがない）と、理由と根拠を付けた223社（`scripts/pipeline/company-logos-unavailable.json`）。403/429が130、応答なし69、
  検査に通らない9、サイトのエラー7、接続できない5、公式サイトと確かめられない2、ロゴの画像がない1。応答なしの多くは海外からの接続を受け付けていない様子で、
  回り道はしない。
- **403/429の会社**は同じ経路では二度と試さない。前の巡回で普通に開けた公式サイト内の別ページか、公式の別ホストが記録にある34社だけ、そこを一度開いた。22社が登録でき、10社はそこも403だった。
- **検査の直し**（緩めていない）：端まで切り抜いた透明の画像は、縁ではなく透明な面積で背景を判定する。AVIFを形式として読む。白い文字のロゴは紺の板に載せ、板に余白を付ける。
  人が選んだ画像も同じ検査を通す。大きさ・縦横比・写真の基準はそのまま。
- **スプライトなど1枚の画像になっていないロゴ**は、公式ページが描いた見出しのロゴの部分だけを写す（出典URLの末尾が `#logo`）。
- **毎週の取得**：`refresh-financials.yml` の `lanes`（ただ1つの定期実行）が水曜朝に `company-logos.yml` を起動し、ロゴも理由もない公開中の会社を数えて取得し、プルリクエストを作る。**自動ではマージしない**。自動の選択は
  別会社のロゴを拾うことがあるので、確認用の一覧を人が見る。理由を付けた会社は180日後（公式URLなしは30日後）に待ち行列へ戻る。403/429は戻らない。
- **公式URL**：移転・誤りの10社は根拠つきで `business-detail-extra-websites.json` に直した。創建エースの有報のアドレスは、いまは無関係な金融比較サイトなので、
  企業ページのリンクを外した（`sync-websites.py` の `LAPSED`）。

## JCE-476 会社ページごとの共有画像を、まず5社だけに付ける（2027-01-02、運営者の承認）

- **背景**：会社ページをSNSで共有しても、どの会社も同じ共通画像が出て、何の会社か分からなかった。
- **出すもの**：社名、登録済みの事業の要約、売上の大きい順に3事業の名前、出典の決算期、主標語「何をしている会社かがわかる」。すべて登録データから
  ビルド時に描く。ロゴ、売上高などの数値、順位は載せない。会社ページの見た目と重さは変わらない。
- **対象は5社**（日清紡ホールディングス、アドバンテスト、歌舞伎座、パン・パシフィック・インターナショナルホールディングス、日本ラッド）。
  ほかの会社は今までの共通画像のまま。全社に広げるかは、共通画像の投稿と比べてから運営者が決める。
- **`opengraph-image` ファイルは使わない**。同じ階層の全社に自動で付き、画像のない会社まで404の画像を指すため。`/share-images/<会社id>.png` にする。
  このパスは会社ページの分割先ではなく本体のWorkerに置かれる。
- **全社に広げた場合のファイル数**：本体のWorkerは3,895件（2027-01-02の公開作業の記録）。約4,000件を足して約7,900件で、上限の2万件に収まる。
  文字データは全社の社名と要約の漢字を入れて作り直す必要がある。
- 5社の要約を直して新しい漢字が入ると、`tests/rankings.test.ts` の文字の検査が止める。`src/assets/fonts/og/SOURCES.md` の手順で作り直す。

## JCE-477 — 2027-01-02: 注記の書き直しで59社を、上場廃止の確認で9社を公開

**背景**：解説・数値・出典がそろい公開の検査（releaseReadiness）にも合格しているのに、注記に編集作業用の言葉（「人の確認が必要です」など）が残っているために公開できていない上場会社が71社あった。運営者指示（2027-01-02「残っているタスクがあれば全て進めて」）により、全件の注記を読んで分けた。

**公開したもの（68社）**：
1. **注記つき公開（JCE-057）59社**：注記を有価証券報告書などに記載された事実だけの文に直し、`released-with-notes.json` に加えた。数値・日付・解説は変えていない。継続企業の前提は、重要な不確実性を「認める」「認めない」を会社の記載どおりに書き分けた（JCE-209 と同じ）。公開買付け・商号変更・合併などは、書類の日付と、ページがいつ時点の構造かを書いた。予定日を過ぎた予定は「提出時点で予定と書いている」とだけ書き、実施されたとは書いていない。
2. **数値のみ公開（JCE-211）9社**：yasuhara-chemical、yamadai、yaoko、with-us、zappallas、yutaka-giken は JPX の上場廃止銘柄一覧で日付を確認。career-bank（2026-07-14）と econos（2025-11-04）は札幌証券取引所「上場会社の異動」、agent-insurance-group（2025-06-27）は名古屋証券取引所の2025年6月2日のお知らせで確認した。JPX の一覧は東証の会社しか載せないため、確認元に各取引所の資料を加えた。

**数値の基準の表示を直したもの**：ai-storm と right-on。2021年の期は連結財務諸表も作成していたので、「連結財務諸表を作成していないため」を外して「提出会社単体」とした（比較の計算は基準の表示が同じ年どうしで行うため、5年とも同じ表示にそろえた）。

**個別の判断**：ab-and-company の業界は、公開済みの美容室（taya、m-h-group）と同じ小売とした。right-on は2026年2月26日に上場廃止となったことを注記に書いた。nomura-holdings は、載せていない項目（注記23の調整計算と地域別の収益・利益）を注記に明記した。nabtesco は、5年分の数値が訂正有価証券報告書の値であることを明記した。

**公開しないもの（14社）**：
- 有価証券報告書の中で記載が食い違う10社と anap-holdings：ad-sol-nissin、advantage-risk-management、alphapolis、altplusinc、ambition-dx-holdings、amita-holdings、amuse、ibokin、marklines、maruichi（以上は書類の中の2か所の記載が合わない、または読み取れない）と、前期の有価証券報告書と値が異なる理由の説明がない anap-holdings（JCE-209）。
- 前期の有価証券報告書と値が異なる理由を確かめられていない nippon-paint-holdings。
- alt（数値の信頼性に論点）と storage-oh（運営者の除外決定）。

## JCE-478 — 2027-01-02: 製造工業の稼働率を足し、鉱工業指数を e-Stat から読む。指標の規約の確認

- **取得元**：経済産業省は鉱工業指数のファイルを e-Stat にも置いている。同省のサイトは自動の閲覧を断るので、`japan-industrial-production` は
  e-Stat の長期時系列表（業種別／月次／季節調整済指数）から読む。2018年1月〜2026年10月の106か月は、取得元を替えても1つも変わらない。
- **名乗り**：取得スクリプトの User-Agent はブラウザの名前だった。自動の読み取りと分かる名前に替えた。総務省・日本銀行・内閣府・e-Stat は、これで読めることを確かめた。
- **足した系列**：`japan-capacity-utilization`（製造工業・稼働率・原指数・2020年=100、2022年2月〜）。機械と自動車の業界に並べる。
  - 毎月のファイルに載るのは直近15か月。2020年基準になった2023年4月分からの43ファイルを読み、各月は最後に載った値を使う。
    原指数は、後のファイルで変わった幅が最大0.4だった。季節調整済は年1回の改定で3前後動くため、つなぐと改定の境目が経済の動きに見える。だから使わない。
  - 2015年基準のファイル（2023年3月分まで）はつながない（JCE-107）。
  - 毎日の更新は最新の1ファイルだけを読み、それより前の月は掲載中の値を残す。
  - 毎年春の改定では、直近15か月がまとめて変わり、検査（重なる値の10%超が変わると止まる）で保留になることがある。鉱工業生産指数と同じ扱いで、人が確かめてから反映する。
- **規約**：`docs/source-terms.md` 4節。Eurostat の2系列のページに、加工はこのサイトが行い、Eurostat は責任を負わない旨を出した。OECD と経済産業省は検索結果の抜粋での確認にとどまる。
  日本銀行への連絡と相談は運営者が行う（未）。

## JCE-479 — 2027-01-03: 公開後の手直し（英語表示・ロゴ・提案書の対応表）

- **英語表示**：会社ページに残っていた日本語を直した。主要数値の「7,083億円」「2025年3月期」、上場廃止の会社の注記（`figuresOnlyNoteText` の決まった文）、1問の科目名、
  特集の主題。経済指標のグラフの目盛りは、英語では「万」でなく「M」などで書く。決算期の英訳は `company-detail.tsx` の `B` 1か所で行う。
- **参考訳**：対象はこれまでどおり、`published` の会社の説明と事業、および特集。会社は2,292件のうち2,286件が `checkTranslation` に通った。通らなかった6件は日本語のまま。
  `needs-attention` の会社（1,582社、約136万字）は対象に入れていない。広げるかは運営者の判断。
- **ロゴ**：JCE-477 で公開した68社に60社分を足した（うち4件は目で見て選び直したか、足したもの）。残りは理由を記録した。野村ホールディングスなど3社は403なので再び試さない。
- **対応表**：`docs/proposal-matrix-2026-12-25.md` の「反映待ち」は、すべて本番に出たので外した。
- **グラフの key**：長期推移のグラフに React の key を付けた（開発時の警告だけで、表示は変わらない）。
