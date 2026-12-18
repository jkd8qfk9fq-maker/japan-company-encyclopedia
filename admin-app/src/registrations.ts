import { esc } from "./html";

/**
 * 登録者 (JCE-300): the free registration's intake ledger, read from the same D1 the site Worker
 * writes. Read-only here — deleting a registration is the reader's own act on the account page.
 * E-mail addresses are personal data: they live only in D1 and on this Access-guarded screen,
 * never in the repository.
 */

export type RegistrationsDb = {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      all<T>(): Promise<{ results: T[] }>;
      first<T>(): Promise<T | null>;
    };
  };
};

type Row = {
  email: string;
  created_at: string;
  source: string | null;
  consent_at: string | null;
  consent_version: string | null;
  verified_at: string | null;
  last_login_at: string | null;
};

export type Breakdown = { label: string; count: number };

export type RegistrationsView = {
  total: number;
  verified: number;
  bySource: { source: string; count: number }[];
  recent: Row[];
  /** Registrations completed in the last 30 days (JCE-313). */
  new30?: number;
  /** Company page views counted in the last 30 days (page_view_daily). */
  views30?: number;
  /** Profile breakdowns; rows under the suppression floor are dropped at render. */
  bySegment?: Breakdown[];
  byGrade?: Breakdown[];
  byTargetIndustry?: Breakdown[];
  byIndustry?: Breakdown[];
  byAgeBand?: Breakdown[];
  /** Granted counts per optional consent purpose. */
  consents?: Breakdown[];
  /** Most-viewed companies, last 30 days: company id and view count. */
  topCompanies?: Breakdown[];
};

/** A breakdown cell smaller than this is never shown: it could point at a person. */
export const SUPPRESSION_FLOOR = 5;

export async function loadRegistrations(db: RegistrationsDb | undefined): Promise<RegistrationsView | null> {
  if (!db) return null;
  const totals = await db
    .prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN verified_at IS NOT NULL THEN 1 ELSE 0 END) AS verified FROM accounts")
    .bind()
    .first<{ total: number; verified: number | null }>();
  const { results: bySource } = await db
    .prepare("SELECT COALESCE(source, '（記録なし）') AS source, COUNT(*) AS count FROM accounts GROUP BY source ORDER BY count DESC")
    .bind()
    .all<{ source: string; count: number }>();
  const { results: recent } = await db
    .prepare("SELECT email, created_at, source, consent_at, consent_version, verified_at, last_login_at FROM accounts ORDER BY created_at DESC LIMIT 100")
    .bind()
    .all<Row>();
  // The JCE-313 panels. Each query stands alone: until migrations 0012/0013 reach production
  // its table is missing, and that panel is simply empty — the intake ledger above still shows.
  const breakdown = async (sql: string): Promise<Breakdown[]> => {
    try {
      const { results } = await db.prepare(sql).bind().all<Breakdown>();
      return results;
    } catch {
      return [];
    }
  };
  const scalar = async (sql: string): Promise<number> => {
    try {
      const row = await db.prepare(sql).bind().first<{ n: number | null }>();
      return row?.n ?? 0;
    } catch {
      return 0;
    }
  };
  const [new30, views30, bySegment, byGrade, byTargetIndustry, byIndustry, byAgeBand, consents, topCompanies] =
    await Promise.all([
      scalar("SELECT COUNT(*) AS n FROM accounts WHERE verified_at >= datetime('now', '-30 days')"),
      scalar("SELECT SUM(views) AS n FROM page_view_daily WHERE day >= date('now', '-30 days')"),
      breakdown("SELECT COALESCE(segment, '未回答') AS label, COUNT(*) AS count FROM account_profiles GROUP BY segment ORDER BY count DESC"),
      breakdown("SELECT grade AS label, COUNT(*) AS count FROM account_profiles WHERE grade IS NOT NULL GROUP BY grade ORDER BY count DESC"),
      breakdown("SELECT je.value AS label, COUNT(*) AS count FROM account_profiles, json_each(account_profiles.target_industries) je GROUP BY je.value ORDER BY count DESC LIMIT 12"),
      breakdown("SELECT industry AS label, COUNT(*) AS count FROM account_profiles WHERE industry IS NOT NULL GROUP BY industry ORDER BY count DESC LIMIT 12"),
      breakdown("SELECT age_band AS label, COUNT(*) AS count FROM account_profiles WHERE age_band IS NOT NULL GROUP BY age_band ORDER BY count DESC"),
      breakdown("SELECT purpose AS label, COUNT(*) AS count FROM account_consents WHERE granted = 1 GROUP BY purpose ORDER BY count DESC"),
      breakdown("SELECT company_id AS label, SUM(views) AS count FROM page_view_daily WHERE day >= date('now', '-30 days') GROUP BY company_id ORDER BY count DESC LIMIT 12"),
    ]);
  return {
    total: totals?.total ?? 0, verified: totals?.verified ?? 0, bySource, recent,
    new30, views30, bySegment, byGrade, byTargetIndustry, byIndustry, byAgeBand, consents, topCompanies,
  };
}

const day = (iso: string | null) => (iso ? esc(iso.slice(0, 10)) : "—");

/**
 * An address as this screen shows it: the first character and the domain (a***@example.com).
 * Enough to tell rows apart and see where readers come from; a screenshot or a shoulder never
 * carries a full address. The row read from D1 is unchanged — only what is drawn is minimized.
 */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "***";
  return `${email.slice(0, 1)}***@${email.slice(at + 1)}`;
}

const CONSENT_LABEL: Record<string, string> = {
  essential: "①登録・ログイン（必須）",
  "profile-analytics": "②プロフィール保存・集計",
  "third-party-sharing": "③他企業への共有",
};
const SEGMENT_LABEL: Record<string, string> = { student: "学生", worker: "社会人", other: "その他" };

/** Attribute bars. Cells under the suppression floor are dropped, never rounded into view. */
function bars(title: string, rows: Breakdown[] | undefined, label: (s: string) => string = (s) => s): string {
  const shown = (rows ?? []).filter((r) => r.count >= SUPPRESSION_FLOOR);
  if (shown.length === 0) return "";
  const max = Math.max(...shown.map((r) => r.count));
  const body = shown
    .map((r) => `<div style="display:flex;align-items:center;gap:8px;margin:6px 0"><span style="width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(label(r.label))}</span><span style="flex:1;background:var(--panel2);border-radius:6px;height:10px;overflow:hidden"><span style="display:block;height:100%;width:${Math.round((r.count / max) * 100)}%;background:var(--accent2);border-radius:6px"></span></span><span class="num" style="width:52px;text-align:right">${r.count}</span></div>`)
    .join("");
  return `<div class="panel"><h2>${esc(title)}</h2>${body}</div>`;
}

export function renderRegistrations(view: RegistrationsView | null): string {
  if (!view) {
    return `<h1>登録者</h1><div class="card bad">登録の保存先（D1）がまだ設定されていません。Cloudflare のダッシュボードで、Worker「kigyo-admin」に D1 バインディング「REGISTRATIONS_DB」（kigyo-push）を追加してください。</div>`;
  }
  const sources = view.bySource.map((r) => `<tr><td>${esc(r.source)}</td><td class="num">${r.count}</td></tr>`).join("");
  const rows = view.recent
    .map(
      (r) => `<tr><td>${esc(maskEmail(r.email))}</td><td>${day(r.created_at)}</td><td>${r.verified_at ? `<span class="pill ok">登録完了 ${day(r.verified_at)}</span>` : `<span class="pill warn">未完了</span>`}</td><td>${esc(r.source ?? "—")}</td><td>${day(r.consent_at)}${r.consent_version ? `（${esc(r.consent_version)}）` : ""}</td><td>${day(r.last_login_at)}</td></tr>`,
    )
    .join("");
  return `<h1>登録者</h1>
<div class="grid g4">
<div class="panel"><div class="lb muted">登録の控え</div><div class="v" style="font-size:1.45rem;font-weight:700">${view.total}</div><div class="muted">メール送信を依頼したアドレス</div></div>
<div class="panel"><div class="lb muted">登録完了</div><div class="v" style="font-size:1.45rem;font-weight:700">${view.verified}</div><div class="muted">リンク／コードを確認したアドレス</div></div>
</div>
${view.new30 !== undefined || view.views30 !== undefined ? `<div class="grid g4" style="margin-top:14px">
<div class="panel"><div class="lb muted">新規登録（30日）</div><div class="v" style="font-size:1.45rem;font-weight:700">${view.new30 ?? 0}</div><div class="muted">登録完了したアドレス</div></div>
<div class="panel"><div class="lb muted">企業ページ閲覧（30日）</div><div class="v" style="font-size:1.45rem;font-weight:700">${view.views30 ?? 0}</div><div class="muted">日次集計のみ（個人の記録なし）</div></div>
</div>` : ""}
${(() => {
    const panels = [
      bars("属性（区分）", view.bySegment, (s) => SEGMENT_LABEL[s] ?? s),
      bars("学生の学年", view.byGrade),
      bars("志望・関心業界", view.byTargetIndustry),
      bars("社会人の業種", view.byIndustry),
      bars("社会人の年代", view.byAgeBand),
      bars("同意（目的別・同意中）", view.consents, (s) => CONSENT_LABEL[s] ?? s),
      bars("よく見られている企業（30日）", view.topCompanies),
    ].filter(Boolean);
    return panels.length
      ? `<div class="grid g2" style="margin-top:14px">${panels.join("")}</div><p class="muted">母数${SUPPRESSION_FLOOR}未満の区分は表示しません。閲覧は日付・企業・属性区分の集計のみで、メールやIPは保存していません。</p>`
      : "";
  })()}
<div class="panel" style="margin-top:14px"><h2>経路別</h2><div class="tw"><table><thead><tr><th>経路</th><th class="num">件数</th></tr></thead><tbody>${sources || `<tr><td colspan="2" class="muted">まだありません</td></tr>`}</tbody></table></div></div>
<div class="panel" style="margin-top:14px"><h2>最近の登録（100件まで）</h2><div class="tw"><table><thead><tr><th>メールアドレス</th><th>依頼日</th><th>状態</th><th>経路</th><th>同意</th><th>最終ログイン</th></tr></thead><tbody>${rows || `<tr><td colspan="6" class="muted">まだありません</td></tr>`}</tbody></table></div>
<p class="muted">削除は本人がアカウント画面から行います。ここでは読み取りのみです。</p></div>`;
}
