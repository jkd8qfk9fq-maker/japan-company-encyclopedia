/**
 * The only module that touches `window.localStorage`.
 *
 * Everything in localStorage is user-local and untrusted: another tab, an old
 * version of this app, a browser extension or the reader themselves can put
 * anything there. So every read goes through a `parse` function that returns
 * null for a shape it does not recognise, and the caller's fallback is used
 * instead. A corrupt entry degrades to "empty", never to a crash.
 *
 * Writes can fail too (private mode, quota, storage disabled). They report
 * failure by returning false rather than throwing, because losing a favorite
 * must never take a page down.
 */

export const STORAGE_KEYS = {
  favorites: "company-favorites",
  recentlyViewed: "recently-viewed-companies",
  settings: "user-settings",
  /** The YUGENQ premium plan as this browser knows it (JCE-043): a purchase code and the dates it was checked with. */
  plan: "premium-plan",
  /** JCE-173: the signed-in account as this browser last heard it — the address and the plan its subscriptions give it. */
  account: "account-session",
  /** マイ企業図鑑 (JCE-046): companies this reader has met in the discovery feed. */
  discovered: "discovered-companies",
  /** Industries the reader follows in DISCOVER (JCE-048): their companies come first in the feed. */
  followedIndustries: "followed-industries",
  /** JCE-457: the industry tab chosen on the front page. */
  homeIndustryTab: "home-industry-tab",
  /** JCE-052: the days (JST) this reader explored something — for the streak and the achievements. */
  activityDays: "activity-days",
  /** JCE-052: the daily quiz's answers, by day. */
  quizAnswers: "quiz-answers",
  /** JCE-052: the newest filing date the reader has seen in お知らせ. */
  notificationsSeen: "notifications-seen",
  /** JCE-052: how many steps the reader has taken in the connection explorer. */
  exploreSteps: "explore-steps",
  /** JCE-059: the followed companies whose new results this browser is notified about (a subset of favorites). */
  pushCompanies: "push-companies",
  /** JCE-060: screening conditions the reader saved, in this browser only. */
  screeningSaved: "screening-saved-conditions",
  /** JCE-444: the companies pinned in the research panel of プロ表示. */
  researchCompanies: "research-companies",
  /** JCE-395: 分析ノート — the reader's own company groups, columns, formulas and notes, in this browser only. */
  notebooks: "analysis-notebooks",
  /** JCE-445: that the reader keeps their notebooks on the account too, and the versions this device last met. */
  notebookSync: "analysis-notebooks-sync",
  /** JCE-472: what the reader typed into 事業価値の試算, by company, in this browser only — so the print page shows the same result. */
  valuations: "valuation-assumptions",
  /** JCE-065: the link this browser last mailed to move its lists — the key to withdraw it, and when it ends. */
  syncPending: "sync-pending",
  /** JCE-069: this browser's e-mail notification sign-up — its key, a masked address to show, and what it receives. */
  mailNotify: "mail-notify",
  /** JCE-072: the reader's answers in the 有報の読み方入門 course, by question id — the steps done, and the badge they add up to. */
  learnAnswers: "learn-answers",
  /** JCE-082: the micro-lesson layer's progress — answers by question id, lessons done by day, and the review queue's schedule. */
  microProgress: "micro-lesson-progress",
  /** JCE-083: the reader's own predictions of a company's next filing, written once per company, metric and baseline period. */
  predictions: "company-predictions",
  /** JCE-108: the reader closed the 分析訓練 install suggestion — it is not shown again in this browser. */
  trainingInstallDismissed: "training-install-dismissed",
  /** JCE-188: the reader started the first course (初回3分コース) from the top page — when they started, and when they finished it. Browser only; nothing about the diagnosis itself is ever stored here. */
  firstCourse: "first-course",
  /** JCE-189: the report head's free preview — the intent the /premium link stood, and the one company whose first chapter this browser has opened free. A company id and two timestamps only. */
  reportPreview: "report-preview",
} as const;

export type StorageKey = (typeof STORAGE_KEYS)[keyof typeof STORAGE_KEYS];

type Listener = () => void;

const listeners = new Map<StorageKey, Set<Listener>>();

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    // Accessing the property itself throws when storage is blocked.
    return null;
  }
}

function notify(key: StorageKey) {
  listeners.get(key)?.forEach((listener) => listener());
}

export function readRaw(key: StorageKey): string | null {
  try {
    return getStorage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function read<T>(
  key: StorageKey,
  parse: (value: unknown) => T | null,
  fallback: T,
): T {
  return parseRaw(readRaw(key), parse, fallback);
}

export function parseRaw<T>(
  raw: string | null,
  parse: (value: unknown) => T | null,
  fallback: T,
): T {
  if (raw === null) return fallback;
  try {
    return parse(JSON.parse(raw)) ?? fallback;
  } catch {
    return fallback;
  }
}

export function write(key: StorageKey, value: unknown): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    notify(key);
    return true;
  } catch {
    return false;
  }
}

export function remove(key: StorageKey): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.removeItem(key);
    notify(key);
    return true;
  } catch {
    return false;
  }
}

/**
 * Subscribe to changes of one key — from this tab (via `write`/`remove`) and
 * from other tabs (via the `storage` event), so a favorite added in one tab
 * shows up in another without a reload.
 */
export function subscribe(key: StorageKey, listener: Listener): () => void {
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) listener();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }

  return () => {
    set.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

export const storage = { read, readRaw, write, remove, subscribe };

/** The palettes a reader can choose (JCE-339, JCE-349): A 生成りの書架 (default), B 紺と朱, C HP直結, D 夜の書斎, E 新聞紙, F 産業色. */
export const PALETTES = ["kinari", "konshu", "daidai", "yoru", "shimbun", "sangyo"] as const;
/** D is a night palette by definition: it shows dark whatever the light/dark setting says. */
export const NIGHT_PALETTE = "yoru";
