import { STORAGE_KEYS, parseRaw, read, write, remove, type StorageKey, PALETTES } from "./storage";
import { addPrediction, type Prediction } from "@/lib/predictions";
import { scheduleReview, type ReviewState } from "@/lib/review-queue";
import { applyConceptAnswer, conceptOfQuestion, type ConceptState } from "@/lib/review-concepts";
import { isConditions, type Conditions } from "@/lib/screening";
import { parseNotebooks, type Notebook } from "@/lib/notebook";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";

/**
 * Typed repositories over the raw storage layer, one per kind of user-local
 * state. Components use these (through the hooks in `src/hooks/`) and never
 * see a storage key or a JSON string.
 */

export type LocalStore<T> = {
  key: StorageKey;
  fallback: T;
  parse: (value: unknown) => T | null;
  get: () => T;
  /** Parse an already-read raw string. Lets hooks cache by raw value. */
  fromRaw: (raw: string | null) => T;
  set: (value: T) => boolean;
  clear: () => boolean;
};

function createStore<T>(
  key: StorageKey,
  fallback: T,
  parse: (value: unknown) => T | null,
): LocalStore<T> {
  return {
    key,
    fallback,
    parse,
    get: () => read(key, parse, fallback),
    fromRaw: (raw) => parseRaw(raw, parse, fallback),
    set: (value) => write(key, value),
    clear: () => remove(key),
  };
}

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");

/** Only kebab-case ids are accepted back, so a stale or hostile value cannot become a route. */
const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const parseIdList = (value: unknown): string[] | null =>
  isStringArray(value) ? value.filter((id) => ID_PATTERN.test(id)) : null;

// ---------------------------------------------------------------------------
// Favorites — companies the reader wants to revisit. Not a portfolio: no
// quantities, no prices, no dates of purchase. Just ids, newest first.

export const favoritesStore = createStore<string[]>(STORAGE_KEYS.favorites, [], parseIdList);

export function toggleFavorite(companyId: string): boolean {
  const current = favoritesStore.get();
  const next = current.includes(companyId)
    ? current.filter((id) => id !== companyId)
    : [companyId, ...current];
  favoritesStore.set(next);
  // Unfollowing also stops that company's notifications (JCE-059): one is a subset of the other.
  if (!next.includes(companyId) && pushCompaniesStore.get().includes(companyId)) {
    pushCompaniesStore.set(pushCompaniesStore.get().filter((id) => id !== companyId));
  }
  return next.includes(companyId);
}

// JCE-059: which followed companies this browser receives notifications for. The list itself stays here; when
// notifications are on, the same ids are sent to the site's push service so it knows whom to notify.
export const pushCompaniesStore = createStore<string[]>(STORAGE_KEYS.pushCompanies, [], parseIdList);

export function setPushForCompany(companyId: string, on: boolean): void {
  const current = pushCompaniesStore.get().filter((id) => id !== companyId);
  pushCompaniesStore.set(on ? [companyId, ...current] : current);
}

// ---------------------------------------------------------------------------
// Recently viewed — bounded, newest first, no duplicates.

export const RECENTLY_VIEWED_LIMIT = 12;

export const recentlyViewedStore = createStore<string[]>(
  STORAGE_KEYS.recentlyViewed,
  [],
  (value) => parseIdList(value)?.slice(0, RECENTLY_VIEWED_LIMIT) ?? null,
);

export function recordView(companyId: string): void {
  recordActivity();
  const current = recentlyViewedStore.get();
  if (current[0] === companyId) return; // avoid a write (and a re-render) on every revisit
  const next = [companyId, ...current.filter((id) => id !== companyId)].slice(
    0,
    RECENTLY_VIEWED_LIMIT,
  );
  recentlyViewedStore.set(next);
}

/** The research panel's own list (JCE-444): what is being looked into now, apart from the companies followed for news. */
export const RESEARCH_COMPANIES_LIMIT = 30;
export const researchCompaniesStore = createStore<string[]>(STORAGE_KEYS.researchCompanies, [], (value) => parseIdList(value)?.slice(0, RESEARCH_COMPANIES_LIMIT) ?? null);

// ---------------------------------------------------------------------------
// Settings

export type ThemePreference = "system" | "light" | "dark";

/**
 * The colour palette (JCE-339, operator 2026-12-22): "kinari" is scheme A 生成りの書架, the warm
 * ivory/brown palette shared with the YUGENQ home page and the diagnosis site; "konshu" is scheme B
 * 紺と朱の進化, the navy/vermilion palette the encyclopedia grew up with; C–F joined in JCE-349. The palette is its own axis,
 * separate from light/dark: each palette defines both a light and a dark variant in globals.css, keyed
 * by `data-palette` on <html>. A is the default.
 */
export type PalettePreference = (typeof PALETTES)[number];

export type UserSettings = {
  theme: ThemePreference;
  palette: PalettePreference;
  /** The interface language (JCE-123). Read before first paint by the same script as the theme. */
  language: Locale;
  /** プロ表示 (JCE-444): learning, quiz and diagnosis blocks hidden, denser, with the research panel. */
  professional: boolean;
};

const THEMES: readonly ThemePreference[] = ["system", "light", "dark"];

// Scheme A 生成りの書架 in its light variant is the house theme (operator, 2026-12-22, superseding the
// dark house theme of 2026-11-23): a reader who has not chosen sees A. A stored choice is never moved.
export const defaultSettings: UserSettings = { theme: "light", palette: "kinari", language: DEFAULT_LOCALE, professional: false };

export const settingsStore = createStore<UserSettings>(
  STORAGE_KEYS.settings,
  defaultSettings,
  (value) => {
    if (typeof value !== "object" || value === null) return null;
    const { theme, palette, language, professional } = value as Partial<Record<keyof UserSettings, unknown>>;
    return {
      theme: THEMES.includes(theme as ThemePreference) ? (theme as ThemePreference) : "light",
      // A record stored before palettes existed has no palette: it reads as A, keeping its stored theme.
      palette: PALETTES.includes(palette as PalettePreference) ? (palette as PalettePreference) : "kinari",
      language: isLocale(language) ? language : DEFAULT_LOCALE,
      professional: professional === true,
    };
  },
);

// ---------------------------------------------------------------------------
// Premium plan (JCE-043) — the purchase code of the YUGENQ premium plan (sold on the 企業タイプ診断 site, shared by
// the YUGENQ services) and what its server said about it. Only the code and dates: no name, no payment detail.

/**
 * Which YUGENQ plan a code belongs to (JCE-140): "analysis" is the ¥1,100 学習β plan sold for this site's
 * analysis layer; "premium" is the ¥390 企業タイプ診断 plan. The two are billed separately and, since
 * JCE-140, judged separately — only an "analysis" code opens the analysis layer.
 */
export type PlanKind = "analysis" | "premium";

export type StoredPlan = {
  code: string;
  /** Until when the subscription is paid (ms since epoch). */
  paidUntil: number;
  /** After this (ms) the code is checked again. */
  checkAfter: number;
  /** Which plan the last check confirmed this code is (JCE-140). */
  kind: PlanKind;
};

const CODE_PATTERN = /^sub_[A-Za-z0-9]{8,64}$/;

const parseStoredPlanShape = (value: unknown, codePattern: RegExp): StoredPlan | null => {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Partial<StoredPlan>;
  if (typeof v.code !== "string" || !codePattern.test(v.code) || typeof v.paidUntil !== "number" || typeof v.checkAfter !== "number") return null;
  // A record stored before JCE-140 has no kind: it reads as "premium" (the analysis layer stays closed)
  // until the next check stores the kind this site's own record answers.
  return { code: v.code, paidUntil: v.paidUntil, checkAfter: v.checkAfter, kind: v.kind === "analysis" ? "analysis" : "premium" };
};

/** The plan of a code the reader typed: a purchase code is a Stripe subscription id, by definition. */
const parseStoredPlan = (value: unknown): StoredPlan | null => parseStoredPlanShape(value, CODE_PATTERN);

/**
 * The account's plan (JCE-179): its code is whatever the billing record holds for the account's
 * subscriptions, and the record holds more than Stripe ids — a manual grant (source "beta-manual",
 * JCE-178) is keyed by an operator-chosen code. Reading that plan back under the typed-code shape
 * silently dropped it: the account panel called an entitled account planless, and the report's
 * door, which reads the same stored plan, stayed shut — while the server had answered "analysis"
 * all along. The record's own charset is the rule here; the dates and the kind are checked as
 * strictly as ever, and anything the server judges is re-judged there, never from this mirror.
 */
const RECORD_CODE_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const parseAccountPlan = (value: unknown): StoredPlan | null => parseStoredPlanShape(value, RECORD_CODE_PATTERN);

export const planStore = createStore<StoredPlan | null>(STORAGE_KEYS.plan, null, parseStoredPlan);

// ---------------------------------------------------------------------------
// Account (JCE-173) — the signed-in reader as this browser last heard from /api/account: their address
// and the plan the account's subscriptions give them (the same StoredPlan a code check produces, so
// the gates read both the same way). The session itself is the Worker's httpOnly cookie; this store
// only mirrors its answer so the static pages can render by it.

export type AccountState = {
  /** The signed-in address; null when the last answer said "not signed in". */
  email: string | null;
  /** The plan the account's subscriptions give it; null when they give none. */
  plan: StoredPlan | null;
  /** When this browser last asked (ms since epoch) — the re-ask rhythm reads it. */
  checkedAt: number;
  /** When the free registration completed (JCE-300: first proven link/code, ISO); null when unknown. */
  registeredAt?: string | null;
};

export const accountStore = createStore<AccountState | null>(STORAGE_KEYS.account, null, (value) => {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Partial<AccountState>;
  if (typeof v.checkedAt !== "number") return null;
  return {
    email: typeof v.email === "string" && v.email.includes("@") ? v.email : null,
    plan: parseAccountPlan(v.plan),
    checkedAt: v.checkedAt,
    registeredAt: typeof v.registeredAt === "string" ? v.registeredAt : null,
  };
});

// ---------------------------------------------------------------------------
// マイ企業図鑑 (JCE-046) — every company the reader has met in the discovery feed, oldest first so the
// collection reads as the order they were found. Ids only, like favorites; it never leaves the browser.

export const discoveredStore = createStore<string[]>(STORAGE_KEYS.discovered, [], parseIdList);

export function recordDiscovered(companyId: string): void {
  recordActivity();
  const current = discoveredStore.get();
  if (current.includes(companyId)) return;
  discoveredStore.set([...current, companyId]);
}

// ---------------------------------------------------------------------------
// Followed industries (JCE-048) — industry ids, in the order the reader followed them. Like every store here it
// stays in this browser: following is a reading preference, not an account.

export const followedIndustriesStore = createStore<string[]>(STORAGE_KEYS.followedIndustries, [], parseIdList);

/** The front page's industry tab (JCE-457), so that coming back to the page finds the same list. */
export const homeIndustryTabStore = createStore<string>(STORAGE_KEYS.homeIndustryTab, "manufacturing", (value) =>
  typeof value === "string" && ID_PATTERN.test(value) ? value : null,
);

export function toggleFollowedIndustry(industryId: string): boolean {
  const current = followedIndustriesStore.get();
  const next = current.includes(industryId) ? current.filter((id) => id !== industryId) : [...current, industryId];
  followedIndustriesStore.set(next);
  return next.includes(industryId);
}

// ---------------------------------------------------------------------------------------------------------------
// Engagement (JCE-052). All of it stays in this browser: no account, no server, nothing about the reader sent.

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Today in Japan, the day boundary every reader shares. */
export const jstToday = (now: Date = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(now);

/** The days this reader explored something, oldest first, the last 400 kept. */
export const activityStore = createStore<string[]>(STORAGE_KEYS.activityDays, [], (value) =>
  isStringArray(value) ? value.filter((d) => DAY.test(d)).slice(-400) : null,
);

export function recordActivity(day: string = jstToday()): void {
  const current = activityStore.get();
  if (current.at(-1) === day || current.includes(day)) return;
  activityStore.set([...current, day].sort().slice(-400));
}

export type QuizAnswer = { id: string; choice: string; correct: boolean };
export const quizStore = createStore<Record<string, QuizAnswer>>(STORAGE_KEYS.quizAnswers, {}, (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: Record<string, QuizAnswer> = {};
  for (const [day, a] of Object.entries(value as Record<string, unknown>)) {
    const x = a as Partial<QuizAnswer>;
    if (DAY.test(day) && typeof x?.id === "string" && typeof x.choice === "string" && typeof x.correct === "boolean") out[day] = { id: x.id, choice: x.choice, correct: x.correct };
  }
  return out;
});

export function recordQuizAnswer(day: string, answer: QuizAnswer): void {
  const current = quizStore.get();
  if (current[day]) return; // one answer a day: the first one counts
  quizStore.set({ ...current, [day]: answer });
  recordActivity(day);
}

export const notificationsSeenStore = createStore<string>(STORAGE_KEYS.notificationsSeen, "", (value) =>
  typeof value === "string" && (value === "" || DAY.test(value)) ? value : null,
);

// JCE-072: the course's answers, by question id. A step is done by answering it (right or wrong — the explanation
// is the lesson), and the course badge is every step of the current course answered; both are read back from this
// store, never kept anywhere else. The daily question's answer counts too when it is one of the course's steps.
export type LearnAnswer = { choice: string; correct: boolean };
export const learnStore = createStore<Record<string, LearnAnswer>>(STORAGE_KEYS.learnAnswers, {}, (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: Record<string, LearnAnswer> = {};
  for (const [id, a] of Object.entries(value as Record<string, unknown>)) {
    const x = a as Partial<LearnAnswer>;
    if (typeof x?.choice === "string" && typeof x.correct === "boolean") out[id] = { choice: x.choice, correct: x.correct };
  }
  return out;
});

export function recordLearnAnswer(questionId: string, answer: LearnAnswer): void {
  const current = learnStore.get();
  if (current[questionId]) return; // the first answer counts, as with the daily question
  learnStore.set({ ...current, [questionId]: answer });
  recordActivity();
}

// ---------------------------------------------------------------------------
// JCE-082: the micro-lesson layer. One store for the whole of it — answers (the first one counts, as in the
// course), the day each lesson was finished (which is also what the weekly progress counts), and the review
// queue's schedule. Like every store here it stays in this browser.

export type MicroAnswer = { choice: string; correct: boolean; day: string };
export type MicroProgress = {
  answers: Record<string, MicroAnswer>;
  lessons: Record<string, string>;
  review: Record<string, ReviewState>;
  /**
   * The concept layer (JCE-192): per-reading facts of practice, from which 定着 is derived. A record
   * written before JCE-192 has no concepts key and reads as an empty record — the question schedules,
   * answers and lesson days it does hold are carried over untouched.
   */
  concepts: Record<string, ConceptState>;
  /**
   * The sector tracks (JCE-229): the day each track was first started and the day its graduation
   * conditions were first met. Facts of the reader's own practice, like the lesson days beside them;
   * a record written before JCE-229 has no tracks key and reads as an empty record.
   */
  tracks: Record<string, { started: string; completed?: string }>;
};

const emptyMicroProgress: MicroProgress = { answers: {}, lessons: {}, review: {}, concepts: {}, tracks: {} };

const parseConceptState = (value: unknown): ConceptState | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Partial<ConceptState>;
  const count = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0);
  return {
    companies: isStringArray(v.companies) ? v.companies.filter((id) => ID_PATTERN.test(id)).slice(-16) : [],
    authored: isStringArray(v.authored) ? v.authored.filter((id) => ID_PATTERN.test(id)).slice(-24) : [],
    days: isStringArray(v.days) ? v.days.filter((d) => DAY.test(d)).slice(-12) : [],
    totalCorrect: count(v.totalCorrect),
    totalWrong: count(v.totalWrong),
    streak: count(v.streak),
    bestStage: count(v.bestStage),
    mastered: v.mastered === true,
    ...(typeof v.masteredAt === "string" && DAY.test(v.masteredAt) ? { masteredAt: v.masteredAt } : {}),
  };
};

export const microProgressStore = createStore<MicroProgress>(STORAGE_KEYS.microProgress, emptyMicroProgress, (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Partial<MicroProgress>;
  const answers: Record<string, MicroAnswer> = {};
  if (v.answers && typeof v.answers === "object") {
    for (const [id, a] of Object.entries(v.answers)) {
      const x = a as Partial<MicroAnswer>;
      if (typeof x?.choice === "string" && typeof x.correct === "boolean" && typeof x.day === "string" && DAY.test(x.day)) answers[id] = { choice: x.choice, correct: x.correct, day: x.day };
    }
  }
  const lessons: Record<string, string> = {};
  if (v.lessons && typeof v.lessons === "object") {
    for (const [id, day] of Object.entries(v.lessons)) if (typeof day === "string" && DAY.test(day)) lessons[id] = day;
  }
  const review: Record<string, ReviewState> = {};
  if (v.review && typeof v.review === "object") {
    for (const [id, s] of Object.entries(v.review)) {
      const x = s as Partial<ReviewState>;
      if (typeof x?.stage === "number" && Number.isFinite(x.stage) && typeof x.due === "string" && DAY.test(x.due)) {
        review[id] = { stage: Math.max(0, Math.floor(x.stage)), due: x.due, ...(x.sub === true ? { sub: true } : {}) };
      }
    }
  }
  const concepts: Record<string, ConceptState> = {};
  if (v.concepts && typeof v.concepts === "object") {
    for (const [id, s] of Object.entries(v.concepts)) {
      const parsed = parseConceptState(s);
      if (parsed) concepts[id] = parsed;
    }
  }
  const tracks: MicroProgress["tracks"] = {};
  if (v.tracks && typeof v.tracks === "object") {
    for (const [id, s] of Object.entries(v.tracks)) {
      const x = s as { started?: unknown; completed?: unknown };
      if (typeof x?.started === "string" && DAY.test(x.started)) {
        tracks[id] = { started: x.started, ...(typeof x.completed === "string" && DAY.test(x.completed) ? { completed: x.completed } : {}) };
      }
    }
  }
  return { answers, lessons, review, concepts, tracks };
});

export type MicroAnswerMeta = {
  /** The reading the question practises and the company it is about, for the concept layer (JCE-192). */
  kind: string;
  companyId: string | null;
  /** The answer was reached with a staged hint open: the schedule brings the question back sooner. */
  hintUsed?: boolean;
  /** The in-session retry of a question missed earlier in the same session: its schedule stands. */
  freeze?: boolean;
};

/**
 * Record one answer of the micro-lesson layer. The first answer is the one the record keeps (as in the
 * course), but every answer — the first in a lesson, and each one in the review queue — moves the
 * question's next review, and folds into the concept layer the question practises. Returns the ids of
 * the concepts this answer settled (定着）, so the caller can mark the moment; a frozen retry answer
 * (the retry loop's re-ask) moves neither the schedule nor the concept tallies.
 */
export function recordMicroAnswer(
  questionId: string,
  answer: { choice: string; correct: boolean },
  meta?: MicroAnswerMeta,
): { masteredNow: string[] } {
  const day = jstToday();
  const current = microProgressStore.get();
  const answers = current.answers[questionId] ? current.answers : { ...current.answers, [questionId]: { ...answer, day } };
  const next = scheduleReview(current.review[questionId], answer.correct, day, { hintUsed: meta?.hintUsed, freeze: meta?.freeze });
  const review = { ...current.review, [questionId]: next };
  let concepts = current.concepts;
  let masteredNow: string[] = [];
  if (meta && !meta.freeze) {
    const concept = conceptOfQuestion({ id: questionId, kind: meta.kind, companyId: meta.companyId });
    if (concept) {
      const applied = applyConceptAnswer(concepts[concept.id], {
        questionId,
        companyId: meta.companyId,
        correct: answer.correct,
        day,
        stage: next.stage,
      });
      concepts = { ...concepts, [concept.id]: applied.state };
      if (applied.masteredNow) masteredNow = [concept.id];
    }
  }
  microProgressStore.set({ ...current, answers, review, concepts });
  recordActivity(day);
  return { masteredNow };
}

/** Mark that a variation stood in for this question once (JCE-192): it will not be substituted again until it is answered itself. */
export function markReviewSubstituted(questionId: string): void {
  const current = microProgressStore.get();
  const state = current.review[questionId];
  if (!state || state.sub) return;
  microProgressStore.set({ ...current, review: { ...current.review, [questionId]: { ...state, sub: true } } });
}

export function recordMicroLessonDone(lessonId: string): void {
  const current = microProgressStore.get();
  if (current.lessons[lessonId]) return;
  microProgressStore.set({ ...current, lessons: { ...current.lessons, [lessonId]: jstToday() } });
}

/** Record a sector track's first start (JCE-229). Returns true only for that first start. */
export function recordTrackStarted(trackId: string): boolean {
  const current = microProgressStore.get();
  if (current.tracks[trackId]) return false;
  microProgressStore.set({ ...current, tracks: { ...current.tracks, [trackId]: { started: jstToday() } } });
  return true;
}

/** Record a sector track's graduation (JCE-229). Returns true only the first time it stands. */
export function recordTrackCompleted(trackId: string): boolean {
  const current = microProgressStore.get();
  const state = current.tracks[trackId];
  if (state?.completed) return false;
  microProgressStore.set({
    ...current,
    tracks: { ...current.tracks, [trackId]: { started: state?.started ?? jstToday(), completed: jstToday() } },
  });
  return true;
}

export const exploreStepsStore = createStore<number>(STORAGE_KEYS.exploreSteps, 0, (value) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null,
);

// ---------------------------------------------------------------------------
// JCE-083: the reader's predictions of a company's next filing. Written once per company, metric and
// baseline period — a recorded reading is never replaced, and the record carries no result: the outcome is
// derived from the site's data when it is shown (src/lib/predictions.ts). This browser only, like the rest.

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export const predictionsStore = createStore<Prediction[]>(STORAGE_KEYS.predictions, [], (value) => {
  if (!Array.isArray(value)) return null;
  const out: Prediction[] = [];
  for (const v of value) {
    const p = v as Partial<Prediction>;
    if (
      typeof p?.companyId === "string" && ID_PATTERN.test(p.companyId) &&
      (p.metric === "revenue" || p.metric === "net-income") &&
      (p.direction === "up" || p.direction === "down") &&
      typeof p.baselinePeriodEnd === "string" && DATE_ONLY.test(p.baselinePeriodEnd) &&
      typeof p.baselineFiscalYear === "string" && p.baselineFiscalYear.length > 0 &&
      typeof p.recordedAt === "string" && !Number.isNaN(Date.parse(p.recordedAt))
    ) {
      out.push({ companyId: p.companyId, metric: p.metric, direction: p.direction, baselinePeriodEnd: p.baselinePeriodEnd, baselineFiscalYear: p.baselineFiscalYear, recordedAt: p.recordedAt });
    }
  }
  return out;
});

/** Record a prediction. Returns false when one already stands for the same company, metric and baseline. */
export function recordPrediction(next: Omit<Prediction, "recordedAt">): boolean {
  const { list, added } = addPrediction(predictionsStore.get(), { ...next, recordedAt: new Date().toISOString() });
  if (!added) return false;
  predictionsStore.set(list);
  recordActivity();
  return true;
}

export function recordExploreStep(): void {
  exploreStepsStore.set(exploreStepsStore.get() + 1);
  recordActivity();
}

// ---------------------------------------------------------------------------
// JCE-188: the first course (初回3分コース) marker. The top page's course button stands this marker in the
// browser; a company page that sees it (or a visit straight from the diagnosis site) shows the course's
// wayfinding band, and the first prediction saved while it stands completes the course. The marker holds
// only two timestamps of the reader's own walk — never a diagnosis answer or result, which never leave
// the diagnosis site's own browser storage.

export type FirstCourse = { startedAt: string; completedAt?: string };

export const firstCourseStore = createStore<FirstCourse | null>(STORAGE_KEYS.firstCourse, null, (value) => {
  const v = value as Partial<FirstCourse> | null;
  if (!v || typeof v !== "object" || typeof v.startedAt !== "string" || Number.isNaN(Date.parse(v.startedAt))) return null;
  if (v.completedAt !== undefined && (typeof v.completedAt !== "string" || Number.isNaN(Date.parse(v.completedAt)))) return null;
  return v.completedAt ? { startedAt: v.startedAt, completedAt: v.completedAt } : { startedAt: v.startedAt };
});

/** Stand the course marker. A course already started (or finished) keeps its first start. */
export function startFirstCourse(): void {
  if (!firstCourseStore.get()) firstCourseStore.set({ startedAt: new Date().toISOString() });
}

/**
 * Mark the course finished. Returns true only for the call that first completes it, so the caller can
 * send the one course_complete event; later predictions change nothing.
 */
export function completeFirstCourse(): boolean {
  const current = firstCourseStore.get();
  if (!current || current.completedAt) return false;
  firstCourseStore.set({ ...current, completedAt: new Date().toISOString() });
  return true;
}

// ---------------------------------------------------------------------------
// JCE-189: the report head's free preview (レポート冒頭の無料体験), the one explicit exception to
// JCE-171's premium report. One company per browser: the record holds the intent the /premium
// page's "read one company free" link stood, and the one company whose first chapter this browser
// has opened free — a company id and timestamps only, never a diagnosis answer or result. The limit
// is a browser-side view rule, the same premise as every gate on this site (decisions JCE-189 §3).

export type ReportPreview = { intentAt?: string; companyId?: string; openedAt?: string };

const isTimestamp = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));

export const reportPreviewStore = createStore<ReportPreview | null>(STORAGE_KEYS.reportPreview, null, (value) => {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<ReportPreview>;
  if (v.intentAt !== undefined && !isTimestamp(v.intentAt)) return null;
  if (v.companyId !== undefined && (typeof v.companyId !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v.companyId))) return null;
  if (v.openedAt !== undefined && !isTimestamp(v.openedAt)) return null;
  if (v.companyId === undefined && v.intentAt === undefined) return null;
  const out: ReportPreview = {};
  if (v.intentAt !== undefined) out.intentAt = v.intentAt;
  if (v.companyId !== undefined) out.companyId = v.companyId;
  if (v.openedAt !== undefined) out.openedAt = v.openedAt;
  return out;
});

/** Stand the intent to try one company's report head free (the /premium link's click). */
export function markReportPreviewIntent(): void {
  const current = reportPreviewStore.get();
  if (current?.intentAt) return;
  reportPreviewStore.set({ ...current, intentAt: new Date().toISOString() });
}

/**
 * Claim the one free company for this browser. Returns "claimed" for the call that first takes the
 * slot for this company (the caller sends the one report_preview_open event then), "held" when this
 * company already holds it, and "used" when another company holds it and the preview is spent.
 */
export function claimReportPreview(companyId: string): "claimed" | "held" | "used" {
  const current = reportPreviewStore.get();
  if (current?.companyId === companyId) return "held";
  if (current?.companyId) return "used";
  reportPreviewStore.set({ ...current, companyId, openedAt: new Date().toISOString() });
  return "claimed";
}

// ---------------------------------------------------------------------------
// JCE-060: saved screening conditions — this browser only, never sent anywhere.

export type SavedScreening = { name: string; conditions: Conditions };

function parseSavedScreenings(value: unknown): SavedScreening[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter((v): v is SavedScreening => !!v && typeof v === "object" && typeof (v as SavedScreening).name === "string" && isConditions((v as SavedScreening).conditions));
}

export const notebooksStore = createStore<Notebook[]>(STORAGE_KEYS.notebooks, [], parseNotebooks);

/** JCE-445: null until the reader switches saving to the account on. `account` is a mark of the address, not the address. */
export type NotebookSync = { account: string; seen: Record<string, { v: number; m: string }> };

export const notebookSyncStore = createStore<NotebookSync | null>(STORAGE_KEYS.notebookSync, null, (value) => {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<NotebookSync>;
  if (typeof v.account !== "string" || !v.seen || typeof v.seen !== "object") return null;
  return { account: v.account, seen: Object.fromEntries(Object.entries(v.seen).filter(([, s]) => !!s && typeof s.v === "number" && typeof s.m === "string")) };
});

export const savedScreeningsStore = createStore<SavedScreening[]>(STORAGE_KEYS.screeningSaved, [], parseSavedScreenings);

// ---------------------------------------------------------------------------
// JCE-472: only the fields the reader changed, as typed; the rest follow the company's own figures when a new filing arrives.

export type TypedAssumptions = Record<string, string>;
export const MAX_VALUATIONS = 50;

export const valuationsStore = createStore<Record<string, TypedAssumptions>>(STORAGE_KEYS.valuations, {}, (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter((e): e is [string, Record<string, unknown>] => !!e[1] && typeof e[1] === "object")
      .map(([id, typed]) => [id, Object.fromEntries(Object.entries(typed).filter((f): f is [string, string] => typeof f[1] === "string" && f[1].length <= 12))]),
  );
});

// ---------------------------------------------------------------------------
// JCE-065: the link this browser mailed to move its lists, until it is used or expires.

export type SyncPending = { cancelKey: string; expiresAt: number };

export const syncPendingStore = createStore<SyncPending | null>(STORAGE_KEYS.syncPending, null, (value) => {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<SyncPending>;
  return typeof v.cancelKey === "string" && typeof v.expiresAt === "number" ? { cancelKey: v.cancelKey, expiresAt: v.expiresAt } : null;
});

// ---------------------------------------------------------------------------
// JCE-069: e-mail notifications. The address itself is not kept here — only a masked form to show which one it was.

export type MailNotify = { manageKey: string; hint: string; kinds: ("results" | "corrections")[]; confirmed: boolean };

export const mailNotifyStore = createStore<MailNotify | null>(STORAGE_KEYS.mailNotify, null, (value) => {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<MailNotify>;
  if (typeof v.manageKey !== "string" || typeof v.hint !== "string" || !Array.isArray(v.kinds)) return null;
  const kinds = v.kinds.filter((k): k is MailNotify["kinds"][number] => k === "results" || k === "corrections");
  return { manageKey: v.manageKey, hint: v.hint, kinds, confirmed: v.confirmed === true };
});

export const trainingInstallDismissedStore = createStore<boolean>(STORAGE_KEYS.trainingInstallDismissed, false, (value) =>
  typeof value === "boolean" ? value : null,
);

/** An empty string is a field the reader cleared, which is not the same as one never touched (`null` puts it back). */
export function typeAssumption(companyId: string, key: string, text: string | null): void {
  const { [companyId]: mine = {}, ...others } = valuationsStore.get();
  const next = { ...mine };
  if (text === null) delete next[key];
  else next[key] = text.slice(0, 12);
  const rest = Object.entries(others).slice(0, MAX_VALUATIONS - 1);
  valuationsStore.set(Object.fromEntries(Object.keys(next).length > 0 ? [[companyId, next], ...rest] : rest));
}

export function clearAssumptions(companyId: string): void {
  valuationsStore.set(Object.fromEntries(Object.entries(valuationsStore.get()).filter(([id]) => id !== companyId)));
}
